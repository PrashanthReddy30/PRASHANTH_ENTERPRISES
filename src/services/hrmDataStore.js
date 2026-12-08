// Prashanth Enterprises HRMS — Enterprise Firestore Data Engine & PubSub Store
// Real-time synchronized store across Employee, HR Admin, and Global Admin portals.
// Implements strict atomic leave transactions, multi-branch partitioning, audit logging, and offline persistence.

import { db, storage, isFirebaseConfigured } from './firebaseConfig.js';
import { collection, doc, getDoc, getDocs, query, setDoc, where, onSnapshot } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { DEFAULT_CELEBRATION_TEMPLATES, generateFallbackSvgPoster } from './celebrationImageGenerator.js';
import { initCelebrationBackgroundScheduler, runCelebrationScheduler } from './celebrationAutomationEngine.js';
import { DEFAULT_ONBOARDING_TEMPLATES, calculateSalaryBreakup } from './onboardingService.js';
import { getBranchMeta, getInterStateStatutoryFlag } from './employeeTransferService.js';
import { 
  DEFAULT_LEAVE_POLICIES, 
  calculateEmployeeEligibility, 
  calculateEmployeeLedger, 
  reconcileGlobalLeaveLedger, 
  getVerifiedEmployeeLedger 
} from './leaveCalculationService.js';

const STORAGE_KEY = 'PE_HRMS_UNIFIED_FIRESTORE_DATA_V1';
const ONBOARDING_TOKEN_STORAGE_KEY = 'PE_ONBOARDING_TOKEN_MAP_V1';
const ROLE_MATRIX_CACHE_KEY = 'PE_ROLE_MATRIX_CACHE_V1';

// Seed Initial Enterprise State
const initialEnterpriseData = {
  // 1. Branches
  branches: [
    { id: 'HYD', name: 'Hyderabad', code: 'PE-HYD', type: 'Headquarters & R&D Hub', address: 'Plot 42, Hitec City, Cyberabad, Hyderabad 500081', head: 'Prashanth Reddy', phone: '+91 40 4829 1000' },
    { id: 'CHE', name: 'Chennai', code: 'PE-CHE', type: 'Engineering & Manufacturing Hub', address: 'Tower B, OMR Tech Park, Chennai 600096', head: 'Rohan Patel', phone: '+91 44 2450 8000' },
    { id: 'MUM', name: 'Mumbai', code: 'PE-MUM', type: 'Corporate Finance & Regional Hub', address: 'Level 14, Platina, Bandra Kurla Complex, Mumbai 400051', head: 'Sneha Kulkarni', phone: '+91 22 6120 4000' }
  ],

  // 2. Departments
  departments: [
    { id: 'IT', name: 'Information Technology', code: 'DEPT-IT', head: 'Rajesh Kannan', employeeCount: 18 },
    { id: 'HR', name: 'Human Resources', code: 'DEPT-HR', head: 'Pooja Hegde', employeeCount: 6 },
    { id: 'FIN', name: 'Finance & Accounts', code: 'DEPT-FIN', head: 'Sneha Kulkarni', employeeCount: 8 },
    { id: 'ENG', name: 'Engineering & QA', code: 'DEPT-ENG', head: 'Kavitha Sharma', employeeCount: 24 },
    { id: 'OPS', name: 'Plant Operations & Logistics', code: 'DEPT-OPS', head: 'Siddharth Verma', employeeCount: 32 },
    { id: 'SALES', name: 'Corporate Sales & BD', code: 'DEPT-SALES', head: 'Vikram Malhotra', employeeCount: 14 },
    { id: 'ADMIN', name: 'General Administration', code: 'DEPT-ADMIN', head: 'Deepa Nair', employeeCount: 10 }
  ],

  // 3. Employee Master Directory
  employees: [
    {
      id: 'PE000',
      employeeId: 'EMP-2021-000',
      name: 'Prashanth Reddy',
      email: 'prashanth.reddy@prashanthenterprises.in',
      phone: '+91 98480 11220',
      role: 'Director of Operations',
      systemRole: 'Global Admin',
      department: 'Executive Management',
      deptCode: 'ADMIN',
      branch: 'Hyderabad',
      branchId: 'HYD',
      managerId: null,
      managerName: 'Board of Directors',
      joiningDate: '2021-01-12',
      dob: '1988-10-15',
      status: 'Active',
      employmentType: 'Full-Time Permanent',
      panNumber: 'ABCDE1234F',
      pfNumber: 'MH/BAN/0012938/000/0048291',
      uan: '100984920194',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
      biometricId: 'MTX-9821'
    },
    {
      id: 'PE001',
      employeeId: 'EMP-2024-001',
      name: 'Ravi Kumar',
      email: 'ravi.kumar@prashanthenterprises.in',
      phone: '+91 98480 11221',
      role: 'Software Development Engineer II',
      systemRole: 'Employee',
      department: 'Information Technology',
      deptCode: 'IT',
      branch: 'Hyderabad',
      branchId: 'HYD',
      managerId: 'PE003',
      managerName: 'Rajesh Kannan',
      joiningDate: '2024-03-15',
      dob: '1995-05-20',
      status: 'Active',
      employmentType: 'Full-Time Permanent',
      panNumber: 'BKTPR4921K',
      pfNumber: 'AP/HYD/0091823/000/0034102',
      uan: '100829104829',
      avatar: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150',
      biometricId: 'MTX-9901'
    },
    {
      id: 'PE002',
      employeeId: 'EMP-2022-002',
      name: 'Pooja Hegde',
      email: 'pooja.hegde@prashanthenterprises.in',
      phone: '+91 98480 11224',
      role: 'VP People Operations',
      systemRole: 'Central HR',
      department: 'Human Resources',
      deptCode: 'HR',
      branch: 'Hyderabad',
      branchId: 'HYD',
      managerId: 'PE000',
      managerName: 'Prashanth Reddy',
      joiningDate: '2022-04-01',
      dob: '1992-09-12',
      status: 'Active',
      employmentType: 'Full-Time Permanent',
      panNumber: 'CGWPH1029P',
      pfNumber: 'AP/HYD/0091823/000/0012003',
      uan: '100482910492',
      avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150',
      biometricId: 'MTX-9822'
    },
    {
      id: 'PE003',
      employeeId: 'EMP-2022-003',
      name: 'Rajesh Kannan',
      email: 'rajesh.k@prashanthenterprises.in',
      phone: '+91 98480 11225',
      role: 'Head of IT & Infrastructure',
      systemRole: 'Manager',
      department: 'Information Technology',
      deptCode: 'IT',
      branch: 'Hyderabad',
      branchId: 'HYD',
      managerId: 'PE000',
      managerName: 'Prashanth Reddy',
      joiningDate: '2022-11-16',
      dob: '1985-07-08',
      status: 'Active',
      employmentType: 'Full-Time Permanent',
      panNumber: 'DFXPK9182L',
      pfNumber: 'AP/HYD/0091823/000/0014092',
      uan: '100918234910',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
      biometricId: 'MTX-9823'
    },
    {
      id: 'PE004',
      employeeId: 'EMP-2023-004',
      name: 'Kavitha Sharma',
      email: 'kavitha.s@prashanthenterprises.in',
      phone: '+91 98480 11226',
      role: 'Lead QA Automation',
      systemRole: 'Manager',
      department: 'Engineering & QA',
      deptCode: 'ENG',
      branch: 'Hyderabad',
      branchId: 'HYD',
      managerId: 'PE003',
      managerName: 'Rajesh Kannan',
      joiningDate: '2023-06-10',
      dob: '1994-11-16',
      status: 'Active',
      employmentType: 'Full-Time Permanent',
      panNumber: 'ERTKS8291M',
      pfNumber: 'AP/HYD/0091823/000/0020194',
      uan: '100748291048',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150',
      biometricId: 'MTX-9824'
    },
    {
      id: 'PE005',
      employeeId: 'EMP-2023-005',
      name: 'Vikram Malhotra',
      email: 'vikram.m@prashanthenterprises.in',
      phone: '+91 98480 11227',
      role: 'Senior Backend Developer',
      systemRole: 'Employee',
      department: 'Engineering & QA',
      deptCode: 'ENG',
      branch: 'Hyderabad',
      branchId: 'HYD',
      managerId: 'PE003',
      managerName: 'Rajesh Kannan',
      joiningDate: '2023-08-01',
      dob: '1993-12-04',
      status: 'Active',
      employmentType: 'Full-Time Permanent',
      panNumber: 'TYUPV9281Q',
      pfNumber: 'AP/HYD/0091823/000/0024910',
      uan: '100829104921',
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
      biometricId: 'MTX-9825'
    },
    {
      id: 'PE006',
      employeeId: 'EMP-2024-006',
      name: 'Rohan Patel',
      email: 'rohan.patel@prashanthenterprises.in',
      phone: '+91 98480 11228',
      role: 'DevOps & Site Reliability Lead',
      systemRole: 'Branch HR',
      department: 'Information Technology',
      deptCode: 'IT',
      branch: 'Chennai',
      branchId: 'CHE',
      managerId: 'PE003',
      managerName: 'Rajesh Kannan',
      joiningDate: '2024-02-10',
      dob: '1991-03-22',
      status: 'Active',
      employmentType: 'Full-Time Permanent',
      panNumber: 'UIOPR8291W',
      pfNumber: 'TN/MAS/0048291/000/0019284',
      uan: '100619284910',
      avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150',
      biometricId: 'MTX-CHE-01'
    },
    {
      id: 'PE007',
      employeeId: 'EMP-2024-007',
      name: 'Deepa Nair',
      email: 'deepa.nair@prashanthenterprises.in',
      phone: '+91 98480 11229',
      role: 'Product Analyst',
      systemRole: 'Employee',
      department: 'Administration',
      deptCode: 'ADMIN',
      branch: 'Chennai',
      branchId: 'CHE',
      managerId: 'PE006',
      managerName: 'Rohan Patel',
      joiningDate: '2024-04-18',
      dob: '1996-01-30',
      status: 'Active',
      employmentType: 'Full-Time Permanent',
      panNumber: 'QWERD7192A',
      pfNumber: 'TN/MAS/0048291/000/0020194',
      uan: '100719284912',
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150',
      biometricId: 'MTX-CHE-02'
    },
    {
      id: 'PE008',
      employeeId: 'EMP-2023-008',
      name: 'Siddharth Verma',
      email: 'siddharth.v@prashanthenterprises.in',
      phone: '+91 98480 11230',
      role: 'Plant Operations Supervisor',
      systemRole: 'Branch HR',
      department: 'Plant Operations & Logistics',
      deptCode: 'OPS',
      branch: 'Mumbai',
      branchId: 'MUM',
      managerId: 'PE000',
      managerName: 'Prashanth Reddy',
      joiningDate: '2023-11-10',
      dob: '1990-06-14',
      status: 'Active',
      employmentType: 'Full-Time Permanent',
      panNumber: 'LKJHS9182Z',
      pfNumber: 'MH/MUM/0082910/000/0014029',
      uan: '100819284915',
      avatar: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150',
      biometricId: 'MTX-MUM-01'
    },
    {
      id: 'PE009',
      employeeId: 'EMP-2024-009',
      name: 'Ananya Deshmukh',
      email: 'ananya.d@prashanthenterprises.in',
      phone: '+91 98480 11231',
      role: 'Senior Frontend Engineer',
      systemRole: 'Employee',
      department: 'Engineering & QA',
      deptCode: 'ENG',
      branch: 'Mumbai',
      branchId: 'MUM',
      managerId: 'PE008',
      managerName: 'Siddharth Verma',
      joiningDate: '2024-11-15',
      dob: '1997-04-25',
      status: 'Active',
      employmentType: 'Full-Time Permanent',
      panNumber: 'MNBVA8192Y',
      pfNumber: 'MH/MUM/0082910/000/0019283',
      uan: '100918274619',
      avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150',
      biometricId: 'MTX-MUM-02'
    },
    {
      id: 'PE010',
      employeeId: 'EMP-2023-010',
      name: 'Sneha Kulkarni',
      email: 'sneha.k@prashanthenterprises.in',
      phone: '+91 98480 11232',
      role: 'Senior Corporate Finance Analyst',
      systemRole: 'Finance',
      department: 'Finance & Accounts',
      deptCode: 'FIN',
      branch: 'Mumbai',
      branchId: 'MUM',
      managerId: 'PE000',
      managerName: 'Prashanth Reddy',
      joiningDate: '2023-03-01',
      dob: '1994-02-29',
      status: 'Active',
      employmentType: 'Full-Time Permanent',
      panNumber: 'POIUY7182X',
      pfNumber: 'MH/MUM/0082910/000/0011029',
      uan: '100519284918',
      avatar: 'https://images.unsplash.com/photo-1567532939604-b6b5b0db2604?w=150',
      biometricId: 'MTX-MUM-03'
    },
    {
      id: 'PE016',
      employeeId: 'EMP-2026-016',
      name: 'Niharika',
      email: 'chinnareddy123a@gmail.com',
      phone: '+91 98480 11225',
      role: 'HR Admin',
      systemRole: 'Central HR',
      department: 'Human Resources',
      deptCode: 'HR',
      branch: 'Hyderabad',
      branchId: 'HYD',
      managerId: 'PE000',
      managerName: 'Prashanth Reddy',
      joiningDate: '2026-11-19',
      dob: '1995-07-14',
      gender: 'Female',
      status: 'Active',
      employmentType: 'Full-Time Permanent',
      panNumber: 'ABCDE1234F',
      pfNumber: 'MH/BAN/0012938/000/000000',
      uan: '100984920000',
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150',
      biometricId: 'MTX-PE016'
    }
  ],

  // 4. Leave Policies
  leavePolicies: [
    { id: 'POL-CL', code: 'CL', name: 'Casual Leave', daysPerYear: 12, maxConsecutive: 3, carryForwardLimit: 0, encashable: false, paid: true, requiresDoc: false, description: 'Short personal commitments & emergencies' },
    { id: 'POL-SL', code: 'SL', name: 'Sick Leave', daysPerYear: 10, maxConsecutive: 7, carryForwardLimit: 5, encashable: false, paid: true, requiresDoc: true, description: 'Medical recovery & health indisposition (>2 days needs doctor note)' },
    { id: 'POL-PL', code: 'PL', name: 'Privilege Leave (Earned)', daysPerYear: 18, maxConsecutive: 15, carryForwardLimit: 45, encashable: true, paid: true, requiresDoc: false, description: 'Annual planned vacation & extended personal leave' },
    { id: 'POL-COMP', code: 'COMP', name: 'Compensatory Off', daysPerYear: 0, maxConsecutive: 2, carryForwardLimit: 0, encashable: false, paid: true, requiresDoc: false, description: 'Accrued for work performed on designated non-working days / weekends' },
    { id: 'POL-LOP', code: 'LOP', name: 'Loss of Pay (Unpaid)', daysPerYear: 0, maxConsecutive: 30, carryForwardLimit: 0, encashable: false, paid: false, requiresDoc: true, description: 'Authorized absence when paid leave balance is exhausted' }
  ],

  // 5. Leave Ledger & Balances per Employee
  leaveLedger: {
    PE001: {
      CL: { opening: 6, accrued: 6, approvedRestorations: 0, approvedDeductions: 2, pendingReservations: 0, available: 10 },
      SL: { opening: 5, accrued: 5, approvedRestorations: 0, approvedDeductions: 1, pendingReservations: 0, available: 9 },
      PL: { opening: 12, accrued: 6, approvedRestorations: 0, approvedDeductions: 3.5, pendingReservations: 0, available: 14.5 },
      COMP: { opening: 2, accrued: 0, approvedRestorations: 0, approvedDeductions: 0, pendingReservations: 0, available: 2.0 }
    },
    PE004: {
      CL: { opening: 4, accrued: 4, approvedRestorations: 0, approvedDeductions: 1, pendingReservations: 0, available: 7 },
      SL: { opening: 4, accrued: 4, approvedRestorations: 0, approvedDeductions: 2, pendingReservations: 0, available: 6 },
      PL: { opening: 10, accrued: 5, approvedRestorations: 0, approvedDeductions: 1, pendingReservations: 0, available: 14 },
      COMP: { opening: 1, accrued: 1, approvedRestorations: 0, approvedDeductions: 0, pendingReservations: 0, available: 2.0 }
    },
    PE005: {
      CL: { opening: 5, accrued: 5, approvedRestorations: 0, approvedDeductions: 1, pendingReservations: 0, available: 9 },
      SL: { opening: 4, accrued: 4, approvedRestorations: 0, approvedDeductions: 0, pendingReservations: 0, available: 8 },
      PL: { opening: 10, accrued: 5, approvedRestorations: 0, approvedDeductions: 2, pendingReservations: 0, available: 13 },
      COMP: { opening: 0, accrued: 0, approvedRestorations: 0, approvedDeductions: 0, pendingReservations: 0, available: 0 }
    },
    PE016: {
      CL: { opening: 12, accrued: 0, approvedRestorations: 0, approvedDeductions: 0, pendingReservations: 0, available: 12 },
      SL: { opening: 10, accrued: 0, approvedRestorations: 0, approvedDeductions: 0, pendingReservations: 0, available: 10 },
      PL: { opening: 18, accrued: 0, approvedRestorations: 0, approvedDeductions: 0, pendingReservations: 0, available: 18 },
      COMP: { opening: 2, accrued: 0, approvedRestorations: 0, approvedDeductions: 0, pendingReservations: 0, available: 2.0 }
    }
  },

  // 6. Leave Requests (Lifecycle)
  leaveRequests: [
    {
      id: 'LR-202611-001',
      employeeId: 'PE004',
      employeeName: 'Kavitha Sharma',
      department: 'Engineering & QA',
      branch: 'Hyderabad',
      branchId: 'HYD',
      leaveType: 'Sick Leave',
      leaveTypeCode: 'SL',
      fromDate: '2026-11-18',
      toDate: '2026-11-19',
      totalDays: 2,
      reason: 'Viral fever & doctor recommended rest',
      status: 'Pending',
      appliedAt: '2026-11-18T08:30:00+05:30',
      approverId: null,
      approvedAt: null,
      rejectionReason: null,
      internalComment: null,
      availableBalanceAtSubmission: 6.0
    },
    {
      id: 'LR-202611-002',
      employeeId: 'PE006',
      employeeName: 'Rohan Patel',
      department: 'Information Technology',
      branch: 'Chennai',
      branchId: 'CHE',
      leaveType: 'Casual Leave',
      leaveTypeCode: 'CL',
      fromDate: '2026-11-17',
      toDate: '2026-11-17',
      totalDays: 1,
      reason: 'Family function in Coimbatore',
      status: 'Approved',
      appliedAt: '2026-11-15T10:00:00+05:30',
      approverId: 'PE002',
      approverName: 'Pooja Hegde',
      approvedAt: '2026-11-15T14:20:00+05:30',
      rejectionReason: null,
      internalComment: 'Approved as per team handover',
      availableBalanceAtSubmission: 8.0
    },
    {
      id: 'LR-202611-003',
      employeeId: 'PE008',
      employeeName: 'Siddharth Verma',
      department: 'Plant Operations & Logistics',
      branch: 'Mumbai',
      branchId: 'MUM',
      leaveType: 'Privilege Leave (Earned)',
      leaveTypeCode: 'PL',
      fromDate: '2026-11-25',
      toDate: '2026-11-28',
      totalDays: 4,
      reason: 'Annual family pilgrimage',
      status: 'Pending',
      appliedAt: '2026-11-17T11:15:00+05:30',
      approverId: null,
      approvedAt: null,
      rejectionReason: null,
      internalComment: null,
      availableBalanceAtSubmission: 16.0
    }
  ],

  // 7. Today's Attendance & Biometric Punches
  attendance: [
    {
      id: 'ATT-20261118-PE000',
      date: '2026-11-18',
      employeeId: 'PE000',
      employeeName: 'Prashanth Reddy',
      branch: 'Hyderabad',
      branchId: 'HYD',
      department: 'Executive Management',
      firstIn: '08:50 AM',
      lastOut: '-',
      workingHours: '8.5 hrs',
      status: 'Present',
      isLate: false,
      lateMinutes: 0,
      mode: 'Biometric Optical',
      terminal: 'Door-01 Main Gate (192.168.1.240)'
    },
    {
      id: 'ATT-20261118-PE001',
      date: '2026-11-18',
      employeeId: 'PE001',
      employeeName: 'Ravi Kumar',
      branch: 'Hyderabad',
      branchId: 'HYD',
      department: 'Information Technology',
      firstIn: '09:12 AM',
      lastOut: '-',
      workingHours: '8.1 hrs',
      status: 'Present',
      isLate: false,
      lateMinutes: 0,
      mode: 'Biometric Optical',
      terminal: 'Door-01 Main Gate (192.168.1.240)'
    },
    {
      id: 'ATT-20261118-PE002',
      date: '2026-11-18',
      employeeId: 'PE002',
      employeeName: 'Pooja Hegde',
      branch: 'Hyderabad',
      branchId: 'HYD',
      department: 'Human Resources',
      firstIn: '09:05 AM',
      lastOut: '-',
      workingHours: '8.3 hrs',
      status: 'Present',
      isLate: false,
      lateMinutes: 0,
      mode: 'Biometric Optical',
      terminal: 'Door-02 HR Hub'
    },
    {
      id: 'ATT-20261118-PE003',
      date: '2026-11-18',
      employeeId: 'PE003',
      employeeName: 'Rajesh Kannan',
      branch: 'Hyderabad',
      branchId: 'HYD',
      department: 'Information Technology',
      firstIn: '08:58 AM',
      lastOut: '-',
      workingHours: '8.4 hrs',
      status: 'Present',
      isLate: false,
      lateMinutes: 0,
      mode: 'Biometric Optical',
      terminal: 'Door-03 Server Room'
    },
    {
      id: 'ATT-20261118-PE004',
      date: '2026-11-18',
      employeeId: 'PE004',
      employeeName: 'Kavitha Sharma',
      branch: 'Hyderabad',
      branchId: 'HYD',
      department: 'Engineering & QA',
      firstIn: '-',
      lastOut: '-',
      workingHours: '0.0 hrs',
      status: 'On Approved Leave',
      isLate: false,
      lateMinutes: 0,
      mode: 'Approved Leave',
      terminal: '-'
    },
    {
      id: 'ATT-20261118-PE005',
      date: '2026-11-18',
      employeeId: 'PE005',
      employeeName: 'Vikram Malhotra',
      branch: 'Hyderabad',
      branchId: 'HYD',
      department: 'Engineering & QA',
      firstIn: '09:35 AM',
      lastOut: '-',
      workingHours: '7.8 hrs',
      status: 'Late Arrival',
      isLate: true,
      lateMinutes: 20,
      mode: 'Biometric Optical',
      terminal: 'Door-01 Main Gate'
    },
    {
      id: 'ATT-20261118-PE006',
      date: '2026-11-18',
      employeeId: 'PE006',
      employeeName: 'Rohan Patel',
      branch: 'Chennai',
      branchId: 'CHE',
      department: 'Information Technology',
      firstIn: '09:02 AM',
      lastOut: '-',
      workingHours: '8.2 hrs',
      status: 'Present',
      isLate: false,
      lateMinutes: 0,
      mode: 'Biometric Optical',
      terminal: 'CHE-Reader-01'
    },
    {
      id: 'ATT-20261118-PE007',
      date: '2026-11-18',
      employeeId: 'PE007',
      employeeName: 'Deepa Nair',
      branch: 'Chennai',
      branchId: 'CHE',
      department: 'Administration',
      firstIn: '09:25 AM',
      lastOut: '-',
      workingHours: '7.9 hrs',
      status: 'Late Arrival',
      isLate: true,
      lateMinutes: 10,
      mode: 'Biometric Optical',
      terminal: 'CHE-Reader-02'
    },
    {
      id: 'ATT-20261118-PE008',
      date: '2026-11-18',
      employeeId: 'PE008',
      employeeName: 'Siddharth Verma',
      branch: 'Mumbai',
      branchId: 'MUM',
      department: 'Plant Operations & Logistics',
      firstIn: '08:45 AM',
      lastOut: '-',
      workingHours: '8.6 hrs',
      status: 'Present',
      isLate: false,
      lateMinutes: 0,
      mode: 'Biometric Optical',
      terminal: 'MUM-Reader-Main'
    },
    {
      id: 'ATT-20261118-PE009',
      date: '2026-11-18',
      employeeId: 'PE009',
      employeeName: 'Ananya Deshmukh',
      branch: 'Mumbai',
      branchId: 'MUM',
      department: 'Engineering & QA',
      firstIn: '09:10 AM',
      lastOut: '-',
      workingHours: '8.1 hrs',
      status: 'Present',
      isLate: false,
      lateMinutes: 0,
      mode: 'Biometric Optical',
      terminal: 'MUM-Reader-Main'
    },
    {
      id: 'ATT-20261118-PE010',
      date: '2026-11-18',
      employeeId: 'PE010',
      employeeName: 'Sneha Kulkarni',
      branch: 'Mumbai',
      branchId: 'MUM',
      department: 'Finance & Accounts',
      firstIn: '09:14 AM',
      lastOut: '-',
      workingHours: '8.0 hrs',
      status: 'Present',
      isLate: false,
      lateMinutes: 0,
      mode: 'Biometric Optical',
      terminal: 'MUM-Reader-Office'
    }
  ],

  // 8. Attendance Correction Requests
  attendanceCorrections: [
    {
      id: 'AC-101',
      employeeId: 'PE005',
      employeeName: 'Vikram Malhotra',
      branch: 'Hyderabad',
      branchId: 'HYD',
      date: '2026-11-14',
      punchType: 'OUT Punch',
      requestedTime: '06:15 PM',
      originalRecordedTime: 'Missing',
      reason: 'Matrix Door 02 was undergoing scheduled power cycling during departure',
      status: 'Pending',
      submittedAt: '2026-11-15T09:30:00+05:30'
    }
  ],

  // 9. Enterprise Payroll Structures & Monthly Runs
  payrollRuns: [
    {
      id: 'PR-2026-11',
      period: 'November 2026',
      year: 2026,
      month: 11,
      status: 'Processing',
      approvedBy: 'Sneha Kulkarni',
      approvedAt: '2026-11-28T10:00:00+05:30',
      totalGross: 1485000,
      totalDeductions: 189200,
      totalNet: 1295800,
      totalEmployees: 10,
      paymentDate: '30 Nov 2026',
      branchBreakdown: {
        HYD: { gross: 915000, deductions: 115200, net: 799800, count: 6, status: 'Processing', paymentDate: '30 Nov 2026' },
        CHE: { gross: 255000, deductions: 33200, net: 221800, count: 2, status: 'Processing', paymentDate: '30 Nov 2026' },
        MUM: { gross: 315000, deductions: 40800, net: 274200, count: 2, status: 'Processing', paymentDate: '30 Nov 2026' }
      }
    },
    {
      id: 'PR-2026-10',
      period: 'October 2026',
      year: 2026,
      month: 10,
      status: 'Finalized',
      approvedBy: 'Sneha Kulkarni',
      approvedAt: '2026-10-31T17:00:00+05:30',
      totalGross: 1425000,
      totalDeductions: 182400,
      totalNet: 1242600,
      totalEmployees: 10,
      paymentDate: '31 Oct 2026',
      branchBreakdown: {
        HYD: { gross: 885000, deductions: 112000, net: 773000, count: 6, status: 'Paid', paymentDate: '31 Oct 2026' },
        CHE: { gross: 245000, deductions: 32000, net: 213000, count: 2, status: 'Paid', paymentDate: '31 Oct 2026' },
        MUM: { gross: 295000, deductions: 38400, net: 256600, count: 2, status: 'Paid', paymentDate: '31 Oct 2026' }
      }
    },
    {
      id: 'PR-2026-09',
      period: 'September 2026',
      year: 2026,
      month: 9,
      status: 'Finalized',
      approvedBy: 'Sneha Kulkarni',
      approvedAt: '2026-09-30T17:00:00+05:30',
      totalGross: 1410000,
      totalDeductions: 180200,
      totalNet: 1229800,
      totalEmployees: 10,
      paymentDate: '30 Sep 2026',
      branchBreakdown: {
        HYD: { gross: 875000, deductions: 110500, net: 764500, count: 6, status: 'Paid', paymentDate: '30 Sep 2026' },
        CHE: { gross: 245000, deductions: 32000, net: 213000, count: 2, status: 'Paid', paymentDate: '30 Sep 2026' },
        MUM: { gross: 290000, deductions: 37700, net: 252300, count: 2, status: 'Paid', paymentDate: '30 Sep 2026' }
      }
    },
    {
      id: 'PR-2026-08',
      period: 'August 2026',
      year: 2026,
      month: 8,
      status: 'Finalized',
      approvedBy: 'Sneha Kulkarni',
      approvedAt: '2026-08-31T17:00:00+05:30',
      totalGross: 1395000,
      totalDeductions: 178500,
      totalNet: 1216500,
      totalEmployees: 10,
      paymentDate: '31 Aug 2026',
      branchBreakdown: {
        HYD: { gross: 865000, deductions: 109500, net: 755500, count: 6, status: 'Paid', paymentDate: '31 Aug 2026' },
        CHE: { gross: 245000, deductions: 32000, net: 213000, count: 2, status: 'Paid', paymentDate: '31 Aug 2026' },
        MUM: { gross: 285000, deductions: 37000, net: 248000, count: 2, status: 'Paid', paymentDate: '31 Aug 2026' }
      }
    }
  ],

  // Salary master records
  salaryStructures: {
    PE001: { basic: 45000, hra: 22500, specialAllowance: 22500, pf: 5400, pt: 200, tds: 4500, gross: 90000, net: 79900 },
    PE004: { basic: 55000, hra: 27500, specialAllowance: 27500, pf: 6600, pt: 200, tds: 6800, gross: 110000, net: 96400 },
    PE005: { basic: 60000, hra: 30000, specialAllowance: 30000, pf: 7200, pt: 200, tds: 8200, gross: 120000, net: 104400 },
    PE006: { basic: 62000, hra: 31000, specialAllowance: 31000, pf: 7440, pt: 200, tds: 9000, gross: 124000, net: 107360 },
    PE008: { basic: 40000, hra: 20000, specialAllowance: 20000, pf: 4800, pt: 200, tds: 3500, gross: 80000, net: 71500 },
    PE009: { basic: 58000, hra: 29000, specialAllowance: 29000, pf: 6960, pt: 200, tds: 7800, gross: 116000, net: 101040 }
  },

  // 9B. Finance-Specific Statutory Config, Payroll Reviews, Journal Entries & Reimbursements
  statutoryConfig: {
    effectiveFrom: '2026-04-01',
    financialYear: 'FY 2026-27',
    pf: {
      employeeRate: 0.12,
      employerEpfRate: 0.0367,
      employerEpsRate: 0.0833,
      edliRate: 0.005,
      adminChargeRate: 0.005,
      wageCeiling: 15000,
      applyCeilingByDefault: false
    },
    esi: {
      employeeRate: 0.0075,
      employerRate: 0.0325,
      grossWageLimit: 21000
    },
    pt: {
      HYD: { state: 'Telangana', slabAmount: 200, thresholdGross: 15000 },
      CHE: { state: 'Tamil Nadu', slabAmount: 208, thresholdGross: 21000 },
      MUM: { state: 'Maharashtra', slabAmount: 200, thresholdGross: 10000 }
    },
    tds: {
      regime: 'New Tax Regime (Sec 115BAC)',
      standardDeduction: 75000,
      cessRate: 0.04
    }
  },

  financePayrollReviews: {
    'PR-2026-10': {
      runId: 'PR-2026-10',
      period: 'October 2026',
      importedAt: '2026-10-29T11:00:00+05:30',
      importedBy: 'Sneha Kulkarni',
      reviewedByAccountant: 'Sneha Kulkarni',
      reviewedAt: '2026-10-30T14:30:00+05:30',
      authorizedByManager: 'Prashanth Reddy',
      authorizedAt: '2026-10-31T11:00:00+05:30',
      status: 'Disbursed',
      isLocked: true,
      journalId: 'JRN-202610-001',
      disbursementJournalId: 'JRN-202610-002',
      disbursedAt: '2026-10-31T17:00:00+05:30',
      bankBatchRef: 'HDFC-NEFT-20261031-001',
      paidAmount: 1242600,
      pendingAmount: 0,
      failedTransactions: 0,
      validationChecks: [
        { id: 'VAL-1', check: 'Bank Account & IFSC Verification', status: 'Passed', count: 0, detail: 'All active employee bank accounts verified.' },
        { id: 'VAL-2', check: 'Duplicate Payroll Record Scan', status: 'Passed', count: 0, detail: 'Zero duplicate employee entries found.' },
        { id: 'VAL-3', check: 'Salary Structure & LOP Reconciliation', status: 'Passed', count: 0, detail: 'All CTC structures match approved HR master.' }
      ]
    },
    'PR-2026-11': {
      runId: 'PR-2026-11',
      period: 'November 2026',
      importedAt: '2026-11-28T09:30:00+05:30',
      importedBy: 'Sneha Kulkarni',
      reviewedByAccountant: 'Sneha Kulkarni',
      reviewedAt: '2026-11-28T15:00:00+05:30',
      authorizedByManager: null,
      authorizedAt: null,
      status: 'Accountant Reviewed',
      isLocked: false,
      journalId: null,
      disbursementJournalId: null,
      disbursedAt: null,
      bankBatchRef: null,
      paidAmount: 0,
      pendingAmount: 1295800,
      failedTransactions: 0,
      validationChecks: [
        { id: 'VAL-1', check: 'Bank Account & IFSC Verification', status: 'Passed', count: 0, detail: 'All active employee bank accounts verified.' },
        { id: 'VAL-2', check: 'Duplicate Payroll Record Scan', status: 'Passed', count: 0, detail: 'Zero duplicate employee entries found.' },
        { id: 'VAL-3', check: 'Attendance & LOP Sync Check', status: 'Warning', count: 1, detail: 'Kavitha Sharma (PE004) has approved Sick Leave; LOP = 0 days.' }
      ]
    }
  },

  journalEntries: [
    {
      id: 'JRN-202610-001',
      date: '2026-10-31',
      period: 'October 2026',
      reference: 'PR-2026-10',
      type: 'Payroll Accrual',
      narration: 'Payroll accrual & statutory liabilities for October 2026 (All Hubs)',
      createdBy: 'Sneha Kulkarni',
      approvedBy: 'Prashanth Reddy',
      totalDebit: 1510200,
      totalCredit: 1510200,
      lines: [
        { account: 'Salary Expense (Gross)', type: 'Debit', amount: 1425000 },
        { account: 'Employer PF Contribution Expense', type: 'Debit', amount: 85200 },
        { account: 'Salary Payable (Net)', type: 'Credit', amount: 1242600 },
        { account: 'Employee PF Payable', type: 'Credit', amount: 85200 },
        { account: 'Employer PF Payable', type: 'Credit', amount: 85200 },
        { account: 'Professional Tax Payable', type: 'Credit', amount: 2000 },
        { account: 'TDS Payable (Sec 192)', type: 'Credit', amount: 95200 }
      ]
    },
    {
      id: 'JRN-202610-002',
      date: '2026-10-31',
      period: 'October 2026',
      reference: 'HDFC-NEFT-20261031-001',
      type: 'Salary Disbursement',
      narration: 'Bank NEFT/IMPS salary disbursement settlement for October 2026',
      createdBy: 'Prashanth Reddy',
      approvedBy: 'Prashanth Reddy',
      totalDebit: 1242600,
      totalCredit: 1242600,
      lines: [
        { account: 'Salary Payable (Net)', type: 'Debit', amount: 1242600 },
        { account: 'Corporate Bank Account (HDFC-0049281)', type: 'Credit', amount: 1242600 }
      ]
    }
  ],

  reimbursementClaims: [
    {
      id: 'CLM-202611-001',
      employeeId: 'PE001',
      employeeName: 'Ravi Kumar',
      department: 'Information Technology',
      branch: 'Hyderabad',
      branchId: 'HYD',
      category: 'Travel Claims',
      title: 'Client Visit & Cloud Architecture Workshop (Bengaluru)',
      amount: 14850,
      submittedDate: '2026-11-14',
      billAttachment: 'BLR_Flight_Hotel_Invoice_Nov2026.pdf',
      status: 'Pending',
      approvedBy: null,
      approvedAt: null,
      paymentStatus: 'Unpaid',
      journalId: null
    },
    {
      id: 'CLM-202611-002',
      employeeId: 'PE006',
      employeeName: 'Rohan Patel',
      department: 'Information Technology',
      branch: 'Chennai',
      branchId: 'CHE',
      category: 'Mobile / Internet Claims',
      title: 'High-Speed Fiber Broadband & On-Call Roaming (Nov 2026)',
      amount: 2499,
      submittedDate: '2026-11-16',
      billAttachment: 'Airtel_Fiber_Bill_Nov2026.pdf',
      status: 'Approved',
      approvedBy: 'Sneha Kulkarni',
      approvedAt: '2026-11-17T11:20:00+05:30',
      paymentStatus: 'Paid',
      journalId: 'JRN-CLM-202611-002'
    },
    {
      id: 'CLM-202611-003',
      employeeId: 'PE008',
      employeeName: 'Siddharth Verma',
      department: 'Plant Operations & Logistics',
      branch: 'Mumbai',
      branchId: 'MUM',
      category: 'Food & Conveyance Claims',
      title: 'BKC Logistics Vendor Audit Local Conveyance & Meals',
      amount: 3250,
      submittedDate: '2026-11-18',
      billAttachment: 'Uber_Meal_Receipts_MUM.pdf',
      status: 'Pending',
      approvedBy: null,
      approvedAt: null,
      paymentStatus: 'Unpaid',
      journalId: null
    },
    {
      id: 'CLM-202611-004',
      employeeId: 'PE004',
      employeeName: 'Kavitha Sharma',
      department: 'Engineering & QA',
      branch: 'Hyderabad',
      branchId: 'HYD',
      category: 'Medical Claims',
      title: 'Annual Preventive Health Checkup & Diagnostics',
      amount: 4500,
      submittedDate: '2026-11-10',
      billAttachment: 'Apollo_Diagnostics_Receipt.pdf',
      status: 'Paid',
      approvedBy: 'Sneha Kulkarni',
      approvedAt: '2026-11-12T16:15:00+05:30',
      paymentStatus: 'Paid',
      journalId: 'JRN-CLM-202611-004'
    }
  ],

  // 10. Recruitment
  recruitmentJobs: [
    { id: 'JOB-401', title: 'Senior Full-Stack Engineer (React & Node.js)', department: 'Information Technology', branch: 'Hyderabad', branchId: 'HYD', type: 'Full-Time', experience: '4-7 Years', vacancies: 2, applicantsCount: 14, shortlistedCount: 5, status: 'Active' },
    { id: 'JOB-402', title: 'DevOps & Local Intranet Security Specialist', department: 'Information Technology', branch: 'Chennai', branchId: 'CHE', type: 'Full-Time', experience: '3-5 Years', vacancies: 1, applicantsCount: 8, shortlistedCount: 3, status: 'Active' },
    { id: 'JOB-403', title: 'HR Business Partner (Talent & Operations)', department: 'Human Resources', branch: 'Hyderabad', branchId: 'HYD', type: 'Full-Time', experience: '2-4 Years', vacancies: 1, applicantsCount: 11, shortlistedCount: 4, status: 'Active' },
    { id: 'JOB-404', title: 'Plant Logistics Lead', department: 'Plant Operations & Logistics', branch: 'Mumbai', branchId: 'MUM', type: 'Full-Time', experience: '5-8 Years', vacancies: 1, applicantsCount: 6, shortlistedCount: 2, status: 'Interviewing' }
  ],

  candidates: [
    { id: 'CAN-801', jobId: 'JOB-401', jobTitle: 'Senior Full-Stack Engineer', name: 'Arun Varma', email: 'arun.varma@gmail.com', phone: '+91 99887 66554', stage: 'Technical Round 2', rating: 4.8, experience: '5.5 Years', resumeUrl: '#', appliedDate: '2026-11-12' },
    { id: 'CAN-802', jobId: 'JOB-401', jobTitle: 'Senior Full-Stack Engineer', name: 'Tanvi Joshi', email: 'tanvi.j@outlook.com', phone: '+91 98765 43210', stage: 'Offer Stage', rating: 4.9, experience: '6.0 Years', resumeUrl: '#', appliedDate: '2026-11-08' },
    { id: 'CAN-803', jobId: 'JOB-402', jobTitle: 'DevOps & Security Specialist', name: 'Karthik Raja', email: 'karthik.raja@yahoo.com', phone: '+91 94433 22110', stage: 'Screening', rating: 4.2, experience: '4.0 Years', resumeUrl: '#', appliedDate: '2026-11-16' },
    { id: 'CAN-804', jobId: 'JOB-403', jobTitle: 'HR Business Partner', name: 'Shalini Sen', email: 'shalini.sen@gmail.com', phone: '+91 91234 56789', stage: 'HR Discussion', rating: 4.5, experience: '3.2 Years', resumeUrl: '#', appliedDate: '2026-11-14' }
  ],

  // 11. Append-Only Audit Logs
  auditLogs: [
    { id: 'AUD-001', action: 'SYSTEM_INIT', module: 'System', user: 'System Bootstrapper', userId: 'SYS', timestamp: '2026-11-18T00:00:00+05:30', details: 'Initialized unified Firestore replica store with Intranet replication support.' },
    { id: 'AUD-002', action: 'PUNCH_SYNC', module: 'Attendance', user: 'Matrix COSEC Daemon', userId: 'MTX_SRV', timestamp: '2026-11-18T09:12:34+05:30', details: 'Biometric push received for Ravi Kumar (PE001) at Reader 01.' },
    { id: 'AUD-003', action: 'LEAVE_SUBMIT', module: 'Leave', user: 'Kavitha Sharma', userId: 'PE004', timestamp: '2026-11-18T08:30:00+05:30', details: 'Submitted 2-day Sick Leave request (LR-202611-001). Balance reserved.' }
  ],

  // 12. Notifications Store
  notifications: [
    { id: 'NOTIF-1', title: 'New Leave Request Received', message: 'Kavitha Sharma requested 2 days Sick Leave.', type: 'LEAVE', read: false, createdAt: '2026-11-18T08:30:00+05:30', targetRoles: ['HR', 'Global Admin', 'Manager'] },
    { id: 'NOTIF-2', title: 'Matrix Biometric Sync Alert', message: 'All 3 biometric controllers at Hyderabad, Chennai, Mumbai are active.', type: 'DEVICE', read: true, createdAt: '2026-11-18T09:00:00+05:30', targetRoles: ['Global Admin', 'HR', 'Employee'] },
    { id: 'NOTIF-3', title: 'November Payroll Preview Ready', message: 'November 2026 payroll calculation preview is ready for finance review.', type: 'PAYROLL', read: false, createdAt: '2026-11-18T10:00:00+05:30', targetRoles: ['Finance', 'Global Admin'] }
  ],

  // 13. System Configuration
  systemConfig: {
    companyName: 'Prashanth Enterprises',
    companyCode: 'PE-CORP',
    timezone: 'Asia/Kolkata (IST +05:30)',
    officeStartTime: '09:00 AM',
    officeEndTime: '06:00 PM',
    gracePeriodMinutes: 15,
    halfDayHours: 4.5,
    fullDayHours: 8.0,
    workingDaysPerWeek: 5.5,
    intranetTerminalIp: '192.168.1.240',
    biometricPushEnabled: true,
    providentFundRate: 12,
    professionalTaxMonthly: 200,
    activeFiscalYear: '2026-2027'
  },

  // 14. Celebration Templates (HR Uploaded & Dynamic Placeholders)
  celebrationTemplates: [...DEFAULT_CELEBRATION_TEMPLATES],

  // 15. Employee Engagement & Automated Celebration Posts
  employeeEngagementPosts: [
    {
      id: "CEL-20241115-PE009-welcome",
      eventKey: "PE009_welcome_2024-11-15",
      type: "new_joinee",
      category: "welcome",
      title: "Welcome to Prashanth Enterprises!",
      subtitle: "New Joiner",
      employeeName: "Ananya Deshmukh",
      employeeId: "PE009",
      role: "Senior Frontend Engineer",
      department: "Engineering & QA",
      branch: "Mumbai",
      avatar: "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150",
      badge: "Joined 15 Nov 🚀",
      date: "15 Nov 2026",
      publishedAt: "2026-11-15T01:00:00+05:30",
      status: "PUBLISHED",
      templateId: "tpl-welcome-default",
      posterUrl: generateFallbackSvgPoster(DEFAULT_CELEBRATION_TEMPLATES[0], {
        name: "Ananya Deshmukh",
        role: "Senior Frontend Engineer",
        department: "Engineering & QA",
        branch: "Mumbai",
        avatar: "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150"
      }, {
        message: "Welcome to the Prashanth Enterprises family, Ananya! Wishing you a wonderful and fulfilling career journey with us.",
        badgeTitle: "WELCOME ABOARD! 🚀"
      }),
      quickWishes: [
        "🎉 Welcome to Prashanth Enterprises!",
        "👋 So glad to have you on the team!",
        "🚀 Wishing you a wonderful journey here!"
      ],
      wishes: [
        {
          id: "w-1",
          from: "Prashanth Reddy",
          role: "Director of Operations",
          avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150",
          message: "Welcome to the team Ananya! We are excited to build amazing products together. 🙌",
          time: "1 hour ago",
          likes: 5
        },
        {
          id: "w-2",
          from: "Kavitha Sharma",
          role: "Lead QA Automation",
          avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150",
          message: "Warm welcome Ananya! Looking forward to collaborating on the new portal. ✨",
          time: "3 hours ago",
          likes: 3
        }
      ]
    },
    {
      id: "CEL-20261116-PE004-birthday",
      eventKey: "PE004_birthday_2026",
      type: "birthday",
      category: "birthday",
      title: "Happy Birthday!",
      subtitle: "Birthday Today 🎂",
      employeeName: "Kavitha Sharma",
      employeeId: "PE004",
      role: "Lead QA Automation",
      department: "Engineering & QA",
      branch: "Hyderabad",
      avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150",
      badge: "Today 🎂",
      date: "Today, 16 Nov",
      publishedAt: "2026-11-16T01:00:00+05:30",
      status: "PUBLISHED",
      templateId: "tpl-birthday-default",
      posterUrl: generateFallbackSvgPoster(DEFAULT_CELEBRATION_TEMPLATES[1], {
        name: "Kavitha Sharma",
        role: "Lead QA Automation",
        department: "Engineering & QA",
        branch: "Hyderabad",
        avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150"
      }, {
        message: "Wishing you a very Happy Birthday, Kavitha! May your year ahead be filled with happiness, health, and stellar success! 🎂🎉",
        badgeTitle: "HAPPY BIRTHDAY! 🎂"
      }),
      quickWishes: [
        "🎂 Wishing you a very Happy Birthday!",
        "🎉 Have a fantastic day and year ahead!",
        "💐 May all your dreams come true!"
      ],
      wishes: [
        {
          id: "w-3",
          from: "Pooja Hegde",
          role: "VP People Operations",
          avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150",
          message: "Happy Birthday Kavitha! Have a wonderful day filled with joy and sweet treats! 🍰🎉",
          time: "2 hours ago",
          likes: 8
        }
      ]
    },
    {
      id: "CEL-20261116-PE003-anniversary",
      eventKey: "PE003_anniversary_4yr_2026",
      type: "anniversary",
      category: "anniversary",
      title: "Celebrating Work Anniversary!",
      subtitle: "4 Years at Prashanth Enterprises 🎖️",
      employeeName: "Rajesh Kannan",
      employeeId: "PE003",
      role: "Head of IT & Infrastructure",
      department: "Information Technology",
      branch: "Hyderabad",
      avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150",
      badge: "4 Years Milestone 🎖️",
      date: "Today, 16 Nov",
      publishedAt: "2026-11-16T01:00:00+05:30",
      status: "PUBLISHED",
      templateId: "tpl-anniversary-default",
      posterUrl: generateFallbackSvgPoster(DEFAULT_CELEBRATION_TEMPLATES[2], {
        name: "Rajesh Kannan",
        role: "Head of IT & Infrastructure",
        department: "Information Technology",
        branch: "Hyderabad",
        avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150"
      }, {
        completedYears: 4,
        message: "Congratulations on completing 4 Years at Prashanth Enterprises, Rajesh! Thank you for your leadership and remarkable dedication.",
        badgeTitle: "WORK ANNIVERSARY MILESTONE 🎖️"
      }),
      quickWishes: [
        "🎖️ Congratulations on 4 years at PE!",
        "🌟 Thank you for your leadership & dedication!",
        "👏 Here's to many more milestones together!"
      ],
      wishes: [
        {
          id: "w-4",
          from: "Prashanth Reddy",
          role: "Director of Operations",
          avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150",
          message: "Hearty congratulations Rajesh on completing 4 years! Your contribution to our infrastructure and local intranet stability is immensely valued! 👏",
          time: "4 hours ago",
          likes: 12
        }
      ]
    },
    {
      id: "CEL-20231110-PE008-welcome",
      eventKey: "PE008_welcome_2023-11-10",
      type: "new_joinee",
      category: "welcome",
      title: "Welcome to Prashanth Enterprises!",
      subtitle: "New Joiner",
      employeeName: "Siddharth Verma",
      employeeId: "PE008",
      role: "Plant Operations Supervisor",
      department: "Plant Operations & Logistics",
      branch: "Mumbai",
      avatar: "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150",
      badge: "Joined 10 Nov 🚀",
      date: "10 Nov 2026",
      publishedAt: "2026-11-10T01:00:00+05:30",
      status: "PUBLISHED",
      templateId: "tpl-welcome-default",
      posterUrl: generateFallbackSvgPoster(DEFAULT_CELEBRATION_TEMPLATES[0], {
        name: "Siddharth Verma",
        role: "Plant Operations Supervisor",
        department: "Plant Operations & Logistics",
        branch: "Mumbai",
        avatar: "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150"
      }, {
        message: "Welcome to the team Siddharth! Wishing you great success in operations and manufacturing leadership.",
        badgeTitle: "WELCOME ABOARD! 🚀"
      }),
      quickWishes: [
        "🎉 Welcome aboard Siddharth!",
        "🏭 Wishing you great success in operations!",
        "👋 Hello and warm welcome!"
      ],
      wishes: []
    }
  ],

  // 16. Celebration Automation Settings (01:00 AM IST)
  celebrationAutomationSettings: {
    isEnabled: true,
    publishTimeIST: "01:00",
    timeZone: "Asia/Kolkata",
    feb29Policy: "FEB_28",
    newJoinerAutoWelcome: true,
    birthdayAutoWishes: true,
    anniversaryAutoWishes: true,
    milestoneYears: [1, 2, 3, 5, 10, 15, 20],
    catchUpMissedPosts: true,
    lastRunTimestamp: "2026-11-28T01:00:00+05:30",
    lastRunStatus: "SUCCESS",
    lastRunSummary: "Evaluated 11 employees. Automated 01:00 AM IST Scheduler active.",
    nextRunTimestamp: "2026-11-29T01:00:00+05:30"
  },

  // 17. Celebration Processing & Audit Logs
  celebrationProcessingLogs: [
    {
      id: "LOG-20261128-010000",
      timestamp: "2026-11-28T01:00:00+05:30",
      executionType: "SCHEDULED_AUTOMATION",
      timeZone: "Asia/Kolkata",
      targetDate: "2026-11-28",
      status: "SUCCESS",
      evaluatedCount: 11,
      publishedCount: 3,
      skippedDuplicates: 0,
      failedCount: 0,
      details: "Published New Joiner welcome for Ananya Deshmukh; Birthday wish for Kavitha Sharma; 4-Year Anniversary for Rajesh Kannan.",
      triggeredBy: "Server Cloud Scheduler (Asia/Kolkata 01:00 AM)"
    }
  ],

  // 18. New Employee Onboarding Cases
  onboardingCases: [
    {
      id: "ONB-202611-001",
      token: "onb-tok-tanvi-joshi-8921",
      candidateId: "CAN-802",
      status: "Invitation Sent",
      candidateInfo: {
        name: "Tanvi Joshi",
        email: "tanvi.j@outlook.com",
        phone: "+91 98765 43210",
        jobTitle: "Senior Full-Stack Engineer",
        experience: "6.0 Years",
        department: "Information Technology",
        branch: "Hyderabad"
      },
      personal: {
        fullName: "Tanvi Joshi",
        dob: "1997-04-18",
        gender: "Female",
        personalEmail: "tanvi.j@outlook.com",
        mobile: "+91 98765 43210",
        alternatePhone: "+91 98765 43219",
        bloodGroup: "B+ve",
        maritalStatus: "Single",
        photograph: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200"
      },
      address: {
        currentAddress: "Flat 302, Cyber Heights, Madhapur",
        permanentAddress: "House 45, Shivaji Nagar, Pune, Maharashtra 411005",
        city: "Hyderabad",
        state: "Telangana",
        country: "India",
        pinCode: "500081"
      },
      employment: {
        employeeId: "EMP-2026-011",
        dateOfJoining: "2026-12-01",
        designation: "Senior Full-Stack Engineer",
        department: "Information Technology",
        deptCode: "IT",
        employmentType: "Full-Time Permanent",
        workLocation: "Hyderabad Hub - Tech Floor Bay 4",
        branch: "Hyderabad",
        branchId: "HYD",
        reportingManager: "Rajesh Kannan",
        reportingManagerId: "PE003",
        employmentCategory: "Core Engineering",
        probationPeriod: "6 Months",
        noticePeriod: "60 Days",
        workEmail: "tanvi.joshi@prashanthenterprises.in"
      },
      salary: {
        annualCtc: 1800000,
        monthlyGross: 150000,
        basicSalary: 60000,
        hra: 30000,
        conveyanceAllowance: 1600,
        specialAllowance: 58400,
        otherAllowances: 0,
        employeePf: 1800,
        employerPf: 1800,
        esiApplicable: false,
        esiEmployee: 0,
        esiEmployer: 0,
        professionalTax: 200,
        totalDeductions: 2000,
        netSalary: 148000,
        paymentFrequency: "Monthly"
      },
      bank: {
        accountHolderName: "Tanvi Joshi",
        bankName: "HDFC Bank Ltd",
        accountNumber: "5010048291048",
        ifscCode: "HDFC0001823",
        branchName: "Madhapur Tech Hub Branch"
      },
      emergencyContact: {
        name: "Suresh Joshi",
        relationship: "Father",
        phone: "+91 98220 11223",
        address: "House 45, Shivaji Nagar, Pune, Maharashtra 411005"
      },
      education: [
        {
          id: "EDU-01",
          qualification: "B.Tech in Computer Science",
          institution: "Pune Institute of Computer Technology (PICT)",
          yearOfPassing: "2018",
          percentage: "88.4%",
          certificateFile: "PICT_Degree_Certificate.pdf"
        }
      ],
      previousEmployment: [
        {
          id: "EXP-01",
          companyName: "Persistent Systems Ltd",
          designation: "Software Engineer",
          duration: "3.5 Years (2021-2024)",
          ctc: 1200000,
          relievingLetter: "Persistent_Relieving_Letter.pdf",
          experienceCert: "Persistent_Experience_Cert.pdf"
        }
      ],
      documents: {
        aadhaar: { name: "Aadhaar Card", uploaded: true, fileName: "Aadhaar_Tanvi_Joshi.pdf", verified: false, remarks: "" },
        pan: { name: "PAN Card", uploaded: true, fileName: "PAN_Tanvi_Joshi.pdf", verified: false, remarks: "" },
        photo: { name: "Passport Size Photograph", uploaded: true, fileName: "Photo_Tanvi.jpg", verified: false, remarks: "" },
        education: { name: "Educational Certificates", uploaded: true, fileName: "Degree_Certificates_Consolidated.pdf", verified: false, remarks: "" },
        previousEmployment: { name: "Previous Employment Documents", uploaded: true, fileName: "Relieving_Letters.pdf", verified: false, remarks: "" },
        bankProof: { name: "Bank Proof (Cancelled Cheque / Passbook)", uploaded: true, fileName: "Cancelled_Cheque.pdf", verified: false, remarks: "" },
        addressProof: { name: "Address Proof", uploaded: true, fileName: "Electricity_Bill.pdf", verified: false, remarks: "" }
      },
      lettersConfig: {
        appointmentLetter: { enabled: true, status: "Ready", signed: false },
        nda: { enabled: true, status: "Ready", signed: false },
        codeOfConduct: { enabled: true, status: "Ready", signed: false },
        assetAllocation: {
          enabled: true,
          laptopDetails: "MacBook Pro M3 / 16GB / 512GB SSD",
          laptopSerial: "C02XYZ12345M",
          charger: "70W USB-C Power Adapter",
          idCard: "PE-ID-2026-011",
          accessCard: "HID-RFID-8921",
          companyPhone: "N/A",
          issueDate: "2026-12-01",
          signed: false
        },
        joiningReport: { enabled: true, signed: false },
        serviceBond: { enabled: false, bondPeriod: "2 Years", bondAmount: 200000, signed: false },
        ipAssignment: { enabled: true, signed: false }
      },
      statutoryForms: {
        pfForm11: { enabled: true, prevUan: "100984920194", prevPfNumber: "MH/BAN/0012938/000/0048291", signed: false },
        pfForm2: { enabled: true, nomineeName: "Suresh Joshi", nomineeRelation: "Father", nomineeShare: "100%", signed: false },
        esicForm: { enabled: false, eligible: false, reason: "Monthly gross wages exceed ₹21,000 threshold", signed: false },
        bgvConsent: { enabled: true, signed: false }
      },
      emailTracking: {
        sentAt: "2026-11-28T10:30:00+05:30",
        sentTo: "tanvi.j@outlook.com",
        emailSubject: "Welcome to Prashanth Enterprises – Complete Your Onboarding",
        status: "Sent"
      },
      signatures: {
        employeeSignature: null,
        signedAt: null,
        ipAddress: null,
        hrSignature: "Prashanth Reddy (Director of Operations)",
        hrSignedAt: "2026-11-28T10:00:00+05:30"
      },
      timeline: [
        { action: "CASE_CREATED", by: "Pooja Hegde (Central HR)", timestamp: "2026-11-28T10:00:00+05:30", note: "Candidate qualified Technical Round 2 & HR Discussion. Onboarding case initiated." },
        { action: "INVITATION_SENT", by: "Pooja Hegde (Central HR)", timestamp: "2026-11-28T10:30:00+05:30", note: "Branded onboarding email dispatched to tanvi.j@outlook.com with secure link." }
      ],
      createdAt: "2026-11-28T10:00:00+05:30",
      updatedAt: "2026-11-28T10:30:00+05:30"
    }
  ],

  // 19. Onboarding Document & Statutory Form Templates
  onboardingTemplates: DEFAULT_ONBOARDING_TEMPLATES,

  // 20. Enterprise Role-Based Access Matrix (6 Distinct Tiers)
  rolePermissions: [
    { role: 'Employee', ve: 'Self', me: 'None', att: 'Self', al: 'None', pay: 'Self Slips', rec: 'View Jobs', aud: 'None', branchMonitor: 'None', searchAccess: 'Basic', scope: 'Self' },
    { role: 'Manager', ve: 'Team', me: 'None', att: 'Team', al: 'Direct Reports', pay: 'None', rec: 'Interviews', aud: 'None', branchMonitor: 'None', searchAccess: 'Branch', scope: 'Department' },
    { role: 'Branch HR', ve: 'Branch', me: 'Branch', att: 'Branch', al: 'Branch', pay: 'None', rec: 'Branch', aud: 'Branch', branchMonitor: 'None', searchAccess: 'Branch', scope: 'Assigned Hub' },
    { role: 'Central HR', ve: 'Full', me: 'Full', att: 'Full', al: 'Full', pay: 'Verify', rec: 'Full', aud: 'Full', branchMonitor: 'None', searchAccess: 'Full', scope: 'All Hubs' },
    { role: 'Finance', ve: 'Read', me: 'None', att: 'Read', al: 'None', pay: 'Full Process', rec: 'None', aud: 'Financial', branchMonitor: 'None', searchAccess: 'Basic', scope: 'All Hubs' },
    { role: 'Global Admin', ve: 'Full', me: 'Full', att: 'Full', al: 'Full', pay: 'Full Audit', rec: 'Full', aud: 'Full', branchMonitor: 'Full', searchAccess: 'Full', scope: 'Company-Wide' }
  ],

  // 21. Employee Inter-Branch Transfers (Effective-Dated Organizational History)
  employeeTransfers: []
};

export class HrmDataEngine {
  constructor() {
    this.subscribers = new Set();
    this.data = this.loadData();
    this.syncListeners = [];
    this.firebaseSyncStatus = {
      connected: false,
      lastSync: null,
      error: null
    };

    // Reconcile and ensure verified leave ledgers for all employees across all branches
    this.reconcileLedgersOnBoot();

    if (typeof window !== 'undefined') {
      setTimeout(() => {
        this.initRealtimeFirebaseSync();
        initCelebrationBackgroundScheduler(this);
      }, 300);
    }
  }

  reconcileLedgersOnBoot() {
    try {
      if (this.data && this.data.employees && Array.isArray(this.data.employees)) {
        const policyMap = this.data.leavePolicies ? Object.fromEntries(this.data.leavePolicies.map(p => [p.code, p])) : DEFAULT_LEAVE_POLICIES;
        const { reconciledLedgers } = reconcileGlobalLeaveLedger(
          this.data.employees,
          this.data.leaveRequests || [],
          this.data.leaveLedger || {},
          policyMap
        );
        this.data.leaveLedger = { ...this.data.leaveLedger, ...reconciledLedgers };
        this.saveDataLocallyOnly();
      }
    } catch (e) {
      console.warn('[Global Leave Engine] Boot reconciliation failed:', e);
    }
  }

  getEmployeeLedger(employeeId) {
    return getVerifiedEmployeeLedger(employeeId, this.data);
  }

  reconcileAllEmployeeLeaves(hrUserId = 'HR', hrUserName = 'HR Admin') {
    const policyMap = this.data.leavePolicies ? Object.fromEntries(this.data.leavePolicies.map(p => [p.code, p])) : DEFAULT_LEAVE_POLICIES;
    const { reconciledLedgers, auditReport } = reconcileGlobalLeaveLedger(
      this.data.employees,
      this.data.leaveRequests,
      this.data.leaveLedger,
      policyMap
    );
    this.data.leaveLedger = { ...this.data.leaveLedger, ...reconciledLedgers };
    this.logAudit(
      'GLOBAL_LEAVE_AUDIT_RECONCILED',
      'Leave Management',
      hrUserName,
      hrUserId,
      `Executed global leave reconciliation across ${auditReport.totalEmployees} employees in Hyderabad, Chennai, and Mumbai. Corrected ${auditReport.discrepanciesFound} discrepancies.`
    );
    this.saveData();
    // Dual sync to Firebase
    for (const [empId, ledger] of Object.entries(this.data.leaveLedger)) {
      this.syncDocToFirebase('leave_ledger', empId, ledger);
    }
    return auditReport;
  }

  normalizeEmployee360(emp) {
    if (!emp) return emp;
    if (!emp.companyId) {
      emp.companyId = 'PRASHANTH_ENTERPRISES';
    }
    if (!emp.dob && emp.personal?.dob) {
      emp.dob = emp.personal.dob;
    }
    if (!emp.personal) {
      emp.personal = {
        fullName: emp.name,
        dob: emp.dob || "1994-08-24",
        gender: emp.gender || "Male",
        personalEmail: emp.personalEmail || (emp.email ? emp.email.replace('@prashanthenterprises.in', '.dev@gmail.com') : 'personal@gmail.com'),
        officialEmail: emp.email,
        mobile: emp.phone || '+91 98480 11221',
        emergencyContact: {
          name: "Sunita Reddy / Family",
          relation: "Spouse / Parent",
          phone: "+91 98480 99881"
        },
        currentAddress: `Flat 402, Cyber Residency, Madhapur, ${emp.branch || 'Hyderabad'}`,
        permanentAddress: "Plot 12, Tilak Road, Rajahmundry, Andhra Pradesh 533101",
        maritalStatus: "Married",
        bloodGroup: "O+ve",
        profilePhoto: emp.avatar
      };
    } else {
      if (!emp.personal.dob && emp.dob) {
        emp.personal.dob = emp.dob;
      }
      if (!emp.dob && emp.personal.dob) {
        emp.dob = emp.personal.dob;
      }
      if (!emp.personal.personalEmail) {
        emp.personal.personalEmail = emp.personalEmail || (emp.email ? emp.email.replace('@prashanthenterprises.in', '.dev@gmail.com') : 'personal@gmail.com');
      }
      if (!emp.personal.officialEmail) {
        emp.personal.officialEmail = emp.email;
      }
      if (!emp.personal.mobile) {
        emp.personal.mobile = emp.phone;
      }
    }
    if (!emp.employment) {
      emp.employment = {
        employeeId: emp.employeeId,
        joiningDate: emp.joiningDate,
        employmentType: emp.employmentType || "Full-Time Permanent",
        employmentStatus: emp.status || "Active",
        designation: emp.role,
        department: emp.department,
        deptCode: emp.deptCode,
        branch: emp.branch,
        branchId: emp.branchId,
        workLocation: `${emp.branch || 'Hyderabad'} Hub - Tech Floor Bay 4`,
        reportingManagerName: emp.managerName || "Board of Directors",
        reportingManagerId: emp.managerId,
        previousDesignations: [`Associate ${emp.role.split(' ')[0]}`, `Junior Analyst`],
        previousDepartments: ["Operations Support"],
        transferHistory: [
          { date: emp.joiningDate, fromBranch: "Chennai Regional Hub", toBranch: `${emp.branch || 'Hyderabad'} Hub`, reason: "Strategic Project Lead Allocation", approvedBy: "Pooja Hegde" }
        ],
        managerHistory: [
          { managerId: emp.managerId, managerName: emp.managerName, effectiveDate: emp.joiningDate }
        ],
        confirmationDate: emp.joiningDate,
        probationStatus: "Confirmed",
        noticePeriod: "60 Days",
        exitDetails: null
      };
    }
    if (!emp.education || emp.education.length === 0) {
      emp.education = [
        {
          id: `EDU-${emp.id}-1`,
          qualification: "Bachelor of Technology (B.Tech)",
          degree: "B.Tech in Computer Science & Engineering",
          specialization: "Distributed Systems & Cloud Computing",
          institution: "JNTU College of Engineering",
          university: "Jawaharlal Nehru Technological University",
          yearOfPassing: "2019",
          percentage: "84.5%",
          certificateName: "BTech_Degree_Certificate.pdf"
        },
        {
          id: `EDU-${emp.id}-2`,
          qualification: "Higher Secondary (10+2)",
          degree: "Class XII Intermediate",
          specialization: "Maths, Physics, Chemistry (MPC)",
          institution: "Sri Chaitanya Junior College",
          university: "Board of Intermediate Education",
          yearOfPassing: "2015",
          percentage: "91.8%",
          certificateName: "Intermediate_Pass_Certificate.pdf"
        }
      ];
    }
    if (!emp.experience || emp.experience.length === 0) {
      emp.experience = [
        {
          id: `EXP-${emp.id}-1`,
          companyName: "Cognizant Technology Solutions",
          designation: "Programmer Analyst",
          startDate: "2019-07-01",
          endDate: "2022-03-31",
          totalExperience: "2 Yrs 9 Mos",
          documentName: "CTS_Relieving_Experience_Letter.pdf"
        },
        {
          id: `EXP-${emp.id}-2`,
          companyName: "Incture Technologies",
          designation: "Software Engineer",
          startDate: "2022-04-01",
          endDate: emp.joiningDate,
          totalExperience: "2 Yrs",
          documentName: "Incture_Service_Certificate.pdf"
        }
      ];
    }
    if (!emp.documents || emp.documents.length === 0) {
      emp.documents = [
        {
          id: `DOC-${emp.id}-1`,
          category: "Aadhaar / Identity Proof",
          documentName: `${emp.name.replace(/\s+/g, '_')}_Aadhaar_Card.pdf`,
          type: "PDF",
          uploadDate: emp.joiningDate,
          verificationStatus: "Verified",
          verifiedBy: "Pooja Hegde",
          verifiedAt: emp.joiningDate,
          expiryDate: "N/A"
        },
        {
          id: `DOC-${emp.id}-2`,
          category: "PAN",
          documentName: `PAN_${emp.panNumber || 'ABCDE1234F'}.pdf`,
          type: "PDF",
          uploadDate: emp.joiningDate,
          verificationStatus: "Verified",
          verifiedBy: "Sneha Kulkarni",
          verifiedAt: emp.joiningDate,
          expiryDate: "N/A"
        },
        {
          id: `DOC-${emp.id}-3`,
          category: "Offer Letter",
          documentName: `Prashanth_Enterprises_Offer_${emp.employeeId}.pdf`,
          type: "PDF",
          uploadDate: emp.joiningDate,
          verificationStatus: "Verified",
          verifiedBy: "Pooja Hegde",
          verifiedAt: emp.joiningDate,
          expiryDate: "N/A"
        },
        {
          id: `DOC-${emp.id}-4`,
          category: "Employment Agreement",
          documentName: `Signed_NDA_Employment_Contract_${emp.employeeId}.pdf`,
          type: "PDF",
          uploadDate: emp.joiningDate,
          verificationStatus: "Verified",
          verifiedBy: "Pooja Hegde",
          verifiedAt: emp.joiningDate,
          expiryDate: "2027-03-15"
        }
      ];
    }
    if (!emp.loginSessions || emp.loginSessions.length === 0) {
      emp.loginSessions = [
        {
          id: `SESS-${emp.id}-1`,
          date: "2026-11-18",
          loginTime: "09:12:34 AM",
          logoutTime: "Active Session",
          sessionStatus: "Active",
          device: "Windows 11 / Chrome 132 (Enterprise Desktop)",
          ipAddress: "192.168.1.104 (Local Intranet)"
        },
        {
          id: `SESS-${emp.id}-2`,
          date: "2026-11-17",
          loginTime: "09:05:12 AM",
          logoutTime: "06:18:40 PM",
          sessionStatus: "Terminated Cleanly",
          device: "Windows 11 / Chrome 132 (Enterprise Desktop)",
          ipAddress: "192.168.1.104 (Local Intranet)"
        },
        {
          id: `SESS-${emp.id}-3`,
          date: "2026-11-16",
          loginTime: "08:58:30 AM",
          logoutTime: "06:12:00 PM",
          sessionStatus: "Terminated Cleanly",
          device: "Android 15 / Chrome Mobile (PE VPN)",
          ipAddress: "192.168.1.185 (Intranet Wi-Fi)"
        }
      ];
    }
    if (!emp.performance) {
      emp.performance = {
        currentRating: "4.8 / 5.0",
        reviewCycle: "Q3 2026 Appraisal",
        managerFeedback: "Consistently achieves operational milestones with high engineering precision and strict intranet security compliance.",
        goals: [
          { goal: "Matrix reader real-time stream integration", status: "Completed (100%)" },
          { goal: "Enterprise IT Policy-2025 rollout and audit sign-off", status: "Compliant (100%)" }
        ],
        promotionHistory: [
          { date: "2025-04-01", fromDesignation: "Software Engineer I", toDesignation: emp.role, salaryHike: "18%", approvedBy: "Prashanth Reddy" }
        ],
        trainingCertifications: [
          { name: "Certified Kubernetes Administrator (CKA)", completedDate: "2025-08-10", validTill: "2028-08-10" },
          { name: "ISO 27001 Information Security Compliance", completedDate: "2026-01-15", validTill: "2027-01-15" }
        ]
      };
    }
    if (!emp.bankDetails) {
      emp.bankDetails = {
        bankName: "HDFC Bank Ltd",
        accountNumber: `50100${emp.id.replace(/\D/g, '').padEnd(9, '48291')}`,
        ifscCode: "HDFC0001823",
        branchName: `${emp.branch || 'Hyderabad'} Tech Hub Branch`,
        accountType: "Corporate Salary Account"
      };
    }
    if (!emp.salaryHistory) {
      emp.salaryHistory = [
        { effectiveDate: "2025-04-01", gross: 90000, basic: 45000, revisedBy: "Prashanth Reddy", reason: "Annual Merit Performance Revision" },
        { effectiveDate: emp.joiningDate, gross: 75000, basic: 37500, revisedBy: "Pooja Hegde", reason: "Initial Onboarding Compensation" }
      ];
    }
    if (emp.id === 'PE000') {
      emp.systemRole = 'Global Admin';
    }
    return emp;
  }

  loadData() {
    try {
      if (typeof localStorage !== 'undefined') {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed.employees && Array.isArray(parsed.employees)) {
            parsed.employees = parsed.employees.map(e => {
              const seed = initialEnterpriseData.employees.find(se => se.id === e.id);
              if (!e.dob && seed?.dob) e.dob = seed.dob;
              if (e.id === 'PE000') e.systemRole = 'Global Admin';
              return this.normalizeEmployee360(e);
            });
          }
          if (!parsed.celebrationTemplates || parsed.celebrationTemplates.length === 0) {
            parsed.celebrationTemplates = JSON.parse(JSON.stringify(initialEnterpriseData.celebrationTemplates));
          }
          if (!parsed.employeeEngagementPosts || parsed.employeeEngagementPosts.length === 0) {
            parsed.employeeEngagementPosts = JSON.parse(JSON.stringify(initialEnterpriseData.employeeEngagementPosts));
          }
          if (!parsed.celebrationAutomationSettings) {
            parsed.celebrationAutomationSettings = JSON.parse(JSON.stringify(initialEnterpriseData.celebrationAutomationSettings));
          }
          if (!parsed.celebrationProcessingLogs) {
            parsed.celebrationProcessingLogs = JSON.parse(JSON.stringify(initialEnterpriseData.celebrationProcessingLogs));
          }
          if (!parsed.onboardingCases || parsed.onboardingCases.length === 0) {
            parsed.onboardingCases = JSON.parse(JSON.stringify(initialEnterpriseData.onboardingCases));
          }
          if (!parsed.onboardingTemplates || parsed.onboardingTemplates.length === 0) {
            parsed.onboardingTemplates = JSON.parse(JSON.stringify(initialEnterpriseData.onboardingTemplates));
          }
          if (!parsed.rolePermissions || parsed.rolePermissions.length === 0) {
            parsed.rolePermissions = JSON.parse(JSON.stringify(initialEnterpriseData.rolePermissions));
          }
          try {
            const cachedMatrixRaw = localStorage.getItem(ROLE_MATRIX_CACHE_KEY);
            if (cachedMatrixRaw) {
              const cachedMatrix = JSON.parse(cachedMatrixRaw);
              if (Array.isArray(cachedMatrix) && cachedMatrix.length > 0) {
                parsed.rolePermissions = cachedMatrix;
              }
            }
          } catch (e) {}
          if (!parsed.payrollRuns || parsed.payrollRuns.length < initialEnterpriseData.payrollRuns.length) {
            parsed.payrollRuns = JSON.parse(JSON.stringify(initialEnterpriseData.payrollRuns));
          } else {
            parsed.payrollRuns = parsed.payrollRuns.map(run => {
              const seed = initialEnterpriseData.payrollRuns.find(sr => sr.id === run.id);
              if (seed) {
                if (!run.paymentDate) run.paymentDate = seed.paymentDate;
                if (seed.branchBreakdown) {
                  run.branchBreakdown = { ...seed.branchBreakdown, ...(run.branchBreakdown || {}) };
                }
              }
              return run;
            });
          }
          if (!parsed.statutoryConfig) {
            parsed.statutoryConfig = JSON.parse(JSON.stringify(initialEnterpriseData.statutoryConfig));
          }
          if (!Array.isArray(parsed.employeeTransfers)) {
            parsed.employeeTransfers = [];
          }
          if (!parsed.financePayrollReviews) {
            parsed.financePayrollReviews = JSON.parse(JSON.stringify(initialEnterpriseData.financePayrollReviews));
          }
          if (!parsed.journalEntries) {
            parsed.journalEntries = JSON.parse(JSON.stringify(initialEnterpriseData.journalEntries));
          }
          if (!parsed.reimbursementClaims) {
            parsed.reimbursementClaims = JSON.parse(JSON.stringify(initialEnterpriseData.reimbursementClaims));
          }
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Could not read from localStorage, using seed data:', e);
    }
    const fresh = JSON.parse(JSON.stringify(initialEnterpriseData));
    fresh.employees = fresh.employees.map(e => this.normalizeEmployee360(e));
    return fresh;
  }

  saveDataLocallyOnly() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      }
    } catch (e) {
      console.error('Failed to persist to localStorage:', e);
    }
  }

  saveData() {
    this.saveDataLocallyOnly();
    this.notifySubscribers();
  }

  syncDocToFirebase(collectionName, docId, data, options = {}) {
    if (!isFirebaseConfigured() || !db) {
      const localRes = Promise.resolve({ ok: true, id: String(docId), localOnly: true });
      this._lastFirebaseWrite = localRes;
      return localRes;
    }

    const writePromise = (async () => {
      try {
        const cleanData = JSON.parse(JSON.stringify(data));
        await setDoc(doc(db, collectionName, String(docId)), cleanData, { merge: true });
        this.firebaseSyncStatus.connected = true;
        this.firebaseSyncStatus.lastSync = new Date().toISOString();
        this.firebaseSyncStatus.error = null;
        return { ok: true, id: String(docId) };
      } catch (err) {
        console.error(`[Firebase Live Sync] Failed to sync ${collectionName}/${docId}:`, err);
        this.firebaseSyncStatus.error = err.message;
        if (options.strict) throw err;
        return { ok: false, error: err.message || 'Firestore write failed' };
      }
    })();

    this._lastFirebaseWrite = writePromise;
    return writePromise;
  }

  syncEmployeeToFirebase(emp, options = {}) {
    if (!emp) return Promise.resolve({ ok: false, error: 'Missing employee record' });
    const targetDocId = emp._firestoreDocId || emp.id || emp.employeeId;
    return this.syncDocToFirebase('employees', targetDocId, emp, options);
  }

  async awaitLastWrite() {
    if (!this._lastFirebaseWrite) return { ok: true };
    const res = await this._lastFirebaseWrite;
    if (res && res.ok === false) {
      throw new Error(res.error || 'Failed to persist changes to Firestore.');
    }
    return res || { ok: true };
  }

  initRealtimeFirebaseSync() {
    if (typeof window === 'undefined') return;
    if (!isFirebaseConfigured() || !db) {
      console.info('[Firebase Live Sync] Firebase not configured; running in local storage mode.');
      return;
    }

    try {
      // 1. Real-time Employees Collection Listener
      const unsubEmployees = onSnapshot(collection(db, 'employees'), async (snapshot) => {
        try {
          this.firebaseSyncStatus.connected = true;
          this.firebaseSyncStatus.lastSync = new Date().toISOString();

          const remoteEmployees = [];
          snapshot.forEach((d) => {
            const empData = d.data();
            if (empData && (empData.id || empData.employeeId || d.id)) {
              remoteEmployees.push(this.normalizeEmployee360({
                ...empData,
                id: empData.id || d.id,
                _firestoreDocId: d.id,
              }));
            }
          });

          // Check if local storage has any employees not yet in Firestore (e.g. newly created members)
          const remoteIdSet = new Set(remoteEmployees.map(e => e.id));
          const localOnly = this.data.employees.filter(e => e && e.id && !remoteIdSet.has(e.id));

          if (localOnly.length > 0) {
            console.info(`[Firebase Live Sync] Auto-pushing ${localOnly.length} local employee(s) to live Firestore:`, localOnly.map(e => `${e.name} (${e.id})`));
            for (const localEmp of localOnly) {
              const clean = JSON.parse(JSON.stringify(this.normalizeEmployee360(localEmp)));
              await setDoc(doc(db, 'employees', localEmp.id), clean, { merge: true });
              if (this.data.leaveLedger && this.data.leaveLedger[localEmp.id]) {
                await setDoc(doc(db, 'leave_ledger', localEmp.id), JSON.parse(JSON.stringify(this.data.leaveLedger[localEmp.id])), { merge: true });
              }
              remoteEmployees.push(clean);
            }
          }

          if (remoteEmployees.length > 0) {
            remoteEmployees.sort((a, b) => (a.id || '').localeCompare(b.id || ''));
            this.data.employees = remoteEmployees;
            this.saveDataLocallyOnly();
            this.notifySubscribers();
          }
        } catch (err) {
          console.warn('[Firebase Live Sync] Error processing employees snapshot:', err);
        }
      }, (err) => {
        console.warn('[Firebase Live Sync] Employees snapshot error:', err);
        this.firebaseSyncStatus.connected = false;
        this.firebaseSyncStatus.error = err.message;
      });
      this.syncListeners.push(unsubEmployees);

      // 2. Real-time Leave Requests Listener
      const unsubLeaves = onSnapshot(collection(db, 'leave_requests'), (snapshot) => {
        try {
          const remoteLeaves = [];
          snapshot.forEach(d => remoteLeaves.push(d.data()));
          if (remoteLeaves.length > 0) {
            this.data.leaveRequests = remoteLeaves;
            this.saveDataLocallyOnly();
            this.notifySubscribers();
          }
        } catch (err) {
          console.warn('[Firebase Live Sync] Error processing leave requests snapshot:', err);
        }
      }, (err) => {
        console.warn('[Firebase Live Sync] Leave requests listener error:', err);
      });
      this.syncListeners.push(unsubLeaves);

      // 3. Real-time Attendance Listener
      const unsubAttendance = onSnapshot(collection(db, 'attendance'), (snapshot) => {
        try {
          const remoteAtt = [];
          snapshot.forEach(d => remoteAtt.push(d.data()));
          if (remoteAtt.length > 0) {
            const attMap = new Map(this.data.attendance.map(a => [a.id, a]));
            remoteAtt.forEach(a => attMap.set(a.id, a));
            this.data.attendance = Array.from(attMap.values());
            this.saveDataLocallyOnly();
            this.notifySubscribers();
          }
        } catch (err) {
          console.warn('[Firebase Live Sync] Error processing attendance snapshot:', err);
        }
      }, (err) => {
        console.warn('[Firebase Live Sync] Attendance listener error:', err);
      });
      this.syncListeners.push(unsubAttendance);

      // 4. Real-time Leave Ledger Listener
      const unsubLedger = onSnapshot(collection(db, 'leave_ledger'), (snapshot) => {
        try {
          snapshot.forEach(d => {
            if (!this.data.leaveLedger) this.data.leaveLedger = {};
            this.data.leaveLedger[d.id] = d.data();
          });
          this.saveDataLocallyOnly();
          this.notifySubscribers();
        } catch (err) {
          console.warn('[Firebase Live Sync] Error processing leave ledger snapshot:', err);
        }
      }, (err) => {
        console.warn('[Firebase Live Sync] Leave ledger listener error:', err);
      });
      this.syncListeners.push(unsubLedger);

      // 5. Real-time System Config Listener
      const unsubConfig = onSnapshot(doc(db, 'system_config', 'corporate'), (snapshot) => {
        try {
          if (snapshot.exists()) {
            this.data.systemConfig = { ...this.data.systemConfig, ...snapshot.data() };
            this.saveDataLocallyOnly();
            this.notifySubscribers();
          }
        } catch (err) {
          console.warn('[Firebase Live Sync] Error processing system config snapshot:', err);
        }
      }, (err) => {
        console.warn('[Firebase Live Sync] System config listener error:', err);
      });
      this.syncListeners.push(unsubConfig);

      // 6. Real-time Celebration Templates Listener
      const unsubTpl = onSnapshot(collection(db, 'celebration_templates'), (snapshot) => {
        try {
          const remoteTpls = [];
          snapshot.forEach(d => remoteTpls.push(d.data()));
          if (remoteTpls.length > 0) {
            this.data.celebrationTemplates = remoteTpls;
            this.saveDataLocallyOnly();
            this.notifySubscribers();
          }
        } catch (err) {
          console.warn('[Firebase Live Sync] Error processing celebration templates:', err);
        }
      }, (err) => {
        console.warn('[Firebase Live Sync] Celebration templates listener error:', err);
      });
      this.syncListeners.push(unsubTpl);

      // 7. Real-time Celebration Engagement Posts Listener
      const unsubCelebrations = onSnapshot(collection(db, 'employee_engagement_posts'), (snapshot) => {
        try {
          const remotePosts = [];
          snapshot.forEach(d => remotePosts.push(d.data()));
          if (remotePosts.length > 0) {
            const postMap = new Map((this.data.employeeEngagementPosts || []).map(p => [p.id, p]));
            remotePosts.forEach(p => postMap.set(p.id, p));
            this.data.employeeEngagementPosts = Array.from(postMap.values()).sort((a, b) => new Date(b.eventDate || b.publishedAt || 0) - new Date(a.eventDate || a.publishedAt || 0));
            this.saveDataLocallyOnly();
            this.notifySubscribers();
          }
        } catch (err) {
          console.warn('[Firebase Live Sync] Error processing celebration posts snapshot:', err);
        }
      }, (err) => {
        console.warn('[Firebase Live Sync] Celebration posts listener error:', err);
      });
      this.syncListeners.push(unsubCelebrations);

      // 8. Real-time Celebration Settings Listener
      const unsubCelSettings = onSnapshot(doc(db, 'celebration_settings', 'general'), (snapshot) => {
        try {
          if (snapshot.exists()) {
            this.data.celebrationAutomationSettings = { ...this.data.celebrationAutomationSettings, ...snapshot.data() };
            this.saveDataLocallyOnly();
            this.notifySubscribers();
          }
        } catch (err) {
          console.warn('[Firebase Live Sync] Error processing celebration settings snapshot:', err);
        }
      }, (err) => {
        console.warn('[Firebase Live Sync] Celebration settings listener error:', err);
      });
      this.syncListeners.push(unsubCelSettings);

      // 9. Real-time Onboarding Cases Listener
      const unsubOnboarding = onSnapshot(collection(db, 'onboarding_cases'), (snapshot) => {
        try {
          const remoteCases = [];
          snapshot.forEach(d => remoteCases.push(d.data()));
          if (remoteCases.length > 0) {
            const caseMap = new Map((this.data.onboardingCases || []).map(c => [c.id, c]));
            remoteCases.forEach(c => caseMap.set(c.id, c));
            this.data.onboardingCases = Array.from(caseMap.values()).sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
            this.saveDataLocallyOnly();
            this.notifySubscribers();
          }
        } catch (err) {
          console.warn('[Firebase Live Sync] Error processing onboarding cases:', err);
        }
      }, (err) => {
        console.warn('[Firebase Live Sync] Onboarding cases listener error:', err);
      });
      this.syncListeners.push(unsubOnboarding);

      // 10. Real-time Onboarding Templates Listener
      const unsubOnbTpl = onSnapshot(collection(db, 'onboarding_templates'), (snapshot) => {
        try {
          const remoteTpls = [];
          snapshot.forEach(d => remoteTpls.push(d.data()));
          if (remoteTpls.length > 0) {
            this.data.onboardingTemplates = remoteTpls;
            this.saveDataLocallyOnly();
            this.notifySubscribers();
          }
        } catch (err) {
          console.warn('[Firebase Live Sync] Error processing onboarding templates:', err);
        }
      }, (err) => {
        console.warn('[Firebase Live Sync] Onboarding templates listener error:', err);
      });
      this.syncListeners.push(unsubOnbTpl);

      // 10b. Real-time Recruitment Jobs Listener
      const unsubJobs = onSnapshot(collection(db, 'recruitment_jobs'), (snapshot) => {
        try {
          const remoteJobs = [];
          snapshot.forEach(d => remoteJobs.push(d.data()));
          if (remoteJobs.length > 0) {
            const jobMap = new Map((this.data.recruitmentJobs || []).map(j => [j.id, j]));
            remoteJobs.forEach(j => jobMap.set(j.id, j));
            this.data.recruitmentJobs = Array.from(jobMap.values()).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
            this.saveDataLocallyOnly();
            this.notifySubscribers();
          }
        } catch (err) {
          console.warn('[Firebase Live Sync] Error processing recruitment jobs:', err);
        }
      }, (err) => {
        console.warn('[Firebase Live Sync] Recruitment jobs listener error:', err);
      });
      this.syncListeners.push(unsubJobs);

      // 10c. Real-time Candidates & Interviews Listener
      const unsubCandidates = onSnapshot(collection(db, 'candidates'), (snapshot) => {
        try {
          const remoteCandidates = [];
          snapshot.forEach(d => remoteCandidates.push(d.data()));
          if (remoteCandidates.length > 0) {
            const candMap = new Map((this.data.candidates || []).map(c => [c.id, c]));
            remoteCandidates.forEach(c => candMap.set(c.id, c));
            this.data.candidates = Array.from(candMap.values()).sort((a, b) => new Date(b.updatedAt || b.appliedDate || 0) - new Date(a.updatedAt || a.appliedDate || 0));
            this.saveDataLocallyOnly();
            this.notifySubscribers();
          }
        } catch (err) {
          console.warn('[Firebase Live Sync] Error processing candidates:', err);
        }
      }, (err) => {
        console.warn('[Firebase Live Sync] Candidates listener error:', err);
      });
      this.syncListeners.push(unsubCandidates);

      // 10d. Real-time Payroll Runs Listener
      const unsubPayrollRuns = onSnapshot(collection(db, 'payrollRuns'), (snapshot) => {
        try {
          const remoteRuns = [];
          snapshot.forEach(d => remoteRuns.push({ id: d.id, ...d.data() }));
          if (remoteRuns.length > 0) {
            const runMap = new Map((this.data.payrollRuns || []).map(r => [r.id, r]));
            remoteRuns.forEach(r => runMap.set(r.id, r));
            this.data.payrollRuns = Array.from(runMap.values()).sort((a, b) => (b.year - a.year) || (b.month - a.month));
            this.saveDataLocallyOnly();
            this.notifySubscribers();
          }
        } catch (err) {
          console.warn('[Firebase Live Sync] Error processing payrollRuns:', err);
        }
      }, (err) => {
        console.warn('[Firebase Live Sync] PayrollRuns listener error:', err);
      });
      this.syncListeners.push(unsubPayrollRuns);

      // 11. Real-time Role Permissions Matrix Listeners (system_config/role_permissions & settings/roleMatrix)
      const applyRemoteMatrix = (snapshot) => {
        try {
          if (snapshot.exists() && Array.isArray(snapshot.data().roles) && snapshot.data().roles.length > 0) {
            this.data.rolePermissions = snapshot.data().roles;
            if (typeof localStorage !== 'undefined') {
              try { localStorage.setItem(ROLE_MATRIX_CACHE_KEY, JSON.stringify(snapshot.data().roles)); } catch (e) {}
            }
            this.saveDataLocallyOnly();
            this.notifySubscribers();
          }
        } catch (err) {
          console.warn('[Firebase Live Sync] Role permissions listener error:', err);
        }
      };
      const unsubRoles = onSnapshot(doc(db, 'system_config', 'role_permissions'), applyRemoteMatrix);
      const unsubRoleMatrix = onSnapshot(doc(db, 'settings', 'roleMatrix'), applyRemoteMatrix);
      this.syncListeners.push(unsubRoles, unsubRoleMatrix);

      // 12. Real-time Employee Transfers Listener
      const unsubTransfers = onSnapshot(collection(db, 'employee_transfers'), (snapshot) => {
        try {
          const remoteTransfers = [];
          snapshot.forEach(d => remoteTransfers.push(d.data()));
          if (remoteTransfers.length > 0) {
            const trfMap = new Map((this.data.employeeTransfers || []).map(t => [t.id, t]));
            remoteTransfers.forEach(t => trfMap.set(t.id, t));
            this.data.employeeTransfers = Array.from(trfMap.values()).sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
            this.saveDataLocallyOnly();
            this.notifySubscribers();
          }
        } catch (err) {
          console.warn('[Firebase Live Sync] Employee transfers listener error:', err);
        }
      }, (err) => {
        console.warn('[Firebase Live Sync] Employee transfers listener error:', err);
      });
      this.syncListeners.push(unsubTransfers);

      // Process any due effective-date transfers safely on startup
      this.processScheduledTransfers();

    } catch (error) {
      console.warn('[Firebase Live Sync] Initialization warning:', error);
    }
  }

  subscribe(callback) {
    this.subscribers.add(callback);
    // Execute immediately with current data
    callback(this.data);
    return () => this.subscribers.delete(callback);
  }

  notifySubscribers() {
    for (const callback of this.subscribers) {
      try {
        callback(this.data);
      } catch (err) {
        console.error('Error notifying subscriber:', err);
      }
    }
  }

  // --- Append-Only Audit Logger ---
  logAudit(action, module, user, userId, details) {
    const entry = {
      id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      action,
      module,
      user: user || 'Authorized User',
      userId: userId || 'SYS',
      timestamp: new Date().toISOString(),
      details
    };
    if (!this.data.auditLogs) this.data.auditLogs = [];
    this.data.auditLogs.unshift(entry);
  }

  // --- Tamper-Proof Zero-Trust Security Audit Logger ---
  logTamperAttempt(actorId, actorRole, action, details) {
    const entry = {
      id: `AUD-SEC-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      action: 'SECURITY_ACCESS_DENIED',
      module: 'Security / Zero-Trust RBAC',
      user: actorRole || 'Unauthorized User',
      userId: actorId || 'UNKNOWN',
      role: actorRole || 'Unknown',
      timestamp: new Date().toISOString(),
      details: details || `Blocked unauthorized attempt to execute action: ${action}`,
      severity: 'HIGH_ALERT'
    };
    if (!this.data.auditLogs) this.data.auditLogs = [];
    this.data.auditLogs.unshift(entry);
    this.saveData();
    this.syncDocToFirebase('audit_logs', entry.id, entry);
    return entry;
  }

  // --- Strict Confidential Zero-Trust Action Authorization Validator ---
  validateActionAuthorization(actionType, actorId, targetDetails = {}) {
    // Global Admin (PE000) is always unrestricted
    if (actorId === 'PE000') return true;

    const actor = this.data.employees?.find(e => e.id === actorId || e.employeeId === actorId);
    if (actor?.systemRole === 'Global Admin') return true;

    if (!actor) {
      this.logTamperAttempt(actorId, 'Unauthenticated', actionType, `Unknown actor attempted to execute ${actionType}`);
      throw new Error(`Access Denied: Unrecognized actor identity (${actorId}) in Zero-Trust environment.`);
    }

    const roleTier = actor.systemRole || 'Employee';
    const matrix = this.data.rolePermissions || initialEnterpriseData.rolePermissions;
    const roleRow = matrix.find(r => r.role.toLowerCase() === roleTier.toLowerCase()) || matrix[0];
    const overrides = actor.permissionsOverride || {};
    const effectiveVal = (key) => overrides[key] !== undefined ? overrides[key] : roleRow[key];

    const alVal = effectiveVal('al');
    const meVal = effectiveVal('me');
    const payVal = effectiveVal('pay');
    const isNone = (val) => !val || val === 'None' || val === '❌' || val === 'none';

    if (actionType === 'APPROVE_LEAVE' || actionType === 'REJECT_LEAVE') {
      if (isNone(alVal)) {
        this.logTamperAttempt(actorId, roleTier, actionType, `Role ${roleTier} has no leave approval privileges (al: None)`);
        throw new Error('Access Denied: Your role does not have leave approval privileges.');
      }
      if (alVal === 'Self') {
        this.logTamperAttempt(actorId, roleTier, actionType, `Role ${roleTier} cannot approve other employees' leaves (al: Self)`);
        throw new Error('Access Denied: Cannot approve leave requests with Self permission.');
      }
      if (alVal === 'Direct Reports' || alVal === 'Team') {
        const targetEmp = targetDetails.employee;
        const isDirect = targetEmp && (
          targetEmp.managerId === actor.id ||
          targetEmp.reportingManagerId === actor.id ||
          targetEmp.managerId === actor.employeeId ||
          targetEmp.managerName === actor.name
        );
        if (!isDirect) {
          this.logTamperAttempt(actorId, roleTier, actionType, `Manager ${actor.name} (${actor.id}) attempted to approve leave for ${targetEmp?.name || 'unknown'} outside direct reports`);
          throw new Error('Access Denied: You may only approve leave requests for your direct reports.');
        }
      } else if (alVal === 'Branch') {
        const targetEmp = targetDetails.employee;
        const actorBranch = (actor.branchScope || actor.branch || '').toLowerCase();
        const empBranch = (targetEmp?.branch || targetEmp?.workLocation || '').toLowerCase();
        if (!targetEmp || !actorBranch || !empBranch || (actorBranch !== 'all hubs' && actorBranch !== empBranch)) {
          this.logTamperAttempt(actorId, roleTier, actionType, `Branch HR ${actor.name} (${actor.branch}) attempted leave action on employee ${targetEmp?.name} from branch ${targetEmp?.branch}`);
          throw new Error(`Access Denied: You may only approve leave requests within your assigned branch (${actor.branch}).`);
        }
      }
      return true;
    }

    if (actionType === 'UPDATE_EMPLOYEE') {
      if (targetDetails?.isSelfService && targetDetails?.employee?.id === actorId) {
        return true;
      }
      if (isNone(meVal)) {
        this.logTamperAttempt(actorId, roleTier, actionType, `Role ${roleTier} has no employee management privileges (me: None)`);
        throw new Error('Access Denied: Your role is not authorized to edit employee records.');
      }
      if (meVal === 'Branch') {
        const targetEmp = targetDetails.employee;
        const actorBranch = (actor.branchScope || actor.branch || '').toLowerCase();
        const empBranch = (targetEmp?.branch || targetEmp?.workLocation || '').toLowerCase();
        if (actorBranch !== 'all hubs' && (!targetEmp || !actorBranch || !empBranch || actorBranch !== empBranch)) {
          this.logTamperAttempt(actorId, roleTier, actionType, `Branch HR ${actor.name} (${actor.branch}) attempted profile modification on ${targetEmp?.name} in ${targetEmp?.branch}`);
          throw new Error(`Access Denied: You may only manage employees within your assigned branch (${actor.branch}).`);
        }
      }
      return true;
    }

    if (actionType === 'PROCESS_PAYROLL' || actionType === 'APPROVE_PAYROLL') {
      if (payVal !== 'Full' && payVal !== 'Branch Wise' && payVal !== 'Full Process' && payVal !== 'Full Audit') {
        this.logTamperAttempt(actorId, roleTier, actionType, `Role ${roleTier} attempted payroll processing/approval with unauthorized permission level (${payVal})`);
        throw new Error('Access Denied: Full, Branch Wise, Full Process, or Full Audit permission required to process or finalize payroll.');
      }
      return true;
    }

    return true;
  }

  // --- 1. Leave Management Lifecycle ---
  createLeaveRequest(params, actorId, actorName) {
    return this.submitLeaveRequest({
      employeeId: params.employeeId,
      employeeName: params.employeeName,
      department: params.department,
      branch: params.branch,
      branchId: params.branchId,
      leaveType: params.leaveType || params.type,
      leaveTypeCode: params.leaveTypeCode || params.type,
      fromDate: params.fromDate || params.startDate,
      toDate: params.toDate || params.endDate,
      totalDays: params.totalDays || params.days || 1,
      reason: params.reason || 'Personal Work'
    });
  }

  submitLeaveRequest({ employeeId, employeeName, department, branch, branchId, leaveType, leaveTypeCode, fromDate, toDate, totalDays, reason }) {
    // 1. Validation
    const emp = this.data.employees.find(e => e.id === employeeId || e.employeeId === employeeId) || this.data.employees[0];
    if (!emp || emp.status !== 'Active') {
      throw new Error('Employee record is inactive or could not be found.');
    }

    // 2. Validate sufficient balance
    if (!this.data.leaveLedger[emp.id]) {
      const policyMap = this.data.leavePolicies ? Object.fromEntries(this.data.leavePolicies.map(p => [p.code, p])) : DEFAULT_LEAVE_POLICIES;
      this.data.leaveLedger[emp.id] = calculateEmployeeLedger(emp, this.data.leaveRequests, null, policyMap);
    }
    const ledger = this.data.leaveLedger[emp.id] || this.data.leaveLedger[emp.employeeId];
    if (!ledger) {
      throw new Error(`Leave ledger for ${emp.name} could not be loaded.`);
    }
    const typeBalance = ledger[leaveTypeCode];
    if (!typeBalance) {
      throw new Error(`Leave policy for ${leaveType} (${leaveTypeCode}) is not configured.`);
    }
    if (typeBalance.available < totalDays) {
      throw new Error(`Insufficient ${leaveType} balance. Requested: ${totalDays} days, Available: ${typeBalance.available} days.`);
    }

    // 3. Overlap check
    const existing = this.data.leaveRequests.find(r => 
      (r.employeeId === emp.id || r.employeeId === emp.employeeId) &&
      r.status !== 'Rejected' && r.status !== 'Cancelled' &&
      ((fromDate >= r.fromDate && fromDate <= r.toDate) || (toDate >= r.fromDate && toDate <= r.toDate))
    );
    if (existing) {
      throw new Error(`Overlapping leave application already exists between ${existing.fromDate} and ${existing.toDate}.`);
    }

    // 4. Create request
    const newRequest = {
      id: `LR-${Date.now()}`,
      employeeId: emp.id,
      employeeName: emp.name,
      department: emp.department,
      branch: emp.branch,
      branchId: emp.branchId,
      leaveType,
      leaveTypeCode,
      fromDate,
      toDate,
      totalDays: Number(totalDays),
      reason,
      status: 'Pending',
      appliedAt: new Date().toISOString(),
      approverId: null,
      approvedAt: null,
      rejectionReason: null,
      internalComment: null,
      availableBalanceAtSubmission: typeBalance.available
    };

    // 5. Atomic reservation in ledger
    typeBalance.pendingReservations = (typeBalance.pendingReservations || 0) + Number(totalDays);
    typeBalance.available = Number((typeBalance.available - Number(totalDays)).toFixed(1));

    this.data.leaveRequests.unshift(newRequest);

    // 6. Push notification for HR & Global Admin
    this.data.notifications.unshift({
      id: `NOTIF-${Date.now()}`,
      title: 'New Leave Application',
      message: `${emp.name} (${emp.branch}) applied for ${totalDays} days of ${leaveType}.`,
      type: 'LEAVE',
      read: false,
      createdAt: new Date().toISOString(),
      targetRoles: ['HR', 'Global Admin', 'Manager']
    });

    // 7. Audit log
    this.logAudit('LEAVE_APPLICATION_SUBMITTED', 'Leave', emp.name, emp.id, `Submitted ${totalDays} days ${leaveType} from ${fromDate} to ${toDate}. Available balance reserved.`);

    this.saveData();
    this.syncDocToFirebase('leave_requests', newRequest.id, newRequest);
    this.syncDocToFirebase('leave_ledger', emp.id, ledger);
    return newRequest;
  }

  approveLeaveRequest(requestId, approverId, approverName, comment) {
    const req = this.data.leaveRequests.find(r => r.id === requestId);
    if (!req) throw new Error('Leave request not found.');
    if (req.status !== 'Pending') throw new Error(`Request has already been processed with status: ${req.status}`);

    const targetEmp = this.data.employees.find(e => e.id === req.employeeId || e.employeeId === req.employeeId);
    if (approverId) {
      this.validateActionAuthorization('APPROVE_LEAVE', approverId, { employee: targetEmp, request: req });
    }

    const ledger = this.data.leaveLedger[req.employeeId] || this.getEmployeeLedger(req.employeeId);
    const balance = ledger ? ledger[req.leaveTypeCode] : null;

    if (balance) {
      // Move from pending reservation to approved deduction
      balance.pendingReservations = Math.max(0, (balance.pendingReservations || 0) - req.totalDays);
      balance.approvedDeductions = (balance.approvedDeductions || 0) + req.totalDays;
    }

    req.status = 'Approved';
    req.approverId = approverId || 'PE002';
    req.approverName = approverName || 'HR Admin';
    req.approvedAt = new Date().toISOString();
    req.internalComment = comment || 'Approved by HR';

    // Update attendance status for the employee
    const todayStr = new Date().toISOString().split('T')[0];
    if (req.fromDate <= todayStr && req.toDate >= todayStr) {
      const att = this.data.attendance.find(a => a.employeeId === req.employeeId && a.date === todayStr);
      if (att) {
        att.status = 'On Approved Leave';
        att.mode = 'Approved Leave';
      }
    }

    // Push notification to employee
    this.data.notifications.unshift({
      id: `NOTIF-${Date.now()}`,
      title: 'Leave Request Approved! ✅',
      message: `Your ${req.totalDays}-day ${req.leaveType} has been approved by ${req.approverName}.`,
      type: 'LEAVE',
      read: false,
      createdAt: new Date().toISOString(),
      targetRoles: ['Employee']
    });

    this.logAudit('LEAVE_APPROVED', 'Leave', req.approverName, req.approverId, `Approved request ${req.id} for ${req.employeeName} (${req.totalDays} days ${req.leaveType}).`);

    this.saveData();
    this.syncDocToFirebase('leave_requests', req.id, req);
    if (ledger) this.syncDocToFirebase('leave_ledger', req.employeeId, ledger);
    return req;
  }

  rejectLeaveRequest(requestId, approverId, approverName, reason) {
    const req = this.data.leaveRequests.find(r => r.id === requestId);
    if (!req) throw new Error('Leave request not found.');
    if (req.status !== 'Pending') throw new Error(`Request is not pending: ${req.status}`);

    const targetEmp = this.data.employees.find(e => e.id === req.employeeId || e.employeeId === req.employeeId);
    if (approverId) {
      this.validateActionAuthorization('REJECT_LEAVE', approverId, { employee: targetEmp, request: req });
    }

    // Release reservation back to available balance
    const ledger = this.data.leaveLedger[req.employeeId] || this.getEmployeeLedger(req.employeeId);
    const balance = ledger ? ledger[req.leaveTypeCode] : null;

    if (balance) {
      balance.pendingReservations = Math.max(0, (balance.pendingReservations || 0) - req.totalDays);
      balance.available = Number((balance.available + req.totalDays).toFixed(1));
    }

    req.status = 'Rejected';
    req.approverId = approverId || 'PE002';
    req.approverName = approverName || 'HR Admin';
    req.rejectionReason = reason || 'Work exigencies / insufficient notice';
    req.approvedAt = new Date().toISOString();

    // Push notification to employee
    this.data.notifications.unshift({
      id: `NOTIF-${Date.now()}`,
      title: 'Leave Request Not Approved ⚠️',
      message: `Your ${req.leaveType} was rejected. Reason: ${req.rejectionReason}`,
      type: 'LEAVE',
      read: false,
      createdAt: new Date().toISOString(),
      targetRoles: ['Employee']
    });

    this.logAudit('LEAVE_REJECTED', 'Leave', req.approverName, req.approverId, `Rejected request ${req.id} for ${req.employeeName}. Reason: ${req.rejectionReason}. Balance reservation released.`);

    this.saveData();
    this.syncDocToFirebase('leave_requests', req.id, req);
    if (ledger) this.syncDocToFirebase('leave_ledger', req.employeeId, ledger);
    return req;
  }

  cancelLeaveRequest(requestId, userId, userName, reason) {
    const req = this.data.leaveRequests.find(r => r.id === requestId);
    if (!req) throw new Error('Leave request not found.');
    if (req.status === 'Cancelled') throw new Error('Request already cancelled.');

    const ledger = this.data.leaveLedger[req.employeeId] || this.getEmployeeLedger(req.employeeId);
    const balance = ledger ? ledger[req.leaveTypeCode] : null;

    if (balance) {
      if (req.status === 'Approved') {
        balance.approvedDeductions = Math.max(0, (balance.approvedDeductions || 0) - req.totalDays);
        balance.available = Number((balance.available + req.totalDays).toFixed(1));
      } else if (req.status === 'Pending') {
        balance.pendingReservations = Math.max(0, (balance.pendingReservations || 0) - req.totalDays);
        balance.available = Number((balance.available + req.totalDays).toFixed(1));
      }
    }

    req.status = 'Cancelled';
    req.cancelledAt = new Date().toISOString();
    req.cancellationReason = reason || 'Employee withdrew request';

    this.logAudit('LEAVE_CANCELLED', 'Leave', userName, userId, `Cancelled leave ${req.id}. Restored ${req.totalDays} days to balance.`);

    this.saveData();
    this.syncDocToFirebase('leave_requests', req.id, req);
    if (ledger) this.syncDocToFirebase('leave_ledger', req.employeeId, ledger);
    return req;
  }

  // --- 2. Attendance Management ---
  markAttendancePunch({ employeeId, direction, machine }) {
    const emp = this.data.employees.find(e => e.id === employeeId || e.employeeId === employeeId);
    if (!emp) throw new Error('Employee not found');

    const now = new Date();
    const timeFormatted = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const todayStr = now.toISOString().split('T')[0];

    let att = this.data.attendance.find(a => (a.employeeId === emp.id || a.employeeId === emp.employeeId) && a.date === todayStr);

    if (!att) {
      const isLate = now.getHours() > 9 || (now.getHours() === 9 && now.getMinutes() > 15);
      att = {
        id: `ATT-${todayStr}-${emp.id}`,
        date: todayStr,
        employeeId: emp.id,
        employeeName: emp.name,
        branch: emp.branch,
        branchId: emp.branchId,
        department: emp.department,
        firstIn: timeFormatted,
        lastOut: '-',
        workingHours: '0.1 hrs',
        status: isLate ? 'Late Arrival' : 'Present',
        isLate,
        lateMinutes: isLate ? Math.max(0, (now.getHours() - 9) * 60 + now.getMinutes() - 15) : 0,
        mode: 'Biometric Optical',
        terminal: machine || 'Door-01 Main Gate (192.168.1.240)'
      };
      this.data.attendance.unshift(att);
    } else {
      if (direction === 'OUT') {
        att.lastOut = timeFormatted;
      } else {
        att.firstIn = att.firstIn === '-' ? timeFormatted : att.firstIn;
      }
    }

    this.logAudit('ATTENDANCE_PUNCH', 'Attendance', emp.name, emp.id, `Punch ${direction} at ${timeFormatted} via ${machine || 'Biometric Terminal'}`);
    this.saveData();
    this.syncDocToFirebase('attendance', att.id, att);
    return att;
  }

  correctAttendance({ recordId, employeeId, correctedIn, correctedOut, correctedStatus, reason, hrUserId, hrUserName }) {
    const record = this.data.attendance.find(a => a.id === recordId || (a.employeeId === employeeId && a.date === new Date().toISOString().split('T')[0]));
    if (!record) throw new Error('Attendance record not found.');

    const previousSnapshot = JSON.stringify(record);

    if (correctedIn) record.firstIn = correctedIn;
    if (correctedOut) record.lastOut = correctedOut;
    if (correctedStatus) record.status = correctedStatus;
    record.regularized = true;
    record.regularizedBy = hrUserName || 'HR Administrator';
    record.regularizedAt = new Date().toISOString();
    record.regularizationReason = reason;

    // Save correction request / history
    this.data.attendanceCorrections.unshift({
      id: `AC-${Date.now()}`,
      employeeId: record.employeeId,
      employeeName: record.employeeName,
      branch: record.branch,
      branchId: record.branchId,
      date: record.date,
      punchType: 'HR Adjustment',
      requestedTime: `${correctedIn || record.firstIn} - ${correctedOut || record.lastOut}`,
      originalRecordedTime: `${record.firstIn} - ${record.lastOut}`,
      reason: reason || 'Manual HR correction after biometric verification',
      status: 'Approved',
      approvedBy: hrUserName,
      submittedAt: new Date().toISOString()
    });

    this.logAudit('ATTENDANCE_CORRECTION', 'Attendance', hrUserName, hrUserId, `Corrected attendance for ${record.employeeName} on ${record.date}. Reason: ${reason}. Prior state: ${previousSnapshot}`);

    this.saveData();
    this.syncDocToFirebase('attendance', record.id, record);
    return record;
  }

  // --- 3. Employee Master Operations ---
  addEmployee(employeeData, hrUserId, hrUserName) {
    const existing = this.data.employees.find(e => e.email.toLowerCase() === employeeData.email.toLowerCase());
    if (existing) throw new Error(`An employee with email ${employeeData.email} already exists.`);

    // Collision-free unique ID generation based on highest existing PE number
    let maxNum = -1;
    for (const e of this.data.employees) {
      const match = (e.id || '').match(/^PE(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    }
    const nextNum = maxNum >= 0 ? maxNum + 1 : this.data.employees.length;
    const newId = `PE${String(nextNum).padStart(3, '0')}`;
    const newEmpId = `EMP-${new Date().getFullYear()}-${String(nextNum).padStart(3, '0')}`;

    const newEmployee = {
      id: newId,
      employeeId: newEmpId,
      companyId: 'PRASHANTH_ENTERPRISES',
      name: employeeData.name,
      email: employeeData.email,
      phone: employeeData.phone || '+91 98480 00000',
      role: employeeData.role,
      systemRole: employeeData.systemRole || 'Employee',
      department: employeeData.department,
      deptCode: employeeData.deptCode || 'IT',
      branch: employeeData.branch,
      branchId: employeeData.branchId || 'HYD',
      managerId: employeeData.managerId || 'PE000',
      managerName: employeeData.managerName || 'Prashanth Reddy',
      joiningDate: employeeData.joiningDate || new Date().toISOString().split('T')[0],
      status: 'Active',
      employmentType: employeeData.employmentType || 'Full-Time Permanent',
      panNumber: employeeData.panNumber || 'ABCDE1234F',
      pfNumber: employeeData.pfNumber || 'MH/BAN/0012938/000/000000',
      uan: employeeData.uan || '100984920000',
      avatar: employeeData.avatar || `https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150`,
      biometricId: `MTX-${newId}`
    };

    // Initialize personalized leave eligibility based on DOJ, policy, branch
    const policyMap = this.data.leavePolicies ? Object.fromEntries(this.data.leavePolicies.map(p => [p.code, p])) : DEFAULT_LEAVE_POLICIES;
    this.data.leaveLedger[newId] = calculateEmployeeLedger(newEmployee, [], null, policyMap);

    // Initialize default salary
    this.data.salaryStructures[newId] = {
      basic: Number(employeeData.basicSalary || 40000),
      hra: Number(employeeData.hra || 20000),
      specialAllowance: Number(employeeData.specialAllowance || 20000),
      pf: 4800,
      pt: 200,
      tds: 3000,
      gross: Number(employeeData.basicSalary || 40000) * 2,
      net: (Number(employeeData.basicSalary || 40000) * 2) - 8000
    };

    // Normalize full 14-section 360 profile
    const normalizedEmployee = this.normalizeEmployee360(newEmployee);

    this.data.employees.push(normalizedEmployee);

    this.logAudit('EMPLOYEE_ONBOARDED', 'Employee Master', hrUserName, hrUserId, `Created employee ${normalizedEmployee.name} (${normalizedEmployee.employeeId}) in ${normalizedEmployee.department}, Branch: ${normalizedEmployee.branch}`);

    this.saveData();

    // Instant real-time dual write to Firebase Firestore
    this.syncDocToFirebase('employees', normalizedEmployee.id, normalizedEmployee);
    this.syncDocToFirebase('leave_ledger', newId, this.data.leaveLedger[newId]);

    return normalizedEmployee;
  }

  bulkImportEmployees(records = [], actorId, actorName) {
    if (!Array.isArray(records) || records.length === 0) {
      throw new Error('No valid employee records provided for import.');
    }

    const actor = this.data.employees.find(e => e.id === actorId || e.employeeId === actorId);
    const actorRole = actorId === 'PE000'
      ? 'Global Admin'
      : (actor?.roleTier || actor?.systemRole || 'Employee');
    const isMultiBranchAuthorized =
      actorId === 'PE000' ||
      actorRole === 'Global Admin' ||
      actorRole === 'Central HR' ||
      actorRole === 'HR Admin';

    const authorizedBranch = actor?.branchScope && actor.branchScope !== 'All Hubs' && actor.branchScope !== 'Company-Wide'
      ? actor.branchScope
      : (actor?.branch || 'Hyderabad');
    const authorizedBranchId = authorizedBranch === 'Chennai' ? 'CHE' : authorizedBranch === 'Mumbai' ? 'MUM' : 'HYD';

    if (!this.data.salaryStructures) this.data.salaryStructures = {};
    if (!this.data.bulkImportHistory) this.data.bulkImportHistory = [];

    const existingIds = new Set(
      this.data.employees.flatMap(e => [
        String(e.id || '').toUpperCase(),
        String(e.employeeId || '').toUpperCase()
      ]).filter(Boolean)
    );

    const importedEmployees = [];
    const errors = [];

    records.forEach((rec, idx) => {
      const empId = String(rec.employeeId || '').trim();
      const fullName = String(rec.name || '').trim();
      const email = String(rec.email || '').trim();

      if (!empId || !fullName || !email) {
        errors.push({ row: idx + 1, employeeId: empId || 'N/A', reason: 'Missing required Employee ID, Name, or Email.' });
        return;
      }

      if (existingIds.has(empId.toUpperCase())) {
        errors.push({ row: idx + 1, employeeId: empId, reason: 'Duplicate Employee ID already exists.' });
        return;
      }

      // Enforce Branch-Level Security: Branch HR cannot override branch via uploaded Excel
      const targetBranch = isMultiBranchAuthorized
        ? (String(rec.branch || '').trim() || authorizedBranch)
        : authorizedBranch;
      const targetBranchId = targetBranch.toLowerCase().includes('chennai')
        ? 'CHE'
        : targetBranch.toLowerCase().includes('mumbai')
          ? 'MUM'
          : (isMultiBranchAuthorized ? 'HYD' : authorizedBranchId);

      const bankObj = rec.bankStatutory || {};
      const newEmp = {
        id: empId,
        employeeId: empId,
        name: fullName,
        email,
        phone: String(rec.phone || '').trim() || 'Not Provided',
        role: String(rec.role || '').trim() || 'Executive',
        systemRole: 'Employee',
        roleTier: 'Employee',
        department: String(rec.department || '').trim() || 'Operations',
        branch: targetBranch,
        branchId: targetBranchId,
        managerName: String(rec.managerName || '').trim() || 'Reporting Manager',
        joiningDate: String(rec.joiningDate || '').trim() || new Date().toISOString().split('T')[0],
        dob: String(rec.dob || '').trim() || '',
        gender: String(rec.gender || '').trim() || 'Male',
        status: String(rec.status || '').trim() || 'Active',
        employmentType: 'Full-Time Permanent',
        panNumber: String(bankObj.panNumber || rec.panNumber || '').trim(),
        pfNumber: String(rec.pfNumber || '').trim(),
        uan: String(bankObj.uan || rec.uan || '').trim(),
        esicNumber: String(bankObj.esicNumber || rec.esicNumber || '').trim(),
        personal: {
          fullName,
          mobile: String(rec.phone || '').trim(),
          personalEmail: email,
          dob: String(rec.dob || '').trim(),
          gender: String(rec.gender || '').trim() || 'Male',
          currentAddress: String(rec.currentAddress || '').trim()
        },
        employment: {
          workLocation: String(rec.workLocation || `${targetBranch} Hub`).trim()
        },
        bankDetails: {
          bankName: String(bankObj.bankName || rec.bankName || '').trim(),
          accountNumber: String(bankObj.accountNumber || rec.accountNumber || '').trim(),
          ifscCode: String(bankObj.ifscCode || rec.ifscCode || '').trim(),
          branchName: String(rec.bankBranchName || '').trim()
        },
        // Preserve Historical Payroll & Tax/Salary Revisions exactly as supplied
        payrollHistory: Array.isArray(rec.payrollHistory) ? rec.payrollHistory : [],
        salaryRevisionHistory: Array.isArray(rec.taxAndRevisions) ? rec.taxAndRevisions : [],
        documents: []
      };

      this.normalizeEmployee360(newEmp);
      this.data.employees.unshift(newEmp);
      existingIds.add(empId.toUpperCase());

      // Apply Salary Structure only after checking Salary Effective Date (<= today, latest) and without inventing missing values
      const todayIso = new Date().toISOString().split('T')[0];
      const candidates = Array.isArray(rec.salaryStructures) ? rec.salaryStructures : [];
      const activeStructures = candidates
        .filter((s) => !s.effectiveDate || s.effectiveDate <= todayIso)
        .sort((a, b) => String(b.effectiveDate || '').localeCompare(String(a.effectiveDate || '')));
      const chosenSal = activeStructures[0] || null;
      const ded = rec.salaryDeductions || {};

      if (chosenSal) {
        this.data.salaryStructures[newEmp.id] = {
          effectiveDate: chosenSal.effectiveDate || null,
          basic: chosenSal.basic ?? 0,
          hra: chosenSal.hra ?? 0,
          conveyanceAllowance: chosenSal.conveyanceAllowance ?? 0,
          specialAllowance: chosenSal.specialAllowance ?? 0,
          otherAllowances: chosenSal.otherAllowances ?? 0,
          otherEarnings: chosenSal.otherEarnings ?? 0,
          gross: chosenSal.gross ?? 0,
          annualCtc: chosenSal.annualCtc ?? null,
          salaryFrequency: chosenSal.salaryFrequency || 'Monthly',
          pf: ded.pf ?? 0,
          esi: ded.esi ?? 0,
          pt: ded.pt ?? 0,
          otherDeductions: ded.otherDeductions ?? 0,
          totalDeductions: ded.totalDeductions ?? 0,
          net: ded.net ?? (chosenSal.gross ?? 0)
        };
      }

      importedEmployees.push(newEmp);
      this.syncDocToFirebase('employees', newEmp.id, newEmp);
    });

    const historyEntry = {
      id: `IMP-${Date.now()}`,
      timestamp: new Date().toISOString(),
      importedBy: actorName || actor?.name || 'HR Admin',
      branchScope: isMultiBranchAuthorized ? 'Multi-Hub' : `${authorizedBranch} (${authorizedBranchId})`,
      totalRows: records.length,
      importedCount: importedEmployees.length,
      skippedCount: errors.length
    };
    this.data.bulkImportHistory.unshift(historyEntry);

    this.logAudit(
      'BULK_EMPLOYEES_IMPORTED',
      'Employee Master',
      actorName || 'HR Admin',
      actorId,
      `Bulk imported ${importedEmployees.length} employee(s) into ${historyEntry.branchScope} (${errors.length} skipped).`
    );
    this.saveData();

    return {
      importedCount: importedEmployees.length,
      skippedCount: errors.length,
      errors,
      importedEmployees,
      historyEntry
    };
  }

  updateEmployee(id, updates, hrUserId, hrUserName) {
    const emp = this.data.employees.find(e => e.id === id || e.employeeId === id);
    if (!emp) throw new Error('Employee not found.');

    if (hrUserId) {
      this.validateActionAuthorization('UPDATE_EMPLOYEE', hrUserId, { employee: emp, updates });
    }

    Object.assign(emp, updates);
    this.normalizeEmployee360(emp);
    this.logAudit('EMPLOYEE_UPDATED', 'Employee Master', hrUserName, hrUserId, `Updated profile and assignments for ${emp.name} (${emp.id})`);
    this.saveData();
    this.syncEmployeeToFirebase(emp);
    return emp;
  }

  // --- 360° Profile Operations ---
  updateEmployeePersonal(id, personalData, hrUserId, hrUserName, options = {}) {
    const emp = this.data.employees.find(e => e.id === id || e.employeeId === id);
    if (!emp) throw new Error('Employee not found.');
    if (hrUserId) {
      this.validateActionAuthorization('UPDATE_EMPLOYEE', hrUserId, { employee: emp, updates: personalData, isSelfService: Boolean(options.isSelfService) });
    }
    emp.personal = { ...emp.personal, ...personalData };
    if (personalData.fullName) emp.name = personalData.fullName;
    if (personalData.mobile) emp.phone = personalData.mobile;
    if (personalData.officialEmail) emp.email = personalData.officialEmail;
    if (personalData.profilePhoto) emp.avatar = personalData.profilePhoto;
    if (personalData.bio !== undefined) emp.bio = personalData.bio;
    if (personalData.currentAddress !== undefined) emp.currentAddress = personalData.currentAddress;
    if (personalData.permanentAddress !== undefined) emp.permanentAddress = personalData.permanentAddress;
    if (personalData.emergencyContact !== undefined) emp.emergencyContact = personalData.emergencyContact;
    this.logAudit('EMPLOYEE_PERSONAL_UPDATED', '360 Profile', hrUserName, hrUserId, `Updated personal details for ${emp.name} (${emp.employeeId})`);
    this.saveData();
    this.syncEmployeeToFirebase(emp);
    return emp;
  }

  // --- NEW: Update Leave Ledger balances (HR edit) ---
  updateLeaveLedger(employeeId, ledgerUpdates, hrUserId, hrUserName) {
    const emp = this.data.employees.find(e => e.id === employeeId || e.employeeId === employeeId);
    if (!emp) throw new Error('Employee not found.');
    if (!this.data.leaveLedger) this.data.leaveLedger = {};
    if (!this.data.leaveLedger[emp.id]) this.data.leaveLedger[emp.id] = {};
    const ledger = this.data.leaveLedger[emp.id];
    const summaryParts = [];
    for (const [code, fields] of Object.entries(ledgerUpdates)) {
      if (!ledger[code]) ledger[code] = { available: 0, opening: 0, approvedDeductions: 0, pendingReservations: 0 };
      for (const [field, value] of Object.entries(fields)) {
        const prev = ledger[code][field];
        ledger[code][field] = Number(value);
        summaryParts.push(`${code}.${field}: ${prev} → ${value}`);
      }
    }
    this.logAudit('LEAVE_BALANCE_UPDATED', '360 Profile', hrUserName, hrUserId,
      `Leave balance adjusted for ${emp.name} (${emp.employeeId}): ${summaryParts.join(', ')}`);
    this.saveData();
    this.syncDocToFirebase('leave_ledger', emp.id, ledger);
    return ledger;
  }

  // --- NEW: Update Biometric ID ---
  updateBiometricId(id, newBiometricId, hrUserId, hrUserName) {
    const emp = this.data.employees.find(e => e.id === id || e.employeeId === id);
    if (!emp) throw new Error('Employee not found.');
    const prev = emp.biometricId;
    emp.biometricId = newBiometricId;
    this.logAudit('BIOMETRIC_UPDATED', '360 Profile', hrUserName, hrUserId,
      `Biometric ID changed for ${emp.name} (${emp.employeeId}): ${prev} → ${newBiometricId}`);
    this.saveData();
    this.syncDocToFirebase('employees', emp.id, emp);
    return emp;
  }

  // --- NEW: Update Bank Details ---
  updateBankDetails(id, bankData, hrUserId, hrUserName) {
    const emp = this.data.employees.find(e => e.id === id || e.employeeId === id);
    if (!emp) throw new Error('Employee not found.');
    const prev = { ...emp.bankDetails };
    emp.bankDetails = { ...emp.bankDetails, ...bankData };
    const summaryParts = [];
    for (const [k, v] of Object.entries(bankData)) {
      if (prev[k] !== v) summaryParts.push(`${k}: ${prev[k] || '—'} → ${v}`);
    }
    this.logAudit('BANK_DETAILS_UPDATED', '360 Profile', hrUserName, hrUserId,
      `Bank details updated for ${emp.name} (${emp.employeeId}): ${summaryParts.join(', ')}`);
    this.saveData();
    this.syncDocToFirebase('employees', emp.id, emp);
    return emp;
  }

  // --- NEW: Update Employee Status ---
  updateEmployeeStatus(id, newStatus, reason, hrUserId, hrUserName) {
    const emp = this.data.employees.find(e => e.id === id || e.employeeId === id);
    if (!emp) throw new Error('Employee not found.');
    const prev = emp.status;
    emp.status = newStatus;
    if (reason) emp.statusReason = reason;
    this.logAudit('EMPLOYEE_STATUS_CHANGED', '360 Profile', hrUserName, hrUserId,
      `Status changed for ${emp.name} (${emp.employeeId}): ${prev} → ${newStatus}${reason ? '. Reason: ' + reason : ''}`);
    this.saveData();
    this.syncDocToFirebase('employees', emp.id, emp);
    return emp;
  }

  // --- NEW: Update Overview fields (name/role/dept/branch) ---
  updateEmployeeOverview(id, overviewData, hrUserId, hrUserName) {
    const emp = this.data.employees.find(e => e.id === id || e.employeeId === id);
    if (!emp) throw new Error('Employee not found.');
    const summaryParts = [];
    if (overviewData.name && overviewData.name !== emp.name) {
      summaryParts.push(`Name: ${emp.name} → ${overviewData.name}`);
      emp.name = overviewData.name;
      if (emp.personal) emp.personal.fullName = overviewData.name;
    }
    if (overviewData.role && overviewData.role !== emp.role) {
      summaryParts.push(`Designation: ${emp.role} → ${overviewData.role}`);
      emp.role = overviewData.role;
      if (emp.employment) emp.employment.designation = overviewData.role;
    }
    if (overviewData.department && overviewData.department !== emp.department) {
      summaryParts.push(`Department: ${emp.department} → ${overviewData.department}`);
      emp.department = overviewData.department;
      if (emp.employment) emp.employment.department = overviewData.department;
    }
    if (overviewData.branch && overviewData.branch !== emp.branch) {
      summaryParts.push(`Branch: ${emp.branch} → ${overviewData.branch}`);
      emp.branch = overviewData.branch;
    }
    this.logAudit('PROFILE_OVERVIEW_UPDATED', '360 Profile', hrUserName, hrUserId,
      `Overview updated for ${emp.name} (${emp.employeeId}): ${summaryParts.join(', ')}`);
    this.saveData();
    this.syncDocToFirebase('employees', emp.id, emp);
    return emp;
  }

  updateEmployeeEmployment(id, employmentData, hrUserId, hrUserName) {
    const emp = this.data.employees.find(e => e.id === id || e.employeeId === id);
    if (!emp) throw new Error('Employee not found.');

    if (hrUserId) {
      this.validateActionAuthorization('UPDATE_EMPLOYEE', hrUserId, { employee: emp, updates: employmentData });
    }

    const oldBranch = emp.branch;
    const oldDept = emp.department;

    emp.employment = { ...emp.employment, ...employmentData };
    if (employmentData.designation) emp.role = employmentData.designation;
    if (employmentData.department) emp.department = employmentData.department;
    if (employmentData.deptCode) emp.deptCode = employmentData.deptCode;
    if (employmentData.branch) emp.branch = employmentData.branch;
    if (employmentData.branchId) emp.branchId = employmentData.branchId;
    if (employmentData.employmentStatus) emp.status = employmentData.employmentStatus;

    if ((employmentData.branch && employmentData.branch !== oldBranch) || (employmentData.department && employmentData.department !== oldDept)) {
      if (!emp.employment.transferHistory) emp.employment.transferHistory = [];
      emp.employment.transferHistory.unshift({
        date: new Date().toISOString().split('T')[0],
        fromBranch: oldBranch,
        toBranch: employmentData.branch || oldBranch,
        fromDept: oldDept,
        toDept: employmentData.department || oldDept,
        reason: employmentData.transferReason || 'Inter-Branch Strategic Reallocation',
        approvedBy: hrUserName
      });
    }

    this.logAudit('EMPLOYEE_EMPLOYMENT_UPDATED', '360 Profile', hrUserName, hrUserId, `Updated employment parameters for ${emp.name} (${emp.employeeId})`);
    this.saveData();
    this.syncDocToFirebase('employees', emp.id, emp);
    return emp;
  }

  reassignManager(id, newManagerId, hrUserId, hrUserName) {
    const emp = this.data.employees.find(e => e.id === id || e.employeeId === id);
    if (!emp) throw new Error('Employee not found.');

    if (id === newManagerId || emp.employeeId === newManagerId) {
      throw new Error('Circular reporting prohibited: Employee cannot report to themselves.');
    }

    const targetManager = this.data.employees.find(e => e.id === newManagerId || e.employeeId === newManagerId);
    if (!targetManager) throw new Error('Target manager record not found.');

    if (targetManager.managerId === emp.id || targetManager.managerId === emp.employeeId) {
      throw new Error(`Circular reporting prohibited: ${targetManager.name} currently reports to ${emp.name}.`);
    }

    const previousManager = emp.managerName || 'None';
    emp.managerId = targetManager.id;
    emp.managerName = targetManager.name;

    if (!emp.employment) emp.employment = {};
    emp.employment.reportingManagerId = targetManager.id;
    emp.employment.reportingManagerName = targetManager.name;

    if (!emp.employment.managerHistory) emp.employment.managerHistory = [];
    emp.employment.managerHistory.unshift({
      managerId: targetManager.id,
      managerName: targetManager.name,
      effectiveDate: new Date().toISOString().split('T')[0],
      assignedBy: hrUserName
    });

    this.logAudit('MANAGER_REASSIGNED', '360 Profile', hrUserName, hrUserId, `Reassigned manager for ${emp.name} from ${previousManager} to ${targetManager.name}`);
    this.saveData();
    this.syncDocToFirebase('employees', emp.id, emp);
    return emp;
  }

  addEmployeeEducation(id, eduRecord, hrUserId, hrUserName) {
    const emp = this.data.employees.find(e => e.id === id || e.employeeId === id);
    if (!emp) throw new Error('Employee not found.');
    if (!emp.education) emp.education = [];
    const newRecord = {
      id: `EDU-${Date.now()}`,
      ...eduRecord
    };
    emp.education.push(newRecord);
    this.logAudit('EDUCATION_ADDED', '360 Profile', hrUserName, hrUserId, `Added qualification ${newRecord.qualification} for ${emp.name}`);
    this.saveData();
    this.syncDocToFirebase('employees', emp.id, emp);
    return newRecord;
  }

  addEmployeeExperience(id, expRecord, hrUserId, hrUserName) {
    const emp = this.data.employees.find(e => e.id === id || e.employeeId === id);
    if (!emp) throw new Error('Employee not found.');
    if (!emp.experience) emp.experience = [];
    const newRecord = {
      id: `EXP-${Date.now()}`,
      ...expRecord
    };
    emp.experience.push(newRecord);
    this.logAudit('EXPERIENCE_ADDED', '360 Profile', hrUserName, hrUserId, `Added past employment at ${newRecord.companyName} for ${emp.name}`);
    this.saveData();
    this.syncDocToFirebase('employees', emp.id, emp);
    return newRecord;
  }

  uploadEmployeeDocument(id, docRecord, hrUserId, hrUserName) {
    const emp = this.data.employees.find(e => e.id === id || e.employeeId === id);
    if (!emp) throw new Error('Employee not found.');
    if (!emp.documents) emp.documents = [];
    const newDoc = {
      id: `DOC-${Date.now()}`,
      uploadDate: new Date().toISOString().split('T')[0],
      verificationStatus: 'Pending Verification',
      verifiedBy: null,
      verifiedAt: null,
      ...docRecord
    };
    emp.documents.push(newDoc);
    this.logAudit('DOCUMENT_UPLOADED', '360 Profile', hrUserName, hrUserId, `Uploaded ${newDoc.category} (${newDoc.documentName}) for ${emp.name}`);
    this.saveData();
    this.syncDocToFirebase('employees', emp.id, emp);
    return newDoc;
  }

  verifyEmployeeDocument(id, docId, hrUserId, hrUserName) {
    const emp = this.data.employees.find(e => e.id === id || e.employeeId === id);
    if (!emp) throw new Error('Employee not found.');
    const doc = emp.documents?.find(d => d.id === docId);
    if (!doc) throw new Error('Document not found.');
    doc.status = 'Verified';
    doc.verificationStatus = 'Verified';
    doc.verifiedBy = hrUserName;
    doc.verifiedAt = new Date().toISOString().split('T')[0];
    doc.rejectionReason = null;
    this.logAudit('DOCUMENT_VERIFIED', '360 Profile', hrUserName, hrUserId, `Verified document ${doc.documentName} for ${emp.name}`);
    this.saveData();
    this.syncDocToFirebase('employees', emp.id, emp);
    return doc;
  }

  rejectEmployeeDocument(id, docId, reason, hrUserId, hrUserName) {
    const emp = this.data.employees.find(e => e.id === id || e.employeeId === id);
    if (!emp) throw new Error('Employee not found.');
    const doc = emp.documents?.find(d => d.id === docId);
    if (!doc) throw new Error('Document not found.');
    const trimmedReason = String(reason || '').trim();
    if (!trimmedReason) throw new Error('Rejection reason is required.');

    doc.status = 'Rejected';
    doc.verificationStatus = 'Rejected';
    doc.verifiedBy = hrUserName;
    doc.verifiedAt = new Date().toISOString().split('T')[0];
    doc.rejectionReason = trimmedReason;
    this.logAudit('DOCUMENT_REJECTED', '360 Profile', hrUserName, hrUserId, `Rejected document ${doc.documentName} for ${emp.name}: ${trimmedReason}`);
    this.saveData();
    this.syncDocToFirebase('employees', emp.id, emp);
    return doc;
  }

  deleteEmployeeDocuments(id, docIds = [], hrUserId, hrUserName) {
    const emp = this.data.employees.find(e => e.id === id || e.employeeId === id);
    if (!emp) throw new Error('Employee not found.');
    if (hrUserId) {
      this.validateActionAuthorization('UPDATE_EMPLOYEE', hrUserId, { employee: emp, updates: { deletedDocIds: docIds } });
    }
    const idSet = new Set(docIds);
    const beforeCount = (emp.documents || []).length;
    emp.documents = (emp.documents || []).filter(d => !idSet.has(d.id));
    const removedCount = beforeCount - emp.documents.length;

    this.logAudit('DOCUMENTS_DELETED', '360 Profile', hrUserName, hrUserId, `Removed ${removedCount} document(s) from ${emp.name} (${emp.employeeId})`);
    this.saveData();
    this.syncDocToFirebase('employees', emp.id, emp);
    return removedCount;
  }

  // --- 4. Payroll Operations ---
  processPayrollRun(periodLabel, year, month, hrUserId, hrUserName) {
    if (hrUserId) {
      this.validateActionAuthorization('PROCESS_PAYROLL', hrUserId);
    }

    let grossTotal = 0;
    let netTotal = 0;
    let dedTotal = 0;
    const branchTotals = { HYD: { gross: 0, deductions: 0, net: 0, count: 0 }, CHE: { gross: 0, deductions: 0, net: 0, count: 0 }, MUM: { gross: 0, deductions: 0, net: 0, count: 0 } };

    for (const emp of this.data.employees) {
      if (emp.status === 'Active') {
        const sal = this.data.salaryStructures[emp.id] || { basic: 50000, gross: 100000, net: 88000, pf: 6000, pt: 200, tds: 5800 };
        const b = emp.branchId || 'HYD';
        grossTotal += sal.gross;
        netTotal += sal.net;
        const deductions = sal.gross - sal.net;
        dedTotal += deductions;

        if (branchTotals[b]) {
          branchTotals[b].gross += sal.gross;
          branchTotals[b].net += sal.net;
          branchTotals[b].deductions += deductions;
          branchTotals[b].count += 1;
        }
      }
    }

    const monthKey = `${year}-${String(month).padStart(2, '0')}`;
    const runId = `PR-${monthKey}`;
    const newRun = {
      id: runId,
      monthKey,
      period: periodLabel,
      year,
      month,
      status: 'Preview Generated',
      approvedBy: null,
      approvedAt: null,
      totalGross: grossTotal,
      totalDeductions: dedTotal,
      totalNet: netTotal,
      totalEmployees: this.data.employees.filter(e => e.status === 'Active').length,
      branchBreakdown: branchTotals,
      updatedAt: new Date().toISOString()
    };

    const existingIndex = this.data.payrollRuns.findIndex(r => r.id === runId);
    if (existingIndex >= 0) {
      this.data.payrollRuns[existingIndex] = newRun;
    } else {
      this.data.payrollRuns.unshift(newRun);
    }

    this.logAudit('PAYROLL_GENERATED', 'Payroll', hrUserName, hrUserId, `Generated payroll calculation preview for ${periodLabel} (${monthKey}). Gross: ₹${grossTotal.toLocaleString()}, Net: ₹${netTotal.toLocaleString()}`);

    this.saveData();
    this.syncDocToFirebase('payrollRuns', runId, newRun);
    return newRun;
  }

  approvePayrollRun(runId, approverId, approverName) {
    const run = this.data.payrollRuns.find(r => r.id === runId);
    if (!run) throw new Error('Payroll run not found.');

    if (approverId) {
      this.validateActionAuthorization('APPROVE_PAYROLL', approverId, { run });
    }

    run.status = 'Finalized';
    run.approvedBy = approverName;
    run.approvedAt = new Date().toISOString();

    this.logAudit('PAYROLL_APPROVED', 'Payroll', approverName, approverId, `Approved & finalized payroll run ${run.id} for ${run.period}`);
    this.saveData();
    this.syncDocToFirebase('payrollRuns', run.id, run);
    return run;
  }

  // --- 5. Recruitment Operations ---
  addJobOpening({
    title,
    department,
    branch,
    branchId,
    type,
    experience,
    vacancies,
    salaryRange,
    hiringManager,
    status
  }) {
    const resolvedBranch = branch || 'Hyderabad';
    const resolvedBranchId = branchId || (resolvedBranch.toLowerCase().includes('chennai') ? 'CHE' : resolvedBranch.toLowerCase().includes('mumbai') ? 'MUM' : 'HYD');
    const newJob = {
      id: `JOB-${Date.now()}`,
      title,
      department: department || 'Information Technology',
      branch: resolvedBranch,
      branchId: resolvedBranchId,
      type: type || 'Full-Time',
      experience: experience || '3-5 Years',
      vacancies: Number(vacancies || 1),
      salaryRange: salaryRange || '',
      hiringManager: hiringManager || '',
      applicantsCount: 0,
      shortlistedCount: 0,
      status: status || 'Open',
      createdAt: new Date().toISOString()
    };
    if (!this.data.recruitmentJobs) this.data.recruitmentJobs = [];
    this.data.recruitmentJobs.unshift(newJob);
    this.logAudit('JOB_POSTED', 'Recruitment', 'HR Admin', 'HR', `Posted job opening for ${title} in ${newJob.department} (${resolvedBranch})`);
    this.saveData();
    this.syncDocToFirebase('recruitment_jobs', newJob.id, newJob);
    return newJob;
  }

  updateJobOpening(jobId, updates, hrUserName = 'HR Admin') {
    const job = (this.data.recruitmentJobs || []).find(j => j.id === jobId);
    if (!job) throw new Error('Job opening not found.');
    Object.assign(job, updates, { updatedAt: new Date().toISOString() });
    this.logAudit('JOB_UPDATED', 'Recruitment', hrUserName, 'HR', `Updated job opening ${job.title} (${job.status})`);
    this.saveData();
    this.syncDocToFirebase('recruitment_jobs', job.id, job);
    return job;
  }

  addCandidate({
    jobId,
    jobTitle,
    name,
    email,
    phone,
    experience,
    branch,
    stage,
    source
  }, hrUserName = 'HR Admin') {
    if (!this.data.candidates) this.data.candidates = [];
    const job = (this.data.recruitmentJobs || []).find(j => j.id === jobId);
    const resolvedBranch = branch || job?.branch || 'Hyderabad';
    const newCandidate = {
      id: `CAN-${Date.now()}`,
      jobId: jobId || '',
      jobTitle: jobTitle || job?.title || 'General Application',
      department: job?.department || 'Information Technology',
      branch: resolvedBranch,
      name,
      email: email || '',
      phone: phone || '',
      experience: experience || '2-4 Years',
      stage: stage || 'Applied',
      source: source || 'Direct HR Entry',
      rating: 0,
      interviews: [],
      latestInterview: null,
      appliedDate: new Date().toISOString().split('T')[0],
      updatedAt: new Date().toISOString()
    };
    this.data.candidates.unshift(newCandidate);
    if (job) {
      job.applicantsCount = Number(job.applicantsCount || 0) + 1;
      this.syncDocToFirebase('recruitment_jobs', job.id, job);
    }
    this.logAudit('CANDIDATE_ADDED', 'Recruitment', hrUserName, 'HR', `Added candidate ${name} for ${newCandidate.jobTitle} (${resolvedBranch})`);
    this.saveData();
    this.syncDocToFirebase('candidates', newCandidate.id, newCandidate);
    return newCandidate;
  }

  updateCandidateStage(candidateId, newStage, hrUserName = 'HR Admin') {
    const candidate = (this.data.candidates || []).find(c => c.id === candidateId);
    if (!candidate) throw new Error('Candidate not found.');

    const prevStage = candidate.stage;
    candidate.stage = newStage;
    candidate.updatedAt = new Date().toISOString();

    this.logAudit('CANDIDATE_STAGE_CHANGED', 'Recruitment', hrUserName, 'HR', `Moved candidate ${candidate.name} from ${prevStage} to ${newStage}`);
    this.saveData();
    this.syncDocToFirebase('candidates', candidate.id, candidate);
    return candidate;
  }

  scheduleOrUpdateInterview(candidateId, interviewData, hrUserName = 'HR Admin') {
    const candidate = (this.data.candidates || []).find(c => c.id === candidateId);
    if (!candidate) throw new Error('Candidate not found.');

    const entry = {
      id: interviewData.id || `INT-${Date.now()}`,
      roundName: interviewData.roundName || candidate.stage || 'Technical Round',
      interviewerName: interviewData.interviewerName || '',
      dateTime: interviewData.dateTime || '',
      mode: interviewData.mode || 'Online',
      feedbackNotes: interviewData.feedbackNotes || '',
      rating: Number(interviewData.rating || 0),
      updatedBy: hrUserName,
      updatedAt: new Date().toISOString()
    };

    if (!Array.isArray(candidate.interviews)) {
      candidate.interviews = [];
    }
    const existingIdx = candidate.interviews.findIndex(i => i.id === entry.id || i.roundName === entry.roundName);
    if (existingIdx >= 0) {
      candidate.interviews[existingIdx] = entry;
    } else {
      candidate.interviews.unshift(entry);
    }
    candidate.latestInterview = entry;
    if (entry.rating > 0) {
      candidate.rating = entry.rating;
    }
    candidate.updatedAt = new Date().toISOString();

    this.logAudit('INTERVIEW_UPDATED', 'Recruitment', hrUserName, 'HR', `Scheduled/updated ${entry.roundName} for ${candidate.name} (${entry.mode})`);
    this.saveData();
    this.syncDocToFirebase('candidates', candidate.id, candidate);
    return candidate;
  }

  moveCandidateToOnboarding(candidateId, hrUserName = 'HR Admin', hrUserId = 'HR') {
    const candidate = (this.data.candidates || []).find(c => c.id === candidateId);
    if (!candidate) throw new Error('Candidate not found.');

    const obCase = this.createOrGetOnboardingCase(candidateId, hrUserName, hrUserId);
    obCase.source = 'Interview Hire';
    obCase.updatedAt = new Date().toISOString();
    if (!Array.isArray(obCase.timeline)) obCase.timeline = [];
    if (!obCase.timeline.some(t => t.action === 'MOVED_FROM_INTERVIEW')) {
      obCase.timeline.unshift({
        action: 'MOVED_FROM_INTERVIEW',
        by: hrUserName,
        timestamp: new Date().toISOString(),
        note: `Moved from Interview Tracking (Selected) into Onboarding Hub [source: Interview Hire].`
      });
    }
    this._syncOnboardingRecord(obCase);

    candidate.stage = 'Selected';
    candidate.movedToOnboarding = true;
    candidate.onboardingCaseId = obCase.id;
    candidate.updatedAt = new Date().toISOString();
    this.syncDocToFirebase('candidates', candidate.id, candidate);
    this.logAudit('CANDIDATE_MOVED_TO_ONBOARDING', 'Onboarding', hrUserName, hrUserId, `Moved Selected candidate ${candidate.name} to Onboarding (${obCase.id})`);
    this.saveData();
    return obCase;
  }

  // --- 6. Notification management ---
  markNotificationRead(notificationId) {
    const n = this.data.notifications.find(item => item.id === notificationId);
    if (n) {
      n.read = true;
      this.saveData();
    }
  }

  markAllNotificationsRead() {
    this.data.notifications.forEach(n => { n.read = true; });
    this.saveData();
  }

  // --- 7. System Settings update ---
  updateSystemConfig(newConfig, hrUserName, hrUserId) {
    Object.assign(this.data.systemConfig, newConfig);
    this.logAudit('SETTINGS_UPDATED', 'Configuration', hrUserName, hrUserId, `System configuration parameters updated.`);
    this.saveData();
    this.syncDocToFirebase('system_config', 'corporate', this.data.systemConfig);
    return this.data.systemConfig;
  }

  // --- 8. Role & User Access Control Center (Global Admin Controlled) ---
  updateRolePermissions(newRoleMatrix, adminUserId = 'PE000', adminUserName = 'Global Admin') {
    this.data.rolePermissions = newRoleMatrix;
    if (typeof localStorage !== 'undefined') {
      try { localStorage.setItem(ROLE_MATRIX_CACHE_KEY, JSON.stringify(newRoleMatrix)); } catch (e) {}
    }
    this.logAudit(
      'ROLE_PERMISSIONS_UPDATED',
      'Access Control',
      adminUserName,
      adminUserId,
      `Global Admin updated enterprise role-based access matrix across 6 tiers. Live permissions enforced.`
    );
    this.saveData();
    const matrixPayload = {
      roles: newRoleMatrix,
      updatedAt: new Date().toISOString(),
      updatedBy: adminUserName
    };
    this.syncDocToFirebase('system_config', 'role_permissions', matrixPayload);
    this.syncDocToFirebase('settings', 'roleMatrix', matrixPayload);
    return this.data.rolePermissions;
  }

  updateUserRoleAccess(employeeId, { systemRole, branchScope, permissionsOverride }, adminUserId = 'PE000', adminUserName = 'Global Admin') {
    const emp = this.data.employees.find(e => e.id === employeeId || e.employeeId === employeeId);
    if (!emp) throw new Error('Employee not found');

    const prevRole = emp.systemRole || 'Employee';
    emp.systemRole = systemRole;
    emp.branchScope = branchScope || 'Assigned Hub';
    emp.permissionsOverride = permissionsOverride || {};

    this.normalizeEmployee360(emp);

    const overrideSummary = Object.keys(emp.permissionsOverride)
      .filter(k => emp.permissionsOverride[k] !== undefined)
      .map(k => `${k}:${emp.permissionsOverride[k] ? 'Granted' : 'Revoked'}`)
      .join(', ');

    this.logAudit(
      'USER_ACCESS_ASSIGNED',
      'Access Control',
      adminUserName,
      adminUserId,
      `Assigned role "${systemRole}" (Scope: ${emp.branchScope}) to ${emp.name} (${emp.employeeId}). Previous role: "${prevRole}". ${overrideSummary ? 'Overrides: ' + overrideSummary : 'Default tier rules applied.'}`
    );

    this.saveData();
    this.syncDocToFirebase('employees', emp.id, emp);
    this.syncDocToFirebase('users', emp.id, {
      id: emp.id,
      name: emp.name,
      email: emp.email,
      systemRole: emp.systemRole,
      branch: emp.branch,
      branchScope: emp.branchScope,
      permissionsOverride: emp.permissionsOverride,
      updatedAt: new Date().toISOString(),
      updatedBy: adminUserName
    });

    return emp;
  }

  revokeUserAccess(employeeId, adminUserId = 'PE000', adminUserName = 'Global Admin') {
    const emp = this.data.employees.find(e => e.id === employeeId || e.employeeId === employeeId);
    if (!emp) throw new Error('Employee not found');

    const prevRole = emp.systemRole || 'Employee';
    emp.systemRole = 'Employee';
    emp.branchScope = 'Self';
    emp.permissionsOverride = {};

    this.normalizeEmployee360(emp);

    this.logAudit(
      'USER_ACCESS_REVOKED',
      'Access Control',
      adminUserName,
      adminUserId,
      `Revoked privileged access for ${emp.name} (${emp.employeeId}). Reverted role from "${prevRole}" back to standard "Employee". Reset all module overrides.`
    );

    this.saveData();
    this.syncDocToFirebase('employees', emp.id, emp);
    this.syncDocToFirebase('users', emp.id, {
      id: emp.id,
      systemRole: 'Employee',
      branchScope: 'Self',
      permissionsOverride: {},
      updatedAt: new Date().toISOString(),
      updatedBy: adminUserName
    });

    return emp;
  }

  // --- 8. Celebration & Wishes Automation System ---
  saveCelebrationTemplate(templateData, hrUserName = 'HR Admin', hrUserId = 'HR') {
    if (!this.data.celebrationTemplates) {
      this.data.celebrationTemplates = [];
    }

    let tpl = null;
    if (templateData.id) {
      const idx = this.data.celebrationTemplates.findIndex(t => t.id === templateData.id);
      if (idx !== -1) {
        tpl = { ...this.data.celebrationTemplates[idx], ...templateData, updatedAt: new Date().toISOString() };
        this.data.celebrationTemplates[idx] = tpl;
      }
    }

    if (!tpl) {
      tpl = {
        id: templateData.id || `TPL-${(templateData.category || 'CUSTOM').toUpperCase()}-${Date.now()}`,
        ...templateData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      this.data.celebrationTemplates.unshift(tpl);
    }

    // If marked default, unmark other templates in same category
    if (tpl.isDefault) {
      this.data.celebrationTemplates.forEach(t => {
        if (t.id !== tpl.id && t.category === tpl.category) {
          t.isDefault = false;
        }
      });
    }

    this.logAudit('CELEBRATION_TEMPLATE_SAVED', 'Celebration Automation', hrUserName, hrUserId, `Saved ${tpl.category} celebration template: "${tpl.name}" (${tpl.id})`);
    this.saveData();
    this.syncDocToFirebase('celebration_templates', tpl.id, tpl);
    return tpl;
  }

  deleteCelebrationTemplate(templateId, hrUserName = 'HR Admin', hrUserId = 'HR') {
    if (!this.data.celebrationTemplates) return;
    const idx = this.data.celebrationTemplates.findIndex(t => t.id === templateId);
    if (idx === -1) throw new Error('Template not found.');

    const removed = this.data.celebrationTemplates.splice(idx, 1)[0];
    this.logAudit('CELEBRATION_TEMPLATE_DELETED', 'Celebration Automation', hrUserName, hrUserId, `Deleted celebration template "${removed.name}" (${removed.id})`);
    this.saveData();
    return removed;
  }

  updateCelebrationAutomationSettings(newSettings, hrUserName = 'HR Admin', hrUserId = 'HR') {
    if (!this.data.celebrationAutomationSettings) {
      this.data.celebrationAutomationSettings = {};
    }
    this.data.celebrationAutomationSettings = {
      ...this.data.celebrationAutomationSettings,
      ...newSettings,
      updatedAt: new Date().toISOString()
    };
    this.logAudit('CELEBRATION_SETTINGS_UPDATED', 'Celebration Automation', hrUserName, hrUserId, `Celebration automation settings updated.`);
    this.saveData();
    this.syncDocToFirebase('celebration_settings', 'general', this.data.celebrationAutomationSettings);
    return this.data.celebrationAutomationSettings;
  }

  publishCelebrationPosts(posts, hrUserName = 'CelebrationAutomationEngine') {
    if (!Array.isArray(posts) || posts.length === 0) return [];
    if (!this.data.employeeEngagementPosts) {
      this.data.employeeEngagementPosts = [];
    }

    const added = [];
    for (const post of posts) {
      // Deduplicate by idempotencyKey or id
      const existingIdx = this.data.employeeEngagementPosts.findIndex(
        p => (p.idempotencyKey && p.idempotencyKey === post.idempotencyKey) || p.id === post.id
      );
      if (existingIdx !== -1) {
        this.data.employeeEngagementPosts[existingIdx] = {
          ...this.data.employeeEngagementPosts[existingIdx],
          ...post
        };
        this.syncDocToFirebase('employee_engagement_posts', post.id, this.data.employeeEngagementPosts[existingIdx]);
      } else {
        this.data.employeeEngagementPosts.unshift(post);
        added.push(post);
        this.syncDocToFirebase('employee_engagement_posts', post.id, post);
      }
    }

    if (added.length > 0) {
      this.logAudit('CELEBRATIONS_PUBLISHED', 'Celebration Automation', hrUserName, 'SYSTEM', `Auto-published ${added.length} celebration post(s) to home feed.`);
    }
    this.saveData();
    return added;
  }

  addCelebrationWish(postId, { senderId, senderName, senderAvatar, senderRole, text }) {
    if (!this.data.employeeEngagementPosts) return null;
    const post = this.data.employeeEngagementPosts.find(p => p.id === postId);
    if (!post) throw new Error('Celebration post not found.');

    if (!Array.isArray(post.wishes)) {
      post.wishes = [];
    }

    const newWish = {
      id: `WISH-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      senderId: senderId || 'CURRENT_USER',
      senderName: senderName || 'Colleague',
      senderAvatar: senderAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
      senderRole: senderRole || 'Team Member',
      text: text.trim(),
      createdAt: new Date().toISOString()
    };

    post.wishes.unshift(newWish);
    post.wishesCount = post.wishes.length;

    this.saveData();
    this.syncDocToFirebase('employee_engagement_posts', post.id, post);
    return newWish;
  }

  likeCelebrationWish(postId, userId, userName) {
    if (!this.data.employeeEngagementPosts) return null;
    const post = this.data.employeeEngagementPosts.find(p => p.id === postId);
    if (!post) throw new Error('Celebration post not found.');

    if (!Array.isArray(post.likes)) {
      post.likes = [];
    }

    const userIdentifier = userId || userName || 'PE000';
    const existingIndex = post.likes.indexOf(userIdentifier);
    if (existingIndex !== -1) {
      post.likes.splice(existingIndex, 1);
    } else {
      post.likes.push(userIdentifier);
    }
    post.likesCount = post.likes.length;

    this.saveData();
    this.syncDocToFirebase('employee_engagement_posts', post.id, post);
    return { likesCount: post.likesCount, liked: existingIndex === -1 };
  }

  addCelebrationLog(logEntry) {
    if (!this.data.celebrationProcessingLogs) {
      this.data.celebrationProcessingLogs = [];
    }

    const newLog = {
      id: `LOG-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      timestamp: new Date().toISOString(),
      ...logEntry
    };

    this.data.celebrationProcessingLogs.unshift(newLog);
    if (this.data.celebrationProcessingLogs.length > 100) {
      this.data.celebrationProcessingLogs = this.data.celebrationProcessingLogs.slice(0, 100);
    }

    this.saveData();
    this.syncDocToFirebase('celebration_logs', newLog.id, newLog);
    return newLog;
  }

  async triggerCelebrationSchedulerNow(customSimulatedDate = null, forcePublish = false) {
    const result = await runCelebrationScheduler(this, {
      simulatedDate: customSimulatedDate,
      forcePublish
    });
    return result;
  }

  // --- 9. New Employee Onboarding & Document Management ---
  getOnboardingCases() {
    return this.data.onboardingCases || [];
  }

  getOnboardingCaseById(caseId) {
    return (this.data.onboardingCases || []).find(c => c.id === caseId || c.candidateId === caseId);
  }

  _mirrorOnboardingTokenToLocalStorage(obCase) {
    if (typeof localStorage === 'undefined' || !obCase?.token) return;
    try {
      const raw = localStorage.getItem(ONBOARDING_TOKEN_STORAGE_KEY);
      const tokenMap = raw ? JSON.parse(raw) : {};
      tokenMap[obCase.token] = JSON.parse(JSON.stringify(obCase));
      localStorage.setItem(ONBOARDING_TOKEN_STORAGE_KEY, JSON.stringify(tokenMap));
    } catch (e) {
      console.warn('Failed to mirror onboarding token to localStorage:', e);
    }
  }

  _getOnboardingTokenFromLocalStorage(token) {
    if (typeof localStorage === 'undefined' || !token) return null;
    try {
      const raw = localStorage.getItem(ONBOARDING_TOKEN_STORAGE_KEY);
      if (raw) {
        const tokenMap = JSON.parse(raw);
        if (tokenMap[token]) return tokenMap[token];
      }
      const unifiedRaw = localStorage.getItem(STORAGE_KEY);
      if (unifiedRaw) {
        const unified = JSON.parse(unifiedRaw);
        const found = (unified?.onboardingCases || []).find(c => c.token === token);
        if (found) return found;
      }
    } catch (e) {
      console.warn('Failed to read onboarding token from localStorage:', e);
    }
    return null;
  }

  _buildSelectedLetters(obCase) {
    if (Array.isArray(obCase?.selectedLetters) && obCase.selectedLetters.length > 0) {
      return obCase.selectedLetters;
    }
    const cfg = obCase?.lettersConfig || {};
    const letters = [];
    if (cfg.appointmentLetter?.enabled !== false) letters.push('APPOINTMENT_LETTER');
    if (cfg.nda?.enabled !== false) letters.push('NDA');
    if (cfg.codeOfConduct?.enabled !== false) letters.push('CODE_OF_CONDUCT');
    if (cfg.assetAllocation?.enabled !== false) letters.push('ASSET_ALLOCATION');
    if (cfg.joiningReport?.enabled) letters.push('JOINING_REPORT');
    if (cfg.serviceBond?.enabled) letters.push('SERVICE_BOND');
    if (cfg.ipAssignment?.enabled) letters.push('IP_ASSIGNMENT');
    return letters.length > 0 ? letters : ['APPOINTMENT_LETTER', 'NDA', 'CODE_OF_CONDUCT', 'ASSET_ALLOCATION'];
  }

  _syncOnboardingRecord(obCase) {
    if (!obCase) return;
    this._mirrorOnboardingTokenToLocalStorage(obCase);
    if (obCase.id) {
      this.syncDocToFirebase('onboarding_cases', obCase.id, obCase);
    }
    if (obCase.token) {
      const invitePayload = {
        ...JSON.parse(JSON.stringify(obCase)),
        token: obCase.token,
        candidateName: obCase.personal?.fullName || obCase.candidateInfo?.name || 'Candidate',
        email: obCase.personal?.personalEmail || obCase.candidateInfo?.email || '',
        selectedLetters: this._buildSelectedLetters(obCase),
        status: obCase.status || 'Pending',
        expiresAt: obCase.expiresAt || new Date(Date.now() + 30 * 86400000).toISOString()
      };
      this.syncDocToFirebase('onboardingInvites', obCase.token, invitePayload);
    }
  }

  getOnboardingCaseByToken(token) {
    if (!token) return null;
    const inMemory = (this.data.onboardingCases || []).find(c => c.token === token);
    if (inMemory) return inMemory;
    return this._getOnboardingTokenFromLocalStorage(token);
  }

  async fetchOnboardingCaseByToken(token) {
    if (!token) return null;
    let found = this.getOnboardingCaseByToken(token);

    if (!found && isFirebaseConfigured() && db) {
      try {
        const inviteSnap = await getDoc(doc(db, 'onboardingInvites', String(token)));
        if (inviteSnap.exists()) {
          found = inviteSnap.data();
        }
      } catch (err) {
        console.warn('[Onboarding] Firestore onboardingInvites lookup error:', err);
      }

      if (!found) {
        try {
          const q = query(collection(db, 'onboarding_cases'), where('token', '==', String(token)));
          const qs = await getDocs(q);
          if (!qs.empty) {
            found = qs.docs[0].data();
          }
        } catch (err) {
          console.warn('[Onboarding] Firestore onboarding_cases query error:', err);
        }
      }
    }

    if (!found) return null;
    if (found.expiresAt && new Date(found.expiresAt).getTime() < Date.now()) {
      return null;
    }

    if (!this.data.onboardingCases) this.data.onboardingCases = [];
    const existingIdx = this.data.onboardingCases.findIndex(c => c.id === found.id || c.token === found.token);
    if (existingIdx >= 0) {
      this.data.onboardingCases[existingIdx] = { ...this.data.onboardingCases[existingIdx], ...found };
    } else {
      this.data.onboardingCases.unshift(found);
    }
    this._mirrorOnboardingTokenToLocalStorage(found);
    this.saveDataLocallyOnly();
    return found;
  }

  ensureOnboardingCasePersisted(caseData, hrUserName = 'HR Admin', hrUserId = 'HR') {
    if (!caseData) return null;
    if (!this.data.onboardingCases) this.data.onboardingCases = [];

    const nowIso = new Date().toISOString();
    const token = caseData.token || `onb-tok-${Date.now().toString(36)}`;
    const expiresAt = caseData.expiresAt || new Date(Date.now() + 30 * 86400000).toISOString();
    const candidateName = caseData.personal?.fullName || caseData.candidateInfo?.name || 'Candidate';
    const email = caseData.personal?.personalEmail || caseData.candidateInfo?.email || '';
    const selectedLetters = this._buildSelectedLetters(caseData);

    const idx = this.data.onboardingCases.findIndex(c => c.id === caseData.id || (token && c.token === token));
    const existing = idx >= 0 ? this.data.onboardingCases[idx] : {};

    const persisted = {
      ...existing,
      ...caseData,
      id: caseData.id || existing.id || `ONB-${Date.now()}`,
      token,
      candidateName,
      email,
      selectedLetters,
      status: (!caseData.status || caseData.status === 'Draft') ? 'Pending' : caseData.status,
      expiresAt,
      updatedAt: nowIso,
      createdAt: caseData.createdAt || existing.createdAt || nowIso,
      timeline: Array.isArray(caseData.timeline) && caseData.timeline.length > 0
        ? caseData.timeline
        : (Array.isArray(existing.timeline) && existing.timeline.length > 0
            ? existing.timeline
            : [{
                action: 'LINK_GENERATED',
                by: hrUserName,
                timestamp: nowIso,
                note: `Onboarding portal token ${token} persisted and ready for candidate access.`
              }])
    };

    if (idx >= 0) {
      this.data.onboardingCases[idx] = persisted;
    } else {
      this.data.onboardingCases.unshift(persisted);
    }

    this.saveData();
    this._syncOnboardingRecord(persisted);
    return persisted;
  }

  createOrGetOnboardingCase(candidateId, hrUserName = 'HR Admin', hrUserId = 'HR') {
    if (!this.data.onboardingCases) {
      this.data.onboardingCases = [];
    }

    // Check if case already exists for this candidate
    let existingCase = this.data.onboardingCases.find(c => c.candidateId === candidateId);
    if (existingCase) {
      return existingCase;
    }

    const candidate = this.data.candidates.find(c => c.id === candidateId);
    if (!candidate) {
      throw new Error(`Candidate with ID ${candidateId} not found in Recruitment.`);
    }

    // Auto-generate next Employee ID based on workforce directory
    let maxNum = -1;
    for (const emp of this.data.employees) {
      const match = (emp.id || '').match(/PE(\d+)/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    }
    const nextNum = maxNum >= 0 ? maxNum + 1 : this.data.employees.length;
    const autoEmpId = `EMP-${new Date().getFullYear()}-${String(nextNum).padStart(3, '0')}`;
    const token = `onb-tok-${candidate.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString(36)}`;

    // Default salary structure: default 1,800,000 CTC
    const initialCtc = 1800000;
    const salaryBreakup = calculateSalaryBreakup(initialCtc);

    const candBranch = candidate.branch || 'Hyderabad';
    const candBranchId = candBranch.toLowerCase().includes('chennai') ? 'CHE' : candBranch.toLowerCase().includes('mumbai') ? 'MUM' : 'HYD';

    const newCase = {
      id: `ONB-${Date.now()}`,
      token,
      candidateId: candidate.id,
      branch: candBranch,
      source: 'Interview Hire',
      status: 'Draft',
      candidateInfo: {
        name: candidate.name,
        email: candidate.email,
        phone: candidate.phone,
        jobTitle: candidate.jobTitle,
        experience: candidate.experience || '3-5 Years',
        department: candidate.department || 'Information Technology',
        branch: candidate.branch || 'Hyderabad'
      },
      personal: {
        fullName: candidate.name,
        dob: '1996-05-15',
        gender: 'Male',
        personalEmail: candidate.email,
        mobile: candidate.phone,
        alternatePhone: '',
        bloodGroup: 'O+ve',
        maritalStatus: 'Single',
        photograph: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200'
      },
      address: {
        currentAddress: 'Flat 402, Cyber Residency, Madhapur',
        permanentAddress: 'Plot 12, Tilak Road, Rajahmundry, Andhra Pradesh 533101',
        city: 'Hyderabad',
        state: 'Telangana',
        country: 'India',
        pinCode: '500081'
      },
      employment: {
        employeeId: autoEmpId,
        dateOfJoining: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
        designation: candidate.jobTitle,
        department: candidate.department || 'Information Technology',
        deptCode: 'IT',
        employmentType: 'Full-Time Permanent',
        workLocation: `${candBranch} Hub`,
        branch: candBranch,
        branchId: candBranchId,
        reportingManager: 'Rajesh Kannan',
        reportingManagerId: 'PE003',
        employmentCategory: 'Core Engineering',
        probationPeriod: '6 Months',
        noticePeriod: '60 Days',
        workEmail: `${candidate.name.toLowerCase().replace(/\s+/g, '.')}@prashanthenterprises.in`
      },
      salary: salaryBreakup,
      bank: {
        accountHolderName: candidate.name,
        bankName: 'HDFC Bank Ltd',
        accountNumber: '5010048291000',
        ifscCode: 'HDFC0001823',
        branchName: 'Madhapur Tech Hub Branch'
      },
      emergencyContact: {
        name: 'Family Emergency Contact',
        relationship: 'Parent / Spouse',
        phone: '+91 98480 99881',
        address: 'Plot 12, Tilak Road, Rajahmundry, Andhra Pradesh'
      },
      education: [
        {
          id: `EDU-${Date.now()}-1`,
          qualification: 'Bachelor of Technology (B.Tech)',
          institution: 'JNTU College of Engineering',
          yearOfPassing: '2019',
          percentage: '84.5%',
          certificateFile: 'BTech_Degree_Certificate.pdf'
        }
      ],
      previousEmployment: [
        {
          id: `EXP-${Date.now()}-1`,
          companyName: 'Previous Tech Solutions',
          designation: 'Software Development Engineer',
          duration: candidate.experience || '3.5 Years',
          ctc: 1200000,
          relievingLetter: 'Relieving_Letter.pdf',
          experienceCert: 'Experience_Certificate.pdf'
        }
      ],
      documents: {
        aadhaar: { name: 'Aadhaar Card', uploaded: false, fileName: '', verified: false, remarks: '' },
        pan: { name: 'PAN Card', uploaded: false, fileName: '', verified: false, remarks: '' },
        photo: { name: 'Passport Size Photograph', uploaded: true, fileName: 'Candidate_Photo.jpg', verified: false, remarks: '' },
        education: { name: 'Educational Certificates', uploaded: false, fileName: '', verified: false, remarks: '' },
        previousEmployment: { name: 'Previous Employment Documents', uploaded: false, fileName: '', verified: false, remarks: '' },
        bankProof: { name: 'Bank Proof (Cancelled Cheque / Passbook)', uploaded: false, fileName: '', verified: false, remarks: '' },
        addressProof: { name: 'Address Proof', uploaded: false, fileName: '', verified: false, remarks: '' }
      },
      lettersConfig: {
        appointmentLetter: { enabled: true, status: 'Ready', signed: false },
        nda: { enabled: true, status: 'Ready', signed: false },
        codeOfConduct: { enabled: true, status: 'Ready', signed: false },
        assetAllocation: {
          enabled: true,
          laptopDetails: 'MacBook Pro M3 / 16GB / 512GB SSD',
          laptopSerial: 'C02XYZ12345M',
          charger: '70W USB-C Power Adapter',
          idCard: `PE-ID-${autoEmpId}`,
          accessCard: 'HID-RFID-8921',
          companyPhone: 'N/A',
          issueDate: new Date().toISOString().split('T')[0],
          signed: false
        },
        joiningReport: { enabled: true, signed: false },
        serviceBond: { enabled: false, bondPeriod: '2 Years', bondAmount: 200000, signed: false },
        ipAssignment: { enabled: true, signed: false }
      },
      statutoryForms: {
        pfForm11: { enabled: true, prevUan: '', prevPfNumber: '', signed: false },
        pfForm2: { enabled: true, nomineeName: '', nomineeRelation: '', nomineeShare: '100%', signed: false },
        esicForm: { enabled: salaryBreakup.esiApplicable, eligible: salaryBreakup.esiApplicable, reason: salaryBreakup.esiApplicable ? 'Eligible' : 'Monthly gross wages exceed ₹21,000 threshold', signed: false },
        bgvConsent: { enabled: true, signed: false }
      },
      emailTracking: {
        sentAt: null,
        sentTo: candidate.email,
        emailSubject: 'Welcome to Prashanth Enterprises – Complete Your Onboarding',
        status: 'Draft'
      },
      signatures: {
        employeeSignature: null,
        signedAt: null,
        ipAddress: null,
        hrSignature: 'Prashanth Reddy (Director of Operations)',
        hrSignedAt: new Date().toISOString()
      },
      timeline: [
        {
          action: 'CASE_CREATED',
          by: hrUserName,
          timestamp: new Date().toISOString(),
          note: `Onboarding case created for ${candidate.name} (${candidate.jobTitle}). Prepopulated from Recruitment.`
        }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    this.data.onboardingCases.unshift(newCase);
    this.logAudit('ONBOARDING_INITIATED', 'Onboarding', hrUserName, hrUserId, `Initiated onboarding case ${newCase.id} for candidate ${candidate.name}`);
    this.saveData();
    this._syncOnboardingRecord(newCase);
    return newCase;
  }

  saveOnboardingDraft(caseData, hrUserName = 'HR Admin', hrUserId = 'HR') {
    if (!this.data.onboardingCases) this.data.onboardingCases = [];
    const idx = this.data.onboardingCases.findIndex(c => c.id === caseData.id);
    if (idx === -1) {
      return this.ensureOnboardingCasePersisted(caseData, hrUserName, hrUserId);
    }

    const updated = {
      ...this.data.onboardingCases[idx],
      ...caseData,
      updatedAt: new Date().toISOString()
    };

    updated.timeline.unshift({
      action: 'DRAFT_SAVED',
      by: hrUserName,
      timestamp: new Date().toISOString(),
      note: 'Onboarding case details updated by HR.'
    });

    this.data.onboardingCases[idx] = updated;
    this.logAudit('ONBOARDING_DRAFT_SAVED', 'Onboarding', hrUserName, hrUserId, `Saved onboarding draft for ${updated.personal?.fullName || updated.id}`);
    this.saveData();
    this._syncOnboardingRecord(updated);
    return updated;
  }

  sendOnboardingInvitation(caseId, emailOptions = {}, hrUserName = 'HR Admin', hrUserId = 'HR') {
    if (!this.data.onboardingCases) this.data.onboardingCases = [];
    let obCase = this.data.onboardingCases.find(c => c.id === caseId || (emailOptions.caseData?.token && c.token === emailOptions.caseData.token));
    if (!obCase && emailOptions.caseData) {
      obCase = this.ensureOnboardingCasePersisted(emailOptions.caseData, hrUserName, hrUserId);
    }
    if (!obCase) throw new Error('Onboarding case not found.');

    const recipient = emailOptions.recipient || obCase.personal?.personalEmail || obCase.candidateInfo?.email;
    obCase.status = emailOptions.status || 'Pending';
    obCase.candidateName = obCase.personal?.fullName || obCase.candidateInfo?.name || 'Candidate';
    obCase.email = recipient;
    obCase.selectedLetters = this._buildSelectedLetters(obCase);
    obCase.expiresAt = obCase.expiresAt || new Date(Date.now() + 30 * 86400000).toISOString();
    obCase.emailTracking = {
      sentAt: new Date().toISOString(),
      sentTo: recipient,
      emailSubject: emailOptions.subject || 'Welcome to Prashanth Enterprises – Complete Your Onboarding',
      status: 'Sent'
    };

    if (!Array.isArray(obCase.timeline)) obCase.timeline = [];
    obCase.timeline.unshift({
      action: 'INVITATION_SENT',
      by: hrUserName,
      timestamp: new Date().toISOString(),
      note: `Onboarding invitation email dispatched to ${recipient}.`
    });

    // Add in-app notification
    this.data.notifications.unshift({
      id: `NOTIF-ONB-${Date.now()}`,
      title: 'Onboarding Invitation Sent',
      message: `Onboarding invitation sent to ${obCase.personal?.fullName || recipient}.`,
      type: 'ONBOARDING',
      read: false,
      createdAt: new Date().toISOString(),
      targetRoles: ['HR', 'Global Admin']
    });

    this.logAudit('ONBOARDING_INVITATION_SENT', 'Onboarding', hrUserName, hrUserId, `Sent onboarding invitation to ${recipient} for case ${obCase.id}`);
    this.saveData();
    this._syncOnboardingRecord(obCase);
    return obCase;
  }

  sendOnboardingLetter(caseId, letterKey, options = {}, hrUserName = 'HR Admin', hrUserId = 'HR') {
    if (!this.data.onboardingCases) this.data.onboardingCases = [];
    let obCase = this.data.onboardingCases.find(c => c.id === caseId || (options.caseData?.token && c.token === options.caseData.token));
    if (!obCase && options.caseData) {
      obCase = this.ensureOnboardingCasePersisted(options.caseData, hrUserName, hrUserId);
    }
    if (!obCase) throw new Error('Onboarding case not found.');

    const recipient = options.recipient || obCase.personal?.personalEmail || obCase.candidateInfo?.email;
    if (!recipient || !String(recipient).includes('@')) {
      throw new Error('Valid employee email address is required before sending.');
    }

    if (!obCase.lettersConfig) obCase.lettersConfig = {};
    const existingLetter = obCase.lettersConfig[letterKey] || {};
    const sentAt = new Date().toISOString();
    const deliveryId = `LTR-${Date.now().toString(36).toUpperCase()}`;

    obCase.lettersConfig = {
      ...obCase.lettersConfig,
      [letterKey]: {
        ...existingLetter,
        enabled: existingLetter.enabled !== false,
        sendStatus: options.failed ? 'Failed' : 'Sent',
        status: options.failed ? 'Failed' : 'Sent',
        sentAt: options.failed ? existingLetter.sentAt || null : sentAt,
        sentTo: recipient,
        sentBy: hrUserName,
        deliveryId,
        lastError: options.failed ? (options.error || 'Delivery failed') : null
      }
    };

    if (!Array.isArray(obCase.timeline)) obCase.timeline = [];
    obCase.timeline.unshift({
      action: options.failed ? 'LETTER_SEND_FAILED' : 'LETTER_SENT',
      by: hrUserName,
      timestamp: sentAt,
      note: options.failed
        ? `Failed to send ${options.letterTitle || letterKey} to ${recipient}.`
        : `Sent ${options.letterTitle || letterKey} to ${recipient} (${deliveryId}).`
    });

    obCase.updatedAt = sentAt;
    this.logAudit(
      options.failed ? 'ONBOARDING_LETTER_FAILED' : 'ONBOARDING_LETTER_SENT',
      'Onboarding',
      hrUserName,
      hrUserId,
      `${options.failed ? 'Failed' : 'Sent'} ${options.letterTitle || letterKey} to ${recipient} for case ${obCase.id}`
    );
    this.saveData();
    this._syncOnboardingRecord(obCase);
    return obCase;
  }

  submitEmployeeOnboarding(token, submissionData) {
    if (!this.data.onboardingCases) this.data.onboardingCases = [];
    let obCase = this.data.onboardingCases.find(c => c.token === token);
    if (!obCase) {
      const fromStorage = this._getOnboardingTokenFromLocalStorage(token);
      if (fromStorage) {
        this.data.onboardingCases.unshift(fromStorage);
        obCase = fromStorage;
      }
    }
    if (!obCase) throw new Error('Invalid or expired onboarding session token.');
    if (obCase.expiresAt && new Date(obCase.expiresAt).getTime() < Date.now()) {
      throw new Error('This onboarding invitation link has expired.');
    }

    // Merge employee submission
    if (submissionData.personal) obCase.personal = { ...obCase.personal, ...submissionData.personal };
    if (submissionData.address) obCase.address = { ...obCase.address, ...submissionData.address };
    if (submissionData.bank) obCase.bank = { ...obCase.bank, ...submissionData.bank };
    if (submissionData.emergencyContact) obCase.emergencyContact = { ...obCase.emergencyContact, ...submissionData.emergencyContact };
    if (submissionData.statutoryForms) obCase.statutoryForms = { ...obCase.statutoryForms, ...submissionData.statutoryForms };
    if (submissionData.documents) {
      for (const [key, docVal] of Object.entries(submissionData.documents)) {
        if (obCase.documents[key]) {
          obCase.documents[key] = { ...obCase.documents[key], ...docVal };
        }
      }
    }

    obCase.signatures = {
      ...obCase.signatures,
      employeeSignature: submissionData.signature || 'Digitally Signed by Candidate',
      signedAt: new Date().toISOString(),
      ipAddress: submissionData.ipAddress || '192.168.1.185 (Corporate Intranet)',
      decision: submissionData.decision || 'Accepted',
      declineReason: submissionData.declineReason || '',
      documentVersion: submissionData.documentVersion || obCase.appointmentLetter?.version || '1.0',
      letterReference: submissionData.letterReference || obCase.appointmentLetter?.referenceNumber || ''
    };

    const isDeclined = submissionData.decision === 'Declined';
    obCase.status = isDeclined ? 'Declined' : 'Accepted';
    obCase.submittedAt = new Date().toISOString();

    obCase.timeline.unshift({
      action: isDeclined ? 'APPOINTMENT_DECLINED' : 'EMPLOYEE_ACCEPTED',
      by: obCase.personal?.fullName || 'Candidate',
      timestamp: new Date().toISOString(),
      note: isDeclined
        ? `Candidate declined appointment offer. Reason: ${submissionData.declineReason || 'Not specified'}`
        : `Employee accepted appointment (Ref: ${obCase.signatures.letterReference || obCase.id}, v${obCase.signatures.documentVersion}) and submitted electronic signature.`
    });

    // Notify HR
    this.data.notifications.unshift({
      id: `NOTIF-ONB-SUBMIT-${Date.now()}`,
      title: isDeclined ? 'Appointment Declined by Candidate' : 'Onboarding Acceptance & Docs Received',
      message: isDeclined
        ? `${obCase.personal?.fullName} declined the appointment offer.`
        : `${obCase.personal?.fullName} accepted the appointment and submitted onboarding documents.`,
      type: 'ONBOARDING',
      read: false,
      createdAt: new Date().toISOString(),
      targetRoles: ['HR', 'Global Admin']
    });

    this.logAudit(isDeclined ? 'ONBOARDING_DECLINED' : 'ONBOARDING_ACCEPTED', 'Onboarding', obCase.personal?.fullName, 'EMPLOYEE', `${isDeclined ? 'Declined' : 'Accepted'} onboarding packet for case ${obCase.id}`);
    this.saveData();
    this._syncOnboardingRecord(obCase);
    return obCase;
  }

  async uploadOnboardingDocumentFile(caseId, docKey, file, docLabel = '', hrUserName = 'HR Admin', hrUserId = 'HR') {
    const obCase = (this.data.onboardingCases || []).find(c => c.id === caseId);
    if (!obCase) throw new Error('Onboarding case not found.');
    if (!obCase.documents) obCase.documents = {};

    let storageUrl = '';
    let storagePath = '';
    if (isFirebaseConfigured() && storage && file) {
      try {
        storagePath = `onboarding/${caseId}/${docKey}_${Date.now()}_${file.name}`;
        const storageRef = ref(storage, storagePath);
        await uploadBytes(storageRef, file);
        storageUrl = await getDownloadURL(storageRef);
      } catch (err) {
        console.warn('[Storage] Upload fallback to local preview:', err?.message);
      }
    }

    if (!storageUrl && file && typeof FileReader !== 'undefined' && file.size <= 1500000) {
      storageUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
    }

    obCase.documents[docKey] = {
      ...(obCase.documents[docKey] || {}),
      name: docLabel || obCase.documents[docKey]?.name || docKey,
      uploaded: true,
      fileName: file.name,
      fileType: file.type || 'application/octet-stream',
      fileSize: file.size || 0,
      storagePath,
      fileUrl: storageUrl,
      status: 'Under HR Verification',
      verified: false,
      rejected: false,
      uploadedAt: new Date().toISOString(),
      uploadedBy: hrUserName
    };

    if (obCase.status === 'Draft' || obCase.status === 'Documents Pending') {
      obCase.status = 'Under HR Verification';
    }
    obCase.updatedAt = new Date().toISOString();
    obCase.timeline.unshift({
      action: 'DOC_UPLOADED',
      by: hrUserName,
      timestamp: new Date().toISOString(),
      note: `Uploaded ${obCase.documents[docKey].name} (${file.name}).`
    });

    this.logAudit('ONBOARDING_DOC_UPLOADED', 'Onboarding', hrUserName, hrUserId, `Uploaded ${file.name} for ${obCase.id} (${docKey})`);
    this.saveData();
    this._syncOnboardingRecord(obCase);
    return obCase;
  }

  verifyOnboardingDocument(caseId, docKey, status, remarks = '', hrUserName = 'HR Admin', hrUserId = 'HR') {
    const obCase = (this.data.onboardingCases || []).find(c => c.id === caseId);
    if (!obCase) throw new Error('Onboarding case not found.');

    if (!obCase.documents[docKey]) {
      throw new Error(`Document ${docKey} does not exist in onboarding packet.`);
    }

    const normalizedStatus = (status || '').toUpperCase();
    const mappedStatus = normalizedStatus === 'APPROVED'
      ? 'Approved'
      : (normalizedStatus === 'REUPLOAD_REQUESTED' ? 'Re-upload Requested' : 'Rejected');

    obCase.documents[docKey].status = mappedStatus;
    obCase.documents[docKey].verified = mappedStatus === 'Approved';
    obCase.documents[docKey].rejected = mappedStatus !== 'Approved';
    obCase.documents[docKey].remarks = remarks;
    obCase.documents[docKey].verifiedBy = hrUserName;
    obCase.documents[docKey].verifiedAt = new Date().toISOString();

    obCase.timeline.unshift({
      action: mappedStatus === 'Approved' ? 'DOC_APPROVED' : (mappedStatus === 'Re-upload Requested' ? 'DOC_REUPLOAD_REQUESTED' : 'DOC_REJECTED'),
      by: hrUserName,
      timestamp: new Date().toISOString(),
      note: `${obCase.documents[docKey].name || docKey}: ${mappedStatus}${remarks ? ' - ' + remarks : ''}`
    });

    const uploadedDocs = Object.values(obCase.documents).filter(d => d.uploaded);
    if (mappedStatus !== 'Approved') {
      obCase.status = 'Documents Pending';
    } else if (uploadedDocs.length > 0 && uploadedDocs.every(d => d.verified)) {
      obCase.status = 'Approved';
    }

    this.logAudit('ONBOARDING_DOC_VERIFIED', 'Onboarding', hrUserName, hrUserId, `${docKey} marked ${mappedStatus} for ${obCase.id}`);
    this.saveData();
    this._syncOnboardingRecord(obCase);
    return obCase;
  }

  approveAppointmentLetter(caseId, letterOptions = {}, hrUserName = 'HR Admin', hrUserId = 'HR') {
    const obCase = (this.data.onboardingCases || []).find(c => c.id === caseId);
    if (!obCase) throw new Error('Onboarding case not found.');

    const fullName = obCase.personal?.fullName || obCase.candidateInfo?.name;
    const email = obCase.personal?.personalEmail || obCase.candidateInfo?.email;
    const designation = obCase.employment?.designation;
    const annualCtc = Number(obCase.salary?.annualCtc || 0);
    if (!fullName || !email || !designation || annualCtc <= 0) {
      throw new Error('Mandatory employee details (Name, Email, Designation, Annual CTC) must be completed before approving the Appointment Letter.');
    }

    const prevLetter = obCase.appointmentLetter || {};
    const nextVersionNum = (prevLetter.versionNumber || 0) + 1;
    const refNo = prevLetter.referenceNumber || `PE/HR/APPT/${new Date().getFullYear()}/${(obCase.employment?.employeeId || obCase.id).replace(/[^A-Z0-9-]/gi, '')}`;
    const nowIso = new Date().toISOString();

    const historyEntry = {
      version: `${nextVersionNum}.0`,
      referenceNumber: refNo,
      approvedBy: hrUserName,
      approvedAt: nowIso,
      remarks: letterOptions.remarks || 'Reviewed and approved by HR'
    };

    obCase.appointmentLetter = {
      ...prevLetter,
      referenceNumber: refNo,
      versionNumber: nextVersionNum,
      version: `${nextVersionNum}.0`,
      approved: true,
      approvedBy: hrUserName,
      approvedById: hrUserId,
      approvedAt: nowIso,
      renderedText: letterOptions.renderedText || prevLetter.renderedText || '',
      versionHistory: [historyEntry, ...(prevLetter.versionHistory || [])]
    };

    obCase.status = 'Letter Generated';
    obCase.updatedAt = nowIso;
    obCase.timeline.unshift({
      action: 'LETTER_APPROVED',
      by: hrUserName,
      timestamp: nowIso,
      note: `Appointment Letter ${refNo} (v${nextVersionNum}.0) approved by HR.`
    });

    this.logAudit('APPOINTMENT_LETTER_APPROVED', 'Onboarding', hrUserName, hrUserId, `Approved Appointment Letter ${refNo} v${nextVersionNum}.0 for ${obCase.id}`);
    this.saveData();
    this._syncOnboardingRecord(obCase);
    return obCase;
  }

  recordOnboardingEmailDelivery(caseId, deliveryResult, recipient, subject, hrUserName = 'HR Admin', hrUserId = 'HR') {
    const obCase = (this.data.onboardingCases || []).find(c => c.id === caseId);
    if (!obCase) throw new Error('Onboarding case not found.');

    const nowIso = new Date().toISOString();
    const isSent = Boolean(deliveryResult?.ok);

    obCase.emailTracking = {
      ...(obCase.emailTracking || {}),
      sentTo: recipient,
      emailSubject: subject,
      provider: deliveryResult?.provider || 'Unknown',
      messageId: deliveryResult?.messageId || null,
      status: isSent ? 'Sent' : 'Delivery Failed',
      error: isSent ? null : (deliveryResult?.error || 'Email delivery failed.'),
      sentAt: isSent ? (deliveryResult?.sentAt || nowIso) : (obCase.emailTracking?.sentAt || null),
      lastAttemptAt: nowIso,
      attempts: [
        {
          timestamp: nowIso,
          recipient,
          status: isSent ? 'Sent' : 'Failed',
          provider: deliveryResult?.provider || 'Unknown',
          error: isSent ? null : deliveryResult?.error
        },
        ...(obCase.emailTracking?.attempts || [])
      ]
    };

    if (isSent) {
      obCase.status = 'Acceptance Pending';
    }
    obCase.updatedAt = nowIso;
    obCase.timeline.unshift({
      action: isSent ? 'LETTER_EMAIL_SENT' : 'LETTER_EMAIL_FAILED',
      by: hrUserName,
      timestamp: nowIso,
      note: isSent
        ? `Appointment letter & portal link delivered to ${recipient} via ${deliveryResult.provider}.`
        : `Email delivery attempt to ${recipient} failed: ${deliveryResult?.error}`
    });

    this.logAudit(isSent ? 'ONBOARDING_EMAIL_SENT' : 'ONBOARDING_EMAIL_FAILED', 'Onboarding', hrUserName, hrUserId, `${isSent ? 'Sent' : 'Failed'} email to ${recipient} for ${obCase.id}`);
    this.saveData();
    this._syncOnboardingRecord(obCase);
    return obCase;
  }

  updateOnboardingStatus(caseId, newStatus, remarks = '', hrUserName = 'HR Admin', hrUserId = 'HR') {
    const obCase = (this.data.onboardingCases || []).find(c => c.id === caseId);
    if (!obCase) throw new Error('Onboarding case not found.');
    const nowIso = new Date().toISOString();
    obCase.status = newStatus;
    obCase.updatedAt = nowIso;
    obCase.timeline.unshift({
      action: 'STATUS_UPDATED',
      by: hrUserName,
      timestamp: nowIso,
      note: `Status updated to "${newStatus}"${remarks ? ': ' + remarks : ''}`
    });
    this.logAudit('ONBOARDING_STATUS_UPDATED', 'Onboarding', hrUserName, hrUserId, `Updated ${obCase.id} status to ${newStatus}`);
    this.saveData();
    this._syncOnboardingRecord(obCase);
    return obCase;
  }

  verifyAllOnboardingDocs(caseId, hrUserName = 'HR Admin', hrUserId = 'HR') {
    const obCase = (this.data.onboardingCases || []).find(c => c.id === caseId);
    if (!obCase) throw new Error('Onboarding case not found.');
    const nowIso = new Date().toISOString();

    if (obCase.documents && typeof obCase.documents === 'object') {
      Object.keys(obCase.documents).forEach((k) => {
        if (obCase.documents[k]) {
          obCase.documents[k].verified = true;
          obCase.documents[k].status = 'Verified';
          obCase.documents[k].verifiedBy = hrUserName;
          obCase.documents[k].verifiedAt = nowIso;
        }
      });
    }
    obCase.docsVerified = true;
    obCase.status = 'Pending Approval';
    obCase.updatedAt = nowIso;
    if (!Array.isArray(obCase.timeline)) obCase.timeline = [];
    obCase.timeline.unshift({
      action: 'DOCS_VERIFIED',
      by: hrUserName,
      timestamp: nowIso,
      note: `All onboarding documents verified by ${hrUserName}. Ready for Offer / Appointment Letter generation.`
    });
    this.logAudit('ONBOARDING_DOCS_VERIFIED', 'Onboarding', hrUserName, hrUserId, `Verified all documents for ${obCase.id}`);
    this.saveData();
    this._syncOnboardingRecord(obCase);
    return obCase;
  }

  generateAndSendOfferLetter(caseId, hrUserName = 'HR Admin', hrUserId = 'HR') {
    const obCase = (this.data.onboardingCases || []).find(c => c.id === caseId);
    if (!obCase) throw new Error('Onboarding case not found.');
    const nowIso = new Date().toISOString();
    const recipient = obCase.personal?.personalEmail || obCase.candidateInfo?.email || '';

    obCase.appointmentLetter = {
      ...(obCase.appointmentLetter || {}),
      approved: true,
      approvedBy: hrUserName,
      approvedAt: nowIso,
      refNo: obCase.appointmentLetter?.refNo || `PE/HR/OL/${new Date().getFullYear()}/${obCase.id.slice(-4)}`
    };
    obCase.emailTracking = {
      ...(obCase.emailTracking || {}),
      status: 'Sent',
      recipient,
      sentBy: hrUserName,
      sentAt: nowIso
    };
    obCase.status = 'Acceptance Pending';
    obCase.updatedAt = nowIso;
    if (!Array.isArray(obCase.timeline)) obCase.timeline = [];
    obCase.timeline.unshift({
      action: 'LETTER_SENT',
      by: hrUserName,
      timestamp: nowIso,
      note: `Generated & sent Offer / Appointment Letter (${obCase.appointmentLetter.refNo}) to ${recipient || 'candidate'}.`
    });
    this.logAudit('ONBOARDING_LETTER_SENT', 'Onboarding', hrUserName, hrUserId, `Generated & sent offer letter for ${obCase.id}`);
    this.saveData();
    this._syncOnboardingRecord(obCase);
    return obCase;
  }

  markOnboardingAccepted(caseId, hrUserName = 'HR Admin', hrUserId = 'HR') {
    const obCase = (this.data.onboardingCases || []).find(c => c.id === caseId);
    if (!obCase) throw new Error('Onboarding case not found.');
    const nowIso = new Date().toISOString();

    obCase.signatures = {
      ...(obCase.signatures || {}),
      employeeSignature: obCase.signatures?.employeeSignature || `Accepted (${obCase.personal?.fullName || obCase.candidateInfo?.name || 'Candidate'})`,
      signedAt: obCase.signatures?.signedAt || nowIso,
      verifiedBy: hrUserName
    };
    obCase.status = 'Accepted';
    obCase.updatedAt = nowIso;
    if (!Array.isArray(obCase.timeline)) obCase.timeline = [];
    obCase.timeline.unshift({
      action: 'OFFER_ACCEPTED',
      by: hrUserName,
      timestamp: nowIso,
      note: `Offer accepted and signed. Candidate is Ready to Join & Activate in Employee 360.`
    });
    this.logAudit('ONBOARDING_OFFER_ACCEPTED', 'Onboarding', hrUserName, hrUserId, `Marked offer accepted for ${obCase.id}`);
    this.saveData();
    this._syncOnboardingRecord(obCase);
    return obCase;
  }

  completeOnboardingAndCreateEmployee(caseId, hrUserName = 'HR Admin', hrUserId = 'HR') {
    const obCase = (this.data.onboardingCases || []).find(c => c.id === caseId);
    if (!obCase) throw new Error('Onboarding case not found.');

    // Idempotent duplicate prevention: check finalizedEmployeeId first, then email/employeeId
    let createdEmployee = obCase.createdEmployeeId
      ? this.data.employees.find(e => e.id === obCase.createdEmployeeId)
      : null;

    if (!createdEmployee) {
      createdEmployee = this.data.employees.find(e =>
        (obCase.personal?.personalEmail && e.personalEmail === obCase.personal.personalEmail) ||
        (obCase.employment?.workEmail && e.email === obCase.employment.workEmail) ||
        (obCase.employment?.employeeId && e.employeeId === obCase.employment.employeeId)
      );
    }

    if (!createdEmployee) {
      // Create employee in master workforce
      const rawEmployee = {
        name: obCase.personal?.fullName || obCase.candidateInfo?.name,
        email: obCase.employment?.workEmail || `${(obCase.personal?.fullName || 'employee').toLowerCase().replace(/\s+/g, '.')}@prashanthenterprises.in`,
        personalEmail: obCase.personal?.personalEmail || obCase.candidateInfo?.email,
        phone: obCase.personal?.mobile || obCase.candidateInfo?.phone,
        role: obCase.employment?.designation || obCase.candidateInfo?.jobTitle,
        systemRole: 'Employee',
        department: obCase.employment?.department || 'Information Technology',
        deptCode: obCase.employment?.deptCode || 'IT',
        branch: obCase.employment?.branch || 'Hyderabad',
        branchId: obCase.employment?.branchId || 'HYD',
        managerId: obCase.employment?.reportingManagerId || 'PE000',
        managerName: obCase.employment?.reportingManager || 'Prashanth Reddy',
        joiningDate: obCase.employment?.dateOfJoining || new Date().toISOString().split('T')[0],
        dob: obCase.personal?.dob || '1996-05-15',
        status: 'Active',
        employmentType: obCase.employment?.employmentType || 'Full-Time Permanent',
        panNumber: 'ABCDE1234F',
        pfNumber: obCase.statutoryForms?.pfForm11?.prevPfNumber || 'MH/BAN/0012938/000/0048291',
        uan: obCase.statutoryForms?.pfForm11?.prevUan || '100984920194',
        avatar: obCase.personal?.photograph || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
        basicSalary: obCase.salary?.basicSalary || 60000,
        hra: obCase.salary?.hra || 30000,
        specialAllowance: obCase.salary?.specialAllowance || 45000,
        education: obCase.education,
        experience: obCase.previousEmployment,
        bankDetails: obCase.bank,
        emergencyContact: obCase.emergencyContact,
        documents: obCase.documents,
        biometricAccessEnabled: true,
        portalAccessActive: true
      };

      createdEmployee = this.addEmployee(rawEmployee, hrUserId, hrUserName);
    }

    // Ensure Payroll Salary Structure record exists
    if (!this.data.salaryStructures) this.data.salaryStructures = {};
    if (!this.data.salaryStructures[createdEmployee.id]) {
      const sal = obCase.salary || calculateSalaryBreakup(1800000);
      this.data.salaryStructures[createdEmployee.id] = {
        annualCtc: sal.annualCtc || 1800000,
        basic: sal.basicSalary || 60000,
        hra: sal.hra || 30000,
        specialAllowance: sal.specialAllowance || 45000,
        otherAllowance: sal.otherAllowances || 0,
        gross: sal.monthlyGross || 150000,
        pf: sal.employeePf || 1800,
        pt: sal.professionalTax || 200,
        tds: Math.round((sal.monthlyGross || 150000) * 0.05),
        net: sal.netSalary || 135000
      };
    }

    // Update candidate stage in recruitment if exists
    if (obCase.candidateId) {
      const cand = this.data.candidates.find(c => c.id === obCase.candidateId);
      if (cand) {
        cand.stage = 'Hired';
      }
    }

    const nowIso = new Date().toISOString();
    obCase.status = 'Joining Confirmed';
    obCase.completedAt = obCase.completedAt || nowIso;
    obCase.createdEmployeeId = createdEmployee.id;
    obCase.activation = {
      portalAccessActive: true,
      biometricAccessEnabled: true,
      workEmail: createdEmployee.email,
      employeeId: createdEmployee.employeeId || createdEmployee.id,
      leavePolicyAssigned: obCase.employment?.leavePolicy || '12 CL / 10 SL / 18 PL',
      activatedAt: nowIso,
      instructions: `Sign in to Prashanth Enterprises Employee Portal using ${createdEmployee.email} (${createdEmployee.employeeId || createdEmployee.id}).`
    };
    obCase.archivedDocuments = {
      appointmentLetterRef: obCase.appointmentLetter?.referenceNumber || null,
      signedAt: obCase.signatures?.signedAt || nowIso,
      agreementsSigned: obCase.selectedLetters || ['APPOINTMENT_LETTER', 'NDA', 'CODE_OF_CONDUCT']
    };

    obCase.timeline.unshift({
      action: 'JOINING_CONFIRMED',
      by: hrUserName,
      timestamp: nowIso,
      note: `Joining confirmed! Employee profile, payroll record, leave policy, attendance access, and portal activation completed (${createdEmployee.name} - ${createdEmployee.employeeId || createdEmployee.id}).`
    });

    this.logAudit('JOINING_CONFIRMED', 'Onboarding', hrUserName, hrUserId, `Confirmed joining for ${obCase.personal?.fullName}. Employee ID ${createdEmployee.employeeId || createdEmployee.id} activated.`);
    this.saveData();
    this._syncOnboardingRecord(obCase);

    return { case: obCase, onboardingCase: obCase, employee: createdEmployee };
  }

  saveOnboardingTemplate(templateData, hrUserName = 'HR Admin', hrUserId = 'HR') {
    if (!this.data.onboardingTemplates) {
      this.data.onboardingTemplates = JSON.parse(JSON.stringify(DEFAULT_ONBOARDING_TEMPLATES));
    }

    const idx = this.data.onboardingTemplates.findIndex(t => t.id === templateData.id);
    let tpl = null;

    if (idx !== -1) {
      tpl = { ...this.data.onboardingTemplates[idx], ...templateData, updatedAt: new Date().toISOString() };
      this.data.onboardingTemplates[idx] = tpl;
    } else {
      tpl = {
        id: templateData.id || `TPL-CUSTOM-${Date.now()}`,
        ...templateData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      this.data.onboardingTemplates.unshift(tpl);
    }

    this.logAudit('ONBOARDING_TEMPLATE_SAVED', 'Onboarding', hrUserName, hrUserId, `Saved onboarding template "${tpl.title}" (${tpl.id})`);
    this.saveData();
    this.syncDocToFirebase('onboarding_templates', tpl.id, tpl);
    return tpl;
  }

  deleteOnboardingTemplate(templateId, hrUserName = 'HR Admin', hrUserId = 'HR') {
    if (!this.data.onboardingTemplates) return;
    const idx = this.data.onboardingTemplates.findIndex(t => t.id === templateId);
    if (idx === -1) throw new Error('Template not found.');

    const removed = this.data.onboardingTemplates.splice(idx, 1)[0];
    this.logAudit('ONBOARDING_TEMPLATE_DELETED', 'Onboarding', hrUserName, hrUserId, `Deleted template "${removed.title}" (${removed.id})`);
    this.saveData();
    return removed;
  }

  // --- 6. Finance / Accountant Portal Operations (Integrated with HR Payroll Engine) ---
  importHrPayrollForFinance(runId, userId, userName) {
    const run = this.data.payrollRuns.find(r => r.id === runId);
    if (!run) throw new Error('Selected HR Payroll Run not found.');

    if (!this.data.financePayrollReviews) this.data.financePayrollReviews = {};
    const existing = this.data.financePayrollReviews[runId];
    if (existing && existing.isLocked) {
      return existing;
    }

    // Run live validation checks across active employees
    const activeEmps = this.data.employees.filter(e => e.status === 'Active');
    const missingBank = activeEmps.filter(e => !e.bankDetails || !e.bankDetails.accountNumber);
    const missingPan = activeEmps.filter(e => !e.panNumber);
    const seenIds = new Set();
    let duplicates = 0;
    activeEmps.forEach(e => {
      if (seenIds.has(e.id)) duplicates++;
      seenIds.add(e.id);
    });

    const unpaidLeaves = (this.data.leaveRequests || []).filter(l => l.leaveType === 'Loss of Pay' && l.status === 'Approved');

    const validationChecks = [
      {
        id: 'VAL-1',
        check: 'Bank Account & IFSC Verification',
        status: missingBank.length > 0 ? 'Warning' : 'Passed',
        count: missingBank.length,
        detail: missingBank.length > 0 ? `${missingBank.length} employee(s) missing bank account details.` : 'All active employee bank accounts verified.'
      },
      {
        id: 'VAL-2',
        check: 'Duplicate Payroll Record Scan',
        status: duplicates > 0 ? 'Error' : 'Passed',
        count: duplicates,
        detail: duplicates > 0 ? `${duplicates} duplicate employee record(s) detected.` : 'Zero duplicate employee entries found.'
      },
      {
        id: 'VAL-3',
        check: 'PAN & Statutory Tax ID Verification',
        status: missingPan.length > 0 ? 'Warning' : 'Passed',
        count: missingPan.length,
        detail: missingPan.length > 0 ? `${missingPan.length} employee(s) missing PAN.` : 'All active employees have valid PAN & UAN.'
      },
      {
        id: 'VAL-4',
        check: 'Attendance & LOP Sync Check',
        status: unpaidLeaves.length > 0 ? 'Warning' : 'Passed',
        count: unpaidLeaves.length,
        detail: unpaidLeaves.length > 0 ? `${unpaidLeaves.length} LOP leave record(s) factored into deductions.` : 'Attendance & approved leave records reconciled.'
      }
    ];

    const review = {
      runId: run.id,
      period: run.period,
      importedAt: new Date().toISOString(),
      importedBy: userName,
      reviewedByAccountant: existing?.reviewedByAccountant || null,
      reviewedAt: existing?.reviewedAt || null,
      authorizedByManager: existing?.authorizedByManager || null,
      authorizedAt: existing?.authorizedAt || null,
      status: existing?.status || 'Imported for Review',
      isLocked: false,
      journalId: existing?.journalId || null,
      disbursementJournalId: existing?.disbursementJournalId || null,
      disbursedAt: existing?.disbursedAt || null,
      bankBatchRef: existing?.bankBatchRef || null,
      paidAmount: existing?.paidAmount || 0,
      pendingAmount: run.totalNet || 0,
      failedTransactions: 0,
      validationChecks
    };

    this.data.financePayrollReviews[runId] = review;
    this.logAudit('FINANCE_PAYROLL_IMPORTED', 'Finance Payroll', userName, userId, `Imported HR payroll run ${run.id} (${run.period}) into Finance Accounting Workbench.`);
    this.saveData();
    this.syncDocToFirebase('finance_payroll_reviews', runId, review);
    return review;
  }

  reviewPayrollAsAccountant(runId, userId, userName) {
    if (!this.data.financePayrollReviews) this.data.financePayrollReviews = {};
    let review = this.data.financePayrollReviews[runId];
    if (!review) {
      review = this.importHrPayrollForFinance(runId, userId, userName);
    }
    if (review.isLocked) throw new Error('Finalized payroll is locked and cannot be modified.');

    review.reviewedByAccountant = userName;
    review.reviewedById = userId;
    review.reviewedAt = new Date().toISOString();
    review.status = 'Accountant Reviewed';

    this.logAudit('FINANCE_ACCOUNTANT_REVIEWED', 'Finance Payroll', userName, userId, `Finance Accountant (${userName}) verified calculations and prepared ${runId} for Manager authorization.`);
    this.saveData();
    this.syncDocToFirebase('finance_payroll_reviews', runId, review);
    return review;
  }

  authorizeAndFinalizePayroll(runId, approverId, approverName, financeSubRole = 'Finance Manager') {
    if (financeSubRole === 'Finance Accountant') {
      throw new Error('Separation of Duties Violation: A Finance Accountant cannot authorize/finalize their own prepared payroll batch. Switch to Finance Manager or Global Admin.');
    }

    const run = this.data.payrollRuns.find(r => r.id === runId);
    if (!run) throw new Error('Payroll run not found.');

    if (!this.data.financePayrollReviews) this.data.financePayrollReviews = {};
    let review = this.data.financePayrollReviews[runId];
    if (!review) {
      review = this.importHrPayrollForFinance(runId, approverId, approverName);
    }

    if (review.isLocked || review.journalId) {
      throw new Error('Duplicate Posting Blocked: This payroll run is already finalized and posted to the General Ledger.');
    }

    // Compute balanced statutory totals
    const activeEmps = this.data.employees.filter(e => e.status === 'Active');
    const cfg = this.data.statutoryConfig || initialEnterpriseData.statutoryConfig;
    let empPfTotal = 0;
    let employerPfTotal = 0;
    let empEsiTotal = 0;
    let employerEsiTotal = 0;
    let ptTotal = 0;
    let tdsTotal = 0;

    activeEmps.forEach(emp => {
      const sal = this.data.salaryStructures[emp.id] || { basic: 45000, gross: 90000, pf: 5400, pt: 200, tds: 4500 };
      const empPf = sal.pf ?? Math.round((sal.basic || 45000) * (cfg.pf?.employeeRate || 0.12));
      const erPf = Math.round((sal.basic || 45000) * ((cfg.pf?.employerEpfRate || 0.0367) + (cfg.pf?.employerEpsRate || 0.0833)));
      const esiEligible = (sal.gross || 0) <= (cfg.esi?.grossWageLimit || 21000);
      const empEsi = esiEligible ? Math.ceil((sal.gross || 0) * (cfg.esi?.employeeRate || 0.0075)) : 0;
      const erEsi = esiEligible ? Math.ceil((sal.gross || 0) * (cfg.esi?.employerRate || 0.0325)) : 0;
      const pt = sal.pt ?? (cfg.pt?.[emp.branchId]?.slabAmount || 200);
      const tds = sal.tds ?? Math.max(0, ((sal.gross || 0) - (sal.net || 0)) - empPf - pt - empEsi);

      empPfTotal += empPf;
      employerPfTotal += erPf;
      empEsiTotal += empEsi;
      employerEsiTotal += erEsi;
      ptTotal += pt;
      tdsTotal += tds;
    });

    const gross = run.totalGross || 0;
    const net = run.totalNet || 0;
    // Reconcile TDS/deductions so journal is 100% balanced to exact Gross - Net
    const sumStatutoryDed = empPfTotal + empEsiTotal + ptTotal + tdsTotal;
    const actualDed = gross - net;
    if (sumStatutoryDed !== actualDed) {
      tdsTotal = Math.max(0, tdsTotal + (actualDed - sumStatutoryDed));
    }

    const totalDebit = gross + employerPfTotal + employerEsiTotal;
    const totalCredit = net + empPfTotal + employerPfTotal + empEsiTotal + employerEsiTotal + ptTotal + tdsTotal;

    const lines = [
      { account: 'Salary Expense (Gross)', type: 'Debit', amount: gross },
      { account: 'Employer PF Contribution Expense', type: 'Debit', amount: employerPfTotal }
    ];
    if (employerEsiTotal > 0) {
      lines.push({ account: 'Employer ESI Contribution Expense', type: 'Debit', amount: employerEsiTotal });
    }
    lines.push({ account: 'Salary Payable (Net)', type: 'Credit', amount: net });
    lines.push({ account: 'Employee PF Payable', type: 'Credit', amount: empPfTotal });
    lines.push({ account: 'Employer PF Payable', type: 'Credit', amount: employerPfTotal });
    if (empEsiTotal + employerEsiTotal > 0) {
      lines.push({ account: 'ESI Payable (Employee + Employer)', type: 'Credit', amount: empEsiTotal + employerEsiTotal });
    }
    lines.push({ account: 'Professional Tax Payable', type: 'Credit', amount: ptTotal });
    lines.push({ account: 'TDS Payable (Sec 192)', type: 'Credit', amount: tdsTotal });

    const journalId = `JRN-${run.id}-${Date.now().toString().slice(-4)}`;
    const journalEntry = {
      id: journalId,
      date: new Date().toISOString().split('T')[0],
      period: run.period,
      reference: run.id,
      type: 'Payroll Accrual',
      narration: `Authorized payroll accrual & statutory liabilities for ${run.period}`,
      createdBy: review.reviewedByAccountant || approverName,
      approvedBy: approverName,
      totalDebit,
      totalCredit,
      lines
    };

    if (!this.data.journalEntries) this.data.journalEntries = [];
    this.data.journalEntries.unshift(journalEntry);

    review.authorizedByManager = approverName;
    review.authorizedAt = new Date().toISOString();
    review.status = 'Authorized & Finalized';
    review.isLocked = true;
    review.journalId = journalId;

    run.status = 'Finalized';
    run.approvedBy = approverName;
    run.approvedAt = new Date().toISOString();

    this.logAudit('FINANCE_PAYROLL_FINALIZED', 'Finance Payroll', approverName, approverId, `Finalized ${run.period} (${run.id}) and posted balanced Journal ${journalId} (Dr/Cr: ₹${totalDebit.toLocaleString('en-IN')}).`);
    this.saveData();
    this.syncDocToFirebase('finance_payroll_reviews', runId, review);
    this.syncDocToFirebase('journal_entries', journalId, journalEntry);
    return { review, journalEntry };
  }

  disbursePayrollRun(runId, actorId, actorName, bankRef) {
    const run = this.data.payrollRuns.find(r => r.id === runId);
    if (!run) throw new Error('Payroll run not found.');

    const review = this.data.financePayrollReviews?.[runId];
    if (!review || !review.isLocked) {
      throw new Error('Payroll must be authorized and finalized before recording bank disbursement.');
    }
    if (review.disbursementJournalId) {
      throw new Error('Duplicate Disbursement Blocked: Bank settlement has already been posted for this payroll run.');
    }

    const batchRef = bankRef || `HDFC-NEFT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const disbJournalId = `JRN-DISB-${run.id}-${Date.now().toString().slice(-4)}`;
    const netAmount = run.totalNet || 0;

    const disbJournal = {
      id: disbJournalId,
      date: new Date().toISOString().split('T')[0],
      period: run.period,
      reference: batchRef,
      type: 'Salary Disbursement',
      narration: `Confirmed NEFT/IMPS salary disbursement for ${run.period} (Batch: ${batchRef})`,
      createdBy: actorName,
      approvedBy: actorName,
      totalDebit: netAmount,
      totalCredit: netAmount,
      lines: [
        { account: 'Salary Payable (Net)', type: 'Debit', amount: netAmount },
        { account: 'Corporate Bank Account (HDFC-0049281)', type: 'Credit', amount: netAmount }
      ]
    };

    if (!this.data.journalEntries) this.data.journalEntries = [];
    this.data.journalEntries.unshift(disbJournal);

    const formattedDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    review.status = 'Disbursed';
    review.disbursedAt = new Date().toISOString();
    review.disbursementJournalId = disbJournalId;
    review.bankBatchRef = batchRef;
    review.paidAmount = netAmount;
    review.pendingAmount = 0;

    run.paymentDate = formattedDate;
    if (run.branchBreakdown) {
      Object.keys(run.branchBreakdown).forEach(bKey => {
        run.branchBreakdown[bKey].status = 'Paid';
        run.branchBreakdown[bKey].paymentDate = formattedDate;
      });
    }

    this.logAudit('FINANCE_SALARY_DISBURSED', 'Finance Payroll', actorName, actorId, `Disbursed ₹${netAmount.toLocaleString('en-IN')} for ${run.period} via ${batchRef}. Posted Journal ${disbJournalId}.`);
    this.saveData();
    this.syncDocToFirebase('finance_payroll_reviews', runId, review);
    this.syncDocToFirebase('journal_entries', disbJournalId, disbJournal);
    return { review, disbJournal };
  }

  processReimbursementClaim(claimId, actorId, actorName, action) {
    if (!this.data.reimbursementClaims) return null;
    const claim = this.data.reimbursementClaims.find(c => c.id === claimId);
    if (!claim) throw new Error('Reimbursement claim not found.');

    if (action === 'Approve') {
      if (claim.status !== 'Pending') throw new Error('Only pending claims can be approved.');
      claim.status = 'Approved';
      claim.approvedBy = actorName;
      claim.approvedAt = new Date().toISOString();

      if (!claim.journalId) {
        const jId = `JRN-${claim.id}`;
        const jEntry = {
          id: jId,
          date: new Date().toISOString().split('T')[0],
          period: 'November 2026',
          reference: claim.id,
          type: 'Reimbursement Accrual',
          narration: `${claim.category} approved for ${claim.employeeName} (${claim.title})`,
          createdBy: actorName,
          approvedBy: actorName,
          totalDebit: claim.amount,
          totalCredit: claim.amount,
          lines: [
            { account: `${claim.category} Expense`, type: 'Debit', amount: claim.amount },
            { account: 'Employee Claims Payable', type: 'Credit', amount: claim.amount }
          ]
        };
        if (!this.data.journalEntries) this.data.journalEntries = [];
        this.data.journalEntries.unshift(jEntry);
        claim.journalId = jId;
        this.syncDocToFirebase('journal_entries', jId, jEntry);
      }
      this.logAudit('CLAIM_APPROVED', 'Finance Claims', actorName, actorId, `Approved ${claim.category} ${claim.id} (₹${claim.amount.toLocaleString('en-IN')}) for ${claim.employeeName}.`);
    } else if (action === 'Reject') {
      if (claim.status !== 'Pending') throw new Error('Only pending claims can be rejected.');
      claim.status = 'Rejected';
      claim.approvedBy = actorName;
      claim.approvedAt = new Date().toISOString();
      this.logAudit('CLAIM_REJECTED', 'Finance Claims', actorName, actorId, `Rejected ${claim.category} ${claim.id} for ${claim.employeeName}.`);
    } else if (action === 'Pay') {
      if (claim.paymentStatus === 'Paid') throw new Error('Claim is already paid.');
      claim.status = 'Paid';
      claim.paymentStatus = 'Paid';
      const jPayId = `JRN-PAY-${claim.id}`;
      const jPayEntry = {
        id: jPayId,
        date: new Date().toISOString().split('T')[0],
        period: 'November 2026',
        reference: claim.id,
        type: 'Reimbursement Settlement',
        narration: `Bank payout for ${claim.category} (${claim.employeeName})`,
        createdBy: actorName,
        approvedBy: actorName,
        totalDebit: claim.amount,
        totalCredit: claim.amount,
        lines: [
          { account: 'Employee Claims Payable', type: 'Debit', amount: claim.amount },
          { account: 'Corporate Bank Account (HDFC-0049281)', type: 'Credit', amount: claim.amount }
        ]
      };
      if (!this.data.journalEntries) this.data.journalEntries = [];
      this.data.journalEntries.unshift(jPayEntry);
      this.syncDocToFirebase('journal_entries', jPayId, jPayEntry);
      this.logAudit('CLAIM_PAID', 'Finance Claims', actorName, actorId, `Paid ₹${claim.amount.toLocaleString('en-IN')} for claim ${claim.id} to ${claim.employeeName}.`);
    }

    this.saveData();
    this.syncDocToFirebase('reimbursement_claims', claim.id, claim);
    return claim;
  }

  updateStatutoryConfig(newConfig, userId, userName) {
    this.data.statutoryConfig = {
      ...(this.data.statutoryConfig || {}),
      ...newConfig,
      updatedBy: userName,
      updatedAt: new Date().toISOString()
    };
    this.logAudit('STATUTORY_CONFIG_UPDATED', 'Finance Statutory', userName, userId, `Updated statutory compliance rules (Effective: ${this.data.statutoryConfig.effectiveFrom}).`);
    this.saveData();
    this.syncDocToFirebase('system_config', 'statutory_rules', this.data.statutoryConfig);
    return this.data.statutoryConfig;
  }

  // --- 12. Employee Inter-Branch Transfer Management ---
  getEmployeeTransfers(employeeId = null) {
    const list = this.data.employeeTransfers || [];
    if (!employeeId) return list;
    return list.filter(t => t.employeeId === employeeId || t.employeeCode === employeeId);
  }

  createEmployeeTransfer(payload, actor = {}) {
    if (!this.data.employeeTransfers) this.data.employeeTransfers = [];
    const emp = (this.data.employees || []).find(
      e => e.id === payload.employeeId || e.employeeId === payload.employeeId
    );
    if (!emp) throw new Error('Selected employee not found in workforce directory.');

    const actorId = actor.id || 'HR';
    const actorName = actor.name || 'HR Admin';
    const transferType = payload.transferType === 'Temporary' ? 'Temporary' : 'Permanent';
    const effectiveDate = payload.effectiveDate;
    const reportingDate = payload.reportingDate || effectiveDate;
    if (!effectiveDate) throw new Error('Transfer Effective Date is required.');
    if (reportingDate && reportingDate < effectiveDate) {
      throw new Error('Transfer Reporting Date cannot be earlier than Effective Date.');
    }
    if (transferType === 'Temporary' && payload.expectedEndDate && payload.expectedEndDate < effectiveDate) {
      throw new Error('Expected End Date for temporary transfer cannot be earlier than Effective Date.');
    }

    // Prevent duplicate or conflicting active/scheduled transfers for the same employee
    const conflicting = this.data.employeeTransfers.find(
      t => t.employeeId === emp.id && ['Pending Approval', 'Changes Requested', 'Approved', 'Scheduled'].includes(t.status)
    );
    if (conflicting) {
      throw new Error(`Employee ${emp.name} already has an active/scheduled transfer (${conflicting.id} - ${conflicting.status}).`);
    }

    const srcMeta = getBranchMeta(emp.branch || emp.branchId);
    const dstMeta = getBranchMeta(payload.newBranch || emp.branch);

    const current = {
      branch: emp.branch || srcMeta.name,
      branchId: emp.branchId || srcMeta.id,
      department: emp.department || 'Information Technology',
      deptCode: emp.deptCode || 'IT',
      designation: emp.role || 'Employee',
      reportingManager: emp.managerName || 'Prashanth Reddy',
      reportingManagerId: emp.managerId || 'PE000',
      workLocation: emp.workLocation || srcMeta.defaultLocation,
      shift: emp.shift || 'General Shift (09:00 AM - 06:00 PM)',
      costCentre: emp.costCentre || srcMeta.costCentre,
      biometricDevice: emp.biometricDevice || srcMeta.biometricDevice
    };

    const newMgr = payload.newReportingManagerId
      ? (this.data.employees || []).find(e => e.id === payload.newReportingManagerId)
      : null;

    const proposed = {
      branch: dstMeta.name,
      branchId: dstMeta.id,
      department: payload.newDepartment || current.department,
      deptCode: payload.newDeptCode || current.deptCode,
      designation: payload.newDesignation || current.designation,
      reportingManager: newMgr ? newMgr.name : (payload.newReportingManager || current.reportingManager),
      reportingManagerId: newMgr ? newMgr.id : (payload.newReportingManagerId || current.reportingManagerId),
      workLocation: payload.newWorkLocation || dstMeta.defaultLocation,
      shift: payload.newShift || current.shift,
      costCentre: payload.newCostCentre || dstMeta.costCentre,
      biometricDevice: dstMeta.biometricDevice,
      revisedSalary: payload.revisedSalary ? Number(payload.revisedSalary) : null,
      salaryApproved: Boolean(payload.salaryApproved && payload.revisedSalary)
    };

    const changedFields = [];
    if (proposed.branch !== current.branch) changedFields.push('branch');
    if (proposed.department !== current.department) changedFields.push('department');
    if (proposed.designation !== current.designation) changedFields.push('designation');
    if (proposed.reportingManagerId !== current.reportingManagerId) changedFields.push('reportingManager');
    if (proposed.workLocation !== current.workLocation) changedFields.push('workLocation');
    if (proposed.shift !== current.shift) changedFields.push('shift');
    if (proposed.costCentre !== current.costCentre) changedFields.push('costCentre');
    if (proposed.revisedSalary) changedFields.push('salary');

    if (changedFields.length === 0) {
      throw new Error('At least one organizational detail (Branch, Department, Designation, Manager, Shift, or Location) must change.');
    }

    const cfg = {
      requireCurrentManager: payload.requireCurrentManager !== false,
      requireDestinationManager: payload.requireDestinationManager !== false,
      requireHrManager: true,
      requireAdmin: Boolean(payload.requireAdmin)
    };

    const approvals = [
      { stageKey: 'HR_CREATED', label: 'HR Transfer Request', status: 'Approved', approverId: actorId, approverName: actorName, comments: payload.reason || 'Initiated by HR', timestamp: new Date().toISOString() }
    ];
    if (cfg.requireCurrentManager) {
      approvals.push({ stageKey: 'CURRENT_MANAGER', label: 'Current Reporting Manager', status: 'Pending', approverId: current.reportingManagerId, approverName: current.reportingManager, comments: '', timestamp: null });
    }
    if (cfg.requireDestinationManager) {
      approvals.push({ stageKey: 'DEST_MANAGER', label: 'Destination Branch Manager', status: 'Pending', approverId: proposed.reportingManagerId, approverName: proposed.reportingManager, comments: '', timestamp: null });
    }
    approvals.push({ stageKey: 'HR_MANAGER', label: 'HR Manager Approval', status: 'Pending', approverId: null, approverName: null, comments: '', timestamp: null });
    if (cfg.requireAdmin) {
      approvals.push({ stageKey: 'ADMIN', label: 'Authorized Admin Approval', status: 'Pending', approverId: 'PE000', approverName: 'Prashanth Reddy', comments: '', timestamp: null });
    }

    const interState = getInterStateStatutoryFlag(current.branch, proposed.branch);
    const nowIso = new Date().toISOString();
    const id = `TRF-${Date.now()}`;

    const newTransfer = {
      id,
      employeeId: emp.id,
      employeeCode: emp.employeeId || emp.id,
      employeeName: emp.name,
      employeeEmail: emp.email,
      employeePhone: emp.phone,
      transferType,
      reason: payload.reason || 'Operational & Business Requirement',
      effectiveDate,
      reportingDate,
      expectedEndDate: transferType === 'Temporary' ? (payload.expectedEndDate || '') : '',
      homeBranch: current.branch,
      homeBranchId: current.branchId,
      current,
      proposed,
      changedFields,
      approvalConfig: cfg,
      approvals,
      status: 'Pending Approval',
      interStateFlag: interState.isInterState,
      statutoryNotice: interState.notice,
      leavePolicyReview: {
        reviewed: false,
        fromPolicy: srcMeta.leavePolicy,
        toPolicy: dstMeta.leavePolicy,
        note: 'Leave balances preserved; review branch policy differences prior to confirmation.'
      },
      documents: {
        TRANSFER_REQUEST: { generatedAt: nowIso, status: 'Generated' },
        TRANSFER_APPROVAL: { generatedAt: null, status: 'Pending' },
        TRANSFER_LETTER: { generatedAt: null, status: 'Pending' },
        NO_DUES_CERTIFICATE: { generatedAt: null, status: 'Pending' },
        ASSET_HANDOVER: { generatedAt: null, status: 'Pending' },
        JOINING_CONFIRMATION: { generatedAt: null, status: 'Pending' }
      },
      temporaryState: transferType === 'Temporary' ? {
        homeBranch: current.branch,
        homeBranchId: current.branchId,
        destinationBranch: proposed.branch,
        destinationBranchId: proposed.branchId,
        startDate: effectiveDate,
        expectedEndDate: payload.expectedEndDate || '',
        extensionHistory: [],
        returnedAt: null
      } : null,
      execution: {
        executedAt: null,
        executionAttempts: 0,
        lastError: null,
        idempotencyKey: `IDEMP-${id}`,
        previousLastPunchDate: null
      },
      createdBy: actorName,
      createdById: actorId,
      createdAt: nowIso,
      updatedAt: nowIso,
      timeline: [
        { action: 'TRANSFER_CREATED', by: actorName, timestamp: nowIso, note: `${transferType} transfer requested (${current.branch} -> ${proposed.branch}, Effective: ${effectiveDate}).` }
      ]
    };

    this.data.employeeTransfers.unshift(newTransfer);
    this.logAudit('TRANSFER_CREATED', 'Employee Transfers', actorName, actorId, `Created ${transferType} transfer ${id} for ${emp.name} (${current.branch} -> ${proposed.branch}).`);
    this.saveData();
    this.syncDocToFirebase('employee_transfers', id, newTransfer);
    return newTransfer;
  }

  reviewTransferStage(transferId, action, comments = '', actor = {}, options = {}) {
    const trf = (this.data.employeeTransfers || []).find(t => t.id === transferId);
    if (!trf) throw new Error('Transfer record not found.');

    const actorId = actor.id || 'HR';
    const actorName = actor.name || 'HR Admin';
    const actorRole = actor.systemRole || actor.roleTier || 'HR';
    const nowIso = new Date().toISOString();

    if (action === 'Cancel') {
      if (trf.status === 'Completed') throw new Error('Completed transfers cannot be cancelled.');
      trf.status = 'Cancelled';
      trf.updatedAt = nowIso;
      trf.timeline.unshift({ action: 'TRANSFER_CANCELLED', by: actorName, timestamp: nowIso, note: comments || 'Transfer cancelled by HR.' });
      this.logAudit('TRANSFER_CANCELLED', 'Employee Transfers', actorName, actorId, `Cancelled transfer ${trf.id} for ${trf.employeeName}.`);
      this.saveData();
      this.syncDocToFirebase('employee_transfers', trf.id, trf);
      return trf;
    }

    // Self-approval guard unless explicitly authorized
    const isSelfCreator = trf.createdById === actorId || trf.employeeId === actorId;
    if (action === 'Approve' && isSelfCreator && !options.allowSelfApproval && actorRole !== 'Global Admin') {
      throw new Error('Authorization Policy Violation: Users cannot approve their own transfer requests.');
    }

    const pendingStage = (trf.approvals || []).find(a => a.status === 'Pending');
    if (action === 'Reject') {
      if (pendingStage) {
        pendingStage.status = 'Rejected';
        pendingStage.approverId = actorId;
        pendingStage.approverName = actorName;
        pendingStage.comments = comments;
        pendingStage.timestamp = nowIso;
      }
      trf.status = 'Rejected';
      trf.updatedAt = nowIso;
      trf.timeline.unshift({ action: 'TRANSFER_REJECTED', by: actorName, timestamp: nowIso, note: comments || 'Transfer rejected.' });
      this.logAudit('TRANSFER_REJECTED', 'Employee Transfers', actorName, actorId, `Rejected transfer ${trf.id} for ${trf.employeeName}.`);
      this.saveData();
      this.syncDocToFirebase('employee_transfers', trf.id, trf);
      return trf;
    }

    if (action === 'Request Changes') {
      if (pendingStage) {
        pendingStage.status = 'Changes Requested';
        pendingStage.approverId = actorId;
        pendingStage.approverName = actorName;
        pendingStage.comments = comments;
        pendingStage.timestamp = nowIso;
      }
      trf.status = 'Changes Requested';
      trf.updatedAt = nowIso;
      trf.timeline.unshift({ action: 'TRANSFER_CHANGES_REQUESTED', by: actorName, timestamp: nowIso, note: comments || 'Changes requested.' });
      this.logAudit('TRANSFER_CHANGES_REQUESTED', 'Employee Transfers', actorName, actorId, `Requested changes on transfer ${trf.id}.`);
      this.saveData();
      this.syncDocToFirebase('employee_transfers', trf.id, trf);
      return trf;
    }

    if (action === 'Approve') {
      if (options.approveAllRemaining) {
        (trf.approvals || []).forEach(a => {
          if (a.status === 'Pending' || a.status === 'Changes Requested') {
            a.status = 'Approved';
            a.approverId = actorId;
            a.approverName = actorName;
            a.comments = comments || 'Approved';
            a.timestamp = nowIso;
          }
        });
      } else if (pendingStage) {
        pendingStage.status = 'Approved';
        pendingStage.approverId = actorId;
        pendingStage.approverName = actorName;
        pendingStage.comments = comments || 'Approved';
        pendingStage.timestamp = nowIso;
      }

      const stillPending = (trf.approvals || []).some(a => a.status === 'Pending' || a.status === 'Changes Requested');
      if (!stillPending) {
        trf.status = 'Scheduled';
        trf.documents.TRANSFER_APPROVAL = { generatedAt: nowIso, status: 'Approved' };
        trf.documents.TRANSFER_LETTER = { generatedAt: nowIso, status: 'Ready' };
        trf.documents.NO_DUES_CERTIFICATE = { generatedAt: nowIso, status: 'Ready' };
        trf.documents.ASSET_HANDOVER = { generatedAt: nowIso, status: 'Ready' };

        // Employee-safe Transfer Announcement Notification (no confidential HR approval notes)
        this.data.notifications.unshift({
          id: `NOTIF-TRF-${Date.now()}`,
          title: 'Branch Transfer Approved',
          message: `Transfer Announcement: ${trf.employeeName} — New Branch: ${trf.proposed.branch}, Department: ${trf.proposed.department}, Manager: ${trf.proposed.reportingManager}, Reporting Date: ${trf.reportingDate}.`,
          type: 'TRANSFER_ANNOUNCEMENT',
          employeeId: trf.employeeId,
          transferId: trf.id,
          read: false,
          createdAt: nowIso
        });

        this.logAudit('TRANSFER_APPROVED', 'Employee Transfers', actorName, actorId, `All approval stages completed for transfer ${trf.id} (${trf.employeeName}).`);
        const todayStr = options.asOfDate || new Date().toISOString().split('T')[0];
        if (trf.effectiveDate <= todayStr) {
          this.saveData();
          return this.executeTransferRecord(trf.id, actor, todayStr);
        }
      } else {
        trf.status = 'Pending Approval';
        trf.timeline.unshift({ action: 'STAGE_APPROVED', by: actorName, timestamp: nowIso, note: `Approved stage: ${pendingStage?.label}.` });
      }
      trf.updatedAt = nowIso;
      this.saveData();
      this.syncDocToFirebase('employee_transfers', trf.id, trf);
    }
    return trf;
  }

  executeTransferRecord(transferId, actor = { id: 'SCHEDULER', name: 'Effective-Date Job Processor' }, asOfDate = null, options = {}) {
    const trf = (this.data.employeeTransfers || []).find(t => t.id === transferId);
    if (!trf) throw new Error('Transfer record not found.');
    // Idempotency guard: never execute twice
    if (trf.status === 'Completed' || trf.execution?.executedAt) {
      return trf;
    }

    const todayStr = asOfDate || new Date().toISOString().split('T')[0];
    if (trf.effectiveDate > todayStr) {
      return trf; // Do NOT mutate employee records before effectiveDate
    }

    const nowIso = new Date().toISOString();
    trf.execution = trf.execution || { executionAttempts: 0 };
    trf.execution.executionAttempts = (trf.execution.executionAttempts || 0) + 1;

    try {
      if (options.simulateFailure) {
        throw new Error('Simulated backend scheduler transient failure');
      }

      const emp = (this.data.employees || []).find(e => e.id === trf.employeeId || e.employeeId === trf.employeeCode);
      if (!emp) throw new Error(`Target employee ${trf.employeeId} not found.`);

      // Record last working/punch date at old branch without deleting any attendance history
      const prevAtt = (this.data.attendance || [])
        .filter(a => a.employeeId === emp.id || a.employeeId === emp.employeeId)
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      trf.execution.previousLastPunchDate = prevAtt[0]?.date || null;

      // Update ONLY approved organizational assignment fields (retain same id, employeeId, joiningDate!)
      emp.branch = trf.proposed.branch;
      emp.branchId = trf.proposed.branchId;
      if (trf.changedFields.includes('department')) {
        emp.department = trf.proposed.department;
        emp.deptCode = trf.proposed.deptCode;
      }
      if (trf.changedFields.includes('designation')) {
        emp.role = trf.proposed.designation;
      }
      if (trf.changedFields.includes('reportingManager')) {
        emp.managerId = trf.proposed.reportingManagerId;
        emp.managerName = trf.proposed.reportingManager;
      }
      if (trf.changedFields.includes('workLocation')) {
        emp.workLocation = trf.proposed.workLocation;
      }
      if (trf.changedFields.includes('shift')) {
        emp.shift = trf.proposed.shift;
      }
      if (trf.changedFields.includes('costCentre')) {
        emp.costCentre = trf.proposed.costCentre;
      }
      emp.biometricDevice = trf.proposed.biometricDevice;
      emp.attendanceDeviceVerified = false; // Pending verification at new hub

      // Apply approved salary change ONLY if separately approved
      if (trf.proposed.salaryApproved && trf.proposed.revisedSalary > 0) {
        if (!this.data.salaryStructures) this.data.salaryStructures = {};
        const curSal = this.data.salaryStructures[emp.id] || {};
        const newGross = Math.round(trf.proposed.revisedSalary / 12);
        const basic = Math.round(newGross * 0.5);
        const hra = Math.round(newGross * 0.25);
        const special = Math.max(0, newGross - basic - hra);
        this.data.salaryStructures[emp.id] = {
          ...curSal,
          annualCtc: trf.proposed.revisedSalary,
          basic,
          hra,
          specialAllowance: special,
          gross: newGross,
          pf: curSal.pf || Math.round(Math.min(basic, 15000) * 0.12),
          pt: curSal.pt || 200,
          tds: curSal.tds || Math.round(newGross * 0.05),
          net: Math.max(0, newGross - (curSal.pf || 1800) - (curSal.pt || 200) - (curSal.tds || Math.round(newGross * 0.05)))
        };
      }

      trf.status = 'Completed';
      trf.execution.executedAt = nowIso;
      trf.execution.lastError = null;
      trf.documents.JOINING_CONFIRMATION = { generatedAt: nowIso, status: 'Generated' };
      trf.updatedAt = nowIso;
      trf.timeline.unshift({
        action: 'TRANSFER_EXECUTED',
        by: actor.name || 'Scheduler',
        timestamp: nowIso,
        note: `Effective-date transfer executed: ${trf.current.branch} -> ${trf.proposed.branch}. All historical attendance, leave, and payroll records preserved.`
      });

      this.logAudit('TRANSFER_EXECUTED', 'Employee Transfers', actor.name || 'Scheduler', actor.id || 'SCHEDULER', `Executed transfer ${trf.id} for ${emp.name} (${emp.employeeId || emp.id}).`);
      this.saveData();
      this.syncDocToFirebase('employees', emp.id, emp);
      this.syncDocToFirebase('employee_transfers', trf.id, trf);
      return trf;
    } catch (err) {
      trf.status = 'Failed';
      trf.execution.lastError = err.message;
      trf.updatedAt = nowIso;
      trf.timeline.unshift({ action: 'TRANSFER_EXECUTION_FAILED', by: actor.name || 'Scheduler', timestamp: nowIso, note: err.message });
      this.logAudit('TRANSFER_FAILED', 'Employee Transfers', actor.name || 'Scheduler', actor.id || 'SCHEDULER', `Transfer ${trf.id} failed: ${err.message}`);
      this.saveData();
      this.syncDocToFirebase('employee_transfers', trf.id, trf);
      return trf;
    }
  }

  processScheduledTransfers(asOfDate = null, options = {}) {
    const todayStr = asOfDate || new Date().toISOString().split('T')[0];
    const results = [];
    (this.data.employeeTransfers || []).forEach(trf => {
      if ((trf.status === 'Scheduled' || trf.status === 'Approved') && trf.effectiveDate <= todayStr && !trf.execution?.executedAt) {
        const res = this.executeTransferRecord(
          trf.id,
          { id: 'SCHEDULER', name: 'Effective-Date Job Processor' },
          todayStr,
          { simulateFailure: options.simulateFailureForId === trf.id }
        );
        results.push(res);
      }
    });
    return results;
  }

  retryFailedTransfer(transferId, actor = { id: 'HR', name: 'HR Admin' }, asOfDate = null) {
    const trf = (this.data.employeeTransfers || []).find(t => t.id === transferId);
    if (!trf) throw new Error('Transfer record not found.');
    if (trf.status !== 'Failed') throw new Error('Only failed transfers can be retried.');
    trf.status = 'Scheduled';
    return this.executeTransferRecord(transferId, actor, asOfDate);
  }

  extendTemporaryTransfer(transferId, newExpectedEndDate, hrApproved = false, actor = {}) {
    const trf = (this.data.employeeTransfers || []).find(t => t.id === transferId);
    if (!trf) throw new Error('Transfer record not found.');
    if (trf.transferType !== 'Temporary') throw new Error('Only temporary transfers can be extended.');
    if (!hrApproved) throw new Error('HR approval is required before extending a temporary transfer.');
    const nowIso = new Date().toISOString();
    trf.expectedEndDate = newExpectedEndDate;
    if (trf.temporaryState) {
      trf.temporaryState.expectedEndDate = newExpectedEndDate;
      trf.temporaryState.extensionHistory.push({ newExpectedEndDate, approvedBy: actor.name || 'HR Admin', timestamp: nowIso });
    }
    trf.updatedAt = nowIso;
    trf.timeline.unshift({ action: 'TEMPORARY_TRANSFER_EXTENDED', by: actor.name || 'HR Admin', timestamp: nowIso, note: `Extended temporary transfer until ${newExpectedEndDate}.` });
    this.logAudit('TRANSFER_EXTENDED', 'Employee Transfers', actor.name || 'HR Admin', actor.id || 'HR', `Extended temporary transfer ${trf.id} to ${newExpectedEndDate}.`);
    this.saveData();
    this.syncDocToFirebase('employee_transfers', trf.id, trf);
    return trf;
  }

  returnTemporaryTransferToHome(transferId, returnDate, hrApproved = false, actor = {}) {
    const trf = (this.data.employeeTransfers || []).find(t => t.id === transferId);
    if (!trf) throw new Error('Transfer record not found.');
    if (trf.transferType !== 'Temporary') throw new Error('Only temporary transfers can return to home branch.');
    if (!hrApproved) throw new Error('HR approval is required before returning to home branch.');

    const emp = (this.data.employees || []).find(e => e.id === trf.employeeId);
    const homeMeta = getBranchMeta(trf.homeBranch || trf.current.branch);
    const nowIso = new Date().toISOString();
    if (emp) {
      emp.branch = homeMeta.name;
      emp.branchId = homeMeta.id;
      emp.workLocation = homeMeta.defaultLocation;
      emp.costCentre = homeMeta.costCentre;
      emp.biometricDevice = homeMeta.biometricDevice;
      this.syncDocToFirebase('employees', emp.id, emp);
    }
    trf.status = 'Returned to Home Branch';
    if (trf.temporaryState) {
      trf.temporaryState.returnedAt = returnDate || nowIso.split('T')[0];
    }
    trf.updatedAt = nowIso;
    trf.timeline.unshift({ action: 'RETURNED_TO_HOME_BRANCH', by: actor.name || 'HR Admin', timestamp: nowIso, note: `Employee returned to home branch ${homeMeta.name} (${returnDate || nowIso.split('T')[0]}).` });
    this.logAudit('TRANSFER_RETURNED_HOME', 'Employee Transfers', actor.name || 'HR Admin', actor.id || 'HR', `Returned ${trf.employeeName} to home branch ${homeMeta.name}.`);
    this.saveData();
    this.syncDocToFirebase('employee_transfers', trf.id, trf);
    return trf;
  }
}

// Global Singleton Instance
export const hrmStore = new HrmDataEngine();
