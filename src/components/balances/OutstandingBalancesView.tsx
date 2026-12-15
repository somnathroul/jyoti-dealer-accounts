import React, { useState, useMemo } from 'react';
import {
  Search,
  Filter,
  FileSpreadsheet,
  AlertTriangle,
  ChevronRight,
  ArrowUpDown,
  CreditCard,
  CheckCircle2,
  Calendar,
  Clock,
  ShieldCheck,
  TrendingDown
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatINR } from '../../utils/currency';
import { getInvoicesWithStatus } from '../../utils/calculations';
import { getInitials, getAvatarColor } from '../../utils/avatar';

interface OutstandingBalancesViewProps {
  onOpenNewPayment: (dealerId: string) => void;
}

export const OutstandingBalancesView: React.FC<OutstandingBalancesViewProps> = ({
  onOpenNewPayment,
}) => {
  const { data, dealerSummaries, setSelectedDealerId, setActiveTab } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<'ALL' | 'PAYABLE_ONLY' | 'ADVANCE_ONLY' | 'OVERDUE_ONLY'>('ALL');
  const [sortBy, setSortBy] = useState<'PAYABLE_DESC' | 'ADVANCE_DESC' | 'OVERDUE_DESC' | 'NAME'>('PAYABLE_DESC');

  // Compute aggregate totals across dealers
  const totals = useMemo(() => {
    let totalPurchases = 0;
    let totalPayments = 0;
    let totalPayable = 0;
    let totalAdvance = 0;
    let totalOverdue = 0;

    dealerSummaries.forEach(s => {
      totalPurchases += s.totalPurchases;
      totalPayments += s.totalPayments;
      totalPayable += s.payableAmount;
      totalAdvance += s.advanceAmount;
      totalOverdue += s.overdueAmount;
    });

    return { totalPurchases, totalPayments, totalPayable, totalAdvance, totalOverdue };
  }, [dealerSummaries]);

  // Aging analysis calculation (0-30d, 31-60d, 61-90d, 90+d)
  const agingAnalysis = useMemo(() => {
    let b0_30 = 0;
    let b31_60 = 0;
    let b61_90 = 0;
    let b90_plus = 0;

    let c0_30 = 0;
    let c31_60 = 0;
    let c61_90 = 0;
    let c90_plus = 0;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    data.dealers.forEach(dealer => {
      const invoices = getInvoicesWithStatus(dealer, data.purchases, data.payments);
      invoices.forEach(inv => {
        if (!inv.isReversed && inv.remainingAmount > 0) {
          const invDate = new Date(inv.purchaseDate);
          invDate.setHours(0, 0, 0, 0);
          const daysOld = Math.max(0, Math.floor((today.getTime() - invDate.getTime()) / (1000 * 3600 * 24)));

          if (daysOld <= 30) {
            b0_30 += inv.remainingAmount;
            c0_30++;
          } else if (daysOld <= 60) {
            b31_60 += inv.remainingAmount;
            c31_60++;
          } else if (daysOld <= 90) {
            b61_90 += inv.remainingAmount;
            c61_90++;
          } else {
            b90_plus += inv.remainingAmount;
            c90_plus++;
          }
        }
      });
    });

    const totalAged = b0_30 + b31_60 + b61_90 + b90_plus;

    return {
      b0_30,
      b31_60,
      b61_90,
      b90_plus,
      c0_30,
      c31_60,
      c61_90,
      c90_plus,
      totalAged,
      pct0_30: totalAged > 0 ? Math.round((b0_30 / totalAged) * 100) : 0,
      pct31_60: totalAged > 0 ? Math.round((b31_60 / totalAged) * 100) : 0,
      pct61_90: totalAged > 0 ? Math.round((b61_90 / totalAged) * 100) : 0,
      pct90_plus: totalAged > 0 ? Math.round((b90_plus / totalAged) * 100) : 0,
    };
  }, [data]);

  // Dealer payment terms map
  const dealerTermsMap = useMemo(() => {
    const map: Record<string, number> = {};
    data.dealers.forEach(d => {
      map[d.id] = d.paymentTermsDays || 30;
    });
    return map;
  }, [data.dealers]);

  // Filtered and sorted summaries
  const filteredSummaries = useMemo(() => {
    return dealerSummaries
      .filter(s => {
        // Search
        const q = searchTerm.toLowerCase();
        const matchesSearch =
          s.dealerName.toLowerCase().includes(q) ||
          s.dealerId.toLowerCase().includes(q) ||
          s.phone.includes(q);

        if (!matchesSearch) return false;

        // Filter
        if (filterMode === 'PAYABLE_ONLY') return s.payableAmount > 0;
        if (filterMode === 'ADVANCE_ONLY') return s.advanceAmount > 0;
        if (filterMode === 'OVERDUE_ONLY') return s.overdueAmount > 0;

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'PAYABLE_DESC') return b.payableAmount - a.payableAmount;
        if (sortBy === 'ADVANCE_DESC') return b.advanceAmount - a.advanceAmount;
        if (sortBy === 'OVERDUE_DESC') return b.overdueAmount - a.overdueAmount;
        if (sortBy === 'NAME') return a.dealerName.localeCompare(b.dealerName);
        return 0;
      });
  }, [dealerSummaries, searchTerm, filterMode, sortBy]);

  const handleViewLedger = (dealerId: string) => {
    setSelectedDealerId(dealerId);
    setActiveTab('dealers');
  };

  const exportCSV = () => {
    const headers = [
      'Dealer ID',
      'Dealer Name',
      'Phone',
      'Credit Terms (Days)',
      'Total Purchases (INR)',
      'Total Payments (INR)',
      'Current Outstanding Payable (INR)',
      'Advance Credit Balance (INR)',
      'Overdue Amount (INR)',
      'Oldest Unpaid Invoice',
      'Last Payment Date'
    ];

    const rows = filteredSummaries.map(s => [
      s.dealerId,
      `"${s.dealerName.replace(/"/g, '""')}"`,
      `"${s.phone || ''}"`,
      dealerTermsMap[s.dealerId] || 30,
      s.totalPurchases,
      s.totalPayments,
      s.payableAmount,
      s.advanceAmount,
      s.overdueAmount,
      s.oldestUnpaidInvoiceDate || 'None',
      s.lastPaymentDate || 'Never'
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [`"JYOTI Dealer Accounts - Outstanding Balances Snapshot - ${new Date().toISOString().split('T')[0]}"`,
      headers.join(','),
      ...rows.map(e => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `JYOTI-Outstanding-Balances-${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Outstanding Balances &amp; Debt Aging
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Consolidated creditor positions, debt aging brackets (0-90+ days), and settlement actions.
          </p>
        </div>

        <button
          onClick={exportCSV}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shadow-2xs transition-colors self-start sm:self-auto"
        >
          <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
          Export Statement CSV
        </button>
      </div>

      {/* Aggregate Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Total Payable */}
        <div className="p-4.5 bg-white border border-rose-200 rounded-xl shadow-2xs">
          <span className="text-xs font-bold uppercase tracking-wider text-rose-700">
            Total Outstanding Payable
          </span>
          <div className="text-2xl font-extrabold text-rose-700 font-mono tabular-nums mt-1">
            {formatINR(totals.totalPayable)}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Owed across active trade accounts
          </p>
        </div>

        {/* Total Advance */}
        <div className="p-4.5 bg-white border border-emerald-200 rounded-xl shadow-2xs">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
            Total Advance Credit Balance
          </span>
          <div className="text-2xl font-extrabold text-emerald-700 font-mono tabular-nums mt-1">
            {formatINR(totals.totalAdvance)}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Credit advances deposited with suppliers
          </p>
        </div>

        {/* Overdue Total */}
        <div className="p-4.5 bg-white border border-amber-200 rounded-xl shadow-2xs">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-800">
            Total Overdue Amount
          </span>
          <div className="text-2xl font-extrabold text-amber-700 font-mono tabular-nums mt-1">
            {formatINR(totals.totalOverdue)}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Passed invoice payment credit terms
          </p>
        </div>
      </div>

      {/* Visual Aging Analysis (0-30, 31-60, 61-90, 90+ days) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="font-bold text-slate-900 text-sm sm:text-base">
              Debt Aging Analysis
            </h3>
            <p className="text-xs text-slate-500">
              Breakdown of pending supplier bills by age from invoice creation
            </p>
          </div>
          <div className="text-xs text-slate-500 font-mono">
            Total Aged: <strong className="text-slate-900">{formatINR(agingAnalysis.totalAged)}</strong>
          </div>
        </div>

        {/* Visual Multi-Segment Aging Progress Bar */}
        <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden flex mb-4">
          {agingAnalysis.pct0_30 > 0 && (
            <div
              className="bg-emerald-500 h-full transition-all"
              style={{ width: `${agingAnalysis.pct0_30}%` }}
              title={`0-30 Days: ${formatINR(agingAnalysis.b0_30)}`}
            />
          )}
          {agingAnalysis.pct31_60 > 0 && (
            <div
              className="bg-blue-500 h-full transition-all"
              style={{ width: `${agingAnalysis.pct31_60}%` }}
              title={`31-60 Days: ${formatINR(agingAnalysis.b31_60)}`}
            />
          )}
          {agingAnalysis.pct61_90 > 0 && (
            <div
              className="bg-amber-500 h-full transition-all"
              style={{ width: `${agingAnalysis.pct61_90}%` }}
              title={`61-90 Days: ${formatINR(agingAnalysis.b61_90)}`}
            />
          )}
          {agingAnalysis.pct90_plus > 0 && (
            <div
              className="bg-rose-500 h-full transition-all"
              style={{ width: `${agingAnalysis.pct90_plus}%` }}
              title={`90+ Days: ${formatINR(agingAnalysis.b90_plus)}`}
            />
          )}
        </div>

        {/* 4 Aging Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {/* 0-30 Days */}
          <div className="p-3 bg-emerald-50/40 rounded-lg border border-emerald-200">
            <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-800">
              <span>0–30 Days</span>
              <span className="font-mono">{agingAnalysis.pct0_30}%</span>
            </div>
            <div className="text-lg font-extrabold text-emerald-700 font-mono tabular-nums mt-1">
              {formatINR(agingAnalysis.b0_30)}
            </div>
            <span className="text-[10px] text-slate-500 mt-0.5 block">
              {agingAnalysis.c0_30} current {agingAnalysis.c0_30 === 1 ? 'bill' : 'bills'}
            </span>
          </div>

          {/* 31-60 Days */}
          <div className="p-3 bg-blue-50/40 rounded-lg border border-blue-200">
            <div className="flex items-center justify-between text-[11px] font-semibold text-blue-800">
              <span>31–60 Days</span>
              <span className="font-mono">{agingAnalysis.pct31_60}%</span>
            </div>
            <div className="text-lg font-extrabold text-blue-700 font-mono tabular-nums mt-1">
              {formatINR(agingAnalysis.b31_60)}
            </div>
            <span className="text-[10px] text-slate-500 mt-0.5 block">
              {agingAnalysis.c31_60} {agingAnalysis.c31_60 === 1 ? 'bill' : 'bills'}
            </span>
          </div>

          {/* 61-90 Days */}
          <div className="p-3 bg-amber-50/40 rounded-lg border border-amber-200">
            <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800">
              <span>61–90 Days</span>
              <span className="font-mono">{agingAnalysis.pct61_90}%</span>
            </div>
            <div className="text-lg font-extrabold text-amber-700 font-mono tabular-nums mt-1">
              {formatINR(agingAnalysis.b61_90)}
            </div>
            <span className="text-[10px] text-slate-500 mt-0.5 block">
              {agingAnalysis.c61_90} {agingAnalysis.c61_90 === 1 ? 'bill' : 'bills'} (Warning)
            </span>
          </div>

          {/* 90+ Days */}
          <div className="p-3 bg-rose-50/40 rounded-lg border border-rose-200">
            <div className="flex items-center justify-between text-[11px] font-bold text-rose-800">
              <span>90+ Days</span>
              <span className="font-mono">{agingAnalysis.pct90_plus}%</span>
            </div>
            <div className="text-lg font-extrabold text-rose-700 font-mono tabular-nums mt-1">
              {formatINR(agingAnalysis.b90_plus)}
            </div>
            <span className="text-[10px] text-slate-500 mt-0.5 block">
              {agingAnalysis.c90_plus} critical {agingAnalysis.c90_plus === 1 ? 'bill' : 'bills'}
            </span>
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Search dealer by name or phone..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-slate-900 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={filterMode}
            onChange={e => setFilterMode(e.target.value as any)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-700"
          >
            <option value="ALL">All Balances ({dealerSummaries.length})</option>
            <option value="PAYABLE_ONLY">Creditors Only (We Owe)</option>
            <option value="ADVANCE_ONLY">Debtors Only (Advance Held)</option>
            <option value="OVERDUE_ONLY">Overdue Only</option>
          </select>

          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as any)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-700"
          >
            <option value="PAYABLE_DESC">Sort: Highest Payable</option>
            <option value="OVERDUE_DESC">Sort: Highest Overdue</option>
            <option value="ADVANCE_DESC">Sort: Highest Advance</option>
            <option value="NAME">Sort: Alphabetical</option>
          </select>
        </div>
      </div>

      {/* Main Outstanding Table with Quick Action to Settle */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Dealer / Supplier</th>
                <th className="py-3 px-4 text-center">Terms</th>
                <th className="py-3 px-4 text-right">Total Purchases</th>
                <th className="py-3 px-4 text-right">Total Payments</th>
                <th className="py-3 px-4 text-right">Current Payable</th>
                <th className="py-3 px-4 text-right">Advance Balance</th>
                <th className="py-3 px-4 text-right">Overdue Amount</th>
                <th className="py-3 px-4">Oldest Unpaid</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSummaries.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    No dealer accounts match this filter.
                  </td>
                </tr>
              ) : (
                filteredSummaries.map(s => {
                  const palette = getAvatarColor(s.dealerId);
                  const initials = getInitials(s.dealerName);
                  const terms = dealerTermsMap[s.dealerId] || 30;

                  return (
                    <tr
                      key={s.dealerId}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      {/* Dealer Name & Avatar */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 ${palette.bg} ${palette.text}`}>
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <div
                              onClick={() => handleViewLedger(s.dealerId)}
                              className="font-bold text-slate-900 hover:text-blue-600 cursor-pointer text-sm truncate"
                            >
                              {s.dealerName}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono">
                              {s.dealerId} {s.phone ? `&bull; ${s.phone}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Terms */}
                      <td className="py-3 px-4 text-center">
                        <span className="px-2 py-0.5 bg-slate-100 rounded text-slate-700 font-medium text-[11px]">
                          {terms}d
                        </span>
                      </td>

                      {/* Purchases */}
                      <td className="py-3 px-4 text-right font-mono font-medium text-slate-800 tabular-nums">
                        {formatINR(s.totalPurchases)}
                      </td>

                      {/* Payments */}
                      <td className="py-3 px-4 text-right font-mono font-medium text-slate-800 tabular-nums">
                        {formatINR(s.totalPayments)}
                      </td>

                      {/* Current Payable */}
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                        {s.payableAmount > 0 ? (
                          <span className="text-rose-700 text-sm">
                            {formatINR(s.payableAmount)}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>

                      {/* Advance Balance */}
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                        {s.advanceAmount > 0 ? (
                          <span className="text-emerald-700 text-sm">
                            {formatINR(s.advanceAmount)}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>

                      {/* Overdue */}
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                        {s.overdueAmount > 0 ? (
                          <span className="text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                            {formatINR(s.overdueAmount)}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>

                      {/* Oldest unpaid bill */}
                      <td className="py-3 px-4 text-slate-600">
                        {s.oldestUnpaidInvoiceDate ? (
                          <span className="font-mono text-[11px] font-medium text-slate-700">
                            {s.oldestUnpaidInvoiceDate}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">None</span>
                        )}
                      </td>

                      {/* Actions: Quick Settle / Pay Dealer */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {s.payableAmount > 0 ? (
                            <button
                              onClick={() => onOpenNewPayment(s.dealerId)}
                              className="px-2.5 py-1 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded shadow-2xs transition-colors"
                              title="Make payment to settle balance"
                            >
                              Settle / Pay
                            </button>
                          ) : (
                            <button
                              onClick={() => handleViewLedger(s.dealerId)}
                              className="px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-200 rounded transition-colors"
                            >
                              Ledger
                            </button>
                          )}
                          <button
                            onClick={() => handleViewLedger(s.dealerId)}
                            className="p-1 text-slate-400 hover:text-slate-800 rounded transition-colors"
                            title="View Full Dealer Ledger"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
