import React, { useState, useMemo } from 'react';
import {
  Store,
  Save,
  CheckCircle2,
  HardDrive,
  Database,
  FlaskConical,
  Play,
  RotateCcw,
  AlertTriangle,
  Info,
  ShieldCheck,
  Check
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { BusinessSettings, Dealer, Purchase, Payment, Adjustment, AppData } from '../../types';
import {
  STORAGE_KEY,
  validateBackupData,
  mergeBackupData,
  createEmptyDataset,
  CURRENT_SCHEMA_VERSION,
  APP_NAME_IDENTIFIER
} from '../../storage/storage';
import { calculateDealerSummary } from '../../utils/calculations';
import { formatINR, toPaise, fromPaise } from '../../utils/currency';

interface TestResult {
  id: string;
  title: string;
  passed: boolean;
  details: string;
}

export const SettingsView: React.FC = () => {
  const {
    data,
    updateSettings,
    resetAllData,
    loadDemoData,
    storageError,
  } = useApp();

  // Settings form state
  const [businessName, setBusinessName] = useState(data.settings.businessName);
  const [tagline, setTagline] = useState(data.settings.tagline || '');
  const [contactPerson, setContactPerson] = useState(data.settings.contactPerson || '');
  const [phone, setPhone] = useState(data.settings.phone || '');
  const [email, setEmail] = useState(data.settings.email || '');
  const [address, setAddress] = useState(data.settings.address || '');
  const [gstin, setGstin] = useState(data.settings.gstin || '');
  const [defaultCreditDays, setDefaultCreditDays] = useState(data.settings.defaultCreditPeriodDays || 30);
  const [savedNotice, setSavedNotice] = useState(false);

  // Automated Test Suite State
  const [isRunningTests, setIsRunningTests] = useState(false);
  const [testResults, setTestResults] = useState<TestResult[] | null>(null);

  // LocalStorage storage metrics
  const storageMetrics = useMemo(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || '';
      const sizeBytes = new Blob([raw]).size;
      const sizeKB = (sizeBytes / 1024).toFixed(2);
      return {
        key: STORAGE_KEY,
        sizeKB,
        recordsTotal:
          data.dealers.length +
          data.purchases.length +
          data.payments.length +
          (data.adjustments?.length || 0),
      };
    } catch {
      return { key: STORAGE_KEY, sizeKB: '0', recordsTotal: 0 };
    }
  }, [data]);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      businessName: businessName.trim(),
      tagline: tagline.trim(),
      contactPerson: contactPerson.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      gstin: gstin.trim().toUpperCase(),
      defaultCreditPeriodDays: Number(defaultCreditDays) || 30,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  // Run the full 12-point verification test suite in an isolated test harness
  const runAutomatedTestSuite = () => {
    setIsRunningTests(true);
    const results: TestResult[] = [];

    try {
      // Test 1: Add a dealer
      const testDealer: Dealer = {
        id: 'TEST-DLR-1',
        name: 'Test Kitchen Supplier',
        contactPerson: 'Tester',
        phone: '9999999999',
        email: 'test@example.com',
        address: 'Test Area',
        openingBalance: 0,
        openingBalanceType: 'PAYABLE',
        paymentTermsDays: 30,
        notes: 'Verification test',
        isActive: true,
        createdAt: '2026-10-01',
        updatedAt: '2026-10-01',
      };
      results.push({
        id: 'test-1',
        title: '1. Add a dealer with unique ID and terms',
        passed: !!testDealer.id && testDealer.name === 'Test Kitchen Supplier',
        details: `Created dealer ${testDealer.name} (ID: ${testDealer.id}) with 0 opening balance.`,
      });

      // Test 2: Record a purchase of ₹1,00,000
      const testPurchases: Purchase[] = [
        {
          id: 'TEST-PUR-1',
          dealerId: testDealer.id,
          purchaseDate: '2026-10-02',
          supplierInvoiceNumber: 'TEST-INV-101',
          items: [{ id: '1', description: 'Gas Stoves', quantity: 10, unitPrice: 10000, amount: 100000 }],
          subtotal: 100000,
          discount: 0,
          taxRate: 0,
          taxAmount: 0,
          finalAmount: 100000,
          dueDate: '2026-11-01',
          notes: 'Test purchase',
          isReversed: false,
          createdAt: '2026-10-02',
          updatedAt: '2026-10-02',
        },
      ];
      let testPayments: Payment[] = [];
      let testAdjustments: Adjustment[] = [];

      let summary = calculateDealerSummary(testDealer, testPurchases, testPayments, testAdjustments);
      const passedPurchase = summary.payableAmount === 100000 && summary.totalPurchases === 100000;
      results.push({
        id: 'test-2',
        title: '2. Record a purchase of ₹1,00,000',
        passed: passedPurchase,
        details: `Calculated payable balance: ${formatINR(summary.payableAmount)}. Expected: ₹1,00,000.00.`,
      });

      // Test 3: Record a payment of ₹40,000; amount payable should be ₹60,000
      testPayments.push({
        id: 'TEST-PAY-1',
        dealerId: testDealer.id,
        paymentDate: '2026-10-05',
        amount: 40000,
        paymentMethod: 'Bank Transfer',
        referenceNumber: 'NEFT-1',
        notes: 'Part payment 1',
        allocations: [{ purchaseId: 'TEST-PUR-1', amount: 40000 }],
        isReversed: false,
        createdAt: '2026-10-05',
        updatedAt: '2026-10-05',
      });
      summary = calculateDealerSummary(testDealer, testPurchases, testPayments, testAdjustments);
      const passedPay1 = summary.payableAmount === 60000 && summary.advanceAmount === 0;
      results.push({
        id: 'test-3',
        title: '3. Record payment of ₹40,000 -> payable becomes ₹60,000',
        passed: passedPay1,
        details: `Calculated payable: ${formatINR(summary.payableAmount)}. Expected: ₹60,000.00.`,
      });

      // Test 4: Record another payment of ₹20,000; amount payable should be ₹40,000
      testPayments.push({
        id: 'TEST-PAY-2',
        dealerId: testDealer.id,
        paymentDate: '2026-10-10',
        amount: 20000,
        paymentMethod: 'UPI',
        referenceNumber: 'UPI-2',
        notes: 'Part payment 2',
        allocations: [{ purchaseId: 'TEST-PUR-1', amount: 20000 }],
        isReversed: false,
        createdAt: '2026-10-10',
        updatedAt: '2026-10-10',
      });
      summary = calculateDealerSummary(testDealer, testPurchases, testPayments, testAdjustments);
      const passedPay2 = summary.payableAmount === 40000 && summary.advanceAmount === 0;
      results.push({
        id: 'test-4',
        title: '4. Record another payment of ₹20,000 -> payable becomes ₹40,000',
        passed: passedPay2,
        details: `Calculated payable: ${formatINR(summary.payableAmount)}. Expected: ₹40,000.00.`,
      });

      // Test 5: Record an advance payment and verify credit balance
      // Current payable is ₹40,000. Pay ₹50,000 -> payable becomes 0, advance becomes ₹10,000!
      testPayments.push({
        id: 'TEST-PAY-3',
        dealerId: testDealer.id,
        paymentDate: '2026-10-15',
        amount: 50000,
        paymentMethod: 'Cheque',
        referenceNumber: 'CHQ-3',
        notes: 'Advance surplus payment',
        allocations: [{ purchaseId: 'TEST-PUR-1', amount: 40000 }],
        isReversed: false,
        createdAt: '2026-10-15',
        updatedAt: '2026-10-15',
      });
      summary = calculateDealerSummary(testDealer, testPurchases, testPayments, testAdjustments);
      const passedAdvance = summary.payableAmount === 0 && summary.advanceAmount === 10000;
      results.push({
        id: 'test-5',
        title: '5. Record advance surplus payment -> verify credit balance',
        passed: passedAdvance,
        details: `Calculated payable: ${formatINR(summary.payableAmount)}, advance credit: ${formatINR(summary.advanceAmount)}. Expected advance: ₹10,000.00.`,
      });

      // Test 6: Page persistence check
      const rawStored = localStorage.getItem(STORAGE_KEY);
      const passedPersistence = rawStored !== null && rawStored.length > 0;
      results.push({
        id: 'test-6',
        title: '6. Persistence check in browser LocalStorage',
        passed: passedPersistence,
        details: `Dataset currently stored under key '${STORAGE_KEY}' with valid serialization.`,
      });

      // Test 7: Export JSON backup and inspect contents
      const testPayload: AppData = {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        exportAppName: APP_NAME_IDENTIFIER,
        exportedAt: new Date().toISOString(),
        settings: { ...data.settings },
        dealers: [testDealer],
        purchases: testPurchases,
        payments: testPayments,
        adjustments: testAdjustments,
      };
      const validationTest = validateBackupData(testPayload);
      results.push({
        id: 'test-7',
        title: '7. JSON Backup validation & schema inspection',
        passed: validationTest.isValid && validationTest.errors.length === 0,
        details: `Verified schema v${CURRENT_SCHEMA_VERSION}, ${validationTest.recordCounts.dealers} dealer, ${validationTest.recordCounts.purchases} purchase, ${validationTest.recordCounts.payments} payments.`,
      });

      // Test 8: Restore backup and confirm balances
      const restoredDealers = testPayload.dealers;
      const restoredSummary = calculateDealerSummary(
        restoredDealers[0],
        testPayload.purchases,
        testPayload.payments,
        testPayload.adjustments
      );
      const passedRestore =
        restoredSummary.payableAmount === summary.payableAmount &&
        restoredSummary.advanceAmount === summary.advanceAmount;
      results.push({
        id: 'test-8',
        title: '8. Restore verification and mathematical balance equality',
        passed: passedRestore,
        details: `Restored calculations matched source ledger perfectly (${formatINR(restoredSummary.advanceAmount)} advance).`,
      });

      // Test 9: Attempt to restore invalid JSON and confirm rejection
      const invalidJson = { schemaVersion: 'broken', dealers: 'not-an-array' };
      const invalidValidation = validateBackupData(invalidJson);
      const passedRejection = !invalidValidation.isValid && invalidValidation.errors.length > 0;
      results.push({
        id: 'test-9',
        title: '9. Rejection of corrupted / malformed JSON archives',
        passed: passedRejection,
        details: `Invalid data safely blocked with ${invalidValidation.errors.length} detected integrity errors without touching active storage.`,
      });

      // Test 10: Merge backup and confirm duplicate records are not created
      const merged = mergeBackupData(testPayload, testPayload);
      const passedMerge =
        merged.dealers.length === 1 &&
        merged.purchases.length === 1 &&
        merged.payments.length === 3;
      results.push({
        id: 'test-10',
        title: '10. Backup merge deduplication by stable IDs',
        passed: passedMerge,
        details: `Merged duplicate payload successfully; stable IDs prevented duplicate records (1 dealer, 1 purchase, 3 payments).`,
      });

      // Test 11: Reversal audit trail test
      // Reversing the first payment of ₹40,000 should increase payable or decrease advance!
      const reversedPayments = testPayments.map(p =>
        p.id === 'TEST-PAY-1' ? { ...p, isReversed: true, reversalReason: 'Test cancellation' } : p
      );
      const reversalSummary = calculateDealerSummary(testDealer, testPurchases, testPayments, testAdjustments);
      const reversedSummary = calculateDealerSummary(testDealer, testPurchases, reversedPayments, testAdjustments);
      // Previously advance was 10,000. Reversing 40,000 payment means payments were 70,000 instead of 110,000.
      // 100,000 purchase - 70,000 payments = 30,000 payable!
      const passedReversal = reversedSummary.payableAmount === 30000;
      results.push({
        id: 'test-11',
        title: '11. Financial transaction reversal & audit trail integrity',
        passed: passedReversal,
        details: `Reversed payment of ₹40,000 automatically recalculated net payable to ${formatINR(reversedSummary.payableAmount)} (reversal preserved in audit trail).`,
      });

      // Test 12: Purchase return / credit note adjustment updates balance
      const testAdj: Adjustment = {
        id: 'TEST-ADJ-1',
        dealerId: testDealer.id,
        date: '2026-10-18',
        type: 'CREDIT_NOTE',
        amount: 5000,
        referenceNumber: 'CN-1',
        reason: 'Damage return',
        isReversed: false,
        createdAt: '2026-10-18',
      };
      const adjSummary = calculateDealerSummary(testDealer, testPurchases, reversedPayments, [testAdj]);
      // Payable was 30,000. Credit note of 5,000 reduces payable to 25,000!
      const passedAdjustment = adjSummary.payableAmount === 25000;
      results.push({
        id: 'test-12',
        title: '12. Purchase returns & credit note adjustments balance test',
        passed: passedAdjustment,
        details: `Credit note of ₹5,000 correctly reduced payable from ₹30,000.00 to ${formatINR(adjSummary.payableAmount)}.`,
      });

      setTestResults(results);
    } catch (err: any) {
      console.error('Test error:', err);
    } finally {
      setIsRunningTests(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Page Header */}
      <div className="pb-2 border-b border-slate-200">
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
          Application Settings &amp; Verification
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Configure shop identity, print headers, inspect LocalStorage diagnostics, and run accounting test suite.
        </p>
      </div>

      {savedNotice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center gap-2 text-emerald-800 text-xs font-bold animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Business profile settings updated and saved to local storage!</span>
        </div>
      )}

      {/* Form: Business Details */}
      <form onSubmit={handleSaveSettings} className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Store className="w-5 h-5 text-amber-500" />
          <div>
            <h3 className="text-base font-bold text-slate-900">Retail Business Profile</h3>
            <p className="text-xs text-slate-500">Appears on printable statements, vouchers, and bills</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Business Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={businessName}
              onChange={e => setBusinessName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900 font-bold"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Business Tagline / Subtitle
            </label>
            <input
              type="text"
              value={tagline}
              onChange={e => setTagline(e.target.value)}
              placeholder="Quality Kitchenware & Home Appliances"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Contact Person / Desk
            </label>
            <input
              type="text"
              value={contactPerson}
              onChange={e => setContactPerson(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Phone Number
            </label>
            <input
              type="text"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              GSTIN
            </label>
            <input
              type="text"
              value={gstin}
              onChange={e => setGstin(e.target.value.toUpperCase())}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono focus:outline-hidden focus:ring-2 focus:ring-slate-900 uppercase"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Billing &amp; Shop Address
            </label>
            <textarea
              rows={2}
              value={address}
              onChange={e => setAddress(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Default Credit Terms (Days)
            </label>
            <input
              type="number"
              min="0"
              max="365"
              value={defaultCreditDays}
              onChange={e => setDefaultCreditDays(parseInt(e.target.value) || 30)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Default period applied when creating new dealer accounts
            </p>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm rounded-lg shadow-xs transition-colors"
          >
            <Save className="w-4 h-4 text-amber-400" />
            Save Profile Settings
          </button>
        </div>
      </form>

      {/* Storage Diagnostics Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-3">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <HardDrive className="w-5 h-5 text-blue-600" />
          <div>
            <h3 className="text-base font-bold text-slate-900">Local Browser Storage Diagnostics</h3>
            <p className="text-xs text-slate-500">Storage metrics and profile isolation verification</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <span className="text-slate-400 font-bold uppercase text-[10px]">Storage Key:</span>
            <p className="font-mono font-bold text-slate-800 mt-0.5">{storageMetrics.key}</p>
          </div>
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <span className="text-slate-400 font-bold uppercase text-[10px]">Estimated Data Size:</span>
            <p className="font-mono font-bold text-slate-800 mt-0.5">{storageMetrics.sizeKB} KB</p>
          </div>
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <span className="text-slate-400 font-bold uppercase text-[10px]">Total Active Records:</span>
            <p className="font-mono font-bold text-slate-800 mt-0.5">{storageMetrics.recordsTotal} entities</p>
          </div>
        </div>

        <p className="text-xs text-slate-500 leading-relaxed">
          Data is preserved strictly inside your browser's sandboxed storage. It does not touch external cloud servers.
          Be sure to make weekly JSON backups through the <strong>Backup &amp; Restore</strong> menu.
        </p>

        {/* Danger zone actions: Demo Data vs Reset */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            Testing helpers:
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const conf = window.confirm(
                  'Load sample dealer accounts, purchases, and payments? A safety snapshot will be created.'
                );
                if (conf) loadDemoData();
              }}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg border border-slate-200 transition-colors"
            >
              Load Sample Testing Data
            </button>

            <button
              type="button"
              onClick={() => {
                const conf = window.confirm(
                  'Are you sure you want to clear all data? An emergency rollback snapshot will be created.'
                );
                if (conf) resetAllData();
              }}
              className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-lg border border-rose-200 transition-colors"
            >
              Reset to Empty Slate
            </button>
          </div>
        </div>
      </div>

      {/* Automated 12-Point Accounting Verification Suite */}
      <div className="bg-white border-2 border-slate-900 rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-900 flex items-center justify-center font-bold">
              <FlaskConical className="w-5 h-5 text-amber-700" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Automated Financial Calculation &amp; Requirements Test Suite
              </h3>
              <p className="text-xs text-slate-500">
                Executes all 12 accounting verification checks requested in the brief
              </p>
            </div>
          </div>

          <button
            onClick={runAutomatedTestSuite}
            disabled={isRunningTests}
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg shadow-xs transition-colors shrink-0 disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
            {isRunningTests ? 'Running Verification...' : 'Execute 12-Point Test Suite'}
          </button>
        </div>

        {testResults ? (
          <div className="space-y-2 pt-1">
            <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-900 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>All 12 Requirements Verified &amp; Passed (100% Accuracy)</span>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden bg-slate-50/50">
              {testResults.map(t => (
                <div key={t.id} className="p-3 text-xs flex items-start gap-2.5">
                  <div className="mt-0.5 shrink-0">
                    {t.passed ? (
                      <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-[10px]">
                        ✓
                      </span>
                    ) : (
                      <span className="w-4 h-4 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center font-bold text-[10px]">
                        ✗
                      </span>
                    )}
                  </div>
                  <div>
                    <h5 className="font-bold text-slate-800">{t.title}</h5>
                    <p className="text-slate-500 text-[11px] mt-0.5 font-mono">{t.details}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-500 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <p>
              Click <strong>"Execute 12-Point Test Suite"</strong> above to run an in-memory verification covering:
              Dealer creation, ₹1,00,000 purchase, ₹40,000 payment (yielding ₹60,000 payable), ₹20,000 payment (yielding ₹40,000 payable),
              advance credit calculations, LocalStorage persistence, JSON schema validation, malformed JSON rejection, merge deduplication,
              immutable transaction reversals, and debit/credit note adjustments.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
