import React, { useState, useEffect } from 'react';
import { 
  UserCheck, 
  FileText, 
  Sliders, 
  Send, 
  Save, 
  Eye, 
  Download, 
  Upload, 
  CheckCircle2, 
  AlertCircle, 
  ArrowLeft, 
  Plus, 
  Trash2, 
  ShieldCheck, 
  Building2, 
  DollarSign, 
  Mail, 
  Phone, 
  MapPin, 
  Calendar, 
  Clock, 
  Briefcase, 
  CreditCard, 
  FileCheck, 
  Layers, 
  Check, 
  X, 
  ExternalLink,
  ChevronRight,
  User,
  Sparkles,
  Printer,
  Pencil,
  RotateCcw,
  Settings2,
  ArrowRight,
  AlertTriangle,
  RefreshCw
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { 
  calculateSalaryBreakup, 
  DEFAULT_SALARY_RULES,
  MAIN_ONBOARDING_LETTERS,
  downloadLetterPrintPdf,
  DEFAULT_ONBOARDING_TEMPLATES, 
  populateDocumentText, 
  generateOnboardingEmailHtml 
} from '../../services/onboardingService';

export function NewEmployeeOnboarding() {
  const { storeData, hrmStore, currentUser } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const candidateIdParam = searchParams.get('candidateId');
  const caseIdParam = searchParams.get('caseId');

  // Navigation Tabs: 'form' | 'letters' | 'templates' | 'preview'
  const [activeTab, setActiveTab] = useState('form');
  const [activeFormSection, setActiveFormSection] = useState('personal'); // 'personal'|'address'|'employment'|'salary'|'bank'|'emergency'|'education'|'experience'|'documents'
  const [selectedDocForPreview, setSelectedDocForPreview] = useState('APPOINTMENT_LETTER');

  const [toastMessage, setToastMessage] = useState(null);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showFullReviewModal, setShowFullReviewModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Template Management state
  const [templateList, setTemplateList] = useState(storeData.onboardingTemplates || DEFAULT_ONBOARDING_TEMPLATES);
  const [editingTemplate, setEditingTemplate] = useState(null);

  // Load or initialize Case Data
  const existingCases = storeData.onboardingCases || [];
  let initialCase = null;

  if (caseIdParam) {
    initialCase = existingCases.find(c => c.id === caseIdParam);
  } else if (candidateIdParam) {
    initialCase = existingCases.find(c => c.candidateId === candidateIdParam);
  }

  const [onboardingCase, setOnboardingCase] = useState(() => {
    if (initialCase) return JSON.parse(JSON.stringify(initialCase));
    // Clean manual-entry draft (no unwanted pre-filled candidate names or values)
    const defaultEmpId = `EMP-${new Date().getFullYear()}-${String((existingCases.length || 0) + 11).padStart(3, '0')}`;
    return {
      id: `ONB-${Date.now()}`,
      token: `onb-tok-${Date.now().toString(36)}`,
      candidateId: candidateIdParam || `CAN-${Date.now().toString().slice(-4)}`,
      status: 'Draft',
      candidateInfo: {
        name: '',
        email: '',
        phone: '',
        jobTitle: '',
        experience: '',
        department: storeData.departments?.[0]?.name || 'Information Technology',
        branch: storeData.branches?.[0]?.name || 'Hyderabad'
      },
      personal: {
        fullName: '',
        dob: '',
        gender: 'Male',
        personalEmail: '',
        mobile: '',
        alternatePhone: '',
        bloodGroup: '',
        maritalStatus: 'Single',
        photograph: ''
      },
      address: {
        currentAddress: '',
        permanentAddress: '',
        city: '',
        state: '',
        country: 'India',
        pinCode: ''
      },
      employment: {
        employeeId: defaultEmpId,
        dateOfJoining: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
        designation: '',
        department: storeData.departments?.[0]?.name || 'Information Technology',
        deptCode: storeData.departments?.[0]?.code || 'IT',
        employmentType: 'Full-Time Permanent',
        workLocation: 'Hyderabad Hub',
        branch: storeData.branches?.[0]?.name || 'Hyderabad',
        branchId: storeData.branches?.[0]?.id || 'HYD',
        reportingManager: storeData.employees?.[0]?.name || 'Rajesh Kannan',
        reportingManagerId: storeData.employees?.[0]?.id || 'PE003',
        employmentCategory: 'Core Engineering',
        probationPeriod: '6 Months',
        noticePeriod: '60 Days',
        workEmail: ''
      },
      salary: calculateSalaryBreakup(0, DEFAULT_SALARY_RULES, {}),
      salaryRules: { ...DEFAULT_SALARY_RULES },
      salaryOverrides: {},
      bank: {
        accountHolderName: '',
        bankName: '',
        accountNumber: '',
        ifscCode: '',
        branchName: ''
      },
      emergencyContact: {
        name: '',
        relationship: '',
        phone: '',
        address: ''
      },
      education: [],
      previousEmployment: [],
      documents: {
        aadhaar: { name: 'Aadhaar Card', uploaded: false, fileName: '', verified: false, remarks: '' },
        pan: { name: 'PAN Card', uploaded: false, fileName: '', verified: false, remarks: '' },
        photo: { name: 'Passport Size Photograph', uploaded: false, fileName: '', verified: false, remarks: '' },
        education: { name: 'Educational Certificates', uploaded: false, fileName: '', verified: false, remarks: '' },
        previousEmployment: { name: 'Previous Employment Documents', uploaded: false, fileName: '', verified: false, remarks: '' },
        bankProof: { name: 'Bank Proof (Cancelled Cheque / Passbook)', uploaded: false, fileName: '', verified: false, remarks: '' },
        addressProof: { name: 'Address Proof', uploaded: false, fileName: '', verified: false, remarks: '' }
      },
      lettersConfig: {
        appointmentLetter: { enabled: true, sendStatus: 'Pending', sentAt: null, sentTo: null, signed: false },
        nda: { enabled: true, sendStatus: 'Pending', sentAt: null, sentTo: null, signed: false },
        codeOfConduct: { enabled: true, sendStatus: 'Pending', sentAt: null, sentTo: null, signed: false },
        assetAllocation: {
          enabled: true,
          sendStatus: 'Pending',
          sentAt: null,
          sentTo: null,
          laptopDetails: 'MacBook Pro M3 / 16GB / 512GB SSD',
          laptopSerial: '',
          charger: '70W USB-C Power Adapter',
          idCard: '',
          accessCard: '',
          companyPhone: 'N/A',
          issueDate: new Date().toISOString().split('T')[0],
          signed: false
        },
        joiningReport: { enabled: true, sendStatus: 'Pending', sentAt: null, sentTo: null, signed: false },
        serviceBond: { enabled: false, bondPeriod: '2 Years', bondAmount: 200000, signed: false },
        ipAssignment: { enabled: true, signed: false }
      },
      statutoryForms: {
        pfForm11: { enabled: true, prevUan: '', prevPfNumber: '', signed: false },
        pfForm2: { enabled: true, nomineeName: '', nomineeRelation: '', nomineeShare: '100%', signed: false },
        esicForm: { enabled: false, eligible: false, reason: 'Enter Annual CTC to evaluate ESIC', signed: false },
        bgvConsent: { enabled: true, signed: false }
      },
      emailTracking: {
        sentAt: null,
        sentTo: '',
        emailSubject: 'Welcome to Prashanth Enterprises – Complete Your Onboarding',
        status: 'Draft'
      },
      signatures: {
        employeeSignature: null,
        signedAt: null,
        ipAddress: null,
        hrSignature: `${currentUser?.name || 'HR Admin'} (${currentUser?.role || 'HR Admin'})`,
        hrSignedAt: new Date().toISOString()
      },
      timeline: []
    };
  });

  // Controlled Annual CTC string state so HR can clear the input completely
  const [annualCtcInput, setAnnualCtcInput] = useState(() => {
    const val = initialCase?.salary?.annualCtc;
    return val !== undefined && val !== null && Number(val) > 0 ? String(val) : '';
  });

  // Inline Salary Component & Percentage Rule Editing States
  const [editingSalaryField, setEditingSalaryField] = useState(null); // { key, label, value }
  const [editingRuleField, setEditingRuleField] = useState(null);     // { key, label, value, ptRule, ptFixedAmount }

  // Letters & Agreements Sending Workflow States
  const [selectedLetterKey, setSelectedLetterKey] = useState('appointmentLetter');
  const [sendingLetterKey, setSendingLetterKey] = useState(null);
  const [expandedSentStatusKey, setExpandedSentStatusKey] = useState(null);
  const [confirmBulkSend, setConfirmBulkSend] = useState(false);
  const [lastSentLetterKey, setLastSentLetterKey] = useState(null);

  // Sync if candidateIdParam changes
  useEffect(() => {
    if (candidateIdParam && (!onboardingCase || onboardingCase.candidateId !== candidateIdParam)) {
      try {
        const c = hrmStore.createOrGetOnboardingCase(candidateIdParam, currentUser.name, currentUser.id);
        setOnboardingCase(JSON.parse(JSON.stringify(c)));
        setAnnualCtcInput(c?.salary?.annualCtc ? String(c.salary.annualCtc) : '');
      } catch (err) {
        console.warn('Could not auto-create case:', err);
      }
    }
  }, [candidateIdParam]);

  const showToast = (msg, type = 'success') => {
    setToastMessage({ msg, type });
    setTimeout(() => setToastMessage(null), 3800);
  };

  const recomputeSalaryWithState = (ctcNumeric, rules, overrides) => {
    const activeRules = { ...DEFAULT_SALARY_RULES, ...(rules || {}) };
    const activeOverrides = { ...(overrides || {}) };
    const breakup = calculateSalaryBreakup(ctcNumeric, activeRules, activeOverrides);
    setOnboardingCase(prev => ({
      ...prev,
      salary: breakup,
      salaryRules: activeRules,
      salaryOverrides: activeOverrides,
      statutoryForms: {
        ...prev.statutoryForms,
        esicForm: {
          ...prev.statutoryForms?.esicForm,
          enabled: breakup.esiApplicable,
          eligible: breakup.esiApplicable,
          reason: breakup.esiApplicable
            ? 'Statutory ESIC Applicable'
            : `Monthly gross wages exceed ₹${Number(activeRules.esicThreshold || 21000).toLocaleString('en-IN')} threshold`
        }
      }
    }));
  };

  // Live recalculate salary breakup when Annual CTC changes (never restores deleted value)
  const handleCtcChange = (rawInput) => {
    setAnnualCtcInput(rawInput);
    const cleaned = String(rawInput).trim();
    const numericVal = cleaned === '' ? 0 : Math.max(0, Number(cleaned) || 0);
    recomputeSalaryWithState(
      numericVal,
      onboardingCase.salaryRules || onboardingCase.salary?.rules || DEFAULT_SALARY_RULES,
      onboardingCase.salaryOverrides || onboardingCase.salary?.overrides || {}
    );
  };

  // Save manually edited salary component override
  const handleSaveSalaryComponentOverride = () => {
    if (!editingSalaryField) return;
    const { key, value } = editingSalaryField;
    const trimmed = String(value).trim();
    const currentOverrides = { ...(onboardingCase.salaryOverrides || onboardingCase.salary?.overrides || {}) };
    if (trimmed === '') {
      delete currentOverrides[key];
    } else {
      currentOverrides[key] = Math.max(0, Math.round(Number(trimmed) || 0));
    }
    const ctcNumeric = annualCtcInput.trim() === '' ? 0 : Math.max(0, Number(annualCtcInput) || 0);
    recomputeSalaryWithState(
      ctcNumeric,
      onboardingCase.salaryRules || onboardingCase.salary?.rules || DEFAULT_SALARY_RULES,
      currentOverrides
    );
    setEditingSalaryField(null);
    showToast('Salary component updated.');
  };

  const handleResetSalaryOverride = (key) => {
    const currentOverrides = { ...(onboardingCase.salaryOverrides || onboardingCase.salary?.overrides || {}) };
    delete currentOverrides[key];
    const ctcNumeric = annualCtcInput.trim() === '' ? 0 : Math.max(0, Number(annualCtcInput) || 0);
    recomputeSalaryWithState(
      ctcNumeric,
      onboardingCase.salaryRules || onboardingCase.salary?.rules || DEFAULT_SALARY_RULES,
      currentOverrides
    );
    showToast('Restored automatic calculation.');
  };

  // Save configurable percentage / PT rule
  const handleSaveSalaryRule = () => {
    if (!editingRuleField) return;
    const currentRules = { ...(onboardingCase.salaryRules || onboardingCase.salary?.rules || DEFAULT_SALARY_RULES) };
    if (editingRuleField.key === 'ptRule') {
      currentRules.ptRule = editingRuleField.ptRule || 'slab';
      currentRules.ptFixedAmount = Math.max(0, Math.round(Number(editingRuleField.ptFixedAmount) || 0));
    } else {
      currentRules[editingRuleField.key] = Math.max(0, Number(editingRuleField.value) || 0);
    }
    const ctcNumeric = annualCtcInput.trim() === '' ? 0 : Math.max(0, Number(annualCtcInput) || 0);
    recomputeSalaryWithState(
      ctcNumeric,
      currentRules,
      onboardingCase.salaryOverrides || onboardingCase.salary?.overrides || {}
    );
    setEditingRuleField(null);
    showToast('Salary calculation rule updated.');
  };

  // Required Employee Information Validation
  const validateRequiredOnboardingInfo = () => {
    const fullName = String(onboardingCase.personal?.fullName || '').trim();
    const email = String(onboardingCase.personal?.personalEmail || '').trim();
    const mobile = String(onboardingCase.personal?.mobile || '').trim();
    const empId = String(onboardingCase.employment?.employeeId || '').trim();
    if (!fullName) return 'Employee Full Name is required in Employee Information.';
    if (!email || !email.includes('@')) return 'A valid Personal Email Address is required in Employee Information.';
    if (!mobile) return 'Mobile Number is required in Employee Information.';
    if (!empId) return 'Employee ID is required in Employment Details.';
    return null;
  };

  // Save as Draft
  const handleSaveDraft = () => {
    try {
      const saved = hrmStore.saveOnboardingDraft(onboardingCase, currentUser.name, currentUser.id);
      if (saved) setOnboardingCase(JSON.parse(JSON.stringify(saved)));
      showToast('Onboarding details saved as Draft successfully!');
    } catch (err) {
      showToast(`Error saving draft: ${err.message}`, 'error');
    }
  };

  // Open Send Onboarding Email Modal & immediately persist token record
  const handleOpenEmailModal = () => {
    const errMsg = validateRequiredOnboardingInfo();
    if (errMsg) {
      showToast(errMsg, 'error');
      return;
    }
    try {
      const persisted = hrmStore.ensureOnboardingCasePersisted(
        onboardingCase,
        currentUser?.name,
        currentUser?.id
      );
      if (persisted) {
        setOnboardingCase(JSON.parse(JSON.stringify(persisted)));
      }
    } catch (err) {
      console.warn('Could not pre-persist onboarding token:', err);
    }
    setShowEmailModal(true);
  };

  // Individual Letter Status Resolver
  const getLetterStatus = (letterKey) => {
    const cfg = onboardingCase.lettersConfig?.[letterKey];
    if (cfg?.sendStatus === 'Sent' || cfg?.status === 'Sent') return 'Sent';
    if (cfg?.sendStatus === 'Failed' || cfg?.status === 'Failed') return 'Failed';
    const validationErr = validateRequiredOnboardingInfo();
    return validationErr ? 'Pending' : 'Ready to Send';
  };

  const getNextPendingLetter = (excludeKey = null) => {
    return MAIN_ONBOARDING_LETTERS.find(
      (item) => item.key !== excludeKey && getLetterStatus(item.key) !== 'Sent'
    ) || null;
  };

  // Send single populated letter (with duplicate-click guard)
  const handleSendSingleLetter = (letterItem) => {
    if (sendingLetterKey) return;
    const validationErr = validateRequiredOnboardingInfo();
    if (validationErr) {
      showToast(validationErr, 'error');
      return;
    }
    const recipient = onboardingCase.personal?.personalEmail || onboardingCase.candidateInfo?.email;
    const isResend = getLetterStatus(letterItem.key) === 'Sent';
    const confirmed = window.confirm(
      `${isResend ? 'Resend' : 'Send'} "${letterItem.title}" to ${recipient}?`
    );
    if (!confirmed) return;

    setSendingLetterKey(letterItem.key);
    try {
      const persisted = hrmStore.ensureOnboardingCasePersisted(
        onboardingCase,
        currentUser?.name,
        currentUser?.id
      );
      const updated = hrmStore.sendOnboardingLetter(
        persisted?.id || onboardingCase.id,
        letterItem.key,
        {
          recipient,
          letterTitle: letterItem.title,
          caseData: persisted || onboardingCase
        },
        currentUser?.name,
        currentUser?.id
      );
      setOnboardingCase(JSON.parse(JSON.stringify(updated)));
      setLastSentLetterKey(letterItem.key);
      showToast(`${letterItem.title} sent to ${recipient}.`);
    } catch (err) {
      showToast(`Failed to send ${letterItem.title}: ${err.message}`, 'error');
    } finally {
      setSendingLetterKey(null);
    }
  };

  // Send all remaining unsent letters (with confirmation)
  const handleSendAllRemainingLetters = () => {
    if (sendingLetterKey) return;
    const validationErr = validateRequiredOnboardingInfo();
    if (validationErr) {
      showToast(validationErr, 'error');
      return;
    }
    const remaining = MAIN_ONBOARDING_LETTERS.filter((item) => getLetterStatus(item.key) !== 'Sent');
    if (remaining.length === 0) {
      showToast('All mandatory employment letters have already been sent.');
      return;
    }
    const recipient = onboardingCase.personal?.personalEmail;
    setSendingLetterKey('ALL');
    try {
      let currentCase = hrmStore.ensureOnboardingCasePersisted(
        onboardingCase,
        currentUser?.name,
        currentUser?.id
      );
      for (const item of remaining) {
        currentCase = hrmStore.sendOnboardingLetter(
          currentCase?.id || onboardingCase.id,
          item.key,
          {
            recipient,
            letterTitle: item.title,
            caseData: currentCase
          },
          currentUser?.name,
          currentUser?.id
        );
      }
      setOnboardingCase(JSON.parse(JSON.stringify(currentCase)));
      setConfirmBulkSend(false);
      setLastSentLetterKey(remaining[remaining.length - 1].key);
      showToast(`${remaining.length} remaining letter(s) dispatched to ${recipient}.`);
    } catch (err) {
      showToast(`Bulk send error: ${err.message}`, 'error');
    } finally {
      setSendingLetterKey(null);
    }
  };

  const handleDownloadLetterPdf = (letterItem) => {
    const tpl = templateList.find((t) => t.code === letterItem.code);
    const text = tpl
      ? populateDocumentText(tpl.templateText, onboardingCase)
      : `${letterItem.title}\n\nEmployee: ${onboardingCase.personal?.fullName || ''}`;
    downloadLetterPrintPdf(`${letterItem.title} - ${onboardingCase.personal?.fullName || 'Employee'}`, text);
  };

  const handleDownloadAllDocuments = () => {
    const combined = MAIN_ONBOARDING_LETTERS.map((item) => {
      const tpl = templateList.find((t) => t.code === item.code);
      return tpl ? populateDocumentText(tpl.templateText, onboardingCase) : item.title;
    }).join('\n\n================================================================================\n\n');
    downloadLetterPrintPdf(`Onboarding Package - ${onboardingCase.personal?.fullName || 'Employee'}`, combined);
  };

  // Send Onboarding Email Action
  const handleSendOnboardingEmail = () => {
    setIsSubmitting(true);
    try {
      const recipient = onboardingCase.personal?.personalEmail || onboardingCase.candidateInfo?.email;
      if (!recipient) {
        alert('Please specify a valid candidate email address in Personal Information.');
        setIsSubmitting(false);
        return;
      }

      const persisted = hrmStore.ensureOnboardingCasePersisted(
        onboardingCase,
        currentUser?.name,
        currentUser?.id
      );

      const sentCase = hrmStore.sendOnboardingInvitation(persisted?.id || onboardingCase.id, {
        recipient,
        subject: 'Welcome to Prashanth Enterprises – Complete Your Onboarding',
        status: 'Pending',
        caseData: persisted || onboardingCase
      }, currentUser?.name, currentUser?.id);

      setOnboardingCase(JSON.parse(JSON.stringify(sentCase)));

      showToast(`Onboarding invitation and secure portal link dispatched to ${recipient}!`);
      setShowEmailModal(false);
    } catch (err) {
      showToast(`Failed to send invitation: ${err.message}`, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Upload Document Simulation (Reads file name & sets uploaded flag)
  const handleFileUpload = (docKey, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOnboardingCase(prev => ({
      ...prev,
      documents: {
        ...prev.documents,
        [docKey]: {
          ...prev.documents[docKey],
          uploaded: true,
          fileName: file.name
        }
      }
    }));
    showToast(`Uploaded ${file.name} for ${prev => prev.documents[docKey].name}`);
  };

  // Render printable text of currently selected document
  const currentDocTemplate = templateList.find(t => t.code === selectedDocForPreview) || templateList[0];
  const renderedDocumentText = populateDocumentText(currentDocTemplate?.templateText || '', onboardingCase);

  const portalLink = `${window.location.origin}/onboarding/${onboardingCase.token}`;

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {toastMessage && (
        <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl border text-xs font-semibold animate-slide-up ${
          toastMessage.type === 'error'
            ? 'bg-rose-50 border-rose-200 text-rose-800'
            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          {toastMessage.type === 'error' ? <AlertCircle className="w-4 h-4 text-rose-600" /> : <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
          <span>{toastMessage.msg}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 sm:p-6 shadow-md border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
            <Link to="/hr/recruitment" className="hover:text-white flex items-center gap-1 transition">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Recruitment & Pipeline
            </Link>
            <span>•</span>
            <span className="text-purple-400 font-bold uppercase tracking-wider">Candidate Onboarding</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
            <UserCheck className="w-6 h-6 text-brand-400" />
            New Employee Onboarding
          </h1>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
            Candidate verification, legal appointment letters, NDA covenants, statutory PF/ESIC forms, and seamless integration into Employee 360.
          </p>
        </div>

        {/* Status Pill & Case Selector */}
        <div className="flex items-center gap-3">
          <div className="bg-slate-800/90 border border-slate-700 p-2.5 rounded-xl text-right">
            <div className="text-[10px] uppercase font-bold text-slate-400">Onboarding Status</div>
            <span className={`inline-block mt-0.5 px-2.5 py-0.5 rounded-full text-xs font-bold ${
              onboardingCase.status === 'Onboarding Completed'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : onboardingCase.status === 'Invitation Sent'
                ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                : onboardingCase.status === 'Documents Submitted'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                : 'bg-slate-700 text-slate-200'
            }`}>
              {onboardingCase.status}
            </span>
          </div>

          <Link
            to="/hr/onboarding-tracker"
            className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold border border-slate-700 flex items-center gap-1.5 transition"
          >
            <Sliders className="w-3.5 h-3.5 text-brand-400" />
            <span>Tracker ({existingCases.length})</span>
          </Link>
        </div>
      </div>

      {/* Main Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 pt-3 rounded-xl shadow-xs overflow-x-auto">
        {[
          { id: 'form', label: '1. Employee Information', icon: User },
          { id: 'letters', label: '2. Letters & Agreements', icon: FileCheck },
          { id: 'templates', label: '3. Template Management', icon: Sliders },
          { id: 'preview', label: '4. Document Preview & PDF', icon: Eye }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold whitespace-nowrap border-b-2 transition-all ${
                isActive
                  ? 'border-brand-600 text-brand-700 bg-brand-50/50 rounded-t-lg'
                  : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-brand-600' : 'text-slate-400'}`} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: EMPLOYEE INFORMATION FORM (SECTIONS A TO I)                        */}
      {/* ========================================================================= */}
      {activeTab === 'form' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Form Left Section Nav (3 cols) */}
          <div className="lg:col-span-3 space-y-1 bg-white p-3 rounded-xl border border-slate-200 shadow-xs h-fit">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-3 py-1.5">
              Form Sections
            </div>
            {[
              { id: 'personal', label: 'A. Personal Information' },
              { id: 'address', label: 'B. Address Information' },
              { id: 'employment', label: 'C. Employment Details' },
              { id: 'salary', label: 'D. Salary & CTC Breakup' },
              { id: 'bank', label: 'E. Bank Account Details' },
              { id: 'emergency', label: 'F. Emergency Contacts' },
              { id: 'education', label: 'G. Qualifications' },
              { id: 'experience', label: 'H. Prior Experience' },
              { id: 'documents', label: 'I. Required Document Uploads' }
            ].map(sec => (
              <button
                key={sec.id}
                onClick={() => setActiveFormSection(sec.id)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold transition flex items-center justify-between ${
                  activeFormSection === sec.id
                    ? 'bg-brand-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span>{sec.label}</span>
                <ChevronRight className={`w-3.5 h-3.5 ${activeFormSection === sec.id ? 'text-white' : 'text-slate-400'}`} />
              </button>
            ))}
          </div>

          {/* Form Right Input Container (9 cols) */}
          <div className="lg:col-span-9 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-6">
            {/* Section A: Personal Information */}
            {activeFormSection === 'personal' && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <User className="w-5 h-5 text-brand-600" />
                    Section A: Personal Information
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">Prepopulated from Recruitment candidate profile.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Employee Full Name *</label>
                    <input
                      type="text"
                      name="onb_full_name"
                      autoComplete="off"
                      placeholder="Enter employee full name"
                      value={onboardingCase.personal?.fullName ?? ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        personal: { ...onboardingCase.personal, fullName: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Date of Birth *</label>
                    <input
                      type="date"
                      name="onb_dob"
                      autoComplete="off"
                      value={onboardingCase.personal?.dob ?? ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        personal: { ...onboardingCase.personal, dob: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Gender *</label>
                    <select
                      value={onboardingCase.personal?.gender || 'Male'}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        personal: { ...onboardingCase.personal, gender: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Non-Binary">Non-Binary</option>
                      <option value="Prefer Not to Say">Prefer Not to Say</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Personal Email Address *</label>
                    <input
                      type="email"
                      name="onb_personal_email"
                      autoComplete="off"
                      placeholder="name@domain.com"
                      value={onboardingCase.personal?.personalEmail ?? ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        personal: { ...onboardingCase.personal, personalEmail: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Mobile Number *</label>
                    <input
                      type="tel"
                      name="onb_mobile"
                      autoComplete="off"
                      placeholder="+91 98480 00000"
                      value={onboardingCase.personal?.mobile ?? ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        personal: { ...onboardingCase.personal, mobile: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Alternate Contact Number</label>
                    <input
                      type="tel"
                      name="onb_alt_phone"
                      autoComplete="off"
                      value={onboardingCase.personal?.alternatePhone ?? ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        personal: { ...onboardingCase.personal, alternatePhone: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Blood Group (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. B+ve, O+ve"
                      value={onboardingCase.personal?.bloodGroup || ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        personal: { ...onboardingCase.personal, bloodGroup: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Marital Status (Optional)</label>
                    <select
                      value={onboardingCase.personal?.maritalStatus || 'Single'}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        personal: { ...onboardingCase.personal, maritalStatus: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    >
                      <option value="Single">Single</option>
                      <option value="Married">Married</option>
                      <option value="Divorced">Divorced</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Section B: Address Information */}
            {activeFormSection === 'address' && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <MapPin className="w-5 h-5 text-brand-600" />
                    Section B: Address Information
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">Permanent and current local communication addresses.</p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Current Residential Address *</label>
                    <textarea
                      rows={2}
                      value={onboardingCase.address?.currentAddress || ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        address: { ...onboardingCase.address, currentAddress: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Permanent Residential Address *</label>
                    <textarea
                      rows={2}
                      value={onboardingCase.address?.permanentAddress || ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        address: { ...onboardingCase.address, permanentAddress: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">City *</label>
                      <input
                        type="text"
                        autoComplete="off"
                        value={onboardingCase.address?.city ?? ''}
                        onChange={(e) => setOnboardingCase({
                          ...onboardingCase,
                          address: { ...onboardingCase.address, city: e.target.value }
                        })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">State *</label>
                      <input
                        type="text"
                        autoComplete="off"
                        value={onboardingCase.address?.state ?? ''}
                        onChange={(e) => setOnboardingCase({
                          ...onboardingCase,
                          address: { ...onboardingCase.address, state: e.target.value }
                        })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">Country *</label>
                      <input
                        type="text"
                        autoComplete="off"
                        value={onboardingCase.address?.country ?? ''}
                        onChange={(e) => setOnboardingCase({
                          ...onboardingCase,
                          address: { ...onboardingCase.address, country: e.target.value }
                        })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1">PIN Code *</label>
                      <input
                        type="text"
                        autoComplete="off"
                        value={onboardingCase.address?.pinCode ?? ''}
                        onChange={(e) => setOnboardingCase({
                          ...onboardingCase,
                          address: { ...onboardingCase.address, pinCode: e.target.value }
                        })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Section C: Employment Details */}
            {activeFormSection === 'employment' && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Briefcase className="w-5 h-5 text-brand-600" />
                    Section C: Employment Information
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">Corporate assignment, employee ID, and reporting hierarchy.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Employee ID *
                    </label>
                    <input
                      type="text"
                      name="onb_employee_id"
                      autoComplete="off"
                      placeholder="e.g. EMP-2026-011"
                      value={onboardingCase.employment?.employeeId ?? ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        employment: { ...onboardingCase.employment, employeeId: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 bg-white rounded-lg text-xs font-mono font-bold text-slate-800 focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Date of Joining *</label>
                    <input
                      type="date"
                      value={onboardingCase.employment?.dateOfJoining || ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        employment: { ...onboardingCase.employment, dateOfJoining: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Designation *</label>
                    <input
                      type="text"
                      value={onboardingCase.employment?.designation || ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        employment: { ...onboardingCase.employment, designation: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Department *</label>
                    <select
                      value={onboardingCase.employment?.department || 'Information Technology'}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        employment: { ...onboardingCase.employment, department: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium bg-white"
                    >
                      {storeData.departments.map(d => (
                        <option key={d.id} value={d.name}>{d.name} ({d.code})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Branch / Hub *</label>
                    <select
                      value={onboardingCase.employment?.branch || 'Hyderabad'}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        employment: { ...onboardingCase.employment, branch: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium bg-white"
                    >
                      {storeData.branches.map(b => (
                        <option key={b.id} value={b.name}>{b.name} ({b.type})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Reporting Manager *</label>
                    <select
                      value={onboardingCase.employment?.reportingManagerId || 'PE003'}
                      onChange={(e) => {
                        const m = storeData.employees.find(emp => emp.id === e.target.value);
                        setOnboardingCase({
                          ...onboardingCase,
                          employment: {
                            ...onboardingCase.employment,
                            reportingManagerId: e.target.value,
                            reportingManager: m ? m.name : 'Rajesh Kannan'
                          }
                        });
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium bg-white"
                    >
                      {storeData.employees.map(emp => (
                        <option key={emp.id} value={emp.id}>{emp.name} — {emp.role}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Probation Period</label>
                    <input
                      type="text"
                      autoComplete="off"
                      value={onboardingCase.employment?.probationPeriod ?? ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        employment: { ...onboardingCase.employment, probationPeriod: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Notice Period</label>
                    <input
                      type="text"
                      autoComplete="off"
                      value={onboardingCase.employment?.noticePeriod ?? ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        employment: { ...onboardingCase.employment, noticePeriod: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Official Work Email</label>
                    <input
                      type="email"
                      autoComplete="off"
                      value={onboardingCase.employment?.workEmail ?? ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        employment: { ...onboardingCase.employment, workEmail: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Section D: Salary & Compensation Details */}
            {activeFormSection === 'salary' && (() => {
              const activeRules = { ...DEFAULT_SALARY_RULES, ...(onboardingCase.salaryRules || onboardingCase.salary?.rules || {}) };
              const activeOverrides = { ...(onboardingCase.salaryOverrides || onboardingCase.salary?.overrides || {}) };
              const sal = onboardingCase.salary || {};

              const salaryCards = [
                {
                  key: 'monthlyGross',
                  label: 'Monthly Gross',
                  val: sal.monthlyGross || 0,
                  prefix: '₹',
                  valClass: 'text-slate-900',
                  ruleConfig: null
                },
                {
                  key: 'basicSalary',
                  label: `Basic Salary (${activeRules.basicPct}%)`,
                  val: sal.basicSalary || 0,
                  prefix: '₹',
                  valClass: 'text-slate-900',
                  ruleConfig: { key: 'basicPct', label: 'Basic Salary % of Gross', value: activeRules.basicPct, suffix: '%' }
                },
                {
                  key: 'hra',
                  label: `HRA (${activeRules.hraPct}%)`,
                  val: sal.hra || 0,
                  prefix: '₹',
                  valClass: 'text-slate-900',
                  ruleConfig: { key: 'hraPct', label: 'HRA % of Gross', value: activeRules.hraPct, suffix: '%' }
                },
                {
                  key: 'specialAllowance',
                  label: 'Special Allowance',
                  val: sal.specialAllowance || 0,
                  prefix: '₹',
                  valClass: 'text-slate-900',
                  ruleConfig: null
                },
                {
                  key: 'employeePf',
                  label: `Employee PF (${activeRules.employeePfPct}%)`,
                  val: sal.employeePf || 0,
                  prefix: '-₹',
                  valClass: 'text-rose-600',
                  ruleConfig: { key: 'employeePfPct', label: 'Employee PF % of Basic', value: activeRules.employeePfPct, suffix: '%' }
                },
                {
                  key: 'employerPf',
                  label: `Employer PF (${activeRules.employerPfPct}%)`,
                  val: sal.employerPf || 0,
                  prefix: '₹',
                  valClass: 'text-slate-900',
                  ruleConfig: { key: 'employerPfPct', label: 'Employer PF % of Basic', value: activeRules.employerPfPct, suffix: '%' }
                },
                {
                  key: 'esiEmployee',
                  label: `ESIC (${activeRules.esicEmployeePct}%)`,
                  val: sal.esiEmployee || 0,
                  prefix: '-₹',
                  valClass: 'text-slate-700',
                  displayText: sal.esiApplicable || activeOverrides.esiEmployee !== undefined
                    ? `₹${Number(sal.esiEmployee || 0).toLocaleString('en-IN')}`
                    : `Not Applicable (>₹${Number(activeRules.esicThreshold || 21000).toLocaleString('en-IN')})`,
                  ruleConfig: { key: 'esicEmployeePct', label: 'ESIC Employee % of Gross', value: activeRules.esicEmployeePct, suffix: '%' }
                },
                {
                  key: 'professionalTax',
                  label: activeRules.ptRule === 'fixed' ? `Professional Tax (Fixed)` : `Professional Tax (Slab)`,
                  val: sal.professionalTax ?? 0,
                  prefix: '-₹',
                  valClass: 'text-rose-600',
                  ruleConfig: {
                    key: 'ptRule',
                    label: 'Professional Tax Rule',
                    ptRule: activeRules.ptRule || 'slab',
                    ptFixedAmount: activeRules.ptFixedAmount ?? 200
                  }
                }
              ];

              return (
                <div className="space-y-4">
                  <div className="border-b border-slate-100 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <DollarSign className="w-5 h-5 text-emerald-600" />
                        Section D: Salary &amp; CTC Breakup
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Configurable statutory structure (Basic {activeRules.basicPct}%, HRA {activeRules.hraPct}%, PF {activeRules.employeePfPct}%, ESIC {activeRules.esicEmployeePct}%). Click the pencil to override any component or settings icon to adjust percentages.
                      </p>
                    </div>
                  </div>

                  {/* Annual CTC Controlled Input */}
                  <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-200">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <label className="text-xs font-bold text-emerald-900 block mb-1">
                          Enter Annual Cost To Company (Annual CTC in INR) *
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1000"
                          autoComplete="off"
                          placeholder="e.g. 1200000"
                          value={annualCtcInput}
                          onChange={(e) => handleCtcChange(e.target.value)}
                          className="w-full sm:w-64 px-3 py-2 border border-emerald-400 bg-white rounded-lg text-sm font-bold text-emerald-950 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>
                      <div className="text-left sm:text-right">
                        <span className="text-xs font-bold text-emerald-800 uppercase block">Monthly Take-Home (Net)</span>
                        <span className="text-2xl font-bold text-emerald-700 font-mono">
                          ₹{Number(sal.netSalary || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Inline Percentage / Rule Editor */}
                  {editingRuleField && (
                    <div className="p-3.5 rounded-xl border border-brand-200 bg-brand-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex-1 space-y-1">
                        <div className="text-xs font-bold text-brand-900">
                          Configure Rule: {editingRuleField.label}
                        </div>
                        {editingRuleField.key === 'ptRule' ? (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <select
                              value={editingRuleField.ptRule}
                              onChange={(e) => setEditingRuleField({ ...editingRuleField, ptRule: e.target.value })}
                              className="px-2.5 py-1.5 border border-brand-300 rounded-lg text-xs font-medium bg-white"
                            >
                              <option value="slab">Standard Slab (₹200 &gt;₹15k, ₹150 &gt;₹10k)</option>
                              <option value="fixed">Fixed Monthly Amount</option>
                            </select>
                            {editingRuleField.ptRule === 'fixed' && (
                              <input
                                type="number"
                                min="0"
                                value={editingRuleField.ptFixedAmount}
                                onChange={(e) => setEditingRuleField({ ...editingRuleField, ptFixedAmount: e.target.value })}
                                className="w-28 px-2.5 py-1.5 border border-brand-300 rounded-lg text-xs font-bold bg-white"
                                placeholder="₹ Amount"
                              />
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 pt-1">
                            <input
                              type="number"
                              step="0.05"
                              min="0"
                              max="100"
                              value={editingRuleField.value}
                              onChange={(e) => setEditingRuleField({ ...editingRuleField, value: e.target.value })}
                              className="w-28 px-2.5 py-1.5 border border-brand-300 rounded-lg text-xs font-bold bg-white"
                            />
                            <span className="text-xs font-semibold text-brand-800">{editingRuleField.suffix || '%'}</span>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={handleSaveSalaryRule}
                          className="px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingRuleField(null)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Editable Salary Breakup Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    {salaryCards.map((comp) => {
                      const isOverridden = activeOverrides[comp.key] !== undefined && activeOverrides[comp.key] !== null && activeOverrides[comp.key] !== '';
                      const isEditing = editingSalaryField?.key === comp.key;

                      return (
                        <div
                          key={comp.key}
                          className={`p-3 rounded-xl border transition ${
                            isOverridden ? 'bg-amber-50/50 border-amber-300' : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <span className="text-slate-600 font-medium text-[11px] leading-tight">{comp.label}</span>
                            <div className="flex items-center gap-1 shrink-0">
                              {comp.ruleConfig && (
                                <button
                                  type="button"
                                  title="Edit percentage / rule"
                                  onClick={() => setEditingRuleField(comp.ruleConfig)}
                                  className="p-1 rounded hover:bg-white text-slate-500 hover:text-brand-600 transition"
                                >
                                  <Settings2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                title="Edit component amount"
                                onClick={() => setEditingSalaryField({ key: comp.key, label: comp.label, value: String(comp.val ?? 0) })}
                                className="p-1 rounded hover:bg-white text-slate-500 hover:text-brand-600 transition"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {isEditing ? (
                            <div className="mt-2 space-y-2">
                              <input
                                type="number"
                                min="0"
                                autoFocus
                                value={editingSalaryField.value}
                                onChange={(e) => setEditingSalaryField({ ...editingSalaryField, value: e.target.value })}
                                className="w-full px-2 py-1 border border-brand-400 rounded-md text-xs font-mono font-bold bg-white"
                              />
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={handleSaveSalaryComponentOverride}
                                  className="px-2 py-1 rounded bg-brand-600 text-white text-[11px] font-semibold hover:bg-brand-700"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingSalaryField(null)}
                                  className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-600 text-[11px] font-semibold hover:bg-slate-50"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className={`mt-1 font-bold text-sm font-mono ${comp.valClass}`}>
                                {comp.displayText || `${comp.prefix}${Number(comp.val || 0).toLocaleString('en-IN')}`}
                              </div>
                              <div className="mt-1.5 flex items-center justify-between gap-1">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                    isOverridden
                                      ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                      : 'bg-slate-200/70 text-slate-600'
                                  }`}
                                >
                                  {isOverridden ? 'Manual Override' : 'Auto'}
                                </span>
                                {isOverridden && (
                                  <button
                                    type="button"
                                    onClick={() => handleResetSalaryOverride(comp.key)}
                                    className="text-[10px] font-semibold text-brand-600 hover:underline flex items-center gap-0.5"
                                  >
                                    <RotateCcw className="w-2.5 h-2.5" /> Auto
                                  </button>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Annual CTC Validation Summary */}
                  <div className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    Math.abs(sal.ctcVariance || 0) <= 12
                      ? 'bg-slate-50 border-slate-200 text-slate-700'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}>
                    <div>
                      <span className="font-bold">CTC Breakup Validation:</span>{' '}
                      Monthly Earnings Sum (₹{Number(sal.totalEarnings || 0).toLocaleString('en-IN')}) vs Monthly Gross (₹{Number(sal.monthlyGross || 0).toLocaleString('en-IN')})
                    </div>
                    <div className="font-mono font-semibold">
                      Annualized Gross: ₹{Number(sal.annualBreakupTotal || 0).toLocaleString('en-IN')}
                      {Math.abs(sal.ctcVariance || 0) > 12 && (
                        <span className="ml-2 text-amber-700">
                          (Variance: {sal.ctcVariance > 0 ? '+' : ''}₹{Number(sal.ctcVariance).toLocaleString('en-IN')}/yr)
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Section E: Bank Account Details */}
            {activeFormSection === 'bank' && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-brand-600" />
                    Section E: Bank Account Details
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">Corporate salary account for automated monthly NEFT/RTGS disbursals.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Account Holder Full Name *</label>
                    <input
                      type="text"
                      value={onboardingCase.bank?.accountHolderName || ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        bank: { ...onboardingCase.bank, accountHolderName: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Bank Name *</label>
                    <input
                      type="text"
                      autoComplete="off"
                      value={onboardingCase.bank?.bankName ?? ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        bank: { ...onboardingCase.bank, bankName: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Account Number *</label>
                    <input
                      type="text"
                      value={onboardingCase.bank?.accountNumber || ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        bank: { ...onboardingCase.bank, accountNumber: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-medium"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">IFSC Code *</label>
                    <input
                      type="text"
                      value={onboardingCase.bank?.ifscCode || ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        bank: { ...onboardingCase.bank, ifscCode: e.target.value.toUpperCase() }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-medium"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs font-bold text-slate-700 block mb-1">Branch Name</label>
                    <input
                      type="text"
                      value={onboardingCase.bank?.branchName || ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        bank: { ...onboardingCase.bank, branchName: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Section F: Emergency Contacts */}
            {activeFormSection === 'emergency' && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Phone className="w-5 h-5 text-brand-600" />
                    Section F: Emergency Contact Details
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">Primary emergency notification contact.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Contact Person Name *</label>
                    <input
                      type="text"
                      value={onboardingCase.emergencyContact?.name || ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        emergencyContact: { ...onboardingCase.emergencyContact, name: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Relationship *</label>
                    <input
                      type="text"
                      value={onboardingCase.emergencyContact?.relationship || 'Parent / Spouse'}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        emergencyContact: { ...onboardingCase.emergencyContact, relationship: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Contact Phone Number *</label>
                    <input
                      type="tel"
                      value={onboardingCase.emergencyContact?.phone || ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        emergencyContact: { ...onboardingCase.emergencyContact, phone: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Address</label>
                    <input
                      type="text"
                      value={onboardingCase.emergencyContact?.address || ''}
                      onChange={(e) => setOnboardingCase({
                        ...onboardingCase,
                        emergencyContact: { ...onboardingCase.emergencyContact, address: e.target.value }
                      })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Section G: Educational Qualifications */}
            {activeFormSection === 'education' && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Layers className="w-5 h-5 text-brand-600" />
                      Section G: Educational Qualifications
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">Degrees, universities, passing years, and grades.</p>
                  </div>
                  <button
                    onClick={() => {
                      const newEdu = {
                        id: `EDU-${Date.now()}`,
                        qualification: 'Master of Technology (M.Tech)',
                        institution: 'University / Institute',
                        yearOfPassing: '2021',
                        percentage: '82%',
                        certificateFile: ''
                      };
                      setOnboardingCase(prev => ({ ...prev, education: [...(prev.education || []), newEdu] }));
                    }}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Qualification
                  </button>
                </div>

                <div className="space-y-3">
                  {(onboardingCase.education || []).map((edu, idx) => (
                    <div key={edu.id || idx} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs items-center">
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-bold text-slate-500 block mb-0.5">Degree / Course</label>
                        <input
                          type="text"
                          value={edu.qualification}
                          onChange={(e) => {
                            const updated = [...onboardingCase.education];
                            updated[idx].qualification = e.target.value;
                            setOnboardingCase({ ...onboardingCase, education: updated });
                          }}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-medium"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 block mb-0.5">Year of Passing</label>
                        <input
                          type="text"
                          value={edu.yearOfPassing}
                          onChange={(e) => {
                            const updated = [...onboardingCase.education];
                            updated[idx].yearOfPassing = e.target.value;
                            setOnboardingCase({ ...onboardingCase, education: updated });
                          }}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-medium"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 block mb-0.5">Percentage / GPA</label>
                        <input
                          type="text"
                          value={edu.percentage}
                          onChange={(e) => {
                            const updated = [...onboardingCase.education];
                            updated[idx].percentage = e.target.value;
                            setOnboardingCase({ ...onboardingCase, education: updated });
                          }}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-medium"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Section H: Previous Employment Details */}
            {activeFormSection === 'experience' && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Briefcase className="w-5 h-5 text-brand-600" />
                      Section H: Previous Employment History
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">Prior company names, designations, durations, and CTC.</p>
                  </div>
                  <button
                    onClick={() => {
                      const newExp = {
                        id: `EXP-${Date.now()}`,
                        companyName: 'Previous Company',
                        designation: 'Software Developer',
                        duration: '2 Years',
                        ctc: 900000,
                        relievingLetter: '',
                        experienceCert: ''
                      };
                      setOnboardingCase(prev => ({ ...prev, previousEmployment: [...(prev.previousEmployment || []), newExp] }));
                    }}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Experience
                  </button>
                </div>

                <div className="space-y-3">
                  {(onboardingCase.previousEmployment || []).map((exp, idx) => (
                    <div key={exp.id || idx} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-center">
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 block mb-0.5">Company Name</label>
                        <input
                          type="text"
                          value={exp.companyName}
                          onChange={(e) => {
                            const updated = [...onboardingCase.previousEmployment];
                            updated[idx].companyName = e.target.value;
                            setOnboardingCase({ ...onboardingCase, previousEmployment: updated });
                          }}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-medium"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 block mb-0.5">Designation</label>
                        <input
                          type="text"
                          value={exp.designation}
                          onChange={(e) => {
                            const updated = [...onboardingCase.previousEmployment];
                            updated[idx].designation = e.target.value;
                            setOnboardingCase({ ...onboardingCase, previousEmployment: updated });
                          }}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-medium"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 block mb-0.5">Tenure / Duration</label>
                        <input
                          type="text"
                          value={exp.duration}
                          onChange={(e) => {
                            const updated = [...onboardingCase.previousEmployment];
                            updated[idx].duration = e.target.value;
                            setOnboardingCase({ ...onboardingCase, previousEmployment: updated });
                          }}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-medium"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Section I: Required Document Uploads */}
            {activeFormSection === 'documents' && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Upload className="w-5 h-5 text-brand-600" />
                    Section I: Required Document Uploads & Verification
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Government proofs, academic transcripts, and banking documents for compliance.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {Object.entries(onboardingCase.documents || {}).map(([key, doc]) => (
                    <div key={key} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800">{doc.name}</span>
                        {doc.uploaded ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1">
                            <Check className="w-3 h-3" /> Uploaded
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                            Pending
                          </span>
                        )}
                      </div>

                      {doc.fileName && (
                        <div className="text-[11px] font-mono text-slate-600 truncate bg-white p-1.5 rounded border border-slate-200">
                          📄 {doc.fileName}
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-1">
                        <label className="cursor-pointer text-xs font-semibold text-brand-600 hover:text-brand-800 flex items-center gap-1">
                          <Upload className="w-3.5 h-3.5" />
                          <span>{doc.uploaded ? 'Replace Document' : 'Upload File'}</span>
                          <input type="file" onChange={(e) => handleFileUpload(key, e)} className="hidden" />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: LETTERS & AGREEMENTS SECTION                                       */}
      {/* ========================================================================= */}
      {activeTab === 'letters' && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-brand-600" />
                Letters, Employment Agreements & Statutory Forms
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure which mandatory and optional agreements are included in the employee's onboarding package.
              </p>
            </div>

            {/* Group 1: Main Employment Letters */}
            <div className="space-y-4">
              {(() => {
                const sentCount = MAIN_ONBOARDING_LETTERS.filter(l => getLetterStatus(l.key) === 'Sent').length;
                const nextPending = getNextPendingLetter(lastSentLetterKey) || getNextPendingLetter();
                const selectedItem = MAIN_ONBOARDING_LETTERS.find(l => l.key === selectedLetterKey) || MAIN_ONBOARDING_LETTERS[0];
                const remainingCount = MAIN_ONBOARDING_LETTERS.length - sentCount;

                return (
                  <>
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                          A. Main Employment Letters ({sentCount} / {MAIN_ONBOARDING_LETTERS.length} Sent)
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Recipient: <span className="font-semibold text-slate-800">{onboardingCase.personal?.personalEmail || 'Not set (enter in Employee Information)'}</span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {nextPending && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLetterKey(nextPending.key);
                              setSelectedDocForPreview(nextPending.code);
                              showToast(`Selected next pending letter: ${nextPending.title}`);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-50 hover:bg-brand-100 border border-brand-200 px-3 py-1.5 text-xs font-semibold text-brand-700 transition"
                          >
                            <span>Next Pending Letter</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={Boolean(sendingLetterKey)}
                          onClick={() => handleSendSingleLetter(selectedItem)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white transition"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Send Selected Letter</span>
                        </button>

                        {remainingCount > 0 && (
                          <button
                            type="button"
                            disabled={Boolean(sendingLetterKey)}
                            onClick={() => setConfirmBulkSend(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white transition"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            <span>Send All Remaining ({remainingCount})</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={handleDownloadAllDocuments}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 transition"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download All Documents</span>
                        </button>
                      </div>
                    </div>

                    {confirmBulkSend && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-2 text-xs text-amber-900">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold">Confirm Bulk Dispatch:</span> Send all {remainingCount} remaining letter(s) to{' '}
                            <span className="font-semibold">{onboardingCase.personal?.personalEmail || 'the registered email'}</span>?
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={Boolean(sendingLetterKey)}
                            onClick={handleSendAllRemainingLetters}
                            className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold"
                          >
                            Confirm &amp; Send All
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmBulkSend(false)}
                            className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 text-xs font-semibold"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {MAIN_ONBOARDING_LETTERS.map((item) => {
                        const status = getLetterStatus(item.key);
                        const cfg = onboardingCase.lettersConfig?.[item.key] || {};
                        const isSelected = selectedLetterKey === item.key;
                        const isExpanded = expandedSentStatusKey === item.key;
                        const isSending = sendingLetterKey === item.key || sendingLetterKey === 'ALL';

                        const statusStyles = {
                          Sent: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                          'Ready to Send': 'bg-blue-50 text-blue-700 border-blue-200',
                          Failed: 'bg-rose-50 text-rose-700 border-rose-200',
                          Pending: 'bg-amber-50 text-amber-800 border-amber-200'
                        }[status] || 'bg-slate-100 text-slate-700 border-slate-200';

                        return (
                          <div
                            key={item.key}
                            onClick={() => setSelectedLetterKey(item.key)}
                            className={`p-4 rounded-xl border transition cursor-pointer flex flex-col justify-between gap-3 ${
                              isSelected
                                ? 'bg-white border-brand-500 ring-1 ring-brand-500/20 shadow-xs'
                                : 'bg-slate-50 border-slate-200 hover:bg-white'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900">{item.title}</div>
                                <div className="text-[11px] text-slate-500 mt-0.5">{item.desc}</div>
                                {status === 'Sent' && cfg.sentAt && (
                                  <div className="mt-1.5 text-[11px] font-medium text-emerald-700">
                                    Sent: {new Date(cfg.sentAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                                  </div>
                                )}
                              </div>
                              <span className={`shrink-0 px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${statusStyles}`}>
                                {status}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedLetterKey(item.key);
                                  setSelectedDocForPreview(item.code);
                                  setActiveTab('preview');
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                              >
                                <Eye className="w-3.5 h-3.5 text-brand-600" /> Preview Letter
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownloadLetterPdf(item);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                              >
                                <Download className="w-3.5 h-3.5 text-slate-600" /> Download PDF
                              </button>

                              <button
                                type="button"
                                disabled={isSending}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedLetterKey(item.key);
                                  handleSendSingleLetter(item);
                                }}
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
                                  status === 'Sent'
                                    ? 'border border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100'
                                    : 'bg-brand-600 hover:bg-brand-700 text-white'
                                }`}
                              >
                                {status === 'Sent' ? <RefreshCw className="w-3 h-3" /> : <Send className="w-3 h-3" />}
                                <span>{isSending ? 'Sending...' : status === 'Sent' ? 'Resend Letter' : 'Send Letter'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedSentStatusKey(isExpanded ? null : item.key);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600"
                              >
                                <FileCheck className="w-3.5 h-3.5" /> View Sent Status
                              </button>
                            </div>

                            {isExpanded && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] text-slate-600 space-y-1"
                              >
                                <div><span className="font-semibold text-slate-800">Status:</span> {status}</div>
                                <div><span className="font-semibold text-slate-800">Recipient:</span> {cfg.sentTo || onboardingCase.personal?.personalEmail || 'Not set'}</div>
                                <div><span className="font-semibold text-slate-800">Sent At:</span> {cfg.sentAt ? new Date(cfg.sentAt).toLocaleString('en-IN') : 'Not yet sent'}</div>
                                {cfg.deliveryId && <div><span className="font-semibold text-slate-800">Delivery ID:</span> <span className="font-mono">{cfg.deliveryId}</span></div>}
                                {cfg.lastError && <div className="text-rose-600"><span className="font-semibold">Error:</span> {cfg.lastError}</div>}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                );
              })()}
            </div>

            {/* Group 2: Role-Specific Agreements */}
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                B. Role-Specific Agreements (Optional by Cadre)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900">6. Service Agreement / Employment Bond</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Specialized training commitment covenant and reimbursement terms.</div>
                    <button
                      onClick={() => { setSelectedDocForPreview('SERVICE_BOND'); setActiveTab('preview'); }}
                      className="mt-2 text-xs font-semibold text-brand-600 hover:text-brand-800 flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" /> Preview Covenant
                    </button>
                  </div>
                  <input
                    type="checkbox"
                    checked={onboardingCase.lettersConfig?.serviceBond?.enabled || false}
                    onChange={(e) => setOnboardingCase({
                      ...onboardingCase,
                      lettersConfig: {
                        ...onboardingCase.lettersConfig,
                        serviceBond: { ...onboardingCase.lettersConfig?.serviceBond, enabled: e.target.checked }
                      }
                    })}
                    className="w-5 h-5 text-brand-600 rounded border-slate-300 mt-1"
                  />
                </div>

                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900">7. Intellectual Property (IP) Assignment</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Work-for-hire code, algorithms, and patent assignment to Prashanth Enterprises.</div>
                    <button
                      onClick={() => { setSelectedDocForPreview('IP_ASSIGNMENT'); setActiveTab('preview'); }}
                      className="mt-2 text-xs font-semibold text-brand-600 hover:text-brand-800 flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" /> Preview Agreement
                    </button>
                  </div>
                  <input
                    type="checkbox"
                    checked={onboardingCase.lettersConfig?.ipAssignment?.enabled !== false}
                    onChange={(e) => setOnboardingCase({
                      ...onboardingCase,
                      lettersConfig: {
                        ...onboardingCase.lettersConfig,
                        ipAssignment: { ...onboardingCase.lettersConfig?.ipAssignment, enabled: e.target.checked }
                      }
                    })}
                    className="w-5 h-5 text-brand-600 rounded border-slate-300 mt-1"
                  />
                </div>
              </div>
            </div>

            {/* Group 3: Onboarding Statutory Forms */}
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                C. Government Statutory Declarations & BGV Forms
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { key: 'pfForm11', code: 'PF_FORM_11', title: '8. PF Form 11 (Declaration)', desc: 'EPF Scheme 1952 Para 34/57, previous UAN and employment declaration' },
                  { key: 'pfForm2', code: 'PF_FORM_2', title: '9. PF Form 2 (Nomination)', desc: 'Statutory family nomination & EPF/EPS share allocation' },
                  { key: 'esicForm', code: 'ESIC_FORM_1', title: '10. ESIC Form 1 Declaration', desc: 'ESI Act 1948 (Statutory eligibility: Monthly Gross <= ₹21,000)' },
                  { key: 'bgvConsent', code: 'BGV_CONSENT', title: '11. Background Verification (BGV) Consent', desc: 'Authorization for academic, address, and criminal background checks' }
                ].map(item => (
                  <div key={item.key} className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-900">{item.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{item.desc}</div>
                      <button
                        onClick={() => { setSelectedDocForPreview(item.code); setActiveTab('preview'); }}
                        className="mt-2 text-xs font-semibold text-brand-600 hover:text-brand-800 flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" /> Preview Statutory Form
                      </button>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      Govt Statutory
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: HR TEMPLATE MANAGEMENT SECTION                                     */}
      {/* ========================================================================= */}
      {activeTab === 'templates' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Sliders className="w-5 h-5 text-brand-600" />
                HR Template Management System
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload PDF/DOCX templates, customize placeholders, toggle mandatory agreements, and manage document categories.
              </p>
            </div>

            <button
              onClick={() => {
                const newTpl = {
                  id: `TPL-CUSTOM-${Date.now()}`,
                  category: 'EMPLOYMENT_LETTERS',
                  code: `CUSTOM_LETTER_${Date.now()}`,
                  title: 'New Custom HR Letter Template',
                  description: 'Custom corporate document',
                  isMandatory: false,
                  enabled: true,
                  version: '1.0',
                  templateText: 'COMPANY: PRASHANTH ENTERPRISES\nEmployee: {{EMPLOYEE_NAME}}\nDesignation: {{DESIGNATION}}'
                };
                setTemplateList([newTpl, ...templateList]);
                setEditingTemplate(newTpl);
              }}
              className="px-3.5 py-2 bg-brand-600 hover:bg-brand-700 text-white font-semibold text-xs rounded-xl shadow-xs flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Add Letter Template
            </button>
          </div>

          {/* Template Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {templateList.map(tpl => (
              <div key={tpl.id} className="p-4 bg-slate-50 rounded-xl border border-slate-200 hover:border-brand-300 transition flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-brand-700 bg-brand-50 border border-brand-200 px-2 py-0.5 rounded">
                      {tpl.category.replace('_', ' ')}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">v{tpl.version}</span>
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 line-clamp-1">{tpl.title}</h4>
                  <p className="text-[11px] text-slate-500 line-clamp-2 mt-1">{tpl.description}</p>
                </div>

                <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2 mt-3">
                  <button
                    onClick={() => setEditingTemplate(tpl)}
                    className="text-xs font-semibold text-brand-600 hover:text-brand-800 flex items-center gap-1"
                  >
                    Edit & Preview
                  </button>
                  <label className="text-[11px] font-medium text-slate-600 flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tpl.enabled !== false}
                      onChange={(e) => {
                        const updated = templateList.map(t => t.id === tpl.id ? { ...t, enabled: e.target.checked } : t);
                        setTemplateList(updated);
                        showToast(`Template ${tpl.title} ${e.target.checked ? 'Enabled' : 'Disabled'}`);
                      }}
                      className="rounded text-brand-600"
                    />
                    <span>Active</span>
                  </label>
                </div>
              </div>
            ))}
          </div>

          {/* Template Editor Drawer/Modal */}
          {editingTemplate && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
              <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-slate-900">Edit Template: {editingTemplate.title}</h3>
                  <button onClick={() => setEditingTemplate(null)} className="p-1 text-slate-400 hover:text-slate-800">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Title</label>
                  <input
                    type="text"
                    value={editingTemplate.title}
                    onChange={(e) => setEditingTemplate({ ...editingTemplate, title: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Template Content (Supports Placeholders)</label>
                  <textarea
                    rows={12}
                    value={editingTemplate.templateText || ''}
                    onChange={(e) => setEditingTemplate({ ...editingTemplate, templateText: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Available placeholders: <code className="bg-slate-100 px-1 py-0.5 rounded text-brand-600">{'{{EMPLOYEE_NAME}}'}</code>, <code className="bg-slate-100 px-1 py-0.5 rounded text-brand-600">{'{{DESIGNATION}}'}</code>, <code className="bg-slate-100 px-1 py-0.5 rounded text-brand-600">{'{{ANNUAL_CTC}}'}</code>, <code className="bg-slate-100 px-1 py-0.5 rounded text-brand-600">{'{{JOINING_DATE}}'}</code>
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button onClick={() => setEditingTemplate(null)} className="px-4 py-2 border border-slate-300 text-xs font-semibold rounded-lg">Cancel</button>
                  <button
                    onClick={() => {
                      hrmStore.saveOnboardingTemplate(editingTemplate, currentUser.name, currentUser.id);
                      setTemplateList(prev => prev.map(t => t.id === editingTemplate.id ? editingTemplate : t));
                      setEditingTemplate(null);
                      showToast('Template saved successfully!');
                    }}
                    className="px-4 py-2 bg-brand-600 text-white text-xs font-semibold rounded-lg"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: DOCUMENT PREVIEW & PDF DOWNLOAD                                    */}
      {/* ========================================================================= */}
      {activeTab === 'preview' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Printer className="w-5 h-5 text-brand-600" />
                Live Generated Document Preview
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time generated document with candidate information populated automatically.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <select
                value={selectedDocForPreview}
                onChange={(e) => setSelectedDocForPreview(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white text-slate-800"
              >
                {templateList.map(t => (
                  <option key={t.code} value={t.code}>{t.title}</option>
                ))}
              </select>

              <button
                onClick={() => window.print()}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" /> Print / Save as PDF
              </button>
            </div>
          </div>

          {/* Letterhead Document Preview Container */}
          <div className="border border-slate-300 rounded-xl p-8 bg-white shadow-md max-w-4xl mx-auto font-serif text-slate-800 text-xs sm:text-sm leading-relaxed whitespace-pre-line">
            {renderedDocumentText}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* BOTTOM ACTION BAR (4 BUTTONS)                                             */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 sticky bottom-4 z-20">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          <span>Case: <strong>{onboardingCase.id}</strong> ({onboardingCase.personal?.fullName})</span>
        </div>

        <div className="flex items-center flex-wrap gap-2.5">
          <button
            onClick={handleSaveDraft}
            className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold text-xs rounded-xl shadow-2xs flex items-center gap-1.5 transition active:scale-95"
          >
            <Save className="w-4 h-4 text-slate-500" />
            <span>Save as Draft</span>
          </button>

          <button
            onClick={() => setShowFullReviewModal(true)}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl border border-slate-200 flex items-center gap-1.5 transition active:scale-95"
          >
            <Eye className="w-4 h-4 text-slate-600" />
            <span>Preview Details</span>
          </button>

          <button
            onClick={() => {
              const errMsg = validateRequiredOnboardingInfo();
              if (errMsg) {
                showToast(errMsg, 'error');
                return;
              }
              handleSaveDraft();
              setActiveTab('preview');
              showToast('Documents generated with live employee & salary details!');
            }}
            className="px-4 py-2 bg-purple-50 hover:bg-purple-100 text-purple-700 font-semibold text-xs rounded-xl border border-purple-200 flex items-center gap-1.5 transition active:scale-95"
          >
            <FileText className="w-4 h-4" />
            <span>Generate Documents</span>
          </button>

          <button
            onClick={handleOpenEmailModal}
            className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 transition active:scale-95"
          >
            <Send className="w-4 h-4" />
            <span>Send Onboarding Email</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SEND ONBOARDING EMAIL MODAL                                               */}
      {/* ========================================================================= */}
      {showEmailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Mail className="w-5 h-5 text-brand-600" />
                <h3 className="text-base font-bold text-slate-900">Send Employee Onboarding Invitation</h3>
              </div>
              <button onClick={() => setShowEmailModal(false)} className="p-1 text-slate-400 hover:text-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Candidate Email Address</label>
                <input
                  type="email"
                  value={onboardingCase.personal?.personalEmail || onboardingCase.candidateInfo?.email || ''}
                  onChange={(e) => setOnboardingCase({
                    ...onboardingCase,
                    personal: { ...onboardingCase.personal, personalEmail: e.target.value }
                  })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-medium text-slate-800"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Email Subject</label>
                <input
                  type="text"
                  defaultValue="Welcome to Prashanth Enterprises – Complete Your Onboarding"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-medium text-slate-800"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Unique Portal Access Link</label>
                <div className="flex items-center justify-between gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <span className="font-mono text-[11px] text-brand-700 truncate">
                    {portalLink}
                  </span>
                  <a
                    href={portalLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => hrmStore.ensureOnboardingCasePersisted(onboardingCase, currentUser?.name, currentUser?.id)}
                    className="shrink-0 text-[11px] font-bold text-brand-600 hover:text-brand-800 underline"
                  >
                    Access Secure Employee Onboarding Portal &rarr;
                  </a>
                </div>
              </div>

              {/* Live Branded Email Preview */}
              <div className="border border-slate-200 rounded-xl overflow-hidden mt-3">
                <div className="bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-600 border-b border-slate-200">
                  Live Branded Email Template Preview
                </div>
                <div 
                  className="p-4 max-h-56 overflow-y-auto text-xs bg-white"
                  dangerouslySetInnerHTML={{ __html: generateOnboardingEmailHtml(onboardingCase, portalLink) }}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                onClick={() => setShowEmailModal(false)}
                className="px-4 py-2 border border-slate-300 hover:bg-slate-100 rounded-xl text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={handleSendOnboardingEmail}
                disabled={isSubmitting}
                className="px-5 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span>{isSubmitting ? 'Dispatching...' : 'Confirm & Send Email'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PREVIEW DETAILS SUMMARY MODAL                                             */}
      {/* ========================================================================= */}
      {showFullReviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[85vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Onboarding Packet Summary Review</h3>
              <button onClick={() => setShowFullReviewModal(false)} className="p-1 text-slate-400 hover:text-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-700 block">Personal Details</span>
                <div>Name: {onboardingCase.personal?.fullName}</div>
                <div>DOB: {onboardingCase.personal?.dob}</div>
                <div>Email: {onboardingCase.personal?.personalEmail}</div>
                <div>Mobile: {onboardingCase.personal?.mobile}</div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-700 block">Employment Assignment</span>
                <div>Employee ID: {onboardingCase.employment?.employeeId}</div>
                <div>Role: {onboardingCase.employment?.designation}</div>
                <div>Dept: {onboardingCase.employment?.department}</div>
                <div>DOJ: {onboardingCase.employment?.dateOfJoining}</div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-700 block">Compensation</span>
                <div>Annual CTC: ₹{Number(onboardingCase.salary?.annualCtc).toLocaleString('en-IN')}</div>
                <div>Monthly Gross: ₹{Number(onboardingCase.salary?.monthlyGross).toLocaleString('en-IN')}</div>
                <div>Net Salary: ₹{Number(onboardingCase.salary?.netSalary).toLocaleString('en-IN')}</div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                <span className="font-bold text-slate-700 block">Bank Account</span>
                <div>Bank: {onboardingCase.bank?.bankName}</div>
                <div>Account: {onboardingCase.bank?.accountNumber}</div>
                <div>IFSC: {onboardingCase.bank?.ifscCode}</div>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                onClick={() => setShowFullReviewModal(false)}
                className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-semibold"
              >
                Close Review
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default NewEmployeeOnboarding;
