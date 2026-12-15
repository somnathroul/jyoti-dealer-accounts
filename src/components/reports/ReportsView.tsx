import React, { useState, useMemo } from 'react';
import {
  FileText,
  Printer,
  FileSpreadsheet,
  Calendar,
  Filter,
  Users,
  AlertTriangle,
  CreditCard,
  Receipt,
  TrendingUp,
  Scale,
  Download,
  MessageCircle,
  CheckCircle2,
  Share2
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatINR } from '../../utils/currency';
import {
  calculateDealerSummary,
  generateDealerLedger,
  getInvoicesWithStatus
} from '../../utils/calculations';
import {
  generateDealerStatementPDF,
  generatePurchaseRegisterPDF,
  generatePaymentRegisterPDF,
  generateOverdueReportPDF,
  generateMonthlySummaryPDF,
  downloadPDF,
  printPDF,
  sharePDFOnWhatsApp
} from '../../utils/pdfGenerator';
import type jsPDF from 'jspdf';

type ReportType =
  | 'DEALER_STATEMENT'
  | 'PURCHASE_REGISTER'
  | 'PAYMENT_REGISTER'
  | 'OUTSTANDING_SUMMARY'
  | 'OVERDUE_INVOICES'
  | 'MONTHLY_YEARLY';

export const ReportsView: React.FC = () => {
  const { data } = useApp();

  const [activeReport, setActiveReport] = useState<ReportType>('DEALER_STATEMENT');
  const [selectedDealerId, setSelectedDealerId] = useState<string>(data.dealers[0]?.id || '');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // Selected dealer object for individual statement
  const targetDealer = useMemo(() => {
    return data.dealers.find(d => d.id === selectedDealerId) || data.dealers[0];
  }, [data.dealers, selectedDealerId]);

  // Ledger calculation for individual dealer statement
  const dealerLedger = useMemo(() => {
    if (!targetDealer) return null;
    return generateDealerLedger(
      targetDealer,
      data.purchases,
      data.payments,
      data.adjustments,
      startDate || undefined,
      endDate || undefined
    );
  }, [targetDealer, data, startDate, endDate]);

  // Filtered Purchases
  const filteredPurchases = useMemo(() => {
    return data.purchases
      .filter(p => !p.isReversed)
      .filter(p => (!startDate || p.purchaseDate >= startDate) && (!endDate || p.purchaseDate <= endDate))
      .sort((a, b) => new Date(b.purchaseDate).getTime() - new Date(a.purchaseDate).getTime());
  }, [data.purchases, startDate, endDate]);

  // Filtered Payments
  const filteredPayments = useMemo(() => {
    return data.payments
      .filter(p => !p.isReversed)
      .filter(p => (!startDate || p.paymentDate >= startDate) && (!endDate || p.paymentDate <= endDate))
      .sort((a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime());
  }, [data.payments, startDate, endDate]);

  // Overdue Invoices
  const overdueInvoices = useMemo(() => {
    const list: any[] = [];
    data.dealers.forEach(d => {
      const invoices = getInvoicesWithStatus(d, data.purchases, data.payments);
      invoices.forEach(inv => {
        if (inv.status === 'OVERDUE' && inv.remainingAmount > 0) {
          list.push(inv);
        }
      });
    });
    return list.sort((a, b) => b.daysOverdue - a.daysOverdue);
  }, [data]);

  // Monthly breakdown
  const monthlySummary = useMemo(() => {
    const map: Record<string, { month: string; purchases: number; payments: number; netChange: number }> = {};
    for (const p of data.purchases.filter(x => !x.isReversed)) {
      const m = p.purchaseDate.substring(0, 7);
      if (!map[m]) map[m] = { month: m, purchases: 0, payments: 0, netChange: 0 };
      map[m].purchases += p.finalAmount;
      map[m].netChange += p.finalAmount;
    }
    for (const pay of data.payments.filter(x => !x.isReversed)) {
      const m = pay.paymentDate.substring(0, 7);
      if (!map[m]) map[m] = { month: m, purchases: 0, payments: 0, netChange: 0 };
      map[m].payments += pay.amount;
      map[m].netChange -= pay.amount;
    }
    return Object.values(map).sort((a, b) => b.month.localeCompare(a.month));
  }, [data.purchases, data.payments]);

  const [toastNotice, setToastNotice] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);

  // Generates professional jsPDF document for the active report
  const getActiveReportPDF = (): { doc: jsPDF; filename: string } | null => {
    const dateStr = new Date().toISOString().split('T')[0];
    if (activeReport === 'DEALER_STATEMENT' && targetDealer && dealerLedger) {
      const doc = generateDealerStatementPDF(
        targetDealer,
        dealerLedger,
        data.settings,
        startDate,
        endDate
      );
      const cleanName = targetDealer.name.replace(/[^a-zA-Z0-9]/g, '_');
      return { doc, filename: `${cleanName}_Statement_${dateStr}.pdf` };
    }
    if (activeReport === 'PURCHASE_REGISTER') {
      const doc = generatePurchaseRegisterPDF(
        filteredPurchases,
        data.dealers,
        data.settings,
        startDate,
        endDate
      );
      return { doc, filename: `JYOTI_Purchase_Register_${dateStr}.pdf` };
    }
    if (activeReport === 'PAYMENT_REGISTER') {
      const doc = generatePaymentRegisterPDF(
        filteredPayments,
        data.dealers,
        data.settings,
        startDate,
        endDate
      );
      return { doc, filename: `JYOTI_Payment_Register_${dateStr}.pdf` };
    }
    if (activeReport === 'OVERDUE_INVOICES') {
      const doc = generateOverdueReportPDF(overdueInvoices, data.settings);
      return { doc, filename: `JYOTI_Overdue_Bills_${dateStr}.pdf` };
    }
    if (activeReport === 'MONTHLY_YEARLY') {
      const doc = generateMonthlySummaryPDF(monthlySummary, data.settings);
      return { doc, filename: `JYOTI_Monthly_Summary_${dateStr}.pdf` };
    }
    return null;
  };

  const handlePrint = () => {
    const report = getActiveReportPDF();
    if (report) {
      printPDF(report.doc);
    } else {
      window.print();
    }
  };

  const handleDownloadPDF = () => {
    const report = getActiveReportPDF();
    if (report) {
      downloadPDF(report.doc, report.filename);
      setToastNotice(`Downloaded "${report.filename}" successfully.`);
      setTimeout(() => setToastNotice(null), 5000);
    }
  };

  const handleShareWhatsApp = async () => {
    const report = getActiveReportPDF();
    if (!report) return;

    setIsSharing(true);
    try {
      const dealerPhone = activeReport === 'DEALER_STATEMENT' ? targetDealer?.phone : undefined;
      const dealerName = activeReport === 'DEALER_STATEMENT' ? targetDealer?.name : undefined;

      const result = await sharePDFOnWhatsApp(
        report.doc,
        report.filename,
        dealerPhone,
        dealerName,
        data.settings.businessName
      );

      setToastNotice(result.message);
      setTimeout(() => setToastNotice(null), 8000);
    } catch (err: any) {
      console.error('WhatsApp share error:', err);
      setToastNotice('Could not initiate WhatsApp share. Please check browser permissions.');
    } finally {
      setIsSharing(false);
    }
  };

  const getDealerName = (id: string) => {
    const d = data.dealers.find(x => x.id === id);
    return d ? d.name : id;
  };

  const handleExportCSV = () => {
    let filename = `JYOTI-${activeReport}-${new Date().toISOString().split('T')[0]}.csv`;
    let csvRows: string[][] = [];

    if (activeReport === 'DEALER_STATEMENT' && targetDealer && dealerLedger) {
      csvRows.push([`"DEALER STATEMENT: ${targetDealer.name} (${targetDealer.id})"`]);
      csvRows.push([`"Business: ${data.settings.businessName}"`, `"GSTIN: ${data.settings.gstin}"`]);
      csvRows.push([`"Period: ${startDate || 'Genesis'} to ${endDate || 'Present'}"`]);
      csvRows.push([`"Opening Balance: ${formatINR(dealerLedger.openingBalanceAtStart.amount)} (${dealerLedger.openingBalanceAtStart.type})"`]);
      csvRows.push(['Date', 'Type', 'Reference #', 'Description', 'Debit (INR)', 'Credit (INR)', 'Running Balance (INR)']);
      dealerLedger.entries.forEach(e => {
        csvRows.push([
          e.date,
          e.type,
          `"${(e.reference || '').replace(/"/g, '""')}"`,
          `"${(e.description || '').replace(/"/g, '""')}"`,
          String(e.debit),
          String(e.credit),
          String(e.runningBalance)
        ]);
      });
      csvRows.push([`"Closing Balance: ${formatINR(dealerLedger.closingBalance.amount)} (${dealerLedger.closingBalance.type})"`]);
    } else if (activeReport === 'PURCHASE_REGISTER') {
      csvRows.push(['ID', 'Dealer', 'Invoice #', 'Date', 'Subtotal', 'Discount', 'GST Tax', 'Final Amount']);
      filteredPurchases.forEach(p => {
        csvRows.push([
          p.id,
          `"${getDealerName(p.dealerId).replace(/"/g, '""')}"`,
          `"${p.supplierInvoiceNumber}"`,
          p.purchaseDate,
          String(p.subtotal),
          String(p.discount),
          String(p.taxAmount),
          String(p.finalAmount)
        ]);
      });
    } else if (activeReport === 'PAYMENT_REGISTER') {
      csvRows.push(['ID', 'Dealer', 'Date', 'Method', 'Reference #', 'Amount']);
      filteredPayments.forEach(p => {
        csvRows.push([
          p.id,
          `"${getDealerName(p.dealerId).replace(/"/g, '""')}"`,
          p.paymentDate,
          p.paymentMethod,
          `"${p.referenceNumber}"`,
          String(p.amount)
        ]);
      });
    } else if (activeReport === 'OVERDUE_INVOICES') {
      csvRows.push(['Dealer', 'Invoice #', 'Date', 'Due Date', 'Days Overdue', 'Invoice Total', 'Remaining Balance']);
      overdueInvoices.forEach(inv => {
        csvRows.push([
          `"${inv.dealerName.replace(/"/g, '""')}"`,
          `"${inv.supplierInvoiceNumber}"`,
          inv.purchaseDate,
          inv.dueDate,
          String(inv.daysOverdue),
          String(inv.finalAmount),
          String(inv.remainingAmount)
        ]);
      });
    } else if (activeReport === 'MONTHLY_YEARLY') {
      csvRows.push(['Month', 'Purchases (INR)', 'Payments (INR)', 'Net Trade Debt Change (INR)']);
      monthlySummary.forEach(m => {
        csvRows.push([m.month, String(m.purchases), String(m.payments), String(m.netChange)]);
      });
    }

    const csvContent = 'data:text/csv;charset=utf-8,' + csvRows.map(e => e.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-2 border-b border-slate-200 print:hidden">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Financial Reports &amp; Statements
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Audit-ready dealer account statements, purchase registers, payment logs, and monthly summaries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Share on WhatsApp (PDF format) */}
          <button
            onClick={handleShareWhatsApp}
            disabled={isSharing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-all active:scale-95 disabled:opacity-60"
            title="Share this report as an actual PDF document via WhatsApp"
          >
            <MessageCircle className="w-4 h-4 text-emerald-100" />
            <span>{isSharing ? 'Preparing PDF...' : 'Share on WhatsApp (PDF)'}</span>
          </button>

          {/* Download PDF button */}
          <button
            onClick={handleDownloadPDF}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shadow-2xs transition-colors"
            title="Download report directly as PDF"
          >
            <Download className="w-4 h-4 text-rose-600" />
            <span className="hidden sm:inline">PDF</span>
          </button>

          {/* Print Report button */}
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-xs transition-colors"
            title="Print report"
          >
            <Printer className="w-4 h-4 text-amber-400" />
            <span>Print Report</span>
          </button>

          {/* Export CSV button */}
          <button
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg shadow-2xs transition-colors"
            title="Download CSV spreadsheet"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span className="hidden sm:inline">CSV</span>
          </button>
        </div>
      </div>

      {/* Toast Notification Banner */}
      {toastNotice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-xl flex items-start gap-2.5 text-emerald-900 text-xs font-medium animate-in fade-in duration-150">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div className="flex-1 leading-relaxed">
            {toastNotice}
          </div>
          <button
            onClick={() => setToastNotice(null)}
            className="text-emerald-700 hover:text-emerald-950 font-bold ml-2"
          >
            &times;
          </button>
        </div>
      )}

      {/* Report Selection Tabs */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 rounded-xl border border-slate-200 text-xs font-bold print:hidden">
        {[
          { id: 'DEALER_STATEMENT', label: 'Dealer Account Statement', icon: Users },
          { id: 'PURCHASE_REGISTER', label: 'Purchase Register', icon: Receipt },
          { id: 'PAYMENT_REGISTER', label: 'Payment Register', icon: CreditCard },
          { id: 'OVERDUE_INVOICES', label: 'Overdue Bills Report', icon: AlertTriangle },
          { id: 'MONTHLY_YEARLY', label: 'Monthly Cash Flow', icon: TrendingUp },
        ].map(item => {
          const Icon = item.icon;
          const isActive = activeReport === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveReport(item.id as ReportType)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg transition-all ${
                isActive
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-amber-500' : 'text-slate-400'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Date & Dealer Controls Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs print:hidden">
        {activeReport === 'DEALER_STATEMENT' ? (
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-700">Select Dealer:</span>
            <select
              value={selectedDealerId}
              onChange={e => setSelectedDealerId(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg font-bold text-slate-900 text-xs"
            >
              {data.dealers.map(d => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.id})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="text-slate-500 font-medium">Filter by Date Range:</div>
        )}

        <div className="flex items-center gap-2">
          <span className="text-slate-500">From:</span>
          <input
            type="date"
            value={startDate}
            onChange={e => setStartDate(e.target.value)}
            className="px-2.5 py-1 text-xs bg-slate-50 border border-slate-300 rounded-md"
          />
          <span className="text-slate-500">To:</span>
          <input
            type="date"
            value={endDate}
            onChange={e => setEndDate(e.target.value)}
            className="px-2.5 py-1 text-xs bg-slate-50 border border-slate-300 rounded-md"
          />
          {(startDate || endDate) && (
            <button
              onClick={() => {
                setStartDate('');
                setEndDate('');
              }}
              className="text-slate-400 hover:text-rose-600 ml-1 font-semibold"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Printable Report Document Body */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-2xs font-sans text-slate-900 print:border-none print:shadow-none print:p-0">
        {/* Printable Business Header */}
        <div className="border-b-2 border-slate-800 pb-4 mb-6 text-center sm:text-left sm:flex sm:justify-between sm:items-start">
          <div>
            <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900">
              {data.settings.businessName}
            </h1>
            <p className="text-xs text-slate-600 font-medium mt-0.5">{data.settings.tagline}</p>
            <p className="text-xs text-slate-600 mt-1">{data.settings.address}</p>
            <div className="text-xs text-slate-700 mt-1 font-mono">
              GSTIN: <strong>{data.settings.gstin}</strong> &bull; Tel: {data.settings.phone}
            </div>
          </div>

          <div className="mt-4 sm:mt-0 text-center sm:text-right">
            <span className="inline-block px-3 py-1 bg-slate-900 text-white text-xs font-bold uppercase rounded">
              {activeReport === 'DEALER_STATEMENT' && 'Account Statement'}
              {activeReport === 'PURCHASE_REGISTER' && 'Purchase Inward Register'}
              {activeReport === 'PAYMENT_REGISTER' && 'Disbursements Register'}
              {activeReport === 'OVERDUE_INVOICES' && 'Overdue Bills Analysis'}
              {activeReport === 'MONTHLY_YEARLY' && 'Monthly Financial Summary'}
            </span>
            <div className="mt-2 text-xs text-slate-600 font-mono">
              Generated: {new Date().toLocaleDateString('en-IN')} {new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
        </div>

        {/* REPORT 1: DEALER STATEMENT */}
        {activeReport === 'DEALER_STATEMENT' && targetDealer && dealerLedger && (
          <div className="space-y-4">
            {/* Dealer Info Block */}
            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Statement For:</span>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">{targetDealer.name}</h3>
                <p className="text-slate-600">{targetDealer.address || 'Address on file'}</p>
                <div className="mt-1 font-mono text-slate-700">
                  GSTIN: {targetDealer.gstin || 'N/A'} &bull; Phone: {targetDealer.phone || 'N/A'}
                </div>
              </div>
              <div className="text-left sm:text-right space-y-1">
                <div>
                  Period: <strong>{startDate || 'Account Genesis'} to {endDate || 'Present'}</strong>
                </div>
                <div>
                  Opening Balance: <strong className="font-mono">{formatINR(dealerLedger.openingBalanceAtStart.amount)}</strong> ({dealerLedger.openingBalanceAtStart.type})
                </div>
                <div>
                  Credit Period Terms: <strong>{targetDealer.paymentTermsDays || 30} Days</strong>
                </div>
              </div>
            </div>

            {/* Statement Table */}
            <div className="border border-slate-200 rounded-lg overflow-hidden text-xs">
              <table className="w-full text-left">
                <thead className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold uppercase text-[11px]">
                  <tr>
                    <th className="p-2.5">Date</th>
                    <th className="p-2.5">Type</th>
                    <th className="p-2.5">Ref / Inv #</th>
                    <th className="p-2.5">Particulars</th>
                    <th className="p-2.5 text-right">Debit (₹)</th>
                    <th className="p-2.5 text-right">Credit (₹)</th>
                    <th className="p-2.5 text-right">Running Balance (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dealerLedger.entries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400">
                        No transactions found in this period.
                      </td>
                    </tr>
                  ) : (
                    dealerLedger.entries.map((e, idx) => (
                      <tr key={e.id || idx} className={e.isReversed ? 'line-through text-slate-400' : ''}>
                        <td className="p-2.5 font-semibold text-slate-800">{e.date}</td>
                        <td className="p-2.5 font-bold text-slate-700">{e.type}</td>
                        <td className="p-2.5 font-mono font-bold text-slate-900">{e.reference}</td>
                        <td className="p-2.5 text-slate-600">{e.description}</td>
                        <td className="p-2.5 text-right font-mono font-bold text-slate-900">
                          {e.debit > 0 ? formatINR(e.debit, { showSymbol: false }) : '-'}
                        </td>
                        <td className="p-2.5 text-right font-mono font-bold text-emerald-700">
                          {e.credit > 0 ? formatINR(e.credit, { showSymbol: false }) : '-'}
                        </td>
                        <td className="p-2.5 text-right font-mono font-bold text-slate-900">
                          {formatINR(Math.abs(e.runningBalance))} {e.runningBalance > 0 ? 'Dr' : e.runningBalance < 0 ? 'Cr' : ''}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Closing Balance Card */}
            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between text-xs font-bold gap-2">
              <div>
                Total Debits (Purchases): <span className="font-mono text-rose-700">{formatINR(dealerLedger.totalDebits)}</span> | Total Credits (Payments):{' '}
                <span className="font-mono text-emerald-700">{formatINR(dealerLedger.totalCredits)}</span>
              </div>
              <div className="text-sm">
                Net Closing Balance:{' '}
                <span className="font-mono font-black text-slate-900">
                  {formatINR(dealerLedger.closingBalance.amount)} ({dealerLedger.closingBalance.type})
                </span>
              </div>
            </div>
          </div>
        )}

        {/* REPORT 2: PURCHASE REGISTER */}
        {activeReport === 'PURCHASE_REGISTER' && (
          <div className="border border-slate-200 rounded-lg overflow-hidden text-xs">
            <table className="w-full text-left">
              <thead className="bg-slate-100 border-b border-slate-200 font-bold text-slate-700 text-[11px] uppercase">
                <tr>
                  <th className="p-2.5">Date</th>
                  <th className="p-2.5">System ID</th>
                  <th className="p-2.5">Dealer</th>
                  <th className="p-2.5">Supplier Inv #</th>
                  <th className="p-2.5 text-right">Subtotal</th>
                  <th className="p-2.5 text-right">Discount</th>
                  <th className="p-2.5 text-right">GST Tax</th>
                  <th className="p-2.5 text-right">Final Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPurchases.map(p => (
                  <tr key={p.id}>
                    <td className="p-2.5 font-semibold text-slate-800">{p.purchaseDate}</td>
                    <td className="p-2.5 font-mono text-slate-500">{p.id}</td>
                    <td className="p-2.5 font-bold text-slate-900">{getDealerName(p.dealerId)}</td>
                    <td className="p-2.5 font-mono">{p.supplierInvoiceNumber}</td>
                    <td className="p-2.5 text-right font-mono">{formatINR(p.subtotal, { showSymbol: false })}</td>
                    <td className="p-2.5 text-right font-mono text-emerald-700">
                      {p.discount > 0 ? `-${formatINR(p.discount, { showSymbol: false })}` : '-'}
                    </td>
                    <td className="p-2.5 text-right font-mono">{formatINR(p.taxAmount, { showSymbol: false })}</td>
                    <td className="p-2.5 text-right font-mono font-black text-slate-900">
                      {formatINR(p.finalAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* REPORT 3: PAYMENT REGISTER */}
        {activeReport === 'PAYMENT_REGISTER' && (
          <div className="border border-slate-200 rounded-lg overflow-hidden text-xs">
            <table className="w-full text-left">
              <thead className="bg-slate-100 border-b border-slate-200 font-bold text-slate-700 text-[11px] uppercase">
                <tr>
                  <th className="p-2.5">Date</th>
                  <th className="p-2.5">Voucher #</th>
                  <th className="p-2.5">Dealer</th>
                  <th className="p-2.5">Method</th>
                  <th className="p-2.5">Reference #</th>
                  <th className="p-2.5 text-right">Amount Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPayments.map(p => (
                  <tr key={p.id}>
                    <td className="p-2.5 font-semibold text-slate-800">{p.paymentDate}</td>
                    <td className="p-2.5 font-mono text-slate-500">{p.id}</td>
                    <td className="p-2.5 font-bold text-slate-900">{getDealerName(p.dealerId)}</td>
                    <td className="p-2.5">{p.paymentMethod}</td>
                    <td className="p-2.5 font-mono">{p.referenceNumber || '-'}</td>
                    <td className="p-2.5 text-right font-mono font-bold text-emerald-700 text-sm">
                      {formatINR(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* REPORT 4: OVERDUE BILLS */}
        {activeReport === 'OVERDUE_INVOICES' && (
          <div className="border border-slate-200 rounded-lg overflow-hidden text-xs">
            <table className="w-full text-left">
              <thead className="bg-slate-100 border-b border-slate-200 font-bold text-slate-700 text-[11px] uppercase">
                <tr>
                  <th className="p-2.5">Dealer</th>
                  <th className="p-2.5">Supplier Inv #</th>
                  <th className="p-2.5">Bill Date</th>
                  <th className="p-2.5">Due Date</th>
                  <th className="p-2.5 text-center">Days Overdue</th>
                  <th className="p-2.5 text-right">Bill Total</th>
                  <th className="p-2.5 text-right">Remaining Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overdueInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-emerald-600 font-bold">
                      Zero overdue invoices! All supplier credit accounts are in good standing.
                    </td>
                  </tr>
                ) : (
                  overdueInvoices.map(inv => (
                    <tr key={inv.id}>
                      <td className="p-2.5 font-bold text-slate-900">{inv.dealerName}</td>
                      <td className="p-2.5 font-mono">{inv.supplierInvoiceNumber}</td>
                      <td className="p-2.5">{inv.purchaseDate}</td>
                      <td className="p-2.5 font-semibold text-rose-600">{inv.dueDate}</td>
                      <td className="p-2.5 text-center font-bold text-rose-700 bg-rose-50">
                        {inv.daysOverdue} days
                      </td>
                      <td className="p-2.5 text-right font-mono">{formatINR(inv.finalAmount)}</td>
                      <td className="p-2.5 text-right font-mono font-black text-rose-700">
                        {formatINR(inv.remainingAmount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* REPORT 5: MONTHLY SUMMARY */}
        {activeReport === 'MONTHLY_YEARLY' && (
          <div className="border border-slate-200 rounded-lg overflow-hidden text-xs">
            <table className="w-full text-left">
              <thead className="bg-slate-100 border-b border-slate-200 font-bold text-slate-700 text-[11px] uppercase">
                <tr>
                  <th className="p-2.5">Month</th>
                  <th className="p-2.5 text-right">Total Purchases (₹)</th>
                  <th className="p-2.5 text-right">Total Payments (₹)</th>
                  <th className="p-2.5 text-right">Net Debt Change (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlySummary.map(m => (
                  <tr key={m.month}>
                    <td className="p-2.5 font-bold text-slate-900">{m.month}</td>
                    <td className="p-2.5 text-right font-mono font-bold text-slate-800">
                      {formatINR(m.purchases)}
                    </td>
                    <td className="p-2.5 text-right font-mono font-bold text-emerald-700">
                      {formatINR(m.payments)}
                    </td>
                    <td className={`p-2.5 text-right font-mono font-bold ${
                      m.netChange > 0 ? 'text-rose-700' : 'text-emerald-700'
                    }`}>
                      {m.netChange > 0 ? `+${formatINR(m.netChange)}` : formatINR(m.netChange)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Print Signatory Footer */}
        <div className="pt-12 grid grid-cols-2 gap-8 text-xs border-t border-slate-300 mt-8">
          <div className="text-center">
            <div className="border-t border-slate-500 pt-1.5 mx-auto max-w-[160px] font-bold text-slate-700">
              Accounts Verifier
            </div>
          </div>
          <div className="text-center">
            <div className="border-t border-slate-500 pt-1.5 mx-auto max-w-[160px] font-bold text-slate-700">
              For {data.settings.businessName}
            </div>
            <span className="text-[10px] text-slate-400 block mt-0.5">Authorized Signatory</span>
          </div>
        </div>
      </div>
    </div>
  );
};
