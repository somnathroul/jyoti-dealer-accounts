import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import {
  AppData,
  Dealer,
  Purchase,
  Payment,
  Adjustment,
  BusinessSettings,
  DealerBalanceSummary
} from '../types';
import {
  loadFromStorage,
  saveToStorage,
  exportBackupJSON,
  createSafetySnapshot,
  rollbackSafetySnapshot,
  mergeBackupData,
  isBackupReminderDue,
  createEmptyDataset,
  getSampleDemoDataset,
  validateBackupData
} from '../storage/storage';
import { calculateDealerSummary, calculateGlobalDashboard } from '../utils/calculations';

export type NavigationTab =
  | 'dashboard'
  | 'dealers'
  | 'purchases'
  | 'payments'
  | 'balances'
  | 'reports'
  | 'backup'
  | 'settings';

interface AppContextType {
  data: AppData;
  activeTab: NavigationTab;
  setActiveTab: (tab: NavigationTab) => void;
  selectedDealerId: string | null;
  setSelectedDealerId: (id: string | null) => void;
  quickActionTarget: string | null;
  setQuickActionTarget: (action: string | null) => void;
  // CRUD & Transactions
  addDealer: (dealer: Omit<Dealer, 'id' | 'createdAt' | 'updatedAt'>) => { success: boolean; id?: string; error?: string };
  updateDealer: (id: string, updates: Partial<Dealer>) => { success: boolean; error?: string };
  toggleDealerActive: (id: string) => { success: boolean; error?: string };
  addPurchase: (purchase: Omit<Purchase, 'id' | 'createdAt' | 'updatedAt' | 'isReversed'>) => { success: boolean; id?: string; error?: string };
  reversePurchase: (id: string, reason: string) => { success: boolean; error?: string };
  addPayment: (payment: Omit<Payment, 'id' | 'createdAt' | 'updatedAt' | 'isReversed'>) => { success: boolean; id?: string; error?: string };
  reversePayment: (id: string, reason: string) => { success: boolean; error?: string };
  addAdjustment: (adjustment: Omit<Adjustment, 'id' | 'createdAt' | 'isReversed'>) => { success: boolean; id?: string; error?: string };
  reverseAdjustment: (id: string, reason: string) => { success: boolean; error?: string };
  updateSettings: (settings: Partial<BusinessSettings>) => void;
  // Backup & Storage
  exportBackup: () => { success: boolean; filename: string; timestamp: string };
  restoreData: (newDataset: AppData, mode: 'REPLACE' | 'MERGE') => { success: boolean; error?: string };
  rollbackToSnapshot: () => { success: boolean; error?: string };
  resetAllData: () => void;
  loadDemoData: () => void;
  dismissFirstUseNotice: () => void;
  // Helpers & Computed
  dealerSummaries: DealerBalanceSummary[];
  globalDashboard: ReturnType<typeof calculateGlobalDashboard>;
  storageError: string | null;
  isBackupDue: boolean;
  backupDaysSince: number | null;
  checkDuplicateInvoiceNumber: (dealerId: string, invoiceNumber: string, excludePurchaseId?: string) => boolean;
}

const AppContext = createContext<AppContextType | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<AppData>(() => {
    const loaded = loadFromStorage();
    return loaded.data;
  });

  const [activeTab, setActiveTab] = useState<NavigationTab>('dashboard');
  const [selectedDealerId, setSelectedDealerId] = useState<string | null>(null);
  const [quickActionTarget, setQuickActionTarget] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);

  // Sync to localStorage on data change
  const persist = useCallback((nextData: AppData) => {
    setData(nextData);
    const result = saveToStorage(nextData);
    if (!result.success) {
      setStorageError(result.error || 'Failed to save to local storage.');
    } else {
      setStorageError(null);
    }
  }, []);

  const { isDue: isBackupDue, daysSince: backupDaysSince } = useMemo(
    () => isBackupReminderDue(data.settings.lastBackupExportDate),
    [data.settings.lastBackupExportDate]
  );

  const dealerSummaries = useMemo(() => {
    return data.dealers.map(dealer =>
      calculateDealerSummary(dealer, data.purchases, data.payments, data.adjustments)
    );
  }, [data]);

  const globalDashboard = useMemo(() => {
    return calculateGlobalDashboard(
      data.dealers,
      data.purchases,
      data.payments,
      data.adjustments
    );
  }, [data]);

  const checkDuplicateInvoiceNumber = useCallback(
    (dealerId: string, invoiceNumber: string, excludePurchaseId?: string) => {
      if (!invoiceNumber.trim() || !dealerId) return false;
      const normalized = invoiceNumber.trim().toLowerCase();
      return data.purchases.some(
        p =>
          !p.isReversed &&
          p.dealerId === dealerId &&
          p.id !== excludePurchaseId &&
          p.supplierInvoiceNumber.trim().toLowerCase() === normalized
      );
    },
    [data.purchases]
  );

  const addDealer = useCallback(
    (dealerData: Omit<Dealer, 'id' | 'createdAt' | 'updatedAt'>) => {
      // Generate readable stable sequential ID: DLR-1001, DLR-1002...
      const existingNums = data.dealers
        .map(d => parseInt(d.id.replace('DLR-', ''), 10))
        .filter(n => !isNaN(n));
      const nextNum = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1001;
      const newId = `DLR-${nextNum}`;

      const now = new Date().toISOString();
      const newDealer: Dealer = {
        ...dealerData,
        id: newId,
        createdAt: now,
        updatedAt: now,
      };

      const updated = {
        ...data,
        dealers: [...data.dealers, newDealer],
      };
      persist(updated);
      return { success: true, id: newId };
    },
    [data, persist]
  );

  const updateDealer = useCallback(
    (id: string, updates: Partial<Dealer>) => {
      const exists = data.dealers.find(d => d.id === id);
      if (!exists) return { success: false, error: 'Dealer not found.' };

      const updatedDealers = data.dealers.map(d =>
        d.id === id ? { ...d, ...updates, updatedAt: new Date().toISOString() } : d
      );
      persist({ ...data, dealers: updatedDealers });
      return { success: true };
    },
    [data, persist]
  );

  const toggleDealerActive = useCallback(
    (id: string) => {
      const exists = data.dealers.find(d => d.id === id);
      if (!exists) return { success: false, error: 'Dealer not found.' };

      const updatedDealers = data.dealers.map(d =>
        d.id === id ? { ...d, isActive: !d.isActive, updatedAt: new Date().toISOString() } : d
      );
      persist({ ...data, dealers: updatedDealers });
      return { success: true };
    },
    [data, persist]
  );

  const addPurchase = useCallback(
    (purchaseData: Omit<Purchase, 'id' | 'createdAt' | 'updatedAt' | 'isReversed'>) => {
      const existingNums = data.purchases
        .map(p => parseInt(p.id.replace('PUR-', ''), 10))
        .filter(n => !isNaN(n));
      const nextNum = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1001;
      const newId = `PUR-${nextNum}`;

      const now = new Date().toISOString();
      const newPurchase: Purchase = {
        ...purchaseData,
        id: newId,
        isReversed: false,
        createdAt: now,
        updatedAt: now,
      };

      const updated = {
        ...data,
        purchases: [...data.purchases, newPurchase],
      };
      persist(updated);
      return { success: true, id: newId };
    },
    [data, persist]
  );

  const reversePurchase = useCallback(
    (id: string, reason: string) => {
      const target = data.purchases.find(p => p.id === id);
      if (!target) return { success: false, error: 'Purchase record not found.' };
      if (target.isReversed) return { success: false, error: 'Purchase is already reversed.' };

      const updatedPurchases = data.purchases.map(p =>
        p.id === id
          ? {
              ...p,
              isReversed: true,
              reversalReason: reason,
              reversalDate: new Date().toISOString().split('T')[0],
              updatedAt: new Date().toISOString(),
            }
          : p
      );

      persist({ ...data, purchases: updatedPurchases });
      return { success: true };
    },
    [data, persist]
  );

  const addPayment = useCallback(
    (paymentData: Omit<Payment, 'id' | 'createdAt' | 'updatedAt' | 'isReversed'>) => {
      const existingNums = data.payments
        .map(p => parseInt(p.id.replace('PAY-', ''), 10))
        .filter(n => !isNaN(n));
      const nextNum = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1001;
      const newId = `PAY-${nextNum}`;

      const now = new Date().toISOString();
      const newPayment: Payment = {
        ...paymentData,
        id: newId,
        isReversed: false,
        createdAt: now,
        updatedAt: now,
      };

      const updated = {
        ...data,
        payments: [...data.payments, newPayment],
      };
      persist(updated);
      return { success: true, id: newId };
    },
    [data, persist]
  );

  const reversePayment = useCallback(
    (id: string, reason: string) => {
      const target = data.payments.find(p => p.id === id);
      if (!target) return { success: false, error: 'Payment record not found.' };
      if (target.isReversed) return { success: false, error: 'Payment is already reversed.' };

      const updatedPayments = data.payments.map(p =>
        p.id === id
          ? {
              ...p,
              isReversed: true,
              reversalReason: reason,
              reversalDate: new Date().toISOString().split('T')[0],
              updatedAt: new Date().toISOString(),
            }
          : p
      );

      persist({ ...data, payments: updatedPayments });
      return { success: true };
    },
    [data, persist]
  );

  const addAdjustment = useCallback(
    (adjData: Omit<Adjustment, 'id' | 'createdAt' | 'isReversed'>) => {
      const existingNums = (data.adjustments || [])
        .map(a => parseInt(a.id.replace('ADJ-', ''), 10))
        .filter(n => !isNaN(n));
      const nextNum = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1001;
      const newId = `ADJ-${nextNum}`;

      const now = new Date().toISOString();
      const newAdj: Adjustment = {
        ...adjData,
        id: newId,
        isReversed: false,
        createdAt: now,
      };

      const updated = {
        ...data,
        adjustments: [...(data.adjustments || []), newAdj],
      };
      persist(updated);
      return { success: true, id: newId };
    },
    [data, persist]
  );

  const reverseAdjustment = useCallback(
    (id: string, reason: string) => {
      const target = (data.adjustments || []).find(a => a.id === id);
      if (!target) return { success: false, error: 'Adjustment record not found.' };
      if (target.isReversed) return { success: false, error: 'Adjustment is already reversed.' };

      const updatedAdjs = (data.adjustments || []).map(a =>
        a.id === id
          ? {
              ...a,
              isReversed: true,
              reversalReason: reason,
              reversalDate: new Date().toISOString().split('T')[0],
            }
          : a
      );

      persist({ ...data, adjustments: updatedAdjs });
      return { success: true };
    },
    [data, persist]
  );

  const updateSettings = useCallback(
    (settingsUpdate: Partial<BusinessSettings>) => {
      const updated = {
        ...data,
        settings: {
          ...data.settings,
          ...settingsUpdate,
        },
      };
      persist(updated);
    },
    [data, persist]
  );

  const exportBackup = useCallback(() => {
    const result = exportBackupJSON(data);
    if (result.success) {
      // update state's lastBackupExportDate
      setData(prev => ({
        ...prev,
        settings: {
          ...prev.settings,
          lastBackupExportDate: result.timestamp,
        },
      }));
    }
    return result;
  }, [data]);

  const restoreData = useCallback(
    (newDataset: AppData, mode: 'REPLACE' | 'MERGE') => {
      // 1. Validation check
      const validation = validateBackupData(newDataset);
      if (!validation.isValid) {
        return {
          success: false,
          error: `Backup validation failed: ${validation.errors.join('; ')}`,
        };
      }

      // 2. Create safety snapshot of current data before making any change
      const snapshotOk = createSafetySnapshot();
      if (!snapshotOk) {
        console.warn('Warning: Could not create local snapshot before restore');
      }

      // 3. Perform operation
      let targetDataset: AppData;
      if (mode === 'REPLACE') {
        targetDataset = {
          ...newDataset,
          settings: {
            ...newDataset.settings,
            lastBackupExportDate: new Date().toISOString(),
          },
        };
      } else {
        targetDataset = mergeBackupData(data, newDataset);
      }

      persist(targetDataset);
      return { success: true };
    },
    [data, persist]
  );

  const rollbackToSnapshot = useCallback(() => {
    const res = rollbackSafetySnapshot();
    if (res.success && res.data) {
      setData(res.data);
      return { success: true };
    }
    return { success: false, error: res.error || 'Failed to rollback' };
  }, []);

  const resetAllData = useCallback(() => {
    createSafetySnapshot();
    const empty = createEmptyDataset();
    persist(empty);
  }, [persist]);

  const loadDemoData = useCallback(() => {
    createSafetySnapshot();
    const demo = getSampleDemoDataset();
    persist(demo);
  }, [persist]);

  const dismissFirstUseNotice = useCallback(() => {
    updateSettings({ hasDismissedFirstUseNotice: true });
  }, [updateSettings]);

  return (
    <AppContext.Provider
      value={{
        data,
        activeTab,
        setActiveTab,
        selectedDealerId,
        setSelectedDealerId,
        quickActionTarget,
        setQuickActionTarget,
        addDealer,
        updateDealer,
        toggleDealerActive,
        addPurchase,
        reversePurchase,
        addPayment,
        reversePayment,
        addAdjustment,
        reverseAdjustment,
        updateSettings,
        exportBackup,
        restoreData,
        rollbackToSnapshot,
        resetAllData,
        loadDemoData,
        dismissFirstUseNotice,
        dealerSummaries,
        globalDashboard,
        storageError,
        isBackupDue,
        backupDaysSince,
        checkDuplicateInvoiceNumber,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextType {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return ctx;
}
