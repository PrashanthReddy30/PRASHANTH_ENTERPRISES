import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  Download,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Clock
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  downloadBulkImportTemplate,
  parseAndValidateBulkWorkbook
} from '../../services/bulkImportExcelService';

export function BulkImportEmployeesDrawer({ isOpen, onClose, onSuccess }) {
  const { storeData, hrmStore, currentUser, permissions } = useAuth();
  const fileInputRef = useRef(null);

  const [validationReport, setValidationReport] = useState(null);
  const [fileName, setFileName] = useState('');
  const [importResult, setImportResult] = useState(null);
  const [isImporting, setIsImporting] = useState(false);

  const roleTier =
    currentUser?.id === 'PE000'
      ? 'Global Admin'
      : currentUser?.roleTier || currentUser?.systemRole || 'Employee';

  const isMultiBranchAuthorized =
    permissions?.isGlobalAdmin ||
    roleTier === 'Global Admin' ||
    roleTier === 'Central HR' ||
    roleTier === 'HR Admin';

  const authorizedBranch =
    currentUser?.branchScope &&
    currentUser.branchScope !== 'All Hubs' &&
    currentUser.branchScope !== 'Company-Wide'
      ? currentUser.branchScope
      : currentUser?.branch || 'Hyderabad';

  const existingEmployeeIds = useMemo(() => {
    const set = new Set();
    (storeData?.employees || []).forEach((e) => {
      if (e.id) set.add(String(e.id).trim().toUpperCase());
      if (e.employeeId) set.add(String(e.employeeId).trim().toUpperCase());
    });
    return set;
  }, [storeData?.employees]);

  if (!isOpen) return null;

  const handleDownloadTemplate = () => {
    downloadBulkImportTemplate(isMultiBranchAuthorized ? 'Hyderabad' : authorizedBranch);
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setImportResult(null);

    try {
      const buffer = await file.arrayBuffer();
      const report = parseAndValidateBulkWorkbook(buffer, {
        existingEmployeeIds,
        isMultiBranchAuthorized,
        authorizedBranch
      });
      setValidationReport(report);
    } catch (err) {
      alert(`Failed to parse Excel/CSV file: ${err.message}`);
    }
  };

  const validRecords = validationReport?.records || [];
  const canCommit =
    validRecords.length > 0 &&
    !validationReport?.hasBlockingErrors &&
    !isImporting;

  const handleConfirmImport = () => {
    if (!canCommit) return;
    setIsImporting(true);
    try {
      const res = hrmStore.bulkImportEmployees(validRecords, currentUser.id, currentUser.name);
      setImportResult(res);
      setValidationReport(null);
      setFileName('');
      if (onSuccess) onSuccess(res);
    } catch (err) {
      alert(`Bulk import failed: ${err.message}`);
    } finally {
      setIsImporting(false);
    }
  };

  const importHistory = storeData?.bulkImportHistory || [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 animate-fade-in">
      <div className="flex-1" onClick={onClose} />
      <div className="w-full max-w-5xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-brand-600" />
              <span>Bulk Import Employees (6-Sheet Employee &amp; Finance Workbook)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Imports Employee Master, Salary Structure, Salary Deductions, Bank &amp; Statutory, Historical Payroll, and Tax &amp; Salary Revisions linked by Employee ID.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Branch-Level Security Banner */}
          <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-3.5 flex items-start gap-2.5 text-xs text-brand-900">
            <ShieldCheck className="h-4 w-4 text-brand-600 shrink-0 mt-0.5" />
            <div>
              {isMultiBranchAuthorized ? (
                <span>
                  <strong>Multi-Hub Authorized ({roleTier}):</strong> You may import employees across Hyderabad, Chennai, and Mumbai hubs.
                </span>
              ) : (
                <span>
                  <strong>Branch Security Lock ({authorizedBranch} Hub):</strong> All imported employee records are strictly locked to <strong>{authorizedBranch}</strong>. Cross-branch rows will be rejected during validation.
                </span>
              )}
            </div>
          </div>

          {/* Step 1 & 2: Download Template + Upload File */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="text-xs font-bold text-slate-900">1. Download Employee + Finance Excel Template</div>
              <p className="text-[11px] text-slate-500">
                Includes <strong>Instructions</strong> + 6 worksheets: <em>Employee Master</em>, <em>Salary Structure</em>, <em>Salary Deductions</em>, <em>Bank and Statutory Details</em>, <em>Historical Payroll</em>, and <em>Tax and Salary Revision History</em>.
              </p>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs"
              >
                <Download className="h-4 w-4 text-brand-600" />
                <span>Download Employee Excel Template</span>
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="text-xs font-bold text-slate-900">2. Upload Completed Excel Workbook</div>
              <p className="text-[11px] text-slate-500">
                Validates all 6 worksheets in order, matches every row by <strong>Employee ID</strong>, checks duplicates/dates, and flags any unsupported sheets or columns.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs"
                >
                  <Upload className="h-4 w-4" />
                  <span>Select Excel File (.xlsx)</span>
                </button>
                {fileName && <span className="text-[11px] font-mono text-slate-600 truncate max-w-[200px]">{fileName}</span>}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
            </div>
          </div>

          {/* Import Result Banner */}
          {importResult && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>
                  Import Complete: {importResult.importedCount} employee(s) + linked Finance, Bank, and Historical Payroll data imported into {importResult.historyEntry.branchScope}.
                </span>
              </div>
            </div>
          )}

          {/* Sheet-Wise Validation Results & Preview */}
          {validationReport && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Sheet-Wise Validation Results
                </div>
                <button
                  type="button"
                  disabled={!canCommit}
                  onClick={handleConfirmImport}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 text-xs font-semibold text-white shadow-xs"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {isImporting ? 'Importing...' : `Confirm & Import (${validRecords.length} Employees)`}
                  </span>
                </button>
              </div>

              {/* Unsupported Sheets / Columns Alert */}
              {(validationReport.unsupportedSheets.length > 0 ||
                Object.keys(validationReport.unsupportedColumns).length > 0) && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-800 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="h-4 w-4 text-rose-600" />
                    <span>Unsupported Worksheets or Columns Detected (Batch Blocked)</span>
                  </div>
                  {validationReport.unsupportedSheets.length > 0 && (
                    <p>Unsupported sheets: {validationReport.unsupportedSheets.join(', ')}</p>
                  )}
                  {Object.entries(validationReport.unsupportedColumns).map(([sName, cols]) => (
                    <p key={sName}>
                      <strong>{sName}</strong> unsupported columns: {cols.join(', ')}
                    </p>
                  ))}
                </div>
              )}

              {/* 6-Sheet Status Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {validationReport.sheetResults.map((s) => (
                  <div
                    key={s.sheetName}
                    className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                      s.errors.length > 0 ? 'border-rose-200 bg-rose-50/40' : 'border-emerald-200 bg-emerald-50/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 truncate">{s.sheetName}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          s.errors.length > 0 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {s.errors.length > 0 ? `${s.errors.length} Error(s)` : `${s.validRows}/${s.totalRows} Valid`}
                      </span>
                    </div>
                    {s.errors.length > 0 && (
                      <ul className="space-y-0.5 text-[11px] text-rose-700 max-h-24 overflow-y-auto">
                        {s.errors.map((err, idx) => (
                          <li key={idx}>
                            Row {err.row} ({err.employeeId}): {err.message}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>

              {/* Matched Employee Preview Table */}
              {validRecords.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase text-slate-600">
                        <th className="py-2 px-3">Emp ID</th>
                        <th className="py-2 px-3">Employee Master</th>
                        <th className="py-2 px-3">Salary Structure</th>
                        <th className="py-2 px-3">Deductions / Net</th>
                        <th className="py-2 px-3">Bank / PAN</th>
                        <th className="py-2 px-3">History &amp; Revisions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {validRecords.map((rec) => {
                        const sal = rec.salaryStructures[0];
                        const ded = rec.salaryDeductions;
                        return (
                          <tr key={rec.employeeId} className="bg-white">
                            <td className="py-2 px-3 font-mono font-bold text-slate-900">{rec.employeeId}</td>
                            <td className="py-2 px-3">
                              <div className="font-semibold text-slate-900">{rec.name}</div>
                              <div className="text-[11px] text-slate-500">{rec.branch} • {rec.department}</div>
                            </td>
                            <td className="py-2 px-3 font-mono text-[11px]">
                              {sal ? `Gross: ₹${(sal.gross ?? 0).toLocaleString('en-IN')} (${sal.effectiveDate || 'Active'})` : '—'}
                            </td>
                            <td className="py-2 px-3 font-mono text-[11px]">
                              {ded ? `Ded: ₹${(ded.totalDeductions ?? 0).toLocaleString('en-IN')} • Net: ₹${(ded.net ?? 0).toLocaleString('en-IN')}` : '—'}
                            </td>
                            <td className="py-2 px-3 text-[11px]">
                              <div>{rec.bankStatutory?.bankName || '—'}</div>
                              <div className="font-mono text-[10px] text-slate-500">{rec.bankStatutory?.panNumber || '—'}</div>
                            </td>
                            <td className="py-2 px-3 text-[11px] text-slate-600">
                              {rec.payrollHistory.length} payroll • {rec.taxAndRevisions.length} revision(s)
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Import History */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              <span>Recent Import History ({importHistory.length})</span>
            </h3>
            {importHistory.length === 0 ? (
              <p className="text-xs text-slate-400">No bulk imports recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {importHistory.slice(0, 5).map((h) => (
                  <div
                    key={h.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-800">{h.importedCount} Imported</span>
                      {h.skippedCount > 0 && <span className="text-rose-600 font-semibold ml-2">• {h.skippedCount} Skipped</span>}
                      <span className="text-slate-500 ml-2">by {h.importedBy} ({h.branchScope})</span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">
                      {new Date(h.timestamp).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default BulkImportEmployeesDrawer;
