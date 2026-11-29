import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  UserCheck,
  Inbox,
  Users,
  Building2,
  ChevronRight,
  ChevronDown,
  LayoutDashboard,
  Calendar,
  Clock,
  DollarSign,
  Briefcase,
  FileText,
  Sliders,
  CheckSquare,
  Wallet,
  Activity,
  X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function Sidebar({ collapsed, setCollapsed, mobileOpen, setMobileOpen }) {
  const { storeData, permissions, currentUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [onboardingMenuOpen, setOnboardingMenuOpen] = useState(
    () => location.pathname.startsWith('/hr/onboarding') || location.pathname === '/hr/recruitment'
  );

  const onboardingSubItems = [
    { name: 'Onboarding Dashboard', path: '/hr/onboarding-tracker' },
    { name: 'Selected Candidates', path: '/hr/recruitment' },
    { name: 'New Employee Registration', path: '/hr/onboarding' },
    { name: 'Document Collection', path: '/hr/onboarding/documents' },
    { name: 'Appointment Letter Management', path: '/hr/onboarding/letters' },
    { name: 'Agreements & Policies', path: '/hr/onboarding/agreements' },
    { name: 'Employee Acceptance', path: '/hr/onboarding/acceptance' },
    { name: 'Joining Confirmation', path: '/hr/onboarding/confirmation' },
    { name: 'Onboarding History', path: '/hr/onboarding/history' }
  ];

  // Pending counts
  const pendingLeaves = (storeData?.leaveRequests || []).filter(r => r.status === 'Pending').length;
  const pendingCorrections = (storeData?.attendanceCorrections || []).filter(c => c.status === 'Pending').length;
  const pendingOnboarding = (storeData?.onboardingCases || []).filter(c => c.status === 'Documents Submitted' || c.status === 'Pending HR Verification').length;
  const totalPending = pendingLeaves + pendingCorrections;

  // Active Role Tier
  const roleTier = currentUser?.id === 'PE000' 
    ? 'Global Admin' 
    : (currentUser?.roleTier || currentUser?.systemRole || 'Employee');

  // Detect current portal by route location (Strict Portal Separation)
  const isGlobalAdminRoute = location.pathname.startsWith('/admin');
  const isHrRoute = location.pathname.startsWith('/hr') || location.pathname.startsWith('/finance-hub');
  const isEmployeeRoute = !isGlobalAdminRoute && !isHrRoute;

  // =========================================================================
  // 1. DYNAMIC NAVIGATION ITEMS (Strictly Portal Separated - Zero Duplication)
  // =========================================================================
  let navItems = [];
  let sectionTitle = '';

  if (roleTier === 'Global Admin' || isGlobalAdminRoute) {
    // -----------------------------------------------------------------------
    // A. GLOBAL ADMIN PORTAL: Persistent across /admin/*, /hr/*, and ESS routes
    // -----------------------------------------------------------------------
    sectionTitle = 'Global Admin Governance';
    if (roleTier === 'Global Admin') {
      navItems = [
        { name: 'Global Admin Dashboard', path: '/admin/dashboard', icon: LayoutDashboard, description: 'Executive HUD' },
        { name: 'Branch Monitor', path: '/admin/branch-monitor', icon: Activity, description: 'Live Office & Financial Oversight' },
        { name: 'Home', path: '/home', icon: Home, description: 'Personal Overview' },
        { name: 'My Profile', path: '/me', icon: UserCheck, description: 'Personal Profile & Leave' },
        { name: 'HR Dashboard', path: '/hr/dashboard', icon: Briefcase, description: 'HR Operations Overview' },
        { name: 'Employees', path: '/hr/employees', icon: Users, description: 'All Branches' },
        { name: 'Attendance', path: '/hr/attendance', icon: Clock, description: 'Multi-Hub Biometric' },
        { name: 'Leaves', path: '/hr/leaves', icon: Calendar, badge: pendingLeaves, badgeColor: 'bg-amber-500 text-white', description: 'Approvals & Ledger' },
        { name: 'Payroll', path: '/hr/payroll', icon: DollarSign, description: 'Financial Overview' },
        { name: 'Onboarding Management', path: '/hr/onboarding-tracker', icon: UserCheck, badge: pendingOnboarding, badgeColor: 'bg-emerald-500 text-white', description: 'Lifecycle & Joining', children: onboardingSubItems },
        { name: 'Audit Logs', path: '/hr/reports', icon: FileText, description: 'Executive Audit Logs' },
        { name: 'Role Matrix & Settings', path: '/hr/settings', icon: Sliders, description: 'System Governance & RBAC' }
      ];
    } else {
      navItems = [];
    }
  } else if (roleTier === 'Finance') {
    // -----------------------------------------------------------------------
    // B1. FINANCE EMPLOYEE UNIFIED PORTAL: 5 ESS Sections + Finance Department + any Matrix-granted HR modules
    // -----------------------------------------------------------------------
    sectionTitle = 'Employee & Finance Hub';
    navItems = [
      { name: 'Home', path: '/home', icon: Home, description: 'Overview & Celebrations', visible: true },
      { name: 'Me', path: '/me', icon: UserCheck, description: 'Profile, Attendance & Leave', visible: true },
      { name: 'Inbox', path: '/inbox', icon: Inbox, badge: totalPending, badgeColor: 'bg-rose-500 text-white', description: 'Pending Tasks', visible: true },
      { name: 'My Finances', path: '/finance', icon: Wallet, description: 'Personal Salary & Taxes', visible: true },
      { name: 'Organisation', path: '/org', icon: Building2, description: 'Directory & Policies', visible: true },
      { name: 'Finance Department', path: '/finance-hub/payroll', icon: DollarSign, description: 'Enterprise Payroll & Accounting', visible: true },
      { name: 'Employees', path: '/hr/employees', icon: Users, description: 'Directory', visible: permissions?.canManage('employees') || permissions?.getPermission?.(currentUser, 'viewEmployees') === 'Full' || permissions?.getPermission?.(currentUser, 'viewEmployees') === 'Branch' },
      { name: 'Leaves', path: '/hr/leaves', icon: Calendar, badge: pendingLeaves, badgeColor: 'bg-amber-500 text-white', description: 'Leave Approvals', visible: permissions?.canApproveLeaves?.() },
      { name: 'Onboarding Management', path: '/hr/onboarding-tracker', icon: UserCheck, badge: pendingOnboarding, badgeColor: 'bg-emerald-500 text-white', description: 'Lifecycle & Joining', children: onboardingSubItems, visible: permissions?.canManage('recruitment') },
      { name: 'Audit Logs', path: '/hr/reports', icon: FileText, description: 'Audit & CSV Export', visible: permissions?.canView('audit') }
    ].filter(item => item.visible !== false);
  } else if (roleTier === 'Manager') {
    // -----------------------------------------------------------------------
    // B2. MANAGER PORTAL: Common Home & My Profile + ESS + Matrix-granted HR Controls
    // -----------------------------------------------------------------------
    sectionTitle = 'Manager Hub';
    navItems = [
      { name: 'Home', path: '/home', icon: Home, description: 'Overview & Celebrations', visible: true },
      { name: 'My Profile', path: '/me', icon: UserCheck, description: 'Profile, Attendance & Leave', visible: true },
      { name: 'Inbox', path: '/inbox', icon: Inbox, badge: totalPending, badgeColor: 'bg-rose-500 text-white', description: 'Pending Tasks', visible: true },
      { name: 'My Finances', path: '/finance', icon: Wallet, description: 'Summary, Payslips & Taxes', visible: true },
      { name: 'Org', path: '/org', icon: Building2, description: 'Directory & Policies', visible: true },
      { name: 'Employees', path: '/hr/employees', icon: Users, description: 'Directory', visible: permissions?.canView('employees') },
      { name: 'Team Attendance', path: '/hr/attendance', icon: Clock, description: 'Live Biometric Console', visible: permissions?.canView('attendance') },
      { name: 'Leave Approvals', path: '/hr/leaves', icon: CheckSquare, badge: pendingLeaves, badgeColor: 'bg-amber-500 text-white', description: 'Direct Reports Approvals', visible: permissions?.canView('leaves') },
      { name: 'Onboarding Management', path: '/hr/onboarding-tracker', icon: UserCheck, badge: pendingOnboarding, badgeColor: 'bg-emerald-500 text-white', description: 'Lifecycle & Joining', children: onboardingSubItems, visible: permissions?.canManage('recruitment') },
      { name: 'Payroll', path: '/hr/payroll', icon: DollarSign, description: 'Payroll Access', visible: permissions?.canView('payroll') && permissions?.hasPayrollAccess() },
      { name: 'Audit Logs', path: '/hr/reports', icon: FileText, description: 'Audit Logs', visible: permissions?.canView('audit') }
    ].filter(item => item.visible !== false);
  } else if (roleTier === 'Branch HR' || roleTier === 'Central HR' || roleTier === 'HR Admin' || isHrRoute) {
    // -----------------------------------------------------------------------
    // B3. HR ADMIN PORTAL (Branch HR / Central HR): Common Home & My Profile + Matrix-Driven HR Modules
    // -----------------------------------------------------------------------
    sectionTitle = roleTier === 'Branch HR' ? `Branch HR (${currentUser?.branch || 'Hub'})` : 'HR Administration';
    navItems = [
      { name: 'Home', path: '/home', icon: Home, description: 'Overview & Celebrations', visible: true },
      { name: 'My Profile', path: '/me', icon: UserCheck, description: 'Profile, Attendance & Leave', visible: true },
      { name: 'HR Dashboard', path: '/hr/dashboard', icon: LayoutDashboard, description: 'Command Center', visible: true },
      { name: 'Employees', path: '/hr/employees', icon: Users, description: 'Directory & Lifecycle', visible: permissions?.canView('employees') },
      { name: 'Attendance', path: '/hr/attendance', icon: Clock, description: 'Live Biometric Console', visible: permissions?.canView('attendance') },
      { name: 'Leaves', path: '/hr/leaves', icon: Calendar, badge: pendingLeaves, badgeColor: 'bg-amber-500 text-white', description: 'Approvals & Ledger', visible: permissions?.canView('leaves') },
      { name: 'Onboarding Management', path: '/hr/onboarding-tracker', icon: UserCheck, badge: pendingOnboarding, badgeColor: 'bg-emerald-500 text-white', description: 'Lifecycle & Joining', children: onboardingSubItems, visible: permissions?.canManage('recruitment') },
      { name: 'Payroll', path: '/hr/payroll', icon: DollarSign, description: 'Runs & CTC Master', visible: permissions?.canView('payroll') && permissions?.hasPayrollAccess() },
      { name: 'Audit Logs', path: '/hr/reports', icon: FileText, description: 'Audit & CSV Export', visible: permissions?.canView('audit') },
      { name: 'Settings', path: '/hr/settings', icon: Sliders, description: 'Role Matrix & Config', visible: permissions?.isGlobalAdmin || roleTier === 'Central HR' || roleTier === 'HR Admin' }
    ].filter(item => item.visible !== false);
  } else {
    // -----------------------------------------------------------------------
    // C. EMPLOYEE SELF-SERVICE PORTAL + any Matrix-granted modules
    // -----------------------------------------------------------------------
    sectionTitle = 'Employee Self-Service';
    navItems = [
      { name: 'Home', path: '/home', icon: Home, description: 'Overview & Celebrations', visible: true },
      { name: 'Me', path: '/me', icon: UserCheck, description: 'Profile, Attendance & Leave', visible: true },
      { name: 'Inbox', path: '/inbox', icon: Inbox, badge: totalPending, badgeColor: 'bg-rose-500 text-white', description: 'Pending Tasks', visible: true },
      { name: 'My Finances', path: '/finance', icon: Wallet, description: 'Summary, Payslips & Taxes', visible: true },
      { name: 'Org', path: '/org', icon: Building2, description: 'Directory & Policies', visible: true },
      { name: 'Employees', path: '/hr/employees', icon: Users, description: 'Directory', visible: permissions?.canManage('employees') || permissions?.getPermission?.(currentUser, 'viewEmployees') === 'Full' || permissions?.getPermission?.(currentUser, 'viewEmployees') === 'Branch' },
      { name: 'Attendance', path: '/hr/attendance', icon: Clock, description: 'Attendance Logs', visible: permissions?.canManage('attendance') },
      { name: 'Leaves', path: '/hr/leaves', icon: Calendar, badge: pendingLeaves, badgeColor: 'bg-amber-500 text-white', description: 'Leave Approvals', visible: permissions?.canApproveLeaves?.() },
      { name: 'Onboarding Management', path: '/hr/onboarding-tracker', icon: UserCheck, badge: pendingOnboarding, badgeColor: 'bg-emerald-500 text-white', description: 'Lifecycle & Joining', children: onboardingSubItems, visible: permissions?.canManage('recruitment') },
      { name: 'Payroll', path: '/hr/payroll', icon: DollarSign, description: 'Payroll Access', visible: permissions?.canView('payroll') && permissions?.hasPayrollAccess() },
      { name: 'Audit Logs', path: '/hr/reports', icon: FileText, description: 'Audit Logs', visible: permissions?.canView('audit') }
    ].filter(item => item.visible !== false);
  }

  const portalBadge = roleTier === 'Global Admin' || isGlobalAdminRoute
    ? { text: 'GLOBAL ADMIN', color: 'bg-purple-500/20 text-purple-300' }
    : roleTier === 'Finance'
      ? { text: 'FINANCE + ESS', color: 'bg-amber-500/20 text-amber-300' }
      : roleTier === 'Manager'
        ? { text: 'MANAGER', color: 'bg-blue-500/20 text-blue-300' }
        : roleTier === 'Branch HR'
          ? { text: 'BRANCH HR', color: 'bg-cyan-500/20 text-cyan-300' }
          : (roleTier === 'Central HR' || roleTier === 'HR Admin' || isHrRoute)
            ? { text: 'HR ADMIN', color: 'bg-emerald-500/20 text-emerald-300' }
            : { text: 'EMPLOYEE', color: 'bg-emerald-500/20 text-emerald-300' };

  // Desktop NavLink Renderer
  const renderDesktopNavItem = (item) => {
    const Icon = item.icon;
    if (item.children) {
      const isGroupActive = item.children.some(c => location.pathname === c.path);
      return (
        <div key={item.name} className="space-y-0.5">
          <button
            type="button"
            onClick={() => {
              if (collapsed) {
                navigate(item.path);
              } else {
                setOnboardingMenuOpen(prev => !prev);
              }
            }}
            className={`w-full group relative flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold transition ${
              isGroupActive
                ? 'bg-brand-600/20 text-brand-300 border border-brand-500/30'
                : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
            } ${collapsed ? 'justify-center' : ''}`}
            title={collapsed ? item.name : undefined}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!collapsed && (
              <div className="flex-1 flex items-center justify-between truncate">
                <span className="truncate">{item.name}</span>
                <div className="flex items-center gap-1.5">
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${item.badgeColor || 'bg-rose-500 text-white'}`}>
                      {item.badge}
                    </span>
                  )}
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${onboardingMenuOpen ? 'rotate-180' : ''}`} />
                </div>
              </div>
            )}
          </button>
          {!collapsed && onboardingMenuOpen && (
            <div className="ml-4 pl-2.5 border-l border-slate-800 space-y-0.5 py-0.5">
              {item.children.map(sub => (
                <NavLink
                  key={sub.path}
                  to={sub.path}
                  end
                  className={({ isActive }) =>
                    `block rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition truncate ${
                      isActive
                        ? 'bg-brand-600 text-white shadow-xs font-semibold'
                        : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                    }`
                  }
                >
                  {sub.name}
                </NavLink>
              ))}
            </div>
          )}
        </div>
      );
    }

    return (
      <NavLink
        key={item.path + item.name}
        to={item.path}
        className={({ isActive }) => {
          const isItemActive = isActive || (item.path === '/admin/dashboard' && (location.pathname === '/admin' || location.pathname === '/admin/dashboard'));
          return `group relative flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold transition ${
            isItemActive
              ? 'bg-brand-600 text-white shadow-sm'
              : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
          } ${collapsed ? 'justify-center' : ''}`;
        }}
        title={collapsed ? item.name : undefined}
      >
        <Icon className="h-4 w-4 shrink-0" />
        {!collapsed && (
          <div className="flex-1 flex items-center justify-between truncate">
            <span className="truncate">{item.name}</span>
            {item.badge !== undefined && item.badge > 0 && (
              <span className={`ml-2 rounded-full px-1.5 py-0.2 text-[10px] font-bold ${item.badgeColor || 'bg-rose-500 text-white'}`}>
                {item.badge}
              </span>
            )}
          </div>
        )}
      </NavLink>
    );
  };

  // Mobile NavLink Renderer
  const renderMobileNavItem = (item) => {
    const Icon = item.icon;
    if (item.children) {
      const isGroupActive = item.children.some(c => location.pathname === c.path);
      return (
        <div key={item.name} className="space-y-1">
          <button
            type="button"
            onClick={() => setOnboardingMenuOpen(prev => !prev)}
            className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
              isGroupActive
                ? 'bg-brand-600/20 text-brand-300 border border-brand-500/30'
                : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <div className="flex-1 flex items-center justify-between truncate">
              <span className="truncate">{item.name}</span>
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${onboardingMenuOpen ? 'rotate-180' : ''}`} />
            </div>
          </button>
          {onboardingMenuOpen && (
            <div className="ml-4 pl-2.5 border-l border-slate-800 space-y-0.5">
              {item.children.map(sub => (
                <NavLink
                  key={sub.path}
                  to={sub.path}
                  end
                  onClick={() => setMobileOpen && setMobileOpen(false)}
                  className={({ isActive }) =>
                    `block rounded-lg px-2.5 py-2 text-[11px] font-medium transition truncate ${
                      isActive
                        ? 'bg-brand-600 text-white font-semibold'
                        : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                    }`
                  }
                >
                  {sub.name}
                </NavLink>
              ))}
            </div>
          )}
        </div>
      );
    }

    return (
      <NavLink
        key={item.path + item.name}
        to={item.path}
        onClick={() => setMobileOpen && setMobileOpen(false)}
        className={({ isActive }) => {
          const isItemActive = isActive || (item.path === '/admin/dashboard' && (location.pathname === '/admin' || location.pathname === '/admin/dashboard'));
          return `flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
            isItemActive
              ? 'bg-brand-600 text-white shadow-sm'
              : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
          }`;
        }}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <div className="flex-1 flex items-center justify-between truncate">
          <span className="truncate">{item.name}</span>
          {item.badge !== undefined && item.badge > 0 && (
            <span className={`ml-2 rounded-full px-1.5 py-0.2 text-[10px] font-bold ${item.badgeColor || 'bg-rose-500 text-white'}`}>
              {item.badge}
            </span>
          )}
        </div>
      </NavLink>
    );
  };

  return (
    <>
      {/* Mobile Slide-Out Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex animate-fade-in">
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
            onClick={() => setMobileOpen && setMobileOpen(false)}
          />
          {/* Mobile Drawer Panel */}
          <div className="relative w-72 max-w-[85vw] bg-slate-900 text-white flex flex-col h-full shadow-2xl z-10">
            <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 font-extrabold text-white text-base shadow-lg shadow-brand-500/20">
                  PE
                </div>
                <div>
                  <h2 className="text-xs font-bold text-white tracking-wide">PRASHANTH</h2>
                  <span className={`inline-block mt-0.5 rounded px-1.5 py-0.2 text-[9px] uppercase font-bold tracking-wider ${portalBadge.color}`}>
                    {portalBadge.text}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setMobileOpen && setMobileOpen(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition"
                title="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
              <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {sectionTitle}
              </div>
              {navItems.map(renderMobileNavItem)}
            </nav>

            <div className="border-t border-slate-800 p-4">
              <div className="flex items-center gap-2.5 rounded-xl bg-slate-800/60 p-2.5 text-[11px] text-slate-400">
                <div className="h-2 w-2 rounded-full bg-emerald-400 shrink-0"></div>
                <div>
                  <p className="font-semibold text-slate-300">192.168.1.240</p>
                  <p className="text-[10px] text-slate-500">Biometric Online</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col border-r border-slate-800 bg-slate-900 text-white transition-all duration-200 ease-in-out shrink-0 ${
          collapsed ? 'w-20' : 'w-60'
        }`}
      >
        {/* Brand Header */}
        <div className={`flex h-16 items-center border-b border-slate-800 px-3 ${collapsed ? 'justify-center' : 'justify-between'}`}>
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-10 w-10 min-w-10 items-center justify-center rounded-xl bg-brand-600 font-extrabold text-white text-base shadow-lg shadow-brand-500/20">
              PE
            </div>
            {!collapsed && (
              <div className="truncate">
                <h2 className="text-xs font-bold text-white tracking-wide truncate">
                  PRASHANTH
                </h2>
                <span className={`inline-block mt-0.5 rounded px-1.5 py-0.2 text-[9px] uppercase font-bold tracking-wider ${portalBadge.color}`}>
                  {portalBadge.text}
                </span>
              </div>
            )}
          </div>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className={`rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition ${collapsed ? 'hidden' : ''}`}
            title="Collapse sidebar"
          >
            <ChevronRight className="h-4 w-4 rotate-180" />
          </button>
        </div>

        {/* Clean, Non-Duplicated Navigation List */}
        <nav className="flex-1 space-y-1 p-2.5 overflow-y-auto">
          {!collapsed && (
            <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {sectionTitle}
            </div>
          )}
          {navItems.map(renderDesktopNavItem)}
        </nav>

        {/* Bottom Intranet Terminal Tag */}
        <div className="border-t border-slate-800 p-3">
          <div className={`flex items-center gap-2 rounded-xl bg-slate-800/60 p-2 text-[11px] text-slate-400 ${collapsed ? 'justify-center' : ''}`}>
            <div className="h-2 w-2 rounded-full bg-emerald-400 shrink-0"></div>
            {!collapsed && (
              <div className="truncate">
                <p className="font-semibold text-slate-300 truncate">192.168.1.240</p>
                <p className="text-[10px] text-slate-500">Biometric Online</p>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
