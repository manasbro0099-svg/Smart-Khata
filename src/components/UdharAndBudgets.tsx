import React, { useMemo, useState } from 'react';
import { CheckCheck, Plus, Trash2 } from 'lucide-react';
import { CATEGORY_PRESETS, getCategoryLabel, translations } from '@/src/i18n/translations';
import { formatCurrency, formatDateShort } from '@/src/lib/formatters';
import { deleteBudget, settlePartyTransactions, upsertBudget } from '@/src/lib/khataService';
import type {
  Budget,
  Family,
  FamilyRole,
  Language,
  Transaction,
  TransactionType,
} from '@/src/types/khata';

interface UdharViewProps {
  family: Family;
  transactions: Transaction[];
  lang: Language;
  role: FamilyRole;
  onAddUdhar: (defaultType: TransactionType) => void;
}

export const UdharView: React.FC<UdharViewProps> = ({
  family,
  transactions,
  lang,
  role,
  onAddUdhar,
}) => {
  const t = translations[lang];
  const canWrite = role === 'owner' || role === 'member';
  const [settlingParty, setSettlingParty] = useState<string | null>(null);

  const parties = useMemo(() => {
    const map = new Map<
      string,
      { party: string; netPending: number; pendingCount: number; txs: Transaction[] }
    >();

    for (const tx of transactions) {
      if (tx.type !== 'udhar_given' && tx.type !== 'udhar_received') continue;
      const party = tx.partyName || 'Unnamed Party';
      const current = map.get(party) || { party, netPending: 0, pendingCount: 0, txs: [] };
      current.txs.push(tx);
      if (!tx.settled) {
        current.pendingCount += 1;
        current.netPending += tx.type === 'udhar_given' ? tx.amount : -tx.amount;
      }
      map.set(party, current);
    }

    return Array.from(map.values()).sort((a, b) => Math.abs(b.netPending) - Math.abs(a.netPending));
  }, [transactions]);

  const handleSettleParty = async (partyName: string, txs: Transaction[]) => {
    setSettlingParty(partyName);
    try {
      await settlePartyTransactions(txs);
    } finally {
      setSettlingParty(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">{t.udharHeading}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t.udharSubtitle}</p>
        </div>
        {canWrite && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onAddUdhar('udhar_given')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0B1220] hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-400" />
              <span>{t.filterUdharGiven}</span>
            </button>
            <button
              type="button"
              onClick={() => onAddUdhar('udhar_received')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.filterUdharReceived}</span>
            </button>
          </div>
        )}
      </div>

      {parties.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">{t.noUdharParties}</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">{t.noUdharPartiesDesc}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {parties.map((p) => (
            <section key={p.party} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">{p.party}</h3>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {p.txs.length} {t.entriesCount} · {p.pendingCount} {t.pendingLabel}
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className={`font-mono-num text-lg font-bold ${
                      p.netPending > 0
                        ? 'text-emerald-700'
                        : p.netPending < 0
                          ? 'text-rose-700'
                          : 'text-slate-500'
                    }`}
                  >
                    {formatCurrency(Math.abs(p.netPending), family.currency, lang)}
                  </div>
                  <div className="text-xs text-slate-500">
                    {p.netPending > 0
                      ? t.udharToReceive
                      : p.netPending < 0
                        ? t.udharToPay
                        : t.settledLabel}
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3 space-y-2">
                {p.txs.slice(0, 3).map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 truncate pr-3">
                      {formatDateShort(tx.date, lang)} ·{' '}
                      {tx.type === 'udhar_given' ? t.filterUdharGiven : t.filterUdharReceived}
                      {tx.note ? ` — ${tx.note}` : ''}
                    </span>
                    <span
                      className={`font-mono-num font-semibold whitespace-nowrap ${
                        tx.settled ? 'text-slate-400 line-through' : 'text-slate-800'
                      }`}
                    >
                      {formatCurrency(tx.amount, family.currency, lang)}
                    </span>
                  </div>
                ))}
              </div>

              {canWrite && p.pendingCount > 0 && (
                <button
                  type="button"
                  disabled={settlingParty === p.party}
                  onClick={() => handleSettleParty(p.party, p.txs)}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{t.settleAllBtn}</span>
                </button>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
};

interface BudgetsViewProps {
  family: Family;
  budgets: Budget[];
  transactions: Transaction[];
  lang: Language;
  role: FamilyRole;
  userUid: string;
}

export const BudgetsView: React.FC<BudgetsViewProps> = ({
  family,
  budgets,
  transactions,
  lang,
  role,
  userUid,
}) => {
  const t = translations[lang];
  const canWrite = role === 'owner' || role === 'member';
  const [category, setCategory] = useState('Groceries');
  const [limit, setLimit] = useState('');
  const [saving, setSaving] = useState(false);

  const monthPrefix = new Date().toISOString().slice(0, 7);

  const spendByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type === 'expense' && tx.date.startsWith(monthPrefix)) {
        map.set(tx.category, (map.get(tx.category) || 0) + tx.amount);
      }
    }
    return map;
  }, [transactions, monthPrefix]);

  const handleAddBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(limit);
    if (!Number.isFinite(num) || num <= 0) return;

    const existing = budgets.find((b) => b.category === category);
    setSaving(true);
    try {
      await upsertBudget({
        familyId: family.id,
        budgetId: existing?.id,
        category,
        monthlyLimit: num,
        updatedBy: userUid,
      });
      setLimit('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900">{t.budgetsHeading}</h2>
        <p className="text-xs text-slate-500 mt-0.5">{t.budgetsSubtitle}</p>
      </div>

      {canWrite && (
        <form
          onSubmit={handleAddBudget}
          className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end"
        >
          <div className="space-y-1.5">
            <label htmlFor="bdg-cat" className="block text-xs font-semibold text-slate-700">
              {t.txCategoryLabel}
            </label>
            <select
              id="bdg-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            >
              {Object.keys(CATEGORY_PRESETS).map((cat) => (
                <option key={cat} value={cat}>
                  {getCategoryLabel(cat, lang)}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="bdg-limit" className="block text-xs font-semibold text-slate-700">
              {t.budgetLimitLabel}
            </label>
            <input
              id="bdg-limit"
              type="number"
              required
              min="1"
              step="100"
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              placeholder="10000"
              className="w-full px-3.5 py-2.5 text-sm font-mono-num bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {saving ? t.savingEntry : t.addBudgetBtn}
          </button>
        </form>
      )}

      {budgets.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">{t.noBudgetsYet}</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">{t.noBudgetsDesc}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {budgets.map((b) => {
            const spent = spendByCategory.get(b.category) || 0;
            const pct = Math.min(100, Math.round((spent / b.monthlyLimit) * 100));
            const diff = b.monthlyLimit - spent;

            return (
              <section key={b.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {getCategoryLabel(b.category, lang)}
                  </h3>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => deleteBudget(b.id)}
                      aria-label={t.deleteAction}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-slate-500">
                    {t.spentThisMonth}:{' '}
                    <strong className="font-mono-num text-slate-900">
                      {formatCurrency(spent, family.currency, lang)}
                    </strong>
                  </span>
                  <span className="font-mono-num text-slate-600">
                    {t.budgetLimitLabel}: {formatCurrency(b.monthlyLimit, family.currency, lang)}
                  </span>
                </div>

                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full rounded-full transition-all ${
                      diff < 0 ? 'bg-rose-600' : pct >= 80 ? 'bg-amber-500' : 'bg-emerald-600'
                    }`}
                  />
                </div>

                <div className={`text-xs font-medium ${diff < 0 ? 'text-rose-700' : 'text-slate-600'}`}>
                  {diff < 0
                    ? `${t.overBudget} ${formatCurrency(Math.abs(diff), family.currency, lang)}`
                    : `${t.remainingBudget}: ${formatCurrency(diff, family.currency, lang)}`}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
