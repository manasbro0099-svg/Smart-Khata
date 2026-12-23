import React, { useState } from 'react';
import { sendPasswordResetEmail, signOut, type User } from 'firebase/auth';
import {
  Check,
  Copy,
  KeyRound,
  LogOut,
  MailPlus,
  RefreshCw,
  Shield,
  ShieldCheck,
  Store,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { PWAInstallButton } from '@/src/components/PWAControls';
import { getRoleLabel, mapAuthError, translations } from '@/src/i18n/translations';
import { auth } from '@/src/lib/firebase';
import {
  removeFamilyMember,
  revokeEmailInvite,
  rotateInviteCode,
  sendEmailInvite,
  updateFamilySettings,
  updateMemberRole,
  updateUserProfileSettings,
} from '@/src/lib/khataService';
import {
  ADMIN_EMAIL,
  type CurrencyCode,
  type EmailInvite,
  type Family,
  type FamilyMember,
  type FamilyRole,
  type Language,
  type Shop,
  type UserProfile,
} from '@/src/types/khata';

interface FamilyViewProps {
  family: Family;
  members: FamilyMember[];
  sentInvites: EmailInvite[];
  shops: Shop[];
  currentUser: User;
  role: FamilyRole;
  lang: Language;
  onLeftFamily: () => void;
}

export const FamilyView: React.FC<FamilyViewProps> = ({
  family,
  members,
  sentInvites,
  shops,
  currentUser,
  role,
  lang,
  onLeftFamily,
}) => {
  const t = translations[lang];
  const isOwner = role === 'owner';

  const [copiedKey, setCopiedKey] = useState<'id' | 'code' | null>(null);
  const [rotateRole, setRotateRole] = useState<'member' | 'readonly'>('member');
  const [rotating, setRotating] = useState(false);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'member' | 'readonly'>('member');
  const [sendingInvite, setSendingInvite] = useState(false);
  const [inviteMsg, setInviteMsg] = useState('');
  const [inviteErr, setInviteErr] = useState('');

  const [familyName, setFamilyName] = useState(family.name);
  const [currency, setCurrency] = useState<CurrencyCode>(family.currency);
  const [monthlyBudget, setMonthlyBudget] = useState(String(family.monthlyBudget));
  const [preferredShopId, setPreferredShopId] = useState(family.preferredShopId || '');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const [busyMemberUid, setBusyMemberUid] = useState<string | null>(null);

  const handleCopy = async (val: string, key: 'id' | 'code') => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore
    }
  };

  const handleRotateCode = async () => {
    setRotating(true);
    try {
      await rotateInviteCode({
        family,
        ownerUid: currentUser.uid,
        defaultRole: rotateRole,
      });
    } finally {
      setRotating(false);
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteMsg('');
    setInviteErr('');
    const trimmed = inviteEmail.trim().toLowerCase();
    if (!trimmed || !trimmed.includes('@')) {
      setInviteErr(t.invalidEmail);
      return;
    }

    setSendingInvite(true);
    try {
      await sendEmailInvite({
        family,
        ownerUid: currentUser.uid,
        email: trimmed,
        role: inviteRole,
      });
      setInviteMsg(`${t.inviteSentSuccess} ${trimmed}`);
      setInviteEmail('');
    } catch (err) {
      setInviteErr(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      setSendingInvite(false);
    }
  };

  const handleRoleChange = async (memberUid: string, nextRole: 'member' | 'readonly') => {
    setBusyMemberUid(memberUid);
    try {
      await updateMemberRole({ familyId: family.id, memberUid, role: nextRole });
    } finally {
      setBusyMemberUid(null);
    }
  };

  const handleRemoveMember = async (memberUid: string, isSelf = false) => {
    setBusyMemberUid(memberUid);
    try {
      await removeFamilyMember({
        familyId: family.id,
        memberUid,
        isSelfLeaving: isSelf,
      });
      if (isSelf) onLeftFamily();
    } finally {
      setBusyMemberUid(null);
    }
  };

  const handleSaveFamilySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSaved(false);
    try {
      await updateFamilySettings({
        familyId: family.id,
        name: familyName,
        currency,
        monthlyBudget: Number(monthlyBudget) || 0,
        preferredShopId,
      });
      setSettingsSaved(true);
      window.setTimeout(() => setSettingsSaved(false), 3000);
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900">{t.familyHeading}</h2>
        <p className="text-xs text-slate-500 mt-0.5">{t.familySubtitle}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                {t.inviteCodeCardTitle}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{t.inviteCodeCardDesc}</p>
            </div>
            <KeyRound className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>

          <div className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
            <code className="font-mono text-base font-bold tracking-widest text-slate-900">
              {family.inviteCode}
            </code>
            <button
              type="button"
              onClick={() => handleCopy(family.inviteCode, 'code')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer"
            >
              {copiedKey === 'code' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{t.copiedBtn}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>{t.copyBtn}</span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 text-xs pt-1">
            <span className="text-slate-500">
              {t.familyIdLabel}: <code className="font-mono text-slate-700">{family.id}</code>
            </span>
            <button
              type="button"
              onClick={() => handleCopy(family.id, 'id')}
              className="text-emerald-700 hover:underline font-medium whitespace-nowrap cursor-pointer"
            >
              {copiedKey === 'id' ? t.copiedBtn : t.copyBtn}
            </button>
          </div>

          {isOwner && (
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-600">{t.defaultJoinRoleLabel}:</span>
                <select
                  aria-label={t.defaultJoinRoleLabel}
                  value={rotateRole}
                  onChange={(e) => setRotateRole(e.target.value as 'member' | 'readonly')}
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs font-medium"
                >
                  <option value="member">{t.roleMember}</option>
                  <option value="readonly">{t.roleReadonly}</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleRotateCode}
                disabled={rotating}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B1220] hover:bg-slate-800 text-white text-xs font-semibold rounded-lg disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${rotating ? 'animate-spin' : ''}`} />
                <span>{t.rotateCodeBtn}</span>
              </button>
            </div>
          )}
        </section>

        {isOwner ? (
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  {t.inviteByEmailTitle}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{t.inviteByEmailDesc}</p>
              </div>
              <MailPlus className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>

            <form onSubmit={handleSendInvite} className="space-y-3">
              {inviteErr && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-2.5 text-xs">
                  {inviteErr}
                </div>
              )}
              {inviteMsg && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg p-2.5 text-xs">
                  {inviteMsg}
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-2.5">
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder={t.emailPlaceholder}
                  className="sm:col-span-2 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
                />
                <select
                  aria-label={t.pendingInviteFrom}
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as 'member' | 'readonly')}
                  className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg"
                >
                  <option value="member">{t.roleMember}</option>
                  <option value="readonly">{t.roleReadonly}</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={sendingInvite}
                className="w-full py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {sendingInvite ? t.sendingInvite : t.sendInviteBtn}
              </button>
            </form>
          </section>
        ) : (
          <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-1.5">
              <h3 className="font-display text-sm font-bold text-slate-900">
                {getRoleLabel(role, lang)}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {lang === 'hi'
                  ? 'केवल परिवार स्वामी (Owner) ही सदस्यों को आमंत्रित कर सकते हैं या उनकी अनुमतियाँ बदल सकते हैं।'
                  : 'Only the Family Owner can invite new members, rotate invitation codes, or modify member permissions.'}
              </p>
            </div>
            <button
              type="button"
              disabled={busyMemberUid === currentUser.uid}
              onClick={() => handleRemoveMember(currentUser.uid, true)}
              className="w-fit px-4 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold rounded-lg cursor-pointer"
            >
              {t.leaveFamilyBtn}
            </button>
          </section>
        )}
      </div>

      {/* Members Roster */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="font-display text-sm font-bold text-slate-900">
            {t.membersListTitle} ({members.length})
          </h3>
        </div>
        <div className="divide-y divide-slate-100">
          {members.map((m) => {
            const isSelf = m.uid === currentUser.uid;
            const isMemberOwner = m.role === 'owner';
            return (
              <div
                key={m.uid}
                className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <span className="truncate">{m.displayName}</span>
                    {isSelf && (
                      <span className="text-xs font-normal text-emerald-700">· {t.youTag}</span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{getRoleLabel(m.role, lang)}</div>
                </div>

                {isOwner && !isMemberOwner && !isSelf && (
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Role for ${m.displayName}`}
                      disabled={busyMemberUid === m.uid}
                      value={m.role}
                      onChange={(e) =>
                        handleRoleChange(m.uid, e.target.value as 'member' | 'readonly')
                      }
                      className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="member">{t.roleMember}</option>
                      <option value="readonly">{t.roleReadonly}</option>
                    </select>

                    <button
                      type="button"
                      disabled={busyMemberUid === m.uid}
                      onClick={() => handleRemoveMember(m.uid, false)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t.removeMemberBtn}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {isOwner && sentInvites.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="font-display text-sm font-bold text-slate-900">
              {t.pendingSentInvitesTitle}
            </h3>
          </div>
          <div className="divide-y divide-slate-100">
            {sentInvites.map((inv) => (
              <div
                key={inv.id}
                className="px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-mono font-semibold text-slate-900">{inv.invitedEmail}</div>
                  <div className="text-slate-500 mt-0.5">
                    {getRoleLabel(inv.role, lang)} · {inv.status}
                  </div>
                </div>
                {inv.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => revokeEmailInvite(inv.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer"
                  >
                    {t.revokeBtn}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {isOwner && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-sm font-bold text-slate-900">{t.familySettingsTitle}</h3>
          {settingsSaved && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg p-3 text-xs font-medium">
              {t.settingsSaved}
            </div>
          )}
          <form onSubmit={handleSaveFamilySettings} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <div className="space-y-1.5">
              <label htmlFor="set-fam-name" className="block text-xs font-semibold text-slate-700">
                {t.familyNameLabel}
              </label>
              <input
                id="set-fam-name"
                type="text"
                required
                maxLength={80}
                value={familyName}
                onChange={(e) => setFamilyName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="set-fam-curr" className="block text-xs font-semibold text-slate-700">
                {t.currencyLabel}
              </label>
              <select
                id="set-fam-curr"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="set-fam-bdg" className="block text-xs font-semibold text-slate-700">
                {t.monthlyBudgetLabel}
              </label>
              <input
                id="set-fam-bdg"
                type="number"
                min={0}
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-slate-300 rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="set-fam-shop" className="block text-xs font-semibold text-slate-700">
                {lang === 'hi' ? 'पसंदीदा किराना दुकान' : 'Preferred Grocery Shop'}
              </label>
              <select
                id="set-fam-shop"
                value={preferredShopId}
                onChange={(e) => setPreferredShopId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="">{lang === 'hi' ? 'कोई नहीं' : 'None'}</option>
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
              <button
                type="submit"
                disabled={savingSettings}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {savingSettings ? t.savingEntry : t.saveSettingsBtn}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
};

interface SettingsViewProps {
  user: User;
  profile: UserProfile;
  familyId: string;
  role: FamilyRole;
  lang: Language;
  onChangeLang: (next: Language) => void;
  onSwitchWorkspace?: (target: 'shopkeeper' | 'admin') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  profile,
  familyId,
  role,
  lang,
  onChangeLang,
  onSwitchWorkspace,
}) => {
  const t = translations[lang];
  const [displayName, setDisplayName] = useState(profile.displayName || user.displayName || '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [resetMsg, setResetMsg] = useState('');
  const [resetErr, setResetErr] = useState('');

  const isAdmin =
    (user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase() ||
    profile.accountType === 'admin';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (displayName.trim().length < 2) return;
    setSaving(true);
    setSavedMsg('');
    try {
      await updateUserProfileSettings({
        user,
        familyId,
        displayName,
        language: lang,
      });
      setSavedMsg(t.profileSaved);
    } finally {
      setSaving(false);
    }
  };

  const handleSendReset = async () => {
    if (!user.email) return;
    setResetMsg('');
    setResetErr('');
    try {
      await sendPasswordResetEmail(auth, user.email);
      setResetMsg(t.resetEmailSent);
    } catch (err) {
      setResetErr(mapAuthError(err, lang).message);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900">{t.settingsHeading}</h2>
        <p className="text-xs text-slate-500 mt-0.5">{t.settingsSubtitle}</p>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-sm font-bold text-slate-900">{t.profileSectionTitle}</h3>
          <PWAInstallButton lang={lang} />
        </div>
        {savedMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg p-3 text-xs font-medium">
            {savedMsg}
          </div>
        )}
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="prof-name" className="block text-xs font-semibold text-slate-700">
              {t.fullName}
            </label>
            <input
              id="prof-name"
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-lang" className="block text-xs font-semibold text-slate-700">
              {t.languagePrefLabel}
            </label>
            <select
              id="prof-lang"
              value={lang}
              onChange={(e) => onChangeLang(e.target.value as Language)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
            >
              <option value="en">English</option>
              <option value="hi">हिन्दी (Hindi)</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
          >
            {saving ? t.savingEntry : t.saveProfileBtn}
          </button>
        </form>
      </section>

      {onSwitchWorkspace && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <h3 className="font-display text-sm font-bold text-slate-900">
            {lang === 'hi' ? 'अन्य कार्यक्षेत्र खोलें' : 'Switch Workspace Portal'}
          </h3>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onSwitchWorkspace('shopkeeper')}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B1220] hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Store className="w-4 h-4 text-emerald-400" />
              <span>{lang === 'hi' ? 'दुकानदार डैशबोर्ड' : 'Shopkeeper Portal'}</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onSwitchWorkspace('admin')}
                className="inline-flex items-center gap-2 px-4 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Shield className="w-4 h-4" />
                <span>{lang === 'hi' ? 'एडमिन कंसोल' : 'Admin Console'}</span>
              </button>
            )}
          </div>
        </section>
      )}

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-slate-900">
            {t.securitySectionTitle}
          </h3>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <UserCheck className="w-4 h-4" />
            <span>{t.verifiedBadge}</span>
          </span>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1 text-xs">
          <div className="text-slate-500">{t.emailAddress}</div>
          <div className="font-mono font-semibold text-slate-900">{user.email}</div>
          <div className="text-slate-500 pt-1">{getRoleLabel(role, lang)}</div>
        </div>

        {resetMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg p-3 text-xs font-medium">
            {resetMsg}
          </div>
        )}
        {resetErr && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-3 text-xs font-medium">
            {resetErr}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={handleSendReset}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>{t.sendResetFromSettings}</span>
          </button>

          <button
            type="button"
            onClick={() => signOut(auth)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.logoutBtn}</span>
          </button>
        </div>
      </section>
    </div>
  );
};
