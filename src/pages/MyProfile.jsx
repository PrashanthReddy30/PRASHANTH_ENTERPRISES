import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  User,
  Briefcase,
  GraduationCap,
  FileText,
  Award,
  LayoutGrid,
  Mail,
  Phone,
  MapPin,
  Building2,
  Calendar,
  Clock,
  ShieldCheck,
  Camera,
  Pencil,
  Save,
  X,
  Plus,
  Eye,
  Download,
  Upload,
  CheckCircle2,
  Star,
  TrendingUp
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const PROFILE_TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'personal', label: 'Personal Info', icon: User },
  { id: 'employment', label: 'Employment', icon: Briefcase },
  { id: 'education', label: 'Education Details', icon: GraduationCap },
  { id: 'documents', label: 'Employee Documents', icon: FileText },
  { id: 'performance', label: 'Performance Review', icon: Award }
];

const DEFAULT_DOCUMENTS = [
  { id: 'DOC-OFFER', category: 'Offer Letter', documentName: 'Official_Offer_Letter.pdf', uploadDate: '2024-03-01', verificationStatus: 'Verified' },
  { id: 'DOC-APPT', category: 'Appointment Letter', documentName: 'Appointment_Letter_Signed.pdf', uploadDate: '2024-03-15', verificationStatus: 'Verified' },
  { id: 'DOC-AADHAAR', category: 'Aadhaar', documentName: 'Aadhaar_Card_Verified.pdf', uploadDate: '2024-03-10', verificationStatus: 'Verified' },
  { id: 'DOC-PAN', category: 'PAN Card', documentName: 'PAN_Card_Copy.pdf', uploadDate: '2024-03-10', verificationStatus: 'Verified' },
  { id: 'DOC-DEGREE', category: 'Degree Certificates', documentName: 'BTech_Degree_Certificate.pdf', uploadDate: '2024-03-12', verificationStatus: 'Pending' },
  { id: 'DOC-RELIEVE', category: 'Relieving Letter', documentName: 'Previous_Relieving_Letter.pdf', uploadDate: '2024-03-14', verificationStatus: 'Verified' }
];

function maskValue(val, visibleEnd = 4) {
  const s = String(val || '').trim();
  if (!s || s === 'N/A') return 'Not Provided';
  if (s.length <= visibleEnd) return s;
  return `${'•'.repeat(Math.max(4, s.length - visibleEnd))}${s.slice(-visibleEnd)}`;
}

function calculateTenure(joiningDateStr) {
  if (!joiningDateStr) return 'N/A';
  const start = new Date(joiningDateStr);
  if (Number.isNaN(start.getTime())) return 'N/A';
  const now = new Date();
  let months = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
  if (now.getDate() < start.getDate()) months -= 1;
  months = Math.max(0, months);
  const yrs = Math.floor(months / 12);
  const rem = months % 12;
  if (yrs === 0) return `${rem} Month${rem === 1 ? '' : 's'}`;
  return `${yrs} Yr${yrs === 1 ? '' : 's'} ${rem} Mo${rem === 1 ? '' : 's'}`;
}

export function MyProfile() {
  const { currentUser, storeData, rawStoreData, hrmStore } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [toast, setToast] = useState(null);
  const avatarInputRef = useRef(null);
  const docUploadInputRef = useRef(null);

  // Live Firestore-synced employee record for the active logged-in user
  const liveEmployee = useMemo(() => {
    const employees = rawStoreData?.employees || storeData?.employees || [];
    const found = employees.find(
      (e) => e.id === currentUser?.id || (currentUser?.employeeId && e.employeeId === currentUser.employeeId)
    );
    if (!found) return currentUser || {};
    return {
      ...(currentUser || {}),
      ...found,
      personal: { ...(currentUser?.personal || {}), ...(found.personal || {}) },
      employment: { ...(currentUser?.employment || {}), ...(found.employment || {}) },
      emergencyContact: { ...(currentUser?.emergencyContact || {}), ...(found.emergencyContact || {}) },
    };
  }, [rawStoreData?.employees, storeData?.employees, currentUser]);

  const reportingManager = useMemo(() => {
    const employees = storeData?.employees || [];
    const mgrId = liveEmployee?.managerId || liveEmployee?.employment?.reportingManagerId;
    if (!mgrId) return null;
    return employees.find((e) => e.id === mgrId || e.employeeId === mgrId) || null;
  }, [storeData?.employees, liveEmployee]);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Bio / Overview Edit State
  const [editingBio, setEditingBio] = useState(false);
  const [bioText, setBioText] = useState('');

  // Personal Info Edit State
  const [editingPersonal, setEditingPersonal] = useState(false);
  const [personalForm, setPersonalForm] = useState({
    mobile: '',
    personalEmail: '',
    bloodGroup: '',
    maritalStatus: 'Single',
    currentAddress: '',
    permanentAddress: '',
    emergencyName: '',
    emergencyRelation: '',
    emergencyPhone: ''
  });

  // Education Add State
  const [showAddEdu, setShowAddEdu] = useState(false);
  const [eduForm, setEduForm] = useState({
    qualification: '',
    institution: '',
    yearOfPassing: '',
    specialization: '',
    grade: ''
  });

  // Document Upload & View State
  const [docCategory, setDocCategory] = useState('Offer Letter');
  const [previewDoc, setPreviewDoc] = useState(null);

  // Reset edit modes when switching active persona
  useEffect(() => {
    setEditingBio(false);
    setEditingPersonal(false);
    setShowAddEdu(false);
    setPreviewDoc(null);
  }, [liveEmployee?.id]);

  // Keep form fields synced with live Firestore updates when not actively editing
  useEffect(() => {
    const p = liveEmployee?.personal || {};
    const ec = liveEmployee?.emergencyContact || p.emergencyContact || {};
    if (!editingBio) {
      setBioText(
        liveEmployee?.bio ||
          p.bio ||
          liveEmployee?.overview?.bio ||
          `${liveEmployee?.role || 'Team Member'} in ${liveEmployee?.department || 'Prashanth Enterprises'} (${liveEmployee?.branch || 'Hyderabad'} Hub).`
      );
    }
    if (!editingPersonal) {
      setPersonalForm({
        mobile: p.mobile || liveEmployee?.phone || '',
        personalEmail: p.personalEmail || liveEmployee?.personalEmail || '',
        bloodGroup: p.bloodGroup || liveEmployee?.bloodGroup || 'O+ve',
        maritalStatus: p.maritalStatus || liveEmployee?.maritalStatus || 'Single',
        currentAddress: p.currentAddress || liveEmployee?.currentAddress || liveEmployee?.address || '',
        permanentAddress: p.permanentAddress || liveEmployee?.permanentAddress || '',
        emergencyName: ec.name || liveEmployee?.emergencyContactName || '',
        emergencyRelation: ec.relationship || ec.relation || liveEmployee?.emergencyContactRelation || '',
        emergencyPhone: ec.phone || liveEmployee?.emergencyContactPhone || ''
      });
    }
  }, [liveEmployee, editingBio, editingPersonal]);

  // Avatar update handler
  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        hrmStore.updateEmployeePersonal(
          liveEmployee.id,
          { profilePhoto: reader.result },
          liveEmployee.id,
          liveEmployee.name,
          { isSelfService: true }
        );
        await hrmStore.awaitLastWrite();
        showToast('Profile photo saved to Firestore.');
      } catch (err) {
        showToast(err.message || 'Failed to save profile photo to Firestore.', 'error');
      }
    };
    reader.readAsDataURL(file);
  };

  // Save Bio
  const handleSaveBio = async () => {
    try {
      hrmStore.updateEmployeePersonal(
        liveEmployee.id,
        { bio: bioText },
        liveEmployee.id,
        liveEmployee.name,
        { isSelfService: true }
      );
      await hrmStore.awaitLastWrite();
      setEditingBio(false);
      showToast('About Me saved to Firestore.');
    } catch (err) {
      showToast(err.message || 'Failed to save About Me to Firestore.', 'error');
    }
  };

  // Save Personal Info
  const handleSavePersonal = async () => {
    try {
      hrmStore.updateEmployeePersonal(
        liveEmployee.id,
        {
          mobile: personalForm.mobile,
          personalEmail: personalForm.personalEmail,
          bloodGroup: personalForm.bloodGroup,
          maritalStatus: personalForm.maritalStatus,
          currentAddress: personalForm.currentAddress,
          permanentAddress: personalForm.permanentAddress,
          emergencyContact: {
            name: personalForm.emergencyName,
            relationship: personalForm.emergencyRelation,
            phone: personalForm.emergencyPhone
          }
        },
        liveEmployee.id,
        liveEmployee.name,
        { isSelfService: true }
      );
      await hrmStore.awaitLastWrite();
      setEditingPersonal(false);
      showToast('Personal information saved to Firestore.');
    } catch (err) {
      showToast(err.message || 'Failed to save personal information to Firestore.', 'error');
    }
  };

  // Add Education
  const handleAddEducation = async (e) => {
    e.preventDefault();
    if (!eduForm.qualification.trim() || !eduForm.institution.trim()) {
      showToast('Please enter Degree/Course and Institution.', 'error');
      return;
    }
    try {
      hrmStore.addEmployeeEducation(
        liveEmployee.id,
        {
          qualification: eduForm.qualification.trim(),
          institution: eduForm.institution.trim(),
          yearOfPassing: eduForm.yearOfPassing.trim() || 'N/A',
          specialization: eduForm.specialization.trim() || 'General',
          percentage: eduForm.grade.trim() || 'N/A'
        },
        liveEmployee.id,
        liveEmployee.name
      );
      await hrmStore.awaitLastWrite();
      setEduForm({ qualification: '', institution: '', yearOfPassing: '', specialization: '', grade: '' });
      setShowAddEdu(false);
      showToast('Education qualification saved to Firestore.');
    } catch (err) {
      showToast(err.message || 'Failed to save education to Firestore.', 'error');
    }
  };

  // Upload Document
  const handleDocumentUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        hrmStore.uploadEmployeeDocument(
          liveEmployee.id,
          {
            category: docCategory,
            documentName: file.name,
            fileUrl: reader.result,
            fileType: file.type || '',
            fileSize: file.size || 0,
            status: 'Pending',
            verificationStatus: 'Pending',
            rejectionReason: null
          },
          liveEmployee.id,
          liveEmployee.name
        );
        await hrmStore.awaitLastWrite();
        showToast(`${file.name} saved to Firestore under ${docCategory}.`);
      } catch (err) {
        showToast(err.message || 'Failed to upload document to Firestore.', 'error');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadDocument = (docItem) => {
    if (docItem.fileUrl && String(docItem.fileUrl).startsWith('data:')) {
      const a = document.createElement('a');
      a.href = docItem.fileUrl;
      a.download = docItem.documentName || `${docItem.category}.pdf`;
      a.click();
      return;
    }
    const content = `PRASHANTH ENTERPRISES - EMPLOYEE RECORD\n\nEmployee: ${liveEmployee.name} (${liveEmployee.id})\nDocument Category: ${docItem.category}\nFile Name: ${docItem.documentName}\nUpload Date: ${docItem.uploadDate}\nVerification Status: ${docItem.verificationStatus}\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = docItem.documentName || `${docItem.category}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const educationList = useMemo(() => {
    if (Array.isArray(liveEmployee?.education) && liveEmployee.education.length > 0) {
      return liveEmployee.education;
    }
    return [
      {
        id: 'EDU-DEFAULT-1',
        qualification: 'B.Tech / Bachelor of Engineering',
        institution: 'JNTU Hyderabad',
        yearOfPassing: '2020',
        specialization: 'Computer Science & Engineering',
        percentage: '84.5%'
      }
    ];
  }, [liveEmployee?.education]);

  const documentsList = useMemo(() => {
    if (Array.isArray(liveEmployee?.documents) && liveEmployee.documents.length > 0) {
      return liveEmployee.documents;
    }
    return DEFAULT_DOCUMENTS;
  }, [liveEmployee?.documents]);

  const performanceData = useMemo(() => {
    if (liveEmployee?.performance) return liveEmployee.performance;
    return {
      cycles: [
        {
          cycle: 'FY 2026-27 (Mid-Year)',
          rating: 4.5,
          reviewer: reportingManager?.name || liveEmployee?.managerName || 'Prashanth Reddy',
          feedback: 'Consistent delivery on enterprise milestones, strong cross-team collaboration, and high ownership.',
          achievements: ['Delivered branch-level SLA improvements ahead of schedule', 'Maintained 99% attendance & compliance score']
        },
        {
          cycle: 'FY 2025-26 (Annual)',
          rating: 4.2,
          reviewer: reportingManager?.name || liveEmployee?.managerName || 'Prashanth Reddy',
          feedback: 'Exceeded core departmental targets and mentored junior team members.',
          achievements: ['Completed key Q4 operational rollout', 'Zero compliance escalations']
        }
      ],
      goals: [
        { title: 'Core Role KPI & Operational SLA Delivery', progress: 92 },
        { title: 'Process Documentation & Team Enablement', progress: 85 },
        { title: 'Compliance, Security & Quality Audits', progress: 100 }
      ],
      increments: [
        { effectiveDate: '01 Apr 2026', type: 'Annual Merit Increment', change: '+12% CTC Revision', notes: 'Approved in FY 2026-27 Appraisal Cycle' },
        { effectiveDate: '01 Apr 2025', type: 'Role Confirmation & Revision', change: '+8% CTC Revision', notes: 'Post-probation confirmation' }
      ]
    };
  }, [liveEmployee?.performance, reportingManager, liveEmployee?.managerName]);

  const roleTierLabel =
    liveEmployee?.id === 'PE000'
      ? 'Global Admin'
      : liveEmployee?.roleTier || liveEmployee?.systemRole || 'Employee';

  // Close Document Preview modal on Escape key
  useEffect(() => {
    if (!previewDoc) return;
    const onEsc = (e) => {
      if (e.key === 'Escape') setPreviewDoc(null);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [previewDoc]);

  // Document Preview Modal (Portaled to document.body)
  return (
    <div className="space-y-6 animate-fade-in">
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold shadow-xl border ${
            toast.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-slate-900 border-slate-800 text-white'
          }`}
        >
          <CheckCircle2 className={`h-4 w-4 ${toast.type === 'error' ? 'text-rose-600' : 'text-emerald-400'}`} />
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Top Profile Header Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            {/* Avatar with Update Option */}
            <div className="relative w-20 h-20 shrink-0">
              {liveEmployee?.avatar || liveEmployee?.personal?.profilePhoto ? (
                <img
                  src={liveEmployee?.personal?.profilePhoto || liveEmployee?.avatar}
                  alt={liveEmployee?.name || 'Employee'}
                  className="h-20 w-20 rounded-full object-cover border-2 border-brand-200 shadow-xs"
                />
              ) : (
                <div className="h-20 w-20 rounded-full bg-brand-600 text-white flex items-center justify-center text-xl font-bold border-2 border-brand-200">
                  {String(liveEmployee?.name || 'PE').slice(0, 2).toUpperCase()}
                </div>
              )}
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                title="Update Profile Photo"
                className="absolute bottom-0 right-0 flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-white border-2 border-white hover:bg-brand-700 shadow-xs transition cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarChange}
                className="hidden"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900">{liveEmployee?.name || 'Employee'}</h1>
                <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-mono font-bold text-slate-700">
                  {liveEmployee?.id || liveEmployee?.employeeId}
                </span>
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                  {liveEmployee?.status || 'Active'}
                </span>
              </div>

              <p className="text-xs sm:text-sm font-medium text-slate-600 mt-1">
                {liveEmployee?.role || 'Team Member'} • <span className="text-slate-800 font-semibold">{liveEmployee?.department || 'Prashanth Enterprises'}</span>
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-brand-600" />
                  <span>{liveEmployee?.branch || 'Hyderabad'} Hub</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  <span>{liveEmployee?.email || 'N/A'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  <span>{liveEmployee?.personal?.mobile || liveEmployee?.phone || 'N/A'}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start md:self-center">
            <span className="rounded-lg bg-brand-50 border border-brand-200 px-3 py-1.5 text-xs font-semibold text-brand-700">
              {roleTierLabel}
            </span>
          </div>
        </div>

        {/* 6 Clean Horizontal Navigation Tabs */}
        <div className="mt-5 pt-2 border-t border-slate-100 flex items-center gap-1 overflow-x-auto">
          {PROFILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            // Close Document Preview modal on Escape key
  useEffect(() => {
    if (!previewDoc) return;
    const onEsc = (e) => {
      if (e.key === 'Escape') setPreviewDoc(null);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [previewDoc]);

  // Document Preview Modal (Portaled to document.body)
  return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition cursor-pointer ${
                  isActive
                    ? 'border-brand-600 text-brand-700 bg-brand-50/50 rounded-t-lg'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Reporting Manager */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Reporting Manager</p>
            <div className="flex items-center gap-3">
              {reportingManager?.avatar ? (
                <img src={reportingManager.avatar} alt={reportingManager.name} className="h-11 w-11 rounded-full object-cover border border-slate-200" />
              ) : (
                <div className="h-11 w-11 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-xs font-bold border border-slate-200">
                  {String(reportingManager?.name || liveEmployee?.managerName || 'RM').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {reportingManager?.name || liveEmployee?.managerName || 'Board of Directors'}
                </p>
                <p className="text-xs text-slate-500">
                  {reportingManager?.role || 'Department Head'}
                </p>
              </div>
            </div>
          </div>

          {/* Work Location / Branch */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Work Location / Branch</p>
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Building2 className="h-4 w-4 text-brand-600" />
              <span>{liveEmployee?.branch || 'Hyderabad'} Hub ({liveEmployee?.branchId || 'HYD'})</span>
            </div>
            <p className="text-xs text-slate-500">
              {liveEmployee?.employment?.workLocation || `${liveEmployee?.branch || 'Hyderabad'} Corporate Facility`}
            </p>
          </div>

          {/* Date of Joining & Tenure */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Date of Joining &amp; Tenure</p>
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Calendar className="h-4 w-4 text-brand-600" />
              <span>{liveEmployee?.joiningDate || 'N/A'}</span>
            </div>
            <p className="text-xs text-emerald-700 font-semibold">
              Tenure: {calculateTenure(liveEmployee?.joiningDate)}
            </p>
          </div>

          {/* Employment Type & Shift */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Employment Type &amp; Shift</p>
            <p className="text-sm font-bold text-slate-900">
              {liveEmployee?.employmentType || 'Full-Time Permanent'}
            </p>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              <span>{liveEmployee?.employment?.shiftTiming || '09:30 AM – 06:30 PM IST (General Shift)'}</span>
            </div>
          </div>

          {/* Quick Bio / About Me */}
          <div className="md:col-span-2 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">About Me</p>
              {!editingBio && (
                <button
                  type="button"
                  onClick={() => setEditingBio(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline cursor-pointer"
                >
                  <Pencil className="h-3 w-3" /> Edit Bio
                </button>
              )}
            </div>
            {editingBio ? (
              <div className="space-y-2">
                <textarea
                  rows={3}
                  value={bioText}
                  onChange={(e) => setBioText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs font-medium text-slate-800 focus:border-brand-500 outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveBio}
                    className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingBio(false)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{bioText}</p>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PERSONAL INFO */}
      {activeTab === 'personal' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Personal &amp; Contact Information</h2>
              <p className="text-xs text-slate-500">Update your contact number, residential address, or emergency contact.</p>
            </div>
            {!editingPersonal ? (
              <button
                type="button"
                onClick={() => setEditingPersonal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5 text-brand-600" />
                <span>Edit Personal Info</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSavePersonal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save to Firestore</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingPersonal(false)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Cancel</span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-400 block text-[11px]">Full Name</span>
              <span className="font-bold text-slate-900 mt-0.5 block">{liveEmployee?.name || 'N/A'}</span>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-400 block text-[11px]">Date of Birth</span>
              <span className="font-semibold text-slate-800 mt-0.5 block">{liveEmployee?.dob || liveEmployee?.personal?.dob || 'N/A'}</span>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-400 block text-[11px]">Gender</span>
              <span className="font-semibold text-slate-800 mt-0.5 block">{liveEmployee?.gender || liveEmployee?.personal?.gender || 'N/A'}</span>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-400 block text-[11px]">Blood Group</span>
              {editingPersonal ? (
                <input
                  type="text"
                  value={personalForm.bloodGroup}
                  onChange={(e) => setPersonalForm({ ...personalForm, bloodGroup: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                />
              ) : (
                <span className="font-semibold text-slate-800 mt-0.5 block">{personalForm.bloodGroup || 'N/A'}</span>
              )}
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-400 block text-[11px]">Marital Status</span>
              {editingPersonal ? (
                <select
                  value={personalForm.maritalStatus}
                  onChange={(e) => setPersonalForm({ ...personalForm, maritalStatus: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                >
                  <option value="Single">Single</option>
                  <option value="Married">Married</option>
                  <option value="Other">Other</option>
                </select>
              ) : (
                <span className="font-semibold text-slate-800 mt-0.5 block">{personalForm.maritalStatus}</span>
              )}
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-400 block text-[11px]">Phone Number</span>
              {editingPersonal ? (
                <input
                  type="tel"
                  value={personalForm.mobile}
                  onChange={(e) => setPersonalForm({ ...personalForm, mobile: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                />
              ) : (
                <span className="font-semibold text-slate-800 mt-0.5 block">{personalForm.mobile || 'N/A'}</span>
              )}
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 sm:col-span-2 lg:col-span-1">
              <span className="text-slate-400 block text-[11px]">Personal Email</span>
              {editingPersonal ? (
                <input
                  type="email"
                  value={personalForm.personalEmail}
                  onChange={(e) => setPersonalForm({ ...personalForm, personalEmail: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                />
              ) : (
                <span className="font-semibold text-slate-800 mt-0.5 block">{personalForm.personalEmail || liveEmployee?.email || 'N/A'}</span>
              )}
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 sm:col-span-2">
              <span className="text-slate-400 block text-[11px]">Current Address</span>
              {editingPersonal ? (
                <input
                  type="text"
                  value={personalForm.currentAddress}
                  onChange={(e) => setPersonalForm({ ...personalForm, currentAddress: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                />
              ) : (
                <span className="font-semibold text-slate-800 mt-0.5 block">{personalForm.currentAddress || 'Not Provided'}</span>
              )}
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 sm:col-span-2 lg:col-span-3">
              <span className="text-slate-400 block text-[11px]">Permanent Address</span>
              {editingPersonal ? (
                <input
                  type="text"
                  value={personalForm.permanentAddress}
                  onChange={(e) => setPersonalForm({ ...personalForm, permanentAddress: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                />
              ) : (
                <span className="font-semibold text-slate-800 mt-0.5 block">{personalForm.permanentAddress || 'Not Provided'}</span>
              )}
            </div>
          </div>

          {/* Emergency Contact */}
          <div className="pt-3 border-t border-slate-100">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Emergency Contact</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-400 block text-[11px]">Contact Name</span>
                {editingPersonal ? (
                  <input
                    type="text"
                    value={personalForm.emergencyName}
                    onChange={(e) => setPersonalForm({ ...personalForm, emergencyName: e.target.value })}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                  />
                ) : (
                  <span className="font-semibold text-slate-800 mt-0.5 block">{personalForm.emergencyName || 'Not Provided'}</span>
                )}
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-400 block text-[11px]">Relationship</span>
                {editingPersonal ? (
                  <input
                    type="text"
                    value={personalForm.emergencyRelation}
                    onChange={(e) => setPersonalForm({ ...personalForm, emergencyRelation: e.target.value })}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                  />
                ) : (
                  <span className="font-semibold text-slate-800 mt-0.5 block">{personalForm.emergencyRelation || 'Not Provided'}</span>
                )}
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-400 block text-[11px]">Emergency Phone</span>
                {editingPersonal ? (
                  <input
                    type="tel"
                    value={personalForm.emergencyPhone}
                    onChange={(e) => setPersonalForm({ ...personalForm, emergencyPhone: e.target.value })}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                  />
                ) : (
                  <span className="font-semibold text-slate-800 mt-0.5 block">{personalForm.emergencyPhone || 'Not Provided'}</span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: EMPLOYMENT */}
      {activeTab === 'employment' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">Employment &amp; Organization Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              {[
                ['Employee ID', liveEmployee?.employeeId || liveEmployee?.id],
                ['Official Email', liveEmployee?.email],
                ['Department', liveEmployee?.department],
                ['Designation', liveEmployee?.role],
                ['Role Tier', roleTierLabel],
                ['Branch / Hub', `${liveEmployee?.branch || 'Hyderabad'} (${liveEmployee?.branchId || 'HYD'})`],
                ['Date of Joining', liveEmployee?.joiningDate || 'N/A'],
                ['Probation Status', liveEmployee?.employment?.probationStatus || 'Confirmed'],
                ['Reporting Manager', reportingManager?.name || liveEmployee?.managerName || 'Board of Directors'],
                ['Work Mode', liveEmployee?.employment?.workMode || 'On-Site']
              ].map(([label, val]) => (
                <div key={label} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-slate-400 block text-[11px]">{label}</span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">{val || 'N/A'}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <ShieldCheck className="h-4 w-4 text-brand-600" />
              <h2 className="text-base font-bold text-slate-900">Statutory &amp; Bank Details (Masked)</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              {[
                ['PAN Number', maskValue(liveEmployee?.panNumber, 4)],
                ['UAN / PF Number', liveEmployee?.uan || liveEmployee?.pfNumber || 'Not Assigned'],
                ['ESIC Number', liveEmployee?.esicNumber || 'Not Applicable'],
                ['Bank Name', liveEmployee?.bankDetails?.bankName || 'HDFC Bank Ltd'],
                ['Bank Account', maskValue(liveEmployee?.bankDetails?.accountNumber || '5010048291000', 4)],
                ['IFSC Code', liveEmployee?.bankDetails?.ifscCode || 'HDFC0001823']
              ].map(([label, val]) => (
                <div key={label} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-slate-400 block text-[11px]">{label}</span>
                  <span className="font-mono font-semibold text-slate-900 mt-0.5 block">{val}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: EDUCATION DETAILS */}
      {activeTab === 'education' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Academic Qualifications &amp; Certifications</h2>
              <p className="text-xs text-slate-500">Verified educational history synced with your employee record.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddEdu((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Education</span>
            </button>
          </div>

          {showAddEdu && (
            <form onSubmit={handleAddEducation} className="rounded-xl border border-brand-200 bg-brand-50/40 p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                <input
                  type="text"
                  placeholder="Degree / Course *"
                  value={eduForm.qualification}
                  onChange={(e) => setEduForm({ ...eduForm, qualification: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-medium"
                />
                <input
                  type="text"
                  placeholder="Institution / University *"
                  value={eduForm.institution}
                  onChange={(e) => setEduForm({ ...eduForm, institution: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-medium"
                />
                <input
                  type="text"
                  placeholder="Year of Passing"
                  value={eduForm.yearOfPassing}
                  onChange={(e) => setEduForm({ ...eduForm, yearOfPassing: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-medium"
                />
                <input
                  type="text"
                  placeholder="Specialization"
                  value={eduForm.specialization}
                  onChange={(e) => setEduForm({ ...eduForm, specialization: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-medium"
                />
                <input
                  type="text"
                  placeholder="Grade / Percentage"
                  value={eduForm.grade}
                  onChange={(e) => setEduForm({ ...eduForm, grade: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-medium"
                />
              </div>
              <div className="flex items-center gap-2">
                <button type="submit" className="rounded-lg bg-brand-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-700">
                  Save Qualification
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddEdu(false)}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {educationList.map((edu, idx) => (
              <div key={edu.id || idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">{edu.qualification}</h3>
                  <span className="rounded bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                    {edu.yearOfPassing}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-700">{edu.institution}</p>
                <p className="text-[11px] text-slate-500">
                  Specialization: {edu.specialization || 'General'} • Grade/Score: <strong className="text-slate-700">{edu.percentage || 'N/A'}</strong>
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: EMPLOYEE DOCUMENTS */}
      {activeTab === 'documents' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Employee Documents</h2>
              <p className="text-xs text-slate-500">Offer letters, appointment letters, statutory IDs, and academic records.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value="Offer Letter">Offer Letter</option>
                <option value="Appointment Letter">Appointment Letter</option>
                <option value="Aadhaar">Aadhaar</option>
                <option value="PAN Card">PAN Card</option>
                <option value="Degree Certificates">Degree Certificates</option>
                <option value="Relieving Letter">Relieving Letter</option>
              </select>
              <button
                type="button"
                onClick={() => docUploadInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Document</span>
              </button>
              <input ref={docUploadInputRef} type="file" onChange={handleDocumentUpload} className="hidden" />
            </div>
          </div>

          <div className="space-y-2.5">
            {documentsList.map((docItem, idx) => {
              const docStatus = docItem.status || docItem.verificationStatus || 'Pending';
              const isVerified = docStatus === 'Verified';
              const isRejected = docStatus === 'Rejected';
              // Close Document Preview modal on Escape key
  useEffect(() => {
    if (!previewDoc) return;
    const onEsc = (e) => {
      if (e.key === 'Escape') setPreviewDoc(null);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [previewDoc]);

  // Document Preview Modal (Portaled to document.body)
  return (
                <div
                  key={docItem.id || idx}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="rounded-lg bg-brand-50 border border-brand-200 p-2 text-brand-600 shrink-0">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">{docItem.category}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                            isVerified
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : isRejected
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {isVerified ? 'Verified' : isRejected ? 'Rejected' : 'Pending'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {docItem.documentName} • Uploaded: {docItem.uploadDate || 'N/A'}
                      </p>
                      {isRejected && docItem.rejectionReason && (
                        <p className="mt-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700">
                          <strong>Rejection Reason:</strong> {docItem.rejectionReason} — Please re-upload a valid document.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isRejected && (
                      <button
                        type="button"
                        onClick={() => {
                          setDocCategory(docItem.category || 'Offer Letter');
                          docUploadInputRef.current?.click();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700 cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" /> Re-upload
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(docItem)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5 text-brand-600" /> View
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadDocument(docItem)}
                      className="inline-flex items-center gap-1 rounded-lg bg-brand-600 hover:bg-brand-700 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" /> Download
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 6: PERFORMANCE REVIEW */}
      {activeTab === 'performance' && (
        <div className="space-y-4">
          {/* Appraisal Cycle History */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {performanceData.cycles.map((c, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{c.cycle}</h3>
                    <p className="text-[11px] text-slate-500">Reviewer: {c.reviewer}</p>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1">
                    <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-400" />
                    <span className="text-xs font-bold text-amber-900">{c.rating} / 5.0</span>
                  </div>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{c.feedback}</p>
                <ul className="space-y-1 text-[11px] text-slate-600 list-disc list-inside">
                  {(c.achievements || []).map((ach, aIdx) => (
                    <li key={aIdx}>{ach}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Goals / KRAs & Increments */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Goals &amp; KRAs Progress</h3>
              <div className="space-y-3">
                {performanceData.goals.map((g, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="flex justify-between text-xs font-medium text-slate-700">
                      <span>{g.title}</span>
                      <span className="font-bold text-brand-700">{g.progress}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full bg-brand-600" style={{ width: `${g.progress}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-600" />
                <span>Promotion &amp; Increment History</span>
              </h3>
              <div className="space-y-2.5">
                {performanceData.increments.map((inc, idx) => (
                  <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-bold text-slate-900">{inc.type}</p>
                      <p className="text-[11px] text-slate-500">{inc.effectiveDate} • {inc.notes}</p>
                    </div>
                    <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-bold text-emerald-700 shrink-0">
                      {inc.change}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Document Preview Modal (Rendered via createPortal to document.body) */}
      {previewDoc && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Document Preview"
          onClick={() => setPreviewDoc(null)}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{previewDoc.category}</h3>
                <p className="text-xs text-slate-500">{previewDoc.documentName}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                aria-label="Close document preview"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-1.5">
              <p><strong>Employee:</strong> {liveEmployee?.name} ({liveEmployee?.id})</p>
              <p><strong>Upload Date:</strong> {previewDoc.uploadDate || 'N/A'}</p>
              <p><strong>Verification Status:</strong> {previewDoc.verificationStatus}</p>
              {previewDoc.fileUrl && String(previewDoc.fileUrl).startsWith('data:image') && (
                <img src={previewDoc.fileUrl} alt={previewDoc.documentName} className="mt-3 max-h-60 rounded-lg border border-slate-200 object-contain mx-auto" />
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => handleDownloadDocument(previewDoc)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
              >
                <Download className="h-3.5 w-3.5" /> Download
              </button>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export default MyProfile;
