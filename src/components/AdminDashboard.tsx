import React, { useEffect, useMemo, useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import { collection, doc, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import {
  Activity,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  ShoppingBag,
  Store,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PWAInstallButton } from '@/src/components/PWAControls';
import { getOrderStatusLabel, translations } from '@/src/i18n/translations';
import { auth, db } from '@/src/lib/firebase';
import { formatCurrency } from '@/src/lib/formatters';
import type {
  AdminTab,
  AuditLog,
  Family,
  Language,
  Order,
  Shop,
  UserProfile,
} from '@/src/types/khata';

interface AdminDashboardProps {
  user: User;
  profile: UserProfile;
  lang: Language;
  onChangeLang: (next: Language) => void;
  onSwitchWorkspace: (target: 'family' | 'shopkeeper') => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  profile,
  lang,
  onChangeLang,
  onSwitchWorkspace,
}) => {
  const t = translations[lang];
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [shops, setShops] = useState<Shop[]>([]);
  const [families, setFamilies] = useState<Family[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    const unsubs = [
      onSnapshot(collection(db, 'users'), (snap) => {
        setUsers(snap.docs.map((d) => d.data() as UserProfile));
      }),
      onSnapshot(collection(db, 'shops'), (snap) => {
        setShops(snap.docs.map((d) => d.data() as Shop));
      }),
      onSnapshot(collection(db, 'families'), (snap) => {
        setFamilies(snap.docs.map((d) => d.data() as Family));
      }),
      onSnapshot(query(collection(db, 'orders'), orderBy('createdAt', 'desc')), (snap) => {
        setOrders(snap.docs.map((d) => d.data() as Order));
      }),
      onSnapshot(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc')), (snap) => {
        setLogs(snap.docs.slice(0, 100).map((d) => d.data() as AuditLog));
      }),
    ];
    return () => unsubs.forEach((u) => u());
  }, []);

  const orderStatusChartData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of orders) {
      counts.set(o.status, (counts.get(o.status) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([status, count]) => ({
      name: getOrderStatusLabel(status as Order['status'], lang),
      count,
    }));
  }, [orders, lang]);

  const gmv = useMemo(
    () => orders.filter((o) => o.paymentStatus === 'paid').reduce((s, o) => s + o.grandTotal, 0),
    [orders]
  );

  const toggleShopActive = async (shop: Shop) => {
    await updateDoc(doc(db, 'shops', shop.id), { isActive: !shop.isActive });
  };

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: t.adminOverview, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'users', label: t.adminUsers, icon: <Users className="w-4 h-4" /> },
    { id: 'shops', label: t.adminShops, icon: <Store className="w-4 h-4" /> },
    { id: 'families', label: t.adminFamilies, icon: <Users className="w-4 h-4" /> },
    { id: 'orders', label: t.adminOrders, icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'audit', label: t.adminAudit, icon: <Activity className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0B1220] text-slate-200 flex flex-col justify-between transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-400 text-[#0B1220] flex items-center justify-center">
                <Shield className="w-4 h-4" />
              </div>
              <div>
                <div className="font-display text-base font-bold text-white">{t.brand}</div>
                <div className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">
                  {t.roleAdmin}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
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
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg cursor-pointer ${
                    active
                      ? 'bg-emerald-500/15 text-emerald-300 font-semibold'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span className={active ? 'text-emerald-400' : 'text-slate-400'}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-2.5">
          <div className="text-xs pb-2 border-b border-white/10">
            <div className="font-bold text-white truncate">{profile.displayName}</div>
            <div className="text-slate-400 truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={() => onSwitchWorkspace('family')}
            className="w-full inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/5 rounded-lg cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-emerald-400" />
            <span>{lang === 'hi' ? 'परिवार पोर्टल खोलें' : 'Open Family Portal'}</span>
          </button>
          <button
            type="button"
            onClick={() => onSwitchWorkspace('shopkeeper')}
            className="w-full inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/5 rounded-lg cursor-pointer"
          >
            <Store className="w-3.5 h-3.5 text-emerald-400" />
            <span>{lang === 'hi' ? 'दुकानदार पोर्टल खोलें' : 'Open Shopkeeper Portal'}</span>
          </button>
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

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm font-bold text-slate-900">
              {t.roleAdmin} / {navItems.find((n) => n.id === activeTab)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <PWAInstallButton lang={lang} />
            <button
              type="button"
              onClick={() => onChangeLang(lang === 'en' ? 'hi' : 'en')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-600" />
              <span>{t.switchLang}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Registered Users</div>
                  <div className="font-mono-num text-2xl font-bold text-slate-900 mt-2">
                    {users.length}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Households / Families</div>
                  <div className="font-mono-num text-2xl font-bold text-slate-900 mt-2">
                    {families.length}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Registered Shops</div>
                  <div className="font-mono-num text-2xl font-bold text-emerald-700 mt-2">
                    {shops.length}
                  </div>
                </div>
                <div className="bg-[#0B1220] text-white rounded-xl p-5">
                  <div className="text-xs text-slate-300">Verified Order GMV</div>
                  <div className="font-mono-num text-2xl font-bold text-emerald-400 mt-2">
                    {formatCurrency(gmv, 'INR', lang)}
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Order Distribution by Status
                </h2>
                {orderStatusChartData.length === 0 ? (
                  <p className="text-xs text-slate-500">No orders recorded yet.</p>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={orderStatusChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#10B981" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'users' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Account Type</th>
                    <th className="py-3 px-4">Family ID</th>
                    <th className="py-3 px-4">Shop ID</th>
                    <th className="py-3 px-4">Lang</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {users.map((u) => (
                    <tr key={u.uid}>
                      <td className="py-3 px-4 font-semibold">{u.displayName}</td>
                      <td className="py-3 px-4 text-xs uppercase font-semibold text-emerald-700">
                        {u.accountType}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500">
                        {u.activeFamilyId || '—'}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500">
                        {u.shopId || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs uppercase">{u.language}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'shops' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Shop Name</th>
                    <th className="py-3 px-4">Owner</th>
                    <th className="py-3 px-4">City</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {shops.map((s) => (
                    <tr key={s.id}>
                      <td className="py-3 px-4 font-semibold">{s.name}</td>
                      <td className="py-3 px-4">{s.ownerName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{s.city || '—'}</td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span className={s.isActive ? 'text-emerald-700' : 'text-rose-600'}>
                          {s.isActive ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => toggleShopActive(s)}
                          className="px-3 py-1 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          {s.isActive ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'families' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Family Name</th>
                    <th className="py-3 px-4">Family ID</th>
                    <th className="py-3 px-4">Currency</th>
                    <th className="py-3 px-4 text-right">Monthly Budget</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {families.map((f) => (
                    <tr key={f.id}>
                      <td className="py-3 px-4 font-semibold">{f.name}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500">{f.id}</td>
                      <td className="py-3 px-4 text-xs">{f.currency}</td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold">
                        {formatCurrency(f.monthlyBudget, f.currency, lang)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Order ID</th>
                    <th className="py-3 px-4">Family</th>
                    <th className="py-3 px-4">Shop</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-3 px-4 font-mono text-xs">{o.id}</td>
                      <td className="py-3 px-4 font-semibold">{o.familyName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{o.shopName || 'Unclaimed'}</td>
                      <td className="py-3 px-4 text-xs font-semibold text-emerald-700">
                        {getOrderStatusLabel(o.status, lang)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-bold">
                        {formatCurrency(o.grandTotal, 'INR', lang)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Summary</th>
                    <th className="py-3 px-4">Target</th>
                    <th className="py-3 px-4">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-3 px-4 font-mono font-bold text-[#0B1220] whitespace-nowrap">
                        {l.action}
                      </td>
                      <td className="py-3 px-4 text-slate-700">{l.summary}</td>
                      <td className="py-3 px-4 font-mono text-slate-500">
                        {l.targetType}:{l.targetId.slice(-8)}
                      </td>
                      <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                        {l.createdAt?.toDate().toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
