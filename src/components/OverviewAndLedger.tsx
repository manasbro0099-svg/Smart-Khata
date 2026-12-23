import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Check,
  Download,
  Pencil,
  Plus,
  Search,
  Smartphone,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CATEGORY_PRESETS,
  getCategoryLabel,
  getPaymentModeLabel,
  getTxTypeLabel,
  translations,
} from '@/src/i18n/translations';
import { formatCurrency, formatDateShort } from '@/src/lib/formatters';
import { deleteTransaction, toggleTransactionSettled } from '@/src/lib/khataService';
import type {
  CurrencyCode,
  Family,
  FamilyRole,
  Language,
  Transaction,
  TransactionType,
} from '@/src/types/khata';

const PIE_COLORS = ['#10B981', '#0B1220', '#38BDF8', '#F59E0B', '#6366F1', '#EC4899', '#64748B'];

interface OverviewViewProps {
  family: Family;
  transactions: Transaction[];
  lang: Language;
  role: FamilyRole;
  onAddEntry: (defaultType?: TransactionType) => void;
  onViewLedger: () => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  family,
  transactions,
  lang,
  role,
  onAddEntry,
  onViewLedger,
}) => {
  const t = translations[lang];
  const canWrite = role === 'owner' || role === 'member';
  const currency: CurrencyCode = family.currency;
  const currentMonth = new Date().toISOString().slice(0, 7);

  const summary = useMemo(() => {
    let monthlyIncome = 0;
    let monthlyExpense = 0;
    let totalIncome = 0;
    let totalExpense = 0;
    let cashTotal = 0;
    let upiOnlineTotal = 0;
    let udharReceivable = 0;
    let udharPayable = 0;

    for (const tx of transactions) {
      if (tx.type === 'income') {
        totalIncome += tx.amount;
        if (tx.date.startsWith(currentMonth)) monthlyIncome += tx.amount;
      } else if (tx.type === 'expense') {
        totalExpense += tx.amount;
        if (tx.date.startsWith(currentMonth)) monthlyExpense += tx.amount;
      } else if (tx.type === 'udhar_given' && !tx.settled) {
        udharReceivable += tx.amount;
      } else if (tx.type === 'udhar_received' && !tx.settled) {
        udharPayable += tx.amount;
      }

      if (tx.type === 'income' || tx.type === 'expense') {
        if (tx.paymentMode === 'cash') cashTotal += tx.amount;
        if (
          tx.paymentMode === 'upi' ||
          tx.paymentMode === 'razorpay' ||
          tx.paymentMode === 'card' ||
          tx.paymentMode === 'bank'
        ) {
          upiOnlineTotal += tx.amount;
        }
      }
    }

    return {
      monthlyIncome,
      monthlyExpense,
      remainingBalance: totalIncome - totalExpense,
      cashTotal,
      upiOnlineTotal,
      udharReceivable,
      udharPayable,
      netUdhar: udharReceivable - udharPayable,
    };
  }, [transactions, currentMonth]);

  const monthlySeries = useMemo(() => {
    const months: { key: string; label: string; income: number; expense: number }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
        month: 'short',
      }).format(d);
      months.push({ key, label, income: 0, expense: 0 });
    }
    const map = new Map(months.map((m) => [m.key, m]));
    for (const tx of transactions) {
      const m = map.get(tx.date.slice(0, 7));
      if (!m) continue;
      if (tx.type === 'income') m.income += tx.amount;
      if (tx.type === 'expense') m.expense += tx.amount;
    }
    return months;
  }, [transactions, lang]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type === 'expense') {
        map.set(tx.category, (map.get(tx.category) || 0) + tx.amount);
      }
    }
    return Array.from(map.entries())
      .map(([cat, value]) => ({ name: getCategoryLabel(cat, lang), value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [transactions, lang]);

  const budgetPct =
    family.monthlyBudget > 0
      ? Math.min(100, Math.round((summary.monthlyExpense / family.monthlyBudget) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-[#0B1220] text-white rounded-xl p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-300">{t.netBalance}</div>
          <div className="font-mono-num text-2xl font-bold text-emerald-400">
            {formatCurrency(summary.remainingBalance, currency, lang)}
          </div>
          <div className="text-[11px] text-slate-400 truncate">{family.name}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t.totalIncome}</span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="font-mono-num text-xl font-bold text-emerald-700">
            {formatCurrency(summary.monthlyIncome, currency, lang)}
          </div>
          <div className="text-[11px] text-slate-400">{currentMonth}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t.totalExpense}</span>
            <ArrowUpRight className="w-4 h-4 text-rose-600" />
          </div>
          <div className="font-mono-num text-xl font-bold text-rose-700">
            {formatCurrency(summary.monthlyExpense, currency, lang)}
          </div>
          <div className="text-[11px] text-slate-400 font-mono-num">
            {budgetPct}% {lang === 'hi' ? 'बजट का' : 'of budget'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t.cashTxLabel}</span>
            <Banknote className="w-4 h-4 text-amber-600" />
          </div>
          <div className="font-mono-num text-xl font-bold text-slate-900">
            {formatCurrency(summary.cashTotal, currency, lang)}
          </div>
          <div className="text-[11px] text-slate-400">{t.modeCash}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t.upiTxLabel}</span>
            <Smartphone className="w-4 h-4 text-sky-600" />
          </div>
          <div className="font-mono-num text-xl font-bold text-slate-900">
            {formatCurrency(summary.upiOnlineTotal, currency, lang)}
          </div>
          <div className="text-[11px] text-slate-400">UPI / Razorpay / Card</div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-slate-900">
              {t.cashflowHeading}
            </h2>
            {canWrite && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onAddEntry('income')}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg cursor-pointer"
                >
                  + {t.filterIncome}
                </button>
                <button
                  type="button"
                  onClick={() => onAddEntry('expense')}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-[#0B1220] text-white rounded-lg cursor-pointer"
                >
                  + {t.filterExpense}
                </button>
              </div>
            )}
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="income" name={t.filterIncome} fill="#10B981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expense" name={t.filterExpense} fill="#0B1220" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            {lang === 'hi' ? 'श्रेणी के अनुसार खर्च' : 'Expense Categories'}
          </h2>
          {categoryBreakdown.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-xs text-slate-400">
              {t.noTransactionsYet}
            </div>
          ) : (
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryBreakdown}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={42}
                    outerRadius={72}
                    paddingAngle={2}
                  >
                    {categoryBreakdown.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="space-y-1.5 text-xs">
            {categoryBreakdown.slice(0, 4).map((c, idx) => (
              <div key={c.name} className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-slate-600 truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  <span className="truncate">{c.name}</span>
                </span>
                <span className="font-mono-num font-bold text-slate-900">
                  {formatCurrency(c.value, currency, lang)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Recent Transactions */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            {t.recentEntriesHeading}
          </h2>
          {transactions.length > 0 && (
            <button
              type="button"
              onClick={onViewLedger}
              className="text-xs font-semibold text-emerald-700 hover:underline whitespace-nowrap cursor-pointer"
            >
              {t.viewAllLedger}
            </button>
          )}
        </div>

        {transactions.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">{t.noTransactionsYet}</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">{t.noTransactionsDesc}</p>
            {canWrite && (
              <button
                type="button"
                onClick={() => onAddEntry('expense')}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t.logFirstEntry}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {transactions.slice(0, 6).map((tx) => {
              const isCredit = tx.type === 'income' || tx.type === 'udhar_received';
              return (
                <div
                  key={tx.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {tx.partyName ? `${tx.partyName} · ` : ''}
                      {getCategoryLabel(tx.category, lang)}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {formatDateShort(tx.date, lang)} · {getTxTypeLabel(tx.type, lang)} ·{' '}
                      {getPaymentModeLabel(tx.paymentMode, lang)} · {tx.createdByName}
                    </div>
                  </div>
                  <div
                    className={`font-mono-num text-sm font-bold whitespace-nowrap ${
                      isCredit ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {isCredit ? '+' : '-'}
                    {formatCurrency(tx.amount, currency, lang)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

interface LedgerViewProps {
  family: Family;
  transactions: Transaction[];
  lang: Language;
  role: FamilyRole;
  userUid: string;
  onAddEntry: () => void;
  onEditEntry: (tx: Transaction) => void;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  family,
  transactions,
  lang,
  role,
  userUid,
  onAddEntry,
  onEditEntry,
}) => {
  const t = translations[lang];
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const canCreate = role === 'owner' || role === 'member';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
      if (dateFilter && tx.date !== dateFilter) return false;
      if (!q) return true;
      return (
        tx.note.toLowerCase().includes(q) ||
        tx.partyName.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        tx.createdByName.toLowerCase().includes(q)
      );
    });
  }, [transactions, search, typeFilter, categoryFilter, dateFilter]);

  const handleExportCsv = () => {
    const headers = ['Date', 'Type', 'Category', 'Party', 'PaymentMode', 'Amount', 'Settled', 'AddedBy', 'Note'];
    const rows = filtered.map((tx) => [
      tx.date,
      tx.type,
      tx.category,
      `"${tx.partyName.replace(/"/g, '""')}"`,
      tx.paymentMode,
      String(tx.amount),
      String(tx.settled),
      `"${tx.createdByName.replace(/"/g, '""')}"`,
      `"${tx.note.replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smart-khata-${family.name.toLowerCase().replace(/\s+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleToggleSettled = async (tx: Transaction) => {
    setBusyId(tx.id);
    try {
      await toggleTransactionSettled(tx.id, !tx.settled);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (txId: string) => {
    setBusyId(txId);
    try {
      await deleteTransaction(txId);
      setConfirmDeleteId(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Filter by date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-2.5 py-2 text-xs font-mono-num bg-white border border-slate-300 rounded-lg"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="text-xs text-emerald-700 font-semibold hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
            <select
              aria-label={t.txCategoryLabel}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg"
            >
              <option value="all">{t.filterAll}</option>
              {Object.keys(CATEGORY_PRESETS).map((cat) => (
                <option key={cat} value={cat}>
                  {getCategoryLabel(cat, lang)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.exportCsvBtn}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {(
            [
              { id: 'all', label: t.filterAll },
              { id: 'income', label: t.filterIncome },
              { id: 'expense', label: t.filterExpense },
              { id: 'udhar_given', label: t.filterUdharGiven },
              { id: 'udhar_received', label: t.filterUdharReceived },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTypeFilter(f.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                typeFilter === f.id
                  ? 'bg-[#0B1220] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">{t.noTransactionsYet}</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">{t.noTransactionsDesc}</p>
            {canCreate && (
              <button
                type="button"
                onClick={onAddEntry}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t.addEntryBtn}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">{t.colDate}</th>
                  <th className="py-3 px-4">{t.colCategoryParty}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t.colType}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t.colMode}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t.colAddedBy}</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">{t.colAmount}</th>
                  {canCreate && <th className="py-3 px-4 text-right whitespace-nowrap">{t.colActions}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((tx) => {
                  const isCredit = tx.type === 'income' || tx.type === 'udhar_received';
                  const isUdhar = tx.type === 'udhar_given' || tx.type === 'udhar_received';
                  const canEditRow = role === 'owner' || (role === 'member' && tx.createdBy === userUid);
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-xs font-mono-num text-slate-600 whitespace-nowrap">
                        {formatDateShort(tx.date, lang)}
                      </td>
                      <td className="py-3 px-4 min-w-[200px]">
                        <div className="font-semibold text-slate-900">
                          {tx.partyName ? `${tx.partyName} · ` : ''}
                          {getCategoryLabel(tx.category, lang)}
                        </div>
                        {tx.note && (
                          <div className="text-xs text-slate-500 truncate max-w-xs">{tx.note}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <span className="text-slate-700 font-medium">
                          {getTxTypeLabel(tx.type, lang)}
                        </span>
                        {isUdhar && (
                          <span
                            className={`ml-1.5 font-medium ${
                              tx.settled ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            · {tx.settled ? t.settledLabel : t.pendingLabel}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {getPaymentModeLabel(tx.paymentMode, lang)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {tx.createdByName}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono-num font-bold whitespace-nowrap ${
                          isCredit ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {isCredit ? '+' : '-'}
                        {formatCurrency(tx.amount, family.currency, lang)}
                      </td>
                      {canCreate && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {isUdhar && (
                              <button
                                type="button"
                                disabled={busyId === tx.id}
                                onClick={() => handleToggleSettled(tx)}
                                className="px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5 inline mr-0.5" />
                                {tx.settled ? t.markPending : t.markSettled}
                              </button>
                            )}
                            {canEditRow && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onEditEntry(tx)}
                                  aria-label={t.editAction}
                                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                {confirmDeleteId === tx.id ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={busyId === tx.id}
                                      onClick={() => handleDelete(tx.id)}
                                      className="px-2 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded cursor-pointer"
                                    >
                                      {t.deleteAction}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="px-2 py-1 text-xs font-medium text-slate-600 bg-slate-100 rounded cursor-pointer"
                                    >
                                      {t.cancelBtn}
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(tx.id)}
                                    aria-label={t.deleteAction}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
