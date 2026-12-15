import {
  Dealer,
  Purchase,
  Payment,
  Adjustment,
  DealerBalanceSummary,
  LedgerEntry,
  InvoiceWithStatus,
  InvoicePaymentStatus
} from '../types';
import {
  toPaise,
  fromPaise,
  roundCurrency,
  addCurrency,
  subtractCurrency
} from './currency';

/**
 * Calculates the balance summary for a single dealer.
 * All calculations use integer paise to guarantee 100% financial accuracy.
 */
export function calculateDealerSummary(
  dealer: Dealer,
  purchases: Purchase[],
  payments: Payment[],
  adjustments: Adjustment[]
): DealerBalanceSummary {
  const dealerPurchases = purchases.filter(p => p.dealerId === dealer.id && !p.isReversed);
  const dealerPayments = payments.filter(p => p.dealerId === dealer.id && !p.isReversed);
  const dealerAdjustments = adjustments.filter(a => a.dealerId === dealer.id && !a.isReversed);

  // Opening balance in paise: positive if PAYABLE (we owe), negative if ADVANCE (dealer owes / credit)
  let balancePaise = dealer.openingBalanceType === 'PAYABLE'
    ? toPaise(dealer.openingBalance)
    : -toPaise(dealer.openingBalance);

  let totalPurchasesPaise = 0;
  for (const pur of dealerPurchases) {
    const amountPaise = toPaise(pur.finalAmount);
    totalPurchasesPaise += amountPaise;
    balancePaise += amountPaise;
  }

  let totalDebitAdjPaise = 0;
  let totalCreditAdjPaise = 0;
  for (const adj of dealerAdjustments) {
    const adjPaise = toPaise(adj.amount);
    if (adj.type === 'DEBIT_NOTE') {
      totalDebitAdjPaise += adjPaise;
      balancePaise += adjPaise;
    } else {
      totalCreditAdjPaise += adjPaise;
      balancePaise -= adjPaise;
    }
  }

  let totalPaymentsPaise = 0;
  for (const pay of dealerPayments) {
    const payPaise = toPaise(pay.amount);
    totalPaymentsPaise += payPaise;
    balancePaise -= payPaise;
  }

  const netBalance = fromPaise(balancePaise);
  const payableAmount = netBalance > 0 ? netBalance : 0;
  const advanceAmount = netBalance < 0 ? Math.abs(netBalance) : 0;

  // Invoice status & overdue analysis
  const invoices = getInvoicesWithStatus(dealer, purchases, payments);
  let overdueAmountPaise = 0;
  let oldestUnpaidInvoiceDate: string | null = null;
  let unpaidInvoiceCount = 0;

  const sortedInvoices = [...invoices].sort(
    (a, b) => new Date(a.purchaseDate).getTime() - new Date(b.purchaseDate).getTime()
  );

  for (const inv of sortedInvoices) {
    if (inv.remainingAmount > 0) {
      unpaidInvoiceCount++;
      if (!oldestUnpaidInvoiceDate) {
        oldestUnpaidInvoiceDate = inv.purchaseDate;
      }
      if (inv.status === 'OVERDUE') {
        overdueAmountPaise += toPaise(inv.remainingAmount);
      }
    }
  }

  // Find last payment and purchase dates
  let lastPaymentDate: string | null = null;
  if (dealerPayments.length > 0) {
    const sortedPayments = [...dealerPayments].sort(
      (a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime()
    );
    lastPaymentDate = sortedPayments[0].paymentDate;
  }

  let lastPurchaseDate: string | null = null;
  if (dealerPurchases.length > 0) {
    const sortedPurchases = [...dealerPurchases].sort(
      (a, b) => new Date(b.purchaseDate).getTime() - new Date(a.purchaseDate).getTime()
    );
    lastPurchaseDate = sortedPurchases[0].purchaseDate;
  }

  return {
    dealerId: dealer.id,
    dealerName: dealer.name,
    contactPerson: dealer.contactPerson,
    phone: dealer.phone,
    isActive: dealer.isActive,
    openingBalance: dealer.openingBalance,
    openingBalanceType: dealer.openingBalanceType,
    totalPurchases: fromPaise(totalPurchasesPaise),
    totalPayments: fromPaise(totalPaymentsPaise),
    totalDebitAdjustments: fromPaise(totalDebitAdjPaise),
    totalCreditAdjustments: fromPaise(totalCreditAdjPaise),
    netBalance: roundCurrency(netBalance),
    payableAmount: roundCurrency(payableAmount),
    advanceAmount: roundCurrency(advanceAmount),
    overdueAmount: fromPaise(overdueAmountPaise),
    oldestUnpaidInvoiceDate,
    lastPaymentDate,
    lastPurchaseDate,
    unpaidInvoiceCount,
  };
}

/**
 * Calculates paid and remaining amounts for purchases, incorporating payment allocations
 * and auto-FIFO allocation for unallocated payments.
 */
export function getInvoicesWithStatus(
  dealer: Dealer,
  purchases: Purchase[],
  payments: Payment[]
): InvoiceWithStatus[] {
  const dealerPurchases = purchases.filter(p => p.dealerId === dealer.id);
  const activePayments = payments.filter(p => p.dealerId === dealer.id && !p.isReversed);

  // Map to track allocated paise per invoice
  const allocatedMap: Record<string, number> = {};
  for (const pur of dealerPurchases) {
    allocatedMap[pur.id] = 0;
  }

  let totalAllocatedPaise = 0;
  let totalPaymentsPaise = 0;

  for (const pay of activePayments) {
    totalPaymentsPaise += toPaise(pay.amount);
    if (pay.allocations && pay.allocations.length > 0) {
      for (const alloc of pay.allocations) {
        if (allocatedMap[alloc.purchaseId] !== undefined) {
          const allocPaise = toPaise(alloc.amount);
          allocatedMap[alloc.purchaseId] += allocPaise;
          totalAllocatedPaise += allocPaise;
        }
      }
    }
  }

  // Any unallocated payment amount is distributed FIFO to oldest unpaid invoices
  let unallocatedPaise = Math.max(0, totalPaymentsPaise - totalAllocatedPaise);

  // Also if dealer had an opening balance of ADVANCE, that advance credits the oldest bills
  if (dealer.openingBalanceType === 'ADVANCE') {
    unallocatedPaise += toPaise(dealer.openingBalance);
  }

  const sortedPurchases = [...dealerPurchases].sort(
    (a, b) => new Date(a.purchaseDate).getTime() - new Date(b.purchaseDate).getTime()
  );

  const todayStr = new Date().toISOString().split('T')[0];
  const todayTime = new Date(todayStr).getTime();

  return sortedPurchases.map(pur => {
    if (pur.isReversed) {
      return {
        ...pur,
        dealerName: dealer.name,
        paidAmount: 0,
        remainingAmount: 0,
        status: 'REVERSED',
        daysOverdue: 0,
      };
    }

    const totalBillPaise = toPaise(pur.finalAmount);
    let paidPaise = allocatedMap[pur.id] || 0;

    // Apply unallocated surplus if bill is not fully covered yet
    if (paidPaise < totalBillPaise && unallocatedPaise > 0) {
      const neededPaise = totalBillPaise - paidPaise;
      const appliedPaise = Math.min(neededPaise, unallocatedPaise);
      paidPaise += appliedPaise;
      unallocatedPaise -= appliedPaise;
    }

    // Ensure we don't exceed bill amount for remaining calculation
    const effectivePaidPaise = Math.min(totalBillPaise, paidPaise);
    const remainingPaise = Math.max(0, totalBillPaise - effectivePaidPaise);

    let status: InvoicePaymentStatus = 'UNPAID';
    if (remainingPaise === 0) {
      status = 'PAID';
    } else if (effectivePaidPaise > 0) {
      status = 'PARTIALLY_PAID';
    }

    const dueTime = new Date(pur.dueDate).getTime();
    const isPastDue = todayTime > dueTime;
    const daysOverdue = isPastDue && remainingPaise > 0
      ? Math.floor((todayTime - dueTime) / (1000 * 60 * 60 * 24))
      : 0;

    if (daysOverdue > 0 && status !== 'PAID') {
      status = 'OVERDUE';
    }

    return {
      ...pur,
      dealerName: dealer.name,
      paidAmount: fromPaise(effectivePaidPaise),
      remainingAmount: fromPaise(remainingPaise),
      status,
      daysOverdue,
    };
  });
}

/**
 * Builds a chronological ledger statement for a dealer with running balance.
 */
export function generateDealerLedger(
  dealer: Dealer,
  purchases: Purchase[],
  payments: Payment[],
  adjustments: Adjustment[],
  startDate?: string,
  endDate?: string
): {
  openingBalanceAtStart: { amount: number; type: 'PAYABLE' | 'ADVANCE' };
  entries: LedgerEntry[];
  closingBalance: { amount: number; type: 'PAYABLE' | 'ADVANCE' };
  totalDebits: number;
  totalCredits: number;
} {
  // Raw chronological events
  interface RawEvent {
    id: string;
    date: string;
    type: 'PURCHASE' | 'PAYMENT' | 'DEBIT_NOTE' | 'CREDIT_NOTE';
    reference: string;
    description: string;
    debit: number;
    credit: number;
    isReversed?: boolean;
    reversalReason?: string;
  }

  const events: RawEvent[] = [];

  // Purchases (Debit to dealer account -> increases what we owe)
  for (const pur of purchases.filter(p => p.dealerId === dealer.id)) {
    events.push({
      id: pur.id,
      date: pur.purchaseDate,
      type: 'PURCHASE',
      reference: pur.supplierInvoiceNumber || pur.id,
      description: pur.notes ? `Purchase: ${pur.notes}` : `Purchase Invoice #${pur.supplierInvoiceNumber || pur.id}`,
      debit: pur.finalAmount,
      credit: 0,
      isReversed: pur.isReversed,
      reversalReason: pur.reversalReason,
    });
  }

  // Payments (Credit to dealer account -> reduces what we owe)
  for (const pay of payments.filter(p => p.dealerId === dealer.id)) {
    events.push({
      id: pay.id,
      date: pay.paymentDate,
      type: 'PAYMENT',
      reference: pay.referenceNumber || pay.id,
      description: `Payment via ${pay.paymentMethod}${pay.notes ? ` (${pay.notes})` : ''}`,
      debit: 0,
      credit: pay.amount,
      isReversed: pay.isReversed,
      reversalReason: pay.reversalReason,
    });
  }

  // Adjustments
  for (const adj of adjustments.filter(a => a.dealerId === dealer.id)) {
    const isDebit = adj.type === 'DEBIT_NOTE';
    events.push({
      id: adj.id,
      date: adj.date,
      type: isDebit ? 'DEBIT_NOTE' : 'CREDIT_NOTE',
      reference: adj.referenceNumber || adj.id,
      description: `${isDebit ? 'Debit Note' : 'Credit Note'}: ${adj.reason}`,
      debit: isDebit ? adj.amount : 0,
      credit: isDebit ? 0 : adj.amount,
      isReversed: adj.isReversed,
      reversalReason: adj.reversalReason,
    });
  }

  // Sort events chronologically
  events.sort((a, b) => {
    const diff = new Date(a.date).getTime() - new Date(b.date).getTime();
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });

  // Calculate opening balance at startDate
  let runningPaise = dealer.openingBalanceType === 'PAYABLE'
    ? toPaise(dealer.openingBalance)
    : -toPaise(dealer.openingBalance);

  let openingBalanceAtStartPaise = runningPaise;

  const filteredEntries: LedgerEntry[] = [];
  let totalDebitsPaise = 0;
  let totalCreditsPaise = 0;

  for (const ev of events) {
    const isBeforeStart = startDate && ev.date < startDate;
    const isAfterEnd = endDate && ev.date > endDate;

    const eventDebitPaise = ev.isReversed ? 0 : toPaise(ev.debit);
    const eventCreditPaise = ev.isReversed ? 0 : toPaise(ev.credit);

    if (isBeforeStart) {
      runningPaise += eventDebitPaise - eventCreditPaise;
      openingBalanceAtStartPaise = runningPaise;
      continue;
    }

    if (isAfterEnd) {
      continue;
    }

    // In current date range
    runningPaise += eventDebitPaise - eventCreditPaise;
    totalDebitsPaise += eventDebitPaise;
    totalCreditsPaise += eventCreditPaise;

    filteredEntries.push({
      id: ev.id,
      date: ev.date,
      type: ev.type,
      reference: ev.reference,
      description: ev.isReversed ? `${ev.description} [REVERSED: ${ev.reversalReason || 'Cancelled'}]` : ev.description,
      debit: ev.debit,
      credit: ev.credit,
      runningBalance: fromPaise(runningPaise),
      isReversed: ev.isReversed,
    });
  }

  const closingAmount = fromPaise(runningPaise);

  return {
    openingBalanceAtStart: {
      amount: fromPaise(Math.abs(openingBalanceAtStartPaise)),
      type: openingBalanceAtStartPaise >= 0 ? 'PAYABLE' : 'ADVANCE',
    },
    entries: filteredEntries,
    closingBalance: {
      amount: Math.abs(closingAmount),
      type: closingAmount >= 0 ? 'PAYABLE' : 'ADVANCE',
    },
    totalDebits: fromPaise(totalDebitsPaise),
    totalCredits: fromPaise(totalCreditsPaise),
  };
}

/**
 * Calculates global summary for the business dashboard.
 */
export function calculateGlobalDashboard(
  dealers: Dealer[],
  purchases: Purchase[],
  payments: Payment[],
  adjustments: Adjustment[],
  filters?: { startDate?: string; endDate?: string; dealerId?: string }
) {
  let targetDealers = dealers;
  if (filters?.dealerId && filters.dealerId !== 'ALL') {
    targetDealers = dealers.filter(d => d.id === filters.dealerId);
  }

  let filteredPurchases = purchases.filter(p => !p.isReversed);
  let filteredPayments = payments.filter(p => !p.isReversed);

  if (filters?.dealerId && filters.dealerId !== 'ALL') {
    filteredPurchases = filteredPurchases.filter(p => p.dealerId === filters.dealerId);
    filteredPayments = filteredPayments.filter(p => p.dealerId === filters.dealerId);
  }

  if (filters?.startDate) {
    filteredPurchases = filteredPurchases.filter(p => p.purchaseDate >= filters.startDate!);
    filteredPayments = filteredPayments.filter(p => p.paymentDate >= filters.startDate!);
  }

  if (filters?.endDate) {
    filteredPurchases = filteredPurchases.filter(p => p.purchaseDate <= filters.endDate!);
    filteredPayments = filteredPayments.filter(p => p.paymentDate <= filters.endDate!);
  }

  const dealerSummaries = targetDealers.map(d =>
    calculateDealerSummary(d, purchases, payments, adjustments)
  );

  let totalPayablePaise = 0;
  let totalAdvancePaise = 0;
  let totalOverduePaise = 0;
  let dealersWithDebtCount = 0;

  for (const s of dealerSummaries) {
    if (s.payableAmount > 0) {
      dealersWithDebtCount++;
      totalPayablePaise += toPaise(s.payableAmount);
    }
    if (s.advanceAmount > 0) {
      totalAdvancePaise += toPaise(s.advanceAmount);
    }
    totalOverduePaise += toPaise(s.overdueAmount);
  }

  const totalPurchasesAmount = filteredPurchases.reduce(
    (sum, p) => addCurrency(sum, p.finalAmount),
    0
  );
  const totalPaymentsAmount = filteredPayments.reduce(
    (sum, p) => addCurrency(sum, p.amount),
    0
  );

  // Calculate monthly purchases vs payments for the last 6 months
  const monthsMap: Record<string, { month: string; purchases: number; payments: number }> = {};
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const monthName = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
    monthsMap[key] = { month: monthName, purchases: 0, payments: 0 };
  }

  for (const p of purchases) {
    if (p.isReversed) continue;
    if (filters?.dealerId && filters.dealerId !== 'ALL' && p.dealerId !== filters.dealerId) continue;
    const key = p.purchaseDate.substring(0, 7);
    if (monthsMap[key]) {
      monthsMap[key].purchases = addCurrency(monthsMap[key].purchases, p.finalAmount);
    }
  }

  for (const pay of payments) {
    if (pay.isReversed) continue;
    if (filters?.dealerId && filters.dealerId !== 'ALL' && pay.dealerId !== filters.dealerId) continue;
    const key = pay.paymentDate.substring(0, 7);
    if (monthsMap[key]) {
      monthsMap[key].payments = addCurrency(monthsMap[key].payments, pay.amount);
    }
  }

  return {
    totalPurchases: totalPurchasesAmount,
    totalPayments: totalPaymentsAmount,
    totalOutstandingPayable: fromPaise(totalPayablePaise),
    totalAdvanceCredit: fromPaise(totalAdvancePaise),
    totalDealers: targetDealers.length,
    activeDealersCount: targetDealers.filter(d => d.isActive).length,
    dealersWithDebtCount,
    totalOverdueAmount: fromPaise(totalOverduePaise),
    dealerSummaries,
    monthlyChartData: Object.values(monthsMap),
  };
}
