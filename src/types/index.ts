export type BalanceType = 'PAYABLE' | 'ADVANCE';

export type PaymentMethod = 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque' | 'Other';

export type AdjustmentType = 'DEBIT_NOTE' | 'CREDIT_NOTE';

export type InvoicePaymentStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'REVERSED';

export interface Dealer {
  id: string; // e.g., DLR-1001
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  gstin?: string;
  openingBalance: number; // Stored as positive number
  openingBalanceType: BalanceType; // 'PAYABLE' (we owe them) or 'ADVANCE' (they owe us / credit)
  paymentTermsDays: number; // e.g., 30
  notes: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface Purchase {
  id: string; // e.g., PUR-1001
  dealerId: string;
  purchaseDate: string; // YYYY-MM-DD
  supplierInvoiceNumber: string;
  items: PurchaseItem[];
  subtotal: number;
  discount: number;
  taxRate: number; // e.g., 0, 5, 12, 18, 28
  taxAmount: number;
  finalAmount: number;
  dueDate: string; // YYYY-MM-DD
  notes: string;
  isReversed: boolean;
  reversalReason?: string;
  reversalDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentAllocation {
  purchaseId: string;
  amount: number;
}

export interface Payment {
  id: string; // e.g., PAY-1001
  dealerId: string;
  paymentDate: string; // YYYY-MM-DD
  amount: number;
  paymentMethod: PaymentMethod;
  referenceNumber: string; // UTR, Cheque #, etc.
  notes: string;
  allocations: PaymentAllocation[];
  isReversed: boolean;
  reversalReason?: string;
  reversalDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Adjustment {
  id: string; // e.g., ADJ-1001
  dealerId: string;
  date: string; // YYYY-MM-DD
  type: AdjustmentType; // DEBIT_NOTE (increases payable), CREDIT_NOTE (reduces payable, e.g. return)
  amount: number;
  referenceNumber: string;
  reason: string;
  isReversed: boolean;
  reversalReason?: string;
  reversalDate?: string;
  createdAt: string;
}

export interface BusinessSettings {
  businessName: string;
  tagline: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  gstin: string;
  currencySymbol: string;
  defaultCreditPeriodDays: number;
  lastBackupExportDate?: string;
  hasDismissedFirstUseNotice?: boolean;
}

export interface AppData {
  schemaVersion: number;
  exportAppName: string;
  exportedAt?: string;
  settings: BusinessSettings;
  dealers: Dealer[];
  purchases: Purchase[];
  payments: Payment[];
  adjustments: Adjustment[];
}

export interface DealerBalanceSummary {
  dealerId: string;
  dealerName: string;
  contactPerson: string;
  phone: string;
  isActive: boolean;
  openingBalance: number;
  openingBalanceType: BalanceType;
  totalPurchases: number;
  totalPayments: number;
  totalDebitAdjustments: number;
  totalCreditAdjustments: number;
  netBalance: number; // >0 means we owe dealer, <0 means dealer holds advance
  payableAmount: number; // Math.max(0, netBalance)
  advanceAmount: number; // Math.max(0, -netBalance)
  overdueAmount: number;
  oldestUnpaidInvoiceDate: string | null;
  lastPaymentDate: string | null;
  lastPurchaseDate: string | null;
  unpaidInvoiceCount: number;
}

export interface LedgerEntry {
  id: string;
  date: string;
  type: 'OPENING_BALANCE' | 'PURCHASE' | 'PAYMENT' | 'DEBIT_NOTE' | 'CREDIT_NOTE' | 'REVERSAL';
  reference: string;
  description: string;
  debit: number; // increases dealer payable (Purchase, Debit Note)
  credit: number; // decreases dealer payable (Payment, Credit Note)
  runningBalance: number; // positive = payable, negative = advance
  isReversed?: boolean;
}

export interface InvoiceWithStatus extends Purchase {
  dealerName: string;
  paidAmount: number;
  remainingAmount: number;
  status: InvoicePaymentStatus;
  daysOverdue: number;
}
