import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Menu,
  Search,
  Bell,
  Calendar,
  Plus,
  Receipt,
  CreditCard,
  UserPlus,
  AlertTriangle,
  Building2,
  ChevronDown,
  CheckCircle2,
  X,
  ExternalLink,
  ShieldCheck,
  Clock,
  Sparkles
} from 'lucide-react';
import { useApp, NavigationTab } from '../../context/AppContext';
import { formatINR } from '../../utils/currency';

interface NavbarProps {
  onOpenMobileMenu: () => void;
  onOpenNewPurchase: () => void;
  onOpenNewPayment: () => void;
  onOpenAddDealer: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenMobileMenu,
  onOpenNewPurchase,
  onOpenNewPayment,
  onOpenAddDealer,
}) => {
  const {
    data,
    activeTab,
    setActiveTab,
    selectedDealerId,
    setSelectedDealerId,
    isBackupDue,
    backupDaysSince,
    dealerSummaries,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const notificationRef = useRef<HTMLDivElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Close notifications and search popover on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        notificationRef.current &&
        !notificationRef.current.contains(e.target as Node)
      ) {
        setIsNotificationOpen(false);
      }
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Compute Page Title and Breadcrumb
  const pageMeta = useMemo(() => {
    switch (activeTab) {
      case 'dashboard':
        return { section: 'Overview', title: 'Financial Dashboard' };
      case 'dealers':
        if (selectedDealerId) {
          const d = data.dealers.find(x => x.id === selectedDealerId);
          return { section: 'Dealers', title: d?.name || 'Dealer Account' };
        }
        return { section: 'Directory', title: 'Dealer & Supplier Accounts' };
      case 'purchases':
        return { section: 'Inward Goods', title: 'Purchase Invoices' };
      case 'payments':
        return { section: 'Disbursements', title: 'Payments & Vouchers' };
      case 'balances':
        return { section: 'Payables & Aging', title: 'Outstanding Balances' };
      case 'reports':
        return { section: 'Analytics', title: 'Reports & Statements' };
      case 'backup':
        return { section: 'Security', title: 'Backup & Restore Center' };
      case 'settings':
        return { section: 'Configuration', title: 'Business Profile & Settings' };
      default:
        return { section: 'JYOTI', title: 'Dealer Accounts' };
    }
  }, [activeTab, selectedDealerId, data.dealers]);

  // Current formatted date
  const currentDateFormatted = useMemo(() => {
    return new Date().toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }, []);

  // Global search matching results across dealers, purchases, and payments
  const searchResults = useMemo(() => {
    if (!searchQuery.trim() || searchQuery.length < 2) return null;
    const q = searchQuery.toLowerCase().trim();

    const matchedDealers = data.dealers
      .filter(
        d =>
          d.name.toLowerCase().includes(q) ||
          d.id.toLowerCase().includes(q) ||
          (d.phone && d.phone.includes(q)) ||
          (d.contactPerson && d.contactPerson.toLowerCase().includes(q))
      )
      .slice(0, 4);

    const matchedPurchases = data.purchases
      .filter(
        p =>
          p.supplierInvoiceNumber.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          (p.notes && p.notes.toLowerCase().includes(q))
      )
      .slice(0, 4);

    const matchedPayments = data.payments
      .filter(
        pay =>
          pay.id.toLowerCase().includes(q) ||
          pay.referenceNumber.toLowerCase().includes(q) ||
          (pay.notes && pay.notes.toLowerCase().includes(q))
      )
      .slice(0, 4);

    return {
      dealers: matchedDealers,
      purchases: matchedPurchases,
      payments: matchedPayments,
      totalCount: matchedDealers.length + matchedPurchases.length + matchedPayments.length,
    };
  }, [searchQuery, data]);

  // Overdue count and amount for notifications
  const overdueAlerts = useMemo(() => {
    let overdueCount = 0;
    let overdueTotal = 0;
    dealerSummaries.forEach(s => {
      if (s.overdueAmount > 0) {
        overdueCount++;
        overdueTotal += s.overdueAmount;
      }
    });
    return { overdueCount, overdueTotal };
  }, [dealerSummaries]);

  const totalNotifications = (isBackupDue ? 1 : 0) + (overdueAlerts.overdueCount > 0 ? 1 : 0);

  return (
    <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-20 shadow-[0_1px_2px_rgba(0,0,0,0.03)] print:hidden">
      <div className="px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Left: Mobile Toggle & Page Title / Breadcrumbs */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={onOpenMobileMenu}
              className="lg:hidden p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              aria-label="Open sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 font-sans tracking-wide">
                <span>{pageMeta.section}</span>
                <span className="text-slate-300">/</span>
                <span className="text-slate-600 truncate">{pageMeta.title}</span>
              </div>
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight leading-tight truncate">
                {pageMeta.title}
              </h1>
            </div>
          </div>

          {/* Center: Global Search Bar */}
          <div
            ref={searchContainerRef}
            className="hidden md:flex flex-1 max-w-md relative mx-2"
          >
            <div className="relative w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setIsSearchFocused(true)}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search dealers, invoice numbers, vouchers..."
                className="w-full pl-9 pr-9 py-2 text-xs bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all placeholder:text-slate-400 font-medium"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Global Search Results Dropdown */}
            {isSearchFocused && searchResults && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                <div className="p-2 border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider flex justify-between">
                  <span>Search Results</span>
                  <span>{searchResults.totalCount} found</span>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {searchResults.totalCount === 0 ? (
                    <div className="p-4 text-center text-slate-400">
                      No matching dealers or transactions found.
                    </div>
                  ) : (
                    <>
                      {/* Dealers */}
                      {searchResults.dealers.map(d => (
                        <div
                          key={d.id}
                          onClick={() => {
                            setSelectedDealerId(d.id);
                            setActiveTab('dealers');
                            setIsSearchFocused(false);
                            setSearchQuery('');
                          }}
                          className="p-2.5 hover:bg-slate-50 cursor-pointer flex items-center justify-between"
                        >
                          <div>
                            <span className="font-bold text-slate-800 block">{d.name}</span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {d.id} &bull; {d.phone || 'No phone'}
                            </span>
                          </div>
                          <span className="text-[10px] font-semibold bg-blue-50 text-blue-700 px-2 py-0.5 rounded">
                            Dealer
                          </span>
                        </div>
                      ))}

                      {/* Purchases */}
                      {searchResults.purchases.map(p => (
                        <div
                          key={p.id}
                          onClick={() => {
                            setActiveTab('purchases');
                            setIsSearchFocused(false);
                            setSearchQuery('');
                          }}
                          className="p-2.5 hover:bg-slate-50 cursor-pointer flex items-center justify-between"
                        >
                          <div>
                            <span className="font-bold text-slate-800 block">
                              Invoice #{p.supplierInvoiceNumber || p.id}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {p.purchaseDate} &bull; Amount: {formatINR(p.finalAmount)}
                            </span>
                          </div>
                          <span className="text-[10px] font-semibold bg-amber-50 text-amber-700 px-2 py-0.5 rounded">
                            Purchase
                          </span>
                        </div>
                      ))}

                      {/* Payments */}
                      {searchResults.payments.map(pay => (
                        <div
                          key={pay.id}
                          onClick={() => {
                            setActiveTab('payments');
                            setIsSearchFocused(false);
                            setSearchQuery('');
                          }}
                          className="p-2.5 hover:bg-slate-50 cursor-pointer flex items-center justify-between"
                        >
                          <div>
                            <span className="font-bold text-slate-800 block">
                              Voucher {pay.id}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {pay.paymentDate} &bull; Paid: {formatINR(pay.amount)} ({pay.paymentMethod})
                            </span>
                          </div>
                          <span className="text-[10px] font-semibold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded">
                            Payment
                          </span>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right Section: Date + Notifications + Quick Actions + Profile */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Live Date Pill (Desktop) */}
            <div className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 text-xs font-semibold text-slate-600 font-mono">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>{currentDateFormatted}</span>
            </div>

            {/* Notifications Bell */}
            <div ref={notificationRef} className="relative">
              <button
                onClick={() => setIsNotificationOpen(!isNotificationOpen)}
                className="relative p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                title="Notifications & System Alerts"
                aria-label="View notifications"
              >
                <Bell className="w-4 h-4" />
                {totalNotifications > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white"></span>
                )}
              </button>

              {/* Notification Popover */}
              {isNotificationOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-2xl border border-slate-200 p-4 z-50 animate-in fade-in zoom-in-95 duration-150">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
                    <span className="font-bold text-xs text-slate-800">System Notifications</span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {totalNotifications} Alert{totalNotifications === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {/* Backup Reminder Alert */}
                    {isBackupDue ? (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold">Weekly Backup Overdue</p>
                          <p className="text-[11px] text-amber-800 mt-0.5">
                            Last export was {backupDaysSince !== null ? `${backupDaysSince} days ago` : 'never'}.
                          </p>
                          <button
                            onClick={() => {
                              setActiveTab('backup');
                              setIsNotificationOpen(false);
                            }}
                            className="mt-1.5 text-[11px] font-bold text-amber-900 underline block"
                          >
                            Export Backup Now &rarr;
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="text-[11px]">System storage healthy &amp; active.</span>
                      </div>
                    )}

                    {/* Overdue Invoices Alert */}
                    {overdueAlerts.overdueCount > 0 && (
                      <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 flex items-start gap-2">
                        <Clock className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold">
                            {overdueAlerts.overdueCount} Overdue Supplier Bill{overdueAlerts.overdueCount === 1 ? '' : 's'}
                          </p>
                          <p className="text-[11px] text-rose-800 mt-0.5">
                            Totaling {formatINR(overdueAlerts.overdueTotal)}
                          </p>
                          <button
                            onClick={() => {
                              setActiveTab('balances');
                              setIsNotificationOpen(false);
                            }}
                            className="mt-1.5 text-[11px] font-bold text-rose-900 underline block"
                          >
                            View Aging Balances &rarr;
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="h-5 w-px bg-slate-200 hidden sm:block" />

            {/* Quick Actions Group */}
            <button
              onClick={onOpenNewPurchase}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg shadow-xs transition-all active:scale-95"
            >
              <Receipt className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Purchase Bill</span>
              <span className="sm:hidden">Bill</span>
            </button>

            <button
              onClick={onOpenNewPayment}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-all active:scale-95"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Make Payment</span>
              <span className="sm:hidden">Pay</span>
            </button>

            {/* User Profile Pill */}
            <div className="hidden md:flex items-center gap-2.5 pl-1.5 border-l border-slate-200">
              <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs ring-2 ring-slate-200 shadow-2xs">
                JK
              </div>
              <div className="hidden lg:block text-left leading-tight">
                <span className="text-xs font-bold text-slate-800 block truncate max-w-[120px]">
                  {data.settings.businessName}
                </span>
                <span className="text-[10px] text-slate-400 font-medium">Retail Accounts</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
