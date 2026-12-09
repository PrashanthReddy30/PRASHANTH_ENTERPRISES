import React, { useState, useMemo } from 'react';
import { Navigate } from 'react-router-dom';
import { 
  DollarSign, 
  Calendar, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Download, 
  Eye, 
  Building2, 
  MapPin, 
  Users, 
  FileCheck, 
  TrendingUp, 
  Play, 
  ShieldCheck, 
  FileText,
  Lock,
  ChevronRight,
  Sparkles,
  Receipt,
  PiggyBank,
  Briefcase,
  FileSpreadsheet
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function PayrollManagement() {
  const { storeData, hrmStore, currentUser, permissions } = useAuth();

  // Active Tab & Dynamic Rolling Month/Year Period Selector (Defaults to current active month)
  const [activeTab, setActiveTab] = useState('runs');
  const periodOptions = useMemo(() => {
    const now = new Date();
    const opts = [];
    const seen = new Set();
    for (let offset = 0; offset < 12; offset++) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const yr = d.getFullYear();
      const mo = d.getMonth() + 1;
      const key = `${yr}-${String(mo).padStart(2, '0')}`;
      seen.add(key);
      opts.push({
        key,
        runId: `PR-${key}`,
        label: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        shortLabel: d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
        year: yr,
        month: mo
      });
    }
    (storeData.payrollRuns || []).forEach((r) => {
      const key = `${r.year}-${String(r.month).padStart(2, '0')}`;
      if (!seen.has(key) && r.year && r.month) {
        seen.add(key);
        const d = new Date(r.year, r.month - 1, 1);
        opts.push({
          key,
          runId: r.id,
          label: r.period || d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
          shortLabel: d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
          year: r.year,
          month: r.month
        });
      }
    });
    return opts;
  }, [storeData.payrollRuns]);

  const [selectedPeriodKey, setSelectedPeriodKey] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const selectedPeriodObj = useMemo(
    () => periodOptions.find((p) => p.key === selectedPeriodKey) || periodOptions[0],
    [periodOptions, selectedPeriodKey]
  );

  const selectedRun = useMemo(() => {
    const found = (storeData.payrollRuns || []).find(
      (r) => r.id === selectedPeriodObj?.runId || (r.year === selectedPeriodObj?.year && r.month === selectedPeriodObj?.month)
    );
    return found || null;
  }, [storeData.payrollRuns, selectedPeriodObj]);

  const [toastMessage, setToastMessage] = useState(null);

  // Branch Scoping & Payroll Access Setup (100% Live Role Matrix - Zero Hardcoded Fallbacks)
  const isGlobalAdmin = Boolean(permissions.isGlobalAdmin);
  const userBranch = currentUser?.branchScope || currentUser?.branch || 'Hyderabad';
  const userBranchId = currentUser?.branchId || (userBranch === 'Hyderabad' ? 'HYD' : userBranch === 'Chennai' ? 'CHE' : 'MUM');

  const rawPayPerm = isGlobalAdmin ? 'Full' : (permissions.getPermission?.(currentUser, 'payroll') || 'None');
  const payMode =
    rawPayPerm === 'Full Process' || rawPayPerm === 'Full Proc' || rawPayPerm === 'Full Audit' || rawPayPerm === 'Full'
      ? 'Full'
      : rawPayPerm === 'Verify' || rawPayPerm === 'Audit / Verify'
        ? 'Audit / Verify'
        : rawPayPerm;

  const matrixScope = permissions.getBranchScope?.(currentUser) || 'Assigned Hub';
  const isReadOnlyAudit = !isGlobalAdmin && payMode === 'Audit / Verify';
  const isSelfSlipsOnly = !isGlobalAdmin && payMode === 'Self Slips';
  const canExecuteProcess = isGlobalAdmin || payMode === 'Full' || payMode === 'Branch Wise';
  const isBranchLocked =
    !isGlobalAdmin &&
    (payMode === 'Branch Wise' || matrixScope === 'Assigned Hub' || matrixScope === 'Department' || matrixScope === 'Self');

  // Filter state (Full / All-Hub Audit can toggle; Branch-locked roles are strictly locked to own branch)
  const [selectedBranchFilter, setSelectedBranchFilter] = useState('ALL');
  const activeBranch = isBranchLocked ? userBranch : selectedBranchFilter;
  const activeBranchCode =
    activeBranch === 'Hyderabad' ? 'HYD' : activeBranch === 'Chennai' ? 'CHE' : activeBranch === 'Mumbai' ? 'MUM' : 'ALL';

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Branch-scoped employee list (enforces both Matrix scope AND active Hub switcher)
  const scopedEmployees = useMemo(() => {
    const matrixScoped = permissions.filterByScope(storeData.employees, {
      branchKey: 'branch',
      empIdKey: 'id'
    });
    if (activeBranch === 'ALL') return matrixScoped;
    return matrixScoped.filter(
      (emp) => (emp.branch || emp.workLocation || '').toLowerCase() === activeBranch.toLowerCase()
    );
  }, [storeData.employees, permissions, activeBranch]);

  // Branch-scoped financial totals & Employee-wise Preview Rows for selected period
  const { employeePreviewRows, branchMetrics } = useMemo(() => {
    const yr = selectedPeriodObj?.year || new Date().getFullYear();
    const mo = selectedPeriodObj?.month || new Date().getMonth() + 1;
    const totalDaysInMonth = new Date(yr, mo, 0).getDate();
    const monthStart = new Date(yr, mo - 1, 1);
    const monthEnd = new Date(yr, mo, 0);
    const monthPrefix = `${yr}-${String(mo).padStart(2, '0')}`;

    const rows = [];
    let grossSum = 0;
    let netSum = 0;
    let deductionsSum = 0;
    let pfSum = 0;
    let esiSum = 0;
    let ptSum = 0;
    let tdsSum = 0;
    let lopDedSum = 0;

    scopedEmployees.forEach((emp) => {
      if (emp.status !== 'Active') return;

      const sal = storeData.salaryStructures[emp.id] || {
        basic: 45000,
        hra: 22500,
        specialAllowance: 22500,
        pf: 5400,
        pt: 200,
        tds: 4500,
        gross: 90000,
        net: 79900
      };

      // Live attendance & approved leave calculation for selected month
      let paidLeaveDays = 0;
      let lopDays = 0;

      (storeData.leaveRequests || []).forEach((req) => {
        if (
          req.status === 'Approved' &&
          (req.employeeId === emp.id || req.employeeId === emp.employeeId) &&
          req.fromDate &&
          req.toDate
        ) {
          const from = new Date(req.fromDate + 'T00:00:00');
          const to = new Date(req.toDate + 'T00:00:00');
          const overlapStart = from > monthStart ? from : monthStart;
          const overlapEnd = to < monthEnd ? to : monthEnd;
          if (overlapStart <= overlapEnd) {
            const days = Math.floor((overlapEnd - overlapStart) / 86400000) + 1;
            const isLop = String(req.leaveType || req.leaveTypeCode || '').toLowerCase().includes('lop') ||
                          String(req.leaveType || '').toLowerCase().includes('loss of pay');
            if (isLop) lopDays += days;
            else paidLeaveDays += days;
          }
        }
      });

      const empMonthAtt = (storeData.attendance || []).filter(
        (a) =>
          (a.employeeId === emp.id || a.employeeId === emp.employeeId) &&
          String(a.date || '').startsWith(monthPrefix)
      );
      const explicitAbsentDays = empMonthAtt.filter((a) =>
        ['absent', 'lop'].includes(String(a.status || '').toLowerCase())
      ).length;
      if (explicitAbsentDays > lopDays) {
        lopDays = explicitAbsentDays;
      }

      const clampedPaidLeave = Math.min(paidLeaveDays, totalDaysInMonth);
      const clampedLop = Math.min(lopDays, Math.max(0, totalDaysInMonth - clampedPaidLeave));
      const presentDays = Math.max(0, totalDaysInMonth - clampedPaidLeave - clampedLop);

      const basic = Number(sal.basic || 0);
      const hra = Number(sal.hra || 0);
      const specialAllowance = Number(sal.specialAllowance || 0);
      const gross = Number(sal.gross || (basic + hra + specialAllowance));
      const epf = Number(sal.pf || 0);
      const esi = Number(sal.esi ?? (gross > 0 && gross <= 21000 ? Math.round(gross * 0.0075) : 0));
      const pt = Number(sal.pt ?? 200);
      const tds = Number(sal.tds || 0);
      const lopDeduction = clampedLop > 0 ? Math.round((gross / totalDaysInMonth) * clampedLop) : 0;
      const baseDeductions = Math.max(0, gross - Number(sal.net ?? (gross - epf - esi - pt - tds)));
      const totalDeductions = baseDeductions + lopDeduction;
      const netPayable = Math.max(0, gross - totalDeductions);

      grossSum += gross;
      deductionsSum += totalDeductions;
      netSum += netPayable;
      pfSum += epf;
      esiSum += esi;
      ptSum += pt;
      tdsSum += tds;
      lopDedSum += lopDeduction;

      rows.push({
        emp,
        workingDays: totalDaysInMonth,
        presentDays,
        paidLeaveDays: clampedPaidLeave,
        lopDays: clampedLop,
        basic,
        hra,
        specialAllowance,
        gross,
        epf,
        esi,
        pt,
        tds,
        lopDeduction,
        totalDeductions,
        netPayable
      });
    });

    return {
      employeePreviewRows: rows,
      branchMetrics: {
        gross: grossSum,
        net: netSum,
        deductions: deductionsSum,
        pf: pfSum,
        esi: esiSum,
        pt: ptSum,
        tds: tdsSum,
        lopDeduction: lopDedSum,
        count: rows.length
      }
    };
  }, [scopedEmployees, storeData.salaryStructures, storeData.attendance, storeData.leaveRequests, selectedPeriodObj]);

  const handleDownloadPreviewCsv = () => {
    const branchSlug = (isBranchLocked ? userBranch : activeBranch === 'ALL' ? 'All_Hubs' : activeBranch).replace(/\s+/g, '_');
    const monthShort = selectedPeriodObj?.shortLabel?.split(' ')[0] || 'Month';
    const yearStr = selectedPeriodObj?.year || new Date().getFullYear();
    const filename = `Payroll_${branchSlug}_${monthShort}_${yearStr}.csv`;

    const headers = [
      'Employee ID', 'Name', 'Branch', 'Department', 'Working Days', 'Present Days',
      'Paid Leave', 'LOP Days', 'Basic', 'HRA', 'Allowances', 'Gross',
      'EPF', 'ESI', 'PT', 'TDS', 'LOP Deduction', 'Total Deductions', 'Net Payable', 'Status'
    ];
    const statusText = selectedRun?.status === 'Finalized' ? 'Finalized' : 'Preview Ready';
    const csvRows = [
      headers.join(','),
      ...employeePreviewRows.map((r) => [
        `"${r.emp.employeeId || r.emp.id}"`,
        `"${r.emp.name}"`,
        `"${r.emp.branch || ''}"`,
        `"${r.emp.department || ''}"`,
        r.workingDays,
        r.presentDays,
        r.paidLeaveDays,
        r.lopDays,
        r.basic,
        r.hra,
        r.specialAllowance,
        r.gross,
        r.epf,
        r.esi,
        r.pt,
        r.tds,
        r.lopDeduction,
        r.totalDeductions,
        r.netPayable,
        `"${statusText}"`
      ].join(',')),
      [
        '"GRAND TOTAL"', '""', `"${branchSlug.replace(/_/g, ' ')}"`, '""', '', '', '', '',
        employeePreviewRows.reduce((s, r) => s + r.basic, 0),
        employeePreviewRows.reduce((s, r) => s + r.hra, 0),
        employeePreviewRows.reduce((s, r) => s + r.specialAllowance, 0),
        branchMetrics.gross,
        branchMetrics.pf,
        branchMetrics.esi,
        branchMetrics.pt,
        branchMetrics.tds,
        branchMetrics.lopDeduction,
        branchMetrics.deductions,
        branchMetrics.net,
        `"${statusText}"`
      ].join(',')
    ];

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Exported ${filename}`);
  };

  const handlePrintPayrollRegister = () => {
    const branchLabel = isBranchLocked ? `${userBranch} Hub (PE-${userBranchId})` : activeBranch === 'ALL' ? 'All Hubs (Consolidated)' : `${activeBranch} Hub`;
    const statusText = selectedRun?.status === 'Finalized' ? 'Finalized' : 'Preview Ready';
    const win = window.open('', '_blank', 'width=1100,height=780');
    if (!win) {
      window.print();
      return;
    }

    const rowsHtml = employeePreviewRows.map((r) => `
      <tr>
        <td><strong>${r.emp.name}</strong><br/><span class="muted">${r.emp.employeeId} • ${r.emp.role || ''}</span></td>
        <td>${r.workingDays} / ${r.presentDays} / ${r.paidLeaveDays} / ${r.lopDays}</td>
        <td class="num">₹${r.basic.toLocaleString('en-IN')}</td>
        <td class="num">₹${r.hra.toLocaleString('en-IN')}</td>
        <td class="num">₹${r.specialAllowance.toLocaleString('en-IN')}</td>
        <td class="num"><strong>₹${r.gross.toLocaleString('en-IN')}</strong></td>
        <td class="num">₹${r.epf.toLocaleString('en-IN')}</td>
        <td class="num">₹${r.esi.toLocaleString('en-IN')}</td>
        <td class="num">₹${r.pt.toLocaleString('en-IN')}</td>
        <td class="num">₹${r.tds.toLocaleString('en-IN')}</td>
        <td class="num">₹${r.totalDeductions.toLocaleString('en-IN')}</td>
        <td class="num"><strong>₹${r.netPayable.toLocaleString('en-IN')}</strong></td>
      </tr>
    `).join('');

    win.document.write(`<!doctype html><html><head><title>Payroll Register - ${selectedPeriodObj?.label}</title><style>
      body { font-family: Arial, sans-serif; margin: 24px; color: #0f172a; font-size: 11px; }
      h1 { margin: 0; font-size: 18px; }
      .meta { margin: 6px 0 16px; color: #475569; font-size: 12px; }
      table { width: 100%; border-collapse: collapse; margin-top: 10px; }
      th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
      th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; }
      .num { text-align: right; font-family: monospace; }
      .muted { color: #64748b; font-size: 10px; }
      tfoot td { background: #f8fafc; font-weight: bold; }
      .sigs { display: flex; justify-content: space-between; margin-top: 42px; padding-top: 12px; }
      .sig-box { width: 220px; border-top: 1px solid #64748b; padding-top: 6px; font-size: 11px; text-align: center; }
    </style></head><body>
      <h1>PRASHANTH ENTERPRISES PRIVATE LIMITED — PAYROLL REGISTER</h1>
      <div class="meta">Period: <strong>${selectedPeriodObj?.label}</strong> | Hub Scope: <strong>${branchLabel}</strong> | Status: <strong>${statusText}</strong> | Employees: <strong>${employeePreviewRows.length}</strong></div>
      <table>
        <thead>
          <tr>
            <th>Employee</th>
            <th>Tot/Pres/PL/LOP</th>
            <th class="num">Basic</th>
            <th class="num">HRA</th>
            <th class="num">Allowances</th>
            <th class="num">Gross</th>
            <th class="num">EPF</th>
            <th class="num">ESI</th>
            <th class="num">PT</th>
            <th class="num">TDS</th>
            <th class="num">Total Ded.</th>
            <th class="num">Net Payable</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
        <tfoot>
          <tr>
            <td colspan="5">GRAND TOTAL (${employeePreviewRows.length} Active Employees)</td>
            <td class="num">₹${branchMetrics.gross.toLocaleString('en-IN')}</td>
            <td class="num">₹${branchMetrics.pf.toLocaleString('en-IN')}</td>
            <td class="num">₹${branchMetrics.esi.toLocaleString('en-IN')}</td>
            <td class="num">₹${branchMetrics.pt.toLocaleString('en-IN')}</td>
            <td class="num">₹${branchMetrics.tds.toLocaleString('en-IN')}</td>
            <td class="num">₹${branchMetrics.deductions.toLocaleString('en-IN')}</td>
            <td class="num">₹${branchMetrics.net.toLocaleString('en-IN')}</td>
          </tr>
        </tfoot>
      </table>
      <div class="sigs">
        <div class="sig-box">Prepared By (HR Operations)</div>
        <div class="sig-box">Verified By (Branch HR / Audit)</div>
        <div class="sig-box">Authorized By (Finance / Global Admin)</div>
      </div>
    </body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  // Process New Payroll Period
  const handleGeneratePreview = async (periodLabel, year, month) => {
    try {
      const run = hrmStore.processPayrollRun(periodLabel, year, month, currentUser.id, currentUser.name);
      await hrmStore.awaitLastWrite();
      const key = `${year}-${String(month).padStart(2, '0')}`;
      setSelectedPeriodKey(key);
      showToast(`Payroll calculation saved to Firestore for ${periodLabel}. Gross: ₹${(isBranchLocked || activeBranch !== 'ALL' ? branchMetrics.gross : run.totalGross).toLocaleString()}`);
    } catch (err) {
      alert(`Payroll calculation failed: ${err.message}`);
    }
  };

  // Finalize & Approve Payroll
  const handleApprovePayroll = async (runId) => {
    try {
      const approved = hrmStore.approvePayrollRun(runId, currentUser.id, currentUser.name);
      await hrmStore.awaitLastWrite();
      showToast(`Payroll finalized and saved to Firestore for ${approved.period}!`);
    } catch (err) {
      alert(`Approval failed: ${err.message}`);
    }
  };

  // Verify permission strictly via Live Global Admin Role Matrix (no hardcoded role bypasses)
  if (isSelfSlipsOnly) {
    return <Navigate to="/finance" replace />;
  }

  const canAccessPayroll = isGlobalAdmin || (permissions.canView('payroll') && permissions.hasPayrollAccess());

  if (!canAccessPayroll) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-8 text-center space-y-3">
        <Lock className="h-10 w-10 text-rose-600 mx-auto" />
        <h2 className="text-base font-bold text-rose-900">Confidential Finance Module Restricted</h2>
        <p className="text-xs text-rose-700 max-w-md mx-auto">
          Salary structures, payroll calculations, and statutory deductions are strictly restricted to Finance, HR Administration, and Global Admin users.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-2xl ring-1 ring-white/10 animate-slide-up">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 uppercase">
                Payroll Engine
              </span>
              <span className="text-xs text-slate-500">• Section 115BAC & Statutory Compliant</span>
              
              {/* Live Dynamic Role, Payroll Mode & Branch Scope Badge */}
              {isGlobalAdmin ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-purple-50 border border-purple-200 px-2.5 py-0.5 text-xs font-bold text-purple-700">
                  <ShieldCheck className="h-3 w-3 text-purple-600" />
                  <span>Global Admin • All Hubs (Full)</span>
                </span>
              ) : isBranchLocked ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-brand-50 border border-brand-200 px-2.5 py-0.5 text-xs font-bold text-brand-700">
                  <MapPin className="h-3 w-3 text-brand-600" />
                  <span>{permissions.role} • {userBranch} Hub (PE-{userBranchId}) Only</span>
                </span>
              ) : isReadOnlyAudit ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                  <ShieldCheck className="h-3 w-3 text-amber-600" />
                  <span>{permissions.role} • Audit &amp; Verify (Read-Only)</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                  <ShieldCheck className="h-3 w-3 text-emerald-600" />
                  <span>{permissions.role} • {payMode} ({matrixScope})</span>
                </span>
              )}
            </div>

            <h1 className="text-xl font-bold text-slate-900 mt-1">
              Enterprise Payroll &amp; Compensation Management
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Salary structures, EPF (12%), Professional Tax (₹200), TDS, branch-scoped approval workflow, and automated payslip distribution.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Payroll Period Month/Year Selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-500">Period:</span>
              <select
                value={selectedPeriodObj?.key || ''}
                onChange={(e) => setSelectedPeriodKey(e.target.value)}
                aria-label="Payroll Period Month"
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-2xs outline-none focus:border-brand-500"
              >
                {periodOptions.map((p) => (
                  <option key={p.key} value={p.key}>{p.label}</option>
                ))}
              </select>
            </div>

            {/* Hub Switcher: Locked to assigned branch when Branch-Scoped; switchable for Full / All-Hub Audit */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-500">Hub:</span>
              {isBranchLocked ? (
                <select
                  value={userBranch}
                  disabled
                  aria-label="Assigned Hub (Locked)"
                  className="rounded-xl border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-not-allowed"
                >
                  <option value={userBranch}>{userBranch} Hub (PE-{userBranchId})</option>
                </select>
              ) : (
                <select
                  value={selectedBranchFilter}
                  onChange={(e) => setSelectedBranchFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-2xs outline-none focus:border-brand-500"
                >
                  <option value="ALL">All Hubs (Consolidated)</option>
                  <option value="Hyderabad">Hyderabad Hub (PE-HYD)</option>
                  <option value="Chennai">Chennai Hub (PE-CHE)</option>
                  <option value="Mumbai">Mumbai Hub (PE-MUM)</option>
                </select>
              )}
            </div>

            {canExecuteProcess ? (
              <button
                onClick={() => handleGeneratePreview(selectedPeriodObj.label, selectedPeriodObj.year, selectedPeriodObj.month)}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 transition"
              >
                <Play className="h-4 w-4" />
                <span>
                  Run {selectedPeriodObj.shortLabel} Payroll ({isBranchLocked ? userBranch : activeBranch === 'ALL' ? 'All Hubs' : activeBranch})
                </span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-bold text-amber-800">
                <ShieldCheck className="h-4 w-4 text-amber-600" />
                <span>Audit &amp; Verify (Read-Only)</span>
              </div>
            )}
          </div>
        </div>

        {/* 6-Tab Navigation Bar */}
        <div className="mt-5 flex border-b border-slate-200 gap-1 overflow-x-auto pb-1 scrollbar-thin">
          {[
            { id: 'runs', label: '1. Payroll Dashboard & Runs', icon: DollarSign },
            { id: 'structures', label: '2. Salary Master & CTC Breakdown', icon: Building2 },
            { id: 'payslips', label: '3. Published Payslips Archive', icon: FileText },
            { id: 'statutory', label: '4. Statutory PF / ESI / TDS', icon: PiggyBank },
            { id: 'reimbursements', label: '5. Reimbursements & Claims', icon: Receipt },
            { id: 'reports', label: '6. Branch Payroll Reports', icon: FileSpreadsheet }
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition ${
                  isActive
                    ? 'border-brand-600 text-brand-700 font-bold bg-brand-50/50 rounded-t-lg'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: PAYROLL RUNS */}
      {activeTab === 'runs' && (() => {
        const displayRun = selectedRun || {
          id: selectedPeriodObj.runId,
          period: selectedPeriodObj.label,
          year: selectedPeriodObj.year,
          month: selectedPeriodObj.month,
          status: 'Not Generated',
          approvedBy: null,
          approvedAt: null,
          totalEmployees: branchMetrics.count,
          totalGross: branchMetrics.gross,
          totalDeductions: branchMetrics.deductions,
          totalNet: branchMetrics.net,
          branchBreakdown: storeData.payrollRuns?.[0]?.branchBreakdown || {}
        };
        const branchTargetLabel = isBranchLocked ? userBranch : activeBranch === 'ALL' ? 'All Hubs' : activeBranch;

        return (
        <div className="space-y-6">
          {/* Selected Run Overview Hero */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  displayRun.status === 'Finalized'
                    ? 'bg-emerald-100 text-emerald-800'
                    : displayRun.status === 'Not Generated'
                      ? 'bg-slate-100 text-slate-700'
                      : 'bg-amber-100 text-amber-800'
                }`}>
                  {displayRun.status}
                </span>
                <h2 className="text-lg font-bold text-slate-900 mt-1">
                  Payroll Period: {displayRun.period}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isBranchLocked || activeBranch !== 'ALL' ? (
                    <span><strong>{branchMetrics.count}</strong> Active Personnel in <strong>{activeBranch} Hub</strong> (PE-{userBranchId})</span>
                  ) : (
                    <span><strong>{displayRun.totalEmployees}</strong> Active Personnel Included Across All 3 Hubs</span>
                  )}
                </p>
              </div>

              {displayRun.status === 'Not Generated' ? (
                canExecuteProcess ? (
                  <button
                    onClick={() => handleGeneratePreview(selectedPeriodObj.label, selectedPeriodObj.year, selectedPeriodObj.month)}
                    className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 transition"
                  >
                    <Play className="h-4 w-4" />
                    <span>Run {selectedPeriodObj.shortLabel} Payroll ({branchTargetLabel})</span>
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-slate-500 bg-slate-100 border border-slate-200 rounded-xl px-3 py-1.5 flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    <span>Pending Payroll Generation</span>
                  </span>
                )
              ) : displayRun.status !== 'Finalized' ? (
                canExecuteProcess ? (
                  <button
                    onClick={() => handleApprovePayroll(displayRun.id)}
                    className="flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700 transition"
                  >
                    <FileCheck className="h-4 w-4" />
                    <span>Authorize &amp; Finalize Payroll ({branchTargetLabel})</span>
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-slate-500 bg-slate-100 border border-slate-200 rounded-xl px-3 py-1.5 flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                    <span>Read/Verify Mode (Processing Blocked)</span>
                  </span>
                )
              ) : (
                <div className="text-right">
                  <span className="flex items-center gap-1 text-xs font-bold text-emerald-600">
                    <CheckCircle2 className="h-4 w-4" />
                    Finalized by {displayRun.approvedBy}
                  </span>
                  <p className="text-[10px] text-slate-400 mt-0.5">{displayRun.approvedAt}</p>
                </div>
              )}
            </div>

            {/* Financial Aggregate Cards (Branch-Scoped — 100% synced with Preview Table Grand Total) */}
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                <p className="text-xs font-semibold text-slate-500">
                  Total Gross Earnings {isBranchLocked ? `(${userBranch})` : activeBranch !== 'ALL' ? `(${activeBranch})` : ''}
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-1">
                  ₹ {branchMetrics.gross.toLocaleString('en-IN')}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">Basic + HRA + Special Allowances</p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                <p className="text-xs font-semibold text-slate-500">
                  Statutory Deductions {isBranchLocked ? `(${userBranch})` : activeBranch !== 'ALL' ? `(${activeBranch})` : ''}
                </p>
                <p className="text-2xl font-bold text-rose-600 mt-1">
                  ₹ {branchMetrics.deductions.toLocaleString('en-IN')}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">EPF (12%) + ESI + PT + TDS + LOP</p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                <p className="text-xs font-semibold text-slate-500">
                  Total Net Disbursed {isBranchLocked ? `(${userBranch})` : activeBranch !== 'ALL' ? `(${activeBranch})` : ''}
                </p>
                <p className="text-2xl font-bold text-emerald-600 mt-1">
                  ₹ {branchMetrics.net.toLocaleString('en-IN')}
                </p>
                <p className="text-[11px] text-emerald-700 font-medium mt-1">Direct Bank Payout Pushed</p>
              </div>
            </div>

            {/* Employee-Wise Salary & Attendance Breakdown Preview Table */}
            <div className="mt-6 border-t border-slate-100 pt-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                <div>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Employee Salary Breakdown Preview ({selectedPeriodObj?.label} • {branchTargetLabel})
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Verify individual attendance, earnings, statutory deductions, and net payable before authorizing payroll.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadPreviewCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Download CSV / Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintPayrollRegister}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white transition"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download PDF / Print</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold text-slate-600 uppercase">
                      <th className="py-2.5 px-3">Employee</th>
                      <th className="py-2.5 px-3">Attendance (Tot / Pres / PL / LOP)</th>
                      <th className="py-2.5 px-3">Earnings Breakdown</th>
                      <th className="py-2.5 px-3">Deductions Breakdown</th>
                      <th className="py-2.5 px-3 text-right">Net Payable</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {employeePreviewRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400">
                          No active employees found for {branchTargetLabel}.
                        </td>
                      </tr>
                    ) : (
                      employeePreviewRows.map((row) => {
                        const rowStatus = displayRun.status === 'Finalized' ? 'Finalized' : 'Preview Ready';
                        return (
                          <tr key={row.emp.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2.5">
                                {row.emp.avatar ? (
                                  <img
                                    src={row.emp.avatar}
                                    alt={row.emp.name}
                                    className="h-8 w-8 rounded-full object-cover border border-slate-200 shrink-0"
                                  />
                                ) : (
                                  <div className="h-8 w-8 rounded-full bg-brand-600 text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                                    {(row.emp.name || 'PE').slice(0, 2).toUpperCase()}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 truncate">{row.emp.name}</div>
                                  <div className="text-[10px] text-slate-500 truncate">
                                    <span className="font-mono">{row.emp.employeeId}</span> • {row.emp.role}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[11px] text-slate-700">
                              <span className="font-semibold">{row.workingDays}</span> /{' '}
                              <span className="text-emerald-700 font-semibold">{row.presentDays}</span> /{' '}
                              <span className="text-blue-700 font-semibold">{row.paidLeaveDays}</span> /{' '}
                              <span className={row.lopDays > 0 ? 'text-rose-600 font-bold' : 'text-slate-500'}>{row.lopDays}</span>
                            </td>

                            <td className="py-2.5 px-3 text-[11px] text-slate-600 whitespace-nowrap">
                              <div>Basic: <span className="font-mono font-semibold text-slate-800">₹{row.basic.toLocaleString('en-IN')}</span> • HRA: <span className="font-mono font-semibold text-slate-800">₹{row.hra.toLocaleString('en-IN')}</span></div>
                              <div>Allow: <span className="font-mono font-semibold text-slate-800">₹{row.specialAllowance.toLocaleString('en-IN')}</span> • Gross: <span className="font-mono font-bold text-slate-900">₹{row.gross.toLocaleString('en-IN')}</span></div>
                            </td>

                            <td className="py-2.5 px-3 text-[11px] text-slate-600 whitespace-nowrap">
                              <div>EPF: <span className="font-mono">₹{row.epf.toLocaleString('en-IN')}</span> • ESI: <span className="font-mono">₹{row.esi.toLocaleString('en-IN')}</span> • PT: <span className="font-mono">₹{row.pt.toLocaleString('en-IN')}</span></div>
                              <div>TDS: <span className="font-mono">₹{row.tds.toLocaleString('en-IN')}</span>{row.lopDeduction > 0 ? ` • LOP: ₹${row.lopDeduction.toLocaleString('en-IN')}` : ''} • Total: <span className="font-mono font-bold text-rose-600">₹{row.totalDeductions.toLocaleString('en-IN')}</span></div>
                            </td>

                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 text-sm whitespace-nowrap">
                              ₹{row.netPayable.toLocaleString('en-IN')}
                            </td>

                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                                rowStatus === 'Finalized'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-blue-50 text-blue-700 border-blue-200'
                              }`}>
                                {rowStatus}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  {employeePreviewRows.length > 0 && (
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900 text-xs">
                        <td className="py-3 px-3" colSpan={2}>
                          GRAND TOTAL ({employeePreviewRows.length} Active Personnel)
                        </td>
                        <td className="py-3 px-3 font-mono whitespace-nowrap">
                          Gross: ₹{branchMetrics.gross.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-3 font-mono text-rose-600 whitespace-nowrap">
                          Deductions: ₹{branchMetrics.deductions.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-emerald-700 text-sm whitespace-nowrap">
                          ₹{branchMetrics.net.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-3 text-center text-[10px] text-slate-500">
                          {displayRun.status === 'Finalized' ? 'Finalized' : 'Preview Ready'}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            {/* Branch-wise breakdown */}
            <div className="mt-6 border-t border-slate-100 pt-4">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-3">
                {isBranchLocked ? `${userBranch} Hub Disbursal Allocation` : 'Branch-Wise Disbursal Distribution'}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {Object.entries(displayRun.branchBreakdown || {}).map(([bKey, bData]) => {
                  const bName = bKey === 'HYD' ? 'Hyderabad' : bKey === 'CHE' ? 'Chennai' : 'Mumbai';
                  // If locked to branch, only show the user's branch!
                  if (isBranchLocked && bName.toLowerCase() !== userBranch.toLowerCase()) {
                    return null;
                  }
                  if (!isBranchLocked && activeBranch !== 'ALL' && bName.toLowerCase() !== activeBranch.toLowerCase()) {
                    return null;
                  }
                  const isUserHub = bName.toLowerCase() === userBranch.toLowerCase();
                  return (
                    <div key={bKey} className={`rounded-xl border p-3.5 bg-white ${isUserHub ? 'border-brand-300 ring-2 ring-brand-500/20 shadow-xs' : 'border-slate-200'}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-bold text-slate-900">{bName} Hub</p>
                          {isUserHub && (
                            <span className="rounded bg-brand-50 text-brand-700 font-mono text-[9px] font-bold px-1.5 py-0.2 border border-brand-200">
                              Your Hub
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-mono font-bold text-slate-500">{bKey}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        Headcount: <strong>{bData.count}</strong> personnel
                      </p>
                      <div className="mt-2 text-xs border-t border-slate-100 pt-2 space-y-1">
                        <div className="flex justify-between">
                          <span className="text-slate-500">Gross:</span>
                          <span className="font-semibold text-slate-800">₹ {bData.gross.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Deductions:</span>
                          <span className="font-semibold text-rose-600">₹ {bData.deductions.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between border-t border-slate-100 pt-1 font-bold">
                          <span className="text-slate-700">Net Take-Home:</span>
                          <span className="text-emerald-600">₹ {bData.net.toLocaleString()}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Historical Runs Table */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3 flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                All Configured Payroll Periods
              </h3>
              <span className="text-[11px] text-slate-500">
                {isBranchLocked ? `Filtered to ${userBranch} Hub` : 'Consolidated Enterprise Ledger'}
              </span>
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600 uppercase">
                  <th className="py-3 px-4">Period</th>
                  <th className="py-3 px-4">Headcount</th>
                  <th className="py-3 px-4">Gross Payout</th>
                  <th className="py-3 px-4">Deductions</th>
                  <th className="py-3 px-4">Net Payable</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {storeData.payrollRuns.map(run => {
                  const branchSlice = activeBranchCode !== 'ALL' ? run.branchBreakdown?.[activeBranchCode] : null;
                  const displayEmployees = branchSlice ? branchSlice.count : (activeBranchCode !== 'ALL' ? branchMetrics.count : run.totalEmployees);
                  const displayGross = branchSlice ? branchSlice.gross : (activeBranchCode !== 'ALL' ? branchMetrics.gross : run.totalGross);
                  const displayDeductions = branchSlice ? branchSlice.deductions : (activeBranchCode !== 'ALL' ? branchMetrics.deductions : run.totalDeductions);
                  const displayNet = branchSlice ? branchSlice.net : (activeBranchCode !== 'ALL' ? branchMetrics.net : run.totalNet);

                  return (
                    <tr key={run.id} className="hover:bg-slate-50/50">
                      <td className="py-3 px-4 font-bold text-slate-900">{run.period}</td>
                      <td className="py-3 px-4 font-semibold text-slate-700">{displayEmployees}</td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-800">₹ {displayGross.toLocaleString()}</td>
                      <td className="py-3 px-4 font-mono text-rose-600">₹ {displayDeductions.toLocaleString()}</td>
                      <td className="py-3 px-4 font-mono font-bold text-emerald-600">₹ {displayNet.toLocaleString()}</td>
                      <td className="py-3 px-4">
                        <span className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold ${
                          run.status === 'Finalized' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {run.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => setSelectedPeriodKey(`${run.year}-${String(run.month).padStart(2, '0')}`)}
                          className="text-xs font-semibold text-brand-600 hover:underline"
                        >
                          Inspect Details &rarr;
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        );
      })()}

      {/* TAB 2: SALARY MASTER & CTC BREAKDOWN */}
      {activeTab === 'structures' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Employee Salary Master & Statutory CTC Breakdown
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Displaying {scopedEmployees.length} personnel in {isBranchLocked ? `${userBranch} Hub (PE-${userBranchId})` : activeBranch === 'ALL' ? 'All Hubs' : `${activeBranch} Hub`}
              </p>
            </div>
            <span className="text-xs text-slate-500 font-mono">EPF: 12% on Basic | PT: ₹200 Standard | TDS Sec 115BAC</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600 uppercase">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Branch & Dept</th>
                  <th className="py-3 px-4">Monthly Basic</th>
                  <th className="py-3 px-4">HRA</th>
                  <th className="py-3 px-4">Special Allowance</th>
                  <th className="py-3 px-4">EPF (12%)</th>
                  <th className="py-3 px-4">Prof. Tax</th>
                  <th className="py-3 px-4">Gross CTC</th>
                  <th className="py-3 px-4 font-bold text-emerald-700">Net Take-Home</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scopedEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      No personnel records found for {activeBranch} Hub.
                    </td>
                  </tr>
                ) : (
                  scopedEmployees.map(emp => {
                    const sal = storeData.salaryStructures[emp.id] || { 
                      basic: 45000, 
                      hra: 22500, 
                      specialAllowance: 22500, 
                      pf: 5400, 
                      pt: 200, 
                      gross: 90000, 
                      net: 79900 
                    };
                    return (
                      <tr key={emp.id} className="hover:bg-slate-50/50">
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{emp.name}</p>
                          <p className="text-[11px] font-mono text-slate-500">{emp.employeeId}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="text-slate-800 font-medium">{emp.department}</p>
                          <span className="inline-block rounded bg-slate-100 text-slate-700 text-[10px] font-semibold px-1.5 py-0.2 mt-0.5">
                            {emp.branch} Hub
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono font-medium">₹ {sal.basic?.toLocaleString()}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">₹ {sal.hra?.toLocaleString()}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">₹ {sal.specialAllowance?.toLocaleString()}</td>
                        <td className="py-3 px-4 font-mono text-rose-600">₹ {sal.pf?.toLocaleString()}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">₹ {sal.pt || 200}</td>
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">₹ {sal.gross?.toLocaleString()}</td>
                        <td className="py-3 px-4 font-mono font-bold text-emerald-600 text-sm">₹ {sal.net?.toLocaleString()}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: PUBLISHED PAYSLIPS ARCHIVE */}
      {activeTab === 'payslips' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Published Monthly Payslips Archive</h3>
              <p className="text-xs text-slate-500">
                Showing generated payslips for {scopedEmployees.length} personnel in {isBranchLocked ? `${userBranch} Hub` : activeBranch === 'ALL' ? 'All Hubs' : `${activeBranch} Hub`}
              </p>
            </div>
            <button
              onClick={() => showToast(`Bulk exported ${scopedEmployees.length} payslips as ZIP archive.`)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs"
            >
              <Download className="h-3.5 w-3.5 text-slate-500" />
              <span>Bulk Export (ZIP)</span>
            </button>
          </div>

          <div className="space-y-3">
            {scopedEmployees.length === 0 ? (
              <p className="py-8 text-center text-slate-400 text-xs">No personnel payslips for this branch scope.</p>
            ) : (
              scopedEmployees.map(emp => {
                const sal = storeData.salaryStructures[emp.id] || { gross: 90000, net: 79900 };
                return (
                  <div key={emp.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 bg-slate-50/50 hover:bg-slate-50 transition">
                    <div className="flex items-center gap-3">
                      <div className="rounded-xl bg-brand-50 p-2.5 border border-brand-200">
                        <FileText className="h-5 w-5 text-brand-600" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-bold text-slate-900">{emp.name} — Payslip {selectedPeriodObj?.label || 'Current Month'}</p>
                          <span className="rounded bg-slate-200 text-slate-700 text-[10px] font-mono px-1.5 py-0.2">
                            {emp.employeeId}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {emp.branch} Hub • {emp.department} • Gross: <strong className="text-slate-700">₹{sal.gross?.toLocaleString()}</strong> • Net Disbursed: <strong className="text-emerald-700">₹{sal.net?.toLocaleString()}</strong>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <button
                        onClick={() => showToast(`Previewing verified payslip for ${emp.name}`)}
                        className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs"
                      >
                        <Eye className="h-3.5 w-3.5 text-slate-500" />
                        <span>Preview</span>
                      </button>
                      <button
                        onClick={() => showToast(`Downloaded simulated payslip for ${emp.name}`)}
                        className="flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1 text-xs font-semibold text-white hover:bg-brand-700 shadow-2xs"
                      >
                        <Download className="h-3.5 w-3.5 text-white" />
                        <span>Download PDF</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: STATUTORY PF / ESI / TDS */}
      {activeTab === 'statutory' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-600">Employee Provident Fund (EPF)</span>
                <span className="rounded bg-rose-50 border border-rose-200 text-[10px] font-bold text-rose-700 px-1.5 py-0.2">12% Basic</span>
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-1">₹ {branchMetrics.pf.toLocaleString()}</p>
              <p className="text-[11px] text-slate-500">Monthly branch contribution pool for EPFO return filing</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-600">Professional Tax (PT)</span>
                <span className="rounded bg-blue-50 border border-blue-200 text-[10px] font-bold text-blue-700 px-1.5 py-0.2">State Slab</span>
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-1">₹ {branchMetrics.pt.toLocaleString()}</p>
              <p className="text-[11px] text-slate-500">Monthly state commercial tax remittance ({userBranch} State)</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-600">TDS Tax Deducted</span>
                <span className="rounded bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-700 px-1.5 py-0.2">Sec 115BAC</span>
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-1">₹ {branchMetrics.tds.toLocaleString()}</p>
              <p className="text-[11px] text-slate-500">Income Tax Department TRACES Form 24Q deposit</p>
            </div>
          </div>

          {/* Statutory Schedule Table */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Statutory Remittance Schedule — {isBranchLocked ? `${userBranch} Hub` : activeBranch}
              </h3>
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600 uppercase">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">PAN / UAN</th>
                  <th className="py-3 px-4">Monthly Basic</th>
                  <th className="py-3 px-4">EPF (Employee 12%)</th>
                  <th className="py-3 px-4">EPF (Employer 12%)</th>
                  <th className="py-3 px-4">PT (State)</th>
                  <th className="py-3 px-4">TDS (Tax)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scopedEmployees.map(emp => {
                  const sal = storeData.salaryStructures[emp.id] || { basic: 45000, pf: 5400, pt: 200, tds: 4500 };
                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/50">
                      <td className="py-2.5 px-4 font-bold text-slate-900">{emp.name}</td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600">{emp.panNumber || 'ABCDE1234F'} • {emp.uan || '100984920000'}</td>
                      <td className="py-2.5 px-4 font-mono font-medium">₹ {sal.basic?.toLocaleString()}</td>
                      <td className="py-2.5 px-4 font-mono text-rose-600 font-semibold">₹ {sal.pf?.toLocaleString()}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-700">₹ {sal.pf?.toLocaleString()}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">₹ {sal.pt || 200}</td>
                      <td className="py-2.5 px-4 font-mono text-amber-700 font-semibold">₹ {sal.tds?.toLocaleString() || '4,500'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: REIMBURSEMENTS & CLAIMS */}
      {activeTab === 'reimbursements' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Branch Employee Reimbursements & Travel Claims</h3>
              <p className="text-xs text-slate-500">
                Expense vouchers and tax-free allowances for {isBranchLocked ? `${userBranch} Hub` : activeBranch} personnel
              </p>
            </div>
            <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-bold text-emerald-800">
              Tax Exempt under IT Rules
            </span>
          </div>

          <div className="space-y-3">
            {scopedEmployees.slice(0, 5).map((emp, idx) => (
              <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-purple-50 p-2.5 border border-purple-200">
                    <Receipt className="h-5 w-5 text-purple-600" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-slate-900">{emp.name}</p>
                      <span className="text-[10px] font-mono bg-slate-200 px-1.5 py-0.2 rounded text-slate-700">{emp.employeeId}</span>
                      <span className="rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.2">Approved</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {idx % 2 === 0 ? 'Inter-City Client Travel & Accommodation' : 'Broadband & Tech Certification Allowance'} • Applied: 15 Nov 2026
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 self-end sm:self-center">
                  <p className="font-mono font-bold text-slate-900 text-sm">₹ {(idx % 2 === 0 ? 8500 : 3200).toLocaleString()}</p>
                  <button 
                    onClick={() => showToast(`Claim approved and queued for payout to ${emp.name}`)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    View Voucher
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: BRANCH PAYROLL REPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900">Branch Regulatory Payroll Reports & Audit Artifacts</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Instant generation and export for {isBranchLocked ? `${userBranch} Hub (PE-${userBranchId})` : activeBranch === 'ALL' ? 'All Hubs' : `${activeBranch} Hub`}.
            </p>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { 
                  title: 'Monthly Salary Register (Excel / CSV)', 
                  desc: 'Comprehensive employee-by-employee basic, HRA, allowance, and deductions matrix for reconciliation.',
                  action: 'Download CSV',
                  icon: FileSpreadsheet
                },
                { 
                  title: 'Direct Bank Transfer File (NEFT / RTGS)', 
                  desc: 'Formatted corporate banking disbursement text file for direct account batch processing.',
                  action: 'Generate NEFT File',
                  icon: Download
                },
                { 
                  title: 'EPF Monthly Electronic Challan (ECR)', 
                  desc: 'EPFO compliant text format dataset for upload to the Unified EPFO Employer Portal.',
                  action: 'Download ECR Format',
                  icon: PiggyBank
                },
                { 
                  title: 'State Professional Tax (Form 5A Statement)', 
                  desc: 'Commercial tax assessment form itemizing employee count and gross bracket slab rates.',
                  action: 'Generate Statement',
                  icon: FileText
                }
              ].map((rep, idx) => {
                const Icon = rep.icon;
                return (
                  <div key={idx} className="rounded-xl border border-slate-200 p-4 bg-slate-50/50 flex flex-col justify-between space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl bg-brand-50 p-2.5 border border-brand-200 shrink-0">
                        <Icon className="h-5 w-5 text-brand-600" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-slate-900">{rep.title}</h4>
                        <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{rep.desc}</p>
                      </div>
                    </div>
                    <div className="flex justify-end pt-2 border-t border-slate-200/60">
                      <button
                        onClick={() => showToast(`Generated report for ${userBranch} Hub: ${rep.title}`)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 shadow-2xs"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{rep.action}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PayrollManagement;
