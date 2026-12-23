/**
 * Smart Khata — AI Grocery List Scanner & Voice Parser Validation Suite
 * Tests clear/poor handwriting, Hindi, English, Hinglish, mixed units,
 * blurry/empty responses, multiple items, missing quantities, crossed-out items,
 * duplicates, image MIME/size limits, and strict review-gate enforcement.
 */

import {
  canConfirmScannedList,
  estimateBase64Bytes,
  normalizeGroceryCategory,
  normalizeGroceryUnit,
  sanitizeScanResponse,
  validateScanImageFile,
} from './src/lib/groceryScanValidation.ts';

interface TestCase {
  name: string;
  run: () => boolean;
}

const tests: TestCase[] = [
  {
    name: 'Image validation accepts JPG, PNG, WebP within 8 MB',
    run: () =>
      validateScanImageFile('image/jpeg', 1_200_000).ok &&
      validateScanImageFile('image/png', 500_000).ok &&
      validateScanImageFile('image/webp', 2_500_000).ok,
  },
  {
    name: 'Image validation rejects unsupported MIME types, empty files, and >8 MB uploads',
    run: () =>
      !validateScanImageFile('image/svg+xml', 1000).ok &&
      !validateScanImageFile('application/pdf', 1000).ok &&
      !validateScanImageFile('image/jpeg', 0).ok &&
      !validateScanImageFile('image/jpeg', 9 * 1024 * 1024).ok,
  },
  {
    name: 'estimateBase64Bytes accurately calculates decoded payload length',
    run: () => estimateBase64Bytes(Buffer.from('hello world').toString('base64')) === 11,
  },
  {
    name: 'Unit normalization handles English, Hindi, and Hinglish mixed units',
    run: () =>
      normalizeGroceryUnit('kilo') === 'kg' &&
      normalizeGroceryUnit('किलो') === 'kg' &&
      normalizeGroceryUnit('gm') === 'gram' &&
      normalizeGroceryUnit('ग्राम') === 'gram' &&
      normalizeGroceryUnit('litres') === 'litre' &&
      normalizeGroceryUnit('लीटर') === 'litre' &&
      normalizeGroceryUnit('मिली') === 'ml' &&
      normalizeGroceryUnit('पैकेट') === 'packet' &&
      normalizeGroceryUnit('दर्जन') === 'dozen' &&
      normalizeGroceryUnit('बोतल') === 'piece' &&
      normalizeGroceryUnit('unknown_unit') === '',
  },
  {
    name: 'Category normalization classifies Hindi/Hinglish household groceries',
    run: () =>
      normalizeGroceryCategory('', 'aata') === 'Grains & Flour' &&
      normalizeGroceryCategory('', 'तोोर दाल') === 'Pulses & Lentils' &&
      normalizeGroceryCategory('', '2 litre tel') === 'Oil & Ghee' &&
      normalizeGroceryCategory('', 'हल्दी') === 'Spices & Masala' &&
      normalizeGroceryCategory('', 'दूध') === 'Dairy & Eggs' &&
      normalizeGroceryCategory('', 'सर्फ') === 'Cleaning & Home',
  },
  {
    name: 'Clear handwriting (English + Hinglish + Hindi) passes review gate directly',
    run: () => {
      const res = sanitizeScanResponse(
        {
          imageQuality: 'clear',
          detectedLanguages: ['English', 'Hindi', 'Hinglish'],
          summaryNote: 'Clean handwritten list.',
          items: [
            { originalText: '5 kg aata', name: 'Aata', quantity: 5, unit: 'kg', category: 'Grains & Flour', confidence: 0.96, crossedOut: false, reviewStatus: 'ok', reviewReason: '' },
            { originalText: '2 litre tel', name: 'Cooking Oil', quantity: 2, unit: 'litre', category: 'Oil & Ghee', confidence: 0.94, crossedOut: false, reviewStatus: 'ok', reviewReason: '' },
            { originalText: 'चीनी 2 किलो', name: 'Sugar', quantity: 2, unit: 'किलो', category: 'Other', confidence: 0.91, crossedOut: false, reviewStatus: 'ok', reviewReason: '' },
            { originalText: 'दाल 1 किलो', name: 'Dal', quantity: 1, unit: 'kg', category: 'Pulses & Lentils', confidence: 0.9, crossedOut: false, reviewStatus: 'ok', reviewReason: '' },
          ],
        },
        'gemini-helium'
      );
      const gate = canConfirmScannedList(res.items);
      return (
        res.items.length === 4 &&
        res.items[2].unit === 'kg' &&
        res.items.every((i) => i.reviewStatus === 'ok') &&
        gate.allowed === true &&
        gate.activeCount === 4
      );
    },
  },
  {
    name: 'Poor handwriting (low confidence) triggers needs_review and blocks confirmation',
    run: () => {
      const res = sanitizeScanResponse(
        {
          imageQuality: 'poor',
          detectedLanguages: ['Hinglish'],
          summaryNote: 'Handwriting is smudged on line 1.',
          items: [
            { originalText: '2 k? ch?ni', name: 'Sugar', quantity: 2, unit: 'kg', category: 'Other', confidence: 0.45, crossedOut: false, reviewStatus: 'ok', reviewReason: '' },
          ],
        },
        'gemini-helium'
      );
      const gateBefore = canConfirmScannedList(res.items);
      // After explicit user confirmation
      res.items[0].confirmed = true;
      const gateAfter = canConfirmScannedList(res.items);
      return (
        res.items[0].reviewStatus === 'needs_review' &&
        !gateBefore.allowed &&
        gateBefore.unreviewedCount === 1 &&
        gateAfter.allowed
      );
    },
  },
  {
    name: 'Missing quantity is NEVER invented and blocks confirmation until filled',
    run: () => {
      const res = sanitizeScanResponse(
        {
          imageQuality: 'fair',
          detectedLanguages: ['English'],
          summaryNote: '',
          items: [
            { originalText: 'Rice', name: 'Rice', unit: 'kg', category: 'Grains & Flour', confidence: 0.93, crossedOut: false, reviewStatus: 'ok', reviewReason: '' },
          ],
        },
        'gemini-helium'
      );
      const initialQty = res.items[0].quantity;
      const gateBefore = canConfirmScannedList(res.items);
      res.items[0].quantity = 5;
      res.items[0].confirmed = true;
      const gateAfter = canConfirmScannedList(res.items);
      return (
        initialQty === null &&
        res.items[0].reviewStatus === 'needs_review' &&
        !gateBefore.allowed &&
        gateBefore.missingFieldCount === 1 &&
        gateAfter.allowed
      );
    },
  },
  {
    name: 'Empty / blurry image produces empty list and blocks saving',
    run: () => {
      const res = sanitizeScanResponse(
        {
          imageQuality: 'empty',
          detectedLanguages: [],
          summaryNote: 'No readable grocery text detected.',
          items: [],
        },
        'gemini-helium'
      );
      const gate = canConfirmScannedList(res.items);
      return res.items.length === 0 && res.imageQuality === 'empty' && !gate.allowed;
    },
  },
  {
    name: 'Crossed-out item defaults to skipped; restoring it requires explicit review',
    run: () => {
      const res = sanitizeScanResponse(
        {
          imageQuality: 'clear',
          detectedLanguages: ['English'],
          summaryNote: '',
          items: [
            { originalText: 'Milk 1 litre', name: 'Milk', quantity: 1, unit: 'litre', category: 'Dairy & Eggs', confidence: 0.95, crossedOut: false, reviewStatus: 'ok', reviewReason: '' },
            { originalText: '~~Salt 1 packet~~', name: 'Salt', quantity: 1, unit: 'packet', category: 'Spices & Masala', confidence: 0.88, crossedOut: true, reviewStatus: 'crossed_out', reviewReason: 'Struck through' },
          ],
        },
        'gemini-helium'
      );
      const wasSkippedInitially = res.items[1].skipped;
      const initialGate = canConfirmScannedList(res.items);
      // Restoring crossed-out item without confirming blocks the gate
      res.items[1].skipped = false;
      const restoredGate = canConfirmScannedList(res.items);
      return (
        wasSkippedInitially === true &&
        initialGate.allowed === true &&
        initialGate.activeCount === 1 &&
        !restoredGate.allowed &&
        restoredGate.crossedOutActiveCount === 1
      );
    },
  },
  {
    name: 'Duplicate entries are flagged and block confirmation until resolved or skipped',
    run: () => {
      const res = sanitizeScanResponse(
        {
          imageQuality: 'clear',
          detectedLanguages: ['English', 'Hindi'],
          summaryNote: '',
          items: [
            { originalText: '2 kg sugar', name: 'Sugar', quantity: 2, unit: 'kg', category: 'Other', confidence: 0.95, crossedOut: false, reviewStatus: 'ok', reviewReason: '' },
            { originalText: '1 kg sugar', name: 'sugar', quantity: 1, unit: 'kg', category: 'Other', confidence: 0.94, crossedOut: false, reviewStatus: 'ok', reviewReason: '' },
          ],
        },
        'gemini-helium'
      );
      const gateBefore = canConfirmScannedList(res.items);
      res.items[1].skipped = true;
      const gateAfter = canConfirmScannedList(res.items);
      return (
        res.items[1].reviewStatus === 'duplicate' &&
        !gateBefore.allowed &&
        gateBefore.duplicateUnresolvedCount === 1 &&
        gateAfter.allowed &&
        gateAfter.activeCount === 1
      );
    },
  },
];

let failed = 0;
for (const t of tests) {
  if (!t.run()) {
    console.error(`FAIL: ${t.name}`);
    failed++;
  }
}

if (failed > 0) {
  process.exit(1);
}
console.log(`All ${tests.length} Smart Khata AI grocery scanner validation tests passed.`);
