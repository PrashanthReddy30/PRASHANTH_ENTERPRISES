import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export function numberToIndianWords(amount) {
  const num = Math.round(Number(amount) || 0);
  if (num === 0) return 'Zero Rupees Only';

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (n) => {
    if (n < 20) return ones[n];
    return `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ''}`.trim();
  };

  const threeDigits = (n) => {
    const h = Math.floor(n / 100);
    const rem = n % 100;
    return `${h ? `${ones[h]} Hundred${rem ? ' ' : ''}` : ''}${rem ? twoDigits(rem) : ''}`.trim();
  };

  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const rest = num % 1000;

  const parts = [];
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));

  return `${parts.join(' ')} Rupees Only`;
}

export function buildPayslipFilename(employee, payslip) {
  const empId = String(employee?.employeeId || employee?.id || 'EMP')
    .trim()
    .replace(/[^a-zA-Z0-9-]+/g, '-');

  const monthNames = {
    jan: '01', january: '01',
    feb: '02', february: '02',
    mar: '03', march: '03',
    apr: '04', april: '04',
    may: '05',
    jun: '06', june: '06',
    jul: '07', july: '07',
    aug: '08', august: '08',
    sep: '09', september: '09',
    oct: '10', october: '10',
    nov: '11', november: '11',
    dec: '12', december: '12'
  };

  let monthKey = payslip?.monthKey;
  if (!monthKey) {
    const parts = String(payslip?.month || '').trim().split(/\s+/);
    const mNum = monthNames[(parts[0] || '').toLowerCase()] || String(new Date().getMonth() + 1).padStart(2, '0');
    const yr = parts[1] || new Date().getFullYear();
    monthKey = `${yr}-${mNum}`;
  }

  return `PAY-${monthKey}-${empId}.pdf`;
}

function resolvePayslipNumbers(payslip) {
  const basic = Number(payslip?.basic || 0);
  const hra = Number(payslip?.hra || 0);
  const specialAllowance = Number(payslip?.specialAllowance || 0);
  const gross = Number(payslip?.gross || (basic + hra + specialAllowance));
  const pf = Number(payslip?.pf || 0);
  const esi = Number(payslip?.esi ?? (gross > 0 && gross <= 21000 ? Math.round(gross * 0.0075) : 0));
  const pt = Number(payslip?.pt ?? 200);
  const tds = Number(payslip?.tds || 0);
  const totalDeductions = Number(payslip?.totalDeductions || (pf + esi + pt + tds));
  const net = Number(payslip?.net ?? Math.max(0, gross - totalDeductions));

  return { basic, hra, specialAllowance, gross, pf, esi, pt, tds, totalDeductions, net };
}

const fmtRs = (val) => `Rs. ${Number(val || 0).toLocaleString('en-IN')}`;

export function downloadPayslipPdf(employee, payslip) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const nums = resolvePayslipNumbers(payslip);
  const filename = buildPayslipFilename(employee, payslip);
  const netWords = numberToIndianWords(nums.net);

  // Corporate Header Banner
  doc.setFillColor(29, 78, 216); // #1d4ed8
  doc.rect(0, 0, 210, 32, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('PRASHANTH ENTERPRISES', 14, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Corporate Office: Plot 42, Hitec City, Cyberabad, Hyderabad - 500081', 14, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Payslip for ${payslip?.month || 'Salary Period'}`, 14, 26.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Payment Date: ${payslip?.disbursementDate || 'Disbursed'}`, 196, 15, { align: 'right' });
  doc.text(`Status: ${payslip?.status || 'Paid & Disbursed'}`, 196, 21, { align: 'right' });

  // Employee Details Grid
  autoTable(doc, {
    startY: 38,
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 3, textColor: [15, 23, 42] },
    headStyles: { fillColor: [241, 245, 249], textColor: [51, 65, 85], fontStyle: 'bold' },
    head: [['Employee Details', '']],
    body: [
      [`Full Name: ${employee?.name || 'Employee'}`, `Employee ID: ${employee?.employeeId || employee?.id || 'N/A'}`],
      [`Designation: ${employee?.role || 'N/A'}`, `Department: ${employee?.department || 'N/A'}`],
      [`Branch / Hub: ${employee?.branch || 'Hyderabad'}`, `PAN / UAN: ${employee?.panNumber || 'N/A'} / ${employee?.uan || 'N/A'}`],
      [`Payment Status: ${payslip?.status || 'Paid & Disbursed'}`, `Payment Date: ${payslip?.disbursementDate || 'N/A'}`]
    ],
    columnStyles: { 0: { cellWidth: 91 }, 1: { cellWidth: 91 } },
    margin: { left: 14, right: 14 }
  });

  // Two-Column Earnings & Deductions Table
  const tableStartY = (doc.lastAutoTable?.finalY || 82) + 6;
  autoTable(doc, {
    startY: tableStartY,
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 3, textColor: [15, 23, 42] },
    headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255], fontStyle: 'bold' },
    head: [['Earnings', 'Amount', 'Deductions', 'Amount']],
    body: [
      ['Basic Salary', fmtRs(nums.basic), 'Employee PF (EPF 12%)', fmtRs(nums.pf)],
      ['House Rent Allowance (HRA)', fmtRs(nums.hra), 'ESIC Contribution', fmtRs(nums.esi)],
      ['Special Allowance', fmtRs(nums.specialAllowance), 'Professional Tax (PT)', fmtRs(nums.pt)],
      ['', '', 'TDS (Income Tax)', fmtRs(nums.tds)],
      [
        { content: 'Gross Earnings', styles: { fontStyle: 'bold', fillColor: [240, 253, 244] } },
        { content: fmtRs(nums.gross), styles: { fontStyle: 'bold', fillColor: [240, 253, 244], halign: 'right' } },
        { content: 'Total Deductions', styles: { fontStyle: 'bold', fillColor: [254, 242, 242] } },
        { content: fmtRs(nums.totalDeductions), styles: { fontStyle: 'bold', fillColor: [254, 242, 242], halign: 'right' } }
      ]
    ],
    columnStyles: {
      0: { cellWidth: 56 },
      1: { cellWidth: 35, halign: 'right' },
      2: { cellWidth: 56 },
      3: { cellWidth: 35, halign: 'right' }
    },
    margin: { left: 14, right: 14 }
  });

  // Net Salary Disbursed Highlight Box
  const netY = (doc.lastAutoTable?.finalY || 145) + 8;
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(147, 197, 253);
  doc.roundedRect(14, netY, 182, 22, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 64, 175);
  doc.text('NET SALARY DISBURSED (TAKE-HOME PAY)', 19, netY + 7);

  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(fmtRs(nums.net), 191, netY + 9, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Amount in Words: ${netWords}`, 19, netY + 15.5);

  // Footer Note
  doc.setDrawColor(226, 232, 240);
  doc.line(14, 272, 196, 272);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'This is a computer-generated digitally signed payslip from Prashanth Enterprises HRM.',
    105,
    279,
    { align: 'center' }
  );

  doc.save(filename);
  return filename;
}

export function printPayslipClean(employee, payslip) {
  const nums = resolvePayslipNumbers(payslip);
  const netWords = numberToIndianWords(nums.net);
  const win = window.open('', '_blank', 'width=850,height=720');
  if (!win) {
    window.print();
    return;
  }

  win.document.write(`<!doctype html><html><head><title>Payslip - ${employee?.name || ''} (${payslip?.month || ''})</title><style>
    body { font-family: Arial, sans-serif; margin: 28px; color: #0f172a; font-size: 12px; }
    .header { background: #1d4ed8; color: #fff; padding: 18px 20px; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; }
    .header h1 { margin: 0; font-size: 18px; letter-spacing: 0.3px; }
    .header p { margin: 4px 0 0; font-size: 11px; opacity: 0.92; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 18px; margin: 16px 0; padding: 14px; border: 1px solid #cbd5e1; border-radius: 8px; background: #f8fafc; }
    .meta-item strong { color: #475569; font-size: 10px; text-transform: uppercase; display: block; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; }
    th { background: #1e3a8a; color: #fff; font-size: 11px; text-transform: uppercase; text-align: left; }
    .num { text-align: right; font-family: monospace; }
    .gross-row { background: #f0fdf4; font-weight: bold; }
    .ded-row { background: #fef2f2; font-weight: bold; }
    .net-box { margin-top: 16px; padding: 14px 16px; border: 1px solid #93c5fd; background: #eff6ff; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; }
    .net-amt { font-size: 20px; font-weight: 800; font-family: monospace; color: #1e3a8a; }
    .footer { margin-top: 28px; padding-top: 10px; border-top: 1px solid #e2e8f0; text-align: center; font-size: 11px; color: #64748b; font-style: italic; }
    @media print { body { margin: 16px; } }
  </style></head><body>
    <div class="header">
      <div>
        <h1>PRASHANTH ENTERPRISES</h1>
        <p>Corporate Office: Plot 42, Hitec City, Hyderabad - 500081</p>
        <p><strong>Payslip for ${payslip?.month || ''}</strong></p>
      </div>
      <div style="text-align:right;">
        <p>Payment Date: <strong>${payslip?.disbursementDate || 'Disbursed'}</strong></p>
        <p>Status: <strong>${payslip?.status || 'Paid & Disbursed'}</strong></p>
      </div>
    </div>

    <div class="meta-grid">
      <div class="meta-item"><strong>Full Name</strong>${employee?.name || 'Employee'}</div>
      <div class="meta-item"><strong>Employee ID</strong>${employee?.employeeId || employee?.id || 'N/A'}</div>
      <div class="meta-item"><strong>Designation</strong>${employee?.role || 'N/A'}</div>
      <div class="meta-item"><strong>Department</strong>${employee?.department || 'N/A'}</div>
      <div class="meta-item"><strong>Branch / Hub</strong>${employee?.branch || 'Hyderabad'}</div>
      <div class="meta-item"><strong>PAN / UAN</strong>${employee?.panNumber || 'N/A'} / ${employee?.uan || 'N/A'}</div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Earnings</th>
          <th class="num">Amount</th>
          <th>Deductions</th>
          <th class="num">Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr><td>Basic Salary</td><td class="num">₹${nums.basic.toLocaleString('en-IN')}</td><td>Employee PF (EPF 12%)</td><td class="num">₹${nums.pf.toLocaleString('en-IN')}</td></tr>
        <tr><td>House Rent Allowance (HRA)</td><td class="num">₹${nums.hra.toLocaleString('en-IN')}</td><td>ESIC Contribution</td><td class="num">₹${nums.esi.toLocaleString('en-IN')}</td></tr>
        <tr><td>Special Allowance</td><td class="num">₹${nums.specialAllowance.toLocaleString('en-IN')}</td><td>Professional Tax (PT)</td><td class="num">₹${nums.pt.toLocaleString('en-IN')}</td></tr>
        <tr><td></td><td class="num"></td><td>TDS (Income Tax)</td><td class="num">₹${nums.tds.toLocaleString('en-IN')}</td></tr>
        <tr>
          <td class="gross-row">Gross Earnings</td>
          <td class="gross-row num">₹${nums.gross.toLocaleString('en-IN')}</td>
          <td class="ded-row">Total Deductions</td>
          <td class="ded-row num">₹${nums.totalDeductions.toLocaleString('en-IN')}</td>
        </tr>
      </tbody>
    </table>

    <div class="net-box">
      <div>
        <div style="font-size:10px;font-weight:bold;color:#1e40af;text-transform:uppercase;">Net Salary Disbursed</div>
        <div style="font-size:11px;color:#475569;margin-top:4px;">In Words: ${netWords}</div>
      </div>
      <div class="net-amt">₹${nums.net.toLocaleString('en-IN')}</div>
    </div>

    <div class="footer">
      This is a computer-generated digitally signed payslip from Prashanth Enterprises HRM.
    </div>
  </body></html>`);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}
