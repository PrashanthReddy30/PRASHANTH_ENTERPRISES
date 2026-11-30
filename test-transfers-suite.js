import assert from 'node:assert/strict';
import { hrmStore } from './src/services/hrmDataStore.js';

const emp = hrmStore.data.employees.find(e => e.branch === 'Hyderabad');
assert.ok(emp, 'Hyderabad employee exists');
const origId = emp.id;
const origEmpCode = emp.employeeId;
const origDoj = emp.joiningDate;
const origAttCount = hrmStore.data.attendance.filter(a => a.employeeId === emp.id).length;
const origLeaveBal = JSON.stringify(hrmStore.data.leaveLedger[emp.id]);
const origPayrollRunsCount = hrmStore.data.payrollRuns.length;

// 1. Hyderabad -> Chennai Permanent Transfer (immediate effective date)
const today = new Date().toISOString().split('T')[0];
const trf1 = hrmStore.createEmployeeTransfer({
  employeeId: emp.id,
  transferType: 'Permanent',
  reason: 'Chennai Expansion Lead',
  effectiveDate: today,
  reportingDate: today,
  newBranch: 'Chennai',
  newDepartment: emp.department,
  newDesignation: emp.role,
  requireAdmin: false
}, { id: 'PE016', name: 'Niharika' });
assert.equal(trf1.interStateFlag, true);
assert.equal(trf1.status, 'Pending Approval');

// Self-approval guard check
assert.throws(() => {
  hrmStore.reviewTransferStage(trf1.id, 'Approve', 'Self', { id: 'PE016', name: 'Niharika', systemRole: 'Central HR' });
}, /cannot approve their own/);

// Approve all remaining stages as Global Admin -> executes immediately
const done1 = hrmStore.reviewTransferStage(trf1.id, 'Approve', 'Approved for Chennai', { id: 'PE000', name: 'Prashanth Reddy', systemRole: 'Global Admin' }, { approveAllRemaining: true, asOfDate: today });
assert.equal(done1.status, 'Completed');
assert.equal(emp.branch, 'Chennai');
assert.equal(emp.id, origId);
assert.equal(emp.employeeId, origEmpCode);
assert.equal(emp.joiningDate, origDoj);
assert.equal(hrmStore.data.attendance.filter(a => a.employeeId === emp.id).length, origAttCount, 'Attendance preserved');
assert.equal(JSON.stringify(hrmStore.data.leaveLedger[emp.id]), origLeaveBal, 'Leave balance preserved');
assert.equal(hrmStore.data.payrollRuns.length, origPayrollRunsCount, 'Payroll history preserved');

// 2. Future-dated Chennai -> Mumbai transfer (does NOT mutate before effectiveDate)
const futureDate = '2099-01-15';
const trf2 = hrmStore.createEmployeeTransfer({
  employeeId: emp.id,
  transferType: 'Permanent',
  reason: 'Mumbai Hub Leadership',
  effectiveDate: futureDate,
  reportingDate: futureDate,
  newBranch: 'Mumbai'
}, { id: 'PE016', name: 'Niharika' });
// Duplicate transfer prevention
assert.throws(() => {
  hrmStore.createEmployeeTransfer({ employeeId: emp.id, transferType: 'Permanent', reason: 'Dup', effectiveDate: futureDate, newBranch: 'Hyderabad' }, { id: 'PE016', name: 'Niharika' });
}, /already has an active\/scheduled transfer/);

const sched2 = hrmStore.reviewTransferStage(trf2.id, 'Approve', 'Scheduled', { id: 'PE000', name: 'Prashanth Reddy', systemRole: 'Global Admin' }, { approveAllRemaining: true, asOfDate: today });
assert.equal(sched2.status, 'Scheduled');
assert.equal(emp.branch, 'Chennai', 'Employee branch must not change before effectiveDate');

// 3. Simulated failure + Retry on futureDate
hrmStore.processScheduledTransfers(futureDate, { simulateFailureForId: trf2.id });
assert.equal(trf2.status, 'Failed');
const retried = hrmStore.retryFailedTransfer(trf2.id, { id: 'PE000', name: 'Prashanth Reddy' }, futureDate);
assert.equal(retried.status, 'Completed');
assert.equal(emp.branch, 'Mumbai');

// 4. Temporary transfer & return to home branch
const trf3 = hrmStore.createEmployeeTransfer({
  employeeId: emp.id,
  transferType: 'Temporary',
  reason: '90-day Hyderabad Audit Support',
  effectiveDate: today,
  reportingDate: today,
  expectedEndDate: '2099-04-15',
  newBranch: 'Hyderabad'
}, { id: 'PE016', name: 'Niharika' });
hrmStore.reviewTransferStage(trf3.id, 'Approve', 'Approved Temp', { id: 'PE000', name: 'Prashanth Reddy', systemRole: 'Global Admin' }, { approveAllRemaining: true, asOfDate: today });
assert.equal(emp.branch, 'Hyderabad');
assert.throws(() => hrmStore.returnTemporaryTransferToHome(trf3.id, today, false), /HR approval is required/);
const returned = hrmStore.returnTemporaryTransferToHome(trf3.id, today, true, { id: 'PE016', name: 'Niharika' });
assert.equal(returned.status, 'Returned to Home Branch');
assert.equal(emp.branch, 'Mumbai');

// 5. Rejected & Cancelled transfers
const trf4 = hrmStore.createEmployeeTransfer({ employeeId: emp.id, transferType: 'Permanent', reason: 'Test Reject', effectiveDate: today, newBranch: 'Chennai' }, { id: 'PE016', name: 'Niharika' });
hrmStore.reviewTransferStage(trf4.id, 'Reject', 'Not needed', { id: 'PE000', name: 'Prashanth Reddy', systemRole: 'Global Admin' });
assert.equal(trf4.status, 'Rejected');

const trf5 = hrmStore.createEmployeeTransfer({ employeeId: emp.id, transferType: 'Permanent', reason: 'Test Cancel', effectiveDate: today, newBranch: 'Chennai' }, { id: 'PE016', name: 'Niharika' });
hrmStore.reviewTransferStage(trf5.id, 'Cancel', 'Withdrawn', { id: 'PE016', name: 'Niharika', systemRole: 'Central HR' });
assert.equal(trf5.status, 'Cancelled');

console.log('ALL_TRANSFER_TESTS_PASSED');
