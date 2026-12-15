import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BusinessSettings, Dealer, Purchase, Payment, Adjustment } from '../types';
import { formatINR, numberToWordsINR } from './currency';

/**
 * Format currency specifically for jsPDF without unicode glyph issues.
 * Replaces the unicode Rupee symbol with "Rs." so PDF readers never render garbled characters.
 */
export function formatPDFRs(amount: number | null | undefined, showPrefix: boolean = true): string {
  if (amount === null || amount === undefined || isNaN(amount)) {
    return showPrefix ? 'Rs. 0.00' : '0.00';
  }
  const formatted = formatINR(Math.abs(amount), { showSymbol: false });
  const prefix = showPrefix ? 'Rs. ' : '';
  if (amount < 0) {
    return `-${prefix}${formatted}`;
  }
  return `${prefix}${formatted}`;
}

const PAGE_WIDTH = 595.28; // A4 pt
const PAGE_HEIGHT = 841.89; // A4 pt
const MARGIN_LEFT = 36;
const MARGIN_RIGHT = 36;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT; // 523.28 pt

/**
 * Renders a formal, professional commercial bill header with double border.
 */
function renderDocumentHeader(
  doc: jsPDF,
  settings: BusinessSettings,
  documentTitle: string,
  subtitle?: string
): number {
  // Outer decorative border
  doc.setDrawColor(30, 41, 59); // slate-800
  doc.setLineWidth(1.2);
  doc.rect(MARGIN_LEFT, 28, CONTENT_WIDTH, PAGE_HEIGHT - 56);

  // Inner thin border for authentic invoice feel
  doc.setDrawColor(226, 232, 240); // slate-200
  doc.setLineWidth(0.5);
  doc.rect(MARGIN_LEFT + 2, 30, CONTENT_WIDTH - 4, PAGE_HEIGHT - 60);

  // Shop Header Top Section
  doc.setFillColor(248, 250, 252); // slate-50
  doc.rect(MARGIN_LEFT + 2.5, 30.5, CONTENT_WIDTH - 5, 68, 'F');

  // Business Name
  doc.setTextColor(15, 23, 42); // slate-900
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text((settings.businessName || 'JYOTI KITCHEN AND HOME APPLIANCES').toUpperCase(), PAGE_WIDTH / 2, 50, {
    align: 'center',
  });

  // Tagline / Nature of business
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105); // slate-600
  doc.text(
    settings.tagline || 'Dealers & Suppliers Ledger | Wholesale & Retail Home Appliances',
    PAGE_WIDTH / 2,
    62,
    { align: 'center' }
  );

  // Address and contact details
  doc.setFontSize(8);
  doc.text(
    `${settings.address || ''} | Tel: ${settings.phone || 'N/A'} | Email: ${settings.email || 'N/A'}`,
    PAGE_WIDTH / 2,
    73,
    { align: 'center' }
  );

  // GSTIN & State Code banner
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 41, 59);
  doc.text(`GSTIN: ${settings.gstin || 'UNREGISTERED'}`, PAGE_WIDTH / 2, 85, { align: 'center' });

  // Document Title Ribbon Bar
  doc.setFillColor(30, 41, 59); // slate-800
  doc.rect(MARGIN_LEFT + 2.5, 98.5, CONTENT_WIDTH - 5, 22, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(documentTitle.toUpperCase(), PAGE_WIDTH / 2, 113, { align: 'center' });

  return 125;
}

/**
 * Adds an official Authorised Signatory block at the bottom of the page.
 */
function renderSignatoryFooter(doc: jsPDF, settings: BusinessSettings, yPos: number) {
  const footerY = Math.max(yPos + 20, PAGE_HEIGHT - 95);

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.5);
  doc.line(MARGIN_LEFT + 10, footerY - 10, MARGIN_LEFT + CONTENT_WIDTH - 10, footerY - 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);

  // Left side signature: receiver or verified
  doc.line(MARGIN_LEFT + 20, footerY + 35, MARGIN_LEFT + 150, footerY + 35);
  doc.text('Checked & Verified By', MARGIN_LEFT + 85, footerY + 46, { align: 'center' });

  // Right side: Authorized Signatory
  const rightX = MARGIN_LEFT + CONTENT_WIDTH - 150;
  doc.line(rightX, footerY + 35, rightX + 130, footerY + 35);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`For ${settings.businessName}`, rightX + 65, footerY + 46, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('Authorised Signatory', rightX + 65, footerY + 55, { align: 'center' });

  // Bottom Notice
  doc.setFontSize(6.5);
  doc.setTextColor(148, 163, 184);
  const now = new Date();
  doc.text(
    `This is a computer-generated commercial statement | Generated: ${now.toLocaleDateString('en-IN')} ${now.toLocaleTimeString('en-IN')} | JYOTI Dealer Accounts`,
    PAGE_WIDTH / 2,
    PAGE_HEIGHT - 34,
    { align: 'center' }
  );
}

/**
 * 1. Generates Authentic Commercial Dealer Statement PDF
 */
export function generateDealerStatementPDF(
  dealer: Dealer,
  ledger: {
    openingBalanceAtStart: { amount: number; type: 'PAYABLE' | 'ADVANCE' };
    entries: any[];
    closingBalance: { amount: number; type: 'PAYABLE' | 'ADVANCE' };
    totalDebits: number;
    totalCredits: number;
  },
  settings: BusinessSettings,
  startDate?: string,
  endDate?: string
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const startY = renderDocumentHeader(doc, settings, 'DEALER STATEMENT OF ACCOUNT');

  // Party Details Box (Side-by-side, 2 clean rounded boxes)
  const boxY = startY + 5;
  const boxHeight = 72;
  const halfWidth = (CONTENT_WIDTH - 15) / 2;

  // Left Box: Supplier Details
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.6);
  doc.roundedRect(MARGIN_LEFT + 5, boxY, halfWidth, boxHeight, 3, 3, 'FD');

  // Left Box Title
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(MARGIN_LEFT + 5, boxY, halfWidth, 16, 3, 3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('SUPPLIER / DEALER PARTICULARS', MARGIN_LEFT + 10, boxY + 11);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(dealer.name, MARGIN_LEFT + 10, boxY + 28);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Dealer ID: ${dealer.id} | Contact: ${dealer.contactPerson || 'Office'}`, MARGIN_LEFT + 10, boxY + 40);
  doc.text(`Address: ${dealer.address || 'Address on file'}`, MARGIN_LEFT + 10, boxY + 51, {
    maxWidth: halfWidth - 15,
  });
  doc.text(`Phone: ${dealer.phone || 'N/A'} | GSTIN: ${dealer.gstin || 'Unregistered'}`, MARGIN_LEFT + 10, boxY + 63);

  // Right Box: Account & Statement Terms
  const rightBoxX = MARGIN_LEFT + 5 + halfWidth + 5;
  doc.roundedRect(rightBoxX, boxY, halfWidth, boxHeight, 3, 3, 'FD');

  doc.setFillColor(241, 245, 249);
  doc.roundedRect(rightBoxX, boxY, halfWidth, 16, 3, 3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('STATEMENT PERIOD & LEDGER TERMS', rightBoxX + 5, boxY + 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);

  doc.text('Statement Period:', rightBoxX + 5, boxY + 28);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`${startDate || 'Genesis'} to ${endDate || 'Present'}`, rightBoxX + 90, boxY + 28);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Opening Balance:', rightBoxX + 5, boxY + 41);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(
    `${formatPDFRs(ledger.openingBalanceAtStart.amount)} (${ledger.openingBalanceAtStart.type})`,
    rightBoxX + 90,
    boxY + 41
  );

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Credit Terms:', rightBoxX + 5, boxY + 54);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`${dealer.paymentTermsDays || 30} Days`, rightBoxX + 90, boxY + 54);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Account Status:', rightBoxX + 5, boxY + 66);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(dealer.isActive ? 22 : 100, dealer.isActive ? 101 : 116, dealer.isActive ? 52 : 139);
  doc.text(dealer.isActive ? 'Active Supplier' : 'Inactive', rightBoxX + 90, boxY + 66);

  // Ledger Table
  const tableData = ledger.entries.map((e, idx) => [
    e.date,
    e.type,
    e.reference || '-',
    e.description || '-',
    e.debit > 0 ? formatPDFRs(e.debit, false) : '-',
    e.credit > 0 ? formatPDFRs(e.credit, false) : '-',
    `${formatPDFRs(Math.abs(e.runningBalance), false)} ${e.runningBalance > 0 ? 'Dr' : e.runningBalance < 0 ? 'Cr' : ''}`,
  ]);

  autoTable(doc, {
    startY: boxY + boxHeight + 8,
    head: [['Date', 'Type', 'Ref / Inv #', 'Particulars / Description', 'Debit (Rs.)', 'Credit (Rs.)', 'Net Balance (Rs.)']],
    body: tableData.length > 0 ? tableData : [['-', '-', '-', 'No transactions recorded in this date range.', '-', '-', '-']],
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'left',
      cellPadding: 4,
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: [30, 41, 59],
      cellPadding: 3.5,
      lineWidth: 0.4,
      lineColor: [226, 232, 240],
    },
    columnStyles: {
      0: { cellWidth: 55 },
      1: { cellWidth: 60 },
      2: { cellWidth: 65 },
      3: { cellWidth: 153 },
      4: { cellWidth: 60, halign: 'right' },
      5: { cellWidth: 60, halign: 'right' },
      6: { cellWidth: 65, halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: MARGIN_LEFT + 5, right: MARGIN_RIGHT + 5 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 350;

  // Two-column Summary Box (Never overlaps!)
  const summaryBoxY = finalY + 8;
  const summaryHeight = 52;
  const summaryWidth = CONTENT_WIDTH - 10;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.6);
  doc.roundedRect(MARGIN_LEFT + 5, summaryBoxY, summaryWidth, summaryHeight, 3, 3, 'FD');

  // Left Column: Words and statement note
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('CLOSING BALANCE IN WORDS:', MARGIN_LEFT + 12, summaryBoxY + 14);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  const words = numberToWordsINR(ledger.closingBalance.amount);
  doc.text(words, MARGIN_LEFT + 12, summaryBoxY + 25, { maxWidth: 280 });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    '* Please notify us within 7 days if any discrepancies are found in this ledger.',
    MARGIN_LEFT + 12,
    summaryBoxY + 44
  );

  // Right Column: Precise totals table
  const rightSumX = MARGIN_LEFT + summaryWidth - 190;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);

  doc.text('Total Debits (Purchases):', rightSumX, summaryBoxY + 14);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(formatPDFRs(ledger.totalDebits), MARGIN_LEFT + summaryWidth - 10, summaryBoxY + 14, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Total Credits (Payments):', rightSumX, summaryBoxY + 26);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(22, 101, 52);
  doc.text(formatPDFRs(ledger.totalCredits), MARGIN_LEFT + summaryWidth - 10, summaryBoxY + 26, { align: 'right' });

  // Prominent Closing Balance Row
  doc.setFillColor(254, 242, 242); // rose-50 or emerald-50
  if (ledger.closingBalance.type === 'ADVANCE') {
    doc.setFillColor(240, 253, 244); // emerald-50
  }
  doc.rect(rightSumX - 4, summaryBoxY + 33, 194, 16, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  if (ledger.closingBalance.type === 'PAYABLE') {
    doc.setTextColor(185, 28, 28); // rose-700
    doc.text('NET CLOSING PAYABLE:', rightSumX, summaryBoxY + 44);
  } else {
    doc.setTextColor(21, 128, 61); // emerald-700
    doc.text('ADVANCE CREDIT BALANCE:', rightSumX, summaryBoxY + 44);
  }
  doc.text(formatPDFRs(ledger.closingBalance.amount), MARGIN_LEFT + summaryWidth - 10, summaryBoxY + 44, {
    align: 'right',
  });

  renderSignatoryFooter(doc, settings, summaryBoxY + summaryHeight);

  return doc;
}

/**
 * 2. Generates Official Purchase Inward Bill / Voucher PDF
 */
export function generatePurchaseVoucherPDF(
  purchase: Purchase,
  dealer: Dealer | undefined,
  settings: BusinessSettings
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const startY = renderDocumentHeader(doc, settings, 'PURCHASE INWARD VOUCHER');

  const boxY = startY + 5;
  const boxHeight = 72;
  const halfWidth = (CONTENT_WIDTH - 15) / 2;

  // Left Box: Supplier
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.6);
  doc.roundedRect(MARGIN_LEFT + 5, boxY, halfWidth, boxHeight, 3, 3, 'FD');

  doc.setFillColor(241, 245, 249);
  doc.roundedRect(MARGIN_LEFT + 5, boxY, halfWidth, 16, 3, 3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('SUPPLIER / VENDOR DETAILS', MARGIN_LEFT + 10, boxY + 11);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(dealer?.name || purchase.dealerId, MARGIN_LEFT + 10, boxY + 28);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Address: ${dealer?.address || 'Address on record'}`, MARGIN_LEFT + 10, boxY + 40, {
    maxWidth: halfWidth - 15,
  });
  doc.text(`GSTIN: ${dealer?.gstin || 'N/A'} | Tel: ${dealer?.phone || 'N/A'}`, MARGIN_LEFT + 10, boxY + 52);
  doc.text(`Contact: ${dealer?.contactPerson || 'Office'}`, MARGIN_LEFT + 10, boxY + 64);

  // Right Box: Bill Details
  const rightBoxX = MARGIN_LEFT + 5 + halfWidth + 5;
  doc.roundedRect(rightBoxX, boxY, halfWidth, boxHeight, 3, 3, 'FD');

  doc.setFillColor(241, 245, 249);
  doc.roundedRect(rightBoxX, boxY, halfWidth, 16, 3, 3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('INVOICE & INWARD INFORMATION', rightBoxX + 5, boxY + 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);

  doc.text('Voucher System ID:', rightBoxX + 5, boxY + 28);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(purchase.id, rightBoxX + 100, boxY + 28);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Supplier Invoice #:', rightBoxX + 5, boxY + 40);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(purchase.supplierInvoiceNumber || 'N/A', rightBoxX + 100, boxY + 40);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Bill Date:', rightBoxX + 5, boxY + 52);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(purchase.purchaseDate, rightBoxX + 100, boxY + 52);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Payment Due Date:', rightBoxX + 5, boxY + 64);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(purchase.dueDate || purchase.purchaseDate, rightBoxX + 100, boxY + 64);

  // Items Table
  const itemRows = purchase.items.map((it, idx) => [
    idx + 1,
    it.description || 'Kitchen Appliance item',
    it.quantity,
    formatPDFRs(it.unitPrice, false),
    formatPDFRs(it.amount, false),
  ]);

  autoTable(doc, {
    startY: boxY + boxHeight + 8,
    head: [['#', 'Item Description / Appliance Model', 'Qty', 'Unit Rate (Rs.)', 'Item Total (Rs.)']],
    body: itemRows,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      fontSize: 8,
      cellPadding: 4,
    },
    bodyStyles: {
      fontSize: 7.5,
      cellPadding: 3.5,
      lineColor: [226, 232, 240],
    },
    columnStyles: {
      0: { cellWidth: 25, halign: 'center' },
      1: { cellWidth: 248 },
      2: { cellWidth: 45, halign: 'center' },
      3: { cellWidth: 95, halign: 'right' },
      4: { cellWidth: 100, halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: MARGIN_LEFT + 5, right: MARGIN_RIGHT + 5 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 350;

  // Totals & In-words Box
  const summaryBoxY = finalY + 8;
  const summaryHeight = 65;
  const summaryWidth = CONTENT_WIDTH - 10;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.6);
  doc.roundedRect(MARGIN_LEFT + 5, summaryBoxY, summaryWidth, summaryHeight, 3, 3, 'FD');

  // Left side: Words & Notes
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('TOTAL INVOICE VALUE IN WORDS:', MARGIN_LEFT + 12, summaryBoxY + 14);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text(numberToWordsINR(purchase.finalAmount), MARGIN_LEFT + 12, summaryBoxY + 26, { maxWidth: 280 });

  if (purchase.notes) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(`Transport / Notes: ${purchase.notes}`, MARGIN_LEFT + 12, summaryBoxY + 45, { maxWidth: 280 });
  }

  // Right side: Calculation breakdown
  const rightSumX = MARGIN_LEFT + summaryWidth - 190;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);

  doc.text('Items Subtotal:', rightSumX, summaryBoxY + 14);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(formatPDFRs(purchase.subtotal), MARGIN_LEFT + summaryWidth - 10, summaryBoxY + 14, { align: 'right' });

  if (purchase.discount > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text('Discount Allowed:', rightSumX, summaryBoxY + 25);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(22, 101, 52);
    doc.text(`-${formatPDFRs(purchase.discount)}`, MARGIN_LEFT + summaryWidth - 10, summaryBoxY + 25, {
      align: 'right',
    });
  }

  if (purchase.taxAmount > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`GST Tax (${purchase.taxRate}%):`, rightSumX, summaryBoxY + 36);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(formatPDFRs(purchase.taxAmount), MARGIN_LEFT + summaryWidth - 10, summaryBoxY + 36, { align: 'right' });
  }

  // Grand Total bar
  doc.setFillColor(241, 245, 249);
  doc.rect(rightSumX - 4, summaryBoxY + 45, 194, 16, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('FINAL BILL TOTAL:', rightSumX, summaryBoxY + 56);
  doc.text(formatPDFRs(purchase.finalAmount), MARGIN_LEFT + summaryWidth - 10, summaryBoxY + 56, { align: 'right' });

  renderSignatoryFooter(doc, settings, summaryBoxY + summaryHeight);

  return doc;
}

/**
 * 3. Generates Official Payment Receipt Voucher PDF
 */
export function generatePaymentReceiptPDF(
  payment: Payment,
  dealer: Dealer | undefined,
  settings: BusinessSettings
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const startY = renderDocumentHeader(doc, settings, 'SUPPLIER PAYMENT VOUCHER');

  const boxY = startY + 5;
  const boxHeight = 72;
  const halfWidth = (CONTENT_WIDTH - 15) / 2;

  // Left Box: Supplier
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.6);
  doc.roundedRect(MARGIN_LEFT + 5, boxY, halfWidth, boxHeight, 3, 3, 'FD');

  doc.setFillColor(241, 245, 249);
  doc.roundedRect(MARGIN_LEFT + 5, boxY, halfWidth, 16, 3, 3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('PAYMENT DISBURSED TO', MARGIN_LEFT + 10, boxY + 11);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(dealer?.name || payment.dealerId, MARGIN_LEFT + 10, boxY + 28);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Address: ${dealer?.address || 'Address on record'}`, MARGIN_LEFT + 10, boxY + 40, {
    maxWidth: halfWidth - 15,
  });
  doc.text(`GSTIN: ${dealer?.gstin || 'N/A'} | Phone: ${dealer?.phone || 'N/A'}`, MARGIN_LEFT + 10, boxY + 52);
  doc.text(`Contact: ${dealer?.contactPerson || 'Office'}`, MARGIN_LEFT + 10, boxY + 64);

  // Right Box: Payment Details
  const rightBoxX = MARGIN_LEFT + 5 + halfWidth + 5;
  doc.roundedRect(rightBoxX, boxY, halfWidth, boxHeight, 3, 3, 'FD');

  doc.setFillColor(241, 245, 249);
  doc.roundedRect(rightBoxX, boxY, halfWidth, 16, 3, 3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('TRANSACTION PARTICULARS', rightBoxX + 5, boxY + 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);

  doc.text('Payment Voucher #:', rightBoxX + 5, boxY + 28);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(payment.id, rightBoxX + 95, boxY + 28);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Payment Date:', rightBoxX + 5, boxY + 40);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(payment.paymentDate, rightBoxX + 95, boxY + 40);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Payment Mode:', rightBoxX + 5, boxY + 52);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(payment.paymentMethod, rightBoxX + 95, boxY + 52);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Ref / UTR / Chq #:', rightBoxX + 5, boxY + 64);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(payment.referenceNumber || 'N/A', rightBoxX + 95, boxY + 64);

  // Big Amount Box
  const amountBoxY = boxY + boxHeight + 8;
  doc.setFillColor(254, 252, 232); // amber-50
  doc.setDrawColor(245, 158, 11);
  doc.setLineWidth(0.8);
  doc.roundedRect(MARGIN_LEFT + 5, amountBoxY, CONTENT_WIDTH - 10, 48, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(146, 64, 14); // amber-800
  doc.text('AMOUNT REMITTED:', MARGIN_LEFT + 15, amountBoxY + 16);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(formatPDFRs(payment.amount), MARGIN_LEFT + 15, amountBoxY + 36);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`In Words: ${numberToWordsINR(payment.amount)}`, MARGIN_LEFT + 160, amountBoxY + 36, {
    maxWidth: CONTENT_WIDTH - 180,
  });

  // Allocations Table
  let nextY = amountBoxY + 56;
  if (payment.allocations && payment.allocations.length > 0) {
    const allocRows = payment.allocations.map(a => [
      a.purchaseId,
      'Settlement of inward bill',
      formatPDFRs(a.amount, false),
    ]);

    autoTable(doc, {
      startY: nextY,
      head: [['Purchase Invoice #', 'Settlement Description', 'Settled Amount (Rs.)']],
      body: allocRows,
      theme: 'grid',
      headStyles: {
        fillColor: [30, 41, 59],
        fontSize: 8,
        cellPadding: 4,
      },
      bodyStyles: {
        fontSize: 7.5,
        cellPadding: 3.5,
      },
      columnStyles: {
        0: { cellWidth: 140 },
        1: { cellWidth: 263 },
        2: { cellWidth: 110, halign: 'right', fontStyle: 'bold' },
      },
      margin: { left: MARGIN_LEFT + 5, right: MARGIN_RIGHT + 5 },
    });
    nextY = (doc as any).lastAutoTable?.finalY || 350;
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('* Payment recorded against oldest outstanding invoices / supplier advance balance.', MARGIN_LEFT + 10, nextY + 10);
    nextY += 25;
  }

  if (payment.notes) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Remarks / Notes: ${payment.notes}`, MARGIN_LEFT + 10, nextY + 10);
    nextY += 15;
  }

  renderSignatoryFooter(doc, settings, nextY + 20);

  return doc;
}

/**
 * 4. Generates Purchase Register PDF
 */
export function generatePurchaseRegisterPDF(
  purchases: Purchase[],
  dealers: Dealer[],
  settings: BusinessSettings,
  startDate?: string,
  endDate?: string
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const startY = renderDocumentHeader(doc, settings, 'PURCHASE INWARD REGISTER');

  const getDealerName = (id: string) => {
    const d = dealers.find(x => x.id === id);
    return d ? d.name : id;
  };

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Register Period: ${startDate || 'All Time'} to ${endDate || 'Present'} | Total Bills: ${purchases.length}`, MARGIN_LEFT + 5, startY + 5);

  const tableData = purchases.map(p => [
    p.purchaseDate,
    p.id,
    getDealerName(p.dealerId),
    p.supplierInvoiceNumber || '-',
    formatPDFRs(p.subtotal, false),
    p.discount > 0 ? formatPDFRs(p.discount, false) : '-',
    formatPDFRs(p.taxAmount, false),
    formatPDFRs(p.finalAmount, false),
  ]);

  const totalSum = purchases.reduce((acc, p) => acc + p.finalAmount, 0);

  autoTable(doc, {
    startY: startY + 14,
    head: [['Date', 'ID', 'Dealer / Supplier', 'Supplier Inv #', 'Subtotal', 'Discount', 'GST', 'Total Amount (Rs.)']],
    body: tableData.length > 0 ? tableData : [['-', '-', 'No purchases found.', '-', '-', '-', '-', '-']],
    foot: [['', '', 'Total Inward Purchases', '', '', '', '', formatPDFRs(totalSum)]],
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], fontSize: 8, cellPadding: 3.5 },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8 },
    bodyStyles: { fontSize: 7.5, cellPadding: 3 },
    columnStyles: {
      0: { cellWidth: 55 },
      1: { cellWidth: 50 },
      2: { cellWidth: 143 },
      3: { cellWidth: 70 },
      4: { cellWidth: 50, halign: 'right' },
      5: { cellWidth: 45, halign: 'right' },
      6: { cellWidth: 45, halign: 'right' },
      7: { cellWidth: 65, halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: MARGIN_LEFT + 5, right: MARGIN_RIGHT + 5 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 350;
  renderSignatoryFooter(doc, settings, finalY + 15);

  return doc;
}

/**
 * 5. Generates Payment Register PDF
 */
export function generatePaymentRegisterPDF(
  payments: Payment[],
  dealers: Dealer[],
  settings: BusinessSettings,
  startDate?: string,
  endDate?: string
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const startY = renderDocumentHeader(doc, settings, 'DISBURSEMENTS & PAYMENT REGISTER');

  const getDealerName = (id: string) => {
    const d = dealers.find(x => x.id === id);
    return d ? d.name : id;
  };

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Register Period: ${startDate || 'All Time'} to ${endDate || 'Present'} | Total Vouchers: ${payments.length}`, MARGIN_LEFT + 5, startY + 5);

  const tableData = payments.map(p => [
    p.paymentDate,
    p.id,
    getDealerName(p.dealerId),
    p.paymentMethod,
    p.referenceNumber || '-',
    p.notes || '-',
    formatPDFRs(p.amount, false),
  ]);

  const totalSum = payments.reduce((acc, p) => acc + p.amount, 0);

  autoTable(doc, {
    startY: startY + 14,
    head: [['Date', 'Voucher #', 'Dealer / Supplier', 'Method', 'Ref / UTR #', 'Notes', 'Amount Paid (Rs.)']],
    body: tableData.length > 0 ? tableData : [['-', '-', 'No payment records found.', '-', '-', '-', '-']],
    foot: [['', '', 'Total Payments Disbursed', '', '', '', formatPDFRs(totalSum)]],
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], fontSize: 8, cellPadding: 3.5 },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8 },
    bodyStyles: { fontSize: 7.5, cellPadding: 3 },
    columnStyles: {
      0: { cellWidth: 55 },
      1: { cellWidth: 55 },
      2: { cellWidth: 143 },
      3: { cellWidth: 65 },
      4: { cellWidth: 65 },
      5: { cellWidth: 70 },
      6: { cellWidth: 70, halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: MARGIN_LEFT + 5, right: MARGIN_RIGHT + 5 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 350;
  renderSignatoryFooter(doc, settings, finalY + 15);

  return doc;
}

/**
 * 6. Generates Overdue Report PDF
 */
export function generateOverdueReportPDF(
  overdueInvoices: any[],
  settings: BusinessSettings
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const startY = renderDocumentHeader(doc, settings, 'OVERDUE INVOICES AGING REPORT');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Invoices passed supplier credit terms | Total Overdue Invoices: ${overdueInvoices.length}`, MARGIN_LEFT + 5, startY + 5);

  const tableData = overdueInvoices.map(inv => [
    inv.dealerName,
    inv.supplierInvoiceNumber || inv.id,
    inv.purchaseDate,
    inv.dueDate,
    `${inv.daysOverdue} days`,
    formatPDFRs(inv.finalAmount, false),
    formatPDFRs(inv.remainingAmount, false),
  ]);

  const totalOverdue = overdueInvoices.reduce((acc, inv) => acc + inv.remainingAmount, 0);

  autoTable(doc, {
    startY: startY + 14,
    head: [['Dealer / Supplier', 'Invoice #', 'Bill Date', 'Due Date', 'Overdue Days', 'Bill Total', 'Remaining Due (Rs.)']],
    body: tableData.length > 0 ? tableData : [['No overdue bills on file.', '-', '-', '-', '-', '-', '-']],
    foot: [['', '', 'Total Overdue Amount', '', '', '', formatPDFRs(totalOverdue)]],
    theme: 'grid',
    headStyles: { fillColor: [190, 18, 60], fontSize: 8, cellPadding: 3.5 },
    footStyles: { fillColor: [255, 241, 242], textColor: [190, 18, 60], fontStyle: 'bold', fontSize: 8 },
    bodyStyles: { fontSize: 7.5, cellPadding: 3 },
    columnStyles: {
      0: { cellWidth: 140 },
      1: { cellWidth: 70 },
      2: { cellWidth: 55 },
      3: { cellWidth: 55 },
      4: { cellWidth: 63, halign: 'center', textColor: [190, 18, 60], fontStyle: 'bold' },
      5: { cellWidth: 65, halign: 'right' },
      6: { cellWidth: 75, halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: MARGIN_LEFT + 5, right: MARGIN_RIGHT + 5 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 350;
  renderSignatoryFooter(doc, settings, finalY + 15);

  return doc;
}

/**
 * 7. Generates Monthly Summary PDF
 */
export function generateMonthlySummaryPDF(
  monthlyData: any[],
  settings: BusinessSettings
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const startY = renderDocumentHeader(doc, settings, 'MONTHLY CASH FLOW & PURCHASES SUMMARY');

  const tableData = monthlyData.map(m => [
    m.month,
    formatPDFRs(m.purchases, false),
    formatPDFRs(m.payments, false),
    m.netChange > 0 ? `+${formatPDFRs(m.netChange, false)}` : formatPDFRs(m.netChange, false),
  ]);

  autoTable(doc, {
    startY: startY + 15,
    head: [['Month', 'Inward Purchases (Rs.)', 'Disbursed Payments (Rs.)', 'Net Debt Change (Rs.)']],
    body: tableData.length > 0 ? tableData : [['-', 'No monthly data recorded.', '-', '-']],
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], fontSize: 8.5, cellPadding: 4 },
    bodyStyles: { fontSize: 8, cellPadding: 4 },
    columnStyles: {
      0: { cellWidth: 110 },
      1: { cellWidth: 135, halign: 'right' },
      2: { cellWidth: 135, halign: 'right' },
      3: { cellWidth: 143, halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: MARGIN_LEFT + 5, right: MARGIN_RIGHT + 5 },
  });

  const finalY = (doc as any).lastAutoTable?.finalY || 350;
  renderSignatoryFooter(doc, settings, finalY + 20);

  return doc;
}

/**
 * Downloads the PDF directly to user's device.
 */
export function downloadPDF(doc: jsPDF, filename: string) {
  doc.save(filename);
}

/**
 * Prints the PDF cleanly using an invisible iframe blob or direct print popup.
 */
export function printPDF(doc: jsPDF) {
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.src = blobUrl;

  document.body.appendChild(iframe);

  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      window.open(blobUrl, '_blank');
    }
  };
}

/**
 * Shares the PDF document on WhatsApp in actual PDF format.
 */
export async function sharePDFOnWhatsApp(
  doc: jsPDF,
  filename: string,
  dealerPhone?: string,
  dealerName?: string,
  businessName?: string
): Promise<{ success: boolean; method: 'NATIVE_SHARE' | 'WHATSAPP_WEB'; message: string }> {
  const blob = doc.output('blob');
  const file = new File([blob], filename, { type: 'application/pdf' });

  let cleanPhone = (dealerPhone || '').replace(/\D/g, '');
  if (cleanPhone.length === 10) {
    cleanPhone = '91' + cleanPhone;
  }

  const shareText = `Dear ${dealerName || 'Partner'},\n\nPlease find attached the official statement / voucher from ${businessName || 'JYOTI Kitchen and Home Appliances'}.\n\nThank you.`;

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: filename,
        text: shareText,
      });
      return {
        success: true,
        method: 'NATIVE_SHARE',
        message: 'PDF document shared directly to WhatsApp!',
      };
    } catch (err: any) {
      if (err.name === 'AbortError') {
        return { success: false, method: 'NATIVE_SHARE', message: 'Share was cancelled.' };
      }
    }
  }

  // Fallback: Download file & open WhatsApp Web
  downloadPDF(doc, filename);

  const encodedText = encodeURIComponent(
    `Hello ${dealerName || 'Supplier'},\n\nI have generated and sent your account statement from *${businessName || 'JYOTI Kitchen and Home Appliances'}* (PDF: ${filename}). Please check your records.\n\nThank you!`
  );

  const whatsappUrl = cleanPhone
    ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodedText}`
    : `https://api.whatsapp.com/send?text=${encodedText}`;

  window.open(whatsappUrl, '_blank');

  return {
    success: true,
    method: 'WHATSAPP_WEB',
    message: `PDF file "${filename}" downloaded. WhatsApp Web chat opened—please click the paperclip icon in WhatsApp to send the PDF file!`,
  };
}
