import { auth } from '@/src/lib/firebase';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('You must be signed in to perform this action.');
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function apiPost<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const headers = await getAuthHeaders();
  const res = await fetch(path, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.message || data.error || `Request failed (${res.status})`);
  }
  return data;
}

async function apiGet<T>(path: string): Promise<T> {
  const headers = await getAuthHeaders();
  const res = await fetch(path, { method: 'GET', headers });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.message || data.error || `Request failed (${res.status})`);
  }
  return data;
}

export interface GeneratedOrderCode {
  code: string;
  codeHash: string;
  codePreview: string;
  expiryHours: number;
  expiresAtMs: number;
}

export async function requestSecureOrderCode(expiryHours = 24): Promise<GeneratedOrderCode> {
  return apiPost<GeneratedOrderCode>('/api/orders/generate-code', { expiryHours });
}

export async function requestOrderCodeHash(code: string): Promise<{ normalizedCode: string; codeHash: string }> {
  return apiPost<{ normalizedCode: string; codeHash: string }>('/api/orders/hash-code', { code });
}

export interface PaymentConfig {
  razorpayConfigured: boolean;
  keyId: string | null;
  mode: 'test' | 'live' | 'sandbox_simulation';
}

export async function fetchPaymentConfig(): Promise<PaymentConfig> {
  return apiGet<PaymentConfig>('/api/payments/config');
}

export interface CreateRazorpayOrderResult {
  mode: 'test' | 'live' | 'sandbox_simulation';
  razorpayConfigured: boolean;
  keyId: string | null;
  razorpayOrderId: string;
  amountPaise: number;
  currency: 'INR';
  simulatedPaymentId?: string;
  simulatedSignature?: string;
}

export async function createBackendPaymentOrder(params: {
  orderId: string;
  amountInr: number;
}): Promise<CreateRazorpayOrderResult> {
  return apiPost<CreateRazorpayOrderResult>('/api/payments/razorpay/create-order', params);
}

export interface VerifyPaymentResult {
  verified: boolean;
  mode: 'test' | 'live' | 'sandbox_simulation';
  verificationRef: string;
  verifiedAt: string;
}

export async function verifyBackendPayment(params: {
  mode: 'razorpay' | 'sandbox_simulation';
  orderId: string;
  amountInr: number;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): Promise<VerifyPaymentResult> {
  return apiPost<VerifyPaymentResult>('/api/payments/razorpay/verify', params);
}

export async function scanGroceryListImage(params: {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  imageBase64: string;
  language: 'en' | 'hi';
}): Promise<import('@/src/types/khata').GroceryScanResponse> {
  return apiPost<import('@/src/types/khata').GroceryScanResponse>('/api/grocery/scan-image', params);
}

export async function parseVoiceGroceryText(params: {
  transcript: string;
  language: 'en' | 'hi';
}): Promise<import('@/src/types/khata').GroceryScanResponse> {
  return apiPost<import('@/src/types/khata').GroceryScanResponse>('/api/grocery/parse-voice', params);
}

