import React, { useState, useMemo } from 'react';
import {
  DollarSign,
  ShieldCheck,
  Building2,
  Calendar,
  Play,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Clock,
  Users,
  Download,
  Printer,
  Search,
  Filter,
  Eye,
  FileText,
  FileSpreadsheet,
  Lock,
  BookOpen,
  Receipt,
  Check,
  X,
  ArrowUpDown,
  TrendingUp,
  Layers,
  CreditCard,
  Sliders,
  Paperclip,
  ChevronRight
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AccessRestricted } from '../../components/common/AccessRestricted';

const formatINR = (val) => `₹ ${Number(val || 0).toLocaleString('en-IN')}`;

const HUB_OPTIONS = [
  { id: 'ALL', label: 'All Hubs (Consolidated)' },
  { id: 'HYD', label: 'Hyderabad' },
  { id: 'CHE', label: 'Chennai' },
  { id: 'MUM', label: 'Mumbai' }
];

const WORKFLOW_STEPS = [
  'Import HR Approved Data',
  'Retrieve Active Employees & CTC',
  'Compute Attendance, Leave & LOP',
  'Run Validation & Exception Checks',
  'Finance Accountant Review',
  'Finance Manager Authorization',
  'Post Balanced Journal Entries',
  'Record Bank Disbursement',
  'Publish Payslips & Update Status'
];

export function FinancePayrollManagement() {
  const { storeData, hrmStore, currentUser, permissions } = useAuth();

  // Live Role Matrix RBAC Check (Zero Hardcoded Role Locks)
  const roleTier = currentUser?.id === 'PE000'
    ? 'Global Admin'
    : (currentUser?.roleTier || currentUser?.systemRole || 'Employee');
  const financeDeptPerm = permissions?.isGlobalAdmin
    ? 'Full Access'
    : (permissions?.getPermission?.(currentUser, 'financeDept') || 'No Access');
  const isAuthorized = permissions?.isGlobalAdmin || financeDeptPerm === 'Full Access' || financeDeptPerm === 'Audit / View';
  const isReadOnlyAudit = !permissions?.isGlobalAdmin && financeDeptPerm === 'Audit / View';

  // Finance Sub-Role Toggle for Separation of Duties
  const [financeSubRole, setFinanceSubRole] = useState(
    isReadOnlyAudit ? 'Finance Accountant' : 'Finance Manager'
  );

  // Authorized Hubs for current user (enforces live Matrix BRANCH SCOPE)
  const userBranchScope = permissions?.getBranchScope ? permissions.getBranchScope() : 'Assigned Hub';
  const isHubLocked = !permissions?.isGlobalAdmin && userBranchScope !== 'All Hubs' && userBranchScope !== 'Company-Wide';
  const userBranchName = currentUser?.branchScope || currentUser?.branch || 'Hyderabad';
  const userBranchId = currentUser?.branchId || (userBranchName === 'Hyderabad' ? 'HYD' : userBranchName === 'Chennai' ? 'CHE' : 'MUM');
  const authorizedHubs = useMemo(() => {
    if (!isHubLocked) {
      return HUB_OPTIONS;
    }
    return HUB_OPTIONS.filter(h => h.id === userBranchId);
  }, [isHubLocked, userBranchId]);

  // Top Controls & Navigation State
  const [deptModule, setDeptModule] = useState('payroll'); // 'financeDashboard' | 'payroll' | 'accounting' | 'bankingGl' | 'gstReports'
  const [selectedHub, setSelectedHub] = useState(authorizedHubs[0]?.id || 'ALL');
  const [selectedRunId, setSelectedRunId] = useState(storeData.payrollRuns?.[0]?.id || 'PR-2026-11');
  const [activeTab, setActiveTab] = useState('dashboard'); // 'dashboard' | 'salaryMaster' | 'payslips' | 'statutory' | 'claims'
  const [statutorySubTab, setStatutorySubTab] = useState('pf'); // 'pf' | 'esi' | 'pt' | 'tds'

  // Search, Sort & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [sortField, setSortField] = useState('employeeId');
  const [sortAsc, setSortAsc] = useState(true);
  const [claimCategoryFilter, setClaimCategoryFilter] = useState('ALL');
  const [claimStatusFilter, setClaimStatusFilter] = useState('ALL');

  // Modals & Drawers
  const [showWizardModal, setShowWizardModal] = useState(false);
  const [showJournalModal, setShowJournalModal] = useState(false);
  const [selectedSalaryDetail, setSelectedSalaryDetail] = useState(null);
  const [selectedPayslipModal, setSelectedPayslipModal] = useState(null);
  const [showStatutoryEditModal, setShowStatutoryEditModal] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);
  const [errorBanner, setErrorBanner] = useState(null);

  const showToast = (msg) => {
    setErrorBanner(null);
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  if (!isAuthorized) {
    return (
      <AccessRestricted
        moduleName="Enterprise Payroll & Compensation Management"
        returnPath="/home"
      />
    );
  }

  const statutoryCfg = storeData.statutoryConfig || {
    effectiveFrom: '2026-04-01',
    financialYear: 'FY 2026-27',
    pf: { employeeRate: 0.12, employerEpfRate: 0.0367, employerEpsRate: 0.0833, wageCeiling: 15000 },
    esi: { employeeRate: 0.0075, employerRate: 0.0325, grossWageLimit: 21000 },
    pt: { HYD: { state: 'Telangana', slabAmount: 200 }, CHE: { state: 'Tamil Nadu', slabAmount: 208 }, MUM: { state: 'Maharashtra', slabAmount: 200 } },
    tds: { regime: 'New Tax Regime (Sec 115BAC)', standardDeduction: 75000, cessRate: 0.04 }
  };

  const [statutoryDraft, setStatutoryDraft] = useState(statutoryCfg);

  const activeRun = useMemo(() => {
    return (storeData.payrollRuns || []).find(r => r.id === selectedRunId) || (storeData.payrollRuns || [])[0] || {};
  }, [storeData.payrollRuns, selectedRunId]);

  const activeReview = useMemo(() => {
    return (storeData.financePayrollReviews || {})[activeRun.id] || null;
  }, [storeData.financePayrollReviews, activeRun.id]);

  // Build dynamic employee-wise payroll rows from approved HR data + statutory rules
  const employeePayrollRows = useMemo(() => {
    const allEmps = storeData.employees || [];
    const activeEmps = allEmps.filter(e => e.status === 'Active');
    const hubFiltered = selectedHub === 'ALL'
      ? activeEmps
      : activeEmps.filter(e => e.branchId === selectedHub);

    const isDisbursed = activeReview?.status === 'Disbursed' || activeRun.status === 'Finalized';
    const isFinalized = activeReview?.isLocked || activeRun.status === 'Finalized';

    return hubFiltered.map(emp => {
      const sal = (storeData.salaryStructures || {})[emp.id] || {
        basic: 45000,
        hra: 22500,
        specialAllowance: 17500,
        otherAllowance: 5000,
        gross: 90000,
        pf: 5400,
        pt: statutoryCfg.pt?.[emp.branchId]?.slabAmount || 200,
        tds: 4500,
        net: 79900
      };

      const basic = sal.basic || 45000;
      const hra = sal.hra || Math.round(basic * 0.5);
      const specialAllowance = sal.specialAllowance || Math.max(0, (sal.gross || 90000) - basic - hra - (sal.otherAllowance || 0));
      const otherAllowance = sal.otherAllowance || 0;
      const gross = sal.gross || (basic + hra + specialAllowance + otherAllowance);

      // Statutory calculations based on configured rules
      const pfBase = statutoryCfg.pf?.applyCeilingByDefault
        ? Math.min(basic, statutoryCfg.pf?.wageCeiling || 15000)
        : basic;
      const empPf = sal.pf ?? Math.round(pfBase * (statutoryCfg.pf?.employeeRate || 0.12));
      const employerPf = Math.round(pfBase * ((statutoryCfg.pf?.employerEpfRate || 0.0367) + (statutoryCfg.pf?.employerEpsRate || 0.0833)));

      const esiEligible = gross <= (statutoryCfg.esi?.grossWageLimit || 21000);
      const empEsi = esiEligible ? Math.ceil(gross * (statutoryCfg.esi?.employeeRate || 0.0075)) : 0;
      const employerEsi = esiEligible ? Math.ceil(gross * (statutoryCfg.esi?.employerRate || 0.0325)) : 0;

      const pt = sal.pt ?? (statutoryCfg.pt?.[emp.branchId]?.slabAmount || 200);
      const tds = sal.tds ?? Math.max(0, (gross - (sal.net || gross - empPf - pt)) - empPf - pt - empEsi);

      const totalDeductions = empPf + empEsi + pt + tds;
      const net = sal.net || Math.max(0, gross - totalDeductions);
      const annualCtc = (gross + employerPf + employerEsi) * 12;

      // Payment status
      const branchStatus = activeRun.branchBreakdown?.[emp.branchId]?.status;
      const paymentStatus = isDisbursed || branchStatus === 'Paid'
        ? 'Paid'
        : (isFinalized ? 'Processing' : 'Pending');

      return {
        id: emp.id,
        employeeId: emp.employeeId || emp.id,
        name: emp.name,
        email: emp.email,
        department: emp.department,
        deptCode: emp.deptCode,
        branch: emp.branch,
        branchId: emp.branchId,
        role: emp.role,
        panNumber: emp.panNumber || 'PENDING',
        uan: emp.uan || 'PENDING',
        bankAccount: emp.bankDetails?.accountNumber || 'HDFC •••• 4821',
        basic,
        hra,
        specialAllowance,
        otherAllowance,
        allowances: specialAllowance + otherAllowance,
        gross,
        empPf,
        employerPf,
        esiEligible,
        empEsi,
        employerEsi,
        pt,
        tds,
        deductions: totalDeductions,
        net,
        annualCtc,
        paymentStatus,
        effectiveDate: emp.joiningDate || '2026-04-01'
      };
    });
  }, [storeData.employees, storeData.salaryStructures, selectedHub, activeRun, activeReview, statutoryCfg]);

  // Filtered & Sorted Rows
  const filteredRows = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = employeePayrollRows.filter(row => {
      const matchSearch = !q ||
        row.name.toLowerCase().includes(q) ||
        row.employeeId.toLowerCase().includes(q) ||
        row.department.toLowerCase().includes(q) ||
        row.branch.toLowerCase().includes(q);
      const matchDept = deptFilter === 'ALL' || row.department === deptFilter;
      return matchSearch && matchDept;
    });

    return [...list].sort((a, b) => {
      const valA = a[sortField];
      const valB = b[sortField];
      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortAsc ? valA - valB : valB - valA;
      }
      return sortAsc
        ? String(valA || '').localeCompare(String(valB || ''))
        : String(valB || '').localeCompare(String(valA || ''));
    });
  }, [employeePayrollRows, searchQuery, deptFilter, sortField, sortAsc]);

  // Dynamic Financial Summary Totals
  const summaryTotals = useMemo(() => {
    const totalActive = (storeData.employees || []).filter(e =>
      e.status === 'Active' && (selectedHub === 'ALL' || e.branchId === selectedHub)
    ).length;
    const totalInactive = (storeData.employees || []).filter(e =>
      e.status !== 'Active' && (selectedHub === 'ALL' || e.branchId === selectedHub)
    ).length;

    const empSum = employeePayrollRows.reduce((acc, r) => ({
      gross: acc.gross + r.gross,
      deductions: acc.deductions + r.deductions,
      net: acc.net + r.net,
      empPf: acc.empPf + r.empPf,
      employerPf: acc.employerPf + r.employerPf,
      empEsi: acc.empEsi + r.empEsi,
      employerEsi: acc.employerEsi + r.employerEsi,
      pt: acc.pt + r.pt,
      tds: acc.tds + r.tds,
      paid: acc.paid + (r.paymentStatus === 'Paid' ? r.net : 0),
      pending: acc.pending + (r.paymentStatus !== 'Paid' ? r.net : 0)
    }), { gross: 0, deductions: 0, net: 0, empPf: 0, employerPf: 0, empEsi: 0, employerEsi: 0, pt: 0, tds: 0, paid: 0, pending: 0 });

    // If All Hubs, also reflect consolidated HR payrollRun totals where applicable
    const useRunTotals = selectedHub === 'ALL' && activeRun.totalGross;
    const grossEarnings = useRunTotals ? activeRun.totalGross : empSum.gross;
    const totalDeductions = useRunTotals ? activeRun.totalDeductions : empSum.deductions;
    const netPayable = useRunTotals ? activeRun.totalNet : empSum.net;

    const isDisbursed = activeReview?.status === 'Disbursed' || activeRun.status === 'Finalized';
    const paidAmount = isDisbursed ? netPayable : (activeReview?.paidAmount || 0);
    const remainingPayable = Math.max(0, netPayable - paidAmount);

    return {
      totalActive,
      includedCount: employeePayrollRows.length,
      excludedCount: totalInactive,
      grossEarnings,
      totalDeductions,
      employerContributions: empSum.employerPf + empSum.employerEsi,
      employerPf: empSum.employerPf,
      employerEsi: empSum.employerEsi,
      empPf: empSum.empPf,
      empEsi: empSum.empEsi,
      pt: empSum.pt,
      tds: empSum.tds,
      netPayable,
      paidAmount,
      remainingPayable,
      failedTransactions: activeReview?.failedTransactions || 0,
      pendingBankCount: remainingPayable > 0 ? employeePayrollRows.length : 0
    };
  }, [employeePayrollRows, storeData.employees, selectedHub, activeRun, activeReview]);

  // Workflow Step Progress (1 to 9)
  const currentWorkflowStep = useMemo(() => {
    if (!activeReview) return 1;
    if (activeReview.status === 'Disbursed') return 9;
    if (activeReview.status === 'Authorized & Finalized' || activeReview.isLocked) return 7;
    if (activeReview.status === 'Accountant Reviewed') return 5;
    if (activeReview.status === 'Imported for Review') return 4;
    return 2;
  }, [activeReview]);

  // Workflow Handlers
  const handleImportHrPayroll = () => {
    try {
      hrmStore.importHrPayrollForFinance(activeRun.id, currentUser.id, currentUser.name);
      showToast(`Imported HR Payroll Run ${activeRun.id} (${activeRun.period}) and completed validation scan.`);
    } catch (err) {
      setErrorBanner(err.message);
    }
  };

  const handleAccountantReview = () => {
    try {
      hrmStore.reviewPayrollAsAccountant(activeRun.id, currentUser.id, currentUser.name);
      showToast(`Payroll ${activeRun.id} marked as Reviewed by Accountant (${currentUser.name}). Ready for Manager authorization.`);
    } catch (err) {
      setErrorBanner(err.message);
    }
  };

  const handleAuthorizeFinalize = () => {
    try {
      const res = hrmStore.authorizeAndFinalizePayroll(activeRun.id, currentUser.id, currentUser.name, financeSubRole);
      showToast(`Payroll finalized & locked! Balanced Journal ${res.journalEntry.id} posted to General Ledger.`);
    } catch (err) {
      setErrorBanner(err.message);
    }
  };

  const handleDisbursePayroll = () => {
    try {
      const res = hrmStore.disbursePayrollRun(activeRun.id, currentUser.id, currentUser.name);
      showToast(`Bank disbursement recorded! Settlement Journal ${res.disbJournal.id} posted & payslips updated.`);
    } catch (err) {
      setErrorBanner(err.message);
    }
  };

  const handleClaimAction = (claimId, action) => {
    try {
      hrmStore.processReimbursementClaim(claimId, currentUser.id, currentUser.name, action);
      showToast(`Reimbursement claim ${claimId} ${action === 'Approve' ? 'approved & accrued' : action === 'Pay' ? 'paid & settled' : 'rejected'}.`);
    } catch (err) {
      setErrorBanner(err.message);
    }
  };

  const handleSaveStatutory = (e) => {
    e.preventDefault();
    try {
      hrmStore.updateStatutoryConfig(statutoryDraft, currentUser.id, currentUser.name);
      setShowStatutoryEditModal(false);
      showToast('Statutory PF / ESI / PT / TDS configuration updated.');
    } catch (err) {
      setErrorBanner(err.message);
    }
  };

  const handleSort = (field) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  // Export CSV / Excel compatible
  const handleExportCsv = (filenamePrefix = 'PE_Finance_Payroll') => {
    const headers = ['Employee ID', 'Name', 'Department', 'Hub', 'Basic', 'HRA', 'Allowances', 'Gross Salary', 'Emp PF', 'Emp ESI', 'PT', 'TDS', 'Total Deductions', 'Net Salary', 'Annual CTC', 'Status'];
    const csvRows = filteredRows.map(r => [
      r.employeeId,
      `"${r.name}"`,
      `"${r.department}"`,
      `"${r.branch}"`,
      r.basic,
      r.hra,
      r.allowances,
      r.gross,
      r.empPf,
      r.empEsi,
      r.pt,
      r.tds,
      r.deductions,
      r.net,
      r.annualCtc,
      r.paymentStatus
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...csvRows.map(e => e.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `${filenamePrefix}_${activeRun.period?.replace(/\s+/g, '_') || 'Export'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported Excel/CSV register successfully.');
  };

  // Filtered Claims
  const filteredClaims = useMemo(() => {
    return (storeData.reimbursementClaims || []).filter(c => {
      const matchHub = selectedHub === 'ALL' || c.branchId === selectedHub;
      const matchCat = claimCategoryFilter === 'ALL' || c.category === claimCategoryFilter;
      const matchStatus = claimStatusFilter === 'ALL' || c.status === claimStatusFilter;
      return matchHub && matchCat && matchStatus;
    });
  }, [storeData.reimbursementClaims, selectedHub, claimCategoryFilter, claimStatusFilter]);

  return (
    /* Scoped negative top margin offsets shared Layout <main> top padding so Finance content starts right below the header */
    <div className="-mt-1 sm:-mt-2.5 md:-mt-3 space-y-3.5 animate-fade-in pb-4">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-2xl ring-1 ring-white/10 animate-slide-up">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Error Alert Banner */}
      {errorBanner && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-center justify-between gap-3 text-xs text-rose-800 shadow-xs">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button onClick={() => setErrorBanner(null)} className="text-rose-500 hover:text-rose-800">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* FINANCE DEPARTMENT WORKSPACE MODULE SWITCHER */}
      <div className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 shadow-2xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {[
            { id: 'financeDashboard', label: 'Finance Dashboard', icon: Building2 },
            { id: 'payroll', label: 'Enterprise Payroll & Compensation', icon: DollarSign },
            { id: 'accounting', label: 'Income, Expenses, Vendors & Receivables', icon: Receipt },
            { id: 'bankingGl', label: 'Banking, Cash & General Ledger', icon: BookOpen },
            { id: 'gstReports', label: 'GST, Reports, Approvals & Settings', icon: ShieldCheck }
          ].map(mod => {
            const ModIcon = mod.icon;
            const active = deptModule === mod.id;
            return (
              <button
                key={mod.id}
                onClick={() => setDeptModule(mod.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <ModIcon className={`h-3.5 w-3.5 ${active ? 'text-brand-300' : 'text-slate-400'}`} />
                <span>{mod.label}</span>
              </button>
            );
          })}
        </div>
        <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
          Finance Department Workspace
        </span>
      </div>

      {/* FINANCE DASHBOARD MODULE */}
      {deptModule === 'financeDashboard' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">Finance Department Dashboard</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Consolidated corporate financial position across Hyderabad, Chennai, and Mumbai hubs.
            </p>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                <p className="text-[10px] font-bold uppercase text-slate-500">Monthly Net Payroll Payable</p>
                <p className="text-xl font-black text-slate-900 mt-1">{formatINR(summaryTotals.netPayable)}</p>
                <button onClick={() => setDeptModule('payroll')} className="mt-2 text-[11px] font-bold text-brand-600 hover:underline">
                  Open Payroll Engine →
                </button>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                <p className="text-[10px] font-bold uppercase text-slate-500">Corporate Bank & Cash Balance</p>
                <p className="text-xl font-black text-emerald-700 mt-1">{formatINR(48500000)}</p>
                <button onClick={() => setDeptModule('bankingGl')} className="mt-2 text-[11px] font-bold text-brand-600 hover:underline">
                  View Bank & GL →
                </button>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                <p className="text-[10px] font-bold uppercase text-slate-500">Pending Employee Claims</p>
                <p className="text-xl font-black text-amber-700 mt-1">
                  {(storeData.reimbursementClaims || []).filter(c => c.status === 'Pending').length} Pending
                </p>
                <button onClick={() => { setDeptModule('payroll'); setActiveTab('claims'); }} className="mt-2 text-[11px] font-bold text-brand-600 hover:underline">
                  Review Claims →
                </button>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                <p className="text-[10px] font-bold uppercase text-slate-500">Posted Journal Vouchers</p>
                <p className="text-xl font-black text-indigo-700 mt-1">{(storeData.journalEntries || []).length} Balanced</p>
                <button onClick={() => setDeptModule('bankingGl')} className="mt-2 text-[11px] font-bold text-brand-600 hover:underline">
                  Inspect General Ledger →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* INCOME, EXPENSES, VENDORS & RECEIVABLES MODULE */}
      {deptModule === 'accounting' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-3">
            <h3 className="text-base font-bold text-slate-900">Income Management & Customer Receivables</h3>
            <div className="space-y-2.5 text-xs">
              {[
                { id: 'INV-2026-410', client: 'Deccan Manufacturing Ltd', due: '2026-12-05', amount: 1850000, status: 'Receivable' },
                { id: 'INV-2026-408', client: 'Southern Grid Infra Pvt Ltd', due: '2026-11-30', amount: 2420000, status: 'Collected' },
                { id: 'INV-2026-405', client: 'Western Logistics Corp', due: '2026-11-25', amount: 980000, status: 'Collected' }
              ].map(inv => (
                <div key={inv.id} className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between">
                  <div>
                    <p className="font-bold text-slate-900">{inv.client}</p>
                    <p className="text-[10px] font-mono text-slate-500">{inv.id} • Due: {inv.due}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-extrabold text-slate-900">{formatINR(inv.amount)}</p>
                    <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      inv.status === 'Collected' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                    }`}>{inv.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-slate-900">Expense & Vendor Management</h3>
            <div className="space-y-2.5 text-xs">
              {[
                { id: 'VND-901', vendor: 'Hitec City Facility & Power Corp', category: 'Office Infrastructure', amount: 420000, status: 'Approved' },
                { id: 'VND-902', vendor: 'AWS Cloud & Intranet Fiber', category: 'IT & Cloud Ops', amount: 285000, status: 'Paid' },
                { id: 'VND-903', vendor: 'Matrix COSEC Biometric AMC', category: 'Hardware Maintenance', amount: 68000, status: 'Pending' }
              ].map(v => (
                <div key={v.id} className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between">
                  <div>
                    <p className="font-bold text-slate-900">{v.vendor}</p>
                    <p className="text-[10px] text-slate-500">{v.id} • {v.category}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-extrabold text-slate-900">{formatINR(v.amount)}</p>
                    <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      v.status === 'Paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                    }`}>{v.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* BANKING, CASH & GENERAL LEDGER MODULE */}
      {deptModule === 'bankingGl' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
              <p className="text-[10px] font-bold uppercase text-slate-500">HDFC Corporate Operating A/C</p>
              <p className="text-2xl font-black text-slate-900 mt-1">{formatINR(36400000)}</p>
              <p className="text-[11px] text-emerald-600 font-semibold mt-1">Primary Payroll & Vendor Settlement</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-[10px] font-bold uppercase text-slate-500">ICICI Statutory & Tax Escrow A/C</p>
              <p className="text-2xl font-black text-slate-900 mt-1">{formatINR(11250000)}</p>
              <p className="text-[11px] text-brand-600 font-semibold mt-1">PF / ESI / TDS / GST Reserve</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-[10px] font-bold uppercase text-slate-500">Multi-Hub Petty Cash Imprest</p>
              <p className="text-2xl font-black text-slate-900 mt-1">{formatINR(850000)}</p>
              <p className="text-[11px] text-slate-500 font-semibold mt-1">HYD, CHE & MUM Hubs</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-slate-900">General Ledger — Double-Entry Journal Vouchers</h3>
            <div className="space-y-4 text-xs">
              {(storeData.journalEntries || []).map(j => (
                <div key={j.id} className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                    <span className="font-mono font-bold text-brand-700">{j.id} • {j.type} ({j.date})</span>
                    <span className="rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[10px] font-bold">
                      Dr {formatINR(j.totalDebit)} = Cr {formatINR(j.totalCredit)}
                    </span>
                  </div>
                  <div className="p-4">
                    <p className="text-slate-600 mb-2 italic">{j.narration}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {j.lines.map((l, idx) => (
                        <div key={idx} className="flex justify-between rounded bg-slate-50 px-3 py-1.5">
                          <span className="font-semibold text-slate-800">{l.type}: {l.account}</span>
                          <span className="font-mono font-bold">{formatINR(l.amount)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* GST, FINANCIAL REPORTS, APPROVALS & SETTINGS MODULE */}
      {deptModule === 'gstReports' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-3">
            <h3 className="text-base font-bold text-slate-900">GST & Tax Compliance (GSTR-1 / GSTR-3B)</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                <p className="text-[10px] font-bold uppercase text-slate-500">Output GST Liability</p>
                <p className="text-lg font-black text-slate-900 mt-1">{formatINR(945000)}</p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                <p className="text-[10px] font-bold uppercase text-slate-500">Eligible Input Tax Credit (ITC)</p>
                <p className="text-lg font-black text-emerald-700 mt-1">{formatINR(284000)}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <button onClick={() => handleExportCsv('PE_Financial_Trial_Balance')} className="rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white hover:bg-brand-700">
                Export Financial Report (CSV)
              </button>
              {!isReadOnlyAudit && (
                <button onClick={() => { setDeptModule('payroll'); setActiveTab('statutory'); setShowStatutoryEditModal(true); }} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
                  Finance &amp; Statutory Settings
                </button>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <h3 className="text-base font-bold text-slate-900">Finance Approvals Queue</h3>
            <p className="text-xs text-slate-500">
              Pending Payroll Authorizations &amp; Employee Expense Reimbursements requiring Finance sign-off.
            </p>
            <div className="space-y-2 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900">Monthly Payroll Authorization ({activeRun.period})</p>
                  <p className="text-[10px] text-slate-500">Status: {activeReview?.status || activeRun.status}</p>
                </div>
                {!isReadOnlyAudit && (
                  <button onClick={() => { setDeptModule('payroll'); setShowWizardModal(true); }} className="rounded-lg bg-brand-600 px-3 py-1.5 text-[11px] font-bold text-white">
                    Open Approval Wizard
                  </button>
                )}
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900">Pending Reimbursement Claims</p>
                  <p className="text-[10px] text-slate-500">
                    {(storeData.reimbursementClaims || []).filter(c => c.status === 'Pending').length} pending claim(s)
                  </p>
                </div>
                <button onClick={() => { setDeptModule('payroll'); setActiveTab('claims'); }} className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white">
                  Review Claims
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EXISTING ENTERPRISE PAYROLL & COMPENSATION MANAGEMENT WORKSPACE (100% INTACT) */}
      {deptModule === 'payroll' && (
      <>

      {/* 1. ENTERPRISE HEADER */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
            Payroll Engine: Active & HR-Synced
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-brand-50 border border-brand-200 px-2 py-0.5 text-[11px] font-bold text-brand-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            Statutory Compliance: {statutoryCfg.financialYear}
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-800">
            Role: {roleTier} ({currentUser?.name}) • {isReadOnlyAudit ? 'Audit / View (Read-Only)' : 'Full Access'}
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
            Hub Scope: {isHubLocked ? `${userBranchName} Hub (${userBranchId}) Only` : userBranchScope}
          </span>
          {isReadOnlyAudit && (
            <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-bold text-rose-700">
              <Lock className="h-3 w-3" /> Read-Only Audit Mode
            </span>
          )}
        </div>

        <div className="mt-2.5 flex flex-col xl:flex-row xl:items-end justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight leading-tight">
              Enterprise Payroll & Compensation Management
            </h1>
            <p className="text-xs text-slate-500 max-w-3xl mt-0.5 leading-snug">
              Salary Structures, EPF, ESI, Professional Tax, TDS, Multi-Hub Payroll Processing and Automated Salary Disbursement.
            </p>
          </div>

          {/* Right Action Controls */}
          <div className="flex flex-wrap items-end gap-2 shrink-0">
            {/* Separation of Duties Role Toggle */}
            <div className="flex flex-col">
              <label className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-0.5">Authorization Mode</label>
              <select
                value={isReadOnlyAudit ? 'Finance Accountant' : financeSubRole}
                disabled={isReadOnlyAudit}
                onChange={(e) => setFinanceSubRole(e.target.value)}
                className={`rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold outline-none ${
                  isReadOnlyAudit ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-slate-50 text-slate-700 focus:border-brand-500'
                }`}
              >
                <option value="Finance Accountant">Finance Accountant (Review)</option>
                <option value="Finance Manager">Finance Manager (Authorize)</option>
              </select>
            </div>

            {/* Period Selector */}
            <div className="flex flex-col">
              <label className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-0.5">Payroll Period</label>
              <select
                value={selectedRunId}
                onChange={(e) => setSelectedRunId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-brand-500"
              >
                {(storeData.payrollRuns || []).map(r => (
                  <option key={r.id} value={r.id}>{r.period} ({r.status})</option>
                ))}
              </select>
            </div>

            {/* Authorized Hub Selector */}
            <div className="flex flex-col">
              <label className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-0.5">Authorized Hub</label>
              <select
                value={selectedHub}
                disabled={isHubLocked}
                onChange={(e) => setSelectedHub(e.target.value)}
                className={`rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold outline-none ${
                  isHubLocked ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-slate-50 text-slate-700 focus:border-brand-500'
                }`}
              >
                {authorizedHubs.map(h => (
                  <option key={h.id} value={h.id}>{h.label}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowJournalModal(true)}
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition shadow-2xs"
              >
                <BookOpen className="h-3.5 w-3.5 text-brand-600" />
                <span>Journals ({(storeData.journalEntries || []).length})</span>
              </button>

              {!isReadOnlyAudit && (
                <button
                  onClick={() => setShowWizardModal(true)}
                  className="flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-brand-700 transition"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>RUN MONTHLY PAYROLL</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 2. THREE PROMINENT FINANCIAL SUMMARY CARDS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* CARD 1: TOTAL GROSS EARNINGS */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              TOTAL GROSS EARNINGS
            </span>
            <div className="h-9 w-9 rounded-xl bg-brand-50 border border-brand-100 flex items-center justify-center text-brand-600">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-slate-900 mt-2 tracking-tight">
            {formatINR(summaryTotals.grossEarnings)}
          </p>
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Eligible Employees: <strong className="text-slate-800">{summaryTotals.includedCount}</strong>
            </span>
            <span className="text-emerald-600 font-bold">
              Period: {activeRun.period}
            </span>
          </div>
        </div>

        {/* CARD 2: STATUTORY DEDUCTIONS */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              STATUTORY DEDUCTIONS
            </span>
            <div className="h-9 w-9 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-rose-700 mt-2 tracking-tight">
            {formatINR(summaryTotals.totalDeductions)}
          </p>
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Employee PF / ESI / PT / TDS
            </span>
            <span className="rounded-md bg-indigo-50 border border-indigo-100 px-2 py-0.5 text-[11px] font-bold text-indigo-700">
              Employer Contrib: {formatINR(summaryTotals.employerContributions)}
            </span>
          </div>
        </div>

        {/* CARD 3: TOTAL NET PAYABLE */}
        <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-900 to-brand-950 p-4 sm:p-5 text-white shadow-md relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-brand-200">
              TOTAL NET PAYABLE
            </span>
            <div className="h-9 w-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-emerald-300">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-white mt-2 tracking-tight">
            {formatINR(summaryTotals.netPayable)}
          </p>
          <div className="mt-3 pt-2.5 border-t border-white/10 grid grid-cols-2 gap-1.5 text-[11px]">
            <div>
              <span className="text-slate-400">Paid:</span>{' '}
              <strong className="text-emerald-300">{formatINR(summaryTotals.paidAmount)}</strong>
            </div>
            <div className="text-right">
              <span className="text-slate-400">Remaining:</span>{' '}
              <strong className="text-amber-300">{formatINR(summaryTotals.remainingPayable)}</strong>
            </div>
            <div>
              <span className="text-slate-400">Failed Txns:</span>{' '}
              <strong className="text-white">{summaryTotals.failedTransactions}</strong>
            </div>
            <div className="text-right">
              <span className="text-slate-400">Pending Bank:</span>{' '}
              <strong className="text-white">{summaryTotals.pendingBankCount}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* 3. FIVE MAIN NAVIGATION TABS */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50/70 px-3 pt-2 flex items-center gap-1 overflow-x-auto">
          {[
            { id: 'dashboard', label: 'Payroll Dashboard & Runs', icon: Layers },
            { id: 'salaryMaster', label: 'Salary Master & CTC Breakdown', icon: FileSpreadsheet },
            { id: 'payslips', label: 'Published Payslips Archive', icon: FileText },
            { id: 'statutory', label: 'Statutory PF / ESI / TDS', icon: ShieldCheck },
            { id: 'claims', label: 'Reimbursements & Claims', icon: Receipt }
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap transition ${
                  isActive
                    ? 'border-brand-600 text-brand-700 bg-white rounded-t-xl'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/60 rounded-t-xl'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-brand-600' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB CONTENT AREA */}
        <div className="p-4 sm:p-5">
          {/* ================================================================ */}
          {/* TAB 1: PAYROLL DASHBOARD & RUNS                                  */}
          {/* ================================================================ */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* Run Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Current Period</p>
                  <p className="text-sm font-extrabold text-slate-900 mt-1">{activeRun.period}</p>
                  <p className="text-[10px] text-brand-600 font-semibold mt-0.5">
                    Status: {activeReview?.status || activeRun.status}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Workforce Scope</p>
                  <p className="text-sm font-extrabold text-slate-900 mt-1">{summaryTotals.totalActive} Active</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Included: {summaryTotals.includedCount} • Excluded: {summaryTotals.excludedCount}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Total Gross</p>
                  <p className="text-sm font-extrabold text-slate-900 mt-1">{formatINR(summaryTotals.grossEarnings)}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Approved HR Structures</p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Salary Disbursed</p>
                  <p className="text-sm font-extrabold text-emerald-700 mt-1">{formatINR(summaryTotals.paidAmount)}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Bank Settled</p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Pending Payments</p>
                  <p className="text-sm font-extrabold text-amber-700 mt-1">{formatINR(summaryTotals.remainingPayable)}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">{summaryTotals.pendingBankCount} Employees Pending</p>
                </div>
              </div>

              {/* Timeline, Hub Summary & Exception Report */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* 9-Step Processing Timeline */}
                <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      9-Step Processing Timeline
                    </h3>
                    {!isReadOnlyAudit && (
                      <button
                        onClick={() => setShowWizardModal(true)}
                        className="text-[11px] font-bold text-brand-600 hover:underline"
                      >
                        Open Wizard →
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {WORKFLOW_STEPS.map((label, idx) => {
                      const stepNum = idx + 1;
                      const done = stepNum <= currentWorkflowStep;
                      return (
                        <div key={label} className="flex items-center gap-2.5 text-xs">
                          <span className={`h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                            done ? 'bg-emerald-100 text-emerald-700 border border-emerald-300' : 'bg-slate-100 text-slate-400'
                          }`}>
                            {done ? '✓' : stepNum}
                          </span>
                          <span className={done ? 'font-semibold text-slate-800' : 'text-slate-400'}>{label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Hub-Wise Payroll Summary */}
                <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Hub-Wise Payroll Summary ({activeRun.period})
                  </h3>
                  <div className="space-y-2.5">
                    {['HYD', 'CHE', 'MUM'].map(bCode => {
                      const bData = activeRun.branchBreakdown?.[bCode];
                      if (!bData) return null;
                      const hubName = bCode === 'HYD' ? 'Hyderabad Hub' : bCode === 'CHE' ? 'Chennai Hub' : 'Mumbai Hub';
                      return (
                        <div key={bCode} className="rounded-xl bg-slate-50 border border-slate-100 p-3 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-bold text-slate-900">{hubName}</p>
                            <p className="text-[10px] text-slate-500">{bData.count} Employees • Gross: {formatINR(bData.gross)}</p>
                          </div>
                          <div className="text-right">
                            <p className="font-extrabold text-brand-700">{formatINR(bData.net)}</p>
                            <span className={`inline-block mt-0.5 rounded px-1.5 py-0.2 text-[10px] font-bold ${
                              bData.status === 'Paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                            }`}>
                              {bData.status || activeRun.status}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Payroll Error / Exception Report */}
                <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      Validation & Exception Report
                    </h3>
                    <button
                      onClick={handleImportHrPayroll}
                      className="text-[11px] font-bold text-brand-600 hover:underline"
                    >
                      Re-Scan HR Data
                    </button>
                  </div>
                  <div className="space-y-2">
                    {(activeReview?.validationChecks || [
                      { id: 'DEF-1', check: 'HR Salary Master Sync', status: 'Passed', detail: 'Click Re-Scan HR Data to run full validation.' }
                    ]).map(vc => (
                      <div key={vc.id} className="rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800">{vc.check}</span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            vc.status === 'Passed' ? 'bg-emerald-100 text-emerald-700' :
                            vc.status === 'Warning' ? 'bg-amber-100 text-amber-700' :
                            'bg-rose-100 text-rose-700'
                          }`}>
                            {vc.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1">{vc.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Search & Filter Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search Employee ID, Name, Dept..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs font-medium text-slate-800 outline-none focus:border-brand-500 focus:bg-white w-64"
                    />
                  </div>
                  <select
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 py-2 px-3 text-xs font-semibold text-slate-700 outline-none"
                  >
                    <option value="ALL">All Departments</option>
                    {(storeData.departments || []).map(d => (
                      <option key={d.id} value={d.name}>{d.name}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleExportCsv('PE_Employee_Payroll_Register')}
                    className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export Excel/CSV</span>
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print / PDF</span>
                  </button>
                </div>
              </div>

              {/* Employee-Wise Payroll Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-600">
                      <th className="py-3 px-3 cursor-pointer" onClick={() => handleSort('employeeId')}>
                        <span className="inline-flex items-center gap-1">Emp ID <ArrowUpDown className="h-3 w-3" /></span>
                      </th>
                      <th className="py-3 px-3 cursor-pointer" onClick={() => handleSort('name')}>
                        <span className="inline-flex items-center gap-1">Employee Name <ArrowUpDown className="h-3 w-3" /></span>
                      </th>
                      <th className="py-3 px-3">Department</th>
                      <th className="py-3 px-3">Hub</th>
                      <th className="py-3 px-3 text-right">Basic</th>
                      <th className="py-3 px-3 text-right">HRA</th>
                      <th className="py-3 px-3 text-right">Allowances</th>
                      <th className="py-3 px-3 text-right cursor-pointer" onClick={() => handleSort('gross')}>Gross Salary</th>
                      <th className="py-3 px-3 text-right">Deductions</th>
                      <th className="py-3 px-3 text-right cursor-pointer" onClick={() => handleSort('net')}>Net Salary</th>
                      <th className="py-3 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredRows.map(r => (
                      <tr key={r.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-3 font-mono font-semibold text-brand-700">{r.employeeId}</td>
                        <td className="py-3 px-3 font-bold text-slate-900">{r.name}</td>
                        <td className="py-3 px-3 text-slate-600">{r.department}</td>
                        <td className="py-3 px-3">
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            {r.branch}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right text-slate-700">{formatINR(r.basic)}</td>
                        <td className="py-3 px-3 text-right text-slate-700">{formatINR(r.hra)}</td>
                        <td className="py-3 px-3 text-right text-slate-700">{formatINR(r.allowances)}</td>
                        <td className="py-3 px-3 text-right font-bold text-slate-900">{formatINR(r.gross)}</td>
                        <td className="py-3 px-3 text-right text-rose-600 font-medium">- {formatINR(r.deductions)}</td>
                        <td className="py-3 px-3 text-right font-extrabold text-brand-700">{formatINR(r.net)}</td>
                        <td className="py-3 px-3 text-center">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            r.paymentStatus === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : r.paymentStatus === 'Processing'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}>
                            {r.paymentStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 2: SALARY MASTER & CTC BREAKDOWN                             */}
          {/* ================================================================ */}
          {activeTab === 'salaryMaster' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>
                    <strong>HR-Approved Read-Only Governance:</strong> Salary structures are sourced directly from approved HR master records. Finance users cannot alter CTC structures without HR authorization.
                  </span>
                </div>
                <button
                  onClick={() => handleExportCsv('PE_Salary_Master_CTC')}
                  className="flex items-center gap-1.5 rounded-lg bg-white border border-amber-300 px-3 py-1.5 font-bold text-amber-900 hover:bg-amber-100 shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export CTC Master</span>
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-600">
                      <th className="py-3 px-3">Employee</th>
                      <th className="py-3 px-3 text-right">Basic</th>
                      <th className="py-3 px-3 text-right">HRA</th>
                      <th className="py-3 px-3 text-right">Special Allow.</th>
                      <th className="py-3 px-3 text-right">Employer PF/ESI</th>
                      <th className="py-3 px-3 text-right">Emp PF/ESI</th>
                      <th className="py-3 px-3 text-right">PT + TDS</th>
                      <th className="py-3 px-3 text-right">Monthly Gross</th>
                      <th className="py-3 px-3 text-right">Net Take-Home</th>
                      <th className="py-3 px-3 text-right">Annual CTC</th>
                      <th className="py-3 px-3 text-center">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredRows.map(r => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3">
                          <p className="font-bold text-slate-900">{r.name}</p>
                          <p className="text-[10px] font-mono text-slate-500">{r.employeeId} • {r.branch}</p>
                        </td>
                        <td className="py-3 px-3 text-right">{formatINR(r.basic)}</td>
                        <td className="py-3 px-3 text-right">{formatINR(r.hra)}</td>
                        <td className="py-3 px-3 text-right">{formatINR(r.specialAllowance)}</td>
                        <td className="py-3 px-3 text-right text-indigo-700 font-semibold">
                          {formatINR(r.employerPf + r.employerEsi)}
                        </td>
                        <td className="py-3 px-3 text-right text-rose-600">
                          {formatINR(r.empPf + r.empEsi)}
                        </td>
                        <td className="py-3 px-3 text-right text-rose-600">
                          {formatINR(r.pt + r.tds)}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-slate-900">{formatINR(r.gross)}</td>
                        <td className="py-3 px-3 text-right font-bold text-emerald-700">{formatINR(r.net)}</td>
                        <td className="py-3 px-3 text-right font-extrabold text-brand-700">{formatINR(r.annualCtc)}</td>
                        <td className="py-3 px-3 text-center">
                          <button
                            onClick={() => setSelectedSalaryDetail(r)}
                            className="rounded-lg bg-slate-100 hover:bg-brand-50 hover:text-brand-700 px-2.5 py-1 font-semibold text-slate-700 transition"
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 3: PUBLISHED PAYSLIPS ARCHIVE                                */}
          {/* ================================================================ */}
          {activeTab === 'payslips' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search employee name or ID..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs font-medium outline-none focus:border-brand-500 w-64"
                    />
                  </div>
                  <select
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 py-2 px-3 text-xs font-semibold text-slate-700"
                  >
                    <option value="ALL">All Departments</option>
                    {(storeData.departments || []).map(d => (
                      <option key={d.id} value={d.name}>{d.name}</option>
                    ))}
                  </select>
                </div>

                <button
                  onClick={() => handleExportCsv('PE_Bulk_Payslips_Archive')}
                  className="flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white hover:bg-brand-700 shadow-xs"
                >
                  <Download className="h-4 w-4" />
                  <span>Bulk Payslip Export ({activeRun.period})</span>
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-600">
                      <th className="py-3 px-4">Payslip ID</th>
                      <th className="py-3 px-4">Employee</th>
                      <th className="py-3 px-4">Hub & Dept</th>
                      <th className="py-3 px-4">Period</th>
                      <th className="py-3 px-4 text-right">Net Paid</th>
                      <th className="py-3 px-4 text-center">Publication Status</th>
                      <th className="py-3 px-4 text-center">Payment Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredRows.map(r => {
                      const isPublished = activeReview?.isLocked || activeRun.status === 'Finalized';
                      return (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-mono text-slate-600">PS-{activeRun.id}-{r.id}</td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900">{r.name}</p>
                            <p className="text-[10px] font-mono text-brand-600">{r.employeeId}</p>
                          </td>
                          <td className="py-3 px-4 text-slate-600">{r.branch} • {r.department}</td>
                          <td className="py-3 px-4 font-semibold text-slate-800">{activeRun.period}</td>
                          <td className="py-3 px-4 text-right font-extrabold text-slate-900">{formatINR(r.net)}</td>
                          <td className="py-3 px-4 text-center">
                            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              isPublished ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600'
                            }`}>
                              {isPublished ? 'Published' : 'Draft / Pending'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              r.paymentStatus === 'Paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {r.paymentStatus}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => setSelectedPayslipModal(r)}
                              className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-700 hover:bg-brand-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>View / PDF</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 4: STATUTORY PF / ESI / PT / TDS                             */}
          {/* ================================================================ */}
          {activeTab === 'statutory' && (
            <div className="space-y-5">
              {/* Sub-tabs & Configurable Rules Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { id: 'pf', label: 'PF Management (EPF/EPS)' },
                    { id: 'esi', label: 'ESI Management' },
                    { id: 'pt', label: 'Professional Tax (PT)' },
                    { id: 'tds', label: 'TDS Management (Sec 192)' }
                  ].map(st => (
                    <button
                      key={st.id}
                      onClick={() => setStatutorySubTab(st.id)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                        statutorySubTab === st.id
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                {!isReadOnlyAudit && (
                  <button
                    onClick={() => { setStatutoryDraft(statutoryCfg); setShowStatutoryEditModal(true); }}
                    className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Sliders className="h-3.5 w-3.5 text-brand-600" />
                    <span>Configure Statutory Rules (Eff: {statutoryCfg.effectiveFrom})</span>
                  </button>
                )}
              </div>

              {/* PF MANAGEMENT */}
              {statutorySubTab === 'pf' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                      <p className="text-[10px] font-bold uppercase text-slate-500">Employee PF (12%)</p>
                      <p className="text-lg font-black text-slate-900 mt-1">{formatINR(summaryTotals.empPf)}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                      <p className="text-[10px] font-bold uppercase text-slate-500">Employer PF (EPF + EPS)</p>
                      <p className="text-lg font-black text-indigo-700 mt-1">{formatINR(summaryTotals.employerPf)}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                      <p className="text-[10px] font-bold uppercase text-slate-500">Total Monthly PF Liability</p>
                      <p className="text-lg font-black text-brand-700 mt-1">{formatINR(summaryTotals.empPf + summaryTotals.employerPf)}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between">
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-500">EPFO Challan Status</p>
                        <p className="text-sm font-bold text-emerald-700 mt-1">
                          {activeReview?.status === 'Disbursed' ? 'Remitted' : 'Ready for ECR'}
                        </p>
                      </div>
                      <button
                        onClick={() => handleExportCsv('PE_PF_ECR_Register')}
                        className="rounded-lg bg-brand-600 px-3 py-1.5 text-[11px] font-bold text-white"
                      >
                        PF ECR
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-600">
                          <th className="py-3 px-4">Employee</th>
                          <th className="py-3 px-4">UAN Number</th>
                          <th className="py-3 px-4 text-right">PF Wage (Basic)</th>
                          <th className="py-3 px-4 text-right">Employee PF</th>
                          <th className="py-3 px-4 text-right">Employer PF</th>
                          <th className="py-3 px-4 text-right">Total Contribution</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRows.map(r => (
                          <tr key={r.id}>
                            <td className="py-2.5 px-4 font-bold text-slate-900">{r.name} ({r.employeeId})</td>
                            <td className="py-2.5 px-4 font-mono text-slate-600">{r.uan}</td>
                            <td className="py-2.5 px-4 text-right">{formatINR(r.basic)}</td>
                            <td className="py-2.5 px-4 text-right">{formatINR(r.empPf)}</td>
                            <td className="py-2.5 px-4 text-right text-indigo-700">{formatINR(r.employerPf)}</td>
                            <td className="py-2.5 px-4 text-right font-bold">{formatINR(r.empPf + r.employerPf)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ESI MANAGEMENT */}
              {statutorySubTab === 'esi' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                      <p className="text-[10px] font-bold uppercase text-slate-500">ESI Wage Ceiling</p>
                      <p className="text-lg font-black text-slate-900 mt-1">{formatINR(statutoryCfg.esi?.grossWageLimit || 21000)}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                      <p className="text-[10px] font-bold uppercase text-slate-500">Employee ESI (0.75%)</p>
                      <p className="text-lg font-black text-slate-900 mt-1">{formatINR(summaryTotals.empEsi)}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                      <p className="text-[10px] font-bold uppercase text-slate-500">Employer ESI (3.25%)</p>
                      <p className="text-lg font-black text-indigo-700 mt-1">{formatINR(summaryTotals.employerEsi)}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                      <p className="text-[10px] font-bold uppercase text-slate-500">Monthly ESI Liability</p>
                      <p className="text-lg font-black text-brand-700 mt-1">{formatINR(summaryTotals.empEsi + summaryTotals.employerEsi)}</p>
                    </div>
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-600">
                          <th className="py-3 px-4">Employee</th>
                          <th className="py-3 px-4 text-right">Gross Salary</th>
                          <th className="py-3 px-4 text-center">ESI Eligibility</th>
                          <th className="py-3 px-4 text-right">Employee (0.75%)</th>
                          <th className="py-3 px-4 text-right">Employer (3.25%)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRows.map(r => (
                          <tr key={r.id}>
                            <td className="py-2.5 px-4 font-bold text-slate-900">{r.name} ({r.employeeId})</td>
                            <td className="py-2.5 px-4 text-right">{formatINR(r.gross)}</td>
                            <td className="py-2.5 px-4 text-center">
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                r.esiEligible ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                              }`}>
                                {r.esiEligible ? 'Eligible' : 'Exempt (> Limit)'}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-right">{formatINR(r.empEsi)}</td>
                            <td className="py-2.5 px-4 text-right">{formatINR(r.employerEsi)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* PROFESSIONAL TAX */}
              {statutorySubTab === 'pt' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {['HYD', 'CHE', 'MUM'].map(hub => {
                      const hubRows = filteredRows.filter(r => r.branchId === hub);
                      const hubPt = hubRows.reduce((s, r) => s + r.pt, 0);
                      const state = statutoryCfg.pt?.[hub]?.state || hub;
                      return (
                        <div key={hub} className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                          <p className="text-[10px] font-bold uppercase text-slate-500">{state} ({hub}) PT Summary</p>
                          <p className="text-lg font-black text-slate-900 mt-1">{formatINR(hubPt)}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">{hubRows.length} Assessees • Slab: {formatINR(statutoryCfg.pt?.[hub]?.slabAmount || 200)}/mo</p>
                        </div>
                      );
                    })}
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-600">
                          <th className="py-3 px-4">Employee</th>
                          <th className="py-3 px-4">Hub / State</th>
                          <th className="py-3 px-4 text-right">Gross Salary</th>
                          <th className="py-3 px-4 text-right">PT Deducted</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRows.map(r => (
                          <tr key={r.id}>
                            <td className="py-2.5 px-4 font-bold text-slate-900">{r.name} ({r.employeeId})</td>
                            <td className="py-2.5 px-4 text-slate-600">{r.branch} ({statutoryCfg.pt?.[r.branchId]?.state})</td>
                            <td className="py-2.5 px-4 text-right">{formatINR(r.gross)}</td>
                            <td className="py-2.5 px-4 text-right font-bold">{formatINR(r.pt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TDS MANAGEMENT */}
              {statutorySubTab === 'tds' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                      <p className="text-[10px] font-bold uppercase text-slate-500">Active Tax Regime</p>
                      <p className="text-sm font-black text-slate-900 mt-1">{statutoryCfg.tds?.regime}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                      <p className="text-[10px] font-bold uppercase text-slate-500">Monthly TDS Liability (Sec 192)</p>
                      <p className="text-lg font-black text-rose-700 mt-1">{formatINR(summaryTotals.tds)}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between">
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-500">Challan 281 Status</p>
                        <p className="text-sm font-bold text-emerald-700 mt-1">
                          {activeReview?.status === 'Disbursed' ? 'Due 7th Next Month' : 'Accrued'}
                        </p>
                      </div>
                      <button
                        onClick={() => handleExportCsv('PE_TDS_Register_24Q')}
                        className="rounded-lg bg-brand-600 px-3 py-1.5 text-[11px] font-bold text-white"
                      >
                        Form 24Q CSV
                      </button>
                    </div>
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-600">
                          <th className="py-3 px-4">Employee</th>
                          <th className="py-3 px-4">PAN Number</th>
                          <th className="py-3 px-4 text-right">Annualized Taxable</th>
                          <th className="py-3 px-4 text-right">Monthly TDS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRows.map(r => (
                          <tr key={r.id}>
                            <td className="py-2.5 px-4 font-bold text-slate-900">{r.name} ({r.employeeId})</td>
                            <td className="py-2.5 px-4 font-mono text-slate-600">{r.panNumber}</td>
                            <td className="py-2.5 px-4 text-right">{formatINR(Math.max(0, r.gross * 12 - (statutoryCfg.tds?.standardDeduction || 75000)))}</td>
                            <td className="py-2.5 px-4 text-right font-bold text-rose-700">{formatINR(r.tds)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 5: REIMBURSEMENTS & CLAIMS                                   */}
          {/* ================================================================ */}
          {activeTab === 'claims' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={claimCategoryFilter}
                    onChange={(e) => setClaimCategoryFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 py-2 px-3 text-xs font-semibold text-slate-700"
                  >
                    <option value="ALL">All Expense Categories</option>
                    <option value="Medical Claims">Medical Claims</option>
                    <option value="Travel Claims">Travel Claims</option>
                    <option value="Food & Conveyance Claims">Food & Conveyance Claims</option>
                    <option value="Mobile / Internet Claims">Mobile / Internet Claims</option>
                    <option value="Other Expense Claims">Other Expense Claims</option>
                  </select>
                  <select
                    value={claimStatusFilter}
                    onChange={(e) => setClaimStatusFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 py-2 px-3 text-xs font-semibold text-slate-700"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="Pending">Pending Review</option>
                    <option value="Approved">Approved (Unpaid)</option>
                    <option value="Paid">Paid</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </div>

                <div className="text-xs text-slate-500 font-semibold">
                  Showing {filteredClaims.length} Claim(s) • Auto-posts Accounting Journals on Approval/Payout
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-600">
                      <th className="py-3 px-4">Claim ID</th>
                      <th className="py-3 px-4">Employee & Hub</th>
                      <th className="py-3 px-4">Category & Expense Title</th>
                      <th className="py-3 px-4">Supporting Bill</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Finance Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredClaims.map(c => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono font-semibold text-brand-700">{c.id}</td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{c.employeeName}</p>
                          <p className="text-[10px] text-slate-500">{c.branch} • {c.submittedDate}</p>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                            {c.category}
                          </span>
                          <p className="font-medium text-slate-800 mt-0.5">{c.title}</p>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 text-brand-600 font-semibold">
                            <Paperclip className="h-3.5 w-3.5" />
                            {c.billAttachment}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-extrabold text-slate-900">{formatINR(c.amount)}</td>
                        <td className="py-3 px-4 text-center">
                          <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            c.status === 'Paid' ? 'bg-emerald-100 text-emerald-800' :
                            c.status === 'Approved' ? 'bg-brand-100 text-brand-800' :
                            c.status === 'Rejected' ? 'bg-rose-100 text-rose-800' :
                            'bg-amber-100 text-amber-800'
                          }`}>
                            {c.status}
                          </span>
                          {c.journalId && (
                            <p className="text-[9px] font-mono text-slate-400 mt-0.5">{c.journalId}</p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {!isReadOnlyAudit && c.status === 'Pending' && (
                              <>
                                <button
                                  onClick={() => handleClaimAction(c.id, 'Approve')}
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                                >
                                  Approve
                                </button>
                                <button
                                  onClick={() => handleClaimAction(c.id, 'Reject')}
                                  className="rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {!isReadOnlyAudit && c.status === 'Approved' && c.paymentStatus !== 'Paid' && (
                              <button
                                onClick={() => handleClaimAction(c.id, 'Pay')}
                                className="rounded-lg bg-brand-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-brand-700"
                              >
                                Disburse Payout
                              </button>
                            )}
                            {(isReadOnlyAudit && (c.status === 'Pending' || c.status === 'Approved')) && (
                              <span className="text-[11px] text-slate-400 font-medium">Read-Only</span>
                            )}
                            {(c.status === 'Paid' || c.status === 'Rejected') && (
                              <span className="text-[11px] text-slate-400 font-medium">Closed</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
      </>
      )}

      {/* ==================================================================== */}
      {/* MODAL 1: 9-STEP RUN MONTHLY PAYROLL & ACCOUNTING WIZARD              */}
      {/* ==================================================================== */}
      {showWizardModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-3xl rounded-2xl bg-white shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="bg-gradient-to-r from-slate-900 to-brand-950 p-5 text-white flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-brand-300">
                  9-Step Finance Payroll & General Ledger Workflow
                </p>
                <h3 className="text-lg font-bold mt-0.5">Run Monthly Payroll — {activeRun.period}</h3>
              </div>
              <button onClick={() => setShowWizardModal(false)} className="text-white/70 hover:text-white p-1">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-xs flex-1">
              {/* Step 1-4: Import & Validation */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-slate-900">Steps 1–4: Import HR Approved Data & Run Validation</h4>
                    <p className="text-slate-500">Pulls active employees, HR salary master, attendance & leave/LOP records.</p>
                  </div>
                  <button
                    onClick={handleImportHrPayroll}
                    disabled={activeReview?.isLocked}
                    className="rounded-xl bg-slate-900 px-3.5 py-2 font-bold text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    {activeReview ? 'Re-Import & Validate' : 'Import HR Run'}
                  </button>
                </div>
                {activeReview?.validationChecks && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                    {activeReview.validationChecks.map(v => (
                      <div key={v.id} className="rounded-lg bg-slate-50 border border-slate-100 p-2 flex items-center justify-between">
                        <span className="font-semibold text-slate-700">{v.check}</span>
                        <span className={`font-bold ${v.status === 'Passed' ? 'text-emerald-600' : 'text-amber-600'}`}>
                          {v.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Step 5: Finance Accountant Review */}
              <div className="rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-4">
                <div>
                  <h4 className="font-bold text-slate-900">Step 5: Finance Accountant Review</h4>
                  <p className="text-slate-500">
                    {activeReview?.reviewedByAccountant
                      ? `Reviewed by ${activeReview.reviewedByAccountant} at ${new Date(activeReview.reviewedAt).toLocaleString()}`
                      : 'Pending accountant verification of deductions & net payable.'}
                  </p>
                </div>
                <button
                  onClick={handleAccountantReview}
                  disabled={activeReview?.isLocked || activeReview?.status === 'Accountant Reviewed'}
                  className="rounded-xl bg-amber-500 px-4 py-2 font-bold text-white hover:bg-amber-600 disabled:opacity-40 shrink-0"
                >
                  {activeReview?.reviewedByAccountant ? '✓ Reviewed' : 'Mark Reviewed'}
                </button>
              </div>

              {/* Step 6 & 7: Finance Manager Authorization & Journal Posting */}
              <div className="rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-4">
                <div>
                  <h4 className="font-bold text-slate-900">Steps 6–7: Finance Manager Authorization & Journal Posting</h4>
                  <p className="text-slate-500">
                    {activeReview?.isLocked
                      ? `Finalized & Locked by ${activeReview.authorizedByManager}. Journal: ${activeReview.journalId}`
                      : `Locks payroll against duplicate posting & posts balanced Double-Entry Journal. (Current mode: ${financeSubRole})`}
                  </p>
                </div>
                <button
                  onClick={handleAuthorizeFinalize}
                  disabled={activeReview?.isLocked}
                  className="rounded-xl bg-brand-600 px-4 py-2 font-bold text-white hover:bg-brand-700 disabled:opacity-40 shrink-0"
                >
                  {activeReview?.isLocked ? '✓ Finalized & Locked' : 'Authorize & Post Journal'}
                </button>
              </div>

              {/* Step 8 & 9: Disbursement & Payslip Sync */}
              <div className="rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-4">
                <div>
                  <h4 className="font-bold text-slate-900">Steps 8–9: Record Bank Disbursement & Publish Payslips</h4>
                  <p className="text-slate-500">
                    {activeReview?.status === 'Disbursed'
                      ? `Settled via ${activeReview.bankBatchRef}. Settlement Journal: ${activeReview.disbursementJournalId}`
                      : 'Debits Salary Payable, Credits Corporate Bank Account & updates employee payslips.'}
                  </p>
                </div>
                <button
                  onClick={handleDisbursePayroll}
                  disabled={!activeReview?.isLocked || activeReview?.status === 'Disbursed'}
                  className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-700 disabled:opacity-40 shrink-0"
                >
                  {activeReview?.status === 'Disbursed' ? '✓ Disbursed' : 'Confirm Disbursement'}
                </button>
              </div>
            </div>

            <div className="border-t border-slate-200 bg-slate-50 p-4 text-right">
              <button
                onClick={() => setShowWizardModal(false)}
                className="rounded-xl bg-slate-900 px-5 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                Close Wizard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 2: ACCOUNTING JOURNAL ENTRIES LEDGER                           */}
      {/* ==================================================================== */}
      {showJournalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
            <div className="bg-slate-900 p-5 text-white flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold">General Ledger — Automated Accounting Journals</h3>
                <p className="text-xs text-slate-300">Double-entry balanced vouchers for finalized payroll, bank disbursements & claims.</p>
              </div>
              <button onClick={() => setShowJournalModal(false)} className="text-white/70 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
              {(storeData.journalEntries || []).map(j => (
                <div key={j.id} className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-brand-700">{j.id}</span>
                      <span className="mx-2 text-slate-300">|</span>
                      <span className="font-bold text-slate-800">{j.type}</span>
                      <span className="mx-2 text-slate-300">|</span>
                      <span className="text-slate-500">Ref: {j.reference} ({j.date})</span>
                    </div>
                    <span className="rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[10px] font-bold">
                      Balanced: Dr {formatINR(j.totalDebit)} = Cr {formatINR(j.totalCredit)}
                    </span>
                  </div>
                  <div className="p-4">
                    <p className="text-slate-600 mb-3 italic">{j.narration}</p>
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                          <th className="py-1.5">Account Head</th>
                          <th className="py-1.5 text-right">Debit (₹)</th>
                          <th className="py-1.5 text-right">Credit (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {j.lines.map((line, i) => (
                          <tr key={i}>
                            <td className={`py-1.5 font-medium ${line.type === 'Credit' ? 'pl-6 text-slate-700' : 'text-slate-900 font-semibold'}`}>
                              {line.account}
                            </td>
                            <td className="py-1.5 text-right font-mono">{line.type === 'Debit' ? formatINR(line.amount) : '—'}</td>
                            <td className="py-1.5 text-right font-mono">{line.type === 'Credit' ? formatINR(line.amount) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-200 bg-slate-50 p-4 text-right">
              <button onClick={() => setShowJournalModal(false)} className="rounded-xl bg-slate-900 px-5 py-2 text-xs font-bold text-white">
                Close Ledger
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 3: SALARY STRUCTURE DETAIL DRAWER                              */}
      {/* ==================================================================== */}
      {selectedSalaryDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="bg-slate-900 p-5 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">{selectedSalaryDetail.name} — CTC Breakdown</h3>
                <p className="text-xs text-slate-300">{selectedSalaryDetail.employeeId} • Effective: {selectedSalaryDetail.effectiveDate}</p>
              </div>
              <button onClick={() => setSelectedSalaryDetail(null)} className="text-white/70 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-slate-500">Monthly Gross</p><p className="text-base font-bold text-slate-900">{formatINR(selectedSalaryDetail.gross)}</p></div>
                <div className="rounded-xl bg-brand-50 p-3"><p className="text-brand-600">Annual CTC</p><p className="text-base font-bold text-brand-800">{formatINR(selectedSalaryDetail.annualCtc)}</p></div>
              </div>
              <div className="space-y-1.5 border-t border-slate-100 pt-3">
                <div className="flex justify-between"><span>Basic Salary</span><span className="font-bold">{formatINR(selectedSalaryDetail.basic)}</span></div>
                <div className="flex justify-between"><span>HRA</span><span className="font-bold">{formatINR(selectedSalaryDetail.hra)}</span></div>
                <div className="flex justify-between"><span>Special Allowances</span><span className="font-bold">{formatINR(selectedSalaryDetail.specialAllowance)}</span></div>
                <div className="flex justify-between text-indigo-700"><span>Employer PF + ESI</span><span className="font-bold">{formatINR(selectedSalaryDetail.employerPf + selectedSalaryDetail.employerEsi)}</span></div>
                <div className="flex justify-between text-rose-600"><span>Employee Deductions (PF/ESI/PT/TDS)</span><span className="font-bold">- {formatINR(selectedSalaryDetail.deductions)}</span></div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-black text-emerald-700">
                  <span>Net Monthly Take-Home</span><span>{formatINR(selectedSalaryDetail.net)}</span>
                </div>
              </div>
            </div>
            <div className="border-t border-slate-200 bg-slate-50 p-4 text-right">
              <button onClick={() => setSelectedSalaryDetail(null)} className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 4: INDIVIDUAL PAYSLIP PREVIEW & PRINT/PDF                      */}
      {/* ==================================================================== */}
      {selectedPayslipModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="bg-brand-900 p-5 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">Prashanth Enterprises — Official Payslip</h3>
                <p className="text-xs text-brand-200">{activeRun.period} • {selectedPayslipModal.branch} Hub</p>
              </div>
              <button onClick={() => setSelectedPayslipModal(null)} className="text-white/70 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div><span className="text-slate-500">Employee:</span> <strong>{selectedPayslipModal.name} ({selectedPayslipModal.employeeId})</strong></div>
                <div><span className="text-slate-500">Department:</span> <strong>{selectedPayslipModal.department}</strong></div>
                <div><span className="text-slate-500">PAN / UAN:</span> <strong className="font-mono">{selectedPayslipModal.panNumber} / {selectedPayslipModal.uan}</strong></div>
                <div><span className="text-slate-500">Bank A/C:</span> <strong className="font-mono">{selectedPayslipModal.bankAccount}</strong></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="border border-slate-200 rounded-xl p-3 space-y-1.5">
                  <p className="font-bold text-slate-900 border-b pb-1">Earnings</p>
                  <div className="flex justify-between"><span>Basic</span><span>{formatINR(selectedPayslipModal.basic)}</span></div>
                  <div className="flex justify-between"><span>HRA</span><span>{formatINR(selectedPayslipModal.hra)}</span></div>
                  <div className="flex justify-between"><span>Allowances</span><span>{formatINR(selectedPayslipModal.allowances)}</span></div>
                  <div className="flex justify-between font-bold border-t pt-1"><span>Total Gross</span><span>{formatINR(selectedPayslipModal.gross)}</span></div>
                </div>
                <div className="border border-slate-200 rounded-xl p-3 space-y-1.5">
                  <p className="font-bold text-slate-900 border-b pb-1">Deductions</p>
                  <div className="flex justify-between"><span>Employee PF</span><span>{formatINR(selectedPayslipModal.empPf)}</span></div>
                  <div className="flex justify-between"><span>Employee ESI</span><span>{formatINR(selectedPayslipModal.empEsi)}</span></div>
                  <div className="flex justify-between"><span>Professional Tax</span><span>{formatINR(selectedPayslipModal.pt)}</span></div>
                  <div className="flex justify-between"><span>TDS (Sec 192)</span><span>{formatINR(selectedPayslipModal.tds)}</span></div>
                  <div className="flex justify-between font-bold text-rose-600 border-t pt-1"><span>Total Deductions</span><span>{formatINR(selectedPayslipModal.deductions)}</span></div>
                </div>
              </div>
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-center justify-between">
                <span className="font-bold text-emerald-900">Net Salary Payable / Disbursed</span>
                <span className="text-lg font-black text-emerald-700">{formatINR(selectedPayslipModal.net)}</span>
              </div>
            </div>
            <div className="border-t border-slate-200 bg-slate-50 p-4 flex justify-end gap-2">
              <button onClick={() => window.print()} className="flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white">
                <Printer className="h-3.5 w-3.5" />
                <span>Print / Save PDF</span>
              </button>
              <button onClick={() => setSelectedPayslipModal(null)} className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 5: CONFIGURABLE STATUTORY RULES EDITOR                         */}
      {/* ==================================================================== */}
      {showStatutoryEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="bg-slate-900 p-5 text-white flex items-center justify-between">
              <h3 className="text-base font-bold">Configure Statutory Rules (PF / ESI / PT / TDS)</h3>
              <button onClick={() => setShowStatutoryEditModal(false)} className="text-white/70 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleSaveStatutory} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Effective Date</label>
                  <input
                    type="date"
                    value={statutoryDraft.effectiveFrom || '2026-04-01'}
                    onChange={(e) => setStatutoryDraft({ ...statutoryDraft, effectiveFrom: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 p-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">ESI Gross Ceiling (₹)</label>
                  <input
                    type="number"
                    value={statutoryDraft.esi?.grossWageLimit || 21000}
                    onChange={(e) => setStatutoryDraft({ ...statutoryDraft, esi: { ...statutoryDraft.esi, grossWageLimit: Number(e.target.value) } })}
                    className="w-full rounded-xl border border-slate-300 p-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">PF Employee Rate (e.g. 0.12)</label>
                  <input
                    type="number"
                    step="0.001"
                    value={statutoryDraft.pf?.employeeRate || 0.12}
                    onChange={(e) => setStatutoryDraft({ ...statutoryDraft, pf: { ...statutoryDraft.pf, employeeRate: Number(e.target.value) } })}
                    className="w-full rounded-xl border border-slate-300 p-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">PF Wage Ceiling (₹)</label>
                  <input
                    type="number"
                    value={statutoryDraft.pf?.wageCeiling || 15000}
                    onChange={(e) => setStatutoryDraft({ ...statutoryDraft, pf: { ...statutoryDraft.pf, wageCeiling: Number(e.target.value) } })}
                    className="w-full rounded-xl border border-slate-300 p-2"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setShowStatutoryEditModal(false)} className="rounded-xl border border-slate-300 px-4 py-2 font-semibold">Cancel</button>
                <button type="submit" className="rounded-xl bg-brand-600 px-4 py-2 font-bold text-white">Save Statutory Rules</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default FinancePayrollManagement;
