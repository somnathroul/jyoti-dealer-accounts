import React, { useState, useMemo } from 'react';
import {
  Search,
  Filter,
  Plus,
  Phone,
  Mail,
  ChevronRight,
  Power,
  Edit2,
  FileSpreadsheet,
  Users,
  CreditCard,
  Receipt,
  LayoutGrid,
  Table as TableIcon,
  ArrowUpDown,
  Calendar
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Dealer } from '../../types';
import { formatINR } from '../../utils/currency';
import { DealerModal } from './DealerModal';
import { DealerDetailView } from './DealerDetailView';
import { getInitials, getAvatarColor } from '../../utils/avatar';

interface DealersViewProps {
  onOpenAddDealer: () => void;
  onOpenNewPurchase: (dealerId?: string) => void;
  onOpenNewPayment: (dealerId?: string) => void;
}

export const DealersView: React.FC<DealersViewProps> = ({
  onOpenAddDealer,
  onOpenNewPurchase,
  onOpenNewPayment,
}) => {
  const {
    data,
    selectedDealerId,
    setSelectedDealerId,
    dealerSummaries,
    toggleDealerActive,
  } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | 'ACTIVE' | 'INACTIVE' | 'PAYABLE' | 'ADVANCE'>('ALL');
  const [sortBy, setSortBy] = useState<'NAME' | 'PAYABLE_DESC' | 'ADVANCE_DESC' | 'PURCHASES_DESC'>('PAYABLE_DESC');
  const [viewMode, setViewMode] = useState<'TABLE' | 'GRID'>('TABLE');
  const [dealerToEdit, setDealerToEdit] = useState<Dealer | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // If a specific dealer is selected, render their detailed account page!
  if (selectedDealerId) {
    return (
      <DealerDetailView
        dealerId={selectedDealerId}
        onBack={() => setSelectedDealerId(null)}
        onEditDealer={d => {
          setDealerToEdit(d);
          setIsEditModalOpen(true);
        }}
        onOpenNewPurchase={dId => onOpenNewPurchase(dId)}
        onOpenNewPayment={dId => onOpenNewPayment(dId)}
      />
    );
  }

  // Count summaries
  const counts = useMemo(() => {
    let total = data.dealers.length;
    let active = 0;
    let withDebt = 0;
    let withAdvance = 0;

    data.dealers.forEach(d => {
      if (d.isActive) active++;
      const s = dealerSummaries.find(x => x.dealerId === d.id);
      if (s) {
        if (s.payableAmount > 0) withDebt++;
        if (s.advanceAmount > 0) withAdvance++;
      }
    });

    return { total, active, withDebt, withAdvance };
  }, [data.dealers, dealerSummaries]);

  // Last transaction date lookup map
  const lastTxMap = useMemo(() => {
    const map: Record<string, string> = {};

    data.purchases.forEach(p => {
      if (!map[p.dealerId] || p.purchaseDate > map[p.dealerId]) {
        map[p.dealerId] = p.purchaseDate;
      }
    });

    data.payments.forEach(pay => {
      if (!map[pay.dealerId] || pay.paymentDate > map[pay.dealerId]) {
        map[pay.dealerId] = pay.paymentDate;
      }
    });

    return map;
  }, [data.purchases, data.payments]);

  // Combine dealers with their balance summaries
  const filteredDealers = useMemo(() => {
    return data.dealers
      .map(dealer => {
        const summary = dealerSummaries.find(s => s.dealerId === dealer.id);
        const lastTx = lastTxMap[dealer.id] || null;
        return { dealer, summary, lastTx };
      })
      .filter(({ dealer, summary }) => {
        // Search
        const q = searchTerm.toLowerCase();
        const matchesSearch =
          dealer.name.toLowerCase().includes(q) ||
          dealer.id.toLowerCase().includes(q) ||
          (dealer.contactPerson && dealer.contactPerson.toLowerCase().includes(q)) ||
          (dealer.phone && dealer.phone.includes(q)) ||
          (dealer.gstin && dealer.gstin.toLowerCase().includes(q));

        if (!matchesSearch) return false;

        // Filter
        if (filterType === 'ACTIVE') return dealer.isActive;
        if (filterType === 'INACTIVE') return !dealer.isActive;
        if (filterType === 'PAYABLE') return (summary?.payableAmount || 0) > 0;
        if (filterType === 'ADVANCE') return (summary?.advanceAmount || 0) > 0;

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'NAME') {
          return a.dealer.name.localeCompare(b.dealer.name);
        }
        if (sortBy === 'PAYABLE_DESC') {
          return (b.summary?.payableAmount || 0) - (a.summary?.payableAmount || 0);
        }
        if (sortBy === 'ADVANCE_DESC') {
          return (b.summary?.advanceAmount || 0) - (a.summary?.advanceAmount || 0);
        }
        if (sortBy === 'PURCHASES_DESC') {
          return (b.summary?.totalPurchases || 0) - (a.summary?.totalPurchases || 0);
        }
        return 0;
      });
  }, [data.dealers, dealerSummaries, searchTerm, filterType, sortBy, lastTxMap]);

  const exportCSV = () => {
    const headers = [
      'Dealer ID',
      'Dealer Name',
      'Contact Person',
      'Phone',
      'Email',
      'GSTIN',
      'Status',
      'Opening Balance (INR)',
      'Opening Type',
      'Credit Period (Days)',
      'Total Purchases (INR)',
      'Total Payments (INR)',
      'Net Payable (INR)',
      'Advance Credit (INR)',
      'Last Transaction'
    ];

    const rows = filteredDealers.map(({ dealer, summary, lastTx }) => [
      dealer.id,
      `"${dealer.name.replace(/"/g, '""')}"`,
      `"${(dealer.contactPerson || '').replace(/"/g, '""')}"`,
      `"${(dealer.phone || '').replace(/"/g, '""')}"`,
      `"${(dealer.email || '').replace(/"/g, '""')}"`,
      `"${(dealer.gstin || '').replace(/"/g, '""')}"`,
      dealer.isActive ? 'Active' : 'Inactive',
      dealer.openingBalance,
      dealer.openingBalanceType,
      dealer.paymentTermsDays,
      summary?.totalPurchases || 0,
      summary?.totalPayments || 0,
      summary?.payableAmount || 0,
      summary?.advanceAmount || 0,
      lastTx || 'None'
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `JYOTI-Dealers-Directory-${new Date().toISOString().split('T')[0]}.csv`);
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
            Dealers &amp; Suppliers
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Manage your brand suppliers, contact details, payment terms, and individual ledgers.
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
            onClick={onOpenAddDealer}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4 text-amber-400" />
            Add New Dealer
          </button>
        </div>
      </div>

      {/* Dealer count summary pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Total Dealers
          </span>
          <span className="text-xl font-extrabold text-slate-900 font-mono tabular-nums mt-0.5 block">
            {counts.total}
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Active Accounts
          </span>
          <span className="text-xl font-extrabold text-emerald-700 font-mono tabular-nums mt-0.5 block">
            {counts.active}
          </span>
        </div>

        <div className="bg-white border border-rose-200 rounded-xl p-3 shadow-2xs">
          <span className="text-[11px] font-bold text-rose-700 uppercase tracking-wider block">
            With Debt (Payable)
          </span>
          <span className="text-xl font-extrabold text-rose-700 font-mono tabular-nums mt-0.5 block">
            {counts.withDebt}
          </span>
        </div>

        <div className="bg-white border border-emerald-200 rounded-xl p-3 shadow-2xs">
          <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider block">
            With Advance Credit
          </span>
          <span className="text-xl font-extrabold text-emerald-700 font-mono tabular-nums mt-0.5 block">
            {counts.withAdvance}
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Search by Dealer Name, Contact, Phone, or GSTIN..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-slate-900 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Status filter */}
          <select
            value={filterType}
            onChange={e => setFilterType(e.target.value as any)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-700 text-xs"
          >
            <option value="ALL">All Statuses ({data.dealers.length})</option>
            <option value="ACTIVE">Active Only</option>
            <option value="PAYABLE">Owed to Dealer (Payable)</option>
            <option value="ADVANCE">Advance Held (Credit)</option>
            <option value="INACTIVE">Inactive Dealers</option>
          </select>

          {/* Sort dropdown */}
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as any)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-700 text-xs"
          >
            <option value="PAYABLE_DESC">Sort: Highest Payable</option>
            <option value="ADVANCE_DESC">Sort: Highest Advance</option>
            <option value="PURCHASES_DESC">Sort: Total Purchases</option>
            <option value="NAME">Sort: Name (A-Z)</option>
          </select>

          {/* View Mode Toggle */}
          <div className="flex items-center border border-slate-200 rounded-lg p-0.5 bg-slate-50">
            <button
              onClick={() => setViewMode('TABLE')}
              className={`p-1.5 rounded-md transition-colors ${
                viewMode === 'TABLE' ? 'bg-white shadow-2xs text-slate-900' : 'text-slate-400 hover:text-slate-700'
              }`}
              title="Table View"
            >
              <TableIcon className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('GRID')}
              className={`p-1.5 rounded-md transition-colors ${
                viewMode === 'GRID' ? 'bg-white shadow-2xs text-slate-900' : 'text-slate-400 hover:text-slate-700'
              }`}
              title="Card Grid View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content: Table or Grid */}
      {filteredDealers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-400">
          <Users className="w-12 h-12 mx-auto mb-3 opacity-40" />
          <h3 className="text-base font-bold text-slate-700">No dealers found</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            {searchTerm || filterType !== 'ALL'
              ? 'Try modifying your search or filter criteria.'
              : 'Add your first supplier or brand dealer to start tracking accounts.'}
          </p>
          <button
            onClick={onOpenAddDealer}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg shadow-xs"
          >
            <Plus className="w-4 h-4 text-amber-400" />
            Add Supplier
          </button>
        </div>
      ) : viewMode === 'TABLE' ? (
        /* Professional SaaS Dealer Table */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">Dealer / Supplier</th>
                  <th className="py-3 px-4">Contact &amp; GSTIN</th>
                  <th className="py-3 px-4 text-center">Terms</th>
                  <th className="py-3 px-4 text-right">Total Purchases</th>
                  <th className="py-3 px-4 text-right">Total Paid</th>
                  <th className="py-3 px-4 text-right">Outstanding Balance</th>
                  <th className="py-3 px-4">Last Transaction</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDealers.map(({ dealer, summary, lastTx }) => {
                  const hasPayable = (summary?.payableAmount || 0) > 0;
                  const hasAdvance = (summary?.advanceAmount || 0) > 0;
                  const palette = getAvatarColor(dealer.id);
                  const initials = getInitials(dealer.name);

                  return (
                    <tr
                      key={dealer.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        !dealer.isActive ? 'opacity-60 bg-slate-50/40' : ''
                      }`}
                    >
                      {/* Dealer Name + Avatar + ID */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${palette.bg} ${palette.text}`}>
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <div
                              onClick={() => setSelectedDealerId(dealer.id)}
                              className="font-bold text-slate-900 hover:text-blue-600 cursor-pointer text-sm truncate"
                            >
                              {dealer.name}
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono">
                              <span>{dealer.id}</span>
                              <span aria-hidden="true">&bull;</span>
                              <span className={dealer.isActive ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
                                {dealer.isActive ? 'Active' : 'Inactive'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Contact & GSTIN */}
                      <td className="py-3 px-4 text-slate-600">
                        {dealer.contactPerson && (
                          <div className="font-medium text-slate-800">{dealer.contactPerson}</div>
                        )}
                        <div className="text-[11px] text-slate-500 font-mono flex items-center gap-1 mt-0.5">
                          {dealer.phone ? (
                            <span>{dealer.phone}</span>
                          ) : (
                            <span className="italic text-slate-400">No phone</span>
                          )}
                          {dealer.gstin && (
                            <>
                              <span aria-hidden="true">&bull;</span>
                              <span>GST: {dealer.gstin}</span>
                            </>
                          )}
                        </div>
                      </td>

                      {/* Payment Terms */}
                      <td className="py-3 px-4 text-center">
                        <span className="px-2 py-0.5 bg-slate-100 rounded text-slate-700 font-medium text-[11px]">
                          {dealer.paymentTermsDays || 30}d
                        </span>
                      </td>

                      {/* Total Purchases */}
                      <td className="py-3 px-4 text-right font-mono font-medium text-slate-800 tabular-nums">
                        {formatINR(summary?.totalPurchases || 0)}
                      </td>

                      {/* Total Paid */}
                      <td className="py-3 px-4 text-right font-mono font-medium text-emerald-700 tabular-nums">
                        {formatINR(summary?.totalPayments || 0)}
                      </td>

                      {/* Outstanding Balance */}
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {hasPayable ? (
                          <div>
                            <span className="font-extrabold text-rose-700 text-sm block">
                              {formatINR(summary?.payableAmount)}
                            </span>
                            <span className="text-[10px] text-rose-600 font-semibold uppercase">
                              Payable
                            </span>
                          </div>
                        ) : hasAdvance ? (
                          <div>
                            <span className="font-extrabold text-emerald-700 text-sm block">
                              {formatINR(summary?.advanceAmount)}
                            </span>
                            <span className="text-[10px] text-emerald-600 font-semibold uppercase">
                              Advance
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 font-medium">
                            Settled (₹0)
                          </span>
                        )}
                      </td>

                      {/* Last Transaction */}
                      <td className="py-3 px-4 text-slate-500 text-[11px] font-mono">
                        {lastTx ? (
                          <span className="text-slate-700 font-medium">{lastTx}</span>
                        ) : (
                          <span className="text-slate-400 italic">None</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedDealerId(dealer.id)}
                            className="px-2.5 py-1 text-xs font-bold text-slate-900 hover:text-white hover:bg-slate-900 border border-slate-300 rounded-md transition-colors"
                          >
                            View Account
                          </button>

                          <button
                            onClick={() => onOpenNewPayment(dealer.id)}
                            className="p-1 text-emerald-700 hover:bg-emerald-50 border border-emerald-200 rounded-md transition-colors"
                            title="Record payment to dealer"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => onOpenNewPurchase(dealer.id)}
                            className="p-1 text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors"
                            title="Record purchase from dealer"
                          >
                            <Receipt className="w-3.5 h-3.5 text-amber-500" />
                          </button>

                          <button
                            onClick={() => {
                              setDealerToEdit(dealer);
                              setIsEditModalOpen(true);
                            }}
                            className="p-1 text-slate-400 hover:text-slate-700 rounded-md transition-colors"
                            title="Edit details"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Cards Grid View */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDealers.map(({ dealer, summary, lastTx }) => {
            const hasPayable = (summary?.payableAmount || 0) > 0;
            const hasAdvance = (summary?.advanceAmount || 0) > 0;
            const palette = getAvatarColor(dealer.id);
            const initials = getInitials(dealer.name);

            return (
              <div
                key={dealer.id}
                className={`bg-white rounded-xl border p-4.5 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between group ${
                  !dealer.isActive
                    ? 'border-slate-200 opacity-60 bg-slate-50/40'
                    : hasPayable
                    ? 'border-slate-200 hover:border-rose-300'
                    : hasAdvance
                    ? 'border-slate-200 hover:border-emerald-300'
                    : 'border-slate-200'
                }`}
              >
                <div>
                  {/* Card Header with Avatar */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${palette.bg} ${palette.text}`}>
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] text-slate-400 font-bold">
                            {dealer.id}
                          </span>
                          <span className={`px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase ${
                            dealer.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                          }`}>
                            {dealer.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <h3
                          onClick={() => setSelectedDealerId(dealer.id)}
                          className="font-bold text-base text-slate-900 group-hover:text-blue-600 cursor-pointer truncate mt-0.5"
                        >
                          {dealer.name}
                        </h3>
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        setDealerToEdit(dealer);
                        setIsEditModalOpen(true);
                      }}
                      className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded transition-colors"
                      title="Edit dealer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Contact info */}
                  <div className="mt-3 space-y-1 text-xs text-slate-500">
                    {dealer.contactPerson && (
                      <p className="truncate">Contact: <strong className="text-slate-700">{dealer.contactPerson}</strong></p>
                    )}
                    {dealer.phone && (
                      <div className="flex items-center gap-1.5 font-mono text-slate-700">
                        <Phone className="w-3 h-3 text-slate-400" />
                        <span>{dealer.phone}</span>
                      </div>
                    )}
                    {dealer.gstin && (
                      <p className="font-mono text-[11px] text-slate-400">GST: {dealer.gstin}</p>
                    )}
                  </div>

                  {/* Financial Balance Summary Banner */}
                  <div className="mt-4 p-3 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        Net Balance
                      </span>
                      {hasPayable ? (
                        <div>
                          <span className="text-base font-black text-rose-700 font-mono tabular-nums">
                            {formatINR(summary?.payableAmount)}
                          </span>
                          <span className="text-[10px] text-rose-600 font-semibold block leading-none">
                            Payable to Dealer
                          </span>
                        </div>
                      ) : hasAdvance ? (
                        <div>
                          <span className="text-base font-black text-emerald-700 font-mono tabular-nums">
                            {formatINR(summary?.advanceAmount)}
                          </span>
                          <span className="text-[10px] text-emerald-600 font-semibold block leading-none">
                            Advance Credit
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs font-bold text-slate-500">
                          Settled (₹0.00)
                        </span>
                      )}
                    </div>

                    <div className="text-right text-[11px] text-slate-500">
                      <div>Purchases: <strong className="font-mono text-slate-700">{formatINR(summary?.totalPurchases, { showSymbol: false })}</strong></div>
                      <div>Terms: <strong className="text-slate-700">{dealer.paymentTermsDays || 30}d</strong></div>
                    </div>
                  </div>
                </div>

                {/* Card Actions Footer */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    onClick={() => setSelectedDealerId(dealer.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors"
                  >
                    <span>View Account</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => onOpenNewPayment(dealer.id)}
                    className="p-1.5 text-emerald-700 hover:bg-emerald-50 border border-emerald-200 rounded-lg transition-colors"
                    title="Pay this dealer"
                  >
                    <CreditCard className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => onOpenNewPurchase(dealer.id)}
                    className="p-1.5 text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                    title="Record purchase from this dealer"
                  >
                    <Receipt className="w-4 h-4 text-amber-500" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Modal */}
      <DealerModal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setDealerToEdit(null);
        }}
        dealerToEdit={dealerToEdit}
      />
    </div>
  );
};
