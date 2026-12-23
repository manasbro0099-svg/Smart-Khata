import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { CATEGORY_PRESETS, getCategoryLabel, translations } from '@/src/i18n/translations';
import { createTransaction, updateTransaction } from '@/src/lib/khataService';
import {
  BLUEPRINT_LIMITS,
  type Language,
  type PaymentMode,
  type Transaction,
  type TransactionType,
} from '@/src/types/khata';

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  familyId: string;
  userUid: string;
  userName: string;
  lang: Language;
  editingTx: Transaction | null;
  defaultType?: TransactionType;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  onClose,
  familyId,
  userUid,
  userName,
  lang,
  editingTx,
  defaultType = 'expense',
}) => {
  const t = translations[lang];
  const [type, setType] = useState<TransactionType>(defaultType);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Groceries');
  const [partyName, setPartyName] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('upi');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [settled, setSettled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    if (editingTx) {
      setType(editingTx.type);
      setAmount(String(editingTx.amount));
      setCategory(editingTx.category);
      setPartyName(editingTx.partyName);
      setPaymentMode(editingTx.paymentMode);
      setDate(editingTx.date);
      setNote(editingTx.note);
      setSettled(editingTx.settled);
    } else {
      setType(defaultType);
      setAmount('');
      setCategory(
        defaultType === 'income'
          ? 'Salary'
          : defaultType === 'udhar_given' || defaultType === 'udhar_received'
            ? 'Udhar'
            : 'Groceries'
      );
      setPartyName('');
      setPaymentMode('upi');
      setDate(new Date().toISOString().slice(0, 10));
      setNote('');
      setSettled(defaultType === 'income' || defaultType === 'expense');
    }
  }, [isOpen, editingTx, defaultType]);

  if (!isOpen) return null;

  const isUdhar = type === 'udhar_given' || type === 'udhar_received';

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    if (!editingTx) {
      if (nextType === 'income') {
        setCategory('Salary');
        setSettled(true);
      } else if (nextType === 'expense') {
        setCategory('Groceries');
        setSettled(true);
      } else {
        setCategory('Udhar');
        setSettled(false);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0 || numAmount > BLUEPRINT_LIMITS.MAX_AMOUNT) {
      setErrorMsg(lang === 'hi' ? 'कृपया सही राशि दर्ज करें।' : 'Please enter a valid positive amount.');
      return;
    }
    if (isUdhar && partyName.trim().length === 0) {
      setErrorMsg(
        lang === 'hi'
          ? 'उधार प्रविष्टि के लिए व्यक्ति या दुकान का नाम आवश्यक है।'
          : 'Party or person name is required for Udhar entries.'
      );
      return;
    }

    setSaving(true);
    try {
      if (editingTx) {
        await updateTransaction({
          txId: editingTx.id,
          type,
          amount: numAmount,
          category,
          partyName,
          paymentMode,
          note,
          date,
          settled,
        });
      } else {
        await createTransaction({
          familyId,
          type,
          amount: numAmount,
          category,
          partyName,
          paymentMode,
          note,
          date,
          settled,
          createdBy: userUid,
          createdByName: userName,
        });
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="tx-modal-title" className="font-display text-lg font-bold text-slate-900">
            {editingTx ? t.editEntryTitle : t.addEntryTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancelBtn}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-3 text-xs font-medium">
              {errorMsg}
            </div>
          )}

          {/* Type Selector */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">{t.txTypeLabel}</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'expense', label: t.filterExpense },
                  { id: 'income', label: t.filterIncome },
                  { id: 'udhar_given', label: t.filterUdharGiven },
                  { id: 'udhar_received', label: t.filterUdharReceived },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTypeChange(item.id)}
                  className={`py-2 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    type === item.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="tx-amount" className="block text-xs font-semibold text-slate-700">
                {t.txAmountLabel}
              </label>
              <input
                id="tx-amount"
                type="number"
                required
                min="0.01"
                max={BLUEPRINT_LIMITS.MAX_AMOUNT}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2.5 text-sm font-mono-num bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="tx-date" className="block text-xs font-semibold text-slate-700">
                {t.txDateLabel}
              </label>
              <input
                id="tx-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono-num bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="tx-category" className="block text-xs font-semibold text-slate-700">
                {t.txCategoryLabel}
              </label>
              <select
                id="tx-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
              >
                {Object.keys(CATEGORY_PRESETS).map((key) => (
                  <option key={key} value={key}>
                    {getCategoryLabel(key, lang)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="tx-mode" className="block text-xs font-semibold text-slate-700">
                {t.txPaymentModeLabel}
              </label>
              <select
                id="tx-mode"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
              >
                <option value="upi">{t.modeUpi}</option>
                <option value="cash">{t.modeCash}</option>
                <option value="bank">{t.modeBank}</option>
                <option value="card">{t.modeCard}</option>
                <option value="razorpay">{t.modeRazorpay}</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tx-party" className="block text-xs font-semibold text-slate-700">
              {t.txPartyLabel} {isUdhar ? '*' : ''}
            </label>
            <input
              id="tx-party"
              type="text"
              maxLength={BLUEPRINT_LIMITS.MAX_PARTY_LEN}
              required={isUdhar}
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
              placeholder={t.txPartyPlaceholder}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tx-note" className="block text-xs font-semibold text-slate-700">
              {t.txNoteLabel}
            </label>
            <textarea
              id="tx-note"
              rows={2}
              maxLength={BLUEPRINT_LIMITS.MAX_NOTE_LEN}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.txNotePlaceholder}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700 resize-none"
            />
          </div>

          {isUdhar && (
            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={settled}
                onChange={(e) => setSettled(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span>{t.settledLabel}</span>
            </label>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
            >
              {t.cancelBtn}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              {saving ? t.savingEntry : t.saveEntryBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
