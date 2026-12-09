import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/layout/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';

// 8 Core Employee Self-Service (ESS) Modules (Preserved)
import Home from './pages/Home';
import Me from './pages/Me';
import MyProfile from './pages/MyProfile';
import Inbox from './pages/Inbox';
import MyTeam from './pages/MyTeam';
import Org from './pages/Org';
import Engage from './pages/Engage';
import Helpdesk from './pages/Helpdesk';
import Finance from './pages/Finance';
import MyFinances from './pages/MyFinances';

// HR Admin Modules
import HrDashboard from './pages/hr/HrDashboard';
import EmployeeManagement from './pages/hr/EmployeeManagement';
import EmployeeProfilePage from './pages/hr/EmployeeProfilePage';
import EmployeeTransfers from './pages/hr/EmployeeTransfers';
import AttendanceManagement from './pages/hr/AttendanceManagement';
import LeaveManagement from './pages/hr/LeaveManagement';
import PayrollManagement from './pages/hr/PayrollManagement';
import RecruitmentManagement from './pages/hr/RecruitmentManagement';
import DepartmentsBranches from './pages/hr/DepartmentsBranches';
import HrApprovals from './pages/hr/HrApprovals';
import HrReports from './pages/hr/HrReports';
import HrSettings from './pages/hr/HrSettings';
import CelebrationAutomation from './pages/hr/CelebrationAutomation';
import NewEmployeeOnboarding from './pages/hr/NewEmployeeOnboarding';
import OnboardingTrackingDashboard from './pages/hr/OnboardingTrackingDashboard';
import HiringOnboardingHub from './pages/hr/HiringOnboardingHub';
import {
  DocumentCollectionPage,
  AppointmentLettersPage,
  AgreementsPoliciesPage,
  EmployeeAcceptancePage,
  JoiningConfirmationPage,
  OnboardingHistoryPage
} from './pages/hr/OnboardingWorkspacePages';
import EmployeeOnboardingPortal from './pages/portal/EmployeeOnboardingPortal';

// Global Admin Module
import GlobalAdminDashboard from './pages/admin/GlobalAdminDashboard';
import BranchMonitor from './pages/admin/BranchMonitor';
import FinancePayrollManagement from './pages/finance/FinancePayrollManagement';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { PELoadingScreen } from './components/common/PELoadingScreen';

// Root Route Landing Redirect Component (All 6 roles land on Employee Home /home)
function RootRouteRedirect() {
  return <Navigate to="/home" replace />;
}

function AppRoutes() {
  const { isInitializing, initStage, initProgress, initError, retryInitialization, resetToSafeSession } = useAuth();
  const [showOverlay, setShowOverlay] = useState(true);
  const [isExitingOverlay, setIsExitingOverlay] = useState(false);
  const [appReadyToMount, setAppReadyToMount] = useState(false);

  // Hand off seamlessly from the HTML-level preloader to React's PELoadingScreen
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.__PE_REACT_MOUNTED__ = true;
      const htmlPreloader = document.getElementById('pe-html-preloader');
      if (htmlPreloader && htmlPreloader.parentNode) {
        htmlPreloader.parentNode.removeChild(htmlPreloader);
      }
    }
  }, []);

  useEffect(() => {
    if (initError) {
      setShowOverlay(true);
      setIsExitingOverlay(false);
      setAppReadyToMount(false);
      return;
    }

    if (isInitializing) {
      setShowOverlay(true);
      setIsExitingOverlay(false);
      setAppReadyToMount(false);
      return;
    }

    // Initialization & 5s 100% progress are both complete:
    // 1. Mount authorized app underneath while PE 100% state holds briefly (160ms)
    // 2. Fade out PE overlay (400ms) as Home/Dashboard fades in with 10px upward glide (500ms)
    // 3. Unmount overlay cleanly
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    setAppReadyToMount(true);

    if (reducedMotion) {
      setIsExitingOverlay(true);
      setShowOverlay(false);
      return;
    }

    const holdTimer = setTimeout(() => {
      setIsExitingOverlay(true);
    }, 160);

    const unmountTimer = setTimeout(() => {
      setShowOverlay(false);
    }, 580);

    return () => {
      clearTimeout(holdTimer);
      clearTimeout(unmountTimer);
    };
  }, [isInitializing, initError]);

  return (
    <>
      {appReadyToMount && !initError && (
        <div className={isExitingOverlay ? 'pe-home-enter' : 'opacity-0 pointer-events-none'}>
          <BrowserRouter>
        <Routes>
          {/* Public / Standalone Candidate Self-Service Onboarding Portal */}
          <Route path="onboarding/:token" element={<EmployeeOnboardingPortal />} />

          {/* Main Application Layout wrapper */}
          <Route path="/" element={<Layout />}>
            {/* Automatic Role-Based Landing Redirect */}
            <Route index element={<RootRouteRedirect />} />
            
            {/* 1. Employee Self-Service (ESS) Portal */}
            <Route path="home" element={<Home />} />
            <Route path="dashboard" element={<Navigate to="/home" replace />} />
            <Route path="me" element={<Me />} />
            <Route path="profile" element={<MyProfile />} />
            <Route path="inbox" element={<Inbox />} />
            <Route path="team" element={<MyTeam />} />
            <Route path="org" element={<Org />} />
            <Route path="engage" element={<Engage />} />
            <Route path="helpdesk" element={<Helpdesk />} />
            <Route path="finance" element={<Finance />} />
            <Route path="finance/:section" element={<Finance />} />
            <Route path="finance/:section/:subSection" element={<Finance />} />
            <Route path="my-finances" element={<Navigate to="/finance" replace />} />
            <Route path="finances" element={<Navigate to="/finance" replace />} />

            {/* 2. HR Admin Portal (Guarded by Live Role-Based Access Matrix) */}
            <Route path="hr">
              <Route index element={<Navigate to="/hr/dashboard" replace />} />
              <Route path="dashboard" element={<HrDashboard />} />
              <Route path="employees" element={<ProtectedRoute module="employees"><EmployeeManagement /></ProtectedRoute>} />
              <Route path="employees/:employeeId/profile" element={<ProtectedRoute module="employees"><EmployeeProfilePage /></ProtectedRoute>} />
              <Route path="transfers" element={<ProtectedRoute module="employees"><EmployeeTransfers /></ProtectedRoute>} />
              <Route path="attendance" element={<ProtectedRoute module="attendance"><AttendanceManagement /></ProtectedRoute>} />
              <Route path="leaves" element={<ProtectedRoute module="leaves"><LeaveManagement /></ProtectedRoute>} />
              <Route path="payroll" element={<ProtectedRoute module="payroll"><PayrollManagement /></ProtectedRoute>} />
              <Route path="recruitment" element={<ProtectedRoute module="recruitment"><HiringOnboardingHub defaultTab="interviews" /></ProtectedRoute>} />
              <Route path="hiring" element={<ProtectedRoute module="recruitment"><HiringOnboardingHub defaultTab="openings" /></ProtectedRoute>} />
              <Route path="onboarding" element={<ProtectedRoute module="recruitment"><NewEmployeeOnboarding /></ProtectedRoute>} />
              <Route path="onboarding-tracker" element={<ProtectedRoute module="recruitment"><HiringOnboardingHub defaultTab="openings" /></ProtectedRoute>} />
              <Route path="onboarding/documents" element={<ProtectedRoute module="recruitment"><DocumentCollectionPage /></ProtectedRoute>} />
              <Route path="onboarding/letters" element={<ProtectedRoute module="recruitment"><AppointmentLettersPage /></ProtectedRoute>} />
              <Route path="onboarding/agreements" element={<ProtectedRoute module="recruitment"><AgreementsPoliciesPage /></ProtectedRoute>} />
              <Route path="onboarding/acceptance" element={<ProtectedRoute module="recruitment"><EmployeeAcceptancePage /></ProtectedRoute>} />
              <Route path="onboarding/confirmation" element={<ProtectedRoute module="recruitment"><JoiningConfirmationPage /></ProtectedRoute>} />
              <Route path="onboarding/history" element={<ProtectedRoute module="recruitment"><OnboardingHistoryPage /></ProtectedRoute>} />
              <Route path="departments" element={<DepartmentsBranches />} />
              <Route path="approvals" element={<ProtectedRoute module="leaves" requireApproval={true}><HrApprovals /></ProtectedRoute>} />
              <Route path="celebrations" element={<CelebrationAutomation />} />
              <Route path="reports" element={<ProtectedRoute module="audit"><HrReports /></ProtectedRoute>} />
              <Route path="audit-logs" element={<ProtectedRoute module="audit"><HrReports /></ProtectedRoute>} />
              <Route path="settings" element={<ProtectedRoute module="settings"><HrSettings /></ProtectedRoute>} />
            </Route>

            {/* 3. Global Admin Portal */}
            <Route path="admin">
              <Route index element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="dashboard" element={<GlobalAdminDashboard />} />
              <Route path="branch-monitor" element={<ProtectedRoute module="branchMonitor"><BranchMonitor /></ProtectedRoute>} />
            </Route>

            {/* 4. Finance / Accountant Portal (Guarded by Live Role-Based Access Matrix) */}
            <Route path="finance-hub">
              <Route index element={<Navigate to="/finance-hub/payroll" replace />} />
              <Route path="payroll" element={<ProtectedRoute module="financeDept"><FinancePayrollManagement /></ProtectedRoute>} />
              <Route path="*" element={<ProtectedRoute module="financeDept"><FinancePayrollManagement /></ProtectedRoute>} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/home" replace />} />
          </Route>
        </Routes>
          </BrowserRouter>
        </div>
      )}

      {showOverlay && (
        <PELoadingScreen
          statusText={isExitingOverlay ? 'Workspace ready' : initStage}
          progress={isInitializing ? initProgress : 100}
          isExiting={isExitingOverlay}
          error={initError}
          onRetry={retryInitialization}
          onReturnToLogin={resetToSafeSession}
        />
      )}
    </>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
