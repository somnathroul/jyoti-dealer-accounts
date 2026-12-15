import React, { useState } from 'react';
import { Printer, X, Download, MessageCircle } from 'lucide-react';
import { Modal } from '../common/Modal';
import { Purchase } from '../../types';
import { useApp } from '../../context/AppContext';
import { formatINR, numberToWordsINR } from '../../utils/currency';
import {
  generatePurchaseVoucherPDF,
  downloadPDF,
  printPDF,
  sharePDFOnWhatsApp
} from '../../utils/pdfGenerator';

interface PurchaseVoucherModalProps {
  isOpen: boolean;
  onClose: () => void;
  purchase: Purchase | null;
}

export const PurchaseVoucherModal: React.FC<PurchaseVoucherModalProps> = ({
  isOpen,
  onClose,
  purchase,
}) => {
  const { data } = useApp();
  const [toastNotice, setToastNotice] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);

  if (!purchase) return null;

  const dealer = data.dealers.find(d => d.id === purchase.dealerId);

  const getVoucherDoc = () => {
    const doc = generatePurchaseVoucherPDF(purchase, dealer, data.settings);
    const filename = `Purchase_Bill_${purchase.supplierInvoiceNumber || purchase.id}.pdf`;
    return { doc, filename };
  };

  const handlePrint = () => {
    try {
      const { doc } = getVoucherDoc();
      printPDF(doc);
    } catch {
      window.print();
    }
  };

  const handleDownloadPDF = () => {
    const { doc, filename } = getVoucherDoc();
    downloadPDF(doc, filename);
    setToastNotice(`Downloaded "${filename}"`);
    setTimeout(() => setToastNotice(null), 4000);
  };

  const handleShareWhatsApp = async () => {
    setIsSharing(true);
    try {
      const { doc, filename } = getVoucherDoc();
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
      title={`Purchase Inward Voucher #${purchase.id}`}
      subtitle="Inward goods voucher and item breakdown"
      maxWidth="2xl"
    >
      <div className="space-y-4">
        {/* Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 print:hidden">
          <span className="text-xs text-slate-500 font-medium">
            Supplier Invoice #{purchase.supplierInvoiceNumber || 'N/A'}
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {/* Share WhatsApp (PDF) */}
            <button
              onClick={handleShareWhatsApp}
              disabled={isSharing}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs transition-all active:scale-95 disabled:opacity-60"
              title="Share purchase voucher as PDF via WhatsApp"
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

        {/* Paper Container */}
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
              <div className="text-xs text-slate-700 mt-1">
                GSTIN: <strong>{data.settings.gstin}</strong>
              </div>
            </div>

            <div className="mt-4 sm:mt-0 text-center sm:text-right">
              <span className="inline-block px-3 py-1 bg-slate-900 text-white text-xs font-bold tracking-wider uppercase rounded">
                Purchase Inward Voucher
              </span>
              <div className="mt-2 text-xs text-slate-700 space-y-0.5 font-mono">
                <div><strong>System ID:</strong> {purchase.id}</div>
                <div><strong>Bill Date:</strong> {purchase.purchaseDate}</div>
                <div><strong>Due Date:</strong> {purchase.dueDate}</div>
                <div><strong>Supplier Inv #:</strong> {purchase.supplierInvoiceNumber}</div>
              </div>
            </div>
          </div>

          {/* Supplier Info */}
          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 text-xs">
            <span className="text-slate-500 font-bold uppercase tracking-wider block text-[10px]">
              Purchased From:
            </span>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mt-1">
              <div>
                <h3 className="text-base font-bold text-slate-900">{dealer?.name || purchase.dealerId}</h3>
                <p className="text-slate-600">{dealer?.address || 'Supplier address on file'}</p>
              </div>
              <div className="mt-2 sm:mt-0 text-slate-700 font-mono">
                {dealer?.gstin && <div>GSTIN: {dealer.gstin}</div>}
                {dealer?.phone && <div>Tel: {dealer.phone}</div>}
              </div>
            </div>
          </div>

          {/* Items Table */}
          <div className="border border-slate-200 rounded-lg overflow-hidden text-xs">
            <table className="w-full text-left">
              <thead className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold">
                <tr>
                  <th className="p-2.5">#</th>
                  <th className="p-2.5">Item Description</th>
                  <th className="p-2.5 text-right">Qty</th>
                  <th className="p-2.5 text-right">Unit Rate (₹)</th>
                  <th className="p-2.5 text-right">Total (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchase.items.map((item, idx) => (
                  <tr key={item.id || idx}>
                    <td className="p-2.5 text-slate-400 font-mono">{idx + 1}</td>
                    <td className="p-2.5 font-medium text-slate-900">{item.description || 'Appliance item'}</td>
                    <td className="p-2.5 text-right font-mono">{item.quantity}</td>
                    <td className="p-2.5 text-right font-mono">{formatINR(item.unitPrice, { showSymbol: false })}</td>
                    <td className="p-2.5 text-right font-mono font-bold">{formatINR(item.amount, { showSymbol: false })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals Breakdown */}
          <div className="flex justify-end text-xs">
            <div className="w-full sm:w-72 space-y-2 bg-slate-50 p-4 rounded-lg border border-slate-200">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal:</span>
                <span className="font-mono font-bold text-slate-900">{formatINR(purchase.subtotal)}</span>
              </div>
              {purchase.discount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Discount:</span>
                  <span className="font-mono font-semibold text-emerald-700">-{formatINR(purchase.discount)}</span>
                </div>
              )}
              {purchase.taxAmount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>GST ({purchase.taxRate}%):</span>
                  <span className="font-mono font-semibold text-slate-900">{formatINR(purchase.taxAmount)}</span>
                </div>
              )}
              <div className="pt-2 border-t border-slate-300 flex justify-between font-black text-sm text-slate-950">
                <span>Total Amount:</span>
                <span className="font-mono text-base">{formatINR(purchase.finalAmount)}</span>
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded border border-slate-200">
            <strong>Amount in Words:</strong> {numberToWordsINR(purchase.finalAmount)}
          </div>

          {purchase.isReversed && (
            <div className="p-3 bg-rose-50 border border-rose-300 rounded text-rose-900 text-xs">
              <strong>Invoice Reversed:</strong> {purchase.reversalReason || 'Cancelled'} on {purchase.reversalDate}
            </div>
          )}

          {/* Footer Signatures */}
          <div className="pt-10 grid grid-cols-2 gap-8 text-xs border-t border-slate-200">
            <div className="text-center">
              <div className="border-t border-slate-400 pt-1.5 mx-auto max-w-[160px] font-bold text-slate-700">
                Store In-Charge
              </div>
            </div>
            <div className="text-center">
              <div className="border-t border-slate-400 pt-1.5 mx-auto max-w-[160px] font-bold text-slate-700">
                Authorized Verification
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
