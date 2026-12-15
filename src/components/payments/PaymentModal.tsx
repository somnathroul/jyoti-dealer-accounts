import React, { useState, useEffect, useMemo } from 'react';
import { CreditCard, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';
import { Modal } from '../common/Modal';
import { PaymentMethod, PaymentAllocation } from '../../types';
import { useApp } from '../../context/AppContext';
import { formatINR, roundCurrency, toPaise, fromPaise } from '../../utils/currency';
import { calculateDealerSummary, getInvoicesWithStatus } from '../../utils/calculations';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultDealerId?: string;
  defaultPurchaseId?: string;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  defaultDealerId,
  defaultPurchaseId,
}) => {
  const { data, addPayment } = useApp();

  const [dealerId, setDealerId] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [amount, setAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Bank Transfer');
  const [referenceNumber, setReferenceNumber] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [allocationMode, setAllocationMode] = useState<'AUTO' | 'MANUAL'>('AUTO');
  const [manualAllocations, setManualAllocations] = useState<Record<string, string>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Initialize dealer
  useEffect(() => {
    if (isOpen) {
      const initialDealerId = defaultDealerId || (data.dealers[0]?.id ?? '');
      setDealerId(initialDealerId);
      setPaymentDate(new Date().toISOString().split('T')[0]);
      setAmount('');
      setPaymentMethod('Bank Transfer');
      setReferenceNumber('');
      setNotes('');
      setAllocationMode('AUTO');
      setManualAllocations({});
      setErrorMessage(null);

      // If a specific purchase is requested, pre-fill its remaining amount
      if (defaultPurchaseId && initialDealerId) {
        const dealer = data.dealers.find(d => d.id === initialDealerId);
        if (dealer) {
          const invoices = getInvoicesWithStatus(dealer, data.purchases, data.payments);
          const targetInv = invoices.find(i => i.id === defaultPurchaseId);
          if (targetInv && targetInv.remainingAmount > 0) {
            setAmount(String(targetInv.remainingAmount));
            setManualAllocations({ [targetInv.id]: String(targetInv.remainingAmount) });
            setAllocationMode('MANUAL');
          }
        }
      }
    }
  }, [isOpen, defaultDealerId, defaultPurchaseId, data.dealers, data.purchases, data.payments]);

  const selectedDealer = useMemo(() => {
    return data.dealers.find(d => d.id === dealerId);
  }, [data.dealers, dealerId]);

  // Current balance summary for this dealer
  const dealerSummary = useMemo(() => {
    if (!selectedDealer) return null;
    return calculateDealerSummary(selectedDealer, data.purchases, data.payments, data.adjustments);
  }, [selectedDealer, data]);

  // Unpaid or partially paid bills for this dealer
  const unpaidInvoices = useMemo(() => {
    if (!selectedDealer) return [];
    const list = getInvoicesWithStatus(selectedDealer, data.purchases, data.payments);
    return list.filter(i => !i.isReversed && i.remainingAmount > 0);
  }, [selectedDealer, data]);

  const parsedAmount = useMemo(() => {
    const val = parseFloat(amount);
    return isNaN(val) || val < 0 ? 0 : roundCurrency(val);
  }, [amount]);

  // Forecast remaining balance or advance after this payment
  const projectedBalance = useMemo(() => {
    if (!dealerSummary) return null;
    const currentPayablePaise = toPaise(dealerSummary.payableAmount);
    const currentAdvancePaise = toPaise(dealerSummary.advanceAmount);
    const paymentPaise = toPaise(parsedAmount);

    // If currently we owe money:
    if (currentPayablePaise > 0) {
      if (paymentPaise <= currentPayablePaise) {
        const remainingPayable = fromPaise(currentPayablePaise - paymentPaise);
        return { type: 'PAYABLE' as const, amount: remainingPayable };
      } else {
        const surplusAdvance = fromPaise(paymentPaise - currentPayablePaise);
        return { type: 'ADVANCE' as const, amount: surplusAdvance };
      }
    } else {
      // Already had advance, this adds to advance
      const totalAdvance = fromPaise(currentAdvancePaise + paymentPaise);
      return { type: 'ADVANCE' as const, amount: totalAdvance };
    }
  }, [dealerSummary, parsedAmount]);

  const handleManualAllocationChange = (purchaseId: string, val: string) => {
    setManualAllocations(prev => ({
      ...prev,
      [purchaseId]: val,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!dealerId) {
      setErrorMessage('Please select a dealer.');
      return;
    }

    if (parsedAmount <= 0) {
      setErrorMessage('Please enter a valid payment amount greater than zero.');
      return;
    }

    // Determine allocations
    const finalAllocations: PaymentAllocation[] = [];

    if (allocationMode === 'MANUAL') {
      let manualSum = 0;
      for (const [purId, allocStr] of Object.entries(manualAllocations)) {
        const allocNum = parseFloat(allocStr);
        if (!isNaN(allocNum) && allocNum > 0) {
          const inv = unpaidInvoices.find(i => i.id === purId);
          if (inv && allocNum > inv.remainingAmount) {
            setErrorMessage(`Allocated amount for ${inv.supplierInvoiceNumber || inv.id} exceeds remaining balance of ${formatINR(inv.remainingAmount)}.`);
            return;
          }
          finalAllocations.push({ purchaseId: purId, amount: roundCurrency(allocNum) });
          manualSum += allocNum;
        }
      }

      if (manualSum > parsedAmount) {
        setErrorMessage(`Sum of manual allocations (${formatINR(manualSum)}) exceeds total payment amount (${formatINR(parsedAmount)}).`);
        return;
      }
    } else {
      // Auto allocation to oldest bills
      let remainingToAllocatePaise = toPaise(parsedAmount);
      const sorted = [...unpaidInvoices].sort(
        (a, b) => new Date(a.purchaseDate).getTime() - new Date(b.purchaseDate).getTime()
      );

      for (const inv of sorted) {
        if (remainingToAllocatePaise <= 0) break;
        const invRemainPaise = toPaise(inv.remainingAmount);
        const allocPaise = Math.min(invRemainPaise, remainingToAllocatePaise);
        if (allocPaise > 0) {
          finalAllocations.push({
            purchaseId: inv.id,
            amount: fromPaise(allocPaise),
          });
          remainingToAllocatePaise -= allocPaise;
        }
      }
    }

    const res = addPayment({
      dealerId,
      paymentDate,
      amount: parsedAmount,
      paymentMethod,
      referenceNumber: referenceNumber.trim(),
      notes: notes.trim(),
      allocations: finalAllocations,
    });

    if (!res.success) {
      setErrorMessage(res.error || 'Failed to record payment.');
      return;
    }

    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Record Supplier Payment"
      subtitle="Disburse funds via Bank Transfer, UPI, Cheque, or Cash against inward bills."
      maxWidth="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMessage && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs font-semibold">
            {errorMessage}
          </div>
        )}

        {/* Dealer Selection & Current Balance Card */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Select Supplier / Dealer <span className="text-rose-500">*</span>
            </label>
            <select
              value={dealerId}
              onChange={e => setDealerId(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            >
              {data.dealers.map(d => (
                <option key={d.id} value={d.id}>
                  {d.name} {!d.isActive ? '(Inactive)' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Current balance display */}
          {dealerSummary && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Current Ledger Balance
              </span>
              <div className="flex items-center justify-between mt-1">
                {dealerSummary.payableAmount > 0 ? (
                  <div>
                    <span className="text-base font-extrabold text-rose-700 font-mono">
                      {formatINR(dealerSummary.payableAmount)}
                    </span>
                    <span className="text-xs text-rose-600 font-medium ml-1.5">(You owe dealer)</span>
                  </div>
                ) : dealerSummary.advanceAmount > 0 ? (
                  <div>
                    <span className="text-base font-extrabold text-emerald-700 font-mono">
                      {formatINR(dealerSummary.advanceAmount)}
                    </span>
                    <span className="text-xs text-emerald-600 font-medium ml-1.5">(Advance Credit)</span>
                  </div>
                ) : (
                  <span className="text-sm font-semibold text-slate-500">All Bills Settled (₹0.00)</span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Payment Amount & Payment Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Payment Amount (₹) <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              min="0.01"
              step="any"
              required
              value={amount}
              onChange={e => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full px-3.5 py-2 text-base font-bold font-mono bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Payment Date <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              required
              value={paymentDate}
              onChange={e => setPaymentDate(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        {/* Payment Method & Reference */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Payment Method <span className="text-rose-500">*</span>
            </label>
            <select
              value={paymentMethod}
              onChange={e => setPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            >
              <option value="Bank Transfer">Bank Transfer (NEFT / RTGS / IMPS)</option>
              <option value="UPI">UPI (Google Pay, PhonePe, Paytm)</option>
              <option value="Cheque">Cheque / Demand Draft</option>
              <option value="Cash">Cash at Counter</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Transaction / Ref # / Cheque #
            </label>
            <input
              type="text"
              value={referenceNumber}
              onChange={e => setReferenceNumber(e.target.value)}
              placeholder="e.g. UTR # 42091884, CHQ-001928"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        {/* Allocation Mode: Auto vs Manual */}
        {unpaidInvoices.length > 0 && (
          <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/60 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Invoice Settlement Allocation
              </span>
              <div className="flex items-center gap-1 bg-white p-0.5 rounded border border-slate-200 text-xs">
                <button
                  type="button"
                  onClick={() => setAllocationMode('AUTO')}
                  className={`px-2 py-0.5 rounded font-medium transition-colors ${
                    allocationMode === 'AUTO'
                      ? 'bg-slate-900 text-white font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Auto (Oldest First)
                </button>
                <button
                  type="button"
                  onClick={() => setAllocationMode('MANUAL')}
                  className={`px-2 py-0.5 rounded font-medium transition-colors ${
                    allocationMode === 'MANUAL'
                      ? 'bg-slate-900 text-white font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Specific Invoices
                </button>
              </div>
            </div>

            {allocationMode === 'MANUAL' && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto pt-2 border-t border-slate-200">
                {unpaidInvoices.map(inv => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between text-xs bg-white p-2 rounded border border-slate-200"
                  >
                    <div>
                      <span className="font-bold text-slate-800 block">
                        Inv #{inv.supplierInvoiceNumber || inv.id} ({inv.purchaseDate})
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Total: {formatINR(inv.finalAmount)} | Remaining: <strong className="text-rose-700">{formatINR(inv.remainingAmount)}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-500 text-xs">Allocate ₹</span>
                      <input
                        type="number"
                        min="0"
                        max={inv.remainingAmount}
                        step="any"
                        placeholder="0.00"
                        value={manualAllocations[inv.id] || ''}
                        onChange={e => handleManualAllocationChange(inv.id, e.target.value)}
                        className="w-24 px-2 py-1 text-right font-mono text-xs border border-slate-300 rounded"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Projected balance preview */}
        {projectedBalance && parsedAmount > 0 && (
          <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs flex items-center justify-between">
            <span className="text-blue-900 font-medium">Balance After Payment:</span>
            <div className="text-right">
              {projectedBalance.type === 'PAYABLE' ? (
                <span className="font-bold font-mono text-rose-700">
                  {formatINR(projectedBalance.amount)} (Remaining Payable)
                </span>
              ) : (
                <span className="font-bold font-mono text-emerald-700">
                  {formatINR(projectedBalance.amount)} (Advance / Credit Balance)
                </span>
              )}
            </div>
          </div>
        )}

        {/* Notes */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
            Payment Notes / Remarks
          </label>
          <input
            type="text"
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="e.g. Paid online from SBI Current A/c towards October consignments"
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
          />
        </div>

        {/* Submit */}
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
            className="px-5 py-2 text-xs sm:text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors"
          >
            Confirm &amp; Record Payment ({formatINR(parsedAmount)})
          </button>
        </div>
      </form>
    </Modal>
  );
};
