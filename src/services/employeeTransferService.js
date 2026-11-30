// Prashanth Enterprises HRMS - Employee Inter-Branch Transfer Service
// Handles branch metadata, cost centres, inter-state statutory flags, and 6 printable transfer documents.

export const TRANSFER_BRANCHES = [
  {
    id: 'HYD',
    name: 'Hyderabad',
    state: 'Telangana',
    costCentre: 'CC-HYD-101',
    defaultLocation: 'Hyderabad Hub - Hitec City Plot 42',
    biometricDevice: 'HYD-COSEC-GATE-01',
    ptSlab: 'Telangana PT (₹200/mo)',
    leavePolicy: 'TS Standard (12 CL / 10 SL / 18 PL)'
  },
  {
    id: 'CHE',
    name: 'Chennai',
    state: 'Tamil Nadu',
    costCentre: 'CC-CHE-202',
    defaultLocation: 'Chennai Hub - OMR Tech Park Tower B',
    biometricDevice: 'CHE-COSEC-GATE-01',
    ptSlab: 'Tamil Nadu Half-Yearly PT',
    leavePolicy: 'TN Standard (12 CL / 10 SL / 18 PL)'
  },
  {
    id: 'MUM',
    name: 'Mumbai',
    state: 'Maharashtra',
    costCentre: 'CC-MUM-303',
    defaultLocation: 'Mumbai Hub - BKC Platina Level 14',
    biometricDevice: 'MUM-COSEC-GATE-01',
    ptSlab: 'Maharashtra PT (₹200/mo, ₹300 Feb)',
    leavePolicy: 'MH Standard (12 CL / 10 SL / 18 PL)'
  }
];

export const TRANSFER_SHIFTS = [
  'General Shift (09:00 AM - 06:00 PM)',
  'Morning Shift (07:30 AM - 04:30 PM)',
  'Afternoon Shift (01:00 PM - 10:00 PM)',
  'UK / EMEA Overlap (12:30 PM - 09:30 PM)'
];

export const TRANSFER_STATUS_STYLES = {
  'Pending Approval': 'bg-amber-50 text-amber-800 border-amber-200',
  'Changes Requested': 'bg-orange-50 text-orange-800 border-orange-200',
  'Approved': 'bg-brand-50 text-brand-700 border-brand-200',
  'Scheduled': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Completed': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Returned to Home Branch': 'bg-teal-50 text-teal-700 border-teal-200',
  'Rejected': 'bg-rose-50 text-rose-700 border-rose-200',
  'Cancelled': 'bg-slate-100 text-slate-600 border-slate-200',
  'Failed': 'bg-rose-100 text-rose-800 border-rose-300'
};

export const TRANSFER_DOCUMENT_TYPES = [
  { key: 'TRANSFER_REQUEST', title: 'Transfer Request Form' },
  { key: 'TRANSFER_APPROVAL', title: 'Transfer Approval Record' },
  { key: 'TRANSFER_LETTER', title: 'Branch Transfer Letter / Office Order' },
  { key: 'NO_DUES_CERTIFICATE', title: 'Previous Branch No-Dues Certificate' },
  { key: 'ASSET_HANDOVER', title: 'Asset Handover / Reallocation Form' },
  { key: 'JOINING_CONFIRMATION', title: 'New Branch Joining Confirmation' }
];

export function getBranchMeta(branchNameOrId) {
  const key = String(branchNameOrId || '').trim().toLowerCase();
  return (
    TRANSFER_BRANCHES.find(b => b.id.toLowerCase() === key || b.name.toLowerCase() === key) ||
    TRANSFER_BRANCHES[0]
  );
}

export function getInterStateStatutoryFlag(fromBranch, toBranch) {
  const src = getBranchMeta(fromBranch);
  const dst = getBranchMeta(toBranch);
  if (src.state === dst.state) {
    return {
      isInterState: false,
      notice: `Intra-state transfer within ${src.state}. Existing state PT/LWF registration remains valid.`
    };
  }
  return {
    isInterState: true,
    notice: `Inter-state transfer (${src.state} -> ${dst.state}). Flagged for HR/Finance review: update Professional Tax (${src.ptSlab} -> ${dst.ptSlab}) & LWF mapping only after validated payroll configuration.`
  };
}

export function buildTransferDocumentText(docKey, transfer) {
  if (!transfer) return '';
  const cur = transfer.current || {};
  const prop = transfer.proposed || {};
  const ref = `PE/HR/TRF/${new Date(transfer.createdAt || Date.now()).getFullYear()}/${transfer.id}`;

  switch (docKey) {
    case 'TRANSFER_REQUEST':
      return `PRASHANTH ENTERPRISES PRIVATE LIMITED
EMPLOYEE INTER-BRANCH TRANSFER REQUEST
Ref: ${ref} | Date: ${new Date(transfer.createdAt || Date.now()).toLocaleDateString('en-IN')}

Employee: ${transfer.employeeName} (${transfer.employeeCode || transfer.employeeId})
Transfer Type: ${transfer.transferType}
Current Assignment: ${cur.branch} Hub | ${cur.department} | ${cur.designation}
Proposed Assignment: ${prop.branch} Hub | ${prop.department} | ${prop.designation}
Effective Date: ${transfer.effectiveDate} | Reporting Date: ${transfer.reportingDate}
${transfer.transferType === 'Temporary' ? `Expected Return Date: ${transfer.expectedEndDate || 'TBD'}\n` : ''}Reason: ${transfer.reason}
Initiated By: ${transfer.createdBy}`;

    case 'TRANSFER_APPROVAL':
      return `PRASHANTH ENTERPRISES PRIVATE LIMITED
TRANSFER APPROVAL RECORD
Ref: ${ref} | Status: ${transfer.status}

Employee: ${transfer.employeeName} (${transfer.employeeCode || transfer.employeeId})
Route: ${cur.branch} -> ${prop.branch} (${transfer.transferType})
Effective Date: ${transfer.effectiveDate}

APPROVAL CHAIN:
${(transfer.approvals || []).map((a, idx) => `${idx + 1}. ${a.label}: ${a.status}${a.approverName ? ` by ${a.approverName}` : ''}${a.timestamp ? ` on ${new Date(a.timestamp).toLocaleString('en-IN')}` : ''}${a.comments ? ` — "${a.comments}"` : ''}`).join('\n')}`;

    case 'TRANSFER_LETTER':
      return `PRASHANTH ENTERPRISES PRIVATE LIMITED
Registered Office: Plot 42, Hitec City, Hyderabad 500081
OFFICIAL BRANCH TRANSFER OFFICE ORDER

Ref: ${ref}
Date: ${new Date().toLocaleDateString('en-IN')}

To: ${transfer.employeeName}
Employee ID: ${transfer.employeeCode || transfer.employeeId}

Subject: ${transfer.transferType} Inter-Branch Transfer Order (${cur.branch} to ${prop.branch})

Dear ${transfer.employeeName},

Management is pleased to confirm your ${transfer.transferType.toLowerCase()} transfer from our ${cur.branch} Hub to our ${prop.branch} Hub effective ${transfer.effectiveDate}.

NEW ORGANIZATIONAL ASSIGNMENT:
- Branch Hub: ${prop.branch} (${prop.workLocation})
- Department: ${prop.department}
- Designation: ${prop.designation}
- Reporting Manager: ${prop.reportingManager}
- Work Shift: ${prop.shift}
- Cost Centre: ${prop.costCentre}
- Reporting Date: ${transfer.reportingDate}
${transfer.transferType === 'Temporary' ? `- Expected End Date: ${transfer.expectedEndDate || 'As notified by HR'}\n` : ''}
All your existing service tenure, Employee ID (${transfer.employeeCode || transfer.employeeId}), original Date of Joining, historical attendance, leave balances, and payroll history remain 100% preserved.

For PRASHANTH ENTERPRISES PRIVATE LIMITED
Authorized Human Resources & Operations`;

    case 'NO_DUES_CERTIFICATE':
      return `PRASHANTH ENTERPRISES — PREVIOUS BRANCH NO-DUES CERTIFICATE
Ref: ${ref}-NDC

This certifies that ${transfer.employeeName} (${transfer.employeeCode || transfer.employeeId}) has cleared all operational, library, facility access, and local imprest obligations at ${cur.branch} Hub prior to transfer to ${prop.branch} Hub effective ${transfer.effectiveDate}.`;

    case 'ASSET_HANDOVER':
      return `PRASHANTH ENTERPRISES — ASSET HANDOVER & REALLOCATION FORM
Ref: ${ref}-AST

Employee: ${transfer.employeeName} (${transfer.employeeCode || transfer.employeeId})
From Hub: ${cur.branch} (${cur.biometricDevice}) -> To Hub: ${prop.branch} (${prop.biometricDevice})
Laptop & Corporate Workstation: Retained & reallocated to ${prop.costCentre}.
RFID Access Card: Deactivate ${cur.branch} door access on ${transfer.effectiveDate}; issue ${prop.branch} access badge.`;

    case 'JOINING_CONFIRMATION':
    default:
      return `PRASHANTH ENTERPRISES — NEW BRANCH JOINING CONFIRMATION
Ref: ${ref}-JNC

Confirmed that ${transfer.employeeName} (${transfer.employeeCode || transfer.employeeId}) has reported at ${prop.branch} Hub (${prop.workLocation}) under Reporting Manager ${prop.reportingManager} effective ${transfer.effectiveDate}.
Biometric Terminal Mapped: ${prop.biometricDevice}
Cost Centre Mapped: ${prop.costCentre}`;
  }
}

export function downloadTransferDocumentPrintView(title, bodyText, transfer) {
  if (typeof window === 'undefined') return;
  const safeBody = String(bodyText || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${title} - ${transfer?.employeeName || 'Employee'}</title>
  <style>
    @page { size: A4; margin: 18mm; }
    body { font-family: 'Georgia', serif; color: #0f172a; padding: 24px; line-height: 1.6; }
    .hdr { border-bottom: 3px solid #1e3a8a; padding-bottom: 10px; margin-bottom: 18px; font-family: 'Segoe UI', sans-serif; }
    .hdr h1 { margin: 0; font-size: 18px; color: #1e3a8a; }
    .hdr p { margin: 2px 0 0; font-size: 10px; color: #475569; }
    .body { white-space: pre-wrap; font-size: 12px; }
  </style>
</head>
<body>
  <div class="hdr">
    <h1>PRASHANTH ENTERPRISES PRIVATE LIMITED</h1>
    <p>${title} • Employee ID: ${transfer?.employeeCode || transfer?.employeeId || ''}</p>
  </div>
  <div class="body">${safeBody}</div>
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 250); };</script>
</body>
</html>`;
  const win = window.open('', '_blank', 'width=850,height=680');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
}
