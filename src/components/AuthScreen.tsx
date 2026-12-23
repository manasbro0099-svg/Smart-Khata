import React, { useState } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { ArrowLeft, Eye, EyeOff, Globe, Lock, Mail, ShieldCheck, Store, User as UserIcon, Users } from 'lucide-react';
import { mapAuthError, translations } from '@/src/i18n/translations';
import { auth, FIREBASE_PROJECT_ID, googleProvider } from '@/src/lib/firebase';
import type { AccountType, Language } from '@/src/types/khata';

type AuthMode = 'login' | 'signup' | 'forgot';

interface AuthScreenProps {
  lang: Language;
  onToggleLang: () => void;
  initialMode?: AuthMode;
  initialAccountType?: AccountType;
  onSelectAccountType?: (type: AccountType) => void;
  onBackToLanding?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  lang,
  onToggleLang,
  initialMode = 'login',
  initialAccountType = 'family',
  onSelectAccountType,
  onBackToLanding,
}) => {
  const t = translations[lang];
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [accountType, setAccountType] = useState<AccountType>(
    initialAccountType === 'shopkeeper' ? 'shopkeeper' : 'family'
  );
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showProviderGuide, setShowProviderGuide] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [imageBroken, setImageBroken] = useState(false);

  const pickRole = (type: AccountType) => {
    setAccountType(type);
    onSelectAccountType?.(type);
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMsg('');
    setResetSent(false);
    setShowProviderGuide(false);
  };

  const applyPersistence = async () => {
    await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setShowProviderGuide(false);
    if (!email.trim().includes('@')) {
      setErrorMsg(t.invalidEmail);
      return;
    }
    setLoading(true);
    try {
      await applyPersistence();
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const mapped = mapAuthError(err, lang);
      setErrorMsg(mapped.message);
      setShowProviderGuide(Boolean(mapped.isProviderDisabled));
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setShowProviderGuide(false);
    if (fullName.trim().length < 2) {
      setErrorMsg(t.invalidName);
      return;
    }
    if (!email.trim().includes('@')) {
      setErrorMsg(t.invalidEmail);
      return;
    }
    if (password.length < 6) {
      setErrorMsg(t.passwordTooShort);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg(t.passwordMismatch);
      return;
    }
    setLoading(true);
    try {
      onSelectAccountType?.(accountType);
      await applyPersistence();
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: fullName.trim().slice(0, 80) });
      await sendEmailVerification(cred.user);
    } catch (err) {
      const mapped = mapAuthError(err, lang);
      setErrorMsg(mapped.message);
      setShowProviderGuide(Boolean(mapped.isProviderDisabled));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setResetSent(false);
    if (!email.trim().includes('@')) {
      setErrorMsg(t.invalidEmail);
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setResetSent(true);
    } catch (err) {
      setErrorMsg(mapAuthError(err, lang).message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setShowProviderGuide(false);
    setLoading(true);
    try {
      onSelectAccountType?.(accountType);
      await applyPersistence();
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(mapAuthError(err, lang).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] grid lg:grid-cols-12">
      {/* Deep Navy Left Brand Panel */}
      <div className="hidden lg:flex lg:col-span-5 relative bg-[#0B1220] text-white overflow-hidden flex-col justify-between p-10">
        {!imageBroken ? (
          <img
            src="/src/assets/images/smart_khata_auth_panel_1795692498290.jpg"
            alt="Modern Indian study desk with ledger book"
            referrerPolicy="no-referrer"
            onError={() => setImageBroken(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-40"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0B1220] via-[#111C32] to-emerald-950/60" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1220] via-[#0B1220]/70 to-[#0B1220]/80" />

        <div className="relative z-10 flex items-center gap-2.5">
          <img src="/icon.svg" alt="Smart Khata" className="w-9 h-9 rounded-lg" />
          <span className="font-display text-xl font-bold tracking-tight">{t.brand}</span>
        </div>

        <div className="relative z-10 space-y-5 max-w-md">
          <p className="text-xs font-semibold text-emerald-400">
            {lang === 'hi' ? 'परिवार · दुकानदार · एडमिन' : 'Family · Shopkeeper · Admin'}
          </p>
          <h2 className="font-display text-3xl font-bold leading-tight [text-wrap:balance]">
            {lang === 'hi'
              ? 'सुरक्षित खाताबही और किराना ऑर्डर एक ही स्थान पर।'
              : 'Private family finances and digital kirana ordering in one trusted platform.'}
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            {lang === 'hi'
              ? 'हर परिवार का डेटा पूरी तरह अलग है। दुकानदार केवल एन्क्रिप्टेड QR कोड से साझा किया गया ऑर्डर ही देख सकते हैं।'
              : 'Household records are strictly isolated. Shopkeepers access only the specific grocery orders shared with them through single-use encrypted codes.'}
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Firebase Authentication &amp; Role-Based Firestore Rules</span>
        </div>
      </div>

      {/* Auth Form Right */}
      <div className="lg:col-span-7 flex flex-col justify-between px-5 py-6 sm:px-10 lg:px-16">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {onBackToLanding && (
              <button
                type="button"
                onClick={onBackToLanding}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{lang === 'hi' ? 'होम' : 'Home'}</span>
              </button>
            )}
            <div className="flex items-center gap-2 lg:hidden">
              <img src="/icon.svg" alt="Smart Khata" className="w-7 h-7 rounded-md" />
              <span className="font-display text-base font-bold text-slate-900">{t.brand}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-emerald-600" />
            <span>{t.switchLang}</span>
          </button>
        </header>

        <main className="w-full max-w-md mx-auto my-8">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
                {mode === 'login' ? t.loginTitle : mode === 'signup' ? t.signupTitle : t.forgotTitle}
              </h1>
              <p className="text-sm text-slate-600">
                {mode === 'login' ? t.loginSubtitle : mode === 'signup' ? t.signupSubtitle : t.forgotSubtitle}
              </p>
            </div>

            {mode !== 'forgot' && (
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => pickRole('family')}
                  className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    accountType === 'family' ? 'bg-[#0B1220] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{lang === 'hi' ? 'परिवार' : 'Family'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => pickRole('shopkeeper')}
                  className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    accountType === 'shopkeeper' ? 'bg-[#0B1220] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Store className="w-3.5 h-3.5" />
                  <span>{lang === 'hi' ? 'दुकानदार' : 'Shopkeeper'}</span>
                </button>
              </div>
            )}

            {errorMsg && (
              <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-3.5 text-xs space-y-2">
                <p className="font-semibold">{errorMsg}</p>
                {showProviderGuide && (
                  <p className="text-rose-700">
                    {t.emailProviderDisabledDesc} <code className="font-mono font-bold">{FIREBASE_PROJECT_ID}</code>
                  </p>
                )}
              </div>
            )}

            {resetSent && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg p-3.5 text-xs font-semibold">
                {t.resetEmailSent}
              </div>
            )}

            {mode !== 'forgot' && (
              <>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-sm font-semibold rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                  </svg>
                  <span>{t.continueWithGoogle}</span>
                </button>
                <div className="relative flex items-center justify-center">
                  <div className="border-t border-slate-200 w-full" />
                  <span className="bg-white px-3 text-xs text-slate-400 uppercase">{t.orDivider}</span>
                  <div className="border-t border-slate-200 w-full" />
                </div>
              </>
            )}

            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1">
                  <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700">{t.emailAddress}</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t.emailPlaceholder}
                      className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label htmlFor="auth-pw" className="block text-xs font-semibold text-slate-700">{t.password}</label>
                    <button type="button" onClick={() => switchMode('forgot')} className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer">
                      {t.forgotPasswordLink}
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-pw"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t.passwordPlaceholder}
                      className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} className="rounded border-slate-300 text-emerald-600" />
                  <span>{t.rememberMe}</span>
                </label>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {loading ? t.signingIn : t.signInBtn}
                </button>
              </form>
            )}

            {mode === 'signup' && (
              <form onSubmit={handleSignup} className="space-y-3.5">
                <div className="space-y-1">
                  <label htmlFor="su-name" className="block text-xs font-semibold text-slate-700">{t.fullName}</label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input id="su-name" type="text" required maxLength={80} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder={t.fullNamePlaceholder} className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600" />
                  </div>
                </div>
                <div className="space-y-1">
                  <label htmlFor="su-email" className="block text-xs font-semibold text-slate-700">{t.emailAddress}</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input id="su-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.emailPlaceholder} className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600" />
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="su-pw" className="block text-xs font-semibold text-slate-700">{t.password}</label>
                    <input id="su-pw" type={showPassword ? 'text' : 'password'} required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600" />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="su-pw2" className="block text-xs font-semibold text-slate-700">{t.confirmPassword}</label>
                    <input id="su-pw2" type={showPassword ? 'text' : 'password'} required minLength={6} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600" />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {loading ? t.creatingAccount : t.createAccountBtn}
                </button>
              </form>
            )}

            {mode === 'forgot' && (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                <div className="space-y-1">
                  <label htmlFor="fp-email" className="block text-xs font-semibold text-slate-700">{t.emailAddress}</label>
                  <input id="fp-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.emailPlaceholder} className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600" />
                </div>
                <button type="submit" disabled={loading} className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg cursor-pointer">
                  {loading ? t.sendingReset : t.sendResetBtn}
                </button>
              </form>
            )}

            <div className="pt-4 border-t border-slate-100 text-center text-xs text-slate-600">
              {mode === 'login' && (
                <span>
                  {t.noAccountPrompt}{' '}
                  <button type="button" onClick={() => switchMode('signup')} className="font-semibold text-emerald-700 hover:underline cursor-pointer">
                    {t.goToSignup}
                  </button>
                </span>
              )}
              {mode === 'signup' && (
                <span>
                  {t.hasAccountPrompt}{' '}
                  <button type="button" onClick={() => switchMode('login')} className="font-semibold text-emerald-700 hover:underline cursor-pointer">
                    {t.goToLogin}
                  </button>
                </span>
              )}
              {mode === 'forgot' && (
                <button type="button" onClick={() => switchMode('login')} className="font-semibold text-emerald-700 hover:underline cursor-pointer">
                  {t.backToLogin}
                </button>
              )}
            </div>
          </div>
        </main>
        <div className="h-2" />
      </div>
    </div>
  );
};
