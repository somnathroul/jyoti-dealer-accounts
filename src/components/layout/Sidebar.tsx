import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  ShoppingCart,
  CreditCard,
  Scale,
  FileText,
  Save,
  Settings,
  X,
  HardDrive,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Building2,
  Sparkles
} from 'lucide-react';
import { useApp, NavigationTab } from '../../context/AppContext';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  mobileOpen,
  onCloseMobile,
  isCollapsed,
  onToggleCollapse,
}) => {
  const { activeTab, setActiveTab, data, isBackupDue, setSelectedDealerId } = useApp();

  const navItems: {
    id: NavigationTab;
    label: string;
    icon: React.ElementType;
    badge?: string | number;
    badgeType?: 'default' | 'alert' | 'highlight';
  }[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
    },
    {
      id: 'dealers',
      label: 'Dealers',
      icon: Users,
      badge: data.dealers.length > 0 ? data.dealers.length : undefined,
      badgeType: 'default',
    },
    {
      id: 'purchases',
      label: 'Purchases',
      icon: ShoppingCart,
      badge: data.purchases.filter(p => !p.isReversed).length || undefined,
      badgeType: 'default',
    },
    {
      id: 'payments',
      label: 'Payments',
      icon: CreditCard,
      badge: data.payments.filter(p => !p.isReversed).length || undefined,
      badgeType: 'default',
    },
    {
      id: 'balances',
      label: 'Outstanding Balances',
      icon: Scale,
    },
    {
      id: 'reports',
      label: 'Reports & Statements',
      icon: FileText,
    },
    {
      id: 'backup',
      label: 'Backup & Restore',
      icon: Save,
      badge: isBackupDue ? 'Due' : undefined,
      badgeType: isBackupDue ? 'alert' : 'default',
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: Settings,
    },
  ];

  const handleSelectTab = (tab: NavigationTab) => {
    setActiveTab(tab);
    if (tab !== 'dealers') {
      setSelectedDealerId(null);
    }
    onCloseMobile();
  };

  const navContent = (
    <div
      className={`flex flex-col h-full bg-slate-900 text-slate-300 border-r border-slate-800 transition-all duration-300 ease-in-out select-none shadow-xl ${
        isCollapsed ? 'w-[72px]' : 'w-64'
      }`}
    >
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800/80 bg-slate-950/40">
        <div className="flex items-center gap-3 overflow-hidden">
          {/* Logo Mark */}
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-sky-400 flex items-center justify-center text-white font-extrabold text-base shadow-md shadow-blue-500/20 shrink-0 tracking-tight ring-1 ring-white/10">
            J
          </div>

          {!isCollapsed && (
            <div className="min-w-0 flex-1 animate-in fade-in duration-200">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-white text-sm tracking-tight truncate block font-sans">
                  JYOTI DEALER
                </span>
                <span className="px-1.5 py-0.2 bg-blue-500/20 text-blue-400 border border-blue-500/30 rounded text-[9px] font-mono font-bold tracking-wider">
                  v1.0
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-medium truncate mt-0.5">
                Finance &amp; Ledger
              </p>
            </div>
          )}
        </div>

        {/* Mobile Close Button */}
        <button
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation List */}
      <nav className="p-3 space-y-1 flex-1 overflow-y-auto overflow-x-hidden scrollbar-thin">
        {!isCollapsed && (
          <div className="px-3 pt-2 pb-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase font-mono">
            Platform Menu
          </div>
        )}

        {navItems.map(item => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              onClick={() => handleSelectTab(item.id)}
              title={isCollapsed ? item.label : undefined}
              className={`w-full group relative flex items-center ${
                isCollapsed ? 'justify-center px-0 py-2.5' : 'justify-between px-3.5 py-2.5'
              } rounded-xl text-xs sm:text-[13px] font-semibold transition-all duration-150 ${
                isActive
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-105 ${
                    isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                  }`}
                />
                {!isCollapsed && (
                  <span className="truncate">{item.label}</span>
                )}
              </div>

              {/* Badge */}
              {!isCollapsed && item.badge !== undefined && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : item.badgeType === 'alert'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      : 'bg-slate-800 text-slate-400 border border-slate-700/60'
                  }`}
                >
                  {item.badge}
                </span>
              )}

              {/* Dot indicator when collapsed if badge exists */}
              {isCollapsed && item.badge !== undefined && (
                <span
                  className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${
                    item.badgeType === 'alert' ? 'bg-amber-400 ring-2 ring-slate-900 animate-pulse' : 'bg-blue-400'
                  }`}
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Storage and System Info Footer Card */}
      <div className="p-3 border-t border-slate-800/80 bg-slate-950/30">
        {!isCollapsed ? (
          <div className="p-3 rounded-xl bg-slate-800/50 border border-slate-700/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span className="text-[11px] font-bold text-slate-200">
                  Local Storage Secure
                </span>
              </div>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            </div>

            <p className="text-[10px] text-slate-400 mt-1 leading-tight">
              Hardware profile protected. No external cloud transmission.
            </p>

            {isBackupDue && (
              <button
                onClick={() => handleSelectTab('backup')}
                className="mt-2 w-full text-left flex items-center gap-1.5 text-[10px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2 py-1 rounded-md hover:bg-amber-500/20 transition-colors"
              >
                <AlertCircle className="w-3 h-3 text-amber-400 shrink-0" />
                <span className="truncate">Weekly backup overdue</span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex justify-center" title="Local Storage Secure (Profile Locked)">
            <div className="w-8 h-8 rounded-lg bg-slate-800/80 flex items-center justify-center text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
        )}

        {/* Collapse / Expand Toggle Button (Desktop Only) */}
        <button
          onClick={onToggleCollapse}
          className="hidden lg:flex mt-3 w-full items-center justify-center gap-2 py-1.5 px-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60 text-xs font-medium transition-colors"
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {isCollapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <>
              <ChevronLeft className="w-4 h-4" />
              <span className="text-[11px]">Collapse Menu</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen z-30 print:hidden">
        {navContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden print:hidden">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
          />
          <div className="fixed inset-y-0 left-0 max-w-xs w-full bg-slate-900 shadow-2xl z-50 animate-in slide-in-from-left duration-200">
            {navContent}
          </div>
        </div>
      )}
    </>
  );
};
