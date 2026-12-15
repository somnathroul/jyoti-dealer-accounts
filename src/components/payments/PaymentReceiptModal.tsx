import React, { useState } from 'react';
import { Printer, X, Download, MessageCircle, CheckCircle2 } from 'lucide-react';
import { Modal } from '../common/Modal';
import { Payment } from '../../types';
import { useApp } from '../../context/AppContext';
import { formatINR, numberToWordsINR } from '../../utils/currency';
import {
  generatePaymentReceiptPDF,
  downloadPDF,
  printPDF,
  sharePDFOnWhatsApp
} from '../../utils/pdfGenerator';

interface PaymentReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  payment: Payment | null;
}

export const PaymentReceiptModal: React.FC<PaymentReceiptModalProps> = ({
  isOpen,
  onClose,
  payment,
}) => {
  const { data } = useApp();
  const [toastNotice, setToastNotice] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);

  if (!payment) return null;

  const dealer = data.dealers.find(d => d.id === payment.dealerId);

  const getReceiptDoc = () => {
    const doc = generatePaymentReceiptPDF(payment, dealer, data.settings);
    const filename = `Payment_Voucher_${payment.id}.pdf`;
    return { doc, filename };
  };

  const handlePrint = () => {
    try {
      const { doc } = getReceiptDoc();
      printPDF(doc);
    } catch {
      window.print();
    }
  };

  const handleDownloadPDF = () => {
    const { doc, filename } = getReceiptDoc();
    downloadPDF(doc, filename);
    setToastNotice(`Downloaded "${filename}"`);
    setTimeout(() => setToastNotice(null), 4000);
  };

  const handleShareWhatsApp = async () => {
    setIsSharing(true);
    try {
      const { doc, filename } = getReceiptDoc();
      const res = await sharePDFOnWhatsApp(
        doc,
        filename,
        dealer?.phone,
        dealer?.name,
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

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Payment Receipt Voucher #${payment.id}`}
      subtitle="Official supplier remittance receipt"
      maxWidth="2xl"
    >
      <div className="space-y-4">
        {/* Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 print:hidden">
          <span className="text-xs text-slate-500 font-medium">
            Supplier: <strong className="text-slate-800">{dealer?.name || payment.dealerId}</strong>
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {/* Share WhatsApp (PDF) */}
            <button
              onClick={handleShareWhatsApp}
              disabled={isSharing}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs transition-all active:scale-95 disabled:opacity-60"
              title="Send official payment voucher as PDF via WhatsApp"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-100" />
              <span>{isSharing ? 'Sharing...' : 'Share on WhatsApp (PDF)'}</span>
            </button>

            {/* Download PDF */}
            <button
              onClick={handleDownloadPDF}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg shadow-2xs transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-rose-600" />
              <span>PDF</span>
            </button>

            {/* Print */}
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg shadow-xs transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-amber-400" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Toast */}
        {toastNotice && (
          <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg flex items-center justify-between text-emerald-900 text-xs font-medium print:hidden">
            <span>{toastNotice}</span>
            <button onClick={() => setToastNotice(null)} className="font-bold text-sm ml-2">&times;</button>
          </div>
        )}

        {/* Printable Receipt Paper Container */}
        <div className="bg-white border-2 border-slate-800 rounded-lg p-6 sm:p-8 space-y-6 font-sans text-slate-900 print:border-none print:p-0">
          {/* Header */}
          <div className="border-b-2 border-slate-800 pb-4 text-center sm:text-left sm:flex sm:justify-between sm:items-start">
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight uppercase">
                {data.settings.businessName}
              </h2>
              <p className="text-xs text-slate-600 font-medium mt-0.5">
                {data.settings.tagline}
              </p>
              <p className="text-xs text-slate-600 mt-1 max-w-sm">
                {data.settings.address}
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700 mt-1.5 font-medium">
                {data.settings.gstin && (
                  <span>
                    <strong>GSTIN:</strong> {data.settings.gstin}
                  </span>
                )}
                {data.settings.phone && (
                  <span>
                    <strong>Phone:</strong> {data.settings.phone}
                  </span>
                )}
              </div>
            </div>

            <div className="mt-4 sm:mt-0 text-center sm:text-right">
              <span className="inline-block px-3 py-1 bg-slate-900 text-white text-xs font-bold tracking-wider uppercase rounded">
                Payment Voucher
              </span>
              <div className="mt-2 text-xs text-slate-700 space-y-1 font-mono">
                <div>
                  <strong>Voucher #:</strong> {payment.id}
                </div>
                <div>
                  <strong>Date:</strong> {payment.paymentDate}
                </div>
                {payment.isReversed && (
                  <div className="text-rose-600 font-bold uppercase tracking-wider">
                    ** REVERSED / CANCELLED **
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Paid To Section */}
          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-slate-500 font-bold uppercase tracking-wider block text-[10px]">
                Paid To (Supplier / Dealer):
              </span>
              <h3 className="text-base font-bold text-slate-900 mt-0.5">
                {dealer?.name || payment.dealerId}
              </h3>
              <p className="text-slate-600 mt-1">{dealer?.address || 'Address on file'}</p>
              <div className="mt-2 text-slate-700">
                {dealer?.gstin && <div>GSTIN: <span className="font-mono">{dealer.gstin}</span></div>}
                {dealer?.phone && <div>Contact: {dealer.phone} ({dealer.contactPerson || 'Office'})</div>}
              </div>
            </div>

            <div className="space-y-2 border-t sm:border-t-0 sm:border-l border-slate-200 sm:pl-4 pt-2 sm:pt-0">
              <span className="text-slate-500 font-bold uppercase tracking-wider block text-[10px]">
                Payment Mode &amp; Details:
              </span>
              <div>
                <strong>Payment Method:</strong> {payment.paymentMethod}
              </div>
              <div>
                <strong>Reference / UTR / Cheque #:</strong>{' '}
                <span className="font-mono font-bold">{payment.referenceNumber || 'N/A'}</span>
              </div>
              {payment.notes && (
                <div>
                  <strong>Notes:</strong> {payment.notes}
                </div>
              )}
            </div>
          </div>

          {/* Amount Box */}
          <div className="border-2 border-dashed border-slate-300 rounded-xl p-4 bg-amber-50/40">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                  Amount in Figures
                </span>
                <span className="text-2xl sm:text-3xl font-black text-slate-900 font-mono">
                  {formatINR(payment.amount)}
                </span>
              </div>
              <div className="sm:text-right">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                  Payment Status
                </span>
                <span className={`inline-block px-2.5 py-1 text-xs font-bold rounded ${
                  payment.isReversed ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                }`}>
                  {payment.isReversed ? 'Reversed' : 'Paid & Confirmed'}
                </span>
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-slate-200">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                Amount in Words
              </span>
              <p className="text-xs sm:text-sm font-semibold text-slate-800 italic mt-0.5">
                {numberToWordsINR(payment.amount)}
              </p>
            </div>
          </div>

          {/* Allocations Breakdown */}
          {payment.allocations && payment.allocations.length > 0 && (
            <div className="border border-slate-200 rounded-lg overflow-hidden text-xs">
              <div className="bg-slate-100 px-3 py-1.5 font-bold text-slate-700">
                Invoices Settled Under This Voucher
              </div>
              <table className="w-full text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="p-2">Invoice #</th>
                    <th className="p-2 text-right">Settled Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payment.allocations.map((a, i) => (
                    <tr key={i}>
                      <td className="p-2 font-mono font-medium">{a.purchaseId}</td>
                      <td className="p-2 text-right font-mono font-bold text-slate-800">
                        {formatINR(a.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Reversal Audit Notice if reversed */}
          {payment.isReversed && (
            <div className="p-3 bg-rose-50 border border-rose-300 rounded text-rose-900 text-xs">
              <strong>Reversal Audit Trail:</strong> This payment was reversed on {payment.reversalDate}.
              <br />
              <strong>Reason:</strong> {payment.reversalReason || 'No reason provided'}
            </div>
          )}

          {/* Signatures */}
          <div className="pt-12 sm:pt-16 grid grid-cols-2 gap-8 text-xs border-t border-slate-200">
            <div className="text-center">
              <div className="border-t border-slate-400 pt-1.5 mx-auto max-w-[160px] font-bold text-slate-700">
                Receiver Signature
              </div>
            </div>
            <div className="text-center">
              <div className="border-t border-slate-400 pt-1.5 mx-auto max-w-[160px] font-bold text-slate-700">
                For {data.settings.businessName}
              </div>
              <span className="text-[10px] text-slate-400 block mt-0.5">Authorised Signatory</span>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
