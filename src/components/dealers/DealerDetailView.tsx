import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Building,
  CreditCard,
  Plus,
  Printer,
  FileSpreadsheet,
  RotateCcw,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Receipt,
  FileText,
  Edit2,
  Power,
  Download,
  MessageCircle,
  TrendingUp
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Dealer, Purchase, Payment, Adjustment } from '../../types';
import { formatINR } from '../../utils/currency';
import {
  calculateDealerSummary,
  generateDealerLedger,
  getInvoicesWithStatus
} from '../../utils/calculations';
import {
  generateDealerStatementPDF,
  downloadPDF,
  printPDF,
  sharePDFOnWhatsApp
} from '../../utils/pdfGenerator';
import { getInitials, getAvatarColor } from '../../utils/avatar';
import { PurchaseVoucherModal } from '../purchases/PurchaseVoucherModal';
import { PaymentReceiptModal } from '../payments/PaymentReceiptModal';
import { AdjustmentModal } from '../adjustments/AdjustmentModal';

interface DealerDetailViewProps {
  dealerId: string;
  onBack: () => void;
  onEditDealer: (dealer: Dealer) => void;
  onOpenNewPurchase: (dealerId: string) => void;
  onOpenNewPayment: (dealerId: string) => void;
}

export const DealerDetailView: React.FC<DealerDetailViewProps> = ({
  dealerId,
  onBack,
  onEditDealer,
  onOpenNewPurchase,
  onOpenNewPayment,
}) => {
  const { data, toggleDealerActive } = useApp();

  const [activeTab, setActiveTab] = useState<'LEDGER' | 'INVOICES' | 'PAYMENTS' | 'ADJUSTMENTS'>('LEDGER');
  const [selectedPurchase, setSelectedPurchase] = useState<Purchase | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
  const [isAdjustmentModalOpen, setIsAdjustmentModalOpen] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const dealer = useMemo(() => {
    return data.dealers.find(d => d.id === dealerId);
  }, [data.dealers, dealerId]);

  if (!dealer) {
    return (
      <div className="p-8 text-center bg-white border border-slate-200 rounded-xl">
        <p className="text-slate-500">Dealer account not found.</p>
        <button onClick={onBack} className="mt-4 text-xs font-bold text-blue-600 hover:underline">
          &larr; Back to Dealers
        </button>
      </div>
    );
  }

  // Financial summary
  const summary = useMemo(() => {
    return calculateDealerSummary(dealer, data.purchases, data.payments, data.adjustments);
  }, [dealer, data]);

  // Chronological ledger
  const ledger = useMemo(() => {
    return generateDealerLedger(
      dealer,
      data.purchases,
      data.payments,
      data.adjustments,
      startDate || undefined,
      endDate || undefined
    );
  }, [dealer, data, startDate, endDate]);

  // Invoices with status
  const invoices = useMemo(() => {
    return getInvoicesWithStatus(dealer, data.purchases, data.payments);
  }, [dealer, data]);

  // Payments
  const payments = useMemo(() => {
    return data.payments.filter(p => p.dealerId === dealer.id);
  }, [data.payments, dealer.id]);

  // Adjustments
  const adjustments = useMemo(() => {
    return (data.adjustments || []).filter(a => a.dealerId === dealer.id);
  }, [data.adjustments, dealer.id]);

  const [toastNotice, setToastNotice] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);

  const getStatementPDF = () => {
    const doc = generateDealerStatementPDF(
      dealer,
      ledger,
      data.settings,
      startDate || undefined,
      endDate || undefined
    );
    const dateStr = new Date().toISOString().split('T')[0];
    const cleanName = dealer.name.replace(/[^a-zA-Z0-9]/g, '_');
    return { doc, filename: `${cleanName}_Statement_${dateStr}.pdf` };
  };

  const handlePrint = () => {
    try {
      const { doc } = getStatementPDF();
      printPDF(doc);
    } catch (err) {
      window.print();
    }
  };

  const handleDownloadPDF = () => {
    const { doc, filename } = getStatementPDF();
    downloadPDF(doc, filename);
    setToastNotice(`Downloaded statement as ${filename}`);
    setTimeout(() => setToastNotice(null), 5000);
  };

  const handleShareWhatsApp = async () => {
    setIsSharing(true);
    try {
      const { doc, filename } = getStatementPDF();
      const res = await sharePDFOnWhatsApp(
        doc,
        filename,
        dealer.phone,
        dealer.name,
        data.settings.businessName
      );
      setToastNotice(res.message);
      setTimeout(() => setToastNotice(null), 8000);
    } catch (err: any) {
      console.error('WhatsApp share error:', err);
      setToastNotice('Could not share via WhatsApp.');
    } finally {
      setIsSharing(false);
    }
  };

  const exportLedgerCSV = () => {
    const headers = [
      'Date',
      'Transaction Type',
      'Reference #',
      'Description',
      'Debit (INR - Adds to Debt)',
      'Credit (INR - Reduces Debt)',
      'Running Balance (INR)',
      'Balance Status'
    ];

    const rows = ledger.entries.map(e => [
      e.date,
      e.type,
      `"${(e.reference || '').replace(/"/g, '""')}"`,
      `"${(e.description || '').replace(/"/g, '""')}"`,
      e.debit,
      e.credit,
      Math.abs(e.runningBalance),
      e.runningBalance > 0 ? 'Payable' : e.runningBalance < 0 ? 'Advance' : 'Settled'
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [`"Dealer: ${dealer.name} (${dealer.id}) - Statement from ${startDate || 'Beginning'} to ${endDate || 'Present'}"`,
      headers.join(','),
      ...rows.map(e => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${dealer.name.replace(/\s+/g, '_')}_Statement_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const palette = getAvatarColor(dealer.id);
  const initials = getInitials(dealer.name);

  return (
    <div className="space-y-6">
      {/* Top Bar with back button and quick actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200 print:hidden">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            title="Back to Dealers List"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${palette.bg} ${palette.text}`}>
              {initials}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  {dealer.name}
                </h2>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                  dealer.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                }`}>
                  {dealer.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                Account ID: {dealer.id} &bull; Credit Period: {dealer.paymentTermsDays || 30} Days
              </p>
            </div>
          </div>
        </div>

        {/* Quick Action buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onOpenNewPurchase(dealer.id)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg shadow-xs transition-colors"
          >
            <Receipt className="w-3.5 h-3.5 text-amber-400" />
            <span>New Bill</span>
          </button>

          <button
            onClick={() => onOpenNewPayment(dealer.id)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Pay Dealer</span>
          </button>

          <button
            onClick={() => setIsAdjustmentModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg shadow-2xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adjustment Note</span>
          </button>

          <button
            onClick={() => onEditDealer(dealer)}
            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
            title="Edit Dealer Details"
          >
            <Edit2 className="w-4 h-4" />
          </button>

          <button
            onClick={() => toggleDealerActive(dealer.id)}
            className={`p-1.5 rounded-lg border transition-colors ${
              dealer.isActive
                ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50 border-slate-200'
                : 'text-emerald-600 hover:bg-emerald-50 border-emerald-300'
            }`}
            title={dealer.isActive ? 'Deactivate Dealer' : 'Reactivate Dealer'}
          >
            <Power className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Financial Overview Cards for this Dealer */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Outstanding / Advance */}
        <div className={`p-4.5 rounded-xl border-2 shadow-2xs ${
          summary.payableAmount > 0
            ? 'bg-rose-50/50 border-rose-300'
            : summary.advanceAmount > 0
            ? 'bg-emerald-50/50 border-emerald-300'
            : 'bg-white border-slate-200'
        }`}>
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            Current Ledger Balance
          </span>
          <div className="mt-1.5">
            {summary.payableAmount > 0 ? (
              <div>
                <span className="text-2xl font-black text-rose-700 font-mono tabular-nums">
                  {formatINR(summary.payableAmount)}
                </span>
                <span className="text-xs text-rose-600 font-bold block mt-0.5">
                  Amount Owed (Payable)
                </span>
              </div>
            ) : summary.advanceAmount > 0 ? (
              <div>
                <span className="text-2xl font-black text-emerald-700 font-mono tabular-nums">
                  {formatINR(summary.advanceAmount)}
                </span>
                <span className="text-xs text-emerald-600 font-bold block mt-0.5">
                  Advance / Credit Balance
                </span>
              </div>
            ) : (
              <div>
                <span className="text-2xl font-black text-slate-700 font-mono tabular-nums">₹0.00</span>
                <span className="text-xs text-slate-500 font-medium block mt-0.5">
                  Account Fully Settled
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Total Purchases */}
        <div className="bg-white p-4.5 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
            Total Inward Purchases
          </span>
          <div className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1.5">
            {formatINR(summary.totalPurchases)}
          </div>
          <span className="text-xs text-slate-500 block mt-0.5">
            {invoices.length} Bills Recorded
          </span>
        </div>

        {/* Total Payments */}
        <div className="bg-white p-4.5 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
            Total Payments Made
          </span>
          <div className="text-2xl font-black text-emerald-700 font-mono tabular-nums mt-1.5">
            {formatINR(summary.totalPayments)}
          </div>
          <span className="text-xs text-slate-500 block mt-0.5">
            Last: {summary.lastPaymentDate || 'No payments yet'}
          </span>
        </div>

        {/* Overdue Amount */}
        <div className="bg-white p-4.5 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
            Overdue Bills Amount
          </span>
          <div className={`text-2xl font-black font-mono tabular-nums mt-1.5 ${
            summary.overdueAmount > 0 ? 'text-rose-600' : 'text-slate-400'
          }`}>
            {formatINR(summary.overdueAmount)}
          </div>
          <span className="text-xs text-slate-500 block mt-0.5">
            Oldest Unpaid: {summary.oldestUnpaidInvoiceDate || 'None'}
          </span>
        </div>
      </div>

      {/* Dealer Info Bar */}
      <div className="bg-white p-4.5 rounded-xl border border-slate-200 text-xs text-slate-600 grid grid-cols-1 md:grid-cols-4 gap-4 print:hidden">
        <div>
          <strong className="text-slate-800 block mb-0.5">Contact Person:</strong>
          <span>{dealer.contactPerson || 'Not specified'}</span>
          {dealer.phone && (
            <div className="mt-1 flex items-center gap-1 text-slate-700 font-mono">
              <Phone className="w-3 h-3 text-slate-400" /> {dealer.phone}
            </div>
          )}
        </div>

        <div>
          <strong className="text-slate-800 block mb-0.5">Tax &amp; Email:</strong>
          <div>GSTIN: <span className="font-mono font-bold text-slate-800">{dealer.gstin || 'Unregistered'}</span></div>
          {dealer.email && (
            <div className="mt-1 flex items-center gap-1 text-slate-700">
              <Mail className="w-3 h-3 text-slate-400" /> {dealer.email}
            </div>
          )}
        </div>

        <div>
          <strong className="text-slate-800 block mb-0.5">Depot / Billing Address:</strong>
          <span className="line-clamp-2">{dealer.address || 'Address on file'}</span>
        </div>

        <div>
          <strong className="text-slate-800 block mb-0.5">Opening Balance Terms:</strong>
          <div>
            Opening: <span className="font-mono font-bold">{formatINR(dealer.openingBalance)}</span> ({dealer.openingBalanceType})
          </div>
          {dealer.notes && <p className="text-[11px] text-slate-400 mt-1 italic">{dealer.notes}</p>}
        </div>
      </div>

      {/* Tabs and Statement filter controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 print:hidden">
        <div className="flex items-center gap-2">
          {(['LEDGER', 'INVOICES', 'PAYMENTS', 'ADJUSTMENTS'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors ${
                activeTab === tab
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
              }`}
            >
              {tab === 'LEDGER' && 'Statement & Ledger'}
              {tab === 'INVOICES' && `Purchases (${invoices.length})`}
              {tab === 'PAYMENTS' && `Payments (${payments.length})`}
              {tab === 'ADJUSTMENTS' && `Debit / Credit Notes (${adjustments.length})`}
            </button>
          ))}
        </div>

        {/* Date Filter & Export buttons for Ledger */}
        {activeTab === 'LEDGER' && (
          <div className="flex flex-wrap items-center gap-2 pb-2">
            <div className="flex items-center gap-1 text-xs">
              <span className="text-slate-400">From:</span>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="px-2 py-1 text-xs bg-white border border-slate-200 rounded"
              />
              <span className="text-slate-400">To:</span>
              <input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                className="px-2 py-1 text-xs bg-white border border-slate-200 rounded"
              />
            </div>

            <button
              onClick={handleShareWhatsApp}
              disabled={isSharing}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md shadow-2xs transition-all active:scale-95 disabled:opacity-60"
              title="Share statement directly as PDF via WhatsApp"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-100" />
              <span>{isSharing ? 'Sharing...' : 'Share on WhatsApp (PDF)'}</span>
            </button>

            <button
              onClick={handleDownloadPDF}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
              title="Download Statement as PDF"
            >
              <Download className="w-3.5 h-3.5 text-rose-600" />
              PDF
            </button>

            <button
              onClick={exportLedgerCSV}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
              title="Download Statement as CSV"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              CSV
            </button>

            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800"
              title="Print Statement"
            >
              <Printer className="w-3.5 h-3.5 text-amber-400" />
              Print
            </button>
          </div>
        )}
      </div>

      {/* Toast Notification */}
      {toastNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg flex items-center justify-between text-emerald-900 text-xs font-medium">
          <span>{toastNotice}</span>
          <button onClick={() => setToastNotice(null)} className="font-bold text-sm ml-2">&times;</button>
        </div>
      )}

      {/* Tab 1: Detailed Running Ledger Statement */}
      {activeTab === 'LEDGER' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
          <div className="p-3 bg-slate-50/80 border-b border-slate-200 flex flex-wrap justify-between gap-2 text-xs font-semibold text-slate-700">
            <span>
              Opening Balance on {startDate || 'Genesis'}:{' '}
              <strong className="font-mono tabular-nums">{formatINR(ledger.openingBalanceAtStart.amount)}</strong> ({ledger.openingBalanceAtStart.type})
            </span>
            <span>
              Total Debits: <strong className="font-mono text-rose-700 tabular-nums">{formatINR(ledger.totalDebits)}</strong> | Total Credits:{' '}
              <strong className="font-mono text-emerald-700 tabular-nums">{formatINR(ledger.totalCredits)}</strong>
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Reference #</th>
                  <th className="py-2.5 px-3">Particulars / Details</th>
                  <th className="py-2.5 px-3 text-right">Debit (₹)</th>
                  <th className="py-2.5 px-3 text-right">Credit (₹)</th>
                  <th className="py-2.5 px-3 text-right">Running Balance (₹)</th>
                  <th className="py-2.5 px-3 text-center">Nature</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.entries.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400">
                      No transactions recorded in this period.
                    </td>
                  </tr>
                ) : (
                  ledger.entries.map((entry, idx) => {
                    const isPayable = entry.runningBalance > 0;
                    const isAdvance = entry.runningBalance < 0;
                    return (
                      <tr
                        key={entry.id || idx}
                        className={`hover:bg-slate-50/80 ${
                          entry.isReversed ? 'bg-rose-50/30 line-through text-slate-400' : ''
                        }`}
                      >
                        <td className="py-2.5 px-3 font-semibold text-slate-800">{entry.date}</td>
                        <td className="py-2.5 px-3 font-bold text-slate-700">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] ${
                            entry.type === 'PURCHASE'
                              ? 'bg-amber-100 text-amber-900'
                              : entry.type === 'PAYMENT'
                              ? 'bg-emerald-100 text-emerald-900'
                              : entry.type === 'DEBIT_NOTE'
                              ? 'bg-rose-100 text-rose-900'
                              : 'bg-blue-100 text-blue-900'
                          }`}>
                            {entry.type}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-800">
                          {entry.reference || '-'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 max-w-sm truncate">
                          {entry.description}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                          {entry.debit > 0 ? formatINR(entry.debit, { showSymbol: false }) : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                          {entry.credit > 0 ? formatINR(entry.credit, { showSymbol: false }) : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                          {formatINR(Math.abs(entry.runningBalance))}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            isPayable
                              ? 'text-rose-700 bg-rose-50'
                              : isAdvance
                              ? 'text-emerald-700 bg-emerald-50'
                              : 'text-slate-400'
                          }`}>
                            {isPayable ? 'Payable' : isAdvance ? 'Advance' : 'Settled'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-between items-center text-xs font-bold text-slate-800">
            <span>Closing Balance as of {endDate || 'Today'}:</span>
            <span className="font-mono text-sm tabular-nums">
              {formatINR(ledger.closingBalance.amount)} ({ledger.closingBalance.type})
            </span>
          </div>
        </div>
      )}

      {/* Tab 2: Purchases */}
      {activeTab === 'INVOICES' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Supplier Invoice #</th>
                  <th className="py-2.5 px-4">Due Date</th>
                  <th className="py-2.5 px-4 text-right">Invoice Amount</th>
                  <th className="py-2.5 px-4 text-right">Paid Amount</th>
                  <th className="py-2.5 px-4 text-right">Remaining Balance</th>
                  <th className="py-2.5 px-4 text-center">Status</th>
                  <th className="py-2.5 px-4 text-right">Voucher</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      No purchases on file for this dealer.
                    </td>
                  </tr>
                ) : (
                  invoices.map(inv => (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-semibold text-slate-800">{inv.purchaseDate}</td>
                      <td className="py-2.5 px-4 font-mono font-bold text-slate-900">
                        {inv.supplierInvoiceNumber || inv.id}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className={inv.status === 'OVERDUE' ? 'text-rose-600 font-bold' : 'text-slate-600'}>
                          {inv.dueDate} {inv.status === 'OVERDUE' && `(${inv.daysOverdue}d overdue)`}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {formatINR(inv.finalAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-emerald-700 font-medium tabular-nums">
                        {formatINR(inv.paidAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-rose-700 tabular-nums">
                        {formatINR(inv.remainingAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          inv.status === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : inv.status === 'OVERDUE'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          onClick={() => setSelectedPurchase(inv)}
                          className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded"
                        >
                          View Bill
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Payments */}
      {activeTab === 'PAYMENTS' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-2.5 px-4">Payment Date</th>
                  <th className="py-2.5 px-4">Voucher #</th>
                  <th className="py-2.5 px-4">Mode</th>
                  <th className="py-2.5 px-4">Reference #</th>
                  <th className="py-2.5 px-4 text-right">Amount Paid</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No payments made to this dealer yet.
                    </td>
                  </tr>
                ) : (
                  payments.map(p => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-semibold text-slate-800">{p.paymentDate}</td>
                      <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{p.id}</td>
                      <td className="py-2.5 px-4 text-slate-700">{p.paymentMethod}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">{p.referenceNumber || '-'}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-700 text-sm tabular-nums">
                        {formatINR(p.amount)}
                      </td>
                      <td className="py-2.5 px-4">
                        {p.isReversed ? (
                          <span className="text-rose-600 font-bold text-[10px]">REVERSED</span>
                        ) : (
                          <span className="text-emerald-700 font-bold text-[10px]">CONFIRMED</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          onClick={() => setSelectedPayment(p)}
                          className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded"
                        >
                          Print Voucher
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Adjustments */}
      {activeTab === 'ADJUSTMENTS' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4">Ref #</th>
                  <th className="py-2.5 px-4">Reason / Particulars</th>
                  <th className="py-2.5 px-4 text-right">Amount (₹)</th>
                  <th className="py-2.5 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {adjustments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No debit/credit notes recorded for this dealer.
                    </td>
                  </tr>
                ) : (
                  adjustments.map(a => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-semibold text-slate-800">{a.date}</td>
                      <td className="py-2.5 px-4 font-bold">
                        <span className={`px-2 py-0.5 rounded text-[10px] ${
                          a.type === 'CREDIT_NOTE' ? 'bg-emerald-100 text-emerald-900' : 'bg-rose-100 text-rose-900'
                        }`}>
                          {a.type === 'CREDIT_NOTE' ? 'Credit Note (Return/Discount)' : 'Debit Note (Charge)'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono">{a.referenceNumber || a.id}</td>
                      <td className="py-2.5 px-4 text-slate-700">{a.reason}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {formatINR(a.amount)}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        {a.isReversed ? (
                          <span className="text-rose-600 font-bold text-[10px]">REVERSED</span>
                        ) : (
                          <span className="text-slate-600 text-[10px]">ACTIVE</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modals */}
      <PurchaseVoucherModal
        isOpen={!!selectedPurchase}
        onClose={() => setSelectedPurchase(null)}
        purchase={selectedPurchase}
      />

      <PaymentReceiptModal
        isOpen={!!selectedPayment}
        onClose={() => setSelectedPayment(null)}
        payment={selectedPayment}
      />

      <AdjustmentModal
        isOpen={isAdjustmentModalOpen}
        onClose={() => setIsAdjustmentModalOpen(false)}
        defaultDealerId={dealer.id}
      />
    </div>
  );
};
