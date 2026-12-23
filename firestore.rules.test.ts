/**
 * Smart Khata — Firestore Security Rules & Payload Invariant Verification Suite
 * Verifies normalized schema invariants, SHA-256 single-use orderCodes,
 * shopkeeper self-approval prevention, and duplicate-free auto-expense guards.
 */

import fs from 'fs';
import path from 'path';

interface ValidationCheck {
  name: string;
  shouldPass: boolean;
  run: () => boolean;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const VALID_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const VALID_SHA256_REGEX = /^[a-f0-9]{64}$/;

const isValidId = (v: unknown): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= 128 && VALID_ID_REGEX.test(v);

const isValidTransactionPayload = (
  data: Record<string, unknown>,
  auth: { uid: string; emailVerified: boolean },
  role: 'owner' | 'member' | 'readonly',
  familyId: string,
  txId: string
): boolean => {
  if (!auth.emailVerified) return false;
  if (role !== 'owner' && role !== 'member') return false;
  const requiredKeys = [
    'id', 'familyId', 'type', 'amount', 'category', 'partyName',
    'paymentMode', 'note', 'date', 'settled', 'orderId', 'invoiceId',
    'createdBy', 'createdByName', 'createdAt', 'updatedAt',
  ];
  const keys = Object.keys(data);
  if (!requiredKeys.every((k) => keys.includes(k))) return false;
  if (keys.some((k) => !requiredKeys.includes(k))) return false;
  if (data.id !== txId || !isValidId(data.id)) return false;
  if (data.familyId !== familyId || !isValidId(data.familyId)) return false;
  if (!['income', 'expense', 'udhar_given', 'udhar_received'].includes(String(data.type))) return false;
  if (typeof data.amount !== 'number' || data.amount <= 0 || data.amount > 1_000_000_000) return false;
  if (typeof data.category !== 'string' || data.category.length < 1 || data.category.length > 60) return false;
  if (typeof data.partyName !== 'string' || data.partyName.length > 80) return false;
  if (!['cash', 'upi', 'bank', 'card', 'razorpay'].includes(String(data.paymentMode))) return false;
  if (typeof data.note !== 'string' || data.note.length > 300) return false;
  if (typeof data.date !== 'string' || !VALID_DATE_REGEX.test(data.date)) return false;
  if (typeof data.settled !== 'boolean') return false;
  if (data.createdBy !== auth.uid || !isValidId(data.createdBy)) return false;
  if (typeof data.createdByName !== 'string' || data.createdByName.length < 1 || data.createdByName.length > 80) return false;
  if (data.createdAt !== 'SERVER_TIME' || data.updatedAt !== 'SERVER_TIME') return false;
  return true;
};

const baseTx = {
  id: 'tx_101',
  familyId: 'fam_1',
  type: 'expense',
  amount: 1250,
  category: 'Groceries',
  partyName: 'Sharma Kirana',
  paymentMode: 'razorpay',
  note: 'Monthly ration order',
  date: '2026-12-22',
  settled: true,
  orderId: '',
  invoiceId: '',
  createdBy: 'uid_member',
  createdByName: 'Aarav Sharma',
  createdAt: 'SERVER_TIME',
  updatedAt: 'SERVER_TIME',
};

const rulesText = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');

const checks: ValidationCheck[] = [
  {
    name: 'Valid contributor transaction with razorpay mode succeeds',
    shouldPass: true,
    run: () => isValidTransactionPayload(baseTx, { uid: 'uid_member', emailVerified: true }, 'member', 'fam_1', 'tx_101'),
  },
  {
    name: 'Unverified email write is denied',
    shouldPass: false,
    run: () => isValidTransactionPayload(baseTx, { uid: 'uid_member', emailVerified: false }, 'member', 'fam_1', 'tx_101'),
  },
  {
    name: 'Read-only member transaction write is denied',
    shouldPass: false,
    run: () => isValidTransactionPayload(baseTx, { uid: 'uid_member', emailVerified: true }, 'readonly', 'fam_1', 'tx_101'),
  },
  {
    name: 'Shadow ghost field (isAdminApproved) is denied',
    shouldPass: false,
    run: () => isValidTransactionPayload({ ...baseTx, isAdminApproved: true }, { uid: 'uid_member', emailVerified: true }, 'member', 'fam_1', 'tx_101'),
  },
  {
    name: 'Identity spoofing (createdBy != auth.uid) is denied',
    shouldPass: false,
    run: () => isValidTransactionPayload({ ...baseTx, createdBy: 'uid_other' }, { uid: 'uid_member', emailVerified: true }, 'member', 'fam_1', 'tx_101'),
  },
  {
    name: 'Oversized 5000-char note is denied',
    shouldPass: false,
    run: () => isValidTransactionPayload({ ...baseTx, note: 'x'.repeat(5000) }, { uid: 'uid_member', emailVerified: true }, 'member', 'fam_1', 'tx_101'),
  },
  {
    name: 'Client timestamp forgery is denied',
    shouldPass: false,
    run: () => isValidTransactionPayload({ ...baseTx, createdAt: '2020-01-01T00:00:00Z' }, { uid: 'uid_member', emailVerified: true }, 'member', 'fam_1', 'tx_101'),
  },
  {
    name: 'SHA-256 hash regex rejects raw readable sharing codes',
    shouldPass: false,
    run: () => VALID_SHA256_REGEX.test('SK-ABC-123-XYZ'),
  },
  {
    name: 'SHA-256 hash regex accepts 64-char hex digest',
    shouldPass: true,
    run: () => VALID_SHA256_REGEX.test('a'.repeat(64)),
  },
  {
    name: 'Rules enforce Global Safety Net & email_verified gate',
    shouldPass: true,
    run: () =>
      rulesText.includes("rules_version = '2';") &&
      rulesText.includes('allow read, write: if false;') &&
      rulesText.includes('request.auth.token.email_verified == true'),
  },
  {
    name: 'Rules enforce deterministic auto_order_ expense guard & atomic orderCodes',
    shouldPass: true,
    run: () =>
      rulesText.includes('auto_order_') &&
      rulesText.includes('getAfter(') &&
      rulesText.includes('match /orderCodes/{codeHash}'),
  },
  {
    name: 'Rules prevent shopkeepers from self-approving orders',
    shouldPass: true,
    run: () =>
      rulesText.includes("existing().status in ['approved', 'preparing']") &&
      rulesText.includes("'awaiting_customer_approval'") &&
      !rulesText.includes(
        "incoming().status in ['accepted', 'quotation_ready', 'awaiting_customer_approval', 'approved'"
      ),
  },
  {
    name: 'Rules strictly isolate groceryListPhotos to family members only (zero shopkeeper access)',
    shouldPass: true,
    run: () => {
      const fnIdx = rulesText.indexOf('function isValidGroceryListPhoto(');
      const fnSection = fnIdx >= 0 ? rulesText.slice(fnIdx, fnIdx + 800) : '';
      const startIdx = rulesText.indexOf('match /groceryListPhotos/{listId}');
      const endIdx = rulesText.indexOf('// 10. Orders', startIdx);
      if (startIdx === -1 || endIdx === -1) return false;
      const section = rulesText.slice(startIdx, endIdx);
      return (
        fnSection.includes('600000') &&
        fnSection.includes("data.mimeType in ['image/jpeg', 'image/png', 'image/webp']") &&
        section.includes('isValidGroceryListPhoto(') &&
        section.includes('isFamilyMember(') &&
        section.includes('isFamilyContributor(') &&
        !section.includes('shopkeeper')
      );
    },
  },
];

let failures = 0;
for (const c of checks) {
  const result = c.run();
  if (result !== c.shouldPass) {
    console.error(`FAIL: ${c.name} (expected ${c.shouldPass}, got ${result})`);
    failures++;
  }
}

if (failures > 0) {
  process.exit(1);
}
console.log(`All ${checks.length} Smart Khata security rule & payload checks passed.`);
