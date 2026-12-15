import React, { useState, useRef, useMemo } from 'react';
import {
  Download,
  Upload,
  AlertTriangle,
  CheckCircle2,
  HardDrive,
  FileJson,
  ShieldCheck,
  RotateCcw,
  RefreshCw,
  Info,
  Clock,
  Layers,
  Database,
  ArrowRight
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  validateBackupData,
  ValidationResult,
  getSafetySnapshotInfo,
  CURRENT_SCHEMA_VERSION
} from '../../storage/storage';
import { formatINR } from '../../utils/currency';
import { Modal } from '../common/Modal';

export const BackupRestoreView: React.FC = () => {
  const {
    data,
    exportBackup,
    restoreData,
    rollbackToSnapshot,
    isBackupDue,
    backupDaysSince,
  } = useApp();

  // Export State
  const [exportNotice, setExportNotice] = useState<{
    show: boolean;
    filename: string;
    timestamp: string;
  } | null>(null);

  // Restore State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsedBackupData, setParsedBackupData] = useState<any | null>(null);
  const [validationResult, setValidationResult] = useState<ValidationResult | null>(null);
  const [restoreErrorMessage, setRestoreErrorMessage] = useState<string | null>(null);
  const [restoreSuccessMessage, setRestoreSuccessMessage] = useState<string | null>(null);

  // Confirmation Modal
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    mode: 'REPLACE' | 'MERGE';
  }>({ isOpen: false, mode: 'REPLACE' });

  // Snapshot Info
  const snapshotInfo = useMemo(() => {
    return getSafetySnapshotInfo();
  }, [restoreSuccessMessage]);

  // Handle Export Click
  const handleExportClick = () => {
    const result = exportBackup();
    if (result.success) {
      setExportNotice({
        show: true,
        filename: result.filename,
        timestamp: result.timestamp,
      });
      setTimeout(() => {
        setExportNotice(null);
      }, 9000);
    } else {
      alert('Could not initiate file download. Please check your browser download settings.');
    }
  };

  // Handle File Input Selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreErrorMessage(null);
    setRestoreSuccessMessage(null);
    setValidationResult(null);
    setParsedBackupData(null);

    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.json')) {
      setRestoreErrorMessage('Please select a valid .json backup file.');
      return;
    }

    setSelectedFile(file);

    const reader = new FileReader();
    reader.onload = event => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);
        const validation = validateBackupData(parsed);

        setParsedBackupData(parsed);
        setValidationResult(validation);

        if (!validation.isValid) {
          setRestoreErrorMessage(
            `Backup verification failed: ${validation.errors.join('; ')}`
          );
        }
      } catch (err: any) {
        setRestoreErrorMessage(
          `Malformed JSON syntax: ${err.message}. The file could not be parsed and no changes were made to your current data.`
        );
      }
    };
    reader.onerror = () => {
      setRestoreErrorMessage('Error reading file from disk.');
    };
    reader.readAsText(file);
  };

  // Perform Verified Restore
  const handleExecuteRestore = (mode: 'REPLACE' | 'MERGE') => {
    if (!parsedBackupData || !validationResult?.isValid) {
      setRestoreErrorMessage('Cannot proceed with invalid or unverified backup data.');
      return;
    }

    const result = restoreData(parsedBackupData, mode);
    setConfirmModal({ isOpen: false, mode: 'REPLACE' });

    if (result.success) {
      setRestoreSuccessMessage(
        mode === 'REPLACE'
          ? 'Backup restored successfully! All current records were replaced with backup data, and an emergency rollback snapshot was preserved.'
          : 'Backup merged successfully! New dealers, purchases, and payments were incorporated without creating duplicates.'
      );
      // Reset file input
      if (fileInputRef.current) fileInputRef.current.value = '';
      setSelectedFile(null);
      setParsedBackupData(null);
      setValidationResult(null);
    } else {
      setRestoreErrorMessage(result.error || 'Restore operation failed.');
    }
  };

  const handleRollback = () => {
    const conf = window.confirm(
      'Are you sure you want to rollback to the safety snapshot created before the last restore?'
    );
    if (!conf) return;

    const res = rollbackToSnapshot();
    if (res.success) {
      setRestoreSuccessMessage('Rolled back successfully to pre-restore safety snapshot.');
      setRestoreErrorMessage(null);
    } else {
      setRestoreErrorMessage(res.error || 'Rollback failed.');
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Page Title */}
      <div className="pb-2 border-b border-slate-200">
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
          Backup &amp; Restore Center
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Download off-site JSON backups to your computer or phone, verify archives, and restore records safely.
        </p>
      </div>

      {/* Reminder Banner */}
      <div className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs ${
        isBackupDue
          ? 'bg-amber-50/80 border-amber-300 text-amber-900'
          : 'bg-emerald-50/80 border-emerald-300 text-emerald-900'
      }`}>
        <div className="flex items-start gap-3">
          {isBackupDue ? (
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          ) : (
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          )}
          <div>
            <h4 className="font-bold text-sm">
              {isBackupDue
                ? 'Device Backup Overdue (> 7 Days)'
                : 'Off-site Backup Status: Current'}
            </h4>
            <p className="text-xs mt-0.5 opacity-90">
              {data.settings.lastBackupExportDate ? (
                <>
                  Last exported file downloaded on{' '}
                  <strong>{new Date(data.settings.lastBackupExportDate).toLocaleDateString('en-IN')}</strong> at{' '}
                  {new Date(data.settings.lastBackupExportDate).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}{' '}
                  {backupDaysSince !== null ? `(${backupDaysSince} days ago)` : ''}.
                </>
              ) : (
                'No backup export recorded yet. We strongly advise downloading a JSON backup file now.'
              )}
            </p>
          </div>
        </div>

        <button
          onClick={handleExportClick}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg shadow-xs transition-colors shrink-0"
        >
          <Download className="w-4 h-4 text-amber-400" />
          Export Backup Now
        </button>
      </div>

      {/* Success Notification after real download */}
      {exportNotice && (
        <div className="p-4 bg-emerald-50 border-2 border-emerald-300 rounded-xl flex items-start gap-3 text-emerald-900 animate-in fade-in duration-200">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="text-xs">
            <h4 className="font-extrabold text-sm">File Download Triggered Successfully!</h4>
            <p className="mt-1">
              File <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-emerald-200 font-bold">{exportNotice.filename}</code> has been generated and initiated in your browser.
            </p>
            <p className="mt-1 text-slate-600">
              Please verify that this file has been saved into your device's <em>Downloads</em> folder. You can transfer this file to a USB flash drive or email it to yourself for maximum safety.
            </p>
          </div>
        </div>
      )}

      {/* Grid: Export Card vs Restore Card */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CARD 1: EXPORT */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                <Download className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base">Export Dataset to JSON</h3>
                <span className="text-[11px] text-slate-500 font-medium">Off-line Hardcopy Archive</span>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed mt-2">
              Exports the entire accounts database into a standard JSON file.
              Includes all registered dealers, inward purchase bills, item lines, GST tax calculations, disbursements, notes, and payment allocations.
            </p>

            {/* Current Dataset Metrics */}
            <div className="mt-4 p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-1.5">
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Dealers Registered:</span>
                <span className="font-mono text-slate-900">{data.dealers.length}</span>
              </div>
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Purchase Bills:</span>
                <span className="font-mono text-slate-900">{data.purchases.length}</span>
              </div>
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Payment Vouchers:</span>
                <span className="font-mono text-slate-900">{data.payments.length}</span>
              </div>
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Adjustments / Notes:</span>
                <span className="font-mono text-slate-900">{(data.adjustments || []).length}</span>
              </div>
              <div className="pt-2 border-t border-slate-200 flex justify-between text-slate-500 text-[11px]">
                <span>Schema Version:</span>
                <span className="font-mono font-bold text-slate-700">v{CURRENT_SCHEMA_VERSION}</span>
              </div>
            </div>

            <div className="mt-3 p-2.5 bg-blue-50/70 rounded border border-blue-200/80 text-[11px] text-blue-900 leading-normal">
              <strong>Notice:</strong> A backup is successful only when your browser has saved the file to your computer or phone. Do not claim data is backed up merely because it is stored in LocalStorage.
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200">
            <button
              onClick={handleExportClick}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm rounded-lg shadow-xs transition-colors"
            >
              <Download className="w-4 h-4 text-amber-400" />
              Download Complete Backup File
            </button>
          </div>
        </div>

        {/* CARD 2: RESTORE */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base">Restore from JSON Backup</h3>
                <span className="text-[11px] text-slate-500 font-medium">Verified Pre-Flight Loader</span>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed mt-2">
              Select a JSON file previously exported from JYOTI Dealer Accounts.
              The application will strictly inspect schema version, record counts, and syntax before applying any changes.
            </p>

            {/* File Selector */}
            <div className="mt-4">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-slate-900 file:text-white hover:file:bg-slate-800 cursor-pointer border border-slate-300 rounded-lg bg-slate-50 p-1"
              />
            </div>

            {/* Error Message if any */}
            {restoreErrorMessage && (
              <div className="mt-3 p-3 bg-rose-50 border border-rose-300 rounded-lg text-rose-800 text-xs font-semibold">
                {restoreErrorMessage}
              </div>
            )}

            {/* Success Message if any */}
            {restoreSuccessMessage && (
              <div className="mt-3 p-3 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-800 text-xs font-semibold">
                {restoreSuccessMessage}
              </div>
            )}

            {/* Pre-flight inspection card */}
            {validationResult && validationResult.isValid && parsedBackupData && (
              <div className="mt-4 p-3.5 bg-emerald-50/70 border border-emerald-300 rounded-lg text-xs space-y-2">
                <div className="flex items-center gap-1.5 text-emerald-900 font-bold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Backup File Validated Successfully</span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-slate-700 pt-1 border-t border-emerald-200">
                  <div>
                    Dealers in file: <strong>{validationResult.recordCounts.dealers}</strong>
                  </div>
                  <div>
                    Purchases in file: <strong>{validationResult.recordCounts.purchases}</strong>
                  </div>
                  <div>
                    Payments in file: <strong>{validationResult.recordCounts.payments}</strong>
                  </div>
                  <div>
                    Schema Version: <strong>v{parsedBackupData.schemaVersion}</strong>
                  </div>
                </div>

                {validationResult.warnings.length > 0 && (
                  <div className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded border border-amber-200">
                    <strong>Notice:</strong> {validationResult.warnings.join(' ')}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons: Replace vs Merge */}
          {validationResult && validationResult.isValid && (
            <div className="mt-6 pt-4 border-t border-slate-200 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmModal({ isOpen: true, mode: 'REPLACE' })}
                  className="px-3 py-2 bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs rounded-lg shadow-xs transition-colors"
                >
                  Replace Existing Data
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmModal({ isOpen: true, mode: 'MERGE' })}
                  className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-lg shadow-xs transition-colors"
                >
                  Merge Backup Records
                </button>
              </div>
              <p className="text-[10px] text-slate-400 text-center">
                A recoverable safety snapshot of your current dataset is saved before either operation.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* CARD 3: SAFETY SNAPSHOT & RECOVERY */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-slate-100 text-slate-700 rounded-lg mt-0.5">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                Emergency Rollback Safety Snapshot
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Before any restore or merge operation, JYOTI Dealer Accounts creates an isolated snapshot of your data in memory.
                If you imported an old or incorrect file by accident, you can roll back instantly.
              </p>
              {snapshotInfo.exists ? (
                <div className="mt-2 flex items-center gap-2 text-xs text-emerald-700 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Pre-restore snapshot available (Created: {snapshotInfo.timestamp})</span>
                </div>
              ) : (
                <div className="mt-2 text-xs text-slate-400">
                  No previous restore snapshots recorded.
                </div>
              )}
            </div>
          </div>

          {snapshotInfo.exists && (
            <button
              onClick={handleRollback}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-800 font-bold text-xs rounded-lg shadow-2xs transition-colors shrink-0"
            >
              <RotateCcw className="w-4 h-4 text-slate-600" />
              Rollback to Snapshot
            </button>
          )}
        </div>
      </div>

      {/* Confirmation Modal */}
      <Modal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal({ isOpen: false, mode: 'REPLACE' })}
        title={confirmModal.mode === 'REPLACE' ? 'Confirm Replace Existing Data' : 'Confirm Merge Backup'}
        subtitle="This action will modify your active local accounts ledger."
        maxWidth="md"
      >
        <div className="space-y-4">
          {confirmModal.mode === 'REPLACE' ? (
            <div className="p-3 bg-rose-50 border border-rose-300 rounded-lg text-rose-900 text-xs space-y-1.5">
              <p className="font-bold">Warning: Overwrite Operation</p>
              <p>
                Restoring a backup from another point in time will replace current records with the contents of this file.
                Any newer purchases or payments recorded after this backup date will be replaced.
              </p>
              <p className="font-semibold text-rose-950">
                An automatic safety snapshot of your current dataset will be created first.
              </p>
            </div>
          ) : (
            <div className="p-3 bg-blue-50 border border-blue-300 rounded-lg text-blue-900 text-xs space-y-1.5">
              <p className="font-bold">Merge Operation</p>
              <p>
                Records from this backup file will be merged with your current accounts.
                Existing dealers, purchases, and payments with matching IDs will be preserved to prevent duplicates.
              </p>
            </div>
          )}

          <div className="p-3 bg-slate-50 rounded border border-slate-200 text-xs space-y-1">
            <div>Dealers to restore: <strong>{validationResult?.recordCounts.dealers}</strong></div>
            <div>Purchases to restore: <strong>{validationResult?.recordCounts.purchases}</strong></div>
            <div>Payments to restore: <strong>{validationResult?.recordCounts.payments}</strong></div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setConfirmModal({ isOpen: false, mode: 'REPLACE' })}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleExecuteRestore(confirmModal.mode)}
              className={`px-4 py-2 text-xs font-bold text-white rounded-lg shadow-xs ${
                confirmModal.mode === 'REPLACE' ? 'bg-rose-700 hover:bg-rose-800' : 'bg-slate-900 hover:bg-slate-800'
              }`}
            >
              {confirmModal.mode === 'REPLACE' ? 'Yes, Replace Existing Records' : 'Yes, Merge Records'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
