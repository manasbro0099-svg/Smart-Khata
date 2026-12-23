import type { Timestamp } from 'firebase/firestore';

export type Language = 'en' | 'hi';
export type AccountType = 'family' | 'shopkeeper' | 'admin';
export type FamilyRole = 'owner' | 'member' | 'readonly';
export type CurrencyCode = 'INR' | 'USD';
export type TransactionType = 'income' | 'expense' | 'udhar_given' | 'udhar_received';
export type PaymentMode = 'cash' | 'upi' | 'bank' | 'card' | 'razorpay';
export type GroceryUnit = 'kg' | 'gram' | 'litre' | 'ml' | 'packet' | 'piece' | 'dozen';
export type OrderStatus =
  | 'draft'
  | 'shared'
  | 'accepted'
  | 'quotation_ready'
  | 'awaiting_customer_approval'
  | 'approved'
  | 'rejected'
  | 'preparing'
  | 'ready'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';
export type OrderPaymentMethod = 'unset' | 'cod' | 'razorpay';
export type OrderPaymentStatus = 'unpaid' | 'pending' | 'paid' | 'failed';
export type ItemAvailability = 'pending' | 'available' | 'unavailable' | 'partial';
export type NotificationType = 'order' | 'quotation' | 'status' | 'payment' | 'family' | 'system';

export const ADMIN_EMAIL = 'manasbro0099@gmail.com';

export const BLUEPRINT_LIMITS = {
  MAX_ID_LEN: 128,
  MAX_NAME_LEN: 80,
  MAX_EMAIL_LEN: 160,
  MAX_CATEGORY_LEN: 60,
  MAX_PARTY_LEN: 80,
  MAX_NOTE_LEN: 300,
  MAX_ADDRESS_LEN: 200,
  MIN_INVITE_CODE_LEN: 6,
  MAX_INVITE_CODE_LEN: 24,
  MAX_AMOUNT: 1_000_000_000,
  VALID_ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  VALID_INVITE_REGEX: /^[A-Z0-9-]+$/,
  VALID_DATE_REGEX: /^\d{4}-\d{2}-\d{2}$/,
} as const;

export const GROCERY_UNITS: GroceryUnit[] = [
  'kg',
  'gram',
  'litre',
  'ml',
  'packet',
  'piece',
  'dozen',
];

export const GROCERY_CATEGORIES = [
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
] as const;

export const SAMPLE_GROCERY_ITEMS: { name: string; quantity: number; unit: GroceryUnit; category: string }[] = [
  { name: 'Wheat flour', quantity: 5, unit: 'kg', category: 'Grains & Flour' },
  { name: 'Rice', quantity: 10, unit: 'kg', category: 'Grains & Flour' },
  { name: 'Sugar', quantity: 2, unit: 'kg', category: 'Other' },
  { name: 'Cooking oil', quantity: 2, unit: 'litre', category: 'Oil & Ghee' },
  { name: 'Toor dal', quantity: 2, unit: 'kg', category: 'Pulses & Lentils' },
];

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  'draft',
  'shared',
  'accepted',
  'quotation_ready',
  'awaiting_customer_approval',
  'approved',
  'preparing',
  'ready',
  'out_for_delivery',
  'delivered',
];

export interface UserProfile {
  uid: string;
  displayName: string;
  accountType: AccountType;
  activeFamilyId: string;
  shopId: string;
  language: Language;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Family {
  id: string;
  name: string;
  currency: CurrencyCode;
  inviteCode: string;
  ownerId: string;
  monthlyBudget: number;
  preferredShopId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FamilyMember {
  id: string; // familyId_uid
  uid: string;
  familyId: string;
  displayName: string;
  role: FamilyRole;
  inviteCode: string;
  emailInviteId: string;
  joinedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Transaction {
  id: string;
  familyId: string;
  type: TransactionType;
  amount: number;
  category: string;
  partyName: string;
  paymentMode: PaymentMode;
  note: string;
  date: string;
  settled: boolean;
  orderId: string;
  invoiceId: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Budget {
  id: string;
  familyId: string;
  category: string;
  monthlyLimit: number;
  updatedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Shop {
  id: string;
  ownerId: string;
  name: string;
  ownerName: string;
  phone: string;
  address: string;
  city: string;
  category: string;
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GroceryList {
  id: string;
  familyId: string;
  name: string;
  preferredShopId: string;
  preferredShopName: string;
  isTemplate: boolean;
  itemCount: number;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GroceryItem {
  id: string;
  listId: string;
  familyId: string;
  name: string;
  category: string;
  quantity: number;
  unit: GroceryUnit;
  isFavourite: boolean;
  purchaseCount: number;
  note: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Order {
  id: string;
  familyId: string;
  familyName: string;
  listId: string;
  listName: string;
  shopkeeperId: string;
  shopId: string;
  shopName: string;
  status: OrderStatus;
  paymentMethod: OrderPaymentMethod;
  paymentStatus: OrderPaymentStatus;
  subtotal: number;
  extraCharges: number;
  grandTotal: number;
  itemCount: number;
  notes: string;
  activeCodeHash: string;
  activeCodePreview: string;
  expenseTxId: string;
  invoiceId: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OrderItem {
  id: string;
  orderId: string;
  familyId: string;
  name: string;
  category: string;
  requestedQty: number;
  availableQty: number;
  unit: GroceryUnit;
  unitPrice: number;
  totalPrice: number;
  availability: ItemAvailability;
  alternativeName: string;
  alternativePrice: number;
  alternativeAccepted: boolean;
  note: string;
  updatedAt?: Timestamp;
}

export interface OrderHistoryEvent {
  id: string;
  actorUid: string;
  actorName: string;
  action: string;
  detail: string;
  createdAt?: Timestamp;
}

export interface OrderCode {
  codeHash: string;
  orderId: string;
  familyId: string;
  codePreview: string;
  active: boolean;
  usedCount: number;
  maxUses: number;
  redeemedBy: string;
  expiresAt?: Timestamp;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  familyId: string;
  shopkeeperId: string;
  method: 'cod' | 'razorpay';
  amount: number;
  currency: 'INR';
  status: 'pending' | 'paid' | 'failed';
  razorpayOrderId: string;
  razorpayPaymentId: string;
  verificationRef: string;
  mode: 'cod' | 'test' | 'live' | 'sandbox_simulation';
  recordedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  orderId: string;
  familyId: string;
  familyName: string;
  shopkeeperId: string;
  shopId: string;
  shopName: string;
  shopAddress: string;
  shopPhone: string;
  subtotal: number;
  extraCharges: number;
  grandTotal: number;
  paymentMethod: 'cod' | 'razorpay';
  paymentStatus: 'pending' | 'paid' | 'failed';
  createdAt?: Timestamp;
}

export interface AppNotification {
  id: string;
  recipientUid: string;
  familyId: string;
  orderId: string;
  titleEn: string;
  titleHi: string;
  bodyEn: string;
  bodyHi: string;
  type: NotificationType;
  read: boolean;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  familyId: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt?: Timestamp;
}

export interface EmailInvite {
  id: string;
  familyId: string;
  familyName: string;
  familyOwnerId: string;
  invitedEmail: string;
  role: 'member' | 'readonly';
  status: 'pending' | 'accepted' | 'revoked';
  invitedBy: string;
  acceptedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface InviteCodeDoc {
  code: string;
  familyId: string;
  familyName: string;
  defaultRole: 'member' | 'readonly';
  active: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type FamilyTab =
  | 'overview'
  | 'transactions'
  | 'grocery'
  | 'orders'
  | 'invoices'
  | 'udhar'
  | 'budgets'
  | 'family'
  | 'notifications'
  | 'settings';

export type ShopkeeperTab =
  | 'overview'
  | 'receive'
  | 'orders'
  | 'invoices'
  | 'profile'
  | 'notifications';

export type AdminTab = 'overview' | 'users' | 'shops' | 'families' | 'orders' | 'audit';

export type CreateGroceryMode = 'manual' | 'scan' | 'voice';
export type ScanReviewStatus = 'ok' | 'needs_review' | 'crossed_out' | 'duplicate';

export interface ScannedGroceryItem {
  id: string;
  originalText: string;
  name: string;
  quantity: number | null;
  unit: GroceryUnit | '';
  category: string;
  confidence: number; // 0..1
  reviewStatus: ScanReviewStatus;
  reviewReason: string;
  skipped: boolean;
  confirmed: boolean;
}

export interface GroceryScanResponse {
  items: ScannedGroceryItem[];
  summaryNote: string;
  imageQuality: 'clear' | 'fair' | 'poor' | 'empty';
  detectedLanguages: string[];
  modelUsed: string;
}

export interface GroceryListPhoto {
  id: string; // matches listId
  listId: string;
  familyId: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  dataUrl: string;
  uploadedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

