import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  Upload,
  Eye,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ShieldCheck,
  Send,
  Download,
  Clock,
  UserCheck,
  Check,
  X,
  History,
  PenTool,
  RefreshCw,
  Award,
  Lock
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { hrmStore } from '../../services/hrmDataStore';
import {
  DOCUMENT_CATEGORIES,
  DEFAULT_ONBOARDING_TEMPLATES,
  ONBOARDING_STATUSES,
  getOnboardingStatusStyle,
  populateDocumentText,
  generateAppointmentLetterRef,
  generateOnboardingEmailHtml,
  downloadLetterAsPdfPrintView,
  sendAuthorizedOnboardingEmail
} from '../../services/onboardingService';

function useSelectedOnboardingCase() {
  const { storeData, currentUser } = useAuth();
  const cases = storeData?.onboardingCases || [];
  const [selectedCaseId, setSelectedCaseId] = useState(cases[0]?.id || '');

  const activeCase = useMemo(() => {
    return cases.find(c => c.id === selectedCaseId) || cases[0] || null;
  }, [cases, selectedCaseId]);

  return { cases, activeCase, selectedCaseId: activeCase?.id || '', setSelectedCaseId, currentUser, storeData };
}

function CaseHeaderSelector({ title, subtitle, cases, selectedCaseId, setSelectedCaseId, activeCase }) {
  return (
    <div className="bg-slate-900 text-white rounded-2xl p-5 sm:p-6 shadow-md border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
          <Link to="/hr/onboarding-tracker" className="hover:text-white transition">Onboarding Management</Link>
          <span>&bull;</span>
          <span className="text-brand-300 font-bold uppercase tracking-wider">{title}</span>
        </div>
        <h1 className="text-xl sm:text-2xl font-black text-white">{title}</h1>
        <p className="text-xs text-slate-300 mt-1 max-w-2xl">{subtitle}</p>
      </div>
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
        <select
          value={selectedCaseId}
          onChange={(e) => setSelectedCaseId(e.target.value)}
          className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-white outline-none focus:border-brand-400"
        >
          {cases.length === 0 ? (
            <option value="">No onboarding cases</option>
          ) : (
            cases.map(c => (
              <option key={c.id} value={c.id}>
                {c.personal?.fullName || c.candidateInfo?.name || c.id} — {c.status}
              </option>
            ))
          )}
        </select>
        {activeCase && (
          <span className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border text-center ${getOnboardingStatusStyle(activeCase.status)}`}>
            {activeCase.status}
          </span>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 1. DOCUMENT COLLECTION & VERIFICATION PAGE
// ============================================================================
export function DocumentCollectionPage() {
  const { cases, activeCase, selectedCaseId, setSelectedCaseId, currentUser } = useSelectedOnboardingCase();
  const [remarksMap, setRemarksMap] = useState({});
  const [previewDoc, setPreviewDoc] = useState(null);
  const [toast, setToast] = useState(null);
  const [uploadingKey, setUploadingKey] = useState(null);

  const notify = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const handleUpload = async (docKey, label, e) => {
    const file = e.target.files?.[0];
    if (!file || !activeCase) return;
    setUploadingKey(docKey);
    try {
      await hrmStore.uploadOnboardingDocumentFile(
        activeCase.id,
        docKey,
        file,
        label,
        currentUser?.name || 'HR Admin',
        currentUser?.id || 'HR'
      );
      notify(`Uploaded ${file.name} securely.`);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleVerify = (docKey, action) => {
    if (!activeCase) return;
    try {
      hrmStore.verifyOnboardingDocument(
        activeCase.id,
        docKey,
        action,
        remarksMap[docKey] || '',
        currentUser?.name || 'HR Admin',
        currentUser?.id || 'HR'
      );
      notify(`Document ${action === 'APPROVED' ? 'approved' : action === 'REUPLOAD_REQUESTED' ? 'marked for re-upload' : 'rejected'}.`);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-xl border text-xs font-semibold flex items-center gap-2 ${
          toast.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          {toast.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{toast.msg}</span>
        </div>
      )}

      <CaseHeaderSelector
        title="Document Collection & KYC Verification"
        subtitle="Upload PDFs or images to Firebase Storage, preview submitted proofs, approve, reject, or request re-uploads with HR remarks."
        cases={cases}
        selectedCaseId={selectedCaseId}
        setSelectedCaseId={setSelectedCaseId}
        activeCase={activeCase}
      />

      {!activeCase ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
          No onboarding cases available. Initiate onboarding from Selected Candidates first.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {DOCUMENT_CATEGORIES.map(cat => {
            const doc = activeCase.documents?.[cat.key] || { name: cat.label, uploaded: false, status: 'Pending' };
            const statusText = doc.status || (doc.verified ? 'Approved' : doc.rejected ? 'Rejected' : doc.uploaded ? 'Under HR Verification' : 'Pending Upload');
            return (
              <div key={cat.key} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <span>{cat.label}</span>
                      {cat.mandatory && <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 font-bold">Required</span>}
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {doc.fileName ? `File: ${doc.fileName}` : 'No file uploaded yet'}
                    </p>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    statusText === 'Approved'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : statusText === 'Rejected' || statusText === 'Re-upload Requested'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}>
                    {statusText}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold transition">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingKey === cat.key ? 'Uploading...' : doc.uploaded ? 'Replace File' : 'Upload PDF / Image'}</span>
                    <input type="file" accept=".pdf,image/*" onChange={(e) => handleUpload(cat.key, cat.label, e)} className="hidden" />
                  </label>
                  {doc.uploaded && (
                    <button
                      onClick={() => setPreviewDoc({ ...doc, label: cat.label })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-bold text-brand-700 hover:bg-brand-50"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>
                  )}
                </div>

                {doc.uploaded && (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <input
                      type="text"
                      placeholder="HR verification remarks..."
                      value={remarksMap[cat.key] ?? doc.remarks ?? ''}
                      onChange={(e) => setRemarksMap({ ...remarksMap, [cat.key]: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      <button onClick={() => handleVerify(cat.key, 'APPROVED')} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700">
                        Approve
                      </button>
                      <button onClick={() => handleVerify(cat.key, 'REUPLOAD_REQUESTED')} className="px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-bold hover:bg-amber-600">
                        Request Re-upload
                      </button>
                      <button onClick={() => handleVerify(cat.key, 'REJECTED')} className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700">
                        Reject
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-bold text-slate-900">{previewDoc.label} — {previewDoc.fileName}</h3>
              <button onClick={() => setPreviewDoc(null)} className="p-1 text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>
            {previewDoc.fileUrl ? (
              previewDoc.fileType?.includes('pdf') || previewDoc.fileName?.toLowerCase().endsWith('.pdf') ? (
                <iframe title="Document Preview" src={previewDoc.fileUrl} className="w-full h-96 rounded-xl border" />
              ) : (
                <img src={previewDoc.fileUrl} alt={previewDoc.fileName} className="max-h-96 mx-auto rounded-xl border" />
              )
            ) : (
              <div className="p-8 bg-slate-50 rounded-xl text-center text-xs text-slate-600">
                Secure file reference stored: <strong>{previewDoc.fileName}</strong>
                {previewDoc.storagePath && <p className="mt-1 font-mono text-[10px]">Path: {previewDoc.storagePath}</p>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. APPOINTMENT LETTER MANAGEMENT PAGE
// ============================================================================
export function AppointmentLettersPage() {
  const { cases, activeCase, selectedCaseId, setSelectedCaseId, currentUser, storeData } = useSelectedOnboardingCase();
  const [toast, setToast] = useState(null);
  const [sending, setSending] = useState(false);

  const templates = storeData?.onboardingTemplates || DEFAULT_ONBOARDING_TEMPLATES;
  const apptTemplate = templates.find(t => t.code === 'APPOINTMENT_LETTER') || DEFAULT_ONBOARDING_TEMPLATES[0];
  const [customText, setCustomText] = useState('');

  const notify = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const renderedLetter = useMemo(() => {
    if (!activeCase) return '';
    return populateDocumentText(customText || apptTemplate.templateText, activeCase);
  }, [activeCase, customText, apptTemplate]);

  const refNumber = activeCase ? (activeCase.appointmentLetter?.referenceNumber || generateAppointmentLetterRef(activeCase)) : '';
  const isApproved = Boolean(activeCase?.appointmentLetter?.approved);

  const handleApproveLetter = () => {
    if (!activeCase) return;
    try {
      hrmStore.approveAppointmentLetter(
        activeCase.id,
        { renderedText: renderedLetter },
        currentUser?.name || 'HR Admin',
        currentUser?.id || 'HR'
      );
      notify(`Appointment Letter ${refNumber} approved by HR!`);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleSendLetterEmail = async () => {
    if (!activeCase) return;
    if (!isApproved) {
      notify('HR approval is required before sending the Appointment Letter.', 'error');
      return;
    }
    const recipient = activeCase.personal?.personalEmail || activeCase.candidateInfo?.email;
    if (!recipient) {
      notify('Verified candidate email is missing.', 'error');
      return;
    }
    setSending(true);
    try {
      const persisted = hrmStore.ensureOnboardingCasePersisted(activeCase, currentUser?.name, currentUser?.id);
      const portalLink = `${window.location.origin}/onboarding/${persisted.token}`;
      const subject = `Official Appointment Letter (${refNumber}) — Prashanth Enterprises`;
      const html = generateOnboardingEmailHtml(persisted, portalLink);
      const res = await sendAuthorizedOnboardingEmail({
        to: recipient,
        subject,
        html,
        attachmentName: `${refNumber.replace(/\//g, '_')}_Appointment_Letter.txt`,
        attachmentContent: renderedLetter
      });
      hrmStore.recordOnboardingEmailDelivery(persisted.id, res, recipient, subject, currentUser?.name, currentUser?.id);
      if (res.ok) {
        notify(`Appointment letter delivered to ${recipient} (${res.provider}).`);
      } else {
        notify(res.error, 'error');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-xl border text-xs font-semibold flex items-center gap-2 max-w-md ${
          toast.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          {toast.type === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{toast.msg}</span>
        </div>
      )}

      <CaseHeaderSelector
        title="Appointment Letter Management"
        subtitle="Generate company-letterhead Appointment Letters with unique reference numbers, HR approval gate, PDF export, version history, and authorized email dispatch."
        cases={cases}
        selectedCaseId={selectedCaseId}
        setSelectedCaseId={setSelectedCaseId}
        activeCase={activeCase}
      />

      {activeCase && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
              <div>
                <p className="text-xs font-bold text-slate-900">Ref: {refNumber}</p>
                <p className="text-[11px] text-slate-500">
                  Version: {activeCase.appointmentLetter?.version || '1.0'} • {isApproved ? `Approved by ${activeCase.appointmentLetter.approvedBy}` : 'Pending HR Approval'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => downloadLetterAsPdfPrintView('Formal Appointment Letter', renderedLetter, activeCase)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download / Print PDF</span>
                </button>
                <button
                  onClick={handleApproveLetter}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{isApproved ? 'Re-Approve New Version' : 'HR Approve Letter'}</span>
                </button>
                <button
                  onClick={handleSendLetterEmail}
                  disabled={!isApproved || sending}
                  className="px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sending ? 'Sending...' : 'Send Approved Letter'}</span>
                </button>
              </div>
            </div>

            <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl font-serif text-xs leading-relaxed whitespace-pre-line max-h-[460px] overflow-y-auto">
              {renderedLetter}
            </div>
          </div>

          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">Email Delivery Tracking</h3>
              <div className="text-xs space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-100">
                <div><strong>Status:</strong> {activeCase.emailTracking?.status || 'Not Sent'}</div>
                <div><strong>Recipient:</strong> {activeCase.personal?.personalEmail || activeCase.candidateInfo?.email}</div>
                {activeCase.emailTracking?.sentAt && <div><strong>Sent At:</strong> {new Date(activeCase.emailTracking.sentAt).toLocaleString('en-IN')}</div>}
                {activeCase.emailTracking?.error && <div className="text-rose-600 font-semibold">Error: {activeCase.emailTracking.error}</div>}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">Letter Version History</h3>
              {(activeCase.appointmentLetter?.versionHistory || []).length === 0 ? (
                <p className="text-xs text-slate-400">No approved versions yet.</p>
              ) : (
                <div className="space-y-2">
                  {activeCase.appointmentLetter.versionHistory.map((v, i) => (
                    <div key={i} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-[11px]">
                      <div className="font-bold text-slate-800">v{v.version} — {v.referenceNumber}</div>
                      <div className="text-slate-500">Approved by {v.approvedBy} on {new Date(v.approvedAt).toLocaleDateString('en-IN')}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. AGREEMENTS & POLICIES PAGE (All 7 Enterprise Policies)
// ============================================================================
export function AgreementsPoliciesPage() {
  const { cases, activeCase, selectedCaseId, setSelectedCaseId, currentUser, storeData } = useSelectedOnboardingCase();
  const agreementCodes = ['NDA', 'CODE_OF_CONDUCT', 'POLICY_ACK', 'OFFICE_RULES', 'IT_POLICY', 'POSH_POLICY', 'ASSET_ALLOCATION'];
  const templates = (storeData?.onboardingTemplates || DEFAULT_ONBOARDING_TEMPLATES).filter(t => agreementCodes.includes(t.code));
  const [selectedCode, setSelectedCode] = useState(templates[0]?.code || 'NDA');
  const [toast, setToast] = useState(null);

  const activeTpl = templates.find(t => t.code === selectedCode) || templates[0];
  const rendered = activeCase && activeTpl ? populateDocumentText(activeTpl.templateText, activeCase) : '';

  const handleApprovePolicy = () => {
    if (!activeCase || !activeTpl) return;
    const updatedLetters = Array.from(new Set([...(activeCase.selectedLetters || []), activeTpl.code]));
    hrmStore.saveOnboardingDraft(
      { ...activeCase, selectedLetters: updatedLetters },
      currentUser?.name || 'HR Admin',
      currentUser?.id || 'HR'
    );
    setToast(`Approved & included "${activeTpl.title}" in candidate onboarding kit.`);
    setTimeout(() => setToast(null), 3500);
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-xl border bg-emerald-50 border-emerald-200 text-emerald-800 text-xs font-semibold">
          {toast}
        </div>
      )}
      <CaseHeaderSelector
        title="Agreements & Policies"
        subtitle="Preview, approve, and include NDA, Code of Conduct, Employee Policy Acknowledgement, Office Rules, IT Policy, POSH Policy, and Asset Handover."
        cases={cases}
        selectedCaseId={selectedCaseId}
        setSelectedCaseId={setSelectedCaseId}
        activeCase={activeCase}
      />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs space-y-1.5">
          {templates.map((t, idx) => (
            <button
              key={t.code}
              onClick={() => setSelectedCode(t.code)}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                selectedCode === t.code ? 'bg-brand-600 text-white shadow-xs' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {idx + 1}. {t.title}
            </button>
          ))}
        </div>

        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">{activeTpl?.title}</h3>
              <p className="text-[11px] text-slate-500">{activeTpl?.description}</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => downloadLetterAsPdfPrintView(activeTpl?.title, rendered, activeCase || {})}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </button>
              <button
                onClick={handleApprovePolicy}
                className="px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Approve & Include in Kit</span>
              </button>
            </div>
          </div>
          <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl font-serif text-xs leading-relaxed whitespace-pre-line max-h-[440px] overflow-y-auto">
            {rendered || 'Select an onboarding case to preview populated policy text.'}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 4. EMPLOYEE ACCEPTANCE PAGE
// ============================================================================
export function EmployeeAcceptancePage() {
  const { cases, activeCase, selectedCaseId, setSelectedCaseId } = useSelectedOnboardingCase();
  const portalUrl = activeCase ? `${window.location.origin}/onboarding/${activeCase.token}` : '';

  return (
    <div className="space-y-5 animate-fade-in">
      <CaseHeaderSelector
        title="Employee Acceptance & E-Signature Evidence"
        subtitle="Track candidate acceptance or decline decisions, electronic signature evidence, timestamps, and document versions."
        cases={cases}
        selectedCaseId={selectedCaseId}
        setSelectedCaseId={setSelectedCaseId}
        activeCase={activeCase}
      />

      {activeCase && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Acceptance Decision</span>
              <span className="text-base font-black text-slate-900 mt-1 block">{activeCase.signatures?.decision || activeCase.status}</span>
              {activeCase.signatures?.declineReason && <p className="text-rose-600 mt-1">{activeCase.signatures.declineReason}</p>}
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Signed Timestamp & Version</span>
              <span className="text-sm font-bold text-slate-900 mt-1 block">
                {activeCase.signatures?.signedAt ? new Date(activeCase.signatures.signedAt).toLocaleString('en-IN') : 'Awaiting Signature'}
              </span>
              <span className="text-[11px] text-slate-500">Doc Version: {activeCase.signatures?.documentVersion || activeCase.appointmentLetter?.version || '1.0'}</span>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Signature Evidence</span>
              <span className="text-sm font-serif italic font-bold text-brand-900 mt-1 block">
                {activeCase.signatures?.employeeSignature || 'Not Signed Yet'}
              </span>
              <span className="text-[10px] text-slate-500 font-mono">{activeCase.signatures?.ipAddress || 'Pending'}</span>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-brand-50 border border-brand-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <p className="font-bold text-brand-950">Candidate Acceptance Portal Link</p>
              <p className="font-mono text-[11px] text-brand-700 break-all">{portalUrl}</p>
            </div>
            <a
              href={portalUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => hrmStore.ensureOnboardingCasePersisted(activeCase)}
              className="px-4 py-2 rounded-xl bg-brand-600 text-white font-bold hover:bg-brand-700"
            >
              Open Candidate Acceptance Portal &rarr;
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 5. FINAL JOINING CONFIRMATION PAGE
// ============================================================================
export function JoiningConfirmationPage() {
  const { cases, activeCase, selectedCaseId, setSelectedCaseId, currentUser } = useSelectedOnboardingCase();
  const [toast, setToast] = useState(null);

  const handleConfirmJoining = () => {
    if (!activeCase) return;
    try {
      const res = hrmStore.completeOnboardingAndCreateEmployee(activeCase.id, currentUser?.name || 'HR Admin', currentUser?.id || 'HR');
      setToast({ msg: `Joining confirmed! Employee ${res.employee.name} (${res.employee.employeeId || res.employee.id}) activated.`, type: 'success' });
    } catch (err) {
      setToast({ msg: err.message, type: 'error' });
    }
    setTimeout(() => setToast(null), 4000);
  };

  const isConfirmed = activeCase && (activeCase.status === 'Joining Confirmed' || activeCase.status === 'Onboarding Completed' || Boolean(activeCase.createdEmployeeId));

  return (
    <div className="space-y-5 animate-fade-in">
      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-xl border text-xs font-semibold ${
          toast.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          {toast.msg}
        </div>
      )}

      <CaseHeaderSelector
        title="Final Joining Confirmation & Activation"
        subtitle="Idempotently create permanent Employee Profile, Payroll structure, Leave Policy, Attendance access, and Employee Portal activation."
        cases={cases}
        selectedCaseId={selectedCaseId}
        setSelectedCaseId={setSelectedCaseId}
        activeCase={activeCase}
      />

      {activeCase && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-bold text-slate-700 block">1. Registration & CTC</span>
              <span className="text-emerald-700 font-semibold">{activeCase.employment?.designation} ({activeCase.employment?.department})</span>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-bold text-slate-700 block">2. Documents Verified</span>
              <span className="text-slate-600">{Object.values(activeCase.documents || {}).filter(d => d.verified).length} approved</span>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-bold text-slate-700 block">3. Appointment Letter</span>
              <span className="text-slate-600">{activeCase.appointmentLetter?.approved ? 'Approved' : 'Pending Approval'}</span>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-bold text-slate-700 block">4. Employee Acceptance</span>
              <span className="text-slate-600">{activeCase.signatures?.decision || activeCase.status}</span>
            </div>
          </div>

          {isConfirmed && activeCase.activation ? (
            <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1.5">
              <h3 className="text-sm font-bold text-emerald-900 flex items-center gap-2">
                <Award className="w-4 h-4" /> Employee Account Activated
              </h3>
              <div><strong>Employee ID:</strong> {activeCase.activation.employeeId}</div>
              <div><strong>Work Email:</strong> {activeCase.activation.workEmail}</div>
              <div><strong>Leave Policy:</strong> {activeCase.activation.leavePolicyAssigned}</div>
              <div><strong>Instructions:</strong> {activeCase.activation.instructions}</div>
            </div>
          ) : (
            <div className="flex justify-end">
              <button
                onClick={handleConfirmJoining}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm flex items-center gap-2"
              >
                <UserCheck className="w-4 h-4" />
                <span>Confirm Joining & Activate Employee Account</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 6. ONBOARDING HISTORY & AUDIT PAGE
// ============================================================================
export function OnboardingHistoryPage() {
  const { storeData, currentUser } = useAuth();
  const cases = storeData?.onboardingCases || [];
  const auditLogs = (storeData?.auditLogs || []).filter(l => l.module === 'Onboarding').slice(0, 20);

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="bg-slate-900 text-white rounded-2xl p-5 sm:p-6 shadow-md border border-slate-800">
        <h1 className="text-xl sm:text-2xl font-black">Onboarding History & Audit Trail</h1>
        <p className="text-xs text-slate-300 mt-1">
          Complete lifecycle history, status transitions, and immutable audit logs for all Prashanth Enterprises onboarding cases.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
              <tr>
                <th className="py-3 px-4">Candidate</th>
                <th className="py-3 px-4">Department & Hub</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Update Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cases.map(c => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-slate-900">{c.personal?.fullName || c.candidateInfo?.name}</td>
                  <td className="py-3 px-4 text-slate-600">{c.employment?.department} • {c.employment?.branch}</td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getOnboardingStatusStyle(c.status)}`}>
                      {c.status}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <select
                      value={c.status}
                      onChange={(e) => hrmStore.updateOnboardingStatus(c.id, e.target.value, 'Updated from History', currentUser?.name, currentUser?.id)}
                      className="px-2 py-1 border border-slate-300 rounded-lg text-[11px] font-semibold bg-white"
                    >
                      {ONBOARDING_STATUSES.map(st => <option key={st} value={st}>{st}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
          <History className="w-4 h-4 text-brand-600" /> Onboarding Audit Logs
        </h3>
        <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
          {auditLogs.length === 0 ? (
            <p className="text-slate-400">No onboarding audit events recorded yet.</p>
          ) : (
            auditLogs.map((log, i) => (
              <div key={log.id || i} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-800">{log.action}</span>
                  <span className="text-slate-500 ml-2">{log.details}</span>
                </div>
                <span className="text-[10px] text-slate-400 shrink-0">{log.actorName}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
