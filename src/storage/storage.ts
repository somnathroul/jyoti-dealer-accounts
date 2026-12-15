import { AppData, BusinessSettings, Dealer, Purchase, Payment, Adjustment } from '../types';

export const STORAGE_KEY = 'jyoti_dealer_accounts_v1';
export const SAFETY_SNAPSHOT_KEY = 'jyoti_dealer_accounts_safety_snapshot_v1';
export const CURRENT_SCHEMA_VERSION = 1;
export const APP_NAME_IDENTIFIER = 'JYOTI Dealer Accounts';

export const DEFAULT_SETTINGS: BusinessSettings = {
  businessName: 'JYOTI Kitchen and Home Appliances',
  tagline: 'Quality Kitchenware & Home Appliances',
  contactPerson: 'Accounts Desk',
  phone: '+91 98765 43210',
  email: 'accounts@jyotikitchen.com',
  address: 'Main Market Road, Commercial Complex, Sector 4',
  gstin: '21AABCJ1234F1Z5',
  currencySymbol: '₹',
  defaultCreditPeriodDays: 30,
  hasDismissedFirstUseNotice: false,
};

export function createEmptyDataset(): AppData {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportAppName: APP_NAME_IDENTIFIER,
    exportedAt: new Date().toISOString(),
    settings: { ...DEFAULT_SETTINGS },
    dealers: [],
    purchases: [],
    payments: [],
    adjustments: [],
  };
}

export interface StorageLoadResult {
  data: AppData;
  isFirstUse: boolean;
  corruptedBackupFound: boolean;
  errorMessage?: string;
}

/**
 * Loads the dataset safely from browser LocalStorage.
 * Does NOT overwrite existing data if there's a parse error.
 */
export function loadFromStorage(): StorageLoadResult {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const empty = createEmptyDataset();
      return { data: empty, isFirstUse: true, corruptedBackupFound: false };
    }

    const parsed = JSON.parse(raw);

    // Basic integrity checks
    if (typeof parsed !== 'object' || parsed === null) {
      throw new Error('Data in LocalStorage is not a valid JSON object.');
    }

    // Merge default settings with loaded settings to ensure all fields exist
    const settings: BusinessSettings = {
      ...DEFAULT_SETTINGS,
      ...(parsed.settings || {}),
    };

    const data: AppData = {
      schemaVersion: parsed.schemaVersion || CURRENT_SCHEMA_VERSION,
      exportAppName: parsed.exportAppName || APP_NAME_IDENTIFIER,
      exportedAt: parsed.exportedAt || new Date().toISOString(),
      settings,
      dealers: Array.isArray(parsed.dealers) ? parsed.dealers : [],
      purchases: Array.isArray(parsed.purchases) ? parsed.purchases : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      adjustments: Array.isArray(parsed.adjustments) ? parsed.adjustments : [],
    };

    return { data, isFirstUse: false, corruptedBackupFound: false };
  } catch (error: any) {
    console.error('CRITICAL: LocalStorage read error:', error);
    // Keep raw data in an emergency key so it is never permanently destroyed
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        localStorage.setItem(`${STORAGE_KEY}_corrupted_${Date.now()}`, raw);
      }
    } catch (_) {}

    return {
      data: createEmptyDataset(),
      isFirstUse: false,
      corruptedBackupFound: true,
      errorMessage: `Could not parse stored data: ${error.message}. An emergency raw backup was saved to prevent data loss.`,
    };
  }
}

/**
 * Saves dataset to LocalStorage with quota error handling.
 */
export function saveToStorage(data: AppData): { success: boolean; error?: string } {
  try {
    const payload = JSON.stringify({
      ...data,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportAppName: APP_NAME_IDENTIFIER,
    });
    localStorage.setItem(STORAGE_KEY, payload);
    return { success: true };
  } catch (error: any) {
    console.error('LocalStorage save error:', error);
    if (error.name === 'QuotaExceededError' || error.code === 22) {
      return {
        success: false,
        error: 'Browser storage quota exceeded. Please export a JSON backup and clean up older entries.',
      };
    }
    return {
      success: false,
      error: `Failed to save to browser storage: ${error.message}`,
    };
  }
}

/**
 * Creates an emergency safety snapshot before any restore or bulk operation.
 */
export function createSafetySnapshot(): boolean {
  try {
    const current = localStorage.getItem(STORAGE_KEY);
    if (current) {
      localStorage.setItem(SAFETY_SNAPSHOT_KEY, current);
      return true;
    }
    return false;
  } catch (err) {
    console.error('Failed to create safety snapshot:', err);
    return false;
  }
}

/**
 * Gets info on the existing safety snapshot, if any.
 */
export function getSafetySnapshotInfo(): { exists: boolean; timestamp?: string; sizeBytes?: number } {
  try {
    const snapshot = localStorage.getItem(SAFETY_SNAPSHOT_KEY);
    if (!snapshot) return { exists: false };
    const parsed = JSON.parse(snapshot);
    return {
      exists: true,
      timestamp: parsed.exportedAt || 'Prior backup',
      sizeBytes: new Blob([snapshot]).size,
    };
  } catch {
    return { exists: false };
  }
}

/**
 * Rolls back the current storage state to the last safety snapshot.
 */
export function rollbackSafetySnapshot(): { success: boolean; data?: AppData; error?: string } {
  try {
    const snapshot = localStorage.getItem(SAFETY_SNAPSHOT_KEY);
    if (!snapshot) {
      return { success: false, error: 'No safety snapshot found to roll back to.' };
    }
    const parsed = JSON.parse(snapshot);
    localStorage.setItem(STORAGE_KEY, snapshot);
    return { success: true, data: parsed };
  } catch (err: any) {
    return { success: false, error: `Rollback failed: ${err.message}` };
  }
}

/**
 * Validates a backup JSON payload structure and semantic integrity.
 */
export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  recordCounts: {
    dealers: number;
    purchases: number;
    payments: number;
    adjustments: number;
  };
}

export function validateBackupData(obj: any): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!obj || typeof obj !== 'object') {
    return {
      isValid: false,
      errors: ['File content is not a valid JSON object.'],
      warnings: [],
      recordCounts: { dealers: 0, purchases: 0, payments: 0, adjustments: 0 },
    };
  }

  // Schema version check
  if (typeof obj.schemaVersion !== 'number') {
    errors.push('Missing or invalid schemaVersion.');
  } else if (obj.schemaVersion > CURRENT_SCHEMA_VERSION) {
    warnings.push(
      `File schema version (${obj.schemaVersion}) is higher than application version (${CURRENT_SCHEMA_VERSION}). Some newer fields might be ignored.`
    );
  }

  // App identifier check
  if (obj.exportAppName && !String(obj.exportAppName).includes('JYOTI')) {
    warnings.push('This file does not appear to originate from JYOTI Dealer Accounts.');
  }

  if (!Array.isArray(obj.dealers)) {
    errors.push('Dealers list is missing or invalid.');
  }
  if (!Array.isArray(obj.purchases)) {
    errors.push('Purchases list is missing or invalid.');
  }
  if (!Array.isArray(obj.payments)) {
    errors.push('Payments list is missing or invalid.');
  }

  const dealers = Array.isArray(obj.dealers) ? obj.dealers : [];
  const purchases = Array.isArray(obj.purchases) ? obj.purchases : [];
  const payments = Array.isArray(obj.payments) ? obj.payments : [];
  const adjustments = Array.isArray(obj.adjustments) ? obj.adjustments : [];

  // Check dealer records
  const dealerIds = new Set<string>();
  dealers.forEach((d: any, idx: number) => {
    if (!d.id || typeof d.id !== 'string') {
      errors.push(`Dealer at index ${idx} is missing a valid 'id'.`);
    } else {
      if (dealerIds.has(d.id)) {
        errors.push(`Duplicate dealer ID '${d.id}' detected in backup.`);
      }
      dealerIds.add(d.id);
    }
    if (!d.name || typeof d.name !== 'string') {
      errors.push(`Dealer '${d.id || idx}' is missing 'name'.`);
    }
    if (typeof d.openingBalance !== 'number' || isNaN(d.openingBalance)) {
      errors.push(`Dealer '${d.name || d.id}' has invalid opening balance.`);
    }
  });

  // Check purchase records
  const purchaseIds = new Set<string>();
  purchases.forEach((p: any, idx: number) => {
    if (!p.id) {
      errors.push(`Purchase at index ${idx} is missing 'id'.`);
    } else {
      if (purchaseIds.has(p.id)) {
        errors.push(`Duplicate purchase ID '${p.id}' detected in backup.`);
      }
      purchaseIds.add(p.id);
    }
    if (!p.dealerId || !dealerIds.has(p.dealerId)) {
      warnings.push(`Purchase '${p.id}' references unknown or missing dealer ID '${p.dealerId}'.`);
    }
    if (typeof p.finalAmount !== 'number' || isNaN(p.finalAmount)) {
      errors.push(`Purchase '${p.id}' has invalid finalAmount.`);
    }
  });

  // Check payment records
  const paymentIds = new Set<string>();
  payments.forEach((pay: any, idx: number) => {
    if (!pay.id) {
      errors.push(`Payment at index ${idx} is missing 'id'.`);
    } else {
      if (paymentIds.has(pay.id)) {
        errors.push(`Duplicate payment ID '${pay.id}' detected.`);
      }
      paymentIds.add(pay.id);
    }
    if (!pay.dealerId || !dealerIds.has(pay.dealerId)) {
      warnings.push(`Payment '${pay.id}' references unknown or missing dealer ID '${pay.dealerId}'.`);
    }
    if (typeof pay.amount !== 'number' || isNaN(pay.amount)) {
      errors.push(`Payment '${pay.id}' has invalid amount.`);
    }
  });

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    recordCounts: {
      dealers: dealers.length,
      purchases: purchases.length,
      payments: payments.length,
      adjustments: adjustments.length,
    },
  };
}

/**
 * Triggers a real browser file download for JSON backup.
 * Returns true if download was successfully triggered.
 */
export function exportBackupJSON(data: AppData): { success: boolean; filename: string; timestamp: string } {
  try {
    const timestamp = new Date().toISOString();
    const datePart = timestamp.split('T')[0];
    const filename = `JYOTI-Dealer-Backup-${datePart}.json`;

    const exportPayload: AppData = {
      ...data,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportAppName: APP_NAME_IDENTIFIER,
      exportedAt: timestamp,
      settings: {
        ...data.settings,
        lastBackupExportDate: timestamp,
      },
    };

    const jsonString = JSON.stringify(exportPayload, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    // Save updated lastBackupExportDate in storage
    saveToStorage(exportPayload);

    return { success: true, filename, timestamp };
  } catch (error) {
    console.error('Export download error:', error);
    return { success: false, filename: '', timestamp: '' };
  }
}

/**
 * Merges backup records with existing records using stable IDs to prevent duplication.
 */
export function mergeBackupData(current: AppData, backup: AppData): AppData {
  // Merge dealers: keep existing if exists, append new
  const dealerMap = new Map<string, Dealer>();
  current.dealers.forEach(d => dealerMap.set(d.id, d));
  backup.dealers.forEach(d => {
    if (!dealerMap.has(d.id)) {
      dealerMap.set(d.id, d);
    }
  });

  // Merge purchases
  const purchaseMap = new Map<string, Purchase>();
  current.purchases.forEach(p => purchaseMap.set(p.id, p));
  backup.purchases.forEach(p => {
    if (!purchaseMap.has(p.id)) {
      purchaseMap.set(p.id, p);
    }
  });

  // Merge payments
  const paymentMap = new Map<string, Payment>();
  current.payments.forEach(p => paymentMap.set(p.id, p));
  backup.payments.forEach(p => {
    if (!paymentMap.has(p.id)) {
      paymentMap.set(p.id, p);
    }
  });

  // Merge adjustments
  const adjustmentMap = new Map<string, Adjustment>();
  current.adjustments.forEach(a => adjustmentMap.set(a.id, a));
  (backup.adjustments || []).forEach(a => {
    if (!adjustmentMap.has(a.id)) {
      adjustmentMap.set(a.id, a);
    }
  });

  return {
    ...current,
    dealers: Array.from(dealerMap.values()),
    purchases: Array.from(purchaseMap.values()),
    payments: Array.from(paymentMap.values()),
    adjustments: Array.from(adjustmentMap.values()),
    settings: {
      ...current.settings,
      ...(backup.settings || {}),
    },
  };
}

/**
 * Checks if a backup reminder is due (more than 7 days since last backup or never exported).
 */
export function isBackupReminderDue(lastExportDate?: string): { isDue: boolean; daysSince: number | null } {
  if (!lastExportDate) {
    return { isDue: true, daysSince: null };
  }
  const lastTime = new Date(lastExportDate).getTime();
  const now = Date.now();
  const diffDays = Math.floor((now - lastTime) / (1000 * 60 * 60 * 24));
  return { isDue: diffDays >= 7, daysSince: diffDays };
}

/**
 * Generates sample demo dataset for testing and verification without polluting live data unless requested.
 */
export function getSampleDemoDataset(): AppData {
  const today = new Date();
  const getPastDate = (daysAgo: number) => {
    const d = new Date(today.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    return d.toISOString().split('T')[0];
  };

  const sampleDealers: Dealer[] = [
    {
      id: 'DLR-1001',
      name: 'Prestige Kitchenware Ltd',
      contactPerson: 'Rajesh Sharma',
      phone: '+91 98200 12345',
      email: 'sales@prestige-appliances.com',
      address: 'Plot 45, Industrial Area Phase II, Bengaluru',
      gstin: '29AABCP1234F1Z8',
      openingBalance: 15000,
      openingBalanceType: 'PAYABLE',
      paymentTermsDays: 30,
      notes: 'Premier supplier for pressure cookers and induction cooktops.',
      isActive: true,
      createdAt: getPastDate(60),
      updatedAt: getPastDate(60),
    },
    {
      id: 'DLR-1002',
      name: 'Pigeon Home Solutions',
      contactPerson: 'Sunil Verma',
      phone: '+91 98450 67890',
      email: 'orders@pigeonappliances.in',
      address: '22 Warehousing Complex, Hosur Road, Bengaluru',
      gstin: '29AABCS5678G2Z1',
      openingBalance: 5000,
      openingBalanceType: 'ADVANCE',
      paymentTermsDays: 15,
      notes: 'Supplier for non-stick cookware and gas stoves. Regular monthly credit.',
      isActive: true,
      createdAt: getPastDate(45),
      updatedAt: getPastDate(45),
    },
    {
      id: 'DLR-1003',
      name: 'Bajaj Electricals Distribution',
      contactPerson: 'Mahesh Patel',
      phone: '+91 97110 54321',
      email: 'bajajdealers@mumbai.com',
      address: 'Charni Road East, Mumbai',
      gstin: '27AAACB0987K1Z4',
      openingBalance: 0,
      openingBalanceType: 'PAYABLE',
      paymentTermsDays: 21,
      notes: 'Mixer grinders, electric kettles, and water heaters.',
      isActive: true,
      createdAt: getPastDate(30),
      updatedAt: getPastDate(30),
    },
    {
      id: 'DLR-1004',
      name: 'Hawkins Cookers Depot',
      contactPerson: 'Anand Kulkarni',
      phone: '+91 98220 99887',
      email: 'anand.depot@hawkinscookers.com',
      address: 'Thane West Industrial Estate, Mumbai',
      gstin: '27AAACH1122M1Z9',
      openingBalance: 8000,
      openingBalanceType: 'PAYABLE',
      paymentTermsDays: 30,
      notes: 'Futura hard-anodised range and classic pressure cookers.',
      isActive: true,
      createdAt: getPastDate(50),
      updatedAt: getPastDate(50),
    },
  ];

  const samplePurchases: Purchase[] = [
    {
      id: 'PUR-1001',
      dealerId: 'DLR-1001',
      purchaseDate: getPastDate(40),
      supplierInvoiceNumber: 'INV/2026/089',
      items: [
        { id: 'item-1', description: 'Prestige Deluxe Alpha Cooker 5L', quantity: 15, unitPrice: 2200, amount: 33000 },
        { id: 'item-2', description: 'Prestige Induction Cooktop PIC 20.0', quantity: 10, unitPrice: 2800, amount: 28000 },
      ],
      subtotal: 61000,
      discount: 1000,
      taxRate: 18,
      taxAmount: 10800,
      finalAmount: 70800,
      dueDate: getPastDate(10), // Overdue by 10 days
      notes: 'Pre-festival replenishment order',
      isReversed: false,
      createdAt: getPastDate(40),
      updatedAt: getPastDate(40),
    },
    {
      id: 'PUR-1002',
      dealerId: 'DLR-1002',
      purchaseDate: getPastDate(20),
      supplierInvoiceNumber: 'PGN-5431',
      items: [
        { id: 'item-3', description: 'Pigeon 3-Burner Glass Top Gas Stove', quantity: 8, unitPrice: 3200, amount: 25600 },
      ],
      subtotal: 25600,
      discount: 600,
      taxRate: 18,
      taxAmount: 4500,
      finalAmount: 29500,
      dueDate: getPastDate(5), // Overdue by 5 days
      notes: 'High demand gas stove models',
      isReversed: false,
      createdAt: getPastDate(20),
      updatedAt: getPastDate(20),
    },
    {
      id: 'PUR-1003',
      dealerId: 'DLR-1003',
      purchaseDate: getPastDate(12),
      supplierInvoiceNumber: 'BJJ-9801',
      items: [
        { id: 'item-4', description: 'Bajaj GX-1 500W Mixer Grinder', quantity: 12, unitPrice: 1950, amount: 23400 },
        { id: 'item-5', description: 'Bajaj 1.5L Stainless Steel Cordless Kettle', quantity: 20, unitPrice: 850, amount: 17000 },
      ],
      subtotal: 40400,
      discount: 400,
      taxRate: 18,
      taxAmount: 7200,
      finalAmount: 47200,
      dueDate: getPastDate(-9), // Due in 9 days
      notes: 'Diwali kitchen appliances batch',
      isReversed: false,
      createdAt: getPastDate(12),
      updatedAt: getPastDate(12),
    },
  ];

  const samplePayments: Payment[] = [
    {
      id: 'PAY-1001',
      dealerId: 'DLR-1001',
      paymentDate: getPastDate(25),
      amount: 40000,
      paymentMethod: 'Bank Transfer',
      referenceNumber: 'NEFT/HDFC/9981203',
      notes: 'Part payment against INV/2026/089',
      allocations: [{ purchaseId: 'PUR-1001', amount: 40000 }],
      isReversed: false,
      createdAt: getPastDate(25),
      updatedAt: getPastDate(25),
    },
    {
      id: 'PAY-1002',
      dealerId: 'DLR-1002',
      paymentDate: getPastDate(15),
      amount: 20000,
      paymentMethod: 'UPI',
      referenceNumber: 'UPI/402918847129',
      notes: 'Part settlement for PGN-5431',
      allocations: [{ purchaseId: 'PUR-1002', amount: 20000 }],
      isReversed: false,
      createdAt: getPastDate(15),
      updatedAt: getPastDate(15),
    },
  ];

  const sampleAdjustments: Adjustment[] = [
    {
      id: 'ADJ-1001',
      dealerId: 'DLR-1001',
      date: getPastDate(18),
      type: 'CREDIT_NOTE',
      amount: 2200,
      referenceNumber: 'CN-PRESTIGE-12',
      reason: '1 defective cooker returned with transit gasket crack',
      isReversed: false,
      createdAt: getPastDate(18),
    },
  ];

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportAppName: APP_NAME_IDENTIFIER,
    exportedAt: new Date().toISOString(),
    settings: {
      ...DEFAULT_SETTINGS,
      lastBackupExportDate: getPastDate(2),
    },
    dealers: sampleDealers,
    purchases: samplePurchases,
    payments: samplePayments,
    adjustments: sampleAdjustments,
  };
}
