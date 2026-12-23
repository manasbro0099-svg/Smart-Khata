import React, { useEffect, useState } from 'react';
import { sendEmailVerification, signOut, type User } from 'firebase/auth';
import { BookOpen, CheckCircle2, Globe, LogOut, MailCheck, RefreshCw } from 'lucide-react';
import { mapAuthError, translations } from '@/src/i18n/translations';
import { auth } from '@/src/lib/firebase';
import type { Language } from '@/src/types/khata';

interface VerifyEmailScreenProps {
  user: User;
  lang: Language;
  onToggleLang: () => void;
  onVerified: () => Promise<void>;
}

export const VerifyEmailScreen: React.FC<VerifyEmailScreenProps> = ({
  user,
  lang,
  onToggleLang,
  onVerified,
}) => {
  const t = translations[lang];
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const handleCheckVerified = async () => {
    setChecking(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      await user.reload();
      if (auth.currentUser?.emailVerified) {
        await auth.currentUser.getIdToken(true);
        await onVerified();
      } else {
        setErrorMsg(t.notVerifiedYet);
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err, lang).message);
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    setResending(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      await sendEmailVerification(user);
      setStatusMsg(t.verificationResent);
      setCooldown(45);
    } catch (err) {
      setErrorMsg(mapAuthError(err, lang).message);
    } finally {
      setResending(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between px-5 py-6 sm:px-10">
      <header className="max-w-3xl w-full mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-teal-700 flex items-center justify-center text-white">
            <BookOpen className="w-4 h-4" />
          </div>
          <span className="font-display text-lg font-bold text-slate-900 whitespace-nowrap">
            {t.brand}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-teal-700" />
            <span>{t.switchLang}</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.logoutBtn}</span>
          </button>
        </div>
      </header>

      <main className="max-w-md w-full mx-auto my-10 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="w-12 h-12 rounded-xl bg-teal-50 border border-teal-100 flex items-center justify-center text-teal-700">
          <MailCheck className="w-6 h-6" />
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-2xl font-bold text-slate-900 [text-wrap:balance]">
            {t.verifyTitle}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">{t.verifySubtitle}</p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs">
          <div className="text-slate-500">{t.verifyEmailLabel}</div>
          <div className="font-mono font-semibold text-slate-900 mt-0.5 break-all">
            {user.email}
          </div>
        </div>

        {statusMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg p-3 text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-3 text-xs font-medium">
            {errorMsg}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            onClick={handleCheckVerified}
            disabled={checking}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? t.checkingVerification : t.checkVerifiedBtn}</span>
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={resending || cooldown > 0}
            className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-sm font-medium rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
          >
            {cooldown > 0 ? `${t.resendCooldown} ${cooldown}s` : t.resendVerifyBtn}
          </button>
        </div>
      </main>

      <div className="h-4" />
    </div>
  );
};
