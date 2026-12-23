import {
  GROCERY_CATEGORIES,
  GROCERY_UNITS,
  type GroceryScanResponse,
  type GroceryUnit,
  type ScannedGroceryItem,
  type ScanReviewStatus,
} from '../types/khata.ts';

export const ALLOWED_SCAN_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type AllowedScanMimeType = (typeof ALLOWED_SCAN_MIME_TYPES)[number];

export const MAX_SCAN_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB original upload
export const MAX_SCAN_PAYLOAD_BYTES = 6 * 1024 * 1024; // 6 MB decoded payload sent to Gemini
export const MAX_SAVED_PHOTO_DATA_URL_LEN = 600_000; // ~450 KB JPEG thumbnail for family-only Firestore doc
export const LOW_CONFIDENCE_THRESHOLD = 0.72;

export function isAllowedScanMimeType(mime: string): mime is AllowedScanMimeType {
  return (ALLOWED_SCAN_MIME_TYPES as readonly string[]).includes(mime.toLowerCase().trim());
}

export function validateScanImageFile(
  mimeType: string,
  byteSize: number
): { ok: true; mimeType: AllowedScanMimeType } | { ok: false; error: string } {
  const normalized = mimeType.toLowerCase().trim();
  if (!isAllowedScanMimeType(normalized)) {
    return {
      ok: false,
      error: 'Unsupported image format. Please upload a JPG, PNG, or WebP photo.',
    };
  }
  if (!Number.isFinite(byteSize) || byteSize <= 0) {
    return {
      ok: false,
      error: 'The selected image file is empty. Please choose another photo.',
    };
  }
  if (byteSize > MAX_SCAN_UPLOAD_BYTES) {
    return {
      ok: false,
      error: 'Image is too large (max 8 MB). Please choose a smaller photo or retake it.',
    };
  }
  return { ok: true, mimeType: normalized };
}

export function estimateBase64Bytes(base64: string): number {
  const stripped = base64.replace(/\s+/g, '');
  const padding = stripped.endsWith('==') ? 2 : stripped.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((stripped.length * 3) / 4) - padding);
}

export function normalizeGroceryUnit(raw: unknown): GroceryUnit | '' {
  if (typeof raw !== 'string') return '';
  const u = raw.trim().toLowerCase();
  if (!u) return '';
  if ((GROCERY_UNITS as string[]).includes(u)) return u as GroceryUnit;

  // Hindi, Hinglish, and English unit aliases
  if (
    u === 'kilo' ||
    u === 'kgs' ||
    u === 'kilogram' ||
    u === 'kilograms' ||
    u === 'किलो' ||
    u === 'किग्रा' ||
    u === 'केजी'
  ) {
    return 'kg';
  }
  if (
    u === 'g' ||
    u === 'gm' ||
    u === 'gms' ||
    u === 'grams' ||
    u === 'ग्राम' ||
    u === 'पाव'
  ) {
    return 'gram';
  }
  if (
    u === 'l' ||
    u === 'ltr' ||
    u === 'ltrs' ||
    u === 'liter' ||
    u === 'liters' ||
    u === 'litres' ||
    u === 'लीटर' ||
    u === 'लिटर'
  ) {
    return 'litre';
  }
  if (u === 'millilitre' || u === 'milliliter' || u === 'मिली' || u === 'एमएल') {
    return 'ml';
  }
  if (
    u === 'pkt' ||
    u === 'pack' ||
    u === 'packs' ||
    u === 'packets' ||
    u === 'पैकेट' ||
    u === 'पाउच' ||
    u === 'pouch'
  ) {
    return 'packet';
  }
  if (
    u === 'pc' ||
    u === 'pcs' ||
    u === 'pieces' ||
    u === 'unit' ||
    u === 'units' ||
    u === 'bottle' ||
    u === 'bottles' ||
    u === 'jar' ||
    u === 'पीस' ||
    u === 'नग' ||
    u === 'बोतल'
  ) {
    return 'piece';
  }
  if (u === 'doz' || u === 'dzn' || u === 'दर्जन') {
    return 'dozen';
  }
  return '';
}

export function normalizeGroceryCategory(raw: unknown, itemName = ''): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    const exact = GROCERY_CATEGORIES.find((c) => c.toLowerCase() === trimmed.toLowerCase());
    if (exact) return exact;
  }

  const hint = `${typeof raw === 'string' ? raw : ''} ${itemName}`.toLowerCase();
  if (/(aata|atta|flour|wheat|rice|chawal|suji|sooji|rava|besan|maida|poha|oats|grain|आटा|चावल|सूजी|बेसन|मैदा|पोहा)/.test(hint)) {
    return 'Grains & Flour';
  }
  if (/(dal|lentil|toor|moong|chana|masoor|urad|rajma|chole|pulse|दाल|राजमा|छोले|चना)/.test(hint)) {
    return 'Pulses & Lentils';
  }
  if (/(oil|tel|ghee|mustard|sunflower|refined|butter|तेल|घी|मक्खन)/.test(hint)) {
    return 'Oil & Ghee';
  }
  if (/(masala|spice|haldi|turmeric|mirch|chilli|jeera|cumin|dhaniya|coriander|namak|salt|elaichi|हल्दी|मिर्च|जीरा|नमक|मसाला)/.test(hint)) {
    return 'Spices & Masala';
  }
  if (/(milk|doodh|dahi|curd|paneer|egg|anda|cheese|cream|dairy|दूध|दही|पनीर|अंडा)/.test(hint)) {
    return 'Dairy & Eggs';
  }
  if (/(onion|pyaz|potato|aloo|tomato|tamatar|ginger|garlic|fruit|apple|banana|veg|sabzi|प्याज|आलू|टमाटर|सब्जी|फल)/.test(hint)) {
    return 'Fruits & Vegetables';
  }
  if (/(tea|chai|coffee|juice|drink|beverage|चाय|कॉफी|जूस)/.test(hint)) {
    return 'Beverages';
  }
  if (/(biscuit|bread|noodle|maggi|chip|snack|bakery|cake|cookie|बिस्किट|ब्रेड|मैगी)/.test(hint)) {
    return 'Snacks & Bakery';
  }
  if (/(soap|sabun|shampoo|toothpaste|paste|brush|hair oil|face|personal|साबुन|शैम्पू|टूथपेस्ट)/.test(hint)) {
    return 'Personal Care';
  }
  if (/(detergent|surf|wash|cleaner|phenyl|harpic|broom|tissue|foil|cleaning|सर्फ|डिटर्जेंट|फिनाइल)/.test(hint)) {
    return 'Cleaning & Home';
  }
  return 'Other';
}

export function normalizeItemComparisonKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
    .trim();
}

export function clampConfidence(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 0.3;
  return Math.max(0, Math.min(1, Number(num.toFixed(2))));
}

function makeItemId(index: number): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `scan_${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 10)}_${index}`;
  }
  return `scan_${Date.now()}_${index}`;
}

export interface RawAIItem {
  originalText?: unknown;
  name?: unknown;
  quantity?: unknown;
  unit?: unknown;
  category?: unknown;
  confidence?: unknown;
  reviewStatus?: unknown;
  reviewReason?: unknown;
  crossedOut?: unknown;
}

export function sanitizeScannedItems(rawItems: unknown[]): ScannedGroceryItem[] {
  const seenNames = new Map<string, number>();

  return rawItems
    .map((entry, idx): ScannedGroceryItem | null => {
      if (!entry || typeof entry !== 'object') return null;
      const r = entry as RawAIItem;

      const originalText = typeof r.originalText === 'string' ? r.originalText.trim().slice(0, 200) : '';
      const rawName = typeof r.name === 'string' ? r.name.trim().slice(0, 80) : '';

      // Do NOT invent product names if completely missing
      if (!rawName && !originalText) return null;

      const name = rawName;
      const confidence = clampConfidence(r.confidence);

      // Parse quantity strictly: never invent missing quantities
      let quantity: number | null = null;
      if (typeof r.quantity === 'number' && Number.isFinite(r.quantity) && r.quantity > 0 && r.quantity <= 10000) {
        quantity = Number(r.quantity.toFixed(2));
      } else if (typeof r.quantity === 'string' && r.quantity.trim() !== '') {
        const parsed = Number(r.quantity.trim());
        if (Number.isFinite(parsed) && parsed > 0 && parsed <= 10000) {
          quantity = Number(parsed.toFixed(2));
        }
      }

      const unit = normalizeGroceryUnit(r.unit);
      const category = normalizeGroceryCategory(r.category, name || originalText);

      const isCrossedOut =
        r.crossedOut === true ||
        r.reviewStatus === 'crossed_out';

      const reasons: string[] = [];
      if (typeof r.reviewReason === 'string' && r.reviewReason.trim()) {
        reasons.push(r.reviewReason.trim().slice(0, 140));
      }

      let reviewStatus: ScanReviewStatus = 'ok';
      if (isCrossedOut) {
        reviewStatus = 'crossed_out';
        if (reasons.length === 0) reasons.push('Appears crossed out on the list.');
      } else {
        if (!name) {
          reviewStatus = 'needs_review';
          reasons.push('Product name is unclear — please enter it manually.');
        }
        if (quantity === null) {
          reviewStatus = 'needs_review';
          reasons.push('Quantity not detected — please specify before confirming.');
        }
        if (!unit) {
          reviewStatus = 'needs_review';
          reasons.push('Unit not clear — please select kg, litre, packet, etc.');
        }
        if (confidence < LOW_CONFIDENCE_THRESHOLD) {
          reviewStatus = 'needs_review';
          if (!reasons.some((x) => x.toLowerCase().includes('confidence') || x.toLowerCase().includes('unclear'))) {
            reasons.push('Low recognition confidence — please verify handwriting.');
          }
        }
        if (r.reviewStatus === 'needs_review' && reviewStatus === 'ok') {
          reviewStatus = 'needs_review';
          if (reasons.length === 0) reasons.push('Marked for manual review.');
        }
      }

      // Duplicate detection among non-crossed-out items with recognized names
      if (reviewStatus !== 'crossed_out' && name) {
        const key = normalizeItemComparisonKey(name);
        if (key) {
          if (seenNames.has(key)) {
            reviewStatus = 'duplicate';
            reasons.push(`Possible duplicate of item #${(seenNames.get(key) ?? 0) + 1}.`);
          } else {
            seenNames.set(key, idx);
          }
        }
      }

      return {
        id: makeItemId(idx),
        originalText,
        name,
        quantity,
        unit,
        category,
        confidence,
        reviewStatus,
        reviewReason: Array.from(new Set(reasons)).join(' '),
        skipped: reviewStatus === 'crossed_out',
        confirmed: reviewStatus === 'ok',
      };
    })
    .filter((item): item is ScannedGroceryItem => item !== null);
}

export function sanitizeScanResponse(raw: unknown, modelUsed: string): GroceryScanResponse {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as {
    items?: unknown;
    summaryNote?: unknown;
    imageQuality?: unknown;
    detectedLanguages?: unknown;
  };

  const itemsArray = Array.isArray(obj.items) ? obj.items : [];
  const items = sanitizeScannedItems(itemsArray);

  const rawQuality = typeof obj.imageQuality === 'string' ? obj.imageQuality.toLowerCase().trim() : '';
  const imageQuality: GroceryScanResponse['imageQuality'] =
    rawQuality === 'clear' || rawQuality === 'fair' || rawQuality === 'poor' || rawQuality === 'empty'
      ? rawQuality
      : items.length === 0
        ? 'empty'
        : items.some((i) => i.confidence < LOW_CONFIDENCE_THRESHOLD)
          ? 'fair'
          : 'clear';

  const detectedLanguages = Array.isArray(obj.detectedLanguages)
    ? obj.detectedLanguages
        .filter((l): l is string => typeof l === 'string' && l.trim().length > 0)
        .slice(0, 6)
    : [];

  const summaryNote =
    typeof obj.summaryNote === 'string' && obj.summaryNote.trim()
      ? obj.summaryNote.trim().slice(0, 260)
      : '';

  return {
    items,
    summaryNote,
    imageQuality,
    detectedLanguages,
    modelUsed,
  };
}

export interface ReviewGateStatus {
  allowed: boolean;
  activeCount: number;
  unreviewedCount: number;
  missingFieldCount: number;
  crossedOutActiveCount: number;
  duplicateUnresolvedCount: number;
  blockerReason: string;
}

/**
 * Strictly blocks saving/creating a grocery list from scanned or voice-parsed items
 * until every non-skipped item has a valid name, positive quantity, valid unit,
 * and every uncertain/duplicate item has been explicitly reviewed/confirmed or skipped.
 */
export function canConfirmScannedList(items: ScannedGroceryItem[]): ReviewGateStatus {
  const active = items.filter((it) => !it.skipped);
  if (active.length === 0) {
    return {
      allowed: false,
      activeCount: 0,
      unreviewedCount: 0,
      missingFieldCount: 0,
      crossedOutActiveCount: 0,
      duplicateUnresolvedCount: 0,
      blockerReason: 'No items selected. Keep at least one item or add a missing item.',
    };
  }

  let unreviewedCount = 0;
  let missingFieldCount = 0;
  let crossedOutActiveCount = 0;
  let duplicateUnresolvedCount = 0;

  for (const it of active) {
    const validName = it.name.trim().length > 0;
    const validQty = typeof it.quantity === 'number' && Number.isFinite(it.quantity) && it.quantity > 0;
    const validUnit = (GROCERY_UNITS as string[]).includes(it.unit);

    if (!validName || !validQty || !validUnit) {
      missingFieldCount += 1;
      continue;
    }

    if (it.reviewStatus === 'crossed_out' && !it.confirmed) {
      crossedOutActiveCount += 1;
      continue;
    }

    if (it.reviewStatus === 'duplicate' && !it.confirmed) {
      duplicateUnresolvedCount += 1;
      continue;
    }

    if (it.reviewStatus === 'needs_review' && !it.confirmed) {
      unreviewedCount += 1;
    }
  }

  const totalIssues =
    missingFieldCount + unreviewedCount + crossedOutActiveCount + duplicateUnresolvedCount;

  if (totalIssues > 0) {
    const parts: string[] = [];
    if (missingFieldCount > 0) parts.push(`${missingFieldCount} item(s) missing name, quantity, or unit`);
    if (unreviewedCount > 0) parts.push(`${unreviewedCount} uncertain item(s) need review`);
    if (duplicateUnresolvedCount > 0) parts.push(`${duplicateUnresolvedCount} duplicate item(s) need review`);
    if (crossedOutActiveCount > 0) parts.push(`${crossedOutActiveCount} crossed-out item(s) need review`);
    return {
      allowed: false,
      activeCount: active.length,
      unreviewedCount,
      missingFieldCount,
      crossedOutActiveCount,
      duplicateUnresolvedCount,
      blockerReason: parts.join(' • '),
    };
  }

  return {
    allowed: true,
    activeCount: active.length,
    unreviewedCount: 0,
    missingFieldCount: 0,
    crossedOutActiveCount: 0,
    duplicateUnresolvedCount: 0,
    blockerReason: '',
  };
}
