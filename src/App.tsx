import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { FirstUseBanner } from './components/common/FirstUseBanner';
import { DashboardView } from './components/dashboard/DashboardView';
import { DealersView } from './components/dealers/DealersView';
import { PurchasesView } from './components/purchases/PurchasesView';
import { PaymentsView } from './components/payments/PaymentsView';
import { OutstandingBalancesView } from './components/balances/OutstandingBalancesView';
import { ReportsView } from './components/reports/ReportsView';
import { BackupRestoreView } from './components/backup/BackupRestoreView';
import { SettingsView } from './components/settings/SettingsView';
import { PurchaseModal } from './components/purchases/PurchaseModal';
import { PaymentModal } from './components/payments/PaymentModal';
import { DealerModal } from './components/dealers/DealerModal';
import { AlertCircle } from 'lucide-react';

const MainLayout: React.FC = () => {
  const { activeTab, storageError } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Quick action modal triggers
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isDealerModalOpen, setIsDealerModalOpen] = useState(false);

  // Modal context props
  const [targetDealerId, setTargetDealerId] = useState<string | undefined>(undefined);
  const [targetPurchaseId, setTargetPurchaseId] = useState<string | undefined>(undefined);

  const handleOpenPurchase = (dealerId?: string) => {
    setTargetDealerId(dealerId);
    setIsPurchaseModalOpen(true);
  };

  const handleOpenPayment = (dealerId?: string, purchaseId?: string) => {
    setTargetDealerId(dealerId);
    setTargetPurchaseId(purchaseId);
    setIsPaymentModalOpen(true);
  };

  const handleOpenAddDealer = () => {
    setIsDealerModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-slate-50/80 text-slate-900 flex font-sans antialiased">
      {/* Sidebar */}
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />

      {/* Main Content Area with Top Navbar */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto">
        <Navbar
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenNewPurchase={() => handleOpenPurchase()}
          onOpenNewPayment={() => handleOpenPayment()}
          onOpenAddDealer={handleOpenAddDealer}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {/* Storage Quota or Read Warning if any */}
          {storageError && (
            <div className="p-4 mb-4 bg-rose-50 border border-rose-300 rounded-xl flex items-center gap-2 text-rose-800 text-xs font-semibold">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{storageError}</span>
            </div>
          )}

          {/* First Use LocalStorage Banner */}
          <FirstUseBanner />

          {/* Dynamic Views */}
          {activeTab === 'dashboard' && (
            <DashboardView
              onOpenNewPurchase={() => handleOpenPurchase()}
              onOpenNewPayment={() => handleOpenPayment()}
              onOpenAddDealer={handleOpenAddDealer}
            />
          )}

          {activeTab === 'dealers' && (
            <DealersView
              onOpenAddDealer={handleOpenAddDealer}
              onOpenNewPurchase={dId => handleOpenPurchase(dId)}
              onOpenNewPayment={dId => handleOpenPayment(dId)}
            />
          )}

          {activeTab === 'purchases' && (
            <PurchasesView
              onOpenNewPurchase={() => handleOpenPurchase()}
              onOpenPaymentForPurchase={(dId, pId) => handleOpenPayment(dId, pId)}
            />
          )}

          {activeTab === 'payments' && (
            <PaymentsView
              onOpenNewPayment={() => handleOpenPayment()}
            />
          )}

          {activeTab === 'balances' && (
            <OutstandingBalancesView
              onOpenNewPayment={dId => handleOpenPayment(dId)}
            />
          )}

          {activeTab === 'reports' && <ReportsView />}

          {activeTab === 'backup' && <BackupRestoreView />}

          {activeTab === 'settings' && <SettingsView />}
        </main>
      </div>

      {/* Global Modals */}
      <PurchaseModal
        isOpen={isPurchaseModalOpen}
        onClose={() => {
          setIsPurchaseModalOpen(false);
          setTargetDealerId(undefined);
        }}
        defaultDealerId={targetDealerId}
      />

      <PaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => {
          setIsPaymentModalOpen(false);
          setTargetDealerId(undefined);
          setTargetPurchaseId(undefined);
        }}
        defaultDealerId={targetDealerId}
        defaultPurchaseId={targetPurchaseId}
      />

      <DealerModal
        isOpen={isDealerModalOpen}
        onClose={() => setIsDealerModalOpen(false)}
      />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainLayout />
    </AppProvider>
  );
}
