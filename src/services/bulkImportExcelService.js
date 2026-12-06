import * as XLSX from 'xlsx';

export const BULK_IMPORT_SHEETS = {
  INSTRUCTIONS: 'Instructions',
  MASTER: 'Employee Master',
  SALARY_STRUCTURE: 'Salary Structure',
  SALARY_DEDUCTIONS: 'Salary Deductions',
  BANK_STATUTORY: 'Bank and Statutory Details',
  HISTORICAL_PAYROLL: 'Historical Payroll',
  TAX_REVISION: 'Tax and Salary Revision History'
};

export const SHEET_COLUMNS = {
  [BULK_IMPORT_SHEETS.MASTER]: [
    'Employee ID',
    'Full Name',
    'Mobile Number',
    'Email',
    'Date of Birth',
    'Gender',
    'Date of Joining',
    'Employment Status',
    'Branch',
    'Department',
    'Designation',
    'Reporting Manager',
    'Work Location'
  ],
  [BULK_IMPORT_SHEETS.SALARY_STRUCTURE]: [
    'Employee ID',
    'Salary Effective Date',
    'Basic Salary',
    'HRA',
    'Conveyance Allowance',
    'Special Allowance',
    'Other Allowances',
    'Other Earnings',
    'Gross Monthly Salary',
    'Annual CTC',
    'Salary Frequency'
  ],
  [BULK_IMPORT_SHEETS.SALARY_DEDUCTIONS]: [
    'Employee ID',
    'PF Deduction',
    'ESI Deduction',
    'Professional Tax',
    'Other Deductions',
    'Total Deductions',
    'Net Salary'
  ],
  [BULK_IMPORT_SHEETS.BANK_STATUTORY]: [
    'Employee ID',
    'Bank Account Number',
    'IFSC Code',
    'Bank Name',
    'PAN',
    'UAN',
    'ESIC Number'
  ],
  [BULK_IMPORT_SHEETS.HISTORICAL_PAYROLL]: [
    'Employee ID',
    'Payroll Month',
    'Payroll Year',
    'Paid Days',
    'Leave Days',
    'Basic Earnings',
    'HRA Earnings',
    'Other Earnings',
    'Gross Earnings',
    'PF Deduction',
    'ESI Deduction',
    'Professional Tax',
    'Other Deductions',
    'Total Deductions',
    'Net Salary',
    'Payment Status',
    'Payment Date',
    'Payslip Reference'
  ],
  [BULK_IMPORT_SHEETS.TAX_REVISION]: [
    'Employee ID',
    'Effective Date',
    'Previous Basic Salary',
    'Revised Basic Salary',
    'Previous Gross Salary',
    'Revised Gross Salary',
    'Previous Annual CTC',
    'Revised Annual CTC',
    'Tax Declaration Financial Year',
    'Tax Regime',
    'Declared Investment Amount',
    'Investment Proof Reference'
  ]
};

const SAMPLE_EMP_ID = 'SAMPLE-EMP-001';

const DATE_COLUMNS = new Set([
  'Date of Birth',
  'Date of Joining',
  'Salary Effective Date',
  'Payment Date',
  'Effective Date'
]);

const AMOUNT_COLUMNS = new Set([
  'Basic Salary',
  'HRA',
  'Conveyance Allowance',
  'Special Allowance',
  'Other Allowances',
  'Other Earnings',
  'Gross Monthly Salary',
  'Annual CTC',
  'PF Deduction',
  'ESI Deduction',
  'Professional Tax',
  'Other Deductions',
  'Total Deductions',
  'Net Salary',
  'Basic Earnings',
  'HRA Earnings',
  'Gross Earnings',
  'Previous Basic Salary',
  'Revised Basic Salary',
  'Previous Gross Salary',
  'Revised Gross Salary',
  'Previous Annual CTC',
  'Revised Annual CTC',
  'Declared Investment Amount'
]);

function applySheetFormatting(ws, headers) {
  ws['!cols'] = headers.map((h) => ({ wch: Math.max(h.length + 4, 18) }));
  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
  for (let R = range.s.r + 1; R <= range.e.r; R++) {
    for (let C = range.s.c; C <= range.e.c; C++) {
      const header = headers[C];
      const addr = XLSX.utils.encode_cell({ r: R, c: C });
      const cell = ws[addr];
      if (!cell) continue;
      if (DATE_COLUMNS.has(header)) {
        cell.z = 'yyyy-mm-dd';
      } else if (AMOUNT_COLUMNS.has(header) && typeof cell.v === 'number') {
        cell.z = '#,##0';
      }
    }
  }
  return ws;
}

export function buildBulkImportWorkbook(defaultBranch = 'Hyderabad') {
  const wb = XLSX.utils.book_new();

  // Instructions Sheet
  const instructionsRows = [
    {
      Section: 'Overview',
      Rule: 'This workbook contains 6 worksheets linked by Employee ID. Do not rename worksheet tabs or column headings.'
    },
    {
      Section: 'Sample Rows',
      Rule: `Rows with Employee ID "${SAMPLE_EMP_ID}" are format examples only and are automatically skipped during import. Replace or add your real employee rows below.`
    },
    {
      Section: 'Date Formatting',
      Rule: 'All dates (Date of Birth, Date of Joining, Salary Effective Date, Payment Date, Effective Date) must use YYYY-MM-DD format (e.g., 2026-12-01).'
    },
    {
      Section: 'Amount Formatting',
      Rule: 'Enter numeric INR amounts without currency symbols (e.g., 45000, not ₹45,000).'
    },
    {
      Section: 'Employee ID Linking',
      Rule: 'Every row in Salary Structure, Salary Deductions, Bank and Statutory Details, Historical Payroll, and Tax and Salary Revision History must match an Employee ID in Employee Master.'
    },
    {
      Section: 'Historical Payroll & Revisions',
      Rule: 'Multiple rows per Employee ID are supported in Historical Payroll (one per Month+Year) and Tax and Salary Revision History. Historical payslips are preserved exactly as supplied.'
    },
    {
      Section: 'Branch Security',
      Rule: `Branch HR imports are locked to your authorized branch (${defaultBranch}). Cross-branch values will be rejected/enforced by backend validation.`
    }
  ];
  const wsInst = XLSX.utils.json_to_sheet(instructionsRows);
  wsInst['!cols'] = [{ wch: 28 }, { wch: 110 }];
  XLSX.utils.book_append_sheet(wb, wsInst, BULK_IMPORT_SHEETS.INSTRUCTIONS);

  // Sheet 1: Employee Master
  const masterSample = [
    {
      'Employee ID': SAMPLE_EMP_ID,
      'Full Name': 'Sample Employee (Example Only)',
      'Mobile Number': '+91 98480 00001',
      Email: 'sample.employee@prashanthenterprises.in',
      'Date of Birth': '1994-05-15',
      Gender: 'Male',
      'Date of Joining': '2026-12-01',
      'Employment Status': 'Active',
      Branch: defaultBranch,
      Department: 'Information Technology',
      Designation: 'Software Engineer',
      'Reporting Manager': 'Rajesh Kannan',
      'Work Location': `${defaultBranch} Hub`
    }
  ];
  XLSX.utils.book_append_sheet(
    wb,
    applySheetFormatting(
      XLSX.utils.json_to_sheet(masterSample, { header: SHEET_COLUMNS[BULK_IMPORT_SHEETS.MASTER] }),
      SHEET_COLUMNS[BULK_IMPORT_SHEETS.MASTER]
    ),
    BULK_IMPORT_SHEETS.MASTER
  );

  // Sheet 2: Salary Structure
  const salarySample = [
    {
      'Employee ID': SAMPLE_EMP_ID,
      'Salary Effective Date': '2026-12-01',
      'Basic Salary': 36000,
      HRA: 18000,
      'Conveyance Allowance': 1600,
      'Special Allowance': 34400,
      'Other Allowances': 0,
      'Other Earnings': 0,
      'Gross Monthly Salary': 90000,
      'Annual CTC': 1080000,
      'Salary Frequency': 'Monthly'
    }
  ];
  XLSX.utils.book_append_sheet(
    wb,
    applySheetFormatting(
      XLSX.utils.json_to_sheet(salarySample, { header: SHEET_COLUMNS[BULK_IMPORT_SHEETS.SALARY_STRUCTURE] }),
      SHEET_COLUMNS[BULK_IMPORT_SHEETS.SALARY_STRUCTURE]
    ),
    BULK_IMPORT_SHEETS.SALARY_STRUCTURE
  );

  // Sheet 3: Salary Deductions
  const dedSample = [
    {
      'Employee ID': SAMPLE_EMP_ID,
      'PF Deduction': 1800,
      'ESI Deduction': 0,
      'Professional Tax': 200,
      'Other Deductions': 0,
      'Total Deductions': 2000,
      'Net Salary': 88000
    }
  ];
  XLSX.utils.book_append_sheet(
    wb,
    applySheetFormatting(
      XLSX.utils.json_to_sheet(dedSample, { header: SHEET_COLUMNS[BULK_IMPORT_SHEETS.SALARY_DEDUCTIONS] }),
      SHEET_COLUMNS[BULK_IMPORT_SHEETS.SALARY_DEDUCTIONS]
    ),
    BULK_IMPORT_SHEETS.SALARY_DEDUCTIONS
  );

  // Sheet 4: Bank and Statutory Details
  const bankSample = [
    {
      'Employee ID': SAMPLE_EMP_ID,
      'Bank Account Number': '5010048291001',
      'IFSC Code': 'HDFC0001823',
      'Bank Name': 'HDFC Bank Ltd',
      PAN: 'ABCDE1234F',
      UAN: '100984920001',
      'ESIC Number': ''
    }
  ];
  XLSX.utils.book_append_sheet(
    wb,
    applySheetFormatting(
      XLSX.utils.json_to_sheet(bankSample, { header: SHEET_COLUMNS[BULK_IMPORT_SHEETS.BANK_STATUTORY] }),
      SHEET_COLUMNS[BULK_IMPORT_SHEETS.BANK_STATUTORY]
    ),
    BULK_IMPORT_SHEETS.BANK_STATUTORY
  );

  // Sheet 5: Historical Payroll
  const histSample = [
    {
      'Employee ID': SAMPLE_EMP_ID,
      'Payroll Month': 'November',
      'Payroll Year': 2026,
      'Paid Days': 30,
      'Leave Days': 0,
      'Basic Earnings': 36000,
      'HRA Earnings': 18000,
      'Other Earnings': 36000,
      'Gross Earnings': 90000,
      'PF Deduction': 1800,
      'ESI Deduction': 0,
      'Professional Tax': 200,
      'Other Deductions': 0,
      'Total Deductions': 2000,
      'Net Salary': 88000,
      'Payment Status': 'Paid',
      'Payment Date': '2026-11-30',
      'Payslip Reference': 'PAY-2026-11-SAMPLE-EMP-001'
    }
  ];
  XLSX.utils.book_append_sheet(
    wb,
    applySheetFormatting(
      XLSX.utils.json_to_sheet(histSample, { header: SHEET_COLUMNS[BULK_IMPORT_SHEETS.HISTORICAL_PAYROLL] }),
      SHEET_COLUMNS[BULK_IMPORT_SHEETS.HISTORICAL_PAYROLL]
    ),
    BULK_IMPORT_SHEETS.HISTORICAL_PAYROLL
  );

  // Sheet 6: Tax and Salary Revision History
  const revSample = [
    {
      'Employee ID': SAMPLE_EMP_ID,
      'Effective Date': '2026-04-01',
      'Previous Basic Salary': 32000,
      'Revised Basic Salary': 36000,
      'Previous Gross Salary': 80000,
      'Revised Gross Salary': 90000,
      'Previous Annual CTC': 960000,
      'Revised Annual CTC': 1080000,
      'Tax Declaration Financial Year': 'FY 2026-27',
      'Tax Regime': 'New Regime (Sec 115BAC)',
      'Declared Investment Amount': 150000,
      'Investment Proof Reference': '80C-PPF-2026'
    }
  ];
  XLSX.utils.book_append_sheet(
    wb,
    applySheetFormatting(
      XLSX.utils.json_to_sheet(revSample, { header: SHEET_COLUMNS[BULK_IMPORT_SHEETS.TAX_REVISION] }),
      SHEET_COLUMNS[BULK_IMPORT_SHEETS.TAX_REVISION]
    ),
    BULK_IMPORT_SHEETS.TAX_REVISION
  );

  return wb;
}

export function downloadBulkImportTemplate(defaultBranch = 'Hyderabad') {
  const wb = buildBulkImportWorkbook(defaultBranch);
  const branchSlug = String(defaultBranch || 'All').replace(/\s+/g, '_');
  const filename = `Prashanth_Enterprises_Bulk_Import_Template_${branchSlug}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

function toNumberOrNull(val) {
  if (val === undefined || val === null || String(val).trim() === '') return null;
  const cleaned = String(val).replace(/[₹,\s]/g, '');
  const n = Number(cleaned);
  return Number.isNaN(n) ? null : n;
}

function isValidIsoDate(val) {
  if (!val) return true;
  const s = String(val).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T00:00:00`).getTime());
}

export function parseAndValidateBulkWorkbook(
  arrayBuffer,
  { existingEmployeeIds = new Set(), isMultiBranchAuthorized = true, authorizedBranch = 'Hyderabad' } = {}
) {
  const wb = XLSX.read(arrayBuffer, { type: 'array' });
  const allowedSheetNames = new Set(Object.values(BULK_IMPORT_SHEETS));
  const unsupportedSheets = wb.SheetNames.filter((name) => !allowedSheetNames.has(name));

  const sheetResults = {};
  const unsupportedColumns = {};

  const readSheet = (sheetName) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) {
      sheetResults[sheetName] = {
        sheetName,
        present: false,
        totalRows: 0,
        validRows: 0,
        errors: [{ row: 0, employeeId: '-', message: `Missing required worksheet "${sheetName}".` }]
      };
      return [];
    }
    const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    const headers = (matrix[0] || []).map((h) => String(h).trim()).filter(Boolean);
    const expected = SHEET_COLUMNS[sheetName] || [];
    const extraCols = headers.filter((h) => !expected.includes(h));
    if (extraCols.length > 0) {
      unsupportedColumns[sheetName] = extraCols;
    }

    const rawRows = XLSX.utils.sheet_to_json(ws, { defval: '' });
    // Skip clearly marked sample rows
    return rawRows
      .map((r, i) => ({ ...r, __excelRow: i + 2 }))
      .filter((r) => String(r['Employee ID'] || '').trim().toUpperCase() !== SAMPLE_EMP_ID);
  };

  // 1. Employee Master
  const masterRaw = readSheet(BULK_IMPORT_SHEETS.MASTER);
  const masterMap = new Map();
  const seenMasterIds = new Set();
  const masterErrors = [];

  masterRaw.forEach((r) => {
    const rowNum = r.__excelRow;
    const empId = String(r['Employee ID'] || '').trim();
    const empKey = empId.toUpperCase();
    const fullName = String(r['Full Name'] || '').trim();
    const email = String(r['Email'] || '').trim();
    const uploadedBranch = String(r['Branch'] || '').trim();

    const rowErrs = [];
    if (!empId) rowErrs.push('Missing Employee ID');
    if (!fullName) rowErrs.push('Missing Full Name');
    if (!email || !email.includes('@')) rowErrs.push('Invalid or missing Email');
    if (empKey && existingEmployeeIds.has(empKey)) rowErrs.push('Duplicate Employee ID (already exists in HRMS)');
    if (empKey && seenMasterIds.has(empKey)) rowErrs.push('Duplicate Employee ID in Employee Master');
    if (r['Date of Birth'] && !isValidIsoDate(r['Date of Birth'])) rowErrs.push('Invalid Date of Birth (use YYYY-MM-DD)');
    if (r['Date of Joining'] && !isValidIsoDate(r['Date of Joining'])) rowErrs.push('Invalid Date of Joining (use YYYY-MM-DD)');
    if (!isMultiBranchAuthorized && uploadedBranch && uploadedBranch.toLowerCase() !== authorizedBranch.toLowerCase()) {
      rowErrs.push(`Unauthorized Branch "${uploadedBranch}" (Branch HR locked to ${authorizedBranch})`);
    }

    if (empKey) seenMasterIds.add(empKey);

    if (rowErrs.length > 0) {
      masterErrors.push({ row: rowNum, employeeId: empId || 'N/A', message: rowErrs.join('; ') });
    } else {
      masterMap.set(empKey, {
        rowNum,
        employeeId: empId,
        name: fullName,
        phone: String(r['Mobile Number'] || '').trim(),
        email,
        dob: String(r['Date of Birth'] || '').trim(),
        gender: String(r['Gender'] || '').trim() || 'Male',
        joiningDate: String(r['Date of Joining'] || '').trim(),
        status: String(r['Employment Status'] || '').trim() || 'Active',
        branch: isMultiBranchAuthorized ? (uploadedBranch || authorizedBranch) : authorizedBranch,
        department: String(r['Department'] || '').trim() || 'Operations',
        role: String(r['Designation'] || '').trim() || 'Executive',
        managerName: String(r['Reporting Manager'] || '').trim() || '',
        workLocation: String(r['Work Location'] || '').trim(),
        salaryStructures: [],
        salaryDeductions: null,
        bankStatutory: null,
        payrollHistory: [],
        taxAndRevisions: []
      });
    }
  });

  if (!sheetResults[BULK_IMPORT_SHEETS.MASTER]) {
    sheetResults[BULK_IMPORT_SHEETS.MASTER] = {
      sheetName: BULK_IMPORT_SHEETS.MASTER,
      present: true,
      totalRows: masterRaw.length,
      validRows: masterMap.size,
      errors: masterErrors
    };
  }

  // 2. Salary Structure
  const salRaw = readSheet(BULK_IMPORT_SHEETS.SALARY_STRUCTURE);
  const salErrors = [];
  let salValid = 0;
  salRaw.forEach((r) => {
    const rowNum = r.__excelRow;
    const empId = String(r['Employee ID'] || '').trim();
    const empKey = empId.toUpperCase();
    if (!empKey || !masterMap.has(empKey)) {
      salErrors.push({ row: rowNum, employeeId: empId || 'N/A', message: 'Unmatched Employee ID (not found in Employee Master)' });
      return;
    }
    if (r['Salary Effective Date'] && !isValidIsoDate(r['Salary Effective Date'])) {
      salErrors.push({ row: rowNum, employeeId: empId, message: 'Invalid Salary Effective Date (use YYYY-MM-DD)' });
      return;
    }
    masterMap.get(empKey).salaryStructures.push({
      effectiveDate: String(r['Salary Effective Date'] || '').trim(),
      basic: toNumberOrNull(r['Basic Salary']),
      hra: toNumberOrNull(r['HRA']),
      conveyanceAllowance: toNumberOrNull(r['Conveyance Allowance']),
      specialAllowance: toNumberOrNull(r['Special Allowance']),
      otherAllowances: toNumberOrNull(r['Other Allowances']),
      otherEarnings: toNumberOrNull(r['Other Earnings']),
      gross: toNumberOrNull(r['Gross Monthly Salary']),
      annualCtc: toNumberOrNull(r['Annual CTC']),
      salaryFrequency: String(r['Salary Frequency'] || '').trim() || 'Monthly'
    });
    salValid += 1;
  });
  if (!sheetResults[BULK_IMPORT_SHEETS.SALARY_STRUCTURE]) {
    sheetResults[BULK_IMPORT_SHEETS.SALARY_STRUCTURE] = {
      sheetName: BULK_IMPORT_SHEETS.SALARY_STRUCTURE,
      present: true,
      totalRows: salRaw.length,
      validRows: salValid,
      errors: salErrors
    };
  }

  // 3. Salary Deductions
  const dedRaw = readSheet(BULK_IMPORT_SHEETS.SALARY_DEDUCTIONS);
  const dedErrors = [];
  let dedValid = 0;
  dedRaw.forEach((r) => {
    const rowNum = r.__excelRow;
    const empId = String(r['Employee ID'] || '').trim();
    const empKey = empId.toUpperCase();
    if (!empKey || !masterMap.has(empKey)) {
      dedErrors.push({ row: rowNum, employeeId: empId || 'N/A', message: 'Unmatched Employee ID (not found in Employee Master)' });
      return;
    }
    masterMap.get(empKey).salaryDeductions = {
      pf: toNumberOrNull(r['PF Deduction']),
      esi: toNumberOrNull(r['ESI Deduction']),
      pt: toNumberOrNull(r['Professional Tax']),
      otherDeductions: toNumberOrNull(r['Other Deductions']),
      totalDeductions: toNumberOrNull(r['Total Deductions']),
      net: toNumberOrNull(r['Net Salary'])
    };
    dedValid += 1;
  });
  if (!sheetResults[BULK_IMPORT_SHEETS.SALARY_DEDUCTIONS]) {
    sheetResults[BULK_IMPORT_SHEETS.SALARY_DEDUCTIONS] = {
      sheetName: BULK_IMPORT_SHEETS.SALARY_DEDUCTIONS,
      present: true,
      totalRows: dedRaw.length,
      validRows: dedValid,
      errors: dedErrors
    };
  }

  // 4. Bank and Statutory Details
  const bankRaw = readSheet(BULK_IMPORT_SHEETS.BANK_STATUTORY);
  const bankErrors = [];
  let bankValid = 0;
  bankRaw.forEach((r) => {
    const rowNum = r.__excelRow;
    const empId = String(r['Employee ID'] || '').trim();
    const empKey = empId.toUpperCase();
    if (!empKey || !masterMap.has(empKey)) {
      bankErrors.push({ row: rowNum, employeeId: empId || 'N/A', message: 'Unmatched Employee ID (not found in Employee Master)' });
      return;
    }
    masterMap.get(empKey).bankStatutory = {
      accountNumber: String(r['Bank Account Number'] || '').trim(),
      ifscCode: String(r['IFSC Code'] || '').trim(),
      bankName: String(r['Bank Name'] || '').trim(),
      panNumber: String(r['PAN'] || '').trim(),
      uan: String(r['UAN'] || '').trim(),
      esicNumber: String(r['ESIC Number'] || '').trim()
    };
    bankValid += 1;
  });
  if (!sheetResults[BULK_IMPORT_SHEETS.BANK_STATUTORY]) {
    sheetResults[BULK_IMPORT_SHEETS.BANK_STATUTORY] = {
      sheetName: BULK_IMPORT_SHEETS.BANK_STATUTORY,
      present: true,
      totalRows: bankRaw.length,
      validRows: bankValid,
      errors: bankErrors
    };
  }

  // 5. Historical Payroll (preserve exact values, detect duplicate Emp+Month+Year)
  const histRaw = readSheet(BULK_IMPORT_SHEETS.HISTORICAL_PAYROLL);
  const histErrors = [];
  const seenPayrollKeys = new Set();
  let histValid = 0;
  histRaw.forEach((r) => {
    const rowNum = r.__excelRow;
    const empId = String(r['Employee ID'] || '').trim();
    const empKey = empId.toUpperCase();
    const month = String(r['Payroll Month'] || '').trim();
    const year = String(r['Payroll Year'] || '').trim();

    if (!empKey || !masterMap.has(empKey)) {
      histErrors.push({ row: rowNum, employeeId: empId || 'N/A', message: 'Unmatched Employee ID (not found in Employee Master)' });
      return;
    }
    if (!month || !year) {
      histErrors.push({ row: rowNum, employeeId: empId, message: 'Missing Payroll Month or Payroll Year' });
      return;
    }
    const periodKey = `${empKey}|${month.toLowerCase()}|${year}`;
    if (seenPayrollKeys.has(periodKey)) {
      histErrors.push({ row: rowNum, employeeId: empId, message: `Duplicate payroll entry for ${month} ${year}` });
      return;
    }
    if (r['Payment Date'] && !isValidIsoDate(r['Payment Date'])) {
      histErrors.push({ row: rowNum, employeeId: empId, message: 'Invalid Payment Date (use YYYY-MM-DD)' });
      return;
    }
    seenPayrollKeys.add(periodKey);

    masterMap.get(empKey).payrollHistory.push({
      month,
      year: Number(year) || year,
      paidDays: toNumberOrNull(r['Paid Days']),
      leaveDays: toNumberOrNull(r['Leave Days']),
      basic: toNumberOrNull(r['Basic Earnings']),
      hra: toNumberOrNull(r['HRA Earnings']),
      otherEarnings: toNumberOrNull(r['Other Earnings']),
      gross: toNumberOrNull(r['Gross Earnings']),
      pf: toNumberOrNull(r['PF Deduction']),
      esi: toNumberOrNull(r['ESI Deduction']),
      pt: toNumberOrNull(r['Professional Tax']),
      otherDeductions: toNumberOrNull(r['Other Deductions']),
      totalDeductions: toNumberOrNull(r['Total Deductions']),
      net: toNumberOrNull(r['Net Salary']),
      paymentStatus: String(r['Payment Status'] || '').trim() || 'Paid',
      paymentDate: String(r['Payment Date'] || '').trim(),
      payslipReference: String(r['Payslip Reference'] || '').trim()
    });
    histValid += 1;
  });
  if (!sheetResults[BULK_IMPORT_SHEETS.HISTORICAL_PAYROLL]) {
    sheetResults[BULK_IMPORT_SHEETS.HISTORICAL_PAYROLL] = {
      sheetName: BULK_IMPORT_SHEETS.HISTORICAL_PAYROLL,
      present: true,
      totalRows: histRaw.length,
      validRows: histValid,
      errors: histErrors
    };
  }

  // 6. Tax and Salary Revision History
  const revRaw = readSheet(BULK_IMPORT_SHEETS.TAX_REVISION);
  const revErrors = [];
  let revValid = 0;
  revRaw.forEach((r) => {
    const rowNum = r.__excelRow;
    const empId = String(r['Employee ID'] || '').trim();
    const empKey = empId.toUpperCase();
    if (!empKey || !masterMap.has(empKey)) {
      revErrors.push({ row: rowNum, employeeId: empId || 'N/A', message: 'Unmatched Employee ID (not found in Employee Master)' });
      return;
    }
    if (r['Effective Date'] && !isValidIsoDate(r['Effective Date'])) {
      revErrors.push({ row: rowNum, employeeId: empId, message: 'Invalid Effective Date (use YYYY-MM-DD)' });
      return;
    }
    masterMap.get(empKey).taxAndRevisions.push({
      effectiveDate: String(r['Effective Date'] || '').trim(),
      previousBasic: toNumberOrNull(r['Previous Basic Salary']),
      revisedBasic: toNumberOrNull(r['Revised Basic Salary']),
      previousGross: toNumberOrNull(r['Previous Gross Salary']),
      revisedGross: toNumberOrNull(r['Revised Gross Salary']),
      previousAnnualCtc: toNumberOrNull(r['Previous Annual CTC']),
      revisedAnnualCtc: toNumberOrNull(r['Revised Annual CTC']),
      financialYear: String(r['Tax Declaration Financial Year'] || '').trim(),
      taxRegime: String(r['Tax Regime'] || '').trim(),
      declaredInvestmentAmount: toNumberOrNull(r['Declared Investment Amount']),
      investmentProofReference: String(r['Investment Proof Reference'] || '').trim()
    });
    revValid += 1;
  });
  if (!sheetResults[BULK_IMPORT_SHEETS.TAX_REVISION]) {
    sheetResults[BULK_IMPORT_SHEETS.TAX_REVISION] = {
      sheetName: BULK_IMPORT_SHEETS.TAX_REVISION,
      present: true,
      totalRows: revRaw.length,
      validRows: revValid,
      errors: revErrors
    };
  }

  const orderedSheets = [
    BULK_IMPORT_SHEETS.MASTER,
    BULK_IMPORT_SHEETS.SALARY_STRUCTURE,
    BULK_IMPORT_SHEETS.SALARY_DEDUCTIONS,
    BULK_IMPORT_SHEETS.BANK_STATUTORY,
    BULK_IMPORT_SHEETS.HISTORICAL_PAYROLL,
    BULK_IMPORT_SHEETS.TAX_REVISION
  ].map((name) => sheetResults[name]);

  const totalErrors = orderedSheets.reduce((sum, s) => sum + (s?.errors?.length || 0), 0);

  return {
    records: Array.from(masterMap.values()),
    sheetResults: orderedSheets,
    unsupportedSheets,
    unsupportedColumns,
    totalErrors,
    hasBlockingErrors: totalErrors > 0 || unsupportedSheets.length > 0 || Object.keys(unsupportedColumns).length > 0
  };
}
