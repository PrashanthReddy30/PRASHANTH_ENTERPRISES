import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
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

export function BulkImportEmployeesDrawer({ isOpen, onClose, onSuccess }) {
  const { storeData, hrmStore, currentUser, permissions } = useAuth();
  const fileInputRef = useRef(null);

  const [parsedRows, setParsedRows] = useState([]);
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
    const wb = XLSX.utils.book_new();
    const branchSample = isMultiBranchAuthorized ? 'Hyderabad' : authorizedBranch;

    const masterSheet = XLSX.utils.json_to_sheet([
      {
        'Employee ID': 'PE101',
        'Full Name': 'Arjun Mehta',
        'Official Email': 'arjun.mehta@prashanthenterprises.in',
        Mobile: '+91 98480 55101',
        Gender: 'Male',
        'Date of Birth': '1994-08-12',
        Designation: 'Senior Software Engineer',
        Department: 'Information Technology',
        Branch: branchSample,
        'Date of Joining': '2026-12-01',
        'Employment Type': 'Full-Time Permanent',
        'Reporting Manager': 'Rajesh Kannan',
        'Current Address': 'Madhapur, Hyderabad'
      }
    ]);

    const salarySheet = XLSX.utils.json_to_sheet([
      {
        'Employee ID': 'PE101',
        'Monthly Gross': 90000,
        'Basic Salary': 36000,
        HRA: 18000,
        'Special Allowance': 36000,
        'Employee PF': 1800,
        ESIC: 0,
        'Professional Tax': 200,
        TDS: 4500
      }
    ]);

    const bankSheet = XLSX.utils.json_to_sheet([
      {
        'Employee ID': 'PE101',
        'Bank Name': 'HDFC Bank Ltd',
        'Account Number': '5010048291101',
        'IFSC Code': 'HDFC0001823',
        'Branch Name': `${branchSample} Main Branch`,
        'PAN Number': 'ABCDE1234F',
        UAN: '100984920101',
        'PF Number': 'AP/HYD/0091823/101',
        'ESIC Number': ''
      }
    ]);

    const payrollHistorySheet = XLSX.utils.json_to_sheet([
      {
        'Employee ID': 'PE101',
        'Payroll Month': 'November 2026',
        'Gross Earned': 90000,
        'Total Deductions': 6500,
        'Net Paid': 83500,
        'Payment Date': '2026-11-30',
        Status: 'Paid'
      }
    ]);

    XLSX.utils.book_append_sheet(wb, masterSheet, '1_Employee_Master');
    XLSX.utils.book_append_sheet(wb, salarySheet, '2_Salary_Finance');
    XLSX.utils.book_append_sheet(wb, bankSheet, '3_Bank_Statutory');
    XLSX.utils.book_append_sheet(wb, payrollHistorySheet, '4_Previous_Payroll_History');

    XLSX.writeFile(wb, `Prashanth_Enterprises_Bulk_Import_Template_${branchSample}.xlsx`);
  };

  const getField = (row, keys) => {
    for (const k of keys) {
      if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') {
        return String(row[k]).trim();
      }
    }
    return '';
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setImportResult(null);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });

      const masterRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]] || {}, { defval: '' });
      const salarySheetName = wb.SheetNames.find((n) => n.toLowerCase().includes('salary')) || '';
      const bankSheetName = wb.SheetNames.find((n) => n.toLowerCase().includes('bank')) || '';
      const historySheetName = wb.SheetNames.find((n) => n.toLowerCase().includes('history') || n.toLowerCase().includes('payroll')) || '';

      const salaryRows = salarySheetName ? XLSX.utils.sheet_to_json(wb.Sheets[salarySheetName], { defval: '' }) : [];
      const bankRows = bankSheetName ? XLSX.utils.sheet_to_json(wb.Sheets[bankSheetName], { defval: '' }) : [];
      const historyRows = historySheetName ? XLSX.utils.sheet_to_json(wb.Sheets[historySheetName], { defval: '' }) : [];

      const salaryMap = new Map();
      salaryRows.forEach((r) => {
        const id = getField(r, ['Employee ID', 'employeeId', 'Emp ID', 'ID']).toUpperCase();
        if (id) salaryMap.set(id, r);
      });

      const bankMap = new Map();
      bankRows.forEach((r) => {
        const id = getField(r, ['Employee ID', 'employeeId', 'Emp ID', 'ID']).toUpperCase();
        if (id) bankMap.set(id, r);
      });

      const historyMap = new Map();
      historyRows.forEach((r) => {
        const id = getField(r, ['Employee ID', 'employeeId', 'Emp ID', 'ID']).toUpperCase();
        if (id) {
          if (!historyMap.has(id)) historyMap.set(id, []);
          historyMap.get(id).push({
            month: getField(r, ['Payroll Month', 'Month', 'period']),
            gross: Number(getField(r, ['Gross Earned', 'Gross', 'gross']) || 0),
            deductions: Number(getField(r, ['Total Deductions', 'Deductions']) || 0),
            net: Number(getField(r, ['Net Paid', 'Net', 'net']) || 0),
            paymentDate: getField(r, ['Payment Date', 'Date']),
            status: getField(r, ['Status']) || 'Paid'
          });
        }
      });

      const seenInFile = new Set();
      const merged = masterRows.map((row, idx) => {
        const empId = getField(row, ['Employee ID', 'employeeId', 'Emp ID', 'ID']);
        const empKey = empId.toUpperCase();
        const name = getField(row, ['Full Name', 'Name', 'fullName', 'name']);
        const email = getField(row, ['Official Email', 'Email', 'email']);
        const uploadedBranch = getField(row, ['Branch', 'branch', 'Hub']);

        const sal = salaryMap.get(empKey) || row;
        const bnk = bankMap.get(empKey) || row;
        const hist = historyMap.get(empKey) || [];

        const errors = [];
        if (!empId) errors.push('Missing Employee ID');
        if (!name) errors.push('Missing Name');
        if (!email || !email.includes('@')) errors.push('Invalid Email');
        if (empKey && existingEmployeeIds.has(empKey)) errors.push('Duplicate Employee ID (already exists)');
        if (empKey && seenInFile.has(empKey)) errors.push('Duplicate Employee ID in file');
        if (empKey) seenInFile.add(empKey);

        const branchOverridden =
          !isMultiBranchAuthorized &&
          uploadedBranch &&
          uploadedBranch.toLowerCase() !== authorizedBranch.toLowerCase();

        return {
          rowNum: idx + 1,
          employeeId: empId,
          name,
          email,
          phone: getField(row, ['Mobile', 'Phone', 'phone']),
          gender: getField(row, ['Gender', 'gender']),
          dob: getField(row, ['Date of Birth', 'DOB', 'dob']),
          role: getField(row, ['Designation', 'Role', 'role']),
          department: getField(row, ['Department', 'department']),
          branch: isMultiBranchAuthorized ? (uploadedBranch || authorizedBranch) : authorizedBranch,
          branchOverridden,
          joiningDate: getField(row, ['Date of Joining', 'Joining Date', 'joiningDate']),
          employmentType: getField(row, ['Employment Type', 'employmentType']),
          managerName: getField(row, ['Reporting Manager', 'Manager', 'managerName']),
          currentAddress: getField(row, ['Current Address', 'Address', 'currentAddress']),
          gross: Number(getField(sal, ['Monthly Gross', 'Gross', 'gross']) || 0),
          basic: Number(getField(sal, ['Basic Salary', 'Basic', 'basic']) || 0),
          hra: Number(getField(sal, ['HRA', 'hra']) || 0),
          specialAllowance: Number(getField(sal, ['Special Allowance', 'specialAllowance']) || 0),
          pf: Number(getField(sal, ['Employee PF', 'PF', 'pf']) || 0),
          esi: Number(getField(sal, ['ESIC', 'ESI', 'esi']) || 0),
          pt: getField(sal, ['Professional Tax', 'PT', 'pt']),
          tds: Number(getField(sal, ['TDS', 'tds']) || 0),
          bankName: getField(bnk, ['Bank Name', 'bankName']),
          accountNumber: getField(bnk, ['Account Number', 'accountNumber']),
          ifscCode: getField(bnk, ['IFSC Code', 'ifscCode']),
          bankBranchName: getField(bnk, ['Branch Name', 'bankBranchName']),
          panNumber: getField(bnk, ['PAN Number', 'PAN', 'panNumber']),
          uan: getField(bnk, ['UAN', 'uan']),
          pfNumber: getField(bnk, ['PF Number', 'pfNumber']),
          esicNumber: getField(bnk, ['ESIC Number', 'esicNumber']),
          payrollHistory: hist,
          isValid: errors.length === 0,
          errors
        };
      });

      setParsedRows(merged);
    } catch (err) {
      alert(`Failed to parse Excel/CSV file: ${err.message}`);
    }
  };

  const validRows = parsedRows.filter((r) => r.isValid);
  const invalidRows = parsedRows.filter((r) => !r.isValid);

  const handleConfirmImport = () => {
    if (validRows.length === 0 || isImporting) return;
    setIsImporting(true);
    try {
      const res = hrmStore.bulkImportEmployees(validRows, currentUser.id, currentUser.name);
      setImportResult(res);
      setParsedRows([]);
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
      <div className="w-full max-w-4xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-brand-600" />
              <span>Bulk Import Employees</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Import employee master, salary &amp; finance, bank/statutory details, and previous payroll history matched by Employee ID.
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
                  <strong>Branch Security Lock ({authorizedBranch} Hub):</strong> All imported employee records are strictly assigned to <strong>{authorizedBranch}</strong>. Cross-branch values in uploaded files are blocked.
                </span>
              )}
            </div>
          </div>

          {/* Step 1 & 2: Download Template + Upload File */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="text-xs font-bold text-slate-900">1. Download Employee Excel Template</div>
              <p className="text-[11px] text-slate-500">
                Multi-sheet workbook (`1_Employee_Master`, `2_Salary_Finance`, `3_Bank_Statutory`, `4_Previous_Payroll_History`) linked by Employee ID.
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
              <div className="text-xs font-bold text-slate-900">2. Upload Excel / CSV File</div>
              <p className="text-[11px] text-slate-500">
                Supports `.xlsx`, `.xls`, and `.csv` files. Validates duplicates, missing fields, and branch scope before import.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs"
                >
                  <Upload className="h-4 w-4" />
                  <span>Select Excel / CSV File</span>
                </button>
                {fileName && <span className="text-[11px] font-mono text-slate-600 truncate max-w-[180px]">{fileName}</span>}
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
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 space-y-1">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>
                  Import Complete: {importResult.importedCount} employee(s) imported into {importResult.historyEntry.branchScope}
                  {importResult.skippedCount > 0 ? ` (${importResult.skippedCount} skipped)` : ''}.
                </span>
              </div>
            </div>
          )}

          {/* Validation & Preview Table */}
          {parsedRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-slate-700">
                    Total: {parsedRows.length}
                  </span>
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-emerald-700">
                    Valid: {validRows.length}
                  </span>
                  {invalidRows.length > 0 && (
                    <span className="rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-rose-700">
                      Duplicates / Errors: {invalidRows.length}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={validRows.length === 0 || isImporting}
                  onClick={handleConfirmImport}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white shadow-xs"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{isImporting ? 'Importing...' : `Confirm & Import (${validRows.length})`}</span>
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase text-slate-600">
                      <th className="py-2 px-3">Emp ID</th>
                      <th className="py-2 px-3">Name &amp; Email</th>
                      <th className="py-2 px-3">Branch &amp; Dept</th>
                      <th className="py-2 px-3">Monthly Gross</th>
                      <th className="py-2 px-3">Bank / PAN</th>
                      <th className="py-2 px-3">History</th>
                      <th className="py-2 px-3">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedRows.map((row) => (
                      <tr key={row.rowNum} className={row.isValid ? 'bg-white' : 'bg-rose-50/40'}>
                        <td className="py-2 px-3 font-mono font-bold text-slate-900">{row.employeeId || '—'}</td>
                        <td className="py-2 px-3">
                          <div className="font-semibold text-slate-900">{row.name || '—'}</div>
                          <div className="text-[11px] text-slate-500">{row.email || '—'}</div>
                        </td>
                        <td className="py-2 px-3">
                          <div className="font-medium text-slate-800">{row.branch}</div>
                          <div className="text-[10px] text-slate-500">{row.department || 'Operations'}</div>
                          {row.branchOverridden && (
                            <span className="inline-block mt-0.5 rounded bg-amber-100 px-1.5 py-0.2 text-[9px] font-bold text-amber-800">
                              Enforced to {authorizedBranch}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono font-semibold text-slate-800">
                          {row.gross > 0 ? `₹${row.gross.toLocaleString('en-IN')}` : '—'}
                        </td>
                        <td className="py-2 px-3 text-[11px] text-slate-600">
                          <div>{row.bankName || '—'}</div>
                          <div className="font-mono text-[10px]">{row.panNumber || '—'}</div>
                        </td>
                        <td className="py-2 px-3 text-[11px] text-slate-600">
                          {row.payrollHistory.length} slip(s)
                        </td>
                        <td className="py-2 px-3">
                          {row.isValid ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" /> Ready
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              <AlertCircle className="h-3 w-3" /> {row.errors.join(', ')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
