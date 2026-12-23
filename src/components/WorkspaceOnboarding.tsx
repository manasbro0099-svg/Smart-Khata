import React, { useEffect, useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Globe, KeyRound, LogOut, Mail, PlusCircle, Store, Users } from 'lucide-react';
import { getRoleLabel, translations } from '@/src/i18n/translations';
import { auth, db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import {
  acceptEmailInvite,
  createFamilyAccount,
  joinFamilyByCode,
  registerShop,
} from '@/src/lib/khataService';
import type { CurrencyCode, EmailInvite, Language, UserProfile } from '@/src/types/khata';

interface WorkspaceOnboardingProps {
  user: User;
  profile: UserProfile;
  lang: Language;
  onToggleLang: () => void;
  onFamilyReady: (familyId: string) => void;
  onShopReady: (shopId: string) => void;
}

export const WorkspaceOnboarding: React.FC<WorkspaceOnboardingProps> = ({
  user,
  profile,
  lang,
  onToggleLang,
  onFamilyReady,
  onShopReady,
}) => {
  const t = translations[lang];
  const [tab, setTab] = useState<'create' | 'join' | 'shop'>(
    profile.accountType === 'shopkeeper' ? 'shop' : 'create'
  );
  const [familyName, setFamilyName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [monthlyBudget, setMonthlyBudget] = useState('50000');
  const [inviteCode, setInviteCode] = useState('');

  // Shop registration state
  const [shopName, setShopName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [shopCategory, setShopCategory] = useState('Kirana & Groceries');

  const [pendingInvites, setPendingInvites] = useState<EmailInvite[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!user.email || !user.emailVerified) return;
    const q = query(
      collection(db, 'emailInvites'),
      where('invitedEmail', '==', user.email.toLowerCase()),
      where('status', '==', 'pending')
    );
    return onSnapshot(
      q,
      (snap) => setPendingInvites(snap.docs.map((d) => d.data() as EmailInvite)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'emailInvites')
    );
  }, [user.email, user.emailVerified]);

  const handleCreateFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (familyName.trim().length < 2) {
      setErrorMsg(lang === 'hi' ? 'परिवार का नाम दर्ज करें।' : 'Please enter a family name.');
      return;
    }
    setLoading(true);
    try {
      const { familyId } = await createFamilyAccount({
        uid: user.uid,
        displayName: profile.displayName || user.displayName || 'Owner',
        familyName,
        currency,
        monthlyBudget: Number(monthlyBudget) || 0,
      });
      onFamilyReady(familyId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      setLoading(false);
    }
  };

  const handleJoinFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await joinFamilyByCode({
        uid: user.uid,
        displayName: profile.displayName || user.displayName || 'Member',
        code: inviteCode,
      });
      if (res.status === 'invalid') setErrorMsg(t.invalidInviteCode);
      else onFamilyReady(res.familyId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (shopName.trim().length < 2 || phone.trim().length < 6 || address.trim().length < 4) {
      setErrorMsg(lang === 'hi' ? 'कृपया दुकान का पूरा विवरण दर्ज करें।' : 'Please enter shop name, valid phone, and full address.');
      return;
    }
    setLoading(true);
    try {
      const shopId = await registerShop({
        ownerUid: user.uid,
        name: shopName,
        ownerName: profile.displayName || user.displayName || 'Shopkeeper',
        phone,
        address,
        city: city || 'Local City',
        category: shopCategory,
      });
      onShopReady(shopId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptInvite = async (inv: EmailInvite) => {
    setErrorMsg('');
    setLoading(true);
    try {
      await acceptEmailInvite({
        uid: user.uid,
        displayName: profile.displayName || user.displayName || 'Member',
        invite: inv,
      });
      onFamilyReady(inv.familyId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9]">
      <header className="bg-[#0B1220] text-white px-5 py-3.5 border-b border-white/10">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="Smart Khata" className="w-8 h-8 rounded-lg" />
            <span className="font-display text-lg font-bold">{t.brand}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={onToggleLang} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/15 rounded-lg cursor-pointer">
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              <span>{t.switchLang}</span>
            </button>
            <button type="button" onClick={() => signOut(auth)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/15 rounded-lg cursor-pointer">
              <LogOut className="w-3.5 h-3.5" />
              <span>{t.logoutBtn}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-5 py-10 space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            {t.onboardingTitle}
          </h1>
          <p className="text-sm text-slate-600">{t.onboardingSubtitle}</p>
        </div>

        {pendingInvites.length > 0 && (
          <section className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
              <Mail className="w-4 h-4 text-emerald-700" />
              <h2>{t.pendingInvitesTitle}</h2>
            </div>
            <div className="divide-y divide-emerald-200/70">
              {pendingInvites.map((inv) => (
                <div key={inv.id} className="py-2.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{inv.familyName}</div>
                    <div className="text-xs text-slate-600">{t.pendingInviteFrom}: {getRoleLabel(inv.role, lang)}</div>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleAcceptInvite(inv)}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    {t.acceptJoinBtn}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="grid grid-cols-3 bg-slate-100 p-1.5 gap-1.5 border-b border-slate-200">
            {(
              [
                { id: 'create', label: t.createFamilyTab, icon: <PlusCircle className="w-4 h-4" /> },
                { id: 'join', label: t.joinFamilyTab, icon: <Users className="w-4 h-4" /> },
                { id: 'shop', label: t.createShopTab, icon: <Store className="w-4 h-4" /> },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setErrorMsg('');
                }}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  tab === item.id ? 'bg-[#0B1220] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="p-6 sm:p-8">
            {errorMsg && (
              <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-3 text-xs font-semibold">
                {errorMsg}
              </div>
            )}

            {tab === 'create' && (
              <form onSubmit={handleCreateFamily} className="space-y-4">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">{t.familyNameLabel}</label>
                  <input type="text" required maxLength={80} value={familyName} onChange={(e) => setFamilyName(e.target.value)} placeholder={t.familyNamePlaceholder} className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600" />
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">{t.currencyLabel}</label>
                    <select value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)} className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white">
                      <option value="INR">INR (₹)</option>
                      <option value="USD">USD ($)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">{t.monthlyBudgetLabel}</label>
                    <input type="number" min={0} value={monthlyBudget} onChange={(e) => setMonthlyBudget(e.target.value)} className="w-full px-3.5 py-2.5 text-sm font-mono-num border border-slate-300 rounded-lg" />
                  </div>
                </div>
                <button type="submit" disabled={loading} className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg disabled:opacity-60 cursor-pointer">
                  {loading ? t.creatingFamily : t.createFamilyBtn}
                </button>
              </form>
            )}

            {tab === 'join' && (
              <form onSubmit={handleJoinFamily} className="space-y-4">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">{t.inviteCodeLabel}</label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input type="text" required maxLength={24} value={inviteCode} onChange={(e) => setInviteCode(e.target.value.toUpperCase())} placeholder={t.inviteCodePlaceholder} className="w-full pl-9 pr-3.5 py-2.5 text-sm font-mono uppercase tracking-wider border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600" />
                  </div>
                </div>
                <button type="submit" disabled={loading} className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg disabled:opacity-60 cursor-pointer">
                  {loading ? t.joiningFamily : t.joinFamilyBtn}
                </button>
              </form>
            )}

            {tab === 'shop' && (
              <form onSubmit={handleRegisterShop} className="space-y-4">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    {lang === 'hi' ? 'दुकान का नाम' : 'Shop Name'}
                  </label>
                  <input type="text" required maxLength={80} value={shopName} onChange={(e) => setShopName(e.target.value)} placeholder="e.g., Sharma Kirana & General Store" className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600" />
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      {lang === 'hi' ? 'संपर्क नंबर' : 'Contact Phone'}
                    </label>
                    <input type="tel" required maxLength={24} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" className="w-full px-3.5 py-2.5 text-sm font-mono-num border border-slate-300 rounded-lg" />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      {lang === 'hi' ? 'शहर / क्षेत्र' : 'City / Area'}
                    </label>
                    <input type="text" required maxLength={60} value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g., Jaipur" className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg" />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    {lang === 'hi' ? 'दुकान का पता' : 'Full Shop Address'}
                  </label>
                  <input type="text" required maxLength={200} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Shop 12, Main Market Road" className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    {lang === 'hi' ? 'दुकान श्रेणी' : 'Shop Category'}
                  </label>
                  <select value={shopCategory} onChange={(e) => setShopCategory(e.target.value)} className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white">
                    <option value="Kirana & Groceries">Kirana &amp; Groceries</option>
                    <option value="Supermarket">Supermarket</option>
                    <option value="Organic & Dairy">Organic &amp; Dairy</option>
                    <option value="Fruits & Vegetables">Fruits &amp; Vegetables</option>
                  </select>
                </div>
                <button type="submit" disabled={loading} className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg disabled:opacity-60 cursor-pointer">
                  {loading ? t.savingBtn : lang === 'hi' ? 'दुकान पंजीकृत करें' : 'Create Shop Profile'}
                </button>
              </form>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
