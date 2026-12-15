import React, { useState } from 'react';
import { Modal } from '../common/Modal';
import { AdjustmentType } from '../../types';
import { useApp } from '../../context/AppContext';

interface AdjustmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultDealerId?: string;
}

export const AdjustmentModal: React.FC<AdjustmentModalProps> = ({
  isOpen,
  onClose,
  defaultDealerId,
}) => {
  const { data, addAdjustment } = useApp();

  const [dealerId, setDealerId] = useState<string>(defaultDealerId || (data.dealers[0]?.id ?? ''));
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [type, setType] = useState<AdjustmentType>('CREDIT_NOTE');
  const [amount, setAmount] = useState<string>('');
  const [referenceNumber, setReferenceNumber] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Sync default dealer
  React.useEffect(() => {
    if (defaultDealerId) {
      setDealerId(defaultDealerId);
    } else if (data.dealers.length > 0 && !dealerId) {
      setDealerId(data.dealers[0].id);
    }
  }, [defaultDealerId, data.dealers, dealerId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!dealerId) {
      setErrorMessage('Please select a dealer.');
      return;
    }

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMessage('Please enter a valid positive adjustment amount.');
      return;
    }

    if (!reason.trim()) {
      setErrorMessage('Please provide a reason (e.g. goods return, transit damage, price difference).');
      return;
    }

    const res = addAdjustment({
      dealerId,
      date,
      type,
      amount: parsedAmount,
      referenceNumber: referenceNumber.trim(),
      reason: reason.trim(),
    });

    if (!res.success) {
      setErrorMessage(res.error || 'Failed to record adjustment.');
      return;
    }

    // Reset and close
    setAmount('');
    setReferenceNumber('');
    setReason('');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Record Ledger Adjustment / Debit-Credit Note"
      subtitle="Account for goods returns, rate differences, supplier discounts, or debit/credit notes."
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMessage && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs font-semibold">
            {errorMessage}
          </div>
        )}

        {/* Dealer selection */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
            Dealer / Supplier <span className="text-rose-500">*</span>
          </label>
          <select
            value={dealerId}
            onChange={e => setDealerId(e.target.value)}
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
          >
            {data.dealers.map(d => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.id})
              </option>
            ))}
          </select>
        </div>

        {/* Adjustment Type */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
            Adjustment Type <span className="text-rose-500">*</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setType('CREDIT_NOTE')}
              className={`p-3 rounded-lg border text-left transition-all ${
                type === 'CREDIT_NOTE'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-600'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <div className="font-bold text-xs">Credit Note (Reduces Debt)</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Purchase return, supplier discount, price rebate
              </div>
            </button>

            <button
              type="button"
              onClick={() => setType('DEBIT_NOTE')}
              className={`p-3 rounded-lg border text-left transition-all ${
                type === 'DEBIT_NOTE'
                  ? 'border-rose-600 bg-rose-50 text-rose-950 ring-1 ring-rose-600'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <div className="font-bold text-xs">Debit Note (Increases Debt)</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Extra freight charge, penalty, price increase
              </div>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Date */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Adjustment Date <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={e => setDate(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            />
          </div>

          {/* Amount */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Amount (₹) <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              min="0.01"
              step="any"
              required
              value={amount}
              onChange={e => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        {/* Reference Number */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
            Supplier Note # / Ref Number
          </label>
          <input
            type="text"
            value={referenceNumber}
            onChange={e => setReferenceNumber(e.target.value)}
            placeholder="e.g. CN-2026-904, RETURN-OCT"
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
          />
        </div>

        {/* Reason */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
            Reason / Audit Remarks <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={2}
            required
            value={reason}
            onChange={e => setReason(e.target.value)}
            placeholder="e.g. 2 pieces induction cooktop transit damage returned per gate pass"
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
          />
        </div>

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
            Save Adjustment
          </button>
        </div>
      </form>
    </Modal>
  );
};
