import React, { useState, useMemo } from 'react';
import {
  Search,
  Filter,
  Plus,
  Eye,
  CreditCard,
  RotateCcw,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  TrendingUp,
  Receipt
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Purchase, InvoiceWithStatus } from '../../types';
import { formatINR } from '../../utils/currency';
import { getInvoicesWithStatus } from '../../utils/calculations';
import { getInitials, getAvatarColor } from '../../utils/avatar';
import { PurchaseVoucherModal } from './PurchaseVoucherModal';
import { ReversalModal } from '../common/ReversalModal';

interface PurchasesViewProps {
  onOpenNewPurchase: () => void;
  onOpenPaymentForPurchase?: (dealerId: string, purchaseId: string) => void;
}

export const PurchasesView: React.FC<PurchasesViewProps> = ({
  onOpenNewPurchase,
  onOpenPaymentForPurchase,
}) => {
  const { data, reversePurchase } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [dealerFilter, setDealerFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'REVERSED'>('ALL');
  const [selectedPurchase, setSelectedPurchase] = useState<Purchase | null>(null);
  const [purchaseToReverse, setPurchaseToReverse] = useState<Purchase | null>(null);

  // Flatten all purchases with payment status
  const allInvoicesWithStatus = useMemo(() => {
    const list: InvoiceWithStatus[] = [];
    data.dealers.forEach(dealer => {
      const invoices = getInvoicesWithStatus(dealer, data.purchases, data.payments);
      list.push(...invoices);
    });
    return list.sort(
      (a, b) => new Date(b.purchaseDate).getTime() - new Date(a.purchaseDate).getTime()
    );
  }, [data]);

  // Statistics
  const stats = useMemo(() => {
    let totalPurchases = 0;
    let totalPaid = 0;
    let totalPending = 0;
    let overdueCount = 0;
    let overdueAmount = 0;

    allInvoicesWithStatus.forEach(inv => {
      if (!inv.isReversed) {
        totalPurchases += inv.finalAmount;
        totalPaid += inv.paidAmount;
        totalPending += inv.remainingAmount;
        if (inv.status === 'OVERDUE' && inv.remainingAmount > 0) {
          overdueCount++;
          overdueAmount += inv.remainingAmount;
        }
      }
    });

    return { totalPurchases, totalPaid, totalPending, overdueCount, overdueAmount };
  }, [allInvoicesWithStatus]);

  // Filtered purchases
  const filteredPurchases = useMemo(() => {
    return allInvoicesWithStatus.filter(inv => {
      // Search
      const matchSearch =
        inv.supplierInvoiceNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
        inv.dealerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        inv.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        inv.items.some(it => it.description.toLowerCase().includes(searchTerm.toLowerCase()));

      // Dealer
      const matchDealer = dealerFilter === 'ALL' || inv.dealerId === dealerFilter;

      // Status
      let matchStatus = true;
      if (statusFilter !== 'ALL') {
        matchStatus = inv.status === statusFilter;
      }

      return matchSearch && matchDealer && matchStatus;
    });
  }, [allInvoicesWithStatus, searchTerm, dealerFilter, statusFilter]);

  const handleConfirmReversal = (reason: string) => {
    if (!purchaseToReverse) return;
    reversePurchase(purchaseToReverse.id, reason);
    setPurchaseToReverse(null);
  };

  const exportCSV = () => {
    const headers = [
      'Purchase ID',
      'Dealer Name',
      'Supplier Invoice #',
      'Bill Date',
      'Due Date',
      'Subtotal (INR)',
      'Discount (INR)',
      'GST Tax (INR)',
      'Final Amount (INR)',
      'Paid Amount (INR)',
      'Remaining Balance (INR)',
      'Status',
      'Reversed'
    ];

    const rows = filteredPurchases.map(p => [
      p.id,
      `"${p.dealerName.replace(/"/g, '""')}"`,
      `"${(p.supplierInvoiceNumber || '').replace(/"/g, '""')}"`,
      p.purchaseDate,
      p.dueDate,
      p.subtotal,
      p.discount,
      p.taxAmount,
      p.finalAmount,
      p.paidAmount,
      p.remainingAmount,
      p.status,
      p.isReversed ? 'YES' : 'NO'
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `JYOTI-Purchases-Register-${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Purchase Bills &amp; Stock Inward
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Log supplier invoices, rates, taxes, and track bill settlement clearance.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={exportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shadow-2xs transition-colors"
            title="Download CSV"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>

          <button
            onClick={onOpenNewPurchase}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4 text-amber-400" />
            Record Purchase Bill
          </button>
        </div>
      </div>

      {/* 4 Purchase Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Purchases */}
        <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Total Purchases
          </span>
          <div className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums mt-1">
            {formatINR(stats.totalPurchases)}
          </div>
          <span className="text-xs text-slate-500 block mt-0.5">
            {allInvoicesWithStatus.length} Total Bills
          </span>
        </div>

        {/* Paid Amount */}
        <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Paid Clearance
          </span>
          <div className="text-2xl font-extrabold text-emerald-700 font-mono tabular-nums mt-1">
            {formatINR(stats.totalPaid)}
          </div>
          <span className="text-xs text-slate-500 block mt-0.5">
            Settled via remittances
          </span>
        </div>

        {/* Pending Balance */}
        <div className="bg-white border border-rose-200 rounded-xl p-4.5 shadow-2xs">
          <span className="text-[11px] font-bold text-rose-700 uppercase tracking-wider block">
            Pending Balance
          </span>
          <div className="text-2xl font-extrabold text-rose-700 font-mono tabular-nums mt-1">
            {formatINR(stats.totalPending)}
          </div>
          <span className="text-xs text-slate-500 block mt-0.5">
            Awaiting supplier payment
          </span>
        </div>

        {/* Overdue Purchases */}
        <div className="bg-white border border-amber-200 rounded-xl p-4.5 shadow-2xs">
          <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider block">
            Overdue Purchases
          </span>
          <div className="text-2xl font-extrabold text-amber-700 font-mono tabular-nums mt-1">
            {formatINR(stats.overdueAmount)}
          </div>
          <span className="text-xs text-slate-500 block mt-0.5">
            {stats.overdueCount} bills passed credit period
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
        {/* Search Input */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Search by Invoice #, Supplier, or Item..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-slate-900 text-xs"
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Dealer Filter */}
          <select
            value={dealerFilter}
            onChange={e => setDealerFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-700"
          >
            <option value="ALL">All Dealers ({data.dealers.length})</option>
            {data.dealers.map(d => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as any)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-700"
          >
            <option value="ALL">All Statuses</option>
            <option value="UNPAID">Unpaid</option>
            <option value="PARTIALLY_PAID">Partially Paid</option>
            <option value="OVERDUE">Overdue Only</option>
            <option value="PAID">Fully Paid</option>
            <option value="REVERSED">Reversed</option>
          </select>
        </div>
      </div>

      {/* Purchases Register Table with Payment Progress Indicators */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Date / Due Date</th>
                <th className="py-3 px-4">Invoice / System ID</th>
                <th className="py-3 px-4">Dealer / Supplier</th>
                <th className="py-3 px-4 text-right">Invoice Total</th>
                <th className="py-3 px-4 text-right">Paid Amount</th>
                <th className="py-3 px-4 text-right">Balance Due</th>
                <th className="py-3 px-4 text-center">Settlement</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPurchases.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    No purchase bills match your filters.
                  </td>
                </tr>
              ) : (
                filteredPurchases.map(inv => {
                  const palette = getAvatarColor(inv.dealerId);
                  const initials = getInitials(inv.dealerName);
                  const paidPct = inv.finalAmount > 0
                    ? Math.min(100, Math.round((inv.paidAmount / inv.finalAmount) * 100))
                    : 0;

                  return (
                    <tr
                      key={inv.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        inv.isReversed ? 'bg-rose-50/30 line-through text-slate-400' : ''
                      }`}
                    >
                      {/* Dates */}
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{inv.purchaseDate}</div>
                        <div className={`text-[11px] flex items-center gap-1 mt-0.5 ${
                          inv.status === 'OVERDUE' ? 'text-rose-600 font-bold' : 'text-slate-400'
                        }`}>
                          <Calendar className="w-3 h-3" />
                          <span>Due: {inv.dueDate}</span>
                          {inv.status === 'OVERDUE' && <span>({inv.daysOverdue}d ago)</span>}
                        </div>
                      </td>

                      {/* Invoice ID */}
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-slate-800">
                          {inv.supplierInvoiceNumber || 'No Inv #'}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">{inv.id}</div>
                      </td>

                      {/* Dealer */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[9px] shrink-0 ${palette.bg} ${palette.text}`}>
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 truncate">{inv.dealerName}</div>
                            <div className="text-[11px] text-slate-400 truncate max-w-xs">
                              {inv.items.map(it => `${it.quantity}x ${it.description}`).join(', ') || 'No item details'}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Amounts */}
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {formatINR(inv.finalAmount)}
                      </td>

                      <td className="py-3 px-4 text-right font-mono font-medium text-emerald-700 tabular-nums">
                        {formatINR(inv.paidAmount)}
                      </td>

                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                        <span className={inv.remainingAmount > 0 ? 'text-rose-700' : 'text-slate-400'}>
                          {formatINR(inv.remainingAmount)}
                        </span>
                      </td>

                      {/* Visual Payment Progress */}
                      <td className="py-3 px-4">
                        <div className="w-20 mx-auto">
                          <div className="flex justify-between text-[10px] text-slate-400 font-mono mb-1">
                            <span>{paidPct}%</span>
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-1.5 rounded-full ${
                                paidPct === 100 ? 'bg-emerald-500' : paidPct > 0 ? 'bg-blue-600' : 'bg-slate-300'
                              }`}
                              style={{ width: `${paidPct}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Status badge */}
                      <td className="py-3 px-4 text-center">
                        {inv.isReversed ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            Reversed
                          </span>
                        ) : inv.status === 'PAID' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" /> Paid
                          </span>
                        ) : inv.status === 'PARTIALLY_PAID' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                            <Clock className="w-3 h-3" /> Part Paid
                          </span>
                        ) : inv.status === 'OVERDUE' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            <AlertTriangle className="w-3 h-3" /> Overdue
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            Unpaid
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedPurchase(inv)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                            title="View Inward Voucher"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {!inv.isReversed && inv.remainingAmount > 0 && onOpenPaymentForPurchase && (
                            <button
                              onClick={() => onOpenPaymentForPurchase(inv.dealerId, inv.id)}
                              className="p-1.5 text-emerald-600 hover:text-emerald-900 hover:bg-emerald-50 rounded-md transition-colors"
                              title="Pay this bill"
                            >
                              <CreditCard className="w-4 h-4" />
                            </button>
                          )}

                          {!inv.isReversed && (
                            <button
                              onClick={() => setPurchaseToReverse(inv)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                              title="Reverse purchase invoice"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                          )}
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

      {/* Printable Invoice Voucher Modal */}
      <PurchaseVoucherModal
        isOpen={!!selectedPurchase}
        onClose={() => setSelectedPurchase(null)}
        purchase={selectedPurchase}
      />

      {/* Reversal Confirmation Modal */}
      <ReversalModal
        isOpen={!!purchaseToReverse}
        onClose={() => setPurchaseToReverse(null)}
        title="Reverse Purchase Inward Bill"
        itemDescription={
          purchaseToReverse
            ? `Bill #${purchaseToReverse.supplierInvoiceNumber || purchaseToReverse.id} | Amount: ${formatINR(
                purchaseToReverse.finalAmount
              )} | Date: ${purchaseToReverse.purchaseDate}`
            : ''
        }
        onConfirm={handleConfirmReversal}
      />
    </div>
  );
};
