import React, { useState } from 'react';
import { Info, X, HardDrive, ShieldCheck, Download, ChevronRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const FirstUseBanner: React.FC = () => {
  const { data, dismissFirstUseNotice, setActiveTab } = useApp();
  const [isExpanded, setIsExpanded] = useState(false);

  if (data.settings.hasDismissedFirstUseNotice && !isExpanded) {
    return null;
  }

  return (
    <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-4 sm:p-5 mb-6 shadow-xs relative">
      <div className="flex items-start gap-3 sm:gap-4">
        <div className="p-2.5 bg-blue-600 text-white rounded-lg shadow-xs shrink-0 mt-0.5">
          <HardDrive className="w-5 h-5" />
        </div>
        <div className="flex-1 pr-6">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-bold text-slate-800 text-sm sm:text-base">
              Local Browser Storage &amp; Data Security Notice
            </h4>
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">
              Browser-Specific Profile
            </span>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
            JYOTI Dealer Accounts stores your accounts, purchases, and payment records securely inside your current browser profile (<code className="px-1.5 py-0.5 bg-white rounded border border-blue-200 font-mono text-xs text-blue-900 font-medium">LocalStorage</code>). 
            No records are uploaded to external cloud servers, protecting your confidential supplier pricing and credit balances.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 mt-3 pt-3 border-t border-blue-100/80 text-xs text-slate-700">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Belongs strictly to this browser and device</span>
            </div>
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Clearing browser history will remove local data</span>
            </div>
            <div className="flex items-center gap-2">
              <Download className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Regular JSON export recommended (every 7 days)</span>
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-3">
            <button
              onClick={() => setActiveTab('backup')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg shadow-xs transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Go to Backup &amp; Restore
              <ChevronRight className="w-3 h-3" />
            </button>
            <button
              onClick={dismissFirstUseNotice}
              className="text-xs text-slate-500 hover:text-slate-800 font-medium hover:underline px-2 py-1"
            >
              Acknowledge &amp; Dismiss
            </button>
          </div>
        </div>

        <button
          onClick={dismissFirstUseNotice}
          className="absolute top-3.5 right-3.5 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-blue-100/60 transition-colors"
          title="Dismiss notification"
          aria-label="Dismiss notice"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
