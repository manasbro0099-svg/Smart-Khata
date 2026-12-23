import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AdminDashboard } from '@/src/components/AdminDashboard';
import { AuthScreen } from '@/src/components/AuthScreen';
import { DashboardApp } from '@/src/components/DashboardApp';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { LandingPage } from '@/src/components/LandingPage';
import { OfflineIndicator } from '@/src/components/PWAControls';
import { ShopkeeperDashboard } from '@/src/components/ShopkeeperDashboard';
import { VerifyEmailScreen } from '@/src/components/VerifyEmailScreen';
import { WorkspaceOnboarding } from '@/src/components/WorkspaceOnboarding';
import { translations } from '@/src/i18n/translations';
import { auth } from '@/src/lib/firebase';
import { ensureUserDocuments, updateUserLanguage } from '@/src/lib/khataService';
import { ADMIN_EMAIL, type AccountType, type Language, type UserProfile } from '@/src/types/khata';

const LANG_STORAGE_KEY = 'smart_khata_lang';

function AppContent() {
  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    return saved === 'hi' ? 'hi' : 'en';
  });
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [asyncError, setAsyncError] = useState<Error | null>(null);

  // Logged-out landing vs auth view
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [preferredRole, setPreferredRole] = useState<AccountType>('family');

  // Optional workspace override (for users with multiple workspaces or Admin)
  const [workspaceView, setWorkspaceView] = useState<AccountType | null>(null);

  const langRef = useRef<Language>(lang);
  langRef.current = lang;
  const preferredRoleRef = useRef<AccountType>(preferredRole);
  preferredRoleRef.current = preferredRole;

  if (asyncError) {
    throw asyncError;
  }

  const handleSetLang = useCallback(
    (next: Language) => {
      setLang(next);
      localStorage.setItem(LANG_STORAGE_KEY, next);
      if (user && user.emailVerified) {
        void updateUserLanguage(user.uid, next);
      }
    },
    [user]
  );

  const toggleLang = useCallback(() => {
    handleSetLang(lang === 'en' ? 'hi' : 'en');
  }, [lang, handleSetLang]);

  const hydrateProfile = useCallback(async (currentUser: User, fallbackLang: Language) => {
    if (!currentUser.emailVerified) {
      setProfile(null);
      return;
    }
    setLoadingProfile(true);
    try {
      const loaded = await ensureUserDocuments(
        currentUser,
        fallbackLang,
        preferredRoleRef.current
      );
      setProfile(loaded);
      if (loaded.language === 'en' || loaded.language === 'hi') {
        setLang(loaded.language);
        localStorage.setItem(LANG_STORAGE_KEY, loaded.language);
      }
    } catch (err) {
      setAsyncError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setEmailVerified(Boolean(currentUser?.emailVerified));
      setAuthReady(true);
      if (currentUser && currentUser.emailVerified) {
        void hydrateProfile(currentUser, langRef.current);
      } else {
        setProfile(null);
        setWorkspaceView(null);
        setLoadingProfile(false);
      }
    });
    return () => unsub();
  }, [hydrateProfile]);

  const handleVerified = useCallback(async () => {
    if (auth.currentUser) {
      setUser(auth.currentUser);
      setEmailVerified(Boolean(auth.currentUser.emailVerified));
      await hydrateProfile(auth.currentUser, lang);
    }
  }, [hydrateProfile, lang]);

  const handleFamilyReady = useCallback((familyId: string) => {
    setProfile((prev) =>
      prev ? { ...prev, activeFamilyId: familyId, accountType: 'family' } : prev
    );
    setWorkspaceView('family');
  }, []);

  const handleFamilyLost = useCallback(() => {
    setProfile((prev) => (prev ? { ...prev, activeFamilyId: '' } : prev));
    setWorkspaceView(null);
  }, []);

  const handleShopReady = useCallback((shopId: string) => {
    setProfile((prev) =>
      prev ? { ...prev, shopId, accountType: 'shopkeeper' } : prev
    );
    setWorkspaceView('shopkeeper');
  }, []);

  if (!authReady || loadingProfile) {
    return (
      <div className="min-h-screen bg-[#0B1220] flex items-center justify-center p-6">
        <div className="space-y-3 text-center">
          <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-300">{translations[lang].loadingKhata}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    if (!showAuth) {
      return (
        <LandingPage
          lang={lang}
          onToggleLang={toggleLang}
          onOpenAuth={(mode, role) => {
            setAuthMode(mode);
            if (role) setPreferredRole(role);
            setShowAuth(true);
          }}
        />
      );
    }
    return (
      <AuthScreen
        lang={lang}
        onToggleLang={toggleLang}
        initialMode={authMode}
        initialAccountType={preferredRole}
        onSelectAccountType={(role) => setPreferredRole(role)}
        onBackToLanding={() => setShowAuth(false)}
      />
    );
  }

  if (!emailVerified) {
    return (
      <VerifyEmailScreen
        user={user}
        lang={lang}
        onToggleLang={toggleLang}
        onVerified={handleVerified}
      />
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-[#0B1220] flex items-center justify-center p-6">
        <div className="space-y-3 text-center">
          <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-300">{translations[lang].loadingKhata}</p>
        </div>
      </div>
    );
  }

  const isAdmin =
    (user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase() ||
    profile.accountType === 'admin';

  const effectiveView: AccountType =
    workspaceView ||
    (isAdmin ? 'admin' : profile.accountType === 'shopkeeper' ? 'shopkeeper' : 'family');

  if (effectiveView === 'admin' && isAdmin) {
    return (
      <AdminDashboard
        user={user}
        profile={profile}
        lang={lang}
        onChangeLang={handleSetLang}
        onSwitchWorkspace={(target) => setWorkspaceView(target)}
      />
    );
  }

  if (effectiveView === 'shopkeeper') {
    if (!profile.shopId) {
      return (
        <WorkspaceOnboarding
          user={user}
          profile={{ ...profile, accountType: 'shopkeeper' }}
          lang={lang}
          onToggleLang={toggleLang}
          onFamilyReady={handleFamilyReady}
          onShopReady={handleShopReady}
        />
      );
    }
    return (
      <ShopkeeperDashboard
        user={user}
        profile={profile}
        shopId={profile.shopId}
        lang={lang}
        onChangeLang={handleSetLang}
        onSwitchWorkspace={(target) => setWorkspaceView(target)}
      />
    );
  }

  if (!profile.activeFamilyId) {
    return (
      <WorkspaceOnboarding
        user={user}
        profile={profile}
        lang={lang}
        onToggleLang={toggleLang}
        onFamilyReady={handleFamilyReady}
        onShopReady={handleShopReady}
      />
    );
  }

  return (
    <DashboardApp
      user={user}
      profile={profile}
      familyId={profile.activeFamilyId}
      lang={lang}
      onChangeLang={handleSetLang}
      onFamilyLost={handleFamilyLost}
      onSwitchWorkspace={(target) => setWorkspaceView(target)}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <OfflineIndicator />
      <AppContent />
    </ErrorBoundary>
  );
}
