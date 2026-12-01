import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowLeftRight,
  Search,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
  FileText,
  Download,
  Eye,
  Play,
  RefreshCw,
  Calendar,
  Building2,
  UserCheck,
  ShieldCheck,
  X,
  RotateCcw,
  FileSpreadsheet
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { hrmStore } from '../../services/hrmDataStore';
import {
  TRANSFER_BRANCHES,
  TRANSFER_SHIFTS,
  TRANSFER_STATUS_STYLES,
  TRANSFER_DOCUMENT_TYPES,
  getBranchMeta,
  getInterStateStatutoryFlag,
  buildTransferDocumentText,
  downloadTransferDocumentPrintView
} from '../../services/employeeTransferService';

const TABS = [
  { id: 'new', label: 'New Transfer' },
  { id: 'pending', label: 'Pending Approvals' },
  { id: 'approved', label: 'Approved Transfers' },
  { id: 'scheduled', label: 'Scheduled Transfers' },
  { id: 'completed', label: 'Completed Transfers' },
  { id: 'history', label: 'Transfer History' },
  { id: 'reports', label: 'Transfer Reports' }
];

export function EmployeeTransfers() {
  const navigate = useNavigate();
  const { storeData, currentUser, permissions } = useAuth();
  const [activeTab, setActiveTab] = useState('new');
  const [toast, setToast] = useState(null);

  // Employee Search & Selection for New Transfer
  const [empSearch, setEmpSearch] = useState('');
  const [selectedEmp, setSelectedEmp] = useState(null);

  const todayStr = new Date().toISOString().split('T')[0];
  const [form, setForm] = useState({
    transferType: 'Permanent',
    reason: '',
    effectiveDate: todayStr,
    reportingDate: todayStr,
    expectedEndDate: '',
    newBranch: 'Chennai',
    newDepartment: '',
    newDesignation: '',
    newReportingManagerId: '',
    newWorkLocation: getBranchMeta('Chennai').defaultLocation,
    newShift: TRANSFER_SHIFTS[0],
    newCostCentre: getBranchMeta('Chennai').costCentre,
    revisedSalary: '',
    salaryApproved: false,
    requireCurrentManager: true,
    requireDestinationManager: true,
    requireAdmin: false
  });

  // Approval comments & modals
  const [commentMap, setCommentMap] = useState({});
  const [docModal, setDocModal] = useState(null); // { transfer, docKey }
  const [historySearch, setHistorySearch] = useState('');

  const notify = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const employees = storeData?.employees || [];
  const transfers = storeData?.employeeTransfers || [];

  const matchedEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    if (!q) return employees.slice(0, 8);
    return employees.filter(e =>
      (e.name || '').toLowerCase().includes(q) ||
      (e.id || '').toLowerCase().includes(q) ||
      (e.employeeId || '').toLowerCase().includes(q) ||
      (e.phone || '').toLowerCase().includes(q) ||
      (e.email || '').toLowerCase().includes(q)
    ).slice(0, 10);
  }, [employees, empSearch]);

  const handleSelectEmployee = (emp) => {
    setSelectedEmp(emp);
    const otherBranch = TRANSFER_BRANCHES.find(b => b.name !== emp.branch) || TRANSFER_BRANCHES[1];
    setForm(prev => ({
      ...prev,
      newBranch: otherBranch.name,
      newDepartment: emp.department || 'Information Technology',
      newDesignation: emp.role || '',
      newReportingManagerId: emp.managerId || 'PE000',
      newWorkLocation: otherBranch.defaultLocation,
      newShift: emp.shift || TRANSFER_SHIFTS[0],
      newCostCentre: otherBranch.costCentre,
      revisedSalary: '',
      salaryApproved: false
    }));
  };

  const handleNewBranchChange = (branchName) => {
    const meta = getBranchMeta(branchName);
    setForm(prev => ({
      ...prev,
      newBranch: meta.name,
      newWorkLocation: meta.defaultLocation,
      newCostCentre: meta.costCentre
    }));
  };

  const handleCreateTransfer = (e) => {
    e.preventDefault();
    if (!selectedEmp) {
      notify('Please search and select an existing employee first.', 'error');
      return;
    }
    try {
      const trf = hrmStore.createEmployeeTransfer(
        {
          employeeId: selectedEmp.id,
          ...form
        },
        currentUser
      );
      notify(`Transfer ${trf.id} created for ${selectedEmp.name} (${trf.current.branch} -> ${trf.proposed.branch}).`);
      setActiveTab('pending');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleReview = (trfId, action, approveAllRemaining = false) => {
    try {
      const res = hrmStore.reviewTransferStage(
        trfId,
        action,
        commentMap[trfId] || '',
        currentUser,
        { approveAllRemaining }
      );
      notify(`Transfer ${trfId} updated: ${res.status}`);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleRunScheduler = () => {
    const res = hrmStore.processScheduledTransfers(todayStr);
    notify(`Processed ${res.length} due effective-date transfer(s).`);
  };

  const handleRetryFailed = (trfId) => {
    try {
      const res = hrmStore.retryFailedTransfer(trfId, currentUser, todayStr);
      notify(`Retried ${trfId}: ${res.status}`);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleExtendTemp = (trf) => {
    const nextDate = window.prompt('Enter new Expected End Date (YYYY-MM-DD):', trf.expectedEndDate || todayStr);
    if (!nextDate) return;
    try {
      hrmStore.extendTemporaryTransfer(trf.id, nextDate, true, currentUser);
      notify(`Extended temporary transfer ${trf.id} to ${nextDate}.`);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleReturnHome = (trf) => {
    if (!window.confirm(`Return ${trf.employeeName} to home branch (${trf.homeBranch})?`)) return;
    try {
      hrmStore.returnTemporaryTransferToHome(trf.id, todayStr, true, currentUser);
      notify(`${trf.employeeName} returned to home branch ${trf.homeBranch}.`);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const exportCsv = () => {
    const headers = ['Transfer ID', 'Employee ID', 'Name', 'Type', 'From Branch', 'To Branch', 'Effective Date', 'Status'];
    const rows = transfers.map(t => [t.id, t.employeeCode, t.employeeName, t.transferType, t.current?.branch, t.proposed?.branch, t.effectiveDate, t.status]);
    const csv = [headers, ...rows].map(r => r.map(v => `"${String(v || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PE_Employee_Transfers_${todayStr}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pendingList = transfers.filter(t => t.status === 'Pending Approval' || t.status === 'Changes Requested');
  const approvedList = transfers.filter(t => ['Approved', 'Scheduled', 'Completed', 'Returned to Home Branch'].includes(t.status));
  const scheduledList = transfers.filter(t => ['Approved', 'Scheduled', 'Failed'].includes(t.status));
  const completedList = transfers.filter(t => ['Completed', 'Returned to Home Branch'].includes(t.status));
  const filteredHistory = transfers.filter(t => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (t.employeeName || '').toLowerCase().includes(q) ||
      (t.employeeCode || '').toLowerCase().includes(q) ||
      (t.current?.branch || '').toLowerCase().includes(q) ||
      (t.proposed?.branch || '').toLowerCase().includes(q) ||
      (t.status || '').toLowerCase().includes(q)
    );
  });

  const interStatePreview = selectedEmp ? getInterStateStatutoryFlag(selectedEmp.branch, form.newBranch) : null;

  return (
    <div className="space-y-5 animate-fade-in">
      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-xl border text-xs font-semibold flex items-center gap-2 max-w-md ${
          toast.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          {toast.type === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 sm:p-6 shadow-md border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => navigate('/hr/employees')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 hover:text-white transition mb-2.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Employee Directory</span>
          </button>
          <div className="block">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-300">Employee Management &bull; Mobility</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2 mt-0.5">
            <ArrowLeftRight className="w-6 h-6 text-brand-400" />
            Employee Inter-Branch Transfer Management
          </h1>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl">
            Manage permanent and temporary transfers across Hyderabad, Chennai, and Mumbai while preserving Employee ID, tenure, attendance, leave balances, and payroll history.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleRunScheduler}
            className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Process Due Transfers</span>
          </button>
          <button
            onClick={exportCsv}
            className="px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 7 Navigation Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-1.5 shadow-xs flex items-center gap-1 overflow-x-auto">
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
              activeTab === tab.id ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {tab.label}
            {tab.id === 'pending' && pendingList.length > 0 && (
              <span className="ml-1.5 px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[10px]">{pendingList.length}</span>
            )}
          </button>
        ))}
      </div>

      {/* TAB 1: NEW TRANSFER */}
      {activeTab === 'new' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Employee Search Panel */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">1. Select Existing Employee</h3>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
                placeholder="Search ID, Name, Mobile, Email..."
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs"
              />
            </div>
            <div className="space-y-1.5 max-h-96 overflow-y-auto">
              {matchedEmployees.map(emp => (
                <button
                  key={emp.id}
                  type="button"
                  onClick={() => handleSelectEmployee(emp)}
                  className={`w-full text-left p-2.5 rounded-xl border transition flex items-center gap-2.5 ${
                    selectedEmp?.id === emp.id ? 'bg-brand-50 border-brand-300' : 'bg-slate-50 border-slate-100 hover:bg-slate-100'
                  }`}
                >
                  <img src={emp.avatar} alt={emp.name} className="w-8 h-8 rounded-lg object-cover shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{emp.name} ({emp.employeeId || emp.id})</p>
                    <p className="text-[10px] text-slate-500 truncate">{emp.branch} • {emp.department} • {emp.role}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Current & Transfer Details Form */}
          <form onSubmit={handleCreateTransfer} className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-5">
            {!selectedEmp ? (
              <div className="py-16 text-center text-xs text-slate-500">
                Search and select an existing employee on the left to initiate an inter-branch transfer.
              </div>
            ) : (
              <>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">Current Employee Details (Retained ID & Tenure)</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div><span className="text-[10px] text-slate-400 block">Employee ID</span><strong>{selectedEmp.employeeId || selectedEmp.id}</strong></div>
                    <div><span className="text-[10px] text-slate-400 block">Name</span><strong>{selectedEmp.name}</strong></div>
                    <div><span className="text-[10px] text-slate-400 block">Current Branch</span><strong>{selectedEmp.branch}</strong></div>
                    <div><span className="text-[10px] text-slate-400 block">Department</span><strong>{selectedEmp.department}</strong></div>
                    <div><span className="text-[10px] text-slate-400 block">Designation</span><strong>{selectedEmp.role}</strong></div>
                    <div><span className="text-[10px] text-slate-400 block">Reporting Manager</span><strong>{selectedEmp.managerName || 'Prashanth Reddy'}</strong></div>
                    <div><span className="text-[10px] text-slate-400 block">Work Location</span><strong>{selectedEmp.workLocation || getBranchMeta(selectedEmp.branch).defaultLocation}</strong></div>
                    <div><span className="text-[10px] text-slate-400 block">Shift</span><strong>{selectedEmp.shift || 'General Shift'}</strong></div>
                  </div>
                </div>

                {interStatePreview?.isInterState && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>{interStatePreview.notice}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Transfer Type</label>
                    <select value={form.transferType} onChange={(e) => setForm({ ...form, transferType: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl">
                      <option value="Permanent">Permanent Transfer</option>
                      <option value="Temporary">Temporary Transfer</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">New Branch</label>
                    <select value={form.newBranch} onChange={(e) => handleNewBranchChange(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-xl">
                      {TRANSFER_BRANCHES.map(b => <option key={b.id} value={b.name}>{b.name} ({b.state})</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Transfer Effective Date</label>
                    <input type="date" required value={form.effectiveDate} onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Transfer Reporting Date</label>
                    <input type="date" required value={form.reportingDate} onChange={(e) => setForm({ ...form, reportingDate: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl" />
                  </div>
                  {form.transferType === 'Temporary' && (
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Expected End Date (Temporary)</label>
                      <input type="date" required value={form.expectedEndDate} onChange={(e) => setForm({ ...form, expectedEndDate: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl" />
                    </div>
                  )}
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">New Department</label>
                    <select value={form.newDepartment} onChange={(e) => setForm({ ...form, newDepartment: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl">
                      {(storeData.departments || []).map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">New Designation</label>
                    <input type="text" value={form.newDesignation} onChange={(e) => setForm({ ...form, newDesignation: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">New Reporting Manager</label>
                    <select value={form.newReportingManagerId} onChange={(e) => setForm({ ...form, newReportingManagerId: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl">
                      {employees.filter(e => e.id !== selectedEmp.id).map(m => (
                        <option key={m.id} value={m.id}>{m.name} ({m.branch} - {m.role})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">New Work Location</label>
                    <input type="text" value={form.newWorkLocation} onChange={(e) => setForm({ ...form, newWorkLocation: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">New Shift</label>
                    <select value={form.newShift} onChange={(e) => setForm({ ...form, newShift: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl">
                      {TRANSFER_SHIFTS.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">New Cost Centre</label>
                    <input type="text" value={form.newCostCentre} onChange={(e) => setForm({ ...form, newCostCentre: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Revised Annual CTC (Optional, Separately Approved)</label>
                    <div className="flex items-center gap-2">
                      <input type="number" placeholder="Leave blank if unchanged" value={form.revisedSalary} onChange={(e) => setForm({ ...form, revisedSalary: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl" />
                      <label className="flex items-center gap-1 text-[11px] shrink-0">
                        <input type="checkbox" checked={form.salaryApproved} onChange={(e) => setForm({ ...form, salaryApproved: e.target.checked })} />
                        <span>Approved</span>
                      </label>
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-bold text-slate-700 block mb-1">Transfer Reason *</label>
                    <textarea required rows={2} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Business requirement, project relocation, or employee request..." className="w-full px-3 py-2 border border-slate-300 rounded-xl" />
                  </div>
                </div>

                {/* Configurable Approval Stages */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-wrap gap-4">
                  <label className="flex items-center gap-1.5 font-semibold"><input type="checkbox" checked={form.requireCurrentManager} onChange={(e) => setForm({ ...form, requireCurrentManager: e.target.checked })} /> Current Manager Approval</label>
                  <label className="flex items-center gap-1.5 font-semibold"><input type="checkbox" checked={form.requireDestinationManager} onChange={(e) => setForm({ ...form, requireDestinationManager: e.target.checked })} /> Destination Branch Manager Approval</label>
                  <label className="flex items-center gap-1.5 font-semibold"><input type="checkbox" checked={form.requireAdmin} onChange={(e) => setForm({ ...form, requireAdmin: e.target.checked })} /> Authorized Admin Approval</label>
                </div>

                <div className="flex justify-end">
                  <button type="submit" className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-sm">
                    Submit Inter-Branch Transfer Request
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}

      {/* TAB 2: PENDING APPROVALS */}
      {activeTab === 'pending' && (
        <div className="space-y-3">
          {pendingList.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">No pending transfer approvals.</div>
          ) : (
            pendingList.map(trf => (
              <div key={trf.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{trf.employeeName} ({trf.employeeCode}) — {trf.current.branch} &rarr; {trf.proposed.branch}</h3>
                    <p className="text-[11px] text-slate-500">{trf.transferType} • Effective: {trf.effectiveDate} • Reason: {trf.reason}</p>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${TRANSFER_STATUS_STYLES[trf.status]}`}>{trf.status}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  {trf.approvals.map((a, i) => (
                    <div key={i} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="font-bold text-slate-800">{a.label}</div>
                      <div className="text-[10px] text-slate-500">{a.status} {a.approverName ? `• ${a.approverName}` : ''}</div>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <input
                    type="text"
                    placeholder="Approval / review comments..."
                    value={commentMap[trf.id] || ''}
                    onChange={(e) => setCommentMap({ ...commentMap, [trf.id]: e.target.value })}
                    className="flex-1 min-w-[200px] px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                  <button onClick={() => handleReview(trf.id, 'Approve', false)} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700">Approve Next Stage</button>
                  {permissions?.isGlobalAdmin && (
                    <button onClick={() => handleReview(trf.id, 'Approve', true)} className="px-3 py-1.5 rounded-lg bg-brand-600 text-white font-bold hover:bg-brand-700">Final Admin Approve All</button>
                  )}
                  <button onClick={() => handleReview(trf.id, 'Request Changes')} className="px-3 py-1.5 rounded-lg bg-amber-500 text-white font-bold hover:bg-amber-600">Request Changes</button>
                  <button onClick={() => handleReview(trf.id, 'Reject')} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold hover:bg-rose-700">Reject</button>
                  <button onClick={() => handleReview(trf.id, 'Cancel')} className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-bold hover:bg-slate-100">Cancel</button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: APPROVED TRANSFERS & 6 DOCUMENTS */}
      {activeTab === 'approved' && (
        <div className="space-y-3">
          {approvedList.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">No approved transfers yet.</div>
          ) : (
            approvedList.map(trf => (
              <div key={trf.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{trf.employeeName} ({trf.employeeCode}) — {trf.current.branch} &rarr; {trf.proposed.branch}</h3>
                    <p className="text-[11px] text-slate-500">Effective: {trf.effectiveDate} • Reporting: {trf.reportingDate} • Cost Centre: {trf.proposed.costCentre}</p>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${TRANSFER_STATUS_STYLES[trf.status]}`}>{trf.status}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TRANSFER_DOCUMENT_TYPES.map(d => (
                    <button
                      key={d.key}
                      onClick={() => setDocModal({ transfer: trf, docKey: d.key, title: d.title })}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 hover:bg-brand-50 hover:border-brand-200 text-[11px] font-semibold text-slate-700 flex items-center gap-1"
                    >
                      <FileText className="w-3 h-3 text-brand-600" />
                      <span>{d.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4: SCHEDULED TRANSFERS */}
      {activeTab === 'scheduled' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900">Scheduled & Failed Effective-Date Transfers</h3>
            <button onClick={handleRunScheduler} className="px-3 py-1.5 rounded-lg bg-brand-600 text-white font-bold flex items-center gap-1">
              <Play className="w-3.5 h-3.5" /> Run Effective-Date Job Now
            </button>
          </div>
          {scheduledList.length === 0 ? (
            <p className="text-slate-500 py-6 text-center">No scheduled transfers pending execution.</p>
          ) : (
            scheduledList.map(trf => (
              <div key={trf.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-900">{trf.employeeName} ({trf.current.branch} &rarr; {trf.proposed.branch})</p>
                  <p className="text-[11px] text-slate-500">Effective Date: {trf.effectiveDate} • Status: {trf.status} {trf.execution?.lastError ? `• Error: ${trf.execution.lastError}` : ''}</p>
                </div>
                {trf.status === 'Failed' && (
                  <button onClick={() => handleRetryFailed(trf.id)} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold flex items-center gap-1">
                    <RefreshCw className="w-3.5 h-3.5" /> Retry Job
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 5: COMPLETED TRANSFERS & TEMPORARY RETURN/EXTENSION */}
      {activeTab === 'completed' && (
        <div className="space-y-3">
          {completedList.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">No completed transfers yet.</div>
          ) : (
            completedList.map(trf => {
              const isTempActive = trf.transferType === 'Temporary' && trf.status === 'Completed';
              return (
                <div key={trf.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{trf.employeeName} ({trf.employeeCode})</h3>
                    <p className="text-[11px] text-slate-500">
                      {trf.current.branch} &rarr; {trf.proposed.branch} ({trf.transferType}) • Executed: {trf.execution?.executedAt ? new Date(trf.execution.executedAt).toLocaleDateString('en-IN') : trf.effectiveDate}
                      {trf.transferType === 'Temporary' && ` • Home: ${trf.homeBranch} • Expected End: ${trf.expectedEndDate || 'N/A'}`}
                    </p>
                  </div>
                  {isTempActive && (
                    <div className="flex gap-2">
                      <button onClick={() => handleExtendTemp(trf)} className="px-3 py-1.5 rounded-lg bg-amber-500 text-white font-bold">Extend (HR Approved)</button>
                      <button onClick={() => handleReturnHome(trf)} className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-bold flex items-center gap-1">
                        <RotateCcw className="w-3.5 h-3.5" /> Return to {trf.homeBranch}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 6: TRANSFER HISTORY */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 text-xs">
          <input
            type="text"
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            placeholder="Filter transfer history by employee, branch, or status..."
            className="w-full max-w-md px-3 py-2 border border-slate-300 rounded-xl"
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-600">
                <tr>
                  <th className="py-2.5 px-3">Employee</th>
                  <th className="py-2.5 px-3">Route</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Effective</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHistory.map(t => (
                  <tr key={t.id}>
                    <td className="py-2.5 px-3 font-bold">{t.employeeName} ({t.employeeCode})</td>
                    <td className="py-2.5 px-3">{t.current.branch} &rarr; {t.proposed.branch}</td>
                    <td className="py-2.5 px-3">{t.transferType}</td>
                    <td className="py-2.5 px-3 font-mono">{t.effectiveDate}</td>
                    <td className="py-2.5 px-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${TRANSFER_STATUS_STYLES[t.status]}`}>{t.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 7: TRANSFER REPORTS */}
      {activeTab === 'reports' && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <span className="text-[10px] font-bold uppercase text-slate-500">Total Transfers</span>
            <p className="text-2xl font-black text-slate-900 mt-1">{transfers.length}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <span className="text-[10px] font-bold uppercase text-slate-500">Permanent vs Temporary</span>
            <p className="text-lg font-black text-brand-700 mt-1">
              {transfers.filter(t => t.transferType === 'Permanent').length} Perm / {transfers.filter(t => t.transferType === 'Temporary').length} Temp
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <span className="text-[10px] font-bold uppercase text-slate-500">Inter-State Statutory Flags</span>
            <p className="text-2xl font-black text-amber-700 mt-1">{transfers.filter(t => t.interStateFlag).length}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <span className="text-[10px] font-bold uppercase text-slate-500">Completed / Returned</span>
            <p className="text-2xl font-black text-emerald-700 mt-1">{completedList.length}</p>
          </div>
        </div>
      )}

      {/* Document Preview & PDF Print Modal */}
      {docModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-bold text-slate-900">{docModal.title}</h3>
              <button onClick={() => setDocModal(null)} className="p-1 text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>
            <pre className="p-4 bg-slate-50 border border-slate-200 rounded-xl font-serif text-xs whitespace-pre-wrap max-h-96 overflow-y-auto">
              {buildTransferDocumentText(docModal.docKey, docModal.transfer)}
            </pre>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDocModal(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold">Close</button>
              <button
                onClick={() => downloadTransferDocumentPrintView(docModal.title, buildTransferDocumentText(docModal.docKey, docModal.transfer), docModal.transfer)}
                className="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Download / Print PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default EmployeeTransfers;
