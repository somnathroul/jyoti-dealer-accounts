import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Trash2, AlertTriangle, Calculator, Calendar } from 'lucide-react';
import { Modal } from '../common/Modal';
import { PurchaseItem } from '../../types';
import { useApp } from '../../context/AppContext';
import { formatINR, roundCurrency, addCurrency } from '../../utils/currency';

interface PurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultDealerId?: string;
}

export const PurchaseModal: React.FC<PurchaseModalProps> = ({
  isOpen,
  onClose,
  defaultDealerId,
}) => {
  const { data, addPurchase, checkDuplicateInvoiceNumber } = useApp();

  const [dealerId, setDealerId] = useState<string>('');
  const [purchaseDate, setPurchaseDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [discount, setDiscount] = useState<string>('0');
  const [taxRate, setTaxRate] = useState<number>(18); // Default 18% GST for kitchen appliances
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Line items
  const [items, setItems] = useState<PurchaseItem[]>([
    { id: 'item-1', description: '', quantity: 1, unitPrice: 0, amount: 0 },
  ]);

  // Selected dealer object
  const selectedDealer = useMemo(() => {
    return data.dealers.find(d => d.id === dealerId);
  }, [data.dealers, dealerId]);

  // Initialize or reset when modal opens
  useEffect(() => {
    if (isOpen) {
      const initialDealerId = defaultDealerId || (data.dealers[0]?.id ?? '');
      setDealerId(initialDealerId);
      const today = new Date().toISOString().split('T')[0];
      setPurchaseDate(today);
      setSupplierInvoiceNumber('');
      setNotes('');
      setDiscount('0');
      setTaxRate(18);
      setItems([{ id: 'item-1', description: '', quantity: 1, unitPrice: 0, amount: 0 }]);
      setErrorMessage(null);

      // Auto compute initial due date based on dealer payment terms
      const dealer = data.dealers.find(d => d.id === initialDealerId);
      const creditDays = dealer?.paymentTermsDays || data.settings.defaultCreditPeriodDays || 30;
      const targetDue = new Date(Date.now() + creditDays * 24 * 60 * 60 * 1000)
        .toISOString()
        .split('T')[0];
      setDueDate(targetDue);
    }
  }, [isOpen, defaultDealerId, data.dealers, data.settings.defaultCreditPeriodDays]);

  // Recalculate due date when dealer changes or purchase date changes
  const handleDealerChange = (newDealerId: string) => {
    setDealerId(newDealerId);
    const d = data.dealers.find(x => x.id === newDealerId);
    if (d && purchaseDate) {
      const pDate = new Date(purchaseDate);
      const due = new Date(pDate.getTime() + (d.paymentTermsDays || 30) * 24 * 60 * 60 * 1000);
      setDueDate(due.toISOString().split('T')[0]);
    }
  };

  const handlePurchaseDateChange = (newDate: string) => {
    setPurchaseDate(newDate);
    if (selectedDealer && newDate) {
      const pDate = new Date(newDate);
      const due = new Date(
        pDate.getTime() + (selectedDealer.paymentTermsDays || 30) * 24 * 60 * 60 * 1000
      );
      setDueDate(due.toISOString().split('T')[0]);
    }
  };

  // Check duplicate invoice warning
  const isDuplicateInvoice = useMemo(() => {
    if (!dealerId || !supplierInvoiceNumber.trim()) return false;
    return checkDuplicateInvoiceNumber(dealerId, supplierInvoiceNumber.trim());
  }, [dealerId, supplierInvoiceNumber, checkDuplicateInvoiceNumber]);

  // Item row operations
  const handleItemChange = (
    index: number,
    field: keyof PurchaseItem,
    val: string | number
  ) => {
    const next = [...items];
    const current = { ...next[index] };

    if (field === 'description') {
      current.description = String(val);
    } else if (field === 'quantity') {
      current.quantity = Math.max(0, parseFloat(String(val)) || 0);
      current.amount = roundCurrency(current.quantity * current.unitPrice);
    } else if (field === 'unitPrice') {
      current.unitPrice = Math.max(0, parseFloat(String(val)) || 0);
      current.amount = roundCurrency(current.quantity * current.unitPrice);
    }

    next[index] = current;
    setItems(next);
  };

  const handleAddItem = () => {
    setItems([
      ...items,
      {
        id: `item-${Date.now()}-${items.length + 1}`,
        description: '',
        quantity: 1,
        unitPrice: 0,
        amount: 0,
      },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, idx) => idx !== index));
  };

  // Calculations: Subtotal, Discount, Tax, Final Amount
  const subtotal = useMemo(() => {
    return items.reduce((acc, it) => acc + (it.amount || 0), 0);
  }, [items]);

  const parsedDiscount = useMemo(() => {
    const d = parseFloat(discount);
    return isNaN(d) || d < 0 ? 0 : d;
  }, [discount]);

  const taxableAmount = useMemo(() => {
    return Math.max(0, roundCurrency(subtotal - parsedDiscount));
  }, [subtotal, parsedDiscount]);

  const taxAmount = useMemo(() => {
    return roundCurrency((taxableAmount * taxRate) / 100);
  }, [taxableAmount, taxRate]);

  const finalAmount = useMemo(() => {
    return roundCurrency(taxableAmount + taxAmount);
  }, [taxableAmount, taxAmount]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!dealerId) {
      setErrorMessage('Please select a dealer.');
      return;
    }

    if (!supplierInvoiceNumber.trim()) {
      setErrorMessage('Supplier Invoice Number is required for tax and ledger audit.');
      return;
    }

    if (finalAmount <= 0) {
      setErrorMessage('Invoice total must be greater than zero. Please enter item quantities and prices.');
      return;
    }

    // Filter valid items
    const validItems = items.filter(it => it.quantity > 0 && it.unitPrice > 0);
    if (validItems.length === 0) {
      setErrorMessage('Please enter at least one item with valid quantity and price.');
      return;
    }

    const res = addPurchase({
      dealerId,
      purchaseDate,
      supplierInvoiceNumber: supplierInvoiceNumber.trim(),
      items: validItems,
      subtotal: roundCurrency(subtotal),
      discount: roundCurrency(parsedDiscount),
      taxRate,
      taxAmount: roundCurrency(taxAmount),
      finalAmount: roundCurrency(finalAmount),
      dueDate: dueDate || purchaseDate,
      notes: notes.trim(),
    });

    if (!res.success) {
      setErrorMessage(res.error || 'Failed to record purchase invoice.');
      return;
    }

    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Record Inward Purchase Bill"
      subtitle="Enter goods received from supplier, line items, and invoice breakdown."
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMessage && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs font-semibold">
            {errorMessage}
          </div>
        )}

        {/* Top details: Dealer & Dates */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Dealer Selector */}
          <div className="sm:col-span-1">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Supplier / Dealer <span className="text-rose-500">*</span>
            </label>
            <select
              value={dealerId}
              onChange={e => handleDealerChange(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            >
              {data.dealers.map(d => (
                <option key={d.id} value={d.id}>
                  {d.name} {!d.isActive ? '(Inactive)' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Purchase Date */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Bill Date <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              required
              value={purchaseDate}
              onChange={e => handlePurchaseDateChange(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            />
          </div>

          {/* Supplier Invoice Number */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Supplier Inv # <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={supplierInvoiceNumber}
              onChange={e => setSupplierInvoiceNumber(e.target.value)}
              placeholder="e.g. INV-9821, BL/2026/04"
              className={`w-full px-3 py-2 text-sm bg-white border rounded-lg focus:outline-hidden focus:ring-2 ${
                isDuplicateInvoice
                  ? 'border-amber-400 bg-amber-50/50 focus:ring-amber-500'
                  : 'border-slate-300 focus:ring-slate-900'
              }`}
            />
          </div>
        </div>

        {/* Duplicate invoice warning */}
        {isDuplicateInvoice && (
          <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-lg flex items-center gap-2 text-amber-800 text-xs font-semibold">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Warning: Invoice #{supplierInvoiceNumber} already exists for this dealer. Double-check to avoid duplicate entries.
            </span>
          </div>
        )}

        {/* Line Items Table */}
        <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/50">
          <div className="px-4 py-2.5 bg-slate-100/80 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Itemized Stock Breakdown
            </span>
            <button
              type="button"
              onClick={handleAddItem}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-slate-800 bg-white hover:bg-slate-200 border border-slate-300 rounded-md shadow-2xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Item
            </button>
          </div>

          <div className="p-3 space-y-2">
            <div className="hidden sm:grid grid-cols-12 gap-2 text-[11px] font-bold text-slate-500 uppercase px-1">
              <span className="col-span-6">Description</span>
              <span className="col-span-2 text-right">Qty</span>
              <span className="col-span-2 text-right">Rate (₹)</span>
              <span className="col-span-2 text-right">Amount (₹)</span>
            </div>

            {items.map((item, idx) => (
              <div key={item.id} className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-slate-200">
                <div className="col-span-12 sm:col-span-6">
                  <input
                    type="text"
                    value={item.description}
                    onChange={e => handleItemChange(idx, 'description', e.target.value)}
                    placeholder="e.g. Prestige Deluxe Cooker 5L, Glass Stove 3 Burner"
                    className="w-full px-2.5 py-1 text-xs bg-slate-50/50 border border-slate-200 rounded focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-slate-800"
                  />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <input
                    type="number"
                    min="1"
                    value={item.quantity}
                    onChange={e => handleItemChange(idx, 'quantity', e.target.value)}
                    placeholder="Qty"
                    className="w-full px-2.5 py-1 text-xs text-right font-mono bg-slate-50/50 border border-slate-200 rounded focus:bg-white focus:outline-hidden"
                  />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={item.unitPrice}
                    onChange={e => handleItemChange(idx, 'unitPrice', e.target.value)}
                    placeholder="Rate"
                    className="w-full px-2.5 py-1 text-xs text-right font-mono bg-slate-50/50 border border-slate-200 rounded focus:bg-white focus:outline-hidden"
                  />
                </div>
                <div className="col-span-4 sm:col-span-2 flex items-center justify-end gap-1.5">
                  <span className="font-mono font-bold text-xs text-slate-800">
                    {formatINR(item.amount, { showSymbol: false })}
                  </span>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                      title="Remove row"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Calculation summary & Tax inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          {/* Due date and notes */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Payment Due Date
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={e => setDueDate(e.target.value)}
                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
              />
              <p className="text-[11px] text-slate-400 mt-0.5">
                Calculated from credit terms ({selectedDealer?.paymentTermsDays || 30} days)
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Notes / Transport Details
              </label>
              <input
                type="text"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="e.g. Transport via VRL Logistics, LR # 8829"
                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>

          {/* Financial Totals calculation */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
            <div className="flex justify-between items-center text-slate-600">
              <span>Items Subtotal:</span>
              <span className="font-mono font-bold text-slate-800">{formatINR(subtotal)}</span>
            </div>

            <div className="flex justify-between items-center text-slate-600">
              <span>Discount Allowed (₹):</span>
              <input
                type="number"
                min="0"
                step="any"
                value={discount}
                onChange={e => setDiscount(e.target.value)}
                className="w-24 px-2 py-0.5 text-right font-mono bg-white border border-slate-300 rounded text-xs"
              />
            </div>

            <div className="flex justify-between items-center text-slate-600">
              <span>GST / Tax Rate:</span>
              <select
                value={taxRate}
                onChange={e => setTaxRate(Number(e.target.value))}
                className="w-24 px-2 py-0.5 text-right font-mono bg-white border border-slate-300 rounded text-xs"
              >
                <option value={0}>0% (Exempt)</option>
                <option value={5}>5% GST</option>
                <option value={12}>12% GST</option>
                <option value={18}>18% GST</option>
                <option value={28}>28% GST</option>
              </select>
            </div>

            <div className="flex justify-between items-center text-slate-600">
              <span>Tax Amount:</span>
              <span className="font-mono text-slate-700">{formatINR(taxAmount)}</span>
            </div>

            <div className="pt-2 border-t border-slate-200 flex justify-between items-center text-sm font-extrabold text-slate-900">
              <span className="uppercase tracking-wider">Final Invoice Total:</span>
              <span className="font-mono text-base text-slate-950 font-black">{formatINR(finalAmount)}</span>
            </div>
          </div>
        </div>

        {/* Form buttons */}
        <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-5 py-2 text-xs sm:text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-xs transition-colors"
          >
            Save Purchase Bill ({formatINR(finalAmount)})
          </button>
        </div>
      </form>
    </Modal>
  );
};
