import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { AccessRestricted } from './AccessRestricted';

export function ProtectedRoute({ 
  children, 
  module, 
  requireApproval = false,
  moduleName
}) {
  const { permissions } = useAuth();

  if (permissions.isGlobalAdmin) {
    return children;
  }

  let isAllowed = true;
  let displayModuleName = moduleName || (module ? module.charAt(0).toUpperCase() + module.slice(1) : 'Module');

  if (module === 'employees') {
    displayModuleName = 'Employee Directory';
    isAllowed = permissions.canView('employees');
  } else if (module === 'attendance') {
    displayModuleName = 'Attendance Management';
    isAllowed = permissions.canView('attendance');
  } else if (module === 'leaves') {
    displayModuleName = 'Leave Management';
    isAllowed = permissions.canView('leaves');
    if (requireApproval && !permissions.canApproveLeaves()) {
      isAllowed = false;
      displayModuleName = 'Leave Approvals Queue';
    }
  } else if (module === 'payroll') {
    displayModuleName = 'Payroll & Finance';
    const payPerm = permissions.getPermission?.(null, 'payroll');
    if (payPerm === 'Self Slips') {
      return <Navigate to="/finance" replace />;
    }
    isAllowed = permissions.canView('payroll') && permissions.hasPayrollAccess();
  } else if (module === 'financeDept') {
    displayModuleName = 'Finance Department Workspace';
    isAllowed = permissions.canView('financeDept');
    if (!isAllowed) {
      return (
        <Navigate
          to="/home"
          state={{ accessDenied: 'Access Denied: Finance Department (/finance-hub) is restricted for your role.' }}
          replace
        />
      );
    }
  } else if (module === 'recruitment') {
    displayModuleName = 'Hiring & Recruitment Management';
    isAllowed = permissions.canView('recruitment');
  } else if (module === 'audit') {
    displayModuleName = 'Audit Logs & Reports';
    isAllowed = permissions.canView('audit') || permissions.canViewAuditLogs;
  } else if (module === 'branchMonitor') {
    displayModuleName = 'Branch Monitor & Financial Oversight';
    isAllowed = permissions.canView('branchMonitor');
  } else if (module === 'settings') {
    displayModuleName = 'System Settings & RBAC';
    isAllowed = permissions.isGlobalAdmin;
  }

  if (!isAllowed) {
    return <AccessRestricted moduleName={displayModuleName} />;
  }

  return children;
}

export default ProtectedRoute;
