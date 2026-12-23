import React, { useEffect, useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  Bell,
  BookOpen,
  FileText,
  Globe,
  HandCoins,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  PiggyBank,
  Plus,
  QrCode,
  Settings,
  Shield,
  ShoppingBasket,
  Store,
  Users,
  X,
} from 'lucide-react';
import { FamilyView, SettingsView } from '@/src/components/FamilyAndSettings';
import { GroceryManager } from '@/src/components/GroceryManager';
import { NotificationsPanel } from '@/src/components/NotificationsPanel';
import { OrdersAndInvoicesView } from '@/src/components/OrdersAndInvoicesView';
import { LedgerView, OverviewView } from '@/src/components/OverviewAndLedger';
import { PWAInstallButton } from '@/src/components/PWAControls';
import { TransactionModal } from '@/src/components/TransactionModal';
import { BudgetsView, UdharView } from '@/src/components/UdharAndBudgets';
import { getRoleLabel, translations } from '@/src/i18n/translations';
import { auth, db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { clearActiveFamily, memberKey } from '@/src/lib/khataService';
import {
  ADMIN_EMAIL,
  type AppNotification,
  type Budget,
  type EmailInvite,
  type Family,
  type FamilyMember,
  type FamilyTab,
  type GroceryItem,
  type GroceryList,
  type Invoice,
  type Language,
  type Order,
  type Shop,
  type Transaction,
  type TransactionType,
  type UserProfile,
} from '@/src/types/khata';

interface DashboardAppProps {
  user: User;
  profile: UserProfile;
  familyId: string;
  lang: Language;
  onChangeLang: (next: Language) => void;
  onFamilyLost: () => void;
  onSwitchWorkspace?: (target: 'shopkeeper' | 'admin') => void;
}

export const DashboardApp: React.FC<DashboardAppProps> = ({
  user,
  profile,
  familyId,
  lang,
  onChangeLang,
  onFamilyLost,
  onSwitchWorkspace,
}) => {
  const t = translations[lang];
  const [activeTab, setActiveTab] = useState<FamilyTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [family, setFamily] = useState<Family | null>(null);
  const [myMember, setMyMember] = useState<FamilyMember | null>(null);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [shops, setShops] = useState<Shop[]>([]);
  const [groceryLists, setGroceryLists] = useState<GroceryList[]>([]);
  const [groceryItems, setGroceryItems] = useState<GroceryItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [sentInvites, setSentInvites] = useState<EmailInvite[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [modalDefaultType, setModalDefaultType] = useState<TransactionType>('expense');

  const [focusOrderId, setFocusOrderId] = useState<string>('');
  const [ephemeralCodeMap, setEphemeralCodeMap] = useState<
    Record<string, { rawCode: string; expiresAtMs: number }>
  >({});

  const isAdmin =
    (user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase() ||
    profile.accountType === 'admin';

  useEffect(() => {
    let active = true;
    const unsubs: (() => void)[] = [];
    const mKey = memberKey(familyId, user.uid);

    const verifyAndSubscribe = async () => {
      setLoading(true);
      try {
        const myMemberSnap = await getDoc(doc(db, 'familyMembers', mKey));
        if (!active) return;

        if (!myMemberSnap.exists()) {
          try {
            await clearActiveFamily(user.uid);
          } catch {
            // Fall through to onboarding even if stale profile cleanup hit a transient error
          }
          onFamilyLost();
          return;
        }

        // Listen to my membership document
        unsubs.push(
          onSnapshot(
            doc(db, 'familyMembers', mKey),
            (snap) => {
              if (!snap.exists()) {
                void clearActiveFamily(user.uid).then(() => onFamilyLost());
                return;
              }
              setMyMember(snap.data() as FamilyMember);
            },
            (err) => handleFirestoreError(err, OperationType.GET, `familyMembers/${mKey}`)
          )
        );

        // Family document
        unsubs.push(
          onSnapshot(
            doc(db, 'families', familyId),
            (snap) => {
              if (snap.exists()) setFamily(snap.data() as Family);
              setLoading(false);
            },
            (err) => handleFirestoreError(err, OperationType.GET, `families/${familyId}`)
          )
        );

        // Flat familyMembers query
        unsubs.push(
          onSnapshot(
            query(collection(db, 'familyMembers'), where('familyId', '==', familyId)),
            (snap) => setMembers(snap.docs.map((d) => d.data() as FamilyMember)),
            (err) => handleFirestoreError(err, OperationType.LIST, 'familyMembers')
          )
        );

        // Flat transactions query
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'transactions'),
              where('familyId', '==', familyId),
              orderBy('date', 'desc')
            ),
            (snap) => setTransactions(snap.docs.map((d) => d.data() as Transaction)),
            (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
          )
        );

        // Flat budgets query
        unsubs.push(
          onSnapshot(
            query(collection(db, 'budgets'), where('familyId', '==', familyId)),
            (snap) => setBudgets(snap.docs.map((d) => d.data() as Budget)),
            (err) => handleFirestoreError(err, OperationType.LIST, 'budgets')
          )
        );

        // Active shops directory (read-only for families)
        unsubs.push(
          onSnapshot(
            query(collection(db, 'shops')),
            (snap) => setShops(snap.docs.map((d) => d.data() as Shop)),
            () => {
              // ignore non-critical directory error
            }
          )
        );

        // Grocery lists & items
        unsubs.push(
          onSnapshot(
            query(collection(db, 'groceryLists'), where('familyId', '==', familyId)),
            (snap) => setGroceryLists(snap.docs.map((d) => d.data() as GroceryList)),
            (err) => handleFirestoreError(err, OperationType.LIST, 'groceryLists')
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'groceryItems'), where('familyId', '==', familyId)),
            (snap) => setGroceryItems(snap.docs.map((d) => d.data() as GroceryItem)),
            (err) => handleFirestoreError(err, OperationType.LIST, 'groceryItems')
          )
        );

        // Orders & Invoices
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'orders'),
              where('familyId', '==', familyId),
              orderBy('updatedAt', 'desc')
            ),
            (snap) => setOrders(snap.docs.map((d) => d.data() as Order)),
            (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
          )
        );

        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'invoices'),
              where('familyId', '==', familyId),
              orderBy('createdAt', 'desc')
            ),
            (snap) => setInvoices(snap.docs.map((d) => d.data() as Invoice)),
            (err) => handleFirestoreError(err, OperationType.LIST, 'invoices')
          )
        );

        // Notifications for this user
        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'notifications'),
              where('recipientUid', '==', user.uid),
              orderBy('createdAt', 'desc')
            ),
            (snap) => setNotifications(snap.docs.map((d) => d.data() as AppNotification)),
            () => {
              // non-blocking
            }
          )
        );

        // Email invites (owner only)
        if ((myMemberSnap.data() as FamilyMember).role === 'owner') {
          unsubs.push(
            onSnapshot(
              query(collection(db, 'emailInvites'), where('familyOwnerId', '==', user.uid)),
              (snap) => {
                setSentInvites(
                  snap.docs
                    .map((d) => d.data() as EmailInvite)
                    .filter((inv) => inv.familyId === familyId)
                );
              },
              (err) => handleFirestoreError(err, OperationType.LIST, 'emailInvites')
            )
          );
        }
      } catch (err) {
        if (active) {
          handleFirestoreError(err, OperationType.GET, `familyMembers/${mKey}`);
        }
      }
    };

    void verifyAndSubscribe();

    return () => {
      active = false;
      unsubs.forEach((u) => u());
    };
  }, [familyId, user.uid, onFamilyLost]);

  const role = myMember?.role || 'readonly';
  const canWrite = role === 'owner' || role === 'member';
  const unreadNotifs = notifications.filter((n) => !n.read).length;

  const openAddModal = (defaultType: TransactionType = 'expense') => {
    setEditingTx(null);
    setModalDefaultType(defaultType);
    setModalOpen(true);
  };

  const openEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setModalOpen(true);
  };

  const handleOrderShared = (payload: { orderId: string; rawCode: string; expiresAtMs: number }) => {
    setEphemeralCodeMap((prev) => ({
      ...prev,
      [payload.orderId]: { rawCode: payload.rawCode, expiresAtMs: payload.expiresAtMs },
    }));
    setFocusOrderId(payload.orderId);
    setActiveTab('orders');
  };

  const navItems: { id: FamilyTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: t.navOverview, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'transactions', label: t.navTransactions, icon: <ListOrdered className="w-4 h-4" /> },
    { id: 'grocery', label: t.navGrocery, icon: <ShoppingBasket className="w-4 h-4" /> },
    { id: 'orders', label: t.navOrders, icon: <QrCode className="w-4 h-4" /> },
    { id: 'invoices', label: t.navInvoices, icon: <FileText className="w-4 h-4" /> },
    { id: 'udhar', label: t.navUdhar, icon: <HandCoins className="w-4 h-4" /> },
    { id: 'budgets', label: t.navBudgets, icon: <PiggyBank className="w-4 h-4" /> },
    { id: 'family', label: t.navFamily, icon: <Users className="w-4 h-4" /> },
    { id: 'notifications', label: t.navNotifications, icon: <Bell className="w-4 h-4" />, badge: unreadNotifs || undefined },
    { id: 'settings', label: t.navSettings, icon: <Settings className="w-4 h-4" /> },
  ];

  const currentNavLabel = navItems.find((n) => n.id === activeTab)?.label || t.navOverview;

  if (loading || !family || !myMember) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="space-y-3 text-center">
          <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">{t.loadingKhata}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Deep Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0B1220] text-slate-200 flex flex-col justify-between transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-500 text-[#0B1220] flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
              <span className="font-display text-lg font-bold text-white truncate">
                {t.brand}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation"
              className="lg:hidden p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="px-4 py-3.5 border-b border-white/10 shrink-0">
            <div className="text-xs font-bold text-white truncate">{family.name}</div>
            <div className="text-[11px] text-emerald-400 mt-0.5 truncate">
              {getRoleLabel(role, lang)}
            </div>
          </div>

          <nav className="p-3 space-y-0.5 overflow-y-auto flex-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-emerald-500/15 text-emerald-300 font-semibold'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className={active ? 'text-emerald-400' : 'text-slate-400'}>
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge ? (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold bg-emerald-500 text-[#0B1220] rounded-full">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-2.5 shrink-0">
          {onSwitchWorkspace && (
            <div className="space-y-1 pb-2 border-b border-white/10">
              <button
                type="button"
                onClick={() => onSwitchWorkspace('shopkeeper')}
                className="w-full inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-white/5 rounded-lg cursor-pointer"
              >
                <Store className="w-3.5 h-3.5 text-emerald-400" />
                <span>{lang === 'hi' ? 'दुकानदार पोर्टल' : 'Shopkeeper Portal'}</span>
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onSwitchWorkspace('admin')}
                  className="w-full inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-white/5 rounded-lg cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5 text-amber-400" />
                  <span>{lang === 'hi' ? 'एडमिन कंसोल' : 'Admin Console'}</span>
                </button>
              )}
            </div>
          )}
          <div className="text-xs">
            <div className="font-semibold text-white truncate">{myMember.displayName}</div>
            <div className="text-slate-400 truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-white/15 rounded-lg cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.logoutBtn}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-medium text-slate-500 truncate">
              <span className="hidden sm:inline">{family.name}</span>
              <span className="hidden sm:inline mx-2 text-slate-300">/</span>
              <span className="font-bold text-slate-900">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton lang={lang} />
            <button
              type="button"
              onClick={() => onChangeLang(lang === 'en' ? 'hi' : 'en')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-600" />
              <span>{t.switchLang}</span>
            </button>

            {canWrite ? (
              <button
                type="button"
                onClick={() => openAddModal('expense')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">{t.addEntryBtn}</span>
              </button>
            ) : (
              <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                {t.readOnlyBadge}
              </span>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              family={family}
              transactions={transactions}
              lang={lang}
              role={role}
              onAddEntry={openAddModal}
              onViewLedger={() => setActiveTab('transactions')}
            />
          )}

          {activeTab === 'transactions' && (
            <LedgerView
              family={family}
              transactions={transactions}
              lang={lang}
              role={role}
              userUid={user.uid}
              onAddEntry={() => openAddModal('expense')}
              onEditEntry={openEditModal}
            />
          )}

          {activeTab === 'grocery' && (
            <GroceryManager
              family={family}
              lists={groceryLists}
              items={groceryItems}
              shops={shops}
              userUid={user.uid}
              userName={myMember.displayName}
              role={role}
              lang={lang}
              onOrderShared={handleOrderShared}
            />
          )}

          {(activeTab === 'orders' || activeTab === 'invoices') && (
            <OrdersAndInvoicesView
              mode={activeTab}
              orders={orders}
              invoices={invoices}
              currency={family.currency}
              userUid={user.uid}
              userName={myMember.displayName}
              role={role}
              lang={lang}
              initialOrderId={focusOrderId}
              ephemeralCodeMap={ephemeralCodeMap}
              onSaveEphemeralCode={(orderId, rawCode, expiresAtMs) =>
                setEphemeralCodeMap((prev) => ({ ...prev, [orderId]: { rawCode, expiresAtMs } }))
              }
              onClearEphemeralCode={(orderId) =>
                setEphemeralCodeMap((prev) => {
                  const next = { ...prev };
                  delete next[orderId];
                  return next;
                })
              }
            />
          )}

          {activeTab === 'udhar' && (
            <UdharView
              family={family}
              transactions={transactions}
              lang={lang}
              role={role}
              onAddUdhar={(type) => openAddModal(type)}
            />
          )}

          {activeTab === 'budgets' && (
            <BudgetsView
              family={family}
              budgets={budgets}
              transactions={transactions}
              lang={lang}
              role={role}
              userUid={user.uid}
            />
          )}

          {activeTab === 'family' && (
            <FamilyView
              family={family}
              members={members}
              sentInvites={sentInvites}
              shops={shops}
              currentUser={user}
              role={role}
              lang={lang}
              onLeftFamily={onFamilyLost}
            />
          )}

          {activeTab === 'notifications' && (
            <NotificationsPanel
              notifications={notifications}
              lang={lang}
              onOpenOrder={(orderId) => {
                setFocusOrderId(orderId);
                setActiveTab('orders');
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              user={user}
              profile={profile}
              familyId={family.id}
              role={role}
              lang={lang}
              onChangeLang={onChangeLang}
              onSwitchWorkspace={onSwitchWorkspace}
            />
          )}
        </main>
      </div>

      {canWrite && (
        <TransactionModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          familyId={family.id}
          userUid={user.uid}
          userName={myMember.displayName}
          lang={lang}
          editingTx={editingTx}
          defaultType={modalDefaultType}
        />
      )}
    </div>
  );
};
