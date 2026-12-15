import React, { useState, useMemo } from 'react';
import {
  Search,
  Filter,
  Plus,
  Printer,
  RotateCcw,
  CreditCard,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Building2,
  Smartphone,
  Banknote,
  FileCheck
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Payment } from '../../types';
import { formatINR } from '../../utils/currency';
import { getInitials, getAvatarColor } from '../../utils/avatar';
import { PaymentReceiptModal } from './PaymentReceiptModal';
import { ReversalModal } from '../common/ReversalModal';

interface PaymentsViewProps {
  onOpenNewPayment: () => void;
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({ onOpenNewPayment }) => {
  const { data, reversePayment } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [dealerFilter, setDealerFilter] = useState('ALL');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
  const [paymentToReverse, setPaymentToReverse] = useState<Payment | null>(null);

  const getDealerName = (dealerId: string) => {
    const d = data.dealers.find(x => x.id === dealerId);
    return d ? d.name : dealerId;
  };

  const sortedPayments = useMemo(() => {
    return [...data.payments].sort(
      (a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime()
    );
  }, [data.payments]);

  // Payment statistics
  const stats = useMemo(() => {
    let totalPaid = 0;
    let totalCount = 0;
    let cashTotal = 0;
    let onlineTotal = 0;

    data.payments.forEach(p => {
      if (!p.isReversed) {
        totalPaid += p.amount;
        totalCount++;
        if (p.paymentMethod === 'Cash') {
          cashTotal += p.amount;
        } else {
          onlineTotal += p.amount;
        }
      }
    });

    return { totalPaid, totalCount, cashTotal, onlineTotal };
  }, [data.payments]);

  const filteredPayments = useMemo(() => {
    return sortedPayments.filter(pay => {
      const dealerName = getDealerName(pay.dealerId);
      const matchSearch =
        pay.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        dealerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        pay.referenceNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
        pay.notes.toLowerCase().includes(searchTerm.toLowerCase());

      const matchDealer = dealerFilter === 'ALL' || pay.dealerId === dealerFilter;
      const matchMethod = methodFilter === 'ALL' || pay.paymentMethod === methodFilter;

      return matchSearch && matchDealer && matchMethod;
    });
  }, [sortedPayments, searchTerm, dealerFilter, methodFilter, data.dealers]);

  const handleConfirmReversal = (reason: string) => {
    if (!paymentToReverse) return;
    reversePayment(paymentToReverse.id, reason);
    setPaymentToReverse(null);
  };

  const exportCSV = () => {
    const headers = [
      'Voucher ID',
      'Dealer Name',
      'Payment Date',
      'Amount (INR)',
      'Payment Method',
      'Reference #',
      'Allocations Count',
      'Notes',
      'Is Reversed',
      'Reversal Reason'
    ];

    const rows = filteredPayments.map(p => [
      p.id,
      `"${getDealerName(p.dealerId).replace(/"/g, '""')}"`,
      p.paymentDate,
      p.amount,
      `"${p.paymentMethod}"`,
      `"${(p.referenceNumber || '').replace(/"/g, '""')}"`,
      p.allocations?.length || 0,
      `"${(p.notes || '').replace(/"/g, '""')}"`,
      p.isReversed ? 'YES' : 'NO',
      `"${(p.reversalReason || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `JYOTI-Payments-Register-${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getMethodIcon = (method: string) => {
    switch (method) {
      case 'Bank Transfer':
        return <Building2 className="w-3.5 h-3.5 text-blue-600" />;
      case 'UPI':
        return <Smartphone className="w-3.5 h-3.5 text-indigo-600" />;
      case 'Cash':
        return <Banknote className="w-3.5 h-3.5 text-emerald-600" />;
      case 'Cheque':
        return <FileCheck className="w-3.5 h-3.5 text-amber-600" />;
      default:
        return <CreditCard className="w-3.5 h-3.5 text-slate-500" />;
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Payments &amp; Disbursements
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Track bank remittances, UPI receipts, cheques, and print payment vouchers.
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
            onClick={onOpenNewPayment}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            Record Payment
          </button>
        </div>
      </div>

      {/* Payment Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Paid */}
        <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Total Paid Disbursed
          </span>
          <div className="text-2xl font-extrabold text-emerald-700 font-mono tabular-nums mt-1">
            {formatINR(stats.totalPaid)}
          </div>
          <span className="text-xs text-slate-500 block mt-0.5">
            Confirmed supplier settlements
          </span>
        </div>

        {/* Total Transactions */}
        <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Total Transactions
          </span>
          <div className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums mt-1">
            {stats.totalCount} Vouchers
          </div>
          <span className="text-xs text-slate-500 block mt-0.5">
            Disbursement receipts on file
          </span>
        </div>

        {/* Online / Digital Disbursed */}
        <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Bank / Digital Remittances
          </span>
          <div className="text-2xl font-extrabold text-blue-700 font-mono tabular-nums mt-1">
            {formatINR(stats.onlineTotal)}
          </div>
          <span className="text-xs text-slate-500 block mt-0.5">
            NEFT, RTGS, UPI &amp; Cheques
          </span>
        </div>

        {/* Cash Disbursed */}
        <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Cash Disbursements
          </span>
          <div className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums mt-1">
            {formatINR(stats.cashTotal)}
          </div>
          <span className="text-xs text-slate-500 block mt-0.5">
            Direct spot cash settlements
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
            placeholder="Search by Voucher #, Supplier, Ref #, or Notes..."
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

          {/* Payment Method Filter */}
          <select
            value={methodFilter}
            onChange={e => setMethodFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-700"
          >
            <option value="ALL">All Methods</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="UPI">UPI</option>
            <option value="Cheque">Cheque</option>
            <option value="Cash">Cash</option>
            <option value="Other">Other</option>
          </select>
        </div>
      </div>

      {/* Payments Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Payment Date</th>
                <th className="py-3 px-4">Voucher #</th>
                <th className="py-3 px-4">Dealer / Supplier</th>
                <th className="py-3 px-4">Method &amp; Ref #</th>
                <th className="py-3 px-4 text-right">Amount Paid</th>
                <th className="py-3 px-4">Allocated To</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPayments.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No payment records found.
                  </td>
                </tr>
              ) : (
                filteredPayments.map(pay => {
                  const palette = getAvatarColor(pay.dealerId);
                  const initials = getInitials(getDealerName(pay.dealerId));

                  return (
                    <tr
                      key={pay.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        pay.isReversed ? 'bg-rose-50/30 line-through text-slate-400' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {pay.paymentDate}
                      </td>

                      <td className="py-3 px-4 font-mono font-bold text-slate-800">
                        {pay.id}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[9px] shrink-0 ${palette.bg} ${palette.text}`}>
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 truncate">{getDealerName(pay.dealerId)}</div>
                            {pay.notes && (
                              <div className="text-[11px] text-slate-400 truncate max-w-xs">{pay.notes}</div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 font-medium text-slate-800">
                          {getMethodIcon(pay.paymentMethod)}
                          <span>{pay.paymentMethod}</span>
                        </div>
                        <div className="font-mono text-[11px] text-slate-400 mt-0.5">
                          {pay.referenceNumber || 'No ref'}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700 text-sm tabular-nums">
                        {formatINR(pay.amount)}
                      </td>

                      <td className="py-3 px-4">
                        {pay.allocations && pay.allocations.length > 0 ? (
                          <span className="text-[11px] text-slate-600 font-mono">
                            {pay.allocations.map(a => a.purchaseId).join(', ')}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">
                            FIFO / Advance
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-center">
                        {pay.isReversed ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            Reversed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" /> Paid
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedPayment(pay)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                            title="Print Payment Voucher"
                          >
                            <Printer className="w-4 h-4 text-slate-700" />
                          </button>

                          {!pay.isReversed && (
                            <button
                              onClick={() => setPaymentToReverse(pay)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                              title="Reverse Payment"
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

      {/* Printable Payment Voucher Modal */}
      <PaymentReceiptModal
        isOpen={!!selectedPayment}
        onClose={() => setSelectedPayment(null)}
        payment={selectedPayment}
      />

      {/* Reversal Confirmation Modal */}
      <ReversalModal
        isOpen={!!paymentToReverse}
        onClose={() => setPaymentToReverse(null)}
        title="Reverse Supplier Payment"
        itemDescription={
          paymentToReverse
            ? `Voucher #${paymentToReverse.id} | Amount: ${formatINR(
                paymentToReverse.amount
              )} | Mode: ${paymentToReverse.paymentMethod} | Date: ${paymentToReverse.paymentDate}`
            : ''
        }
        onConfirm={handleConfirmReversal}
      />
    </div>
  );
};
