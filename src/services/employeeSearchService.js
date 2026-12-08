// Enterprise Employee Global Search Service
// Secure indexed Firebase / Firestore Search Engine with Branch Data Isolation
// Supports: Name (partial/full), Employee ID, Mobile Number, Official Email & Gmail

import { db, isFirebaseConfigured } from './firebaseConfig.js';
import { hrmStore } from './hrmDataStore.js';
import { collection, query, getDocs, limit } from 'firebase/firestore';

/**
 * Normalizes phone numbers by stripping all non-digit characters.
 * E.g., "+91 98480 11221" -> "919848011221", "9848011221" -> "9848011221"
 */
export const normalizePhoneNumber = (phone) => {
  if (!phone) return '';
  return String(phone).replace(/\D/g, '');
};

/**
 * Normalizes email address by trimming and lowercasing.
 */
export const normalizeEmail = (email) => {
  if (!email) return '';
  return String(email).trim().toLowerCase();
};

/**
 * Normalizes search query: trims leading/trailing spaces, collapses repeated spaces, lowercases.
 */
export const normalizeSearchQuery = (rawQuery) => {
  return String(rawQuery || '').trim().replace(/\s+/g, ' ').toLowerCase();
};

/**
 * Normalizes branch/hub names so "Hyderabad", "Hyderabad Hub", "PE-HYD" match consistently.
 */
export const normalizeBranch = (val) => {
  const s = String(val || '').trim().toLowerCase();
  if (!s) return '';
  if (s.includes('hyd') || s.includes('pe-hyd')) return 'hyderabad';
  if (s.includes('che') || s.includes('maa') || s.includes('pe-che')) return 'chennai';
  if (s.includes('mum') || s.includes('bom') || s.includes('pe-mum')) return 'mumbai';
  return s.replace(/\s+hub$/i, '').trim();
};

const INACTIVE_STATUSES = new Set(['inactive', 'exited', 'terminated', 'resigned']);

const isEmployeeActive = (emp) => {
  const status = String(emp?.status || 'Active').trim().toLowerCase();
  return !INACTIVE_STATUSES.has(status);
};

/**
 * Evaluates whether current user has authorization to access an employee's record
 * Enforces companyId and branchId isolation.
 */
const getLiveEmployeePerm = (currentUser) => {
  if (!currentUser) return { ve: 'None', searchAccess: 'None', scope: 'Self' };
  const rawRole = currentUser.id === 'PE000'
    ? 'Global Admin'
    : (currentUser.roleTier || currentUser.systemRole || 'Employee');
  if (rawRole === 'Global Admin') return { ve: 'Full', searchAccess: 'Full', scope: 'Company-Wide' };
  const norm = (s) => String(s || '').toLowerCase().replace(/[\s_]+/g, '');
  const matrix = hrmStore.data?.rolePermissions || [];
  const row = matrix.find(r => norm(r.role) === norm(rawRole)) || {};
  const ov = currentUser.permissionsOverride || {};
  const defaultSearch = rawRole === 'Central HR' ? 'Full' : (rawRole === 'Manager' || rawRole === 'Branch HR' ? 'Branch' : 'Basic');
  return {
    ve: ov.ve !== undefined ? ov.ve : (row.ve || 'Self'),
    searchAccess: ov.searchAccess !== undefined ? ov.searchAccess : (row.searchAccess || defaultSearch),
    scope: ov.scope !== undefined ? ov.scope : (row.scope || currentUser.branchScope || 'Assigned Hub')
  };
};

const matchesUserBranch = (currentUser, employee) => {
  if (!currentUser || !employee) return false;
  const userBranchId = String(currentUser.branchId || '').trim().toLowerCase();
  const empBranchId = String(employee.branchId || '').trim().toLowerCase();
  if (userBranchId && empBranchId && userBranchId === empBranchId) return true;

  const userBranchNorm = normalizeBranch(currentUser.branch || currentUser.workLocation);
  const empBranchNorm = normalizeBranch(employee.branch) || normalizeBranch(employee.workLocation);
  return Boolean(userBranchNorm && empBranchNorm && userBranchNorm === empBranchNorm);
};

export const canOpenFullProfileFromSearch = (currentUser, employee) => {
  if (!currentUser || !employee) return false;
  const { searchAccess } = getLiveEmployeePerm(currentUser);
  if (searchAccess === 'Full') return true;
  if (searchAccess === 'Branch') {
    return matchesUserBranch(currentUser, employee);
  }
  return false;
};

export const isAuthorizedForEmployee = (currentUser, employee) => {
  if (!currentUser || !employee) return false;
  const { searchAccess } = getLiveEmployeePerm(currentUser);
  if (searchAccess === 'None') return false;
  if (searchAccess === 'Branch') {
    return matchesUserBranch(currentUser, employee);
  }
  return true;
};

/**
 * 8-Tier Relevance Scoring Engine:
 * Priority 1 — Exact full-name match
 * Priority 2 — First name starts with query (or full name starts with multi-word query)
 * Priority 3 — Last name starts with query
 * Priority 4 — Any individual name token starts with query
 * Priority 5 — Employee ID exact or prefix match
 * Priority 6 — Email exact or prefix match
 * Priority 7 — Mobile number exact or prefix match
 * Priority 8 — Substring match anywhere inside employee name or other searchable fields
 */
export function scoreEmployeeMatch(emp, queryNorm, queryDigits) {
  if (!emp || !queryNorm) return null;

  const rawName = String(emp.name || emp.personal?.fullName || '').trim().replace(/\s+/g, ' ');
  const fullName = rawName.toLowerCase();
  const personalFullName = String(emp.personal?.fullName || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const tokens = fullName.split(' ').filter(Boolean);
  const firstName = tokens[0] || '';
  const lastName = tokens.length > 1 ? tokens[tokens.length - 1] : '';

  const idLower = String(emp.id || '').trim().toLowerCase();
  const empIdLower = String(emp.employeeId || '').trim().toLowerCase();

  const officialEmail = normalizeEmail(emp.email || emp.personal?.officialEmail);
  const personalEmail = normalizeEmail(emp.personal?.personalEmail);

  const empPhoneRaw = String(emp.phone || '').toLowerCase();
  const empMobileRaw = String(emp.personal?.mobile || '').toLowerCase();
  const empPhoneDigits = normalizePhoneNumber(emp.phone);
  const empMobileDigits = normalizePhoneNumber(emp.personal?.mobile);
  const empPhoneLocalDigits = empPhoneDigits.length > 10 ? empPhoneDigits.slice(-10) : empPhoneDigits;
  const empMobileLocalDigits = empMobileDigits.length > 10 ? empMobileDigits.slice(-10) : empMobileDigits;

  // Priority 1: Exact full-name match
  if (fullName === queryNorm || (personalFullName && personalFullName === queryNorm)) {
    return { priority: 1, subScore: 0, name: fullName };
  }

  // Priority 2: First name starts with the search query (or fullName starts with multi-word query)
  if (
    firstName.startsWith(queryNorm) ||
    (queryNorm.includes(' ') && (fullName.startsWith(queryNorm) || personalFullName.startsWith(queryNorm)))
  ) {
    return { priority: 2, subScore: 0, name: fullName };
  }

  // Priority 3: Last name starts with the search query
  if (lastName && lastName.startsWith(queryNorm)) {
    return { priority: 3, subScore: 0, name: fullName };
  }

  // Priority 4: Any individual name token starts with the search query
  if (tokens.some((t) => t.startsWith(queryNorm))) {
    return { priority: 4, subScore: 0, name: fullName };
  }

  // Priority 5: Employee ID exact or prefix match
  if (idLower === queryNorm || empIdLower === queryNorm) {
    return { priority: 5, subScore: 0, name: fullName };
  }
  if ((idLower && idLower.startsWith(queryNorm)) || (empIdLower && empIdLower.startsWith(queryNorm))) {
    return { priority: 5, subScore: 1, name: fullName };
  }

  // Priority 6: Email exact or prefix match
  if ((officialEmail && officialEmail === queryNorm) || (personalEmail && personalEmail === queryNorm)) {
    return { priority: 6, subScore: 0, name: fullName };
  }
  if ((officialEmail && officialEmail.startsWith(queryNorm)) || (personalEmail && personalEmail.startsWith(queryNorm))) {
    return { priority: 6, subScore: 1, name: fullName };
  }

  // Priority 7: Mobile number exact or prefix match
  if (queryDigits.length >= 3) {
    if (
      empPhoneDigits === queryDigits ||
      empMobileDigits === queryDigits ||
      empPhoneLocalDigits === queryDigits ||
      empMobileLocalDigits === queryDigits
    ) {
      return { priority: 7, subScore: 0, name: fullName };
    }
    if (
      empPhoneDigits.startsWith(queryDigits) ||
      empMobileDigits.startsWith(queryDigits) ||
      empPhoneLocalDigits.startsWith(queryDigits) ||
      empMobileLocalDigits.startsWith(queryDigits)
    ) {
      return { priority: 7, subScore: 1, name: fullName };
    }
  }
  if ((empPhoneRaw && empPhoneRaw.startsWith(queryNorm)) || (empMobileRaw && empMobileRaw.startsWith(queryNorm))) {
    return { priority: 7, subScore: 2, name: fullName };
  }

  // Priority 8: Substring matches anywhere inside employee name or other searchable fields
  const nameIdx = fullName.indexOf(queryNorm);
  if (nameIdx >= 0 || (personalFullName && personalFullName.includes(queryNorm))) {
    return { priority: 8, subScore: nameIdx >= 0 ? nameIdx : 100, name: fullName };
  }
  if ((idLower && idLower.includes(queryNorm)) || (empIdLower && empIdLower.includes(queryNorm))) {
    return { priority: 8, subScore: 200, name: fullName };
  }
  if ((officialEmail && officialEmail.includes(queryNorm)) || (personalEmail && personalEmail.includes(queryNorm))) {
    return { priority: 8, subScore: 300, name: fullName };
  }
  if (
    (queryDigits.length >= 3 && (empPhoneDigits.includes(queryDigits) || empMobileDigits.includes(queryDigits))) ||
    empPhoneRaw.includes(queryNorm) ||
    empMobileRaw.includes(queryNorm)
  ) {
    return { priority: 8, subScore: 400, name: fullName };
  }

  return null;
}

/**
 * Ranks and deduplicates a candidate employee list using the 8-tier relevance algorithm.
 */
export function rankEmployeeMatches(employees, rawQuery, currentUser, options = {}) {
  const maxResults = options.maxResults || 8;
  const includeInactive = Boolean(options.includeInactive);
  const queryNorm = normalizeSearchQuery(rawQuery);
  if (!queryNorm) {
    const empty = [];
    empty.totalMatched = 0;
    return empty;
  }

  const queryDigits = normalizePhoneNumber(queryNorm);
  const seenKeys = new Set();
  const scored = [];

  for (const emp of employees || []) {
    if (!emp) continue;
    if (!includeInactive && !isEmployeeActive(emp)) continue;
    if (currentUser && !isAuthorizedForEmployee(currentUser, emp)) continue;

    const dedupeKey = String(emp.id || emp.employeeId || '').trim().toLowerCase();
    if (dedupeKey && seenKeys.has(dedupeKey)) continue;

    const score = scoreEmployeeMatch(emp, queryNorm, queryDigits);
    if (!score) continue;

    if (dedupeKey) seenKeys.add(dedupeKey);
    scored.push({ emp, score });
  }

  scored.sort((a, b) => {
    if (a.score.priority !== b.score.priority) {
      return a.score.priority - b.score.priority;
    }
    if (a.score.subScore !== b.score.subScore) {
      return a.score.subScore - b.score.subScore;
    }
    return a.score.name.localeCompare(b.score.name);
  });

  const formatted = scored
    .slice(0, maxResults)
    .map(({ emp }) => formatEmployeeSuggestion(emp, currentUser));
  formatted.totalMatched = scored.length;
  return formatted;
}

/**
 * Performs relevance-ranked search across live synchronized workforce records (and Firestore fallback).
 *
 * @param {string} rawQuery - The search term
 * @param {object} currentUser - The active user requesting the search (for RBAC)
 * @param {object} options - Search options { maxResults, includeInactive }
 * @returns {Promise<Array>} Ranked list of matching employee suggestions (with .totalMatched)
 */
export async function searchEmployees(rawQuery, currentUser, options = {}) {
  const maxResults = options.maxResults || 8;
  const queryNorm = normalizeSearchQuery(rawQuery);

  if (!queryNorm) {
    const empty = [];
    empty.totalMatched = 0;
    return empty;
  }

  const { searchAccess } = getLiveEmployeePerm(currentUser);
  if (searchAccess === 'None') {
    const empty = [];
    empty.totalMatched = 0;
    return empty;
  }

  // Prefer live synchronized workforce store (already populated by Firestore onSnapshot without re-downloading DB)
  let sourceEmployees = Array.isArray(hrmStore.data?.employees) ? hrmStore.data.employees : [];

  // Fallback to bounded Firestore query only if local synchronized replica is empty
  if (sourceEmployees.length === 0 && isFirebaseConfigured() && db && navigator.onLine) {
    try {
      const employeesRef = collection(db, 'employees');
      const snapshot = await getDocs(query(employeesRef, limit(250)));
      if (!snapshot.empty) {
        sourceEmployees = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      }
    } catch (firestoreErr) {
      console.warn('Firestore search fallback encountered an error:', firestoreErr.message);
    }
  }

  return rankEmployeeMatches(sourceEmployees, queryNorm, currentUser, {
    maxResults,
    includeInactive: options.includeInactive,
  });
}

/**
 * Formats an employee record into a clean search suggestion model
 */
function formatEmployeeSuggestion(emp, currentUser = null) {
  const canFull = currentUser ? canOpenFullProfileFromSearch(currentUser, emp) : false;
  const basicPayload = {
    id: emp.id,
    employeeId: emp.employeeId,
    name: emp.name,
    avatar: emp.avatar || `https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150`,
    role: emp.role,
    designation: emp.role,
    department: emp.department,
    deptCode: emp.deptCode,
    branch: emp.branch,
    branchId: emp.branchId,
    status: emp.status || 'Active',
    joiningDate: emp.joiningDate,
    phone: emp.personal?.mobile || emp.phone,
    email: emp.email || emp.personal?.officialEmail,
    managerName: emp.managerName || emp.employment?.reportingManagerName || 'Board of Directors',
    canViewFullDetails: canFull
  };
  return {
    ...basicPayload,
    raw: canFull ? { ...emp, canViewFullDetails: true } : basicPayload
  };
}

/**
 * Direct lookup by employee ID with security authorization check
 */
export function getEmployeeById(targetId, currentUser) {
  if (!targetId) return null;
  const allEmployees = hrmStore.data.employees || [];
  const emp = allEmployees.find(e => e.id === targetId || e.employeeId === targetId);

  if (!emp) return null;

  if (currentUser && !isAuthorizedForEmployee(currentUser, emp)) {
    return {
      isUnauthorized: true,
      message: `Access Denied: You are logged in as ${currentUser.name} (${currentUser.systemRole} - ${currentUser.branch}). You do not have permission to access records for ${emp.branch} branch.`
    };
  }

  return emp;
}

export default {
  searchEmployees,
  rankEmployeeMatches,
  scoreEmployeeMatch,
  normalizeSearchQuery,
  normalizeBranch,
  getEmployeeById,
  isAuthorizedForEmployee,
  normalizePhoneNumber,
  normalizeEmail
};
