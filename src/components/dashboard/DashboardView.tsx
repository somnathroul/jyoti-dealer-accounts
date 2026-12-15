import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  CreditCard,
  AlertTriangle,
  Users,
  Calendar,
  Filter,
  ArrowUpRight,
  ArrowDownLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  AlertCircle,
  Plus,
  ArrowRight,
  Receipt,
  Sparkles
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatINR } from '../../utils/currency';
import { calculateGlobalDashboard, getInvoicesWithStatus } from '../../utils/calculations';
import { getInitials, getAvatarColor } from '../../utils/avatar';

interface DashboardViewProps {
  onOpenNewPurchase: () => void;
  onOpenNewPayment: () => void;
  onOpenAddDealer: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onOpenNewPurchase,
  onOpenNewPayment,
  onOpenAddDealer,
}) => {
  const {
    data,
    setActiveTab,
    setSelectedDealerId,
  } = useApp();

  const [dateFilter, setDateFilter] = useState<'ALL' | '30D' | 'THIS_MONTH' | 'LAST_MONTH'>('ALL');
  const [dealerFilter, setDealerFilter] = useState<string>('ALL');

  // Compute date bounds for filter
  const { startDate, endDate } = useMemo(() => {
    const today = new Date();
    if (dateFilter === '30D') {
      const past = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
      return { startDate: past.toISOString().split('T')[0], endDate: today.toISOString().split('T')[0] };
    }
    if (dateFilter === 'THIS_MONTH') {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      return { startDate: start.toISOString().split('T')[0], endDate: today.toISOString().split('T')[0] };
    }
    if (dateFilter === 'LAST_MONTH') {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      return { startDate: start.toISOString().split('T')[0], endDate: end.toISOString().split('T')[0] };
    }
    return { startDate: undefined, endDate: undefined };
  }, [dateFilter]);

  // Dashboard calculations with filter applied
  const dashboard = useMemo(() => {
    return calculateGlobalDashboard(
      data.dealers,
      data.purchases,
      data.payments,
      data.adjustments,
      { startDate, endDate, dealerId: dealerFilter }
    );
  }, [data, startDate, endDate, dealerFilter]);

  // Overdue bills list
  const overdueInvoices = useMemo(() => {
    const list: any[] = [];
    data.dealers.forEach(dealer => {
      const invoices = getInvoicesWithStatus(dealer, data.purchases, data.payments);
      invoices.forEach(inv => {
        if (inv.status === 'OVERDUE' && inv.remainingAmount > 0) {
          list.push(inv);
        }
      });
    });
    return list.sort((a, b) => b.daysOverdue - a.daysOverdue);
  }, [data]);

  // Recent transactions
  const recentPurchases = useMemo(() => {
    return [...data.purchases]
      .filter(p => !p.isReversed)
      .sort((a, b) => new Date(b.purchaseDate).getTime() - new Date(a.purchaseDate).getTime())
      .slice(0, 5);
  }, [data.purchases]);

  const recentPayments = useMemo(() => {
    return [...data.payments]
      .filter(p => !p.isReversed)
      .sort((a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime())
      .slice(0, 5);
  }, [data.payments]);

  // Max value for monthly chart scaling
  const maxMonthlyVal = useMemo(() => {
    let max = 1;
    dashboard.monthlyChartData.forEach(m => {
      if (m.purchases > max) max = m.purchases;
      if (m.payments > max) max = m.payments;
    });
    return max;
  }, [dashboard.monthlyChartData]);

  const getDealerName = (dealerId: string) => {
    const d = data.dealers.find(x => x.id === dealerId);
    return d ? d.name : dealerId;
  };

  const handleViewDealer = (dealerId: string) => {
    setSelectedDealerId(dealerId);
    setActiveTab('dealers');
  };

  // Top creditors
  const topCreditors = useMemo(() => {
    return dashboard.dealerSummaries
      .filter(s => s.payableAmount > 0)
      .sort((a, b) => b.payableAmount - a.payableAmount)
      .slice(0, 5);
  }, [dashboard.dealerSummaries]);

  return (
    <div className="space-y-6">
      {/* Top Header & Context Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Financial Dashboard
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Real-time supplier ledger balances, cash outflow, and payable commitments.
          </p>
        </div>

        {/* Date Filter & Dealer Selector */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-1 shadow-2xs text-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-400 ml-1.5" />
            {(['ALL', '30D', 'THIS_MONTH', 'LAST_MONTH'] as const).map(f => (
              <button
                key={f}
                onClick={() => setDateFilter(f)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                  dateFilter === f
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {f === 'ALL' && 'All Time'}
                {f === '30D' && 'Last 30 Days'}
                {f === 'THIS_MONTH' && 'This Month'}
                {f === 'LAST_MONTH' && 'Last Month'}
              </button>
            ))}
          </div>

          {data.dealers.length > 0 && (
            <div className="relative">
              <select
                value={dealerFilter}
                onChange={e => setDealerFilter(e.target.value)}
                className="text-xs font-semibold bg-white border border-slate-200 rounded-lg px-3 py-1.5 pr-8 text-slate-700 shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-slate-900 appearance-none cursor-pointer"
              >
                <option value="ALL">All Dealers ({data.dealers.length})</option>
                {data.dealers.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <Filter className="w-3 h-3 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          )}
        </div>
      </div>

      {/* Overdue alert banner if any */}
      {dashboard.totalOverdueAmount > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-rose-600 text-white rounded-lg shrink-0 mt-0.5 shadow-xs">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-rose-900 text-sm">
                Attention: {overdueInvoices.length} Overdue Supplier {overdueInvoices.length === 1 ? 'Bill' : 'Bills'} Totaling{' '}
                <span className="font-extrabold font-mono">{formatINR(dashboard.totalOverdueAmount)}</span>
              </h4>
              <p className="text-xs text-rose-700 mt-0.5">
                Bills have surpassed dealer credit period terms. Immediate settlement is advised to maintain trade credit standing.
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveTab('reports')}
            className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors shrink-0"
          >
            View Overdue Report
          </button>
        </div>
      )}

      {/* 4 Premium SaaS Financial Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Purchases */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-2xs hover:shadow-xs transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Total Purchases
            </span>
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center border border-blue-100">
              <TrendingUp className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-extrabold text-slate-900 tracking-tight font-mono tabular-nums">
              {formatINR(dashboard.totalPurchases)}
            </div>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
              <span>Inward stock from registered dealers</span>
            </p>
          </div>
        </div>

        {/* Card 2: Total Payments */}
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-2xs hover:shadow-xs transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Total Payments
            </span>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-100">
              <CreditCard className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-extrabold text-slate-900 tracking-tight font-mono tabular-nums">
              {formatINR(dashboard.totalPayments)}
            </div>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
              <span>Disbursed via Bank, UPI &amp; Cash</span>
            </p>
          </div>
        </div>

        {/* Card 3: Outstanding Payables */}
        <div className="bg-white border border-rose-200/90 rounded-xl p-5 shadow-2xs hover:shadow-xs transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-700 uppercase tracking-wider">
              Outstanding Payables
            </span>
            <div className="w-9 h-9 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center border border-rose-100 font-bold text-sm">
              ₹
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-extrabold text-rose-700 tracking-tight font-mono tabular-nums">
              {formatINR(dashboard.totalOutstandingPayable)}
            </div>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
              <span>Owed to <strong className="text-slate-800 font-semibold">{dashboard.dealersWithDebtCount}</strong> of {dashboard.totalDealers} dealers</span>
            </p>
          </div>
        </div>

        {/* Card 4: Dealer Advances */}
        <div className="bg-white border border-emerald-200/90 rounded-xl p-5 shadow-2xs hover:shadow-xs transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
              Dealer Advances
            </span>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-100">
              <CheckCircle2 className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-extrabold text-emerald-700 tracking-tight font-mono tabular-nums">
              {formatINR(dashboard.totalAdvanceCredit)}
            </div>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
              <span>Credit balances deposited with suppliers</span>
            </p>
          </div>
        </div>
      </div>

      {/* Main Charts Row: Monthly Cash Flow vs Dealer Outstanding */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly Purchases vs Payments Chart */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                Monthly Purchases vs Payments
              </h3>
              <p className="text-xs text-slate-500">
                Cash flow and procurement comparison for the last 6 months (in ₹)
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold">
              <span className="flex items-center gap-1.5 text-slate-700">
                <span className="w-3 h-3 rounded-xs bg-slate-900 inline-block"></span>
                Purchases
              </span>
              <span className="flex items-center gap-1.5 text-slate-700">
                <span className="w-3 h-3 rounded-xs bg-emerald-500 inline-block"></span>
                Payments
              </span>
            </div>
          </div>

          {/* Bar Chart Visualization */}
          <div className="mt-6 pt-4 border-t border-slate-100">
            <div className="grid grid-cols-6 gap-3 sm:gap-6 h-56 items-end pb-4 border-b border-slate-200">
              {dashboard.monthlyChartData.map((m, idx) => {
                const purHeight = maxMonthlyVal > 0 ? (m.purchases / maxMonthlyVal) * 100 : 0;
                const payHeight = maxMonthlyVal > 0 ? (m.payments / maxMonthlyVal) * 100 : 0;
                return (
                  <div key={idx} className="flex flex-col items-center h-full justify-end group">
                    <div className="w-full flex items-end justify-center gap-1.5 h-48">
                      {/* Purchases bar */}
                      <div
                        style={{ height: `${Math.max(4, purHeight)}%` }}
                        className="w-1/2 bg-slate-900 hover:bg-slate-700 rounded-t-sm transition-all relative cursor-pointer"
                        title={`Purchases: ${formatINR(m.purchases)}`}
                      >
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[10px] py-1 px-1.5 rounded pointer-events-none whitespace-nowrap z-10 shadow-lg font-mono">
                          {formatINR(m.purchases, { showSymbol: false })}
                        </div>
                      </div>

                      {/* Payments bar */}
                      <div
                        style={{ height: `${Math.max(4, payHeight)}%` }}
                        className="w-1/2 bg-emerald-500 hover:bg-emerald-400 rounded-t-sm transition-all relative cursor-pointer"
                        title={`Payments: ${formatINR(m.payments)}`}
                      >
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-8 left-1/2 -translate-x-1/2 bg-emerald-900 text-white text-[10px] py-1 px-1.5 rounded pointer-events-none whitespace-nowrap z-10 shadow-lg font-mono">
                          {formatINR(m.payments, { showSymbol: false })}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-600 mt-2 text-center truncate w-full">
                      {m.month}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 px-1">
              <span>₹0</span>
              <span>Peak: {formatINR(maxMonthlyVal)}</span>
            </div>
          </div>
        </div>

        {/* Dealer-wise Outstanding Distribution */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                  Top Creditors
                </h3>
                <p className="text-xs text-slate-500">
                  Dealers with highest outstanding balances
                </p>
              </div>
              <button
                onClick={() => setActiveTab('balances')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1"
              >
                All Balances
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-3 mt-4">
              {topCreditors.length === 0 ? (
                <div className="text-center py-10 text-slate-400">
                  <Users className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  <p className="text-xs">No outstanding balances owed to suppliers.</p>
                </div>
              ) : (
                topCreditors.map(summary => {
                  const palette = getAvatarColor(summary.dealerId);
                  const initials = getInitials(summary.dealerName);
                  const pct = dashboard.totalOutstandingPayable > 0
                    ? Math.round((summary.payableAmount / dashboard.totalOutstandingPayable) * 100)
                    : 0;

                  return (
                    <div
                      key={summary.dealerId}
                      onClick={() => handleViewDealer(summary.dealerId)}
                      className="p-2.5 rounded-lg border border-slate-100 hover:border-slate-300 hover:bg-slate-50/80 cursor-pointer transition-all"
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 ${palette.bg} ${palette.text}`}>
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-xs font-bold text-slate-900 truncate">
                              {summary.dealerName}
                            </h4>
                            <span className="text-[10px] text-slate-400">
                              {summary.phone || summary.dealerId}
                            </span>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-xs font-bold text-rose-700 font-mono tabular-nums block">
                            {formatINR(summary.payableAmount)}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {pct}% of debt
                          </span>
                        </div>
                      </div>

                      {/* Distribution progress bar */}
                      <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="bg-rose-600 h-1.5 rounded-full transition-all"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 mt-4 flex items-center justify-between text-xs text-slate-500">
            <span>Total Dealers: <strong>{dashboard.totalDealers}</strong></span>
            <span>Creditors: <strong className="text-rose-700">{dashboard.dealersWithDebtCount}</strong></span>
          </div>
        </div>
      </div>

      {/* Recent Activity: Purchases vs Payments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Purchases */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-100">
                <ArrowDownLeft className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Recent Purchase Bills</h3>
                <p className="text-[11px] text-slate-500">Inward stock invoices from dealers</p>
              </div>
            </div>
            <button
              onClick={() => setActiveTab('purchases')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1"
            >
              View All ({data.purchases.length})
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100 mt-2">
            {recentPurchases.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No purchases recorded yet.</p>
            ) : (
              recentPurchases.map(p => {
                const palette = getAvatarColor(p.dealerId);
                const initials = getInitials(getDealerName(p.dealerId));

                return (
                  <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 ${palette.bg} ${palette.text}`}>
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <span className="font-bold text-slate-800 truncate block">
                          {getDealerName(p.dealerId)}
                        </span>
                        <span className="text-slate-400 text-[11px] font-mono">
                          Inv #{p.supplierInvoiceNumber || p.id} &bull; {p.purchaseDate}
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-mono font-bold text-slate-900 block tabular-nums">
                        {formatINR(p.finalAmount)}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Due: {p.dueDate}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Recent Payments */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-100">
                <ArrowUpRight className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Recent Payments Disbursed</h3>
                <p className="text-[11px] text-slate-500">Remittances to suppliers</p>
              </div>
            </div>
            <button
              onClick={() => setActiveTab('payments')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1"
            >
              View All ({data.payments.length})
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100 mt-2">
            {recentPayments.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No payments recorded yet.</p>
            ) : (
              recentPayments.map(pay => {
                const palette = getAvatarColor(pay.dealerId);
                const initials = getInitials(getDealerName(pay.dealerId));

                return (
                  <div key={pay.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 ${palette.bg} ${palette.text}`}>
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <span className="font-bold text-slate-800 truncate block">
                          {getDealerName(pay.dealerId)}
                        </span>
                        <span className="text-slate-400 text-[11px] font-mono">
                          {pay.paymentMethod} &bull; {pay.referenceNumber || 'No Ref'} &bull; {pay.paymentDate}
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-mono font-bold text-emerald-700 block tabular-nums">
                        {formatINR(pay.amount)}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {pay.id}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
