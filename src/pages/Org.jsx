import React, { useState, useMemo } from 'react';
import { 
  Building2, 
  Users, 
  FileText, 
  Briefcase, 
  Search, 
  Download, 
  Eye, 
  Share2, 
  ShieldCheck, 
  ChevronRight,
  ChevronDown,
  ExternalLink,
  CheckCircle,
  Network
} from 'lucide-react';
import { documentsList } from '../data/mockData';
import { useAuth } from '../context/AuthContext';

function OrgAvatar({ emp, sizeClass = 'h-10 w-10 text-xs' }) {
  const [imgFailed, setImgFailed] = useState(false);
  const initials = (emp?.name || 'PE')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  if (emp?.avatar && !imgFailed) {
    return (
      <img
        src={emp.avatar}
        alt={emp.name}
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover border border-slate-200 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full bg-brand-100 text-brand-700 font-bold flex items-center justify-center border border-brand-200 shrink-0`}
    >
      {initials}
    </div>
  );
}

function buildOrgHierarchy(employeesList) {
  if (!Array.isArray(employeesList) || employeesList.length === 0) {
    return { roots: [], allIds: [] };
  }

  const nodeMap = new Map();
  const byId = new Map();
  const byEmpId = new Map();
  const byName = new Map();

  employeesList.forEach((emp) => {
    const key = emp.id || emp.employeeId || emp.email || emp.name;
    const node = { emp: { ...emp, id: key }, children: [] };
    nodeMap.set(key, node);
    if (emp.id) byId.set(String(emp.id).trim().toLowerCase(), node);
    if (emp.employeeId) byEmpId.set(String(emp.employeeId).trim().toLowerCase(), node);
    if (emp.name) byName.set(String(emp.name).trim().toLowerCase(), node);
  });

  const roots = [];
  nodeMap.forEach((node) => {
    const emp = node.emp;
    const rawMgr = emp.managerId || emp.reportingManager || emp.managerName || '';
    const mgrKey = String(rawMgr).trim().toLowerCase();

    let parent = null;
    if (mgrKey && mgrKey !== 'board of directors' && mgrKey !== 'none' && mgrKey !== 'self') {
      parent = byId.get(mgrKey) || byEmpId.get(mgrKey) || byName.get(mgrKey) || null;
      if (!parent) {
        for (const [k, candidate] of byName.entries()) {
          if (mgrKey.includes(k) || k.includes(mgrKey)) {
            parent = candidate;
            break;
          }
        }
      }
    }

    if (parent && parent.emp.id !== node.emp.id) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  });

  const leadershipScore = (emp) => {
    const name = String(emp.name || '').toLowerCase();
    const role = String(emp.role || '').toLowerCase();
    if (name.includes('prashanth')) return 0;
    if (role.includes('director') || role.includes('ceo') || role.includes('founder')) return 1;
    if (role.includes('vp') || role.includes('head')) return 2;
    if (role.includes('manager') || role.includes('lead')) return 3;
    return 4;
  };

  const sortNodes = (arr) => {
    arr.sort((a, b) => {
      const diff = leadershipScore(a.emp) - leadershipScore(b.emp);
      if (diff !== 0) return diff;
      return String(a.emp.name || '').localeCompare(String(b.emp.name || ''));
    });
    arr.forEach((n) => sortNodes(n.children));
  };
  sortNodes(roots);

  return { roots, allIds: Array.from(nodeMap.keys()) };
}

function countAllReports(node) {
  return node.children.reduce((acc, child) => acc + 1 + countAllReports(child), 0);
}

function nodeMatchesSearch(node, lowerQuery) {
  if (!lowerQuery) return true;
  const e = node.emp;
  const selfMatch =
    String(e.name || '').toLowerCase().includes(lowerQuery) ||
    String(e.employeeId || e.id || '').toLowerCase().includes(lowerQuery) ||
    String(e.role || '').toLowerCase().includes(lowerQuery) ||
    String(e.department || '').toLowerCase().includes(lowerQuery) ||
    String(e.reportingManager || e.managerName || '').toLowerCase().includes(lowerQuery);
  if (selfMatch) return true;
  return node.children.some((c) => nodeMatchesSearch(c, lowerQuery));
}

function OrgTreeNode({ node, depth = 0, expandedMap, toggleNode, searchTerm }) {
  const lowerQuery = String(searchTerm || '').trim().toLowerCase();
  if (lowerQuery && !nodeMatchesSearch(node, lowerQuery)) {
    return null;
  }

  const hasChildren = node.children.length > 0;
  const isExpanded = lowerQuery
    ? true
    : expandedMap[node.emp.id] !== undefined
      ? expandedMap[node.emp.id]
      : depth < 2;

  const totalReports = hasChildren ? countAllReports(node) : 0;

  return (
    <div className={depth > 0 ? 'pl-4 sm:pl-6 border-l-2 border-slate-200 ml-3 sm:ml-4 mt-2' : ''}>
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border p-3 transition ${
          depth === 0
            ? 'border-brand-200 bg-brand-50/40'
            : 'border-slate-200 bg-white hover:border-brand-200'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => toggleNode(node.emp.id)}
              className="h-6 w-6 rounded-md border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 shrink-0"
              aria-label={isExpanded ? 'Collapse node' : 'Expand node'}
            >
              {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          ) : (
            <span className="h-6 w-6 flex items-center justify-center text-slate-300 shrink-0">•</span>
          )}

          <OrgAvatar emp={node.emp} sizeClass="h-9 w-9 text-[11px]" />

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">{node.emp.name}</span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-600">
                {node.emp.employeeId || node.emp.id}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 truncate">
              {node.emp.role || 'Team Member'} • {node.emp.department || 'Operations'} • {node.emp.branch || 'Hyderabad'} Hub
            </p>
          </div>
        </div>

        {hasChildren && (
          <div className="flex items-center gap-1.5 self-start sm:self-center shrink-0">
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700">
              {node.children.length} Direct ({totalReports} Total)
            </span>
          </div>
        )}
      </div>

      {hasChildren && isExpanded && (
        <div className="space-y-1.5">
          {node.children.map((child) => (
            <OrgTreeNode
              key={child.emp.id}
              node={child}
              depth={depth + 1}
              expandedMap={expandedMap}
              toggleNode={toggleNode}
              searchTerm={searchTerm}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function normalizeBranch(val) {
  const s = String(val || '').trim().toLowerCase();
  if (!s) return '';
  if (s.includes('hyd') || s.includes('pe-hyd')) return 'hyderabad';
  if (s.includes('che') || s.includes('maa') || s.includes('pe-che') || s.includes('pe-maa')) return 'chennai';
  if (s.includes('mum') || s.includes('bom') || s.includes('pe-mum') || s.includes('pe-bom')) return 'mumbai';
  return s.replace(/\s+hub$/i, '').trim();
}

export function Org() {
  const { storeData, rawStoreData, currentUser, permissions } = useAuth();
  const [activeTab, setActiveTab] = useState('employees');
  const [employeeSubTab, setEmployeeSubTab] = useState('directory');
  const [searchDoc, setSearchDoc] = useState('');
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [dirSearch, setDirSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [treeSearch, setTreeSearch] = useState('');
  const [expandedNodes, setExpandedNodes] = useState({});

  const branchScope = String(permissions?.branchScope || '').toLowerCase();
  const isAllBranchesScope =
    !branchScope ||
    branchScope.includes('all') ||
    branchScope.includes('company') ||
    currentUser?.role === 'global_admin' ||
    currentUser?.role === 'central_hr';
  const userOwnBranchNorm = normalizeBranch(currentUser?.branch || currentUser?.workLocation || 'Hyderabad') || 'hyderabad';
  const userOwnBranch = userOwnBranchNorm.charAt(0).toUpperCase() + userOwnBranchNorm.slice(1);

  const scopedEmployees = useMemo(() => {
    const all = Array.isArray(rawStoreData?.employees)
      ? rawStoreData.employees
      : Array.isArray(storeData?.employees)
        ? storeData.employees
        : [];
    const active = all.filter((emp) => {
      const status = String(emp.status || 'Active').toLowerCase();
      return status !== 'terminated' && status !== 'inactive' && status !== 'exited';
    });

    const filtered = isAllBranchesScope
      ? active
      : active.filter((emp) => {
          const empBranchNorm = normalizeBranch(emp.branch);
          const empLocNorm = normalizeBranch(emp.workLocation);
          return empBranchNorm === userOwnBranchNorm || empLocNorm === userOwnBranchNorm;
        });

    // Expose only safe public directory fields (no salary, bank, PAN/UAN, or private HR records)
    return filtered
      .map((emp) => ({
        id: emp.id || emp.employeeId,
        employeeId: emp.employeeId || emp.id,
        name: emp.name || 'Employee',
        role: emp.role || emp.designation || 'Team Member',
        department: emp.department || 'Operations',
        email: emp.email || '',
        phone: emp.phone || emp.personal?.mobile || '',
        branch: emp.branch || emp.workLocation || 'Hyderabad',
        workLocation: emp.workLocation || emp.branch || '',
        managerId: emp.managerId || emp.reportingManagerId || '',
        reportingManager: emp.reportingManager || emp.managerName || '',
        managerName: emp.managerName || emp.reportingManager || '',
        avatar: emp.avatar || '',
        status: emp.status || 'Active',
      }))
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  }, [rawStoreData?.employees, storeData?.employees, isAllBranchesScope, userOwnBranchNorm]);

  const departmentOptions = useMemo(() => {
    const set = new Set();
    scopedEmployees.forEach((emp) => {
      if (emp.department) set.add(emp.department);
    });
    return Array.from(set).sort();
  }, [scopedEmployees]);

  const branchOptions = useMemo(() => {
    const set = new Set();
    scopedEmployees.forEach((emp) => {
      const norm = normalizeBranch(emp.branch) || normalizeBranch(emp.workLocation) || 'hyderabad';
      set.add(norm.charAt(0).toUpperCase() + norm.slice(1));
    });
    return Array.from(set).sort();
  }, [scopedEmployees]);

  const filteredDirectoryEmployees = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    const branchFilterNorm = branchFilter === 'ALL' ? 'ALL' : normalizeBranch(branchFilter);
    return scopedEmployees.filter((emp) => {
      if (deptFilter !== 'ALL' && emp.department !== deptFilter) return false;
      if (isAllBranchesScope && branchFilterNorm !== 'ALL') {
        const empBranchNorm = normalizeBranch(emp.branch);
        const empLocNorm = normalizeBranch(emp.workLocation);
        if (empBranchNorm !== branchFilterNorm && empLocNorm !== branchFilterNorm) return false;
      }
      if (!q) return true;
      return (
        String(emp.name || '').toLowerCase().includes(q) ||
        String(emp.employeeId || emp.id || '').toLowerCase().includes(q) ||
        String(emp.email || '').toLowerCase().includes(q) ||
        String(emp.role || '').toLowerCase().includes(q)
      );
    });
  }, [scopedEmployees, dirSearch, deptFilter, branchFilter, isAllBranchesScope]);

  const { roots: orgTreeRoots, allIds: allTreeNodeIds } = useMemo(
    () => buildOrgHierarchy(scopedEmployees),
    [scopedEmployees]
  );

  const toggleTreeNode = (id) => {
    setExpandedNodes((prev) => ({
      ...prev,
      [id]: prev[id] === undefined ? false : !prev[id],
    }));
  };

  const setAllTreeExpanded = (expand) => {
    const next = {};
    allTreeNodeIds.forEach((id) => {
      next[id] = expand;
    });
    setExpandedNodes(next);
  };


  // Read-only active Hiring Posts (status === 'Open') — zero candidate/applicant/pipeline exposure
  const activeJobOpenings = (storeData?.recruitmentJobs || []).filter(j => j.status === 'Open');

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header & Tabs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">Organization (Org)</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Employee directory, hierarchical org tree, corporate governance & policies, and internal hiring.
            </p>
          </div>
        </div>

        {/* Top 3 Org Tabs */}
        <div className="mt-6 flex border-b border-slate-200 gap-2 overflow-x-auto">
          {[
            { id: 'employees', label: 'Employees & Directory', icon: Users },
            { id: 'documents', label: 'Documents & Policies', icon: FileText },
            { id: 'hiring', label: 'Hiring (Refer & Apply)', icon: Briefcase },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition ${
                  active
                    ? 'border-brand-600 text-brand-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab 1: Employees */}
      {activeTab === 'employees' && (
        <div className="space-y-4 animate-fade-in">
          {/* Subtabs: Directory vs Tree */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex bg-slate-100 p-1 rounded-xl self-start">
              <button
                onClick={() => setEmployeeSubTab('directory')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
                  employeeSubTab === 'directory' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-600'
                }`}
              >
                Directory View
              </button>
              <button
                onClick={() => setEmployeeSubTab('tree')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
                  employeeSubTab === 'tree' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-600'
                }`}
              >
                Organization Tree
              </button>
            </div>
            <div className="flex items-center gap-2">
              {!isAllBranchesScope && (
                <span className="rounded-full bg-brand-50 border border-brand-200 px-2.5 py-0.5 text-[11px] font-semibold text-brand-700">
                  {userOwnBranch} Hub Scope
                </span>
              )}
              <span className="text-xs text-slate-600 font-semibold">
                {filteredDirectoryEmployees.length} Members Listed
              </span>
            </div>
          </div>

          {employeeSubTab === 'directory' ? (
            <div className="space-y-4">
              {/* Search, Department & Branch Filters */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className={`relative ${isAllBranchesScope ? 'lg:col-span-2' : 'lg:col-span-3'}`}>
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search by Name, Employee ID, Email, or Designation..."
                    value={dirSearch}
                    onChange={(e) => setDirSearch(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs font-medium text-slate-800 outline-none focus:border-brand-500 focus:bg-white"
                  />
                </div>

                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-brand-500"
                >
                  <option value="ALL">All Departments ({departmentOptions.length})</option>
                  {departmentOptions.map((dept) => (
                    <option key={dept} value={dept}>{dept}</option>
                  ))}
                </select>

                {isAllBranchesScope && (
                  <select
                    value={branchFilter}
                    onChange={(e) => setBranchFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-brand-500"
                  >
                    <option value="ALL">All Branches ({branchOptions.length})</option>
                    {branchOptions.map((b) => (
                      <option key={b} value={b}>{b} Hub</option>
                    ))}
                  </select>
                )}
              </div>

              {filteredDirectoryEmployees.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
                  No employees match your current search or filter criteria.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredDirectoryEmployees.map((emp) => (
                    <div key={emp.id || emp.employeeId} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-brand-200 transition">
                      <div className="flex items-center gap-3">
                        <OrgAvatar emp={emp} sizeClass="h-12 w-12 text-xs" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3 className="text-sm font-bold text-slate-900 truncate">{emp.name}</h3>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-600">
                              {emp.employeeId || emp.id}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 truncate">{emp.role || 'Team Member'}</p>
                          <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                            {emp.department || 'Operations'}
                          </span>
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t border-slate-100 space-y-1 text-xs text-slate-600">
                        <p className="truncate">📧 {emp.email || 'N/A'}</p>
                        <p className="truncate">📞 {emp.phone || emp.personal?.mobile || 'N/A'}</p>
                        <p className="truncate">📍 {emp.branch || 'Hyderabad'} Hub</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* Dynamic Live Organization Tree Built From Reporting Manager */
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Network className="h-4 w-4 text-brand-600" />
                  <span>Prashanth Enterprises Live Organizational Hierarchy ({scopedEmployees.length})</span>
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-3 top-2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search tree (name, ID, manager)..."
                      value={treeSearch}
                      onChange={(e) => setTreeSearch(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-brand-500 focus:bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setAllTreeExpanded(true)}
                    className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700"
                  >
                    Expand All
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllTreeExpanded(false)}
                    className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700"
                  >
                    Collapse All
                  </button>
                </div>
              </div>

              {orgTreeRoots.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No active employees found in Firestore for this scope.
                </div>
              ) : (
                <div className="space-y-2">
                  {orgTreeRoots.map((rootNode) => (
                    <OrgTreeNode
                      key={rootNode.emp.id}
                      node={rootNode}
                      depth={0}
                      expandedMap={expandedNodes}
                      toggleNode={toggleTreeNode}
                      searchTerm={treeSearch}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Documents (Highlighting IT policy-2025 as requested) */}
      {activeTab === 'documents' && (
        <div className="space-y-4 animate-fade-in">
          {/* Highlight Banner: IT Policy-2025 */}
          <div className="rounded-2xl border-2 border-brand-500 bg-gradient-to-r from-brand-900 to-slate-900 p-6 text-white shadow-md">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-500/30 px-3 py-1 text-xs font-bold text-brand-300 border border-brand-400/40">
                  <ShieldCheck className="h-3.5 w-3.5 text-brand-300" />
                  <span>Mandatory Compliance Document</span>
                </div>
                <h2 className="text-lg font-bold">IT Policy-2025: Information Security & Intranet Guidelines</h2>
                <p className="text-xs text-slate-300 max-w-2xl">
                  Covers device encryption, authorized Matrix Biometric access terminal protocols, network security, acceptable data use, and local intranet firewall compliance.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => alert("Downloading IT Policy-2025 (PDF, 1.8MB)...")}
                  className="rounded-xl bg-brand-600 hover:bg-brand-500 px-4 py-2 text-xs font-bold text-white transition flex items-center gap-1.5"
                >
                  <Download className="h-4 w-4" />
                  <span>Download Policy</span>
                </button>
              </div>
            </div>
          </div>

          {/* All Policies List */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">All Company Policies & Handbooks</h3>
              <div className="relative w-64">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter documents..."
                  value={searchDoc}
                  onChange={(e) => setSearchDoc(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-brand-500"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 mt-2">
              {documentsList
                .filter(d => d.title.toLowerCase().includes(searchDoc.toLowerCase()))
                .map((doc) => (
                  <div key={doc.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                        <FileText className="h-5 w-5 text-brand-600" />
                      </div>
                      <div>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900">{doc.title}</h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Category: <span className="font-medium text-slate-700">{doc.category}</span> • 
                          Version: {doc.version} • Updated: {doc.updated} • Size: {doc.size}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <button
                        onClick={() => alert(`Previewing ${doc.title}`)}
                        className="rounded-xl border border-slate-200 p-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                        title="Preview Document"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => alert(`Downloading ${doc.title}`)}
                        className="rounded-xl bg-slate-100 hover:bg-slate-200 p-2 text-xs font-semibold text-slate-700 transition"
                        title="Download Document"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Hiring Posts (Read-Only Active Job Openings for All 6 Roles) */}
      {activeTab === 'hiring' && (
        <div className="space-y-4 animate-fade-in">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Current Openings at Prashanth Enterprises</h3>
                <p className="text-xs text-slate-500">Active internal hiring posts (read-only). Refer qualified talent to HR.</p>
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 border border-emerald-200">
                {activeJobOpenings.length} Open Hiring Posts
              </span>
            </div>

            {activeJobOpenings.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No active hiring posts available right now.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {activeJobOpenings.map((job) => (
                  <div key={job.id} className="rounded-xl border border-slate-200 p-4 hover:border-brand-300 transition">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-bold text-slate-900">{job.title}</h4>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            {job.type || 'Full-Time'}
                          </span>
                          <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700 border border-brand-200">
                            {job.vacancies || 1} Open {(job.vacancies || 1) === 1 ? 'Position' : 'Positions'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          Department: <strong>{job.department}</strong> • Branch: <strong>{job.branch}</strong> • Experience Required: <strong>{job.experience}</strong>
                        </p>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          {job.description || `Join our ${job.department} team at the ${job.branch} hub.`}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => alert(`Referral link generated for ${job.title} (${job.branch}). Share with your network!`)}
                          className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Refer a Friend
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default Org;
