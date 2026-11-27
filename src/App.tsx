/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { GraduationCap } from 'lucide-react';
import type {
  CampusState,
  DriveSyncReport,
  EventCategory,
  ExamSurvivalQuestion,
  GpaPlanState,
  NavRoute,
  OpportunityCategory,
  ResourceFeedbackEntry,
  ResourceFileType,
  ResourceStatus,
  TimetableDay,
  TimetableSlot,
  UserProfile,
  UserRole,
  VivaProvenance,
} from './types/campus';
import { ApiError, campusApi } from './lib/apiClient';
import { canCreateEvents } from './lib/campusLogic';
import { AuthGateView } from './components/AuthGateView';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { HorizonDrawer } from './components/HorizonDrawer';
import { DashboardView } from './components/DashboardView';
import { AcademicsView } from './components/AcademicsView';
import { GpaPlannerView } from './components/GpaPlannerView';
import { TimetableView } from './components/TimetableView';
import { ResourceHubView, ResourcePreviewModal } from './components/ResourceHubView';
import { UploadResourceView } from './components/UploadResourceView';
import { RequestsView } from './components/RequestsView';
import { ExamSurvivalView } from './components/ExamSurvivalView';
import { LabVivaView } from './components/LabVivaView';
import { EventsView } from './components/EventsView';
import { OpportunitiesView } from './components/OpportunitiesView';
import { NotificationsView } from './components/NotificationsView';
import {
  AdminAnalyticsStructureView,
  AdminDriveView,
  AdminModerationView,
} from './components/AdminGovernanceViews';
import { SettingsView } from './components/SettingsView';

export default function App() {
  const [authChecking, setAuthChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [bootstrapAdminAvailable, setBootstrapAdminAvailable] = useState(false);
  const [passcodeConfigured, setPasscodeConfigured] = useState(false);

  const [state, setState] = useState<CampusState | null>(null);
  const [userAvatars, setUserAvatars] = useState<Record<string, string>>({});
  const [examQuestions, setExamQuestions] = useState<ExamSurvivalQuestion[]>([]);
  const [gpaPlan, setGpaPlan] = useState<GpaPlanState | null>(null);
  const [timetableSlots, setTimetableSlots] = useState<TimetableSlot[]>([]);
  const [latestDriveReport, setLatestDriveReport] = useState<DriveSyncReport | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  // DEV-only visual layout preview — NEVER alters real profile.role or server permissions
  const [devUiPreviewRole, setDevUiPreviewRole] = useState<UserRole | null>(null);

  const [activeRoute, setActiveRoute] = useState<NavRoute>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [horizonOpen, setHorizonOpen] = useState(false);
  const [previewResourceId, setPreviewResourceId] = useState<string | null>(null);
  const [hubInitialFilter, setHubInitialFilter] = useState<{
    subjectId?: string;
    categoryId?: string;
    nonce: number;
  }>({ nonce: 0 });
  const [createEventSignal, setCreateEventSignal] = useState(0);

  const loadWorkspace = useCallback(async () => {
    const ws = await campusApi.getWorkspace();
    setState(ws.state);
    setUserAvatars(ws.userAvatars ?? {});
    setExamQuestions(ws.examSurvivalQuestions);
    setGpaPlan(ws.gpaPlan);
    setTimetableSlots(ws.timetableSlots);
    setLatestDriveReport(ws.latestDriveReport);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const session = await campusApi.getSession();
        if (!active) return;
        setBootstrapAdminAvailable(session.bootstrapAdminAvailable);
        setPasscodeConfigured(session.passcodeConfigured);
        if (session.authenticated && session.user) {
          setAuthenticated(true);
          await loadWorkspace();
        } else {
          setAuthenticated(false);
        }
      } catch {
        if (active) setAuthenticated(false);
      } finally {
        if (active) setAuthChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadWorkspace]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeRoute]);

  const handleAuthenticated = async (
    _user: UserProfile,
    adminBootstrapAvail: boolean
  ) => {
    setBootstrapAdminAvailable(adminBootstrapAvail);
    setDevUiPreviewRole(null);
    setActionBanner(null);
    try {
      await loadWorkspace();
      setAuthenticated(true);
    } catch (err) {
      setAuthenticated(false);
      setActionBanner(
        err instanceof Error ? err.message : 'Unable to load workspace. Please sign in again.'
      );
    }
  };

  const handleLogout = async () => {
    try {
      await campusApi.logout();
    } catch {
      // Clear local UI state even if session already expired
    }
    setAuthenticated(false);
    setState(null);
    setUserAvatars({});
    setGpaPlan(null);
    setTimetableSlots([]);
    setExamQuestions([]);
    setLatestDriveReport(null);
    setDevUiPreviewRole(null);
    setPreviewResourceId(null);
    setActiveRoute('dashboard');
  };

  const runServerAction = async (fn: () => Promise<unknown>) => {
    setActionBanner(null);
    try {
      await fn();
      await loadWorkspace();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAuthenticated(false);
        setState(null);
        return;
      }
      setActionBanner(err instanceof Error ? err.message : 'Action could not be completed.');
      throw err;
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-slate-700">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-blue-700 text-white">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <div className="font-display text-sm font-semibold text-slate-900">
              Campus Companion
            </div>
            <div className="text-xs text-slate-500">Verifying NHCE account session…</div>
          </div>
        </div>
      </div>
    );
  }

  if (!authenticated || !state || !gpaPlan) {
    return <AuthGateView onAuthenticated={handleAuthenticated} />;
  }

  // Visual-only preview state when DEV preview is toggled (never sent to server)
  const displayState: CampusState = devUiPreviewRole
    ? { ...state, profile: { ...state.profile, role: devUiPreviewRole } }
    : state;

  const handleOpenResource = (resourceId: string) => {
    setPreviewResourceId(resourceId);
    void campusApi
      .recordResourceView(resourceId)
      .then(() => loadWorkspace())
      .catch(() => {});
  };

  const handleToggleResourceBookmark = (resourceId: string) => {
    void runServerAction(() => campusApi.toggleResourceBookmark(resourceId)).catch(() => {});
  };

  const handleSubmitFeedback = (
    resourceId: string,
    type: ResourceFeedbackEntry['type'],
    note: string
  ) => {
    void runServerAction(() => campusApi.submitResourceFeedback(resourceId, type, note)).catch(
      () => {}
    );
  };

  const handleCreateUpload = (payload: {
    subjectId: string;
    categoryId: string;
    title: string;
    description: string;
    fileName: string;
    fileType: ResourceFileType;
    fileSizeBytes: number;
    sha256Hash: string;
    extractedText: string;
    isExamRelevant: boolean;
    isLabRelevant: boolean;
    duplicateOfResourceId?: string;
  }) => {
    void runServerAction(() => campusApi.uploadResource(payload)).catch(() => {});
  };

  const handleModerateResource = (
    resourceId: string,
    newStatus: ResourceStatus,
    note?: string
  ) => {
    void runServerAction(() =>
      campusApi.moderateResource(resourceId, newStatus, note)
    ).catch(() => {});
  };

  const handleTriggerLiveDriveSync = async (): Promise<DriveSyncReport> => {
    const res = await campusApi.triggerDriveSync();
    await loadWorkspace();
    return res.report;
  };

  const handleCreateExamQuestion = async (payload: {
    subjectId: string;
    branchId: string;
    semesterId: string;
    moduleNumber: number;
    questionType: 'important' | 'pyq' | 'revision';
    question: string;
    guidance: string;
    sourceLabel: string;
    examYear?: string;
  }) => {
    await runServerAction(() => campusApi.createExamQuestion(payload));
  };

  const handleVerifyExamQuestion = async (questionId: string) => {
    await runServerAction(() => campusApi.verifyExamQuestion(questionId));
  };

  const handleSaveGpaPlan = async (plan: GpaPlanState) => {
    await runServerAction(() => campusApi.saveGpaPlan(plan));
  };

  const handleAddTimetableSlot = async (payload: {
    dayOfWeek: TimetableDay;
    startHour: number;
    durationHours: number;
    subjectId: string;
    subjectCode: string;
    subjectName: string;
    slotType: 'Theory' | 'Lab';
    room: string;
    faculty: string;
  }) => {
    const res = await campusApi.addTimetableSlot(payload);
    setTimetableSlots(res.timetableSlots);
  };

  const handleDeleteTimetableSlot = async (slotId: string) => {
    const res = await campusApi.deleteTimetableSlot(slotId);
    setTimetableSlots(res.timetableSlots);
  };

  const handleCreateRequest = (payload: {
    subjectId: string;
    categoryId: string;
    title: string;
    details: string;
  }) => {
    void runServerAction(() => campusApi.createRequest(payload)).catch(() => {});
  };

  const handleCloseRequest = (requestId: string) => {
    void runServerAction(() => campusApi.closeRequest(requestId)).catch(() => {});
  };

  const handleFulfillRequest = (requestId: string, resourceId: string) => {
    void runServerAction(() => campusApi.fulfillRequest(requestId, resourceId)).catch(() => {});
  };

  const handleAddVivaItem = (payload: {
    subjectId: string;
    labTitle: string;
    question: string;
    answer: string;
    provenance: VivaProvenance;
  }) => {
    void runServerAction(() => campusApi.addVivaItem(payload)).catch(() => {});
  };

  const handleVerifyVivaItem = (vivaId: string) => {
    void runServerAction(() => campusApi.verifyVivaItem(vivaId)).catch(() => {});
  };

  const handleRegisterEvent = async (
    eventId: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      await campusApi.registerEvent(eventId);
      await loadWorkspace();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Unable to register.' };
    }
  };

  const handleCancelRegistration = async (eventId: string, registrationId: string) => {
    await runServerAction(() => campusApi.cancelEventRegistration(eventId, registrationId));
  };

  const handleFetchQrPass = async (
    eventId: string
  ): Promise<{ ok: boolean; token?: string; error?: string }> => {
    try {
      const res = await campusApi.fetchQrPass(eventId);
      return { ok: true, token: res.token };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Could not fetch QR pass.',
      };
    }
  };

  const handleVerifyCheckIn = async (
    eventId: string,
    token: string
  ): Promise<{
    ok: boolean;
    registrationId?: string;
    certificateCode?: string;
    error?: string;
  }> => {
    try {
      const res = await campusApi.verifyCheckIn(eventId, token);
      await loadWorkspace();
      return {
        ok: true,
        registrationId: res.registrationId,
        certificateCode: res.certificateCode,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Check-in verification failed.',
      };
    }
  };

  const handleCreateEvent = async (payload: {
    title: string;
    organizer: string;
    category: EventCategory;
    venue: string;
    startsAt: string;
    endsAt: string;
    registrationDeadline: string;
    capacity: number;
    description: string;
  }) => {
    await runServerAction(() => campusApi.createEvent(payload));
  };

  const handleToggleOpportunityBookmark = (opportunityId: string) => {
    void runServerAction(() => campusApi.toggleOpportunityBookmark(opportunityId)).catch(
      () => {}
    );
  };

  const handleSubmitOpportunity = (payload: {
    title: string;
    organization: string;
    category: OpportunityCategory;
    deadline: string;
    location: string;
    stipendOrAward: string;
    applyUrl: string;
    description: string;
  }) => {
    void runServerAction(() => campusApi.createOpportunity(payload)).catch(() => {});
  };

  const handleAddSubject = (payload: {
    academicYearId: string;
    branchId: string;
    schemeId: string;
    semesterId: string;
    code: string;
    name: string;
    credits: number;
  }) => {
    void runServerAction(() => campusApi.addSubject(payload)).catch(() => {});
  };

  const handleToggleSubjectActive = (subjectId: string) => {
    void runServerAction(() => campusApi.toggleSubjectActive(subjectId)).catch(() => {});
  };

  const handleUpdateProfile = async (
    patch: Partial<Omit<UserProfile, 'role' | 'collegeId'>>
  ) => {
    await runServerAction(() => campusApi.updateProfile(patch));
  };

  const handleUploadAvatar = async (dataUrl: string) => {
    await campusApi.uploadProfileAvatar(dataUrl);
    await loadWorkspace();
  };

  const handleRemoveAvatar = async () => {
    await campusApi.removeProfileAvatar();
    await loadWorkspace();
  };

  const handleBootstrapAdmin = async (passcode?: string) => {
    const res = await campusApi.bootstrapAdmin(passcode);
    setBootstrapAdminAvailable(res.bootstrapAdminAvailable);
    setDevUiPreviewRole(null);
    await loadWorkspace();
  };

  const handleExportJson = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            state,
            examQuestions,
            gpaPlan,
            timetableSlots,
            latestDriveReport,
          },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campus-companion-${state.college.code.toLowerCase()}-backup.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const unreadNotificationsCount = state.notifications.filter(
    (n) => n.userId === state.profile.id && !n.read
  ).length;

  const pendingModerationCount = state.resources.filter(
    (r) =>
      r.status === 'pending_review' ||
      r.status === 'ai_reviewed' ||
      r.status === 'needs_correction'
  ).length;

  const previewResource =
    state.resources.find((r) => r.id === previewResourceId) ?? null;

  const handlePrimaryTopBarAction = () => {
    if (activeRoute === 'events' && canCreateEvents(state.profile.role)) {
      setCreateEventSignal((n) => n + 1);
    } else {
      setActiveRoute('upload');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <Sidebar
        activeRoute={activeRoute}
        onNavigate={setActiveRoute}
        profile={state.profile}
        devUiPreviewRole={devUiPreviewRole}
        collegeCode={state.college.code}
        unreadNotificationsCount={unreadNotificationsCount}
        pendingModerationCount={pendingModerationCount}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onExportJson={handleExportJson}
        onLogout={handleLogout}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeRoute={activeRoute}
          collegeCode={state.college.code}
          userRole={state.profile.role}
          devUiPreviewRole={devUiPreviewRole}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onOpenHorizon={() => setHorizonOpen(true)}
          onPrimaryAction={handlePrimaryTopBarAction}
        />

        <main
          className={`flex-1 w-full max-w-7xl mx-auto ${
            state.profile.compactDensity ? 'p-4 lg:p-5' : 'p-4 sm:p-6 lg:p-8'
          }`}
        >
          {actionBanner && (
            <div
              role="alert"
              className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800 flex items-center justify-between gap-3"
            >
              <span>{actionBanner}</span>
              <button
                type="button"
                onClick={() => setActionBanner(null)}
                aria-label="Dismiss error alert"
                className="text-rose-700 hover:underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeRoute === 'dashboard' && (
            <DashboardView
              state={displayState}
              onNavigate={setActiveRoute}
              onOpenResource={handleOpenResource}
            />
          )}

          {activeRoute === 'academics' && (
            <AcademicsView
              state={displayState}
              onBrowseSubjectInHub={(subjectId, categoryId) => {
                setHubInitialFilter({
                  subjectId,
                  categoryId,
                  nonce: Date.now(),
                });
                setActiveRoute('hub');
              }}
            />
          )}

          {activeRoute === 'gpa-planner' && (
            <GpaPlannerView
              gpaPlan={gpaPlan}
              compactDensity={state.profile.compactDensity}
              onSavePlan={handleSaveGpaPlan}
            />
          )}

          {activeRoute === 'timetable' && (
            <TimetableView
              subjects={state.subjects}
              slots={timetableSlots}
              onAddSlot={handleAddTimetableSlot}
              onDeleteSlot={handleDeleteTimetableSlot}
            />
          )}

          {activeRoute === 'hub' && (
            <ResourceHubView
              key={hubInitialFilter.nonce}
              state={displayState}
              userAvatars={userAvatars}
              initialSubjectId={hubInitialFilter.subjectId}
              initialCategoryId={hubInitialFilter.categoryId}
              onOpenResource={handleOpenResource}
              onToggleBookmark={handleToggleResourceBookmark}
            />
          )}

          {activeRoute === 'upload' && (
            <UploadResourceView
              state={displayState}
              onCreateUpload={handleCreateUpload}
              onGoToModeration={() => setActiveRoute('admin-moderation')}
            />
          )}

          {activeRoute === 'requests' && (
            <RequestsView
              state={displayState}
              userAvatars={userAvatars}
              onCreateRequest={handleCreateRequest}
              onCloseRequest={handleCloseRequest}
              onFulfillRequest={handleFulfillRequest}
              onOpenResource={handleOpenResource}
            />
          )}

          {activeRoute === 'exam-survival' && (
            <ExamSurvivalView
              state={displayState}
              questions={examQuestions}
              userAvatars={userAvatars}
              onOpenResource={handleOpenResource}
              onToggleBookmark={handleToggleResourceBookmark}
              onCreateQuestion={handleCreateExamQuestion}
              onVerifyQuestion={handleVerifyExamQuestion}
            />
          )}

          {activeRoute === 'lab-viva' && (
            <LabVivaView
              state={displayState}
              onOpenResource={handleOpenResource}
              onAddVivaItem={handleAddVivaItem}
              onVerifyVivaItem={handleVerifyVivaItem}
            />
          )}

          {activeRoute === 'events' && (
            <EventsView
              state={displayState}
              openCreateModalSignal={createEventSignal}
              onRegisterEvent={handleRegisterEvent}
              onCancelRegistration={handleCancelRegistration}
              onFetchQrPass={handleFetchQrPass}
              onVerifyCheckIn={handleVerifyCheckIn}
              onCreateEvent={handleCreateEvent}
            />
          )}

          {activeRoute === 'opportunities' && (
            <OpportunitiesView
              state={displayState}
              onToggleBookmark={handleToggleOpportunityBookmark}
              onSubmitOpportunity={handleSubmitOpportunity}
            />
          )}

          {activeRoute === 'notifications' && (
            <NotificationsView
              state={displayState}
              onMarkRead={(id) => {
                void runServerAction(() => campusApi.markNotificationRead(id)).catch(() => {});
              }}
              onMarkAllRead={() => {
                void runServerAction(() => campusApi.markAllNotificationsRead()).catch(() => {});
              }}
            />
          )}

          {activeRoute === 'admin-moderation' && (
            <AdminModerationView
              state={displayState}
              userAvatars={userAvatars}
              onModerateResource={handleModerateResource}
              onOpenSettings={() => setActiveRoute('settings')}
            />
          )}

          {activeRoute === 'admin-drive' && (
            <AdminDriveView
              state={displayState}
              latestReport={latestDriveReport}
              onTriggerLiveSync={handleTriggerLiveDriveSync}
              onOpenResource={handleOpenResource}
              onOpenSettings={() => setActiveRoute('settings')}
            />
          )}

          {activeRoute === 'admin-analytics' && (
            <AdminAnalyticsStructureView
              state={displayState}
              onAddSubject={handleAddSubject}
              onToggleSubjectActive={handleToggleSubjectActive}
              onOpenSettings={() => setActiveRoute('settings')}
            />
          )}

          {activeRoute === 'settings' && (
            <SettingsView
              state={state}
              bootstrapAdminAvailable={bootstrapAdminAvailable}
              passcodeConfigured={passcodeConfigured}
              devUiPreviewRole={devUiPreviewRole}
              onSetDevUiPreviewRole={setDevUiPreviewRole}
              onUpdateProfile={handleUpdateProfile}
              onUploadAvatar={handleUploadAvatar}
              onRemoveAvatar={handleRemoveAvatar}
              onBootstrapAdmin={handleBootstrapAdmin}
            />
          )}
        </main>
      </div>

      <HorizonDrawer
        open={horizonOpen}
        onClose={() => setHorizonOpen(false)}
        state={displayState}
        onSelectResource={handleOpenResource}
        onNavigate={setActiveRoute}
      />

      <ResourcePreviewModal
        resource={previewResource}
        state={displayState}
        userAvatars={userAvatars}
        onClose={() => setPreviewResourceId(null)}
        onToggleBookmark={handleToggleResourceBookmark}
        onSubmitFeedback={handleSubmitFeedback}
      />
    </div>
  );
}
