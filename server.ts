import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import {
  estimateBase64Bytes,
  isAllowedScanMimeType,
  MAX_SCAN_PAYLOAD_BYTES,
  sanitizeScanResponse,
} from './src/lib/groceryScanValidation.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Load public Firebase config solely for projectId (no IAM required for verifyIdToken)
const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8')) as {
  projectId: string;
  firestoreDatabaseId?: string;
};

if (!getApps().length && firebaseConfig.projectId) {
  initializeApp({ projectId: firebaseConfig.projectId });
}

// Server-side ephemeral HMAC key for test-mode simulation when Razorpay env keys are unset
const EPHEMERAL_TEST_HMAC_SECRET = crypto.randomBytes(32).toString('hex');

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface AuthedRequest extends Request {
  authUser?: DecodedIdToken;
}

// Lightweight in-memory rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(maxPerWindow: number, windowMs: number) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const key = `${req.path}:${req.authUser?.uid || req.ip || 'anon'}`;
    const now = Date.now();
    const existing = rateBuckets.get(key);
    if (!existing || existing.resetAt < now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (existing.count >= maxPerWindow) {
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Too many requests. Please wait a moment and try again.',
      });
      return;
    }
    existing.count += 1;
    next();
  };
}

async function requireFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'UNAUTHENTICATED', message: 'Missing Bearer token.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'UNAUTHENTICATED', message: 'Empty Bearer token.' });
    return;
  }
  try {
    const decoded = await getAuth().verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({
        error: 'EMAIL_NOT_VERIFIED',
        message: 'Please verify your email address before continuing.',
      });
      return;
    }
    req.authUser = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'INVALID_TOKEN', message: 'Invalid or expired sign-in session.' });
  }
}

function normalizeOrderCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').trim();
}

function hashOrderCode(raw: string): string {
  const normalized = normalizeOrderCode(raw);
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

function generateSecureOrderCode(): string {
  const bytes = crypto.randomBytes(10);
  let body = '';
  for (let i = 0; i < 9; i++) {
    body += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `SK-${body.slice(0, 3)}-${body.slice(3, 6)}-${body.slice(6, 9)}`;
}

function getRazorpayCredentials(): { keyId: string; keySecret: string; mode: 'test' | 'live' } | null {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret) return null;
  const mode = keyId.startsWith('rzp_live_') ? 'live' : 'test';
  return { keyId, keySecret, mode };
}

function safeTimingEqualHex(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

const GEMINI_SCAN_MODEL = 'gemini-helium';

let cachedGeminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!cachedGeminiClient) {
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedGeminiClient;
}

const GROCERY_EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    imageQuality: {
      type: 'string',
      description: 'Overall clarity of the list: clear, fair, poor, or empty.',
      enum: ['clear', 'fair', 'poor', 'empty'],
    },
    detectedLanguages: {
      type: 'array',
      items: { type: 'string' },
      description: 'Languages seen in the list such as English, Hindi, Hinglish.',
    },
    summaryNote: {
      type: 'string',
      description: 'Brief plain-language note about handwriting readability, warnings, or empty image.',
    },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          originalText: {
            type: 'string',
            description: 'Exact text as written or spoken before normalization.',
          },
          name: {
            type: 'string',
            description: 'Normalized concise English grocery product name (empty string if unreadable). Example: Aata, Cooking Oil, Sugar, Toor Dal.',
          },
          quantity: {
            type: 'number',
            description: 'Positive numeric quantity if explicitly written/spoken. Omit or use 0 if missing — NEVER guess.',
          },
          unit: {
            type: 'string',
            description: 'One of: kg, gram, litre, ml, packet, piece, dozen, or empty string if missing/unclear.',
            enum: ['kg', 'gram', 'litre', 'ml', 'packet', 'piece', 'dozen', ''],
          },
          category: {
            type: 'string',
            description: 'Best matching grocery category.',
            enum: [
              'Grains & Flour',
              'Pulses & Lentils',
              'Oil & Ghee',
              'Spices & Masala',
              'Dairy & Eggs',
              'Fruits & Vegetables',
              'Beverages',
              'Snacks & Bakery',
              'Personal Care',
              'Cleaning & Home',
              'Other',
            ],
          },
          confidence: {
            type: 'number',
            description: 'Recognition confidence between 0.0 and 1.0.',
          },
          crossedOut: {
            type: 'boolean',
            description: 'True if the item line appears scratched, struck, or crossed out.',
          },
          reviewStatus: {
            type: 'string',
            enum: ['ok', 'needs_review', 'crossed_out'],
          },
          reviewReason: {
            type: 'string',
            description: 'Short explanation if reviewStatus is needs_review or crossed_out.',
          },
        },
        required: [
          'originalText',
          'name',
          'unit',
          'category',
          'confidence',
          'crossedOut',
          'reviewStatus',
          'reviewReason',
        ],
      },
    },
  },
  required: ['imageQuality', 'detectedLanguages', 'summaryNote', 'items'],
} as const;

const GROCERY_SYSTEM_INSTRUCTION = `You are an expert Indian household grocery list digitizer for Smart Khata.
You read handwritten and printed grocery lists in Hindi (Devanagari), English, Hinglish (Hindi written in Latin script), and mixed languages.

STRICT ACCURACY RULES:
1. NEVER invent or guess missing product names, quantities, or units.
   - If a quantity is missing or unreadable, omit quantity (or set to 0) and set reviewStatus="needs_review" with reviewReason explaining quantity is missing.
   - If a unit is missing or ambiguous, set unit="" and reviewStatus="needs_review".
   - If a word is smudged or barely legible, keep originalText as best seen, lower confidence below 0.7, and set reviewStatus="needs_review".
2. Normalize common Indian grocery items cleanly:
   - "5 kg aata" / "५ किलो आटा" -> name: "Aata", quantity: 5, unit: "kg", category: "Grains & Flour"
   - "2 litre tel" / "२ लीटर तेल" -> name: "Cooking Oil", quantity: 2, unit: "litre", category: "Oil & Ghee"
   - "चीनी 2 किलो" / "2 kg chini" -> name: "Sugar", quantity: 2, unit: "kg", category: "Other"
   - "दाल 1 किलो" / "1 kg toor dal" -> name: "Toor Dal" or "Dal", quantity: 1, unit: "kg", category: "Pulses & Lentils"
   - "आधा किलो हल्दी" / "500 gm haldi" -> name: "Turmeric Powder (Haldi)", quantity: 500, unit: "gram", category: "Spices & Masala"
   - "1 pav" / "एक पाव" -> quantity: 250, unit: "gram"
   - Convert Devanagari digits (०१२३४५६७८९) and Hindi/Hinglish number words (ek=1, do=2, teen=3, char=4, paanch=5, das=10, aadha=0.5, dhai=2.5, dedh=1.5) accurately.
3. Detect crossed-out / struck-through / scribbled-over entries: set crossedOut=true and reviewStatus="crossed_out". Do NOT drop them silently — include them so the user can confirm removal.
4. Keep duplicate lines as separate entries so the user sees duplicate warnings instead of silently merging uncertain items.
5. Ignore decorative headers, dates, phone numbers, shop names, or page numbers unless clearly part of a grocery item.
6. If the image is blank, blurry, or contains no grocery items, return items=[] and imageQuality="empty" or "poor" with a helpful summaryNote.
7. Be honest with confidence scores (0.0 to 1.0): use >= 0.85 only for crisp, unambiguous entries.`;

function mapGeminiErrorResponse(err: unknown): { status: number; error: string; message: string } {
  const anyErr = err as { status?: number; code?: number; message?: string };
  const statusCode = Number(anyErr?.status || anyErr?.code || 0);
  const rawMsg = typeof anyErr?.message === 'string' ? anyErr.message : '';

  if (statusCode === 400 || statusCode === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMsg)) {
    return {
      status: statusCode === 403 ? 403 : 400,
      error: 'GEMINI_AUTH_ERROR',
      message: 'AI scanning service key is invalid or unavailable. Please check the key in Settings > Secrets.',
    };
  }
  if (statusCode === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMsg)) {
    return {
      status: 429,
      error: 'GEMINI_QUOTA_EXCEEDED',
      message: 'AI scanning quota limit reached. Please wait a moment or check billing in Settings > Secrets.',
    };
  }
  if (statusCode === 404 || /NOT_FOUND/i.test(rawMsg)) {
    return {
      status: 502,
      error: 'GEMINI_MODEL_NOT_FOUND',
      message: 'Configured AI vision model could not be reached. Please try again shortly.',
    };
  }
  return {
    status: 502,
    error: 'GEMINI_UPSTREAM_ERROR',
    message: rawMsg ? `AI scanning failed: ${rawMsg.slice(0, 180)}` : 'Could not analyze the grocery list right now. Please try again.',
  };
}

function parseJsonPayload(text: string | undefined): unknown {
  const trimmed = (text || '').trim();
  if (!trimmed) throw new Error('Empty AI response.');
  // Strip optional markdown code fence defensively
  const unfenced = trimmed.startsWith('```')
    ? trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
    : trimmed;
  return JSON.parse(unfenced);
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
// Elevated JSON limit ONLY for the image scanner route; keep 256kb everywhere else
app.use('/api/grocery/scan-image', express.json({ limit: '10mb' }));
app.use(express.json({ limit: '256kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'smart-khata-api' });
});

// 1. Cryptographically secure order-sharing code generation (returns code + SHA-256 hash)
app.post(
  '/api/orders/generate-code',
  requireFirebaseAuth,
  rateLimit(20, 60_000),
  (req: AuthedRequest, res: Response) => {
    const rawHours = Number(req.body?.expiryHours);
    const expiryHours = Number.isFinite(rawHours) ? Math.min(Math.max(Math.round(rawHours), 1), 168) : 24;
    const code = generateSecureOrderCode();
    const codeHash = hashOrderCode(code);
    const expiresAtMs = Date.now() + expiryHours * 60 * 60 * 1000;
    const codePreview = `${code.slice(0, 6)}••••${code.slice(-3)}`;

    res.json({
      code,
      codeHash,
      codePreview,
      expiryHours,
      expiresAtMs,
    });
  }
);

// 2. Deterministic SHA-256 hash for shopkeeper code redemption (prevents raw code storage in DB)
app.post(
  '/api/orders/hash-code',
  requireFirebaseAuth,
  rateLimit(30, 60_000),
  (req: AuthedRequest, res: Response) => {
    const rawCode = typeof req.body?.code === 'string' ? req.body.code : '';
    const normalized = normalizeOrderCode(rawCode);
    if (normalized.length < 8 || normalized.length > 24) {
      res.status(400).json({ error: 'INVALID_CODE_FORMAT', message: 'Order code format is invalid.' });
      return;
    }
    res.json({
      normalizedCode: normalized,
      codeHash: hashOrderCode(normalized),
    });
  }
);

// 3. Public payment capability config (never exposes secrets)
app.get('/api/payments/config', requireFirebaseAuth, (_req: AuthedRequest, res: Response) => {
  const creds = getRazorpayCredentials();
  if (!creds) {
    res.json({
      razorpayConfigured: false,
      keyId: null,
      mode: 'sandbox_simulation',
    });
    return;
  }
  res.json({
    razorpayConfigured: true,
    keyId: creds.keyId,
    mode: creds.mode,
  });
});

// 4. Create Razorpay payment order (server-side)
app.post(
  '/api/payments/razorpay/create-order',
  requireFirebaseAuth,
  rateLimit(15, 60_000),
  async (req: AuthedRequest, res: Response) => {
    const amountInr = Number(req.body?.amountInr);
    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';

    if (!Number.isFinite(amountInr) || amountInr <= 0 || amountInr > 1_000_000) {
      res.status(400).json({ error: 'INVALID_AMOUNT', message: 'Amount must be a positive INR value.' });
      return;
    }
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(orderId)) {
      res.status(400).json({ error: 'INVALID_ORDER_ID', message: 'Invalid order identifier.' });
      return;
    }

    const amountPaise = Math.round(amountInr * 100);
    const creds = getRazorpayCredentials();

    if (!creds) {
      // Transparent server-signed test-mode simulation when RAZORPAY keys are not configured yet
      const simOrderId = `order_sim_${crypto.randomBytes(8).toString('hex')}`;
      const simPaymentId = `pay_sim_${crypto.randomBytes(8).toString('hex')}`;
      const signature = crypto
        .createHmac('sha256', EPHEMERAL_TEST_HMAC_SECRET)
        .update(`${simOrderId}|${simPaymentId}|${amountPaise}|${orderId}`)
        .digest('hex');

      res.json({
        mode: 'sandbox_simulation',
        razorpayConfigured: false,
        keyId: null,
        razorpayOrderId: simOrderId,
        simulatedPaymentId: simPaymentId,
        simulatedSignature: signature,
        amountPaise,
        currency: 'INR',
      });
      return;
    }

    try {
      const authHeader = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
      const rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: orderId.slice(0, 40),
          notes: {
            smartKhataOrderId: orderId,
            uid: req.authUser?.uid || '',
          },
        }),
      });

      const data = (await rzpResponse.json()) as { id?: string; amount?: number; currency?: string; error?: { description?: string } };
      if (!rzpResponse.ok || !data.id) {
        res.status(502).json({
          error: 'RAZORPAY_ORDER_FAILED',
          message: data?.error?.description || 'Failed to create Razorpay order.',
        });
        return;
      }

      res.json({
        mode: creds.mode,
        razorpayConfigured: true,
        keyId: creds.keyId,
        razorpayOrderId: data.id,
        amountPaise: data.amount || amountPaise,
        currency: data.currency || 'INR',
      });
    } catch {
      res.status(502).json({
        error: 'RAZORPAY_NETWORK_ERROR',
        message: 'Could not reach Razorpay API.',
      });
    }
  }
);

// 5. Server-side HMAC-SHA256 payment verification
app.post(
  '/api/payments/razorpay/verify',
  requireFirebaseAuth,
  rateLimit(20, 60_000),
  (req: AuthedRequest, res: Response) => {
    const mode = req.body?.mode === 'sandbox_simulation' ? 'sandbox_simulation' : 'razorpay';
    const razorpayOrderId = typeof req.body?.razorpayOrderId === 'string' ? req.body.razorpayOrderId.trim() : '';
    const razorpayPaymentId = typeof req.body?.razorpayPaymentId === 'string' ? req.body.razorpayPaymentId.trim() : '';
    const razorpaySignature = typeof req.body?.razorpaySignature === 'string' ? req.body.razorpaySignature.trim() : '';
    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
    const amountInr = Number(req.body?.amountInr);

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      res.status(400).json({ verified: false, error: 'MISSING_FIELDS', message: 'Missing payment verification fields.' });
      return;
    }

    if (mode === 'sandbox_simulation') {
      const amountPaise = Math.round(amountInr * 100);
      const expected = crypto
        .createHmac('sha256', EPHEMERAL_TEST_HMAC_SECRET)
        .update(`${razorpayOrderId}|${razorpayPaymentId}|${amountPaise}|${orderId}`)
        .digest('hex');
      if (!safeTimingEqualHex(expected, razorpaySignature)) {
        res.status(400).json({ verified: false, error: 'INVALID_SIGNATURE', message: 'Payment signature verification failed.' });
        return;
      }
      const receiptHash = crypto
        .createHash('sha256')
        .update(`${razorpayOrderId}:${razorpayPaymentId}:${orderId}:verified`)
        .digest('hex');
      res.json({
        verified: true,
        mode: 'sandbox_simulation',
        verificationRef: `VRF-${receiptHash.slice(0, 12).toUpperCase()}`,
        verifiedAt: new Date().toISOString(),
      });
      return;
    }

    const creds = getRazorpayCredentials();
    if (!creds) {
      res.status(503).json({ verified: false, error: 'RAZORPAY_NOT_CONFIGURED', message: 'Razorpay credentials not configured.' });
      return;
    }

    const expected = crypto
      .createHmac('sha256', creds.keySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    if (!safeTimingEqualHex(expected, razorpaySignature)) {
      res.status(400).json({ verified: false, error: 'INVALID_SIGNATURE', message: 'Invalid Razorpay signature.' });
      return;
    }

    const receiptHash = crypto
      .createHash('sha256')
      .update(`${razorpayOrderId}:${razorpayPaymentId}:${orderId}:verified`)
      .digest('hex');

    res.json({
      verified: true,
      mode: creds.mode,
      verificationRef: `VRF-${receiptHash.slice(0, 12).toUpperCase()}`,
      verifiedAt: new Date().toISOString(),
    });
  }
);

// 6. AI Handwritten / Printed Grocery List Image Scanner (Gemini Vision, store: false)
app.post(
  '/api/grocery/scan-image',
  requireFirebaseAuth,
  rateLimit(10, 60_000),
  async (req: AuthedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_NOT_CONFIGURED',
        message: 'AI scanner is not configured yet. Please check Settings > Secrets.',
      });
      return;
    }

    const rawMime = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : '';
    const rawData = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';

    if (!isAllowedScanMimeType(rawMime)) {
      res.status(400).json({
        error: 'INVALID_IMAGE_TYPE',
        message: 'Only JPG, PNG, and WebP images are supported.',
      });
      return;
    }

    // Strip optional data URL prefix
    const cleanBase64 = rawData.includes(',') && rawData.startsWith('data:')
      ? rawData.slice(rawData.indexOf(',') + 1).trim()
      : rawData;

    if (!cleanBase64 || !/^[A-Za-z0-9+/=\s]+$/.test(cleanBase64)) {
      res.status(400).json({
        error: 'INVALID_IMAGE_DATA',
        message: 'Invalid image data. Please retake or re-upload the photo.',
      });
      return;
    }

    const byteSize = estimateBase64Bytes(cleanBase64);
    if (byteSize <= 0 || byteSize > MAX_SCAN_PAYLOAD_BYTES) {
      res.status(413).json({
        error: 'IMAGE_TOO_LARGE',
        message: 'Image exceeds the 6 MB processing limit. Please upload a smaller photo.',
      });
      return;
    }

    const preferredLang = req.body?.language === 'hi' ? 'hi' : 'en';
    const userPrompt =
      preferredLang === 'hi'
        ? 'Analyze this grocery list photo carefully (handwritten or printed, Hindi/English/Hinglish). Extract every line item including crossed-out items and uncertain lines without inventing missing quantities or names.'
        : 'Analyze this grocery list photo carefully (handwritten or printed, Hindi/English/Hinglish). Extract every line item including crossed-out items and uncertain lines without inventing missing quantities or names.';

    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_SCAN_MODEL,
        system_instruction: GROCERY_SYSTEM_INSTRUCTION,
        input: [
          {
            type: 'image',
            mime_type: rawMime,
            data: cleanBase64.replace(/\s+/g, ''),
          },
          {
            type: 'text',
            text: userPrompt,
          },
        ],
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: GROCERY_EXTRACTION_SCHEMA,
        },
        store: false,
      });

      const parsed = parseJsonPayload(interaction.output_text);
      const sanitized = sanitizeScanResponse(parsed, GEMINI_SCAN_MODEL);
      // Treat explicit zero quantity from schema as missing (null) so review gate triggers
      sanitized.items = sanitized.items.map((item) => {
        if (item.quantity === 0) {
          return {
            ...item,
            quantity: null,
            reviewStatus: item.reviewStatus === 'crossed_out' ? 'crossed_out' : 'needs_review',
            reviewReason: item.reviewReason || 'Quantity not detected — please specify before confirming.',
            confirmed: false,
          };
        }
        return item;
      });
      res.json(sanitized);
    } catch (err) {
      const mapped = mapGeminiErrorResponse(err);
      res.status(mapped.status).json({ error: mapped.error, message: mapped.message });
    }
  }
);

// 7. AI Voice / Text Transcript Grocery Parser (Gemini structured JSON, store: false)
app.post(
  '/api/grocery/parse-voice',
  requireFirebaseAuth,
  rateLimit(20, 60_000),
  async (req: AuthedRequest, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_NOT_CONFIGURED',
        message: 'AI voice parser is not configured yet. Please check Settings > Secrets.',
      });
      return;
    }

    const transcript = typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '';
    if (!transcript) {
      res.status(400).json({
        error: 'EMPTY_TRANSCRIPT',
        message: 'Please speak or type your grocery items first.',
      });
      return;
    }
    if (transcript.length > 2000) {
      res.status(400).json({
        error: 'TRANSCRIPT_TOO_LONG',
        message: 'Spoken list is too long. Please keep it under 2,000 characters.',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_SCAN_MODEL,
        system_instruction: `${GROCERY_SYSTEM_INSTRUCTION}\n\nThe input is a SPOKEN transcript in Hindi, English, or Hinglish (e.g., "Mujhe paanch kilo aata, do kilo chini aur ek litre tel chahiye"). Split each grocery item cleanly and convert number words into digits. Never guess missing quantities.`,
        input: `Extract structured grocery items from this spoken request:\n"${transcript}"`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: GROCERY_EXTRACTION_SCHEMA,
        },
        store: false,
      });

      const parsed = parseJsonPayload(interaction.output_text);
      const sanitized = sanitizeScanResponse(parsed, GEMINI_SCAN_MODEL);
      sanitized.items = sanitized.items.map((item) =>
        item.quantity === 0
          ? {
              ...item,
              quantity: null,
              reviewStatus: item.reviewStatus === 'crossed_out' ? 'crossed_out' : 'needs_review',
              reviewReason: item.reviewReason || 'Quantity not detected — please specify before confirming.',
              confirmed: false,
            }
          : item
      );
      res.json(sanitized);
    } catch (err) {
      const mapped = mapGeminiErrorResponse(err);
      res.status(mapped.status).json({ error: mapped.error, message: mapped.message });
    }
  }
);

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Khata server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
