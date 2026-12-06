import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Briefcase,
  Users,
  UserCheck,
  Plus,
  Search,
  MapPin,
  Building2,
  Calendar,
  Clock,
  Star,
  ArrowRight,
  X,
  CheckCircle2,
  XCircle,
  Video,
  UserPlus,
  IndianRupee,
  ClipboardList,
  Sparkles,
  Mail,
  Phone
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AccessRestricted } from '../../components/common/AccessRestricted';
import OnboardingTrackingDashboard from './OnboardingTrackingDashboard';

const PIPELINE_STAGES = [
  'Applied',
  'Screening',
  'Technical Round',
  'HR Round',
  'Selected',
  'Rejected',
];

function normalizeStage(stage) {
  const s = String(stage || 'Applied').trim().toLowerCase();
  if (s === 'applied') return 'Applied';
  if (s === 'screening') return 'Screening';
  if (s.includes('technical')) return 'Technical Round';
  if (s.includes('hr')) return 'HR Round';
  if (s === 'selected' || s.includes('offer') || s === 'hired') return 'Selected';
  if (s === 'rejected') return 'Rejected';
  return 'Applied';
}

function normalizeBranch(val) {
  const s = String(val || '').trim().toLowerCase();
  if (!s) return '';
  if (s.includes('hyd') || s.includes('pe-hyd')) return 'hyderabad';
  if (s.includes('che') || s.includes('maa') || s.includes('pe-che')) return 'chennai';
  if (s.includes('mum') || s.includes('bom') || s.includes('pe-mum')) return 'mumbai';
  return s.replace(/\s+hub$/i, '').trim();
}

function formatBranchName(val) {
  const norm = normalizeBranch(val);
  if (norm === 'hyderabad') return 'Hyderabad';
  if (norm === 'chennai') return 'Chennai';
  if (norm === 'mumbai') return 'Mumbai';
  return val || 'Hyderabad';
}

const STAGE_BADGE_COLORS = {
  Applied: 'bg-slate-100 text-slate-700 border-slate-200',
  Screening: 'bg-sky-50 text-sky-700 border-sky-200',
  'Technical Round': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'HR Round': 'bg-amber-50 text-amber-700 border-amber-200',
  Selected: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
};

const JOB_STATUS_COLORS = {
  Open: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'On Hold': 'bg-amber-50 text-amber-700 border-amber-200',
  Closed: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function HiringOnboardingHub({ defaultTab = 'openings' }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { storeData, hrmStore, currentUser, permissions } = useAuth();

  const recPerm = permissions?.getPermission
    ? permissions.getPermission(currentUser, 'recruitment')
    : (permissions?.roleRow?.rec || 'None');
  const isHrAdminOrGlobal = permissions?.isGlobalAdmin || recPerm === 'Full' || recPerm === 'Branch';
  const isBranchHrOnly = !permissions?.isGlobalAdmin && recPerm === 'Branch';
  const userBranchNorm = normalizeBranch(currentUser?.branch || 'Hyderabad') || 'hyderabad';
  const userBranchLabel = formatBranchName(userBranchNorm);

  const tabParam = searchParams.get('tab');
  const resolvedInitialTab =
    tabParam && ['openings', 'interviews', 'onboarding'].includes(tabParam)
      ? tabParam
      : defaultTab;

  const [activeTab, setActiveTab] = useState(resolvedInitialTab);
  const [branchFilter, setBranchFilter] = useState(isBranchHrOnly ? userBranchNorm : 'ALL');
  const [toast, setToast] = useState(null);

  // Sync URL ?tab= changes
  useEffect(() => {
    if (tabParam && ['openings', 'interviews', 'onboarding'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const handleTabChange = (nextTab) => {
    setActiveTab(nextTab);
    setSearchParams({ tab: nextTab }, { replace: true });
  };

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3800);
  };

  // --- Tab 1 State: Job Openings ---
  const [jobSearch, setJobSearch] = useState('');
  const [jobStatusFilter, setJobStatusFilter] = useState('ALL');
  const [showCreateJobModal, setShowCreateJobModal] = useState(false);
  const [newJob, setNewJob] = useState({
    title: '',
    department: 'Information Technology',
    branch: isBranchHrOnly ? userBranchLabel : 'Hyderabad',
    type: 'Full-Time',
    vacancies: 1,
    experience: '3-5 Years',
    salaryRange: '₹8,00,000 - ₹14,00,000',
    hiringManager: currentUser?.name || 'Prashanth Reddy',
    status: 'Open',
  });

  // --- Add Candidate Modal (triggered from Job card or Interview tab) ---
  const [showAddCandidateModal, setShowAddCandidateModal] = useState(false);
  const [newCandidate, setNewCandidate] = useState({
    jobId: '',
    name: '',
    email: '',
    phone: '',
    experience: '3-5 Years',
    branch: isBranchHrOnly ? userBranchLabel : 'Hyderabad',
    stage: 'Applied',
  });

  // --- Tab 2 State: Interview Tracking ---
  const [stageFilter, setStageFilter] = useState('ALL');
  const [candSearch, setCandSearch] = useState('');
  const [interviewModalCandidate, setInterviewModalCandidate] = useState(null);
  const [interviewForm, setInterviewForm] = useState({
    roundName: 'Technical Round',
    interviewerName: '',
    dateTime: '',
    mode: 'Online',
    feedbackNotes: '',
    rating: 4,
  });

  if (!isHrAdminOrGlobal) {
    return (
      <AccessRestricted
        moduleName="Hiring & Onboarding Hub"
        returnPath="/home"
      />
    );
  }

  const effectiveBranchFilter = isBranchHrOnly ? userBranchNorm : branchFilter;

  const allJobs = useMemo(() => {
    const raw = Array.isArray(storeData?.recruitmentJobs) ? storeData.recruitmentJobs : [];
    return raw.filter((j) => {
      if (effectiveBranchFilter === 'ALL') return true;
      return normalizeBranch(j.branch) === effectiveBranchFilter;
    });
  }, [storeData?.recruitmentJobs, effectiveBranchFilter]);

  const allCandidates = useMemo(() => {
    const raw = Array.isArray(storeData?.candidates) ? storeData.candidates : [];
    const jobMap = new Map((storeData?.recruitmentJobs || []).map((j) => [j.id, j]));
    return raw
      .map((c) => {
        const linkedJob = jobMap.get(c.jobId);
        return {
          ...c,
          branch: c.branch || linkedJob?.branch || 'Hyderabad',
          jobTitle: c.jobTitle || linkedJob?.title || 'General Opening',
          normalizedStage: normalizeStage(c.stage),
        };
      })
      .filter((c) => {
        if (effectiveBranchFilter === 'ALL') return true;
        return normalizeBranch(c.branch) === effectiveBranchFilter;
      });
  }, [storeData?.candidates, storeData?.recruitmentJobs, effectiveBranchFilter]);

  // Dynamic applicant count per job
  const applicantCountByJob = useMemo(() => {
    const map = {};
    allCandidates.forEach((c) => {
      if (c.jobId) {
        map[c.jobId] = (map[c.jobId] || 0) + 1;
      }
    });
    return map;
  }, [allCandidates]);

  const filteredJobs = useMemo(() => {
    const q = jobSearch.trim().toLowerCase();
    return allJobs.filter((j) => {
      const displayStatus = j.status === 'Active' ? 'Open' : j.status;
      if (jobStatusFilter !== 'ALL' && displayStatus !== jobStatusFilter) return false;
      if (!q) return true;
      return (
        String(j.title || '').toLowerCase().includes(q) ||
        String(j.department || '').toLowerCase().includes(q) ||
        String(j.hiringManager || '').toLowerCase().includes(q)
      );
    });
  }, [allJobs, jobSearch, jobStatusFilter]);

  const filteredCandidates = useMemo(() => {
    const q = candSearch.trim().toLowerCase();
    return allCandidates.filter((c) => {
      if (stageFilter !== 'ALL' && c.normalizedStage !== stageFilter) return false;
      if (!q) return true;
      return (
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.email || '').toLowerCase().includes(q) ||
        String(c.jobTitle || '').toLowerCase().includes(q) ||
        String(c.id || '').toLowerCase().includes(q)
      );
    });
  }, [allCandidates, stageFilter, candSearch]);

  const stageCounts = useMemo(() => {
    const counts = { ALL: allCandidates.length };
    PIPELINE_STAGES.forEach((s) => { counts[s] = 0; });
    allCandidates.forEach((c) => {
      counts[c.normalizedStage] = (counts[c.normalizedStage] || 0) + 1;
    });
    return counts;
  }, [allCandidates]);

  // Handlers
  const handleCreateJob = (e) => {
    e.preventDefault();
    if (!newJob.title.trim()) {
      showToast('Please enter a Job Title.', 'error');
      return;
    }
    try {
      hrmStore.addJobOpening({
        ...newJob,
        branch: isBranchHrOnly ? userBranchLabel : newJob.branch,
      });
      showToast(`Created position "${newJob.title}" in ${isBranchHrOnly ? userBranchLabel : newJob.branch}.`);
      setShowCreateJobModal(false);
      setNewJob({
        title: '',
        department: 'Information Technology',
        branch: isBranchHrOnly ? userBranchLabel : 'Hyderabad',
        type: 'Full-Time',
        vacancies: 1,
        experience: '3-5 Years',
        salaryRange: '₹8,00,000 - ₹14,00,000',
        hiringManager: currentUser?.name || 'Prashanth Reddy',
        status: 'Open',
      });
    } catch (err) {
      showToast(err.message || 'Failed to create job opening', 'error');
    }
  };

  const openAddCandidateForJob = (job = null) => {
    setNewCandidate({
      jobId: job?.id || allJobs[0]?.id || '',
      name: '',
      email: '',
      phone: '',
      experience: '3-5 Years',
      branch: isBranchHrOnly ? userBranchLabel : (job?.branch || 'Hyderabad'),
      stage: 'Applied',
    });
    setShowAddCandidateModal(true);
  };

  const handleAddCandidateSubmit = (e) => {
    e.preventDefault();
    if (!newCandidate.name.trim()) {
      showToast('Candidate name is required.', 'error');
      return;
    }
    try {
      const linkedJob = allJobs.find((j) => j.id === newCandidate.jobId);
      hrmStore.addCandidate({
        ...newCandidate,
        jobTitle: linkedJob?.title || 'General Opening',
        branch: isBranchHrOnly ? userBranchLabel : (linkedJob?.branch || newCandidate.branch),
      }, currentUser?.name || 'HR Admin');
      showToast(`Added ${newCandidate.name} to Interview Tracking.`);
      setShowAddCandidateModal(false);
      handleTabChange('interviews');
    } catch (err) {
      showToast(err.message || 'Failed to add candidate', 'error');
    }
  };

  const handleAdvanceStage = (candidate, nextStage) => {
    try {
      hrmStore.updateCandidateStage(candidate.id, nextStage, currentUser?.name || 'HR Admin');
      showToast(`${candidate.name} moved to ${nextStage}.`);
    } catch (err) {
      showToast(err.message || 'Failed to update stage', 'error');
    }
  };

  const openInterviewModal = (candidate) => {
    const latest = candidate.latestInterview || {};
    setInterviewModalCandidate(candidate);
    setInterviewForm({
      roundName: latest.roundName || (candidate.normalizedStage === 'Applied' ? 'Screening' : candidate.normalizedStage),
      interviewerName: latest.interviewerName || '',
      dateTime: latest.dateTime || '',
      mode: latest.mode || 'Online',
      feedbackNotes: latest.feedbackNotes || '',
      rating: latest.rating || candidate.rating || 4,
    });
  };

  const handleSaveInterview = (e) => {
    e.preventDefault();
    if (!interviewModalCandidate) return;
    try {
      hrmStore.scheduleOrUpdateInterview(
        interviewModalCandidate.id,
        interviewForm,
        currentUser?.name || 'HR Admin'
      );
      showToast(`Saved interview details for ${interviewModalCandidate.name}.`);
      setInterviewModalCandidate(null);
    } catch (err) {
      showToast(err.message || 'Failed to save interview', 'error');
    }
  };

  const handleMoveToOnboarding = (candidate) => {
    try {
      const obCase = hrmStore.moveCandidateToOnboarding(
        candidate.id,
        currentUser?.name || 'HR Admin',
        currentUser?.id || 'HR'
      );
      showToast(`${candidate.name} moved to Onboarding (${obCase.id})! Switched to Candidate Onboarding.`);
      handleTabChange('onboarding');
    } catch (err) {
      showToast(err.message || 'Failed to move to onboarding', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-xl px-4 py-3 text-xs font-semibold shadow-lg border ${
            toast.type === 'error'
              ? 'bg-rose-600 text-white border-rose-700'
              : 'bg-slate-900 text-white border-slate-800'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Hub Header & Top 3 Navigation Tabs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
              <Briefcase className="h-5 w-5 text-brand-600" />
              <span>Hiring &amp; Onboarding Hub</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              End-to-end recruitment requisitions, interview pipeline tracking, and candidate onboarding synced with Firestore.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isBranchHrOnly ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 border border-brand-200 px-3 py-1.5 text-xs font-semibold text-brand-700">
                <MapPin className="h-3.5 w-3.5" />
                <span>{userBranchLabel} Hub Scope</span>
              </span>
            ) : (
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-brand-600" />
                <select
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs font-semibold text-slate-700 outline-none focus:border-brand-500"
                >
                  <option value="ALL">All 3 Hubs (Company-Wide)</option>
                  <option value="hyderabad">Hyderabad Hub</option>
                  <option value="chennai">Chennai Hub</option>
                  <option value="mumbai">Mumbai Hub</option>
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Clean Horizontal 3-Tab Navigation Bar */}
        <div className="mt-5 flex border-b border-slate-200 gap-2 overflow-x-auto">
          {[
            { id: 'openings', label: '1. Job Openings', count: allJobs.length, icon: Briefcase },
            { id: 'interviews', label: '2. Interview Tracking', count: allCandidates.length, icon: ClipboardList },
            { id: 'onboarding', label: '3. Candidate Onboarding', count: (storeData?.onboardingCases || []).length, icon: UserCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition ${
                  isActive
                    ? 'border-brand-600 text-brand-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    isActive ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: JOB OPENINGS (HIRING REQUISITIONS) */}
      {activeTab === 'openings' && (
        <div className="space-y-4 animate-fade-in">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-1 flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search positions by title, department, or hiring manager..."
                  value={jobSearch}
                  onChange={(e) => setJobSearch(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs outline-none focus:border-brand-500 focus:bg-white"
                />
              </div>
              <select
                value={jobStatusFilter}
                onChange={(e) => setJobStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-brand-500"
              >
                <option value="ALL">All Statuses</option>
                <option value="Open">Open</option>
                <option value="On Hold">On Hold</option>
                <option value="Closed">Closed</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setShowCreateJobModal(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 hover:bg-brand-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Create New Position</span>
            </button>
          </div>

          {filteredJobs.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
              No job openings found for this branch or filter. Click <strong>+ Create New Position</strong> to post a requisition.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredJobs.map((job) => {
                const displayStatus = job.status === 'Active' ? 'Open' : (job.status || 'Open');
                const liveApplicants = Math.max(Number(job.applicantsCount || 0), applicantCountByJob[job.id] || 0);
                return (
                  <div
                    key={job.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-brand-200 transition flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-mono font-semibold text-slate-600">
                          {job.id}
                        </span>
                        <select
                          value={displayStatus}
                          onChange={(e) => {
                            hrmStore.updateJobOpening(job.id, { status: e.target.value }, currentUser?.name || 'HR Admin');
                            showToast(`Updated ${job.title} status to ${e.target.value}`);
                          }}
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold outline-none ${
                            JOB_STATUS_COLORS[displayStatus] || JOB_STATUS_COLORS.Open
                          }`}
                        >
                          <option value="Open">Open</option>
                          <option value="On Hold">On Hold</option>
                          <option value="Closed">Closed</option>
                        </select>
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{job.title}</h3>
                        <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                          <Building2 className="h-3.5 w-3.5 text-slate-400" />
                          <span>{job.department}</span>
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-600">
                        <p className="flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-brand-500" />
                          <span>{formatBranchName(job.branch)} Hub</span>
                        </p>
                        <p className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          <span>{job.type || 'Full-Time'}</span>
                        </p>
                        <p>Exp: <strong>{job.experience || '3-5 Years'}</strong></p>
                        <p>Vacancies: <strong>{job.vacancies || 1}</strong></p>
                      </div>

                      {job.salaryRange && (
                        <p className="text-[11px] text-slate-700 flex items-center gap-1 font-medium">
                          <IndianRupee className="h-3.5 w-3.5 text-emerald-600" />
                          <span>{job.salaryRange}</span>
                        </p>
                      )}
                      {job.hiringManager && (
                        <p className="text-[11px] text-slate-500">
                          Hiring Manager: <strong className="text-slate-700">{job.hiringManager}</strong>
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                        <Users className="h-3.5 w-3.5 text-brand-600" />
                        <span>{liveApplicants} Applicants</span>
                      </span>

                      <button
                        type="button"
                        onClick={() => openAddCandidateForJob(job)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-brand-50 hover:bg-brand-100 border border-brand-200 px-3 py-1.5 text-[11px] font-semibold text-brand-700 transition"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>+ Add Candidate</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INTERVIEW TRACKING (APPLICANT PIPELINE) */}
      {activeTab === 'interviews' && (
        <div className="space-y-4 animate-fade-in">
          {/* Stage Filter Pills & Search */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search candidates by name, email, ID, or job role..."
                  value={candSearch}
                  onChange={(e) => setCandSearch(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs outline-none focus:border-brand-500 focus:bg-white"
                />
              </div>
              <button
                type="button"
                onClick={() => openAddCandidateForJob(null)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition shrink-0"
              >
                <UserPlus className="h-4 w-4" />
                <span>Add Candidate</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {['ALL', ...PIPELINE_STAGES].map((stage) => (
                <button
                  key={stage}
                  type="button"
                  onClick={() => setStageFilter(stage)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold border transition ${
                    stageFilter === stage
                      ? 'bg-brand-600 text-white border-brand-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {stage === 'ALL' ? 'All Stages' : stage} ({stageCounts[stage] || 0})
                </button>
              ))}
            </div>
          </div>

          {filteredCandidates.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
              No candidates match the selected stage or search filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCandidates.map((cand) => {
                const stageIdx = PIPELINE_STAGES.indexOf(cand.normalizedStage);
                const nextAdvanceStage =
                  stageIdx >= 0 && stageIdx < PIPELINE_STAGES.indexOf('Selected')
                    ? PIPELINE_STAGES[stageIdx + 1]
                    : null;
                const latest = cand.latestInterview;

                return (
                  <div
                    key={cand.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs hover:border-brand-200 transition"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900">{cand.name}</h3>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-600">
                            {cand.id}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              STAGE_BADGE_COLORS[cand.normalizedStage] || STAGE_BADGE_COLORS.Applied
                            }`}
                          >
                            {cand.normalizedStage}
                          </span>
                          {cand.rating > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                              <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                              <span>{cand.rating}/5</span>
                            </span>
                          )}
                        </div>

                        <p className="text-xs font-medium text-slate-700">
                          {cand.jobTitle} • {formatBranchName(cand.branch)} Hub • Exp: {cand.experience || 'N/A'}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                          {cand.email && (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="h-3 w-3" /> {cand.email}
                            </span>
                          )}
                          {cand.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3" /> {cand.phone}
                            </span>
                          )}
                        </div>

                        {latest && (
                          <div className="mt-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-700 space-y-0.5">
                            <p className="font-semibold">
                              Latest Interview: {latest.roundName} ({latest.mode})
                              {latest.interviewerName ? ` • Interviewer: ${latest.interviewerName}` : ''}
                              {latest.dateTime ? ` • ${latest.dateTime.replace('T', ' ')}` : ''}
                            </p>
                            {latest.feedbackNotes && (
                              <p className="text-slate-600">Feedback: {latest.feedbackNotes}</p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Candidate Actions */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openInterviewModal(cand)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition"
                        >
                          <Calendar className="h-3.5 w-3.5 text-brand-600" />
                          <span>{latest ? 'Update Interview' : 'Schedule Interview'}</span>
                        </button>

                        {nextAdvanceStage && (
                          <button
                            type="button"
                            onClick={() => handleAdvanceStage(cand, nextAdvanceStage)}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition"
                          >
                            <span>Advance → {nextAdvanceStage}</span>
                          </button>
                        )}

                        {cand.normalizedStage !== 'Selected' && cand.normalizedStage !== 'Rejected' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleAdvanceStage(cand, 'Selected')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Select</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAdvanceStage(cand, 'Rejected')}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 transition"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}

                        {cand.normalizedStage === 'Selected' && (
                          <button
                            type="button"
                            onClick={() => handleMoveToOnboarding(cand)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>{cand.movedToOnboarding ? 'Open in Onboarding →' : 'Move to Onboarding →'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CANDIDATE ONBOARDING (EXISTING DASHBOARD — 100% INTACT) */}
      {activeTab === 'onboarding' && (
        <div className="animate-fade-in">
          <OnboardingTrackingDashboard />
        </div>
      )}

      {/* MODAL: CREATE NEW POSITION */}
      {showCreateJobModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 className="text-sm font-bold text-slate-900">Create New Hiring Position</h3>
              <button
                type="button"
                onClick={() => setShowCreateJobModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateJob} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Job Title *</label>
                <input
                  type="text"
                  required
                  value={newJob.title}
                  onChange={(e) => setNewJob({ ...newJob, title: e.target.value })}
                  placeholder="e.g., Senior React Developer"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Department</label>
                  <input
                    type="text"
                    value={newJob.department}
                    onChange={(e) => setNewJob({ ...newJob, department: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Branch / Hub</label>
                  <select
                    value={isBranchHrOnly ? userBranchLabel : newJob.branch}
                    disabled={isBranchHrOnly}
                    onChange={(e) => setNewJob({ ...newJob, branch: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500 disabled:bg-slate-100"
                  >
                    <option value="Hyderabad">Hyderabad</option>
                    <option value="Chennai">Chennai</option>
                    <option value="Mumbai">Mumbai</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Employment Type</label>
                  <select
                    value={newJob.type}
                    onChange={(e) => setNewJob({ ...newJob, type: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                  >
                    <option value="Full-Time">Full-Time</option>
                    <option value="Contract">Contract</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vacancies</label>
                  <input
                    type="number"
                    min="1"
                    value={newJob.vacancies}
                    onChange={(e) => setNewJob({ ...newJob, vacancies: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={newJob.status}
                    onChange={(e) => setNewJob({ ...newJob, status: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                  >
                    <option value="Open">Open</option>
                    <option value="On Hold">On Hold</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Experience Required</label>
                  <input
                    type="text"
                    value={newJob.experience}
                    onChange={(e) => setNewJob({ ...newJob, experience: e.target.value })}
                    placeholder="e.g., 3-5 Years"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Salary Range (₹)</label>
                  <input
                    type="text"
                    value={newJob.salaryRange}
                    onChange={(e) => setNewJob({ ...newJob, salaryRange: e.target.value })}
                    placeholder="e.g., ₹8,00,000 - ₹14,00,000"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Hiring Manager</label>
                <input
                  type="text"
                  value={newJob.hiringManager}
                  onChange={(e) => setNewJob({ ...newJob, hiringManager: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateJobModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-brand-600 hover:bg-brand-700 px-4 py-2 font-semibold text-white"
                >
                  Publish Position
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD CANDIDATE */}
      {showAddCandidateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 className="text-sm font-bold text-slate-900">Add Candidate to Pipeline</h3>
              <button
                type="button"
                onClick={() => setShowAddCandidateModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddCandidateSubmit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Job Position</label>
                <select
                  value={newCandidate.jobId}
                  onChange={(e) => setNewCandidate({ ...newCandidate, jobId: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                >
                  {allJobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.title} ({formatBranchName(j.branch)})
                    </option>
                  ))}
                  {allJobs.length === 0 && <option value="">General Application</option>}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={newCandidate.name}
                  onChange={(e) => setNewCandidate({ ...newCandidate, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={newCandidate.email}
                    onChange={(e) => setNewCandidate({ ...newCandidate, email: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={newCandidate.phone}
                    onChange={(e) => setNewCandidate({ ...newCandidate, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Experience</label>
                  <input
                    type="text"
                    value={newCandidate.experience}
                    onChange={(e) => setNewCandidate({ ...newCandidate, experience: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Initial Stage</label>
                  <select
                    value={newCandidate.stage}
                    onChange={(e) => setNewCandidate({ ...newCandidate, stage: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                  >
                    {PIPELINE_STAGES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddCandidateModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-brand-600 hover:bg-brand-700 px-4 py-2 font-semibold text-white"
                >
                  Save Candidate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SCHEDULE / UPDATE INTERVIEW */}
      {interviewModalCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Schedule / Update Interview</h3>
                <p className="text-[11px] text-slate-500">{interviewModalCandidate.name} • {interviewModalCandidate.jobTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setInterviewModalCandidate(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveInterview} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Round Name</label>
                  <select
                    value={interviewForm.roundName}
                    onChange={(e) => setInterviewForm({ ...interviewForm, roundName: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                  >
                    <option value="Screening">Screening</option>
                    <option value="Technical Round">Technical Round</option>
                    <option value="HR Round">HR Round</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Interviewer Name</label>
                  <input
                    type="text"
                    required
                    value={interviewForm.interviewerName}
                    onChange={(e) => setInterviewForm({ ...interviewForm, interviewerName: e.target.value })}
                    placeholder="e.g., Rajesh Kannan"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Date &amp; Time</label>
                  <input
                    type="datetime-local"
                    value={interviewForm.dateTime}
                    onChange={(e) => setInterviewForm({ ...interviewForm, dateTime: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mode</label>
                  <select
                    value={interviewForm.mode}
                    onChange={(e) => setInterviewForm({ ...interviewForm, mode: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                  >
                    <option value="Online">Online</option>
                    <option value="In-Person">In-Person</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Rating (1 to 5)</label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setInterviewForm({ ...interviewForm, rating: r })}
                      className={`rounded-lg border px-3 py-1.5 font-bold flex items-center gap-1 ${
                        Number(interviewForm.rating) === r
                          ? 'bg-amber-50 border-amber-400 text-amber-700'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${Number(interviewForm.rating) >= r ? 'fill-amber-500 text-amber-500' : ''}`} />
                      <span>{r}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Feedback Notes</label>
                <textarea
                  rows={3}
                  value={interviewForm.feedbackNotes}
                  onChange={(e) => setInterviewForm({ ...interviewForm, feedbackNotes: e.target.value })}
                  placeholder="Technical strengths, communication, recommendation..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none focus:border-brand-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setInterviewModalCandidate(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-brand-600 hover:bg-brand-700 px-4 py-2 font-semibold text-white"
                >
                  Save Interview
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default HiringOnboardingHub;
