import React, { useState, useEffect } from 'react';
import { Modal } from '../common/Modal';
import { Dealer, BalanceType } from '../../types';
import { useApp } from '../../context/AppContext';

interface DealerModalProps {
  isOpen: boolean;
  onClose: () => void;
  dealerToEdit?: Dealer | null;
}

export const DealerModal: React.FC<DealerModalProps> = ({
  isOpen,
  onClose,
  dealerToEdit,
}) => {
  const { addDealer, updateDealer, data } = useApp();

  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [openingBalance, setOpeningBalance] = useState<string>('0');
  const [openingBalanceType, setOpeningBalanceType] = useState<BalanceType>('PAYABLE');
  const [paymentTermsDays, setPaymentTermsDays] = useState<number>(30);
  const [notes, setNotes] = useState('');
  const [isActive, setIsActive] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (dealerToEdit) {
      setName(dealerToEdit.name);
      setContactPerson(dealerToEdit.contactPerson || '');
      setPhone(dealerToEdit.phone || '');
      setEmail(dealerToEdit.email || '');
      setAddress(dealerToEdit.address || '');
      setGstin(dealerToEdit.gstin || '');
      setOpeningBalance(String(dealerToEdit.openingBalance));
      setOpeningBalanceType(dealerToEdit.openingBalanceType);
      setPaymentTermsDays(dealerToEdit.paymentTermsDays || 30);
      setNotes(dealerToEdit.notes || '');
      setIsActive(dealerToEdit.isActive);
    } else {
      setName('');
      setContactPerson('');
      setPhone('');
      setEmail('');
      setAddress('');
      setGstin('');
      setOpeningBalance('0');
      setOpeningBalanceType('PAYABLE');
      setPaymentTermsDays(data.settings.defaultCreditPeriodDays || 30);
      setNotes('');
      setIsActive(true);
    }
    setErrorMessage(null);
  }, [dealerToEdit, isOpen, data.settings.defaultCreditPeriodDays]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage('Dealer / Company Name is required.');
      return;
    }

    const parsedBalance = parseFloat(openingBalance);
    if (isNaN(parsedBalance) || parsedBalance < 0) {
      setErrorMessage('Opening balance must be a valid non-negative number.');
      return;
    }

    if (dealerToEdit) {
      const res = updateDealer(dealerToEdit.id, {
        name: name.trim(),
        contactPerson: contactPerson.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        gstin: gstin.trim().toUpperCase(),
        openingBalance: parsedBalance,
        openingBalanceType,
        paymentTermsDays: Number(paymentTermsDays) || 30,
        notes: notes.trim(),
        isActive,
      });

      if (!res.success) {
        setErrorMessage(res.error || 'Failed to update dealer.');
        return;
      }
    } else {
      const res = addDealer({
        name: name.trim(),
        contactPerson: contactPerson.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        gstin: gstin.trim().toUpperCase(),
        openingBalance: parsedBalance,
        openingBalanceType,
        paymentTermsDays: Number(paymentTermsDays) || 30,
        notes: notes.trim(),
        isActive: true,
      });

      if (!res.success) {
        setErrorMessage(res.error || 'Failed to add dealer.');
        return;
      }
    }

    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={dealerToEdit ? `Edit Dealer: ${dealerToEdit.name}` : 'Register New Dealer / Supplier'}
      subtitle={dealerToEdit ? `ID: ${dealerToEdit.id}` : 'Fill in supplier details, GSTIN, and credit terms.'}
      maxWidth="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMessage && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs font-semibold">
            {errorMessage}
          </div>
        )}

        {/* Dealer Name */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
            Dealer / Supplier Name <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="e.g. Prestige Kitchenware Ltd, Hawkins Cookers Depot"
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Contact Person */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Contact Person
            </label>
            <input
              type="text"
              value={contactPerson}
              onChange={e => setContactPerson(e.target.value)}
              placeholder="e.g. Rajesh Sharma (Area Manager)"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            />
          </div>

          {/* Phone */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Phone Number
            </label>
            <input
              type="text"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              placeholder="e.g. +91 98765 43210"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Email */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="accounts@supplier.com"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            />
          </div>

          {/* GSTIN */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              GSTIN (Optional)
            </label>
            <input
              type="text"
              value={gstin}
              onChange={e => setGstin(e.target.value.toUpperCase())}
              placeholder="e.g. 21AABCJ1234F1Z5"
              maxLength={15}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg uppercase font-mono focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        {/* Address */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
            Supplier Billing Address
          </label>
          <textarea
            rows={2}
            value={address}
            onChange={e => setAddress(e.target.value)}
            placeholder="Warehouse / Depot / Factory Address"
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
          />
        </div>

        {/* Financial Terms */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
          <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            Financial Terms &amp; Opening Balance
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Opening Balance */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Opening Balance (₹)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={openingBalance}
                onChange={e => setOpeningBalance(e.target.value)}
                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg font-mono focus:outline-hidden focus:ring-2 focus:ring-slate-900"
              />
            </div>

            {/* Balance Type */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Balance Nature
              </label>
              <select
                value={openingBalanceType}
                onChange={e => setOpeningBalanceType(e.target.value as BalanceType)}
                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
              >
                <option value="PAYABLE">Amount Owed to Dealer (Payable)</option>
                <option value="ADVANCE">Advance / Credit with Dealer</option>
              </select>
            </div>

            {/* Payment Terms Days */}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Credit Period (Days)
              </label>
              <input
                type="number"
                min="0"
                max="365"
                value={paymentTermsDays}
                onChange={e => setPaymentTermsDays(parseInt(e.target.value) || 0)}
                className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>

          <p className="text-[11px] text-slate-500 italic">
            Note: "Payable" represents prior debt owed to this dealer. "Advance" represents surplus credit or deposit already paid to them.
          </p>
        </div>

        {/* Notes */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
            Internal Notes / Product Speciality
          </label>
          <input
            type="text"
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="e.g. Authorized distributor for mixer grinders, delivers every Tuesday"
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
          />
        </div>

        {/* Active status toggle for existing dealer */}
        {dealerToEdit && (
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="isActiveCheck"
              checked={isActive}
              onChange={e => setIsActive(e.target.checked)}
              className="w-4 h-4 text-slate-900 rounded border-slate-300"
            />
            <label htmlFor="isActiveCheck" className="text-xs font-medium text-slate-700 cursor-pointer">
              Active Dealer (Available for recording new purchases and payments)
            </label>
          </div>
        )}

        {/* Actions */}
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
            {dealerToEdit ? 'Save Changes' : 'Register Dealer'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
