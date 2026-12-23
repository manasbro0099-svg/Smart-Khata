import type { User } from 'firebase/auth';
import { updateProfile } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { requestOrderCodeHash, requestSecureOrderCode } from '@/src/lib/api';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import {
  ADMIN_EMAIL,
  BLUEPRINT_LIMITS,
  SAMPLE_GROCERY_ITEMS,
  type AccountType,
  type CurrencyCode,
  type EmailInvite,
  type Family,
  type GroceryItem,
  type GroceryList,
  type GroceryListPhoto,
  type GroceryUnit,
  type InviteCodeDoc,
  type ItemAvailability,
  type Language,
  type NotificationType,
  type Order,
  type OrderCode,
  type OrderItem,
  type OrderStatus,
  type PaymentMode,
  type Shop,
  type Transaction,
  type TransactionType,
  type UserProfile,
} from '@/src/types/khata';

function clean(input: string, maxLen: number): string {
  return input.trim().slice(0, maxLen);
}

function genId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
}

function genInviteCode(len = 10): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const arr = new Uint32Array(len - 2);
  crypto.getRandomValues(arr);
  let out = 'SK';
  for (let i = 0; i < arr.length; i++) out += chars[arr[i] % chars.length];
  return out;
}

export function memberKey(familyId: string, uid: string): string {
  return `${familyId}_${uid}`;
}

async function writeAuditLog(params: {
  actorUid: string;
  familyId?: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
}): Promise<void> {
  const id = genId('log');
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      actorUid: params.actorUid,
      familyId: params.familyId || '',
      action: clean(params.action, 60),
      targetType: clean(params.targetType, 40),
      targetId: clean(params.targetId, 128),
      summary: clean(params.summary, 240),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit write
  }
}

export async function createNotification(params: {
  recipientUid: string;
  createdBy: string;
  familyId?: string;
  orderId?: string;
  titleEn: string;
  titleHi: string;
  bodyEn: string;
  bodyHi: string;
  type: NotificationType;
}): Promise<void> {
  if (!params.recipientUid) return;
  const id = genId('ntf');
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      recipientUid: params.recipientUid,
      familyId: params.familyId || '',
      orderId: params.orderId || '',
      titleEn: clean(params.titleEn, 120),
      titleHi: clean(params.titleHi, 120),
      bodyEn: clean(params.bodyEn, 300),
      bodyHi: clean(params.bodyHi, 300),
      type: params.type,
      read: false,
      createdBy: params.createdBy,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking notification
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function markAllNotificationsRead(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const batch = writeBatch(db);
  for (const id of ids.slice(0, 50)) {
    batch.update(doc(db, 'notifications', id), { read: true });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

// --- User Profile ---
export async function ensureUserDocuments(
  user: User,
  preferredLang: Language,
  preferredAccountType?: AccountType
): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');
  const normalizedEmail = clean((user.email || '').toLowerCase(), BLUEPRINT_LIMITS.MAX_EMAIL_LEN);
  const isBootstrappedAdmin = normalizedEmail === ADMIN_EMAIL.toLowerCase();

  try {
    const privateSnap = await getDoc(privateRef);
    if (!privateSnap.exists() && normalizedEmail) {
      await setDoc(privateRef, {
        uid: user.uid,
        email: normalizedEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existing = snap.data() as Partial<UserProfile> & { email?: string };
      const resolvedAccountType: AccountType = isBootstrappedAdmin
        ? 'admin'
        : existing.accountType === 'shopkeeper' || existing.accountType === 'family' || existing.accountType === 'admin'
          ? existing.accountType
          : preferredAccountType === 'shopkeeper'
            ? 'shopkeeper'
            : 'family';
      const resolvedShopId = typeof existing.shopId === 'string' ? existing.shopId : '';
      const resolvedFamilyId = typeof existing.activeFamilyId === 'string' ? existing.activeFamilyId : '';
      const resolvedDisplayName = clean(
        existing.displayName || user.displayName || normalizedEmail.split('@')[0] || 'Smart Khata User',
        BLUEPRINT_LIMITS.MAX_NAME_LEN
      );
      const resolvedLang: Language = existing.language === 'hi' ? 'hi' : existing.language === 'en' ? 'en' : preferredLang;

      const needsMigration =
        existing.accountType !== resolvedAccountType ||
        typeof existing.shopId !== 'string' ||
        typeof existing.activeFamilyId !== 'string' ||
        'email' in existing;

      if (needsMigration) {
        await updateDoc(userRef, {
          displayName: resolvedDisplayName,
          accountType: resolvedAccountType,
          activeFamilyId: resolvedFamilyId,
          shopId: resolvedShopId,
          language: resolvedLang,
          updatedAt: serverTimestamp(),
          ...('email' in existing ? { email: deleteField() } : {}),
        });
      }

      return {
        uid: user.uid,
        displayName: resolvedDisplayName,
        accountType: resolvedAccountType,
        activeFamilyId: resolvedFamilyId,
        shopId: resolvedShopId,
        language: resolvedLang,
      };
    }

    const displayName = clean(
      user.displayName || normalizedEmail.split('@')[0] || 'Smart Khata User',
      BLUEPRINT_LIMITS.MAX_NAME_LEN
    );
    const accountType: AccountType = isBootstrappedAdmin
      ? 'admin'
      : preferredAccountType === 'shopkeeper'
        ? 'shopkeeper'
        : 'family';

    await setDoc(userRef, {
      uid: user.uid,
      displayName,
      accountType,
      activeFamilyId: '',
      shopId: '',
      language: preferredLang,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      uid: user.uid,
      displayName,
      accountType,
      activeFamilyId: '',
      shopId: '',
      language: preferredLang,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function switchAccountType(uid: string, accountType: AccountType): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      accountType,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserLanguage(uid: string, language: Language): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      language,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserProfileSettings(params: {
  user: User;
  familyId?: string;
  displayName: string;
  language: Language;
}): Promise<void> {
  const cleanName = clean(params.displayName, BLUEPRINT_LIMITS.MAX_NAME_LEN);
  try {
    await updateProfile(params.user, { displayName: cleanName });
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', params.user.uid), {
      displayName: cleanName,
      language: params.language,
      updatedAt: serverTimestamp(),
    });
    if (params.familyId) {
      batch.update(doc(db, 'familyMembers', memberKey(params.familyId, params.user.uid)), {
        displayName: cleanName,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${params.user.uid}`);
  }
}

export async function clearActiveFamily(uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeFamilyId: '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

// --- Families & Members ---
export async function createFamilyAccount(params: {
  uid: string;
  displayName: string;
  familyName: string;
  currency: CurrencyCode;
  monthlyBudget: number;
}): Promise<{ familyId: string; inviteCode: string }> {
  const familyId = genId('fam');
  const inviteCode = genInviteCode(10);
  const mKey = memberKey(familyId, params.uid);
  const batch = writeBatch(db);

  batch.set(doc(db, 'families', familyId), {
    id: familyId,
    name: clean(params.familyName, 80),
    currency: params.currency,
    inviteCode,
    ownerId: params.uid,
    monthlyBudget: Math.max(0, Math.min(Number(params.monthlyBudget) || 0, BLUEPRINT_LIMITS.MAX_AMOUNT)),
    preferredShopId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'familyMembers', mKey), {
    id: mKey,
    uid: params.uid,
    familyId,
    displayName: clean(params.displayName, 80),
    role: 'owner',
    inviteCode: '',
    emailInviteId: '',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'inviteCodes', inviteCode), {
    code: inviteCode,
    familyId,
    familyName: clean(params.familyName, 80),
    defaultRole: 'member',
    active: true,
    createdBy: params.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', params.uid), {
    activeFamilyId: familyId,
    accountType: 'family',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    void writeAuditLog({
      actorUid: params.uid,
      familyId,
      action: 'family_created',
      targetType: 'family',
      targetId: familyId,
      summary: `Created household "${clean(params.familyName, 80)}"`,
    });
    return { familyId, inviteCode };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `families/${familyId}`);
  }
}

export async function joinFamilyByCode(params: {
  uid: string;
  displayName: string;
  code: string;
}): Promise<{ familyId: string; status: 'ok' | 'invalid' }> {
  const normalizedCode = params.code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (normalizedCode.length < 6 || normalizedCode.length > 24) {
    return { familyId: '', status: 'invalid' };
  }

  let inviteData: InviteCodeDoc | null = null;
  try {
    const snap = await getDoc(doc(db, 'inviteCodes', normalizedCode));
    if (!snap.exists()) return { familyId: '', status: 'invalid' };
    inviteData = snap.data() as InviteCodeDoc;
    if (!inviteData.active) return { familyId: '', status: 'invalid' };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `inviteCodes/${normalizedCode}`);
  }

  const mKey = memberKey(inviteData.familyId, params.uid);
  const batch = writeBatch(db);
  batch.set(doc(db, 'familyMembers', mKey), {
    id: mKey,
    uid: params.uid,
    familyId: inviteData.familyId,
    displayName: clean(params.displayName, 80),
    role: inviteData.defaultRole,
    inviteCode: normalizedCode,
    emailInviteId: '',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', params.uid), {
    activeFamilyId: inviteData.familyId,
    accountType: 'family',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { familyId: inviteData.familyId, status: 'ok' };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `familyMembers/${mKey}`);
  }
}

export async function acceptEmailInvite(params: {
  uid: string;
  displayName: string;
  invite: EmailInvite;
}): Promise<void> {
  const mKey = memberKey(params.invite.familyId, params.uid);
  const batch = writeBatch(db);
  batch.update(doc(db, 'emailInvites', params.invite.id), {
    status: 'accepted',
    acceptedBy: params.uid,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'familyMembers', mKey), {
    id: mKey,
    uid: params.uid,
    familyId: params.invite.familyId,
    displayName: clean(params.displayName, 80),
    role: params.invite.role,
    inviteCode: '',
    emailInviteId: params.invite.id,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', params.uid), {
    activeFamilyId: params.invite.familyId,
    accountType: 'family',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `emailInvites/${params.invite.id}`);
  }
}

export async function sendEmailInvite(params: {
  family: Family;
  ownerUid: string;
  email: string;
  role: 'member' | 'readonly';
}): Promise<void> {
  const id = genId('inv');
  try {
    await setDoc(doc(db, 'emailInvites', id), {
      id,
      familyId: params.family.id,
      familyName: clean(params.family.name, 80),
      familyOwnerId: params.ownerUid,
      invitedEmail: clean(params.email.toLowerCase(), 160),
      role: params.role,
      status: 'pending',
      invitedBy: params.ownerUid,
      acceptedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `emailInvites/${id}`);
  }
}

export async function revokeEmailInvite(inviteId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'emailInvites', inviteId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `emailInvites/${inviteId}`);
  }
}

export async function rotateInviteCode(params: {
  family: Family;
  ownerUid: string;
  defaultRole: 'member' | 'readonly';
}): Promise<string> {
  const newCode = genInviteCode(10);
  const batch = writeBatch(db);
  if (params.family.inviteCode) {
    const oldSnap = await getDoc(doc(db, 'inviteCodes', params.family.inviteCode));
    if (oldSnap.exists()) {
      batch.update(doc(db, 'inviteCodes', params.family.inviteCode), {
        active: false,
        updatedAt: serverTimestamp(),
      });
    }
  }
  batch.set(doc(db, 'inviteCodes', newCode), {
    code: newCode,
    familyId: params.family.id,
    familyName: clean(params.family.name, 80),
    defaultRole: params.defaultRole,
    active: true,
    createdBy: params.ownerUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'families', params.family.id), {
    inviteCode: newCode,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return newCode;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `families/${params.family.id}`);
  }
}

export async function updateMemberRole(params: {
  familyId: string;
  memberUid: string;
  role: 'member' | 'readonly';
}): Promise<void> {
  const key = memberKey(params.familyId, params.memberUid);
  try {
    await updateDoc(doc(db, 'familyMembers', key), {
      role: params.role,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `familyMembers/${key}`);
  }
}

export async function removeFamilyMember(params: {
  familyId: string;
  memberUid: string;
  isSelfLeaving?: boolean;
}): Promise<void> {
  const key = memberKey(params.familyId, params.memberUid);
  try {
    await deleteDoc(doc(db, 'familyMembers', key));
    if (params.isSelfLeaving) await clearActiveFamily(params.memberUid);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `familyMembers/${key}`);
  }
}

export async function updateFamilySettings(params: {
  familyId: string;
  name: string;
  currency: CurrencyCode;
  monthlyBudget: number;
  preferredShopId?: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'families', params.familyId), {
      name: clean(params.name, 80),
      currency: params.currency,
      monthlyBudget: Math.max(0, Math.min(Number(params.monthlyBudget) || 0, BLUEPRINT_LIMITS.MAX_AMOUNT)),
      preferredShopId: params.preferredShopId ?? '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `families/${params.familyId}`);
  }
}

// --- Transactions & Budgets ---
export async function createTransaction(params: {
  familyId: string;
  type: TransactionType;
  amount: number;
  category: string;
  partyName: string;
  paymentMode: PaymentMode;
  note: string;
  date: string;
  settled: boolean;
  createdBy: string;
  createdByName: string;
}): Promise<void> {
  const id = genId('tx');
  try {
    await setDoc(doc(db, 'transactions', id), {
      id,
      familyId: params.familyId,
      type: params.type,
      amount: Math.max(0.01, Math.min(Number(params.amount), BLUEPRINT_LIMITS.MAX_AMOUNT)),
      category: clean(params.category, 60) || 'Other',
      partyName: clean(params.partyName, 80),
      paymentMode: params.paymentMode,
      note: clean(params.note, 300),
      date: BLUEPRINT_LIMITS.VALID_DATE_REGEX.test(params.date) ? params.date : new Date().toISOString().slice(0, 10),
      settled: Boolean(params.settled),
      orderId: '',
      invoiceId: '',
      createdBy: params.createdBy,
      createdByName: clean(params.createdByName, 80) || 'Member',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `transactions/${id}`);
  }
}

export async function updateTransaction(params: {
  txId: string;
  type: TransactionType;
  amount: number;
  category: string;
  partyName: string;
  paymentMode: PaymentMode;
  note: string;
  date: string;
  settled: boolean;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'transactions', params.txId), {
      type: params.type,
      amount: Math.max(0.01, Math.min(Number(params.amount), BLUEPRINT_LIMITS.MAX_AMOUNT)),
      category: clean(params.category, 60) || 'Other',
      partyName: clean(params.partyName, 80),
      paymentMode: params.paymentMode,
      note: clean(params.note, 300),
      date: BLUEPRINT_LIMITS.VALID_DATE_REGEX.test(params.date) ? params.date : new Date().toISOString().slice(0, 10),
      settled: Boolean(params.settled),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `transactions/${params.txId}`);
  }
}

export async function toggleTransactionSettled(txId: string, settled: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'transactions', txId), {
      settled,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `transactions/${txId}`);
  }
}

export async function settlePartyTransactions(transactions: Transaction[]): Promise<void> {
  const pending = transactions.filter((tx) => !tx.settled);
  if (pending.length === 0) return;
  const batch = writeBatch(db);
  for (const tx of pending) {
    batch.update(doc(db, 'transactions', tx.id), { settled: true, updatedAt: serverTimestamp() });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'transactions');
  }
}

export async function deleteTransaction(txId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'transactions', txId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `transactions/${txId}`);
  }
}

export async function upsertBudget(params: {
  familyId: string;
  budgetId?: string;
  category: string;
  monthlyLimit: number;
  updatedBy: string;
}): Promise<void> {
  const id = params.budgetId || genId('bdg');
  try {
    if (params.budgetId) {
      await updateDoc(doc(db, 'budgets', id), {
        category: clean(params.category, 60) || 'Other',
        monthlyLimit: Math.max(1, Math.min(Number(params.monthlyLimit), BLUEPRINT_LIMITS.MAX_AMOUNT)),
        updatedBy: params.updatedBy,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'budgets', id), {
        id,
        familyId: params.familyId,
        category: clean(params.category, 60) || 'Other',
        monthlyLimit: Math.max(1, Math.min(Number(params.monthlyLimit), BLUEPRINT_LIMITS.MAX_AMOUNT)),
        updatedBy: params.updatedBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `budgets/${id}`);
  }
}

export async function deleteBudget(budgetId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'budgets', budgetId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `budgets/${budgetId}`);
  }
}

// --- Shops (Shopkeeper Profile) ---
export async function registerShop(params: {
  ownerUid: string;
  name: string;
  ownerName: string;
  phone: string;
  address: string;
  city: string;
  category: string;
}): Promise<string> {
  const shopId = genId('shop');
  const batch = writeBatch(db);
  batch.set(doc(db, 'shops', shopId), {
    id: shopId,
    ownerId: params.ownerUid,
    name: clean(params.name, 80),
    ownerName: clean(params.ownerName, 80),
    phone: clean(params.phone, 24),
    address: clean(params.address, 200),
    city: clean(params.city, 60),
    category: clean(params.category, 60) || 'Kirana & Groceries',
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', params.ownerUid), {
    shopId,
    accountType: 'shopkeeper',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    void writeAuditLog({
      actorUid: params.ownerUid,
      action: 'shop_registered',
      targetType: 'shop',
      targetId: shopId,
      summary: `Registered shop "${clean(params.name, 80)}"`,
    });
    return shopId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `shops/${shopId}`);
  }
}

export async function updateShopProfile(params: {
  shopId: string;
  name: string;
  ownerName: string;
  phone: string;
  address: string;
  city: string;
  category: string;
  isActive: boolean;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'shops', params.shopId), {
      name: clean(params.name, 80),
      ownerName: clean(params.ownerName, 80),
      phone: clean(params.phone, 24),
      address: clean(params.address, 200),
      city: clean(params.city, 60),
      category: clean(params.category, 60),
      isActive: params.isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `shops/${params.shopId}`);
  }
}

// --- Grocery Lists & Items ---
export async function createGroceryList(params: {
  familyId: string;
  name: string;
  preferredShopId?: string;
  preferredShopName?: string;
  createdBy: string;
  loadSample?: boolean;
}): Promise<string> {
  const listId = genId('list');
  const batch = writeBatch(db);
  const itemsToAdd = params.loadSample ? SAMPLE_GROCERY_ITEMS : [];

  batch.set(doc(db, 'groceryLists', listId), {
    id: listId,
    familyId: params.familyId,
    name: clean(params.name, 80),
    preferredShopId: params.preferredShopId || '',
    preferredShopName: clean(params.preferredShopName || '', 80),
    isTemplate: false,
    itemCount: itemsToAdd.length,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const s of itemsToAdd) {
    const itemId = genId('itm');
    batch.set(doc(db, 'groceryItems', itemId), {
      id: itemId,
      listId,
      familyId: params.familyId,
      name: s.name,
      category: s.category,
      quantity: s.quantity,
      unit: s.unit,
      isFavourite: false,
      purchaseCount: 1,
      note: '',
      createdBy: params.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return listId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `groceryLists/${listId}`);
  }
}

export async function duplicateGroceryList(params: {
  sourceList: GroceryList;
  sourceItems: GroceryItem[];
  createdBy: string;
}): Promise<string> {
  const newListId = genId('list');
  const batch = writeBatch(db);

  batch.set(doc(db, 'groceryLists', newListId), {
    id: newListId,
    familyId: params.sourceList.familyId,
    name: clean(`${params.sourceList.name} (Copy)`, 80),
    preferredShopId: params.sourceList.preferredShopId,
    preferredShopName: params.sourceList.preferredShopName,
    isTemplate: false,
    itemCount: params.sourceItems.length,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const item of params.sourceItems) {
    const itemId = genId('itm');
    batch.set(doc(db, 'groceryItems', itemId), {
      id: itemId,
      listId: newListId,
      familyId: item.familyId,
      name: item.name,
      category: item.category,
      quantity: item.quantity,
      unit: item.unit,
      isFavourite: item.isFavourite,
      purchaseCount: item.purchaseCount,
      note: item.note,
      createdBy: params.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return newListId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `groceryLists/${newListId}`);
  }
}

export async function createGroceryListFromScan(params: {
  familyId: string;
  name: string;
  preferredShopId?: string;
  preferredShopName?: string;
  createdBy: string;
  items: {
    name: string;
    category: string;
    quantity: number;
    unit: GroceryUnit;
    note?: string;
  }[];
  privatePhoto?: {
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    dataUrl: string;
  } | null;
}): Promise<string> {
  const listId = genId('list');
  const batch = writeBatch(db);

  batch.set(doc(db, 'groceryLists', listId), {
    id: listId,
    familyId: params.familyId,
    name: clean(params.name, 80) || 'Scanned Grocery List',
    preferredShopId: params.preferredShopId || '',
    preferredShopName: clean(params.preferredShopName || '', 80),
    isTemplate: false,
    itemCount: params.items.length,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const s of params.items) {
    const itemId = genId('itm');
    batch.set(doc(db, 'groceryItems', itemId), {
      id: itemId,
      listId,
      familyId: params.familyId,
      name: clean(s.name, 80),
      category: clean(s.category, 60) || 'Other',
      quantity: Math.max(0.01, Math.min(Number(s.quantity) || 1, 10000)),
      unit: s.unit,
      isFavourite: false,
      purchaseCount: 1,
      note: clean(s.note || '', 200),
      createdBy: params.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Only saved privately in family-only groceryListPhotos if user explicitly opted in
  if (
    params.privatePhoto &&
    params.privatePhoto.dataUrl.length <= 600_000 &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(params.privatePhoto.dataUrl)
  ) {
    batch.set(doc(db, 'groceryListPhotos', listId), {
      id: listId,
      listId,
      familyId: params.familyId,
      mimeType: params.privatePhoto.mimeType,
      dataUrl: params.privatePhoto.dataUrl,
      uploadedBy: params.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return listId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `groceryLists/${listId}`);
  }
}

export async function getGroceryListPhoto(listId: string): Promise<GroceryListPhoto | null> {
  try {
    const snap = await getDoc(doc(db, 'groceryListPhotos', listId));
    if (!snap.exists()) return null;
    return snap.data() as GroceryListPhoto;
  } catch {
    return null;
  }
}

export async function deleteGroceryListPhoto(listId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'groceryListPhotos', listId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `groceryListPhotos/${listId}`);
  }
}

export async function deleteGroceryList(listId: string, items: GroceryItem[]): Promise<void> {
  const batch = writeBatch(db);
  for (const item of items) {
    batch.delete(doc(db, 'groceryItems', item.id));
  }
  batch.delete(doc(db, 'groceryLists', listId));
  try {
    await batch.commit();
    // Best-effort cleanup of optional private reference photo (ignore if absent)
    await deleteDoc(doc(db, 'groceryListPhotos', listId)).catch(() => undefined);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `groceryLists/${listId}`);
  }
}

export async function addGroceryItem(params: {
  listId: string;
  familyId: string;
  currentCount: number;
  name: string;
  category: string;
  quantity: number;
  unit: GroceryUnit;
  note: string;
  createdBy: string;
}): Promise<void> {
  const itemId = genId('itm');
  const batch = writeBatch(db);
  batch.set(doc(db, 'groceryItems', itemId), {
    id: itemId,
    listId: params.listId,
    familyId: params.familyId,
    name: clean(params.name, 80),
    category: clean(params.category, 60) || 'Other',
    quantity: Math.max(0.01, Math.min(Number(params.quantity) || 1, 10000)),
    unit: params.unit,
    isFavourite: false,
    purchaseCount: 1,
    note: clean(params.note, 200),
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'groceryLists', params.listId), {
    itemCount: Math.max(0, params.currentCount + 1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `groceryItems/${itemId}`);
  }
}

export async function updateGroceryItem(params: {
  itemId: string;
  quantity: number;
  unit: GroceryUnit;
  isFavourite: boolean;
  note: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'groceryItems', params.itemId), {
      quantity: Math.max(0.01, Math.min(Number(params.quantity) || 1, 10000)),
      unit: params.unit,
      isFavourite: params.isFavourite,
      note: clean(params.note, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `groceryItems/${params.itemId}`);
  }
}

export async function deleteGroceryItem(listId: string, itemId: string, currentCount: number): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'groceryItems', itemId));
  batch.update(doc(db, 'groceryLists', listId), {
    itemCount: Math.max(0, currentCount - 1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `groceryItems/${itemId}`);
  }
}

// --- Orders & Cryptographic Code/QR Sharing ---
export async function createSharedOrderFromList(params: {
  family: Family;
  list: GroceryList;
  items: GroceryItem[];
  createdBy: string;
  createdByName: string;
  notes?: string;
  expiryHours?: number;
}): Promise<{ orderId: string; rawCode: string; expiresAtMs: number }> {
  const generated = await requestSecureOrderCode(params.expiryHours || 24);
  const orderId = genId('ord');
  const eventId = genId('evt');
  const expiresAt = Timestamp.fromMillis(generated.expiresAtMs);

  const batch = writeBatch(db);
  batch.set(doc(db, 'orders', orderId), {
    id: orderId,
    familyId: params.family.id,
    familyName: clean(params.family.name, 80),
    listId: params.list.id,
    listName: clean(params.list.name, 80),
    shopkeeperId: '',
    shopId: params.list.preferredShopId || '',
    shopName: params.list.preferredShopName || '',
    status: 'shared',
    paymentMethod: 'unset',
    paymentStatus: 'unpaid',
    subtotal: 0,
    extraCharges: 0,
    grandTotal: 0,
    itemCount: params.items.length,
    notes: clean(params.notes || '', 300),
    activeCodeHash: generated.codeHash,
    activeCodePreview: generated.codePreview,
    expenseTxId: '',
    invoiceId: '',
    createdBy: params.createdBy,
    createdByName: clean(params.createdByName, 80),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const it of params.items) {
    const oiId = genId('oi');
    batch.set(doc(db, 'orders', orderId, 'items', oiId), {
      id: oiId,
      orderId,
      familyId: params.family.id,
      name: it.name,
      category: it.category,
      requestedQty: it.quantity,
      availableQty: it.quantity,
      unit: it.unit,
      unitPrice: 0,
      totalPrice: 0,
      availability: 'pending',
      alternativeName: '',
      alternativePrice: 0,
      alternativeAccepted: false,
      note: it.note || '',
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'orderCodes', generated.codeHash), {
    codeHash: generated.codeHash,
    orderId,
    familyId: params.family.id,
    codePreview: generated.codePreview,
    active: true,
    usedCount: 0,
    maxUses: 1,
    redeemedBy: '',
    expiresAt,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'orders', orderId, 'history', eventId), {
    id: eventId,
    actorUid: params.createdBy,
    actorName: clean(params.createdByName, 80),
    action: 'order_shared',
    detail: `Created order from "${params.list.name}" with temporary sharing code (${generated.codePreview})`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    void writeAuditLog({
      actorUid: params.createdBy,
      familyId: params.family.id,
      action: 'order_code_created',
      targetType: 'order',
      targetId: orderId,
      summary: `Generated encrypted sharing code for ${params.items.length} grocery items`,
    });
    return { orderId, rawCode: generated.code, expiresAtMs: generated.expiresAtMs };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
  }
}

export async function regenerateOrderShareCode(params: {
  order: Order;
  actorUid: string;
  actorName: string;
  expiryHours?: number;
}): Promise<{ rawCode: string; expiresAtMs: number }> {
  const generated = await requestSecureOrderCode(params.expiryHours || 24);
  const expiresAt = Timestamp.fromMillis(generated.expiresAtMs);
  const batch = writeBatch(db);

  if (params.order.activeCodeHash) {
    const oldSnap = await getDoc(doc(db, 'orderCodes', params.order.activeCodeHash));
    if (oldSnap.exists() && oldSnap.data().active) {
      batch.update(doc(db, 'orderCodes', params.order.activeCodeHash), {
        active: false,
        updatedAt: serverTimestamp(),
      });
    }
  }

  batch.set(doc(db, 'orderCodes', generated.codeHash), {
    codeHash: generated.codeHash,
    orderId: params.order.id,
    familyId: params.order.familyId,
    codePreview: generated.codePreview,
    active: true,
    usedCount: 0,
    maxUses: 1,
    redeemedBy: '',
    expiresAt,
    createdBy: params.actorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'orders', params.order.id), {
    activeCodeHash: generated.codeHash,
    activeCodePreview: generated.codePreview,
    status: params.order.shopkeeperId ? params.order.status : 'shared',
    updatedAt: serverTimestamp(),
  });

  const eventId = genId('evt');
  batch.set(doc(db, 'orders', params.order.id, 'history', eventId), {
    id: eventId,
    actorUid: params.actorUid,
    actorName: clean(params.actorName, 80),
    action: 'code_regenerated',
    detail: `New sharing code issued (${generated.codePreview})`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { rawCode: generated.code, expiresAtMs: generated.expiresAtMs };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orders/${params.order.id}`);
  }
}

export async function revokeOrderShareCode(params: {
  order: Order;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  if (!params.order.activeCodeHash) return;
  const batch = writeBatch(db);
  batch.update(doc(db, 'orderCodes', params.order.activeCodeHash), {
    active: false,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'orders', params.order.id), {
    activeCodeHash: '',
    activeCodePreview: '',
    updatedAt: serverTimestamp(),
  });
  const eventId = genId('evt');
  batch.set(doc(db, 'orders', params.order.id, 'history', eventId), {
    id: eventId,
    actorUid: params.actorUid,
    actorName: clean(params.actorName, 80),
    action: 'code_revoked',
    detail: 'Temporary sharing code revoked by family.',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orderCodes/${params.order.activeCodeHash}`);
  }
}

// Atomic Single-Use Order Code Redemption by Shopkeeper
export async function redeemOrderCodeAsShopkeeper(params: {
  rawCode: string;
  shop: Shop;
  shopkeeperUid: string;
  shopkeeperName: string;
}): Promise<{ ok: boolean; orderId?: string; reason?: string }> {
  let codeHash = '';
  try {
    const hashed = await requestOrderCodeHash(params.rawCode);
    codeHash = hashed.codeHash;
  } catch {
    return { ok: false, reason: 'Invalid code format. Expected e.g. SK-ABC-123-XYZ.' };
  }

  try {
    const result = await runTransaction(db, async (tx) => {
      const codeRef = doc(db, 'orderCodes', codeHash);
      const codeSnap = await tx.get(codeRef);
      if (!codeSnap.exists()) {
        return { ok: false, reason: 'Order code not found or already removed.' };
      }
      const codeData = codeSnap.data() as OrderCode;
      if (!codeData.active) {
        return { ok: false, reason: 'This order code has been revoked or already redeemed.' };
      }
      if (codeData.usedCount >= codeData.maxUses) {
        return { ok: false, reason: 'This single-use order code has already been used.' };
      }
      if (codeData.expiresAt && codeData.expiresAt.toMillis() < Date.now()) {
        return { ok: false, reason: 'This order code has expired. Ask the family to regenerate a code.' };
      }

      const orderRef = doc(db, 'orders', codeData.orderId);
      const newUsed = codeData.usedCount + 1;
      tx.update(codeRef, {
        usedCount: newUsed,
        active: newUsed < codeData.maxUses,
        redeemedBy: params.shopkeeperUid,
        updatedAt: serverTimestamp(),
      });
      tx.update(orderRef, {
        shopkeeperId: params.shopkeeperUid,
        shopId: params.shop.id,
        shopName: clean(params.shop.name, 80),
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });
      return { ok: true, orderId: codeData.orderId, familyId: codeData.familyId, createdBy: codeData.createdBy };
    });

    if (!result.ok || !result.orderId) return result;

    const eventId = genId('evt');
    await setDoc(doc(db, 'orders', result.orderId, 'history', eventId), {
      id: eventId,
      actorUid: params.shopkeeperUid,
      actorName: clean(params.shopkeeperName, 80),
      action: 'order_accepted',
      detail: `Order claimed by ${params.shop.name} via verified sharing code.`,
      createdAt: serverTimestamp(),
    });

    if (result.createdBy) {
      await createNotification({
        recipientUid: result.createdBy,
        createdBy: params.shopkeeperUid,
        familyId: result.familyId,
        orderId: result.orderId,
        titleEn: 'Order Accepted',
        titleHi: 'ऑर्डर स्वीकार किया गया',
        bodyEn: `${params.shop.name} accepted your grocery order and is preparing a quotation.`,
        bodyHi: `${params.shop.name} ने आपका किराना ऑर्डर स्वीकार किया है और कोटेशन तैयार कर रहे हैं।`,
        type: 'order',
      });
    }

    void writeAuditLog({
      actorUid: params.shopkeeperUid,
      familyId: result.familyId,
      action: 'order_code_redeemed',
      targetType: 'order',
      targetId: result.orderId,
      summary: `Shop "${params.shop.name}" atomically redeemed order sharing code`,
    });

    return { ok: true, orderId: result.orderId };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not redeem order code.';
    return { ok: false, reason: msg };
  }
}

// --- Shopkeeper Quotation Submission ---
export async function submitQuotation(params: {
  order: Order;
  items: {
    id: string;
    availableQty: number;
    unitPrice: number;
    availability: ItemAvailability;
    alternativeName: string;
    alternativePrice: number;
    note: string;
  }[];
  extraCharges: number;
  shopNotes: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const batch = writeBatch(db);
  let subtotal = 0;

  for (const it of params.items) {
    const qty = it.availability === 'unavailable' ? 0 : Math.max(0, Number(it.availableQty) || 0);
    const price = Math.max(0, Number(it.unitPrice) || 0);
    const total = Number((qty * price).toFixed(2));
    subtotal += total;

    batch.update(doc(db, 'orders', params.order.id, 'items', it.id), {
      availableQty: qty,
      unitPrice: price,
      totalPrice: total,
      availability: it.availability,
      alternativeName: clean(it.alternativeName, 80),
      alternativePrice: Math.max(0, Number(it.alternativePrice) || 0),
      note: clean(it.note, 200),
      updatedAt: serverTimestamp(),
    });
  }

  const safeExtra = Math.max(0, Number(params.extraCharges) || 0);
  const grandTotal = Number((subtotal + safeExtra).toFixed(2));

  batch.update(doc(db, 'orders', params.order.id), {
    status: 'awaiting_customer_approval',
    subtotal: Number(subtotal.toFixed(2)),
    extraCharges: safeExtra,
    grandTotal,
    notes: clean(params.shopNotes, 300),
    updatedAt: serverTimestamp(),
  });

  const eventId = genId('evt');
  batch.set(doc(db, 'orders', params.order.id, 'history', eventId), {
    id: eventId,
    actorUid: params.actorUid,
    actorName: clean(params.actorName, 80),
    action: 'quotation_sent',
    detail: `Itemized quotation sent for INR ${grandTotal.toFixed(2)}. Awaiting family approval.`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    await createNotification({
      recipientUid: params.order.createdBy,
      createdBy: params.actorUid,
      familyId: params.order.familyId,
      orderId: params.order.id,
      titleEn: 'Quotation Ready for Approval',
      titleHi: 'कोटेशन स्वीकृति के लिए तैयार है',
      bodyEn: `${params.order.shopName} submitted a quote of ₹${grandTotal.toFixed(2)}.`,
      bodyHi: `${params.order.shopName} ने ₹${grandTotal.toFixed(2)} का कोटेशन भेजा है।`,
      type: 'quotation',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orders/${params.order.id}`);
  }
}

// --- Customer Approval / Alternative Toggle / Reject / Cancel ---
export async function toggleAlternativeAcceptance(params: {
  order: Order;
  item: OrderItem;
  accept: boolean;
  allItems: OrderItem[];
}): Promise<void> {
  const newQty = params.item.availableQty > 0 ? params.item.availableQty : params.item.requestedQty;
  const itemPrice = params.accept && params.item.alternativePrice > 0
    ? params.item.alternativePrice
    : params.item.unitPrice;
  const newTotal = params.accept || params.item.availability !== 'unavailable'
    ? Number((newQty * itemPrice).toFixed(2))
    : 0;

  let newSubtotal = 0;
  for (const row of params.allItems) {
    if (row.id === params.item.id) {
      newSubtotal += newTotal;
    } else if (row.alternativeAccepted && row.alternativePrice > 0) {
      newSubtotal += Number(((row.availableQty || row.requestedQty) * row.alternativePrice).toFixed(2));
    } else if (row.availability !== 'unavailable') {
      newSubtotal += row.totalPrice;
    }
  }
  const grandTotal = Number((newSubtotal + params.order.extraCharges).toFixed(2));

  const batch = writeBatch(db);
  batch.update(doc(db, 'orders', params.order.id, 'items', params.item.id), {
    alternativeAccepted: params.accept,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'orders', params.order.id), {
    subtotal: Number(newSubtotal.toFixed(2)),
    grandTotal,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${params.order.id}/items/${params.item.id}`);
  }
}

export async function respondToQuotation(params: {
  order: Order;
  decision: 'approved' | 'rejected' | 'cancelled';
  paymentMethod?: 'cod' | 'razorpay';
  actorUid: string;
  actorName: string;
  reason?: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const updates: Record<string, unknown> = {
    status: params.decision,
    updatedAt: serverTimestamp(),
  };
  if (params.decision === 'approved' && params.paymentMethod) {
    updates.paymentMethod = params.paymentMethod;
    updates.paymentStatus = 'pending';
  }
  if (params.reason) updates.notes = clean(params.reason, 300);

  batch.update(doc(db, 'orders', params.order.id), updates);

  const eventId = genId('evt');
  batch.set(doc(db, 'orders', params.order.id, 'history', eventId), {
    id: eventId,
    actorUid: params.actorUid,
    actorName: clean(params.actorName, 80),
    action: `order_${params.decision}`,
    detail:
      params.decision === 'approved'
        ? `Quotation approved by family (${params.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Razorpay Online'}).`
        : params.reason || `Order ${params.decision} by family.`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    if (params.order.shopkeeperId) {
      await createNotification({
        recipientUid: params.order.shopkeeperId,
        createdBy: params.actorUid,
        familyId: params.order.familyId,
        orderId: params.order.id,
        titleEn: `Order ${params.decision === 'approved' ? 'Approved' : params.decision === 'rejected' ? 'Rejected' : 'Cancelled'}`,
        titleHi: `ऑर्डर ${params.decision === 'approved' ? 'अनुमोदित' : params.decision === 'rejected' ? 'अस्वीकृत' : 'रद्द'}`,
        bodyEn: `${params.order.familyName} ${params.decision} the quotation of ₹${params.order.grandTotal.toFixed(2)}.`,
        bodyHi: `${params.order.familyName} ने ₹${params.order.grandTotal.toFixed(2)} का कोटेशन ${params.decision === 'approved' ? 'स्वीकार किया' : 'अस्वीकार/रद्द किया'}।`,
        type: 'status',
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orders/${params.order.id}`);
  }
}

export async function advanceOrderStatus(params: {
  order: Order;
  nextStatus: OrderStatus;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'orders', params.order.id), {
    status: params.nextStatus,
    updatedAt: serverTimestamp(),
  });
  const eventId = genId('evt');
  batch.set(doc(db, 'orders', params.order.id, 'history', eventId), {
    id: eventId,
    actorUid: params.actorUid,
    actorName: clean(params.actorName, 80),
    action: `status_${params.nextStatus}`,
    detail: `Status updated to ${params.nextStatus.replace(/_/g, ' ')}.`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    await createNotification({
      recipientUid: params.order.createdBy,
      createdBy: params.actorUid,
      familyId: params.order.familyId,
      orderId: params.order.id,
      titleEn: 'Order Status Updated',
      titleHi: 'ऑर्डर स्थिति अपडेट हुई',
      bodyEn: `Your order at ${params.order.shopName} is now ${params.nextStatus.replace(/_/g, ' ')}.`,
      bodyHi: `${params.order.shopName} पर आपका ऑर्डर अब ${params.nextStatus.replace(/_/g, ' ')} है।`,
      type: 'status',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orders/${params.order.id}`);
  }
}

// --- Payment Finalization + Digital Invoice + Duplicate-Free Auto Expense ---
export async function finalizeVerifiedPaymentAndExpense(params: {
  order: Order;
  shop: Shop | null;
  method: 'cod' | 'razorpay';
  mode: 'cod' | 'test' | 'live' | 'sandbox_simulation';
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  verificationRef: string;
  actorUid: string;
  actorName: string;
}): Promise<{ invoiceId: string; expenseTxId: string }> {
  // Deterministic IDs prevent duplicate expenses and duplicate invoices mathematically!
  const paymentId = `pay_order_${params.order.id}`;
  const invoiceId = `inv_order_${params.order.id}`;
  const expenseTxId = `auto_order_${params.order.id}`;
  const invoiceNumber = `SK-INV-${params.order.id.slice(-6).toUpperCase()}`;

  const [existingTx, existingInv, existingPay] = await Promise.all([
    getDoc(doc(db, 'transactions', expenseTxId)),
    getDoc(doc(db, 'invoices', invoiceId)),
    getDoc(doc(db, 'payments', paymentId)),
  ]);

  const batch = writeBatch(db);

  if (!existingPay.exists()) {
    batch.set(doc(db, 'payments', paymentId), {
      id: paymentId,
      orderId: params.order.id,
      familyId: params.order.familyId,
      shopkeeperId: params.order.shopkeeperId,
      method: params.method,
      amount: params.order.grandTotal,
      currency: 'INR',
      status: 'paid',
      razorpayOrderId: params.razorpayOrderId || '',
      razorpayPaymentId: params.razorpayPaymentId || '',
      verificationRef: params.verificationRef,
      mode: params.mode,
      recordedBy: params.actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(doc(db, 'payments', paymentId), {
      status: 'paid',
      razorpayPaymentId: params.razorpayPaymentId || '',
      verificationRef: params.verificationRef,
      recordedBy: params.actorUid,
      updatedAt: serverTimestamp(),
    });
  }

  if (!existingInv.exists()) {
    batch.set(doc(db, 'invoices', invoiceId), {
      id: invoiceId,
      invoiceNumber,
      orderId: params.order.id,
      familyId: params.order.familyId,
      familyName: params.order.familyName,
      shopkeeperId: params.order.shopkeeperId,
      shopId: params.order.shopId,
      shopName: params.shop?.name || params.order.shopName || 'Local Kirana Store',
      shopAddress: params.shop?.address || '',
      shopPhone: params.shop?.phone || '',
      subtotal: params.order.subtotal,
      extraCharges: params.order.extraCharges,
      grandTotal: params.order.grandTotal,
      paymentMethod: params.method,
      paymentStatus: 'paid',
      createdAt: serverTimestamp(),
    });
  } else {
    batch.update(doc(db, 'invoices', invoiceId), {
      paymentStatus: 'paid',
    });
  }

  if (!existingTx.exists() && params.order.grandTotal > 0) {
    batch.set(doc(db, 'transactions', expenseTxId), {
      id: expenseTxId,
      familyId: params.order.familyId,
      type: 'expense',
      amount: params.order.grandTotal,
      category: 'Groceries',
      partyName: clean(params.order.shopName || 'Local Grocery Shop', 80),
      paymentMode: params.method === 'cod' ? 'cash' : 'razorpay',
      note: clean(`Auto-recorded from Grocery Order (${invoiceNumber}) · Ref: ${params.verificationRef}`, 300),
      date: new Date().toISOString().slice(0, 10),
      settled: true,
      orderId: params.order.id,
      invoiceId,
      createdBy: params.actorUid,
      createdByName: clean(params.actorName, 80),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'orders', params.order.id), {
    paymentStatus: 'paid',
    invoiceId,
    expenseTxId,
    updatedAt: serverTimestamp(),
  });

  const eventId = genId('evt');
  batch.set(doc(db, 'orders', params.order.id, 'history', eventId), {
    id: eventId,
    actorUid: params.actorUid,
    actorName: clean(params.actorName, 80),
    action: 'payment_verified',
    detail: `Payment of INR ${params.order.grandTotal.toFixed(2)} confirmed (${params.method.toUpperCase()}). Invoice ${invoiceNumber} & expense synced.`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    const otherUid =
      params.actorUid === params.order.createdBy
        ? params.order.shopkeeperId
        : params.order.createdBy;
    if (otherUid) {
      await createNotification({
        recipientUid: otherUid,
        createdBy: params.actorUid,
        familyId: params.order.familyId,
        orderId: params.order.id,
        titleEn: 'Payment Confirmed & Invoice Ready',
        titleHi: 'भुगतान सत्यापित और इनवॉइस तैयार',
        bodyEn: `₹${params.order.grandTotal.toFixed(2)} confirmed for order ${params.order.id.slice(-6).toUpperCase()}.`,
        bodyHi: `ऑर्डर ${params.order.id.slice(-6).toUpperCase()} के लिए ₹${params.order.grandTotal.toFixed(2)} का भुगतान सत्यापित हुआ।`,
        type: 'payment',
      });
    }
    void writeAuditLog({
      actorUid: params.actorUid,
      familyId: params.order.familyId,
      action: 'payment_and_expense_synced',
      targetType: 'order',
      targetId: params.order.id,
      summary: `Synced invoice ${invoiceNumber} and deterministic expense ${expenseTxId}`,
    });
    return { invoiceId, expenseTxId };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `orders/${params.order.id}`);
  }
}

export async function fetchOrderItems(orderId: string): Promise<OrderItem[]> {
  try {
    const snap = await getDocs(collection(db, 'orders', orderId, 'items'));
    return snap.docs.map((d) => d.data() as OrderItem);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `orders/${orderId}/items`);
  }
}

export async function fetchGroceryItemsForList(familyId: string, listId: string): Promise<GroceryItem[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'groceryItems'),
        where('familyId', '==', familyId),
        where('listId', '==', listId)
      )
    );
    return snap.docs.map((d) => d.data() as GroceryItem);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'groceryItems');
  }
}
