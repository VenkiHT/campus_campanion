import type {
  CampusState,
  DriveSyncReport,
  ExamSurvivalQuestion,
  GpaPlanState,
  TimetableSlot,
  UserProfile,
  UserRole,
} from '../types/campus';

const CSRF_HEADER = { 'X-Requested-With': 'CampusCompanion' };
const SESSION_TOKEN_KEY = 'campus_companion_session_token';

function getStoredSessionToken(): string | null {
  try {
    return window.sessionStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

function setStoredSessionToken(token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota / sandbox errors; cookie auth remains active
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredSessionToken();
  const headers: Record<string, string> = {
    ...CSRF_HEADER,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && url !== '/api/auth/login') {
      setStoredSessionToken(null);
    }
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export interface AuthSessionResponse {
  authenticated: boolean;
  user: UserProfile | null;
  bootstrapAdminAvailable: boolean;
  passcodeConfigured: boolean;
}

export interface WorkspaceResponse {
  state: CampusState;
  userAvatars: Record<string, string>;
  examSurvivalQuestions: ExamSurvivalQuestion[];
  gpaPlan: GpaPlanState;
  timetableSlots: TimetableSlot[];
  latestDriveReport: DriveSyncReport | null;
}

export const campusApi = {
  getSession: () => apiRequest<AuthSessionResponse>('/api/auth/me'),

  register: async (payload: {
    email: string;
    password: string;
    name: string;
    usn: string;
    branchId: string;
    semesterId: string;
    schemeId: string;
  }) => {
    const res = await apiRequest<{
      user: UserProfile;
      token?: string;
      bootstrapAdminAvailable: boolean;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.token) setStoredSessionToken(res.token);
    return res;
  },

  login: async (payload: { email: string; password: string }) => {
    const res = await apiRequest<{
      user: UserProfile;
      token?: string;
      bootstrapAdminAvailable: boolean;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.token) setStoredSessionToken(res.token);
    return res;
  },

  logout: async () => {
    try {
      return await apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    } finally {
      setStoredSessionToken(null);
    }
  },

  downloadDriveFile: async (downloadUrl: string, fileName: string): Promise<void> => {
    const token = getStoredSessionToken();
    const res = await fetch(downloadUrl, {
      credentials: 'include',
      headers: {
        ...CSRF_HEADER,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new ApiError(errData.error || `Download failed (${res.status})`, res.status);
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  },

  requestPasswordReset: (email: string) =>
    apiRequest<{ ok: boolean; message: string; previewResetToken?: string }>(
      '/api/auth/password-reset/request',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      }
    ),

  confirmPasswordReset: (token: string, newPassword: string) =>
    apiRequest<{ ok: boolean; message: string }>('/api/auth/password-reset/confirm', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword }),
    }),

  bootstrapAdmin: (passcode?: string) =>
    apiRequest<{ user: UserProfile; bootstrapAdminAvailable: boolean }>(
      '/api/auth/bootstrap-admin',
      {
        method: 'POST',
        body: JSON.stringify({ passcode: passcode || '' }),
      }
    ),

  getWorkspace: () => apiRequest<WorkspaceResponse>('/api/workspace'),

  updateProfile: (patch: Partial<Omit<UserProfile, 'role' | 'collegeId'>>) =>
    apiRequest<{ user: UserProfile }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  uploadProfileAvatar: (dataUrl: string) =>
    apiRequest<{ user: UserProfile }>('/api/profile/avatar', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),

  removeProfileAvatar: () =>
    apiRequest<{ user: UserProfile }>('/api/profile/avatar', {
      method: 'DELETE',
    }),

  listCollegeUsers: () => apiRequest<{ users: UserProfile[] }>('/api/admin/users'),

  assignUserRole: (userId: string, role: UserRole) =>
    apiRequest<{ user: UserProfile }>(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),

  uploadResource: (payload: Record<string, unknown>) =>
    apiRequest<{ ok?: boolean }>('/api/resources/upload', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  recordResourceView: (resourceId: string) =>
    apiRequest<{ ok: boolean }>(`/api/resources/${encodeURIComponent(resourceId)}/view`, {
      method: 'POST',
    }),

  toggleResourceBookmark: (resourceId: string) =>
    apiRequest<{ bookmarkedResourceIds: string[] }>(
      `/api/resources/${encodeURIComponent(resourceId)}/bookmark`,
      { method: 'POST' }
    ),

  submitResourceFeedback: (resourceId: string, type: string, note: string) =>
    apiRequest<{ ok?: boolean }>(`/api/resources/${encodeURIComponent(resourceId)}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ type, note }),
    }),

  moderateResource: (resourceId: string, newStatus: string, note?: string) =>
    apiRequest<{ ok: boolean }>(`/api/resources/${encodeURIComponent(resourceId)}/moderate`, {
      method: 'POST',
      body: JSON.stringify({ newStatus, note }),
    }),

  triggerDriveSync: () =>
    apiRequest<{ ok: boolean; report: DriveSyncReport }>('/api/drive/sync', {
      method: 'POST',
    }),

  createExamQuestion: (payload: Record<string, unknown>) =>
    apiRequest<{ questions: ExamSurvivalQuestion[] }>('/api/exam-survival/questions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyExamQuestion: (questionId: string) =>
    apiRequest<{ questions: ExamSurvivalQuestion[] }>(
      `/api/exam-survival/questions/${encodeURIComponent(questionId)}/verify`,
      { method: 'PATCH' }
    ),

  saveGpaPlan: (plan: GpaPlanState) =>
    apiRequest<{ gpaPlan: GpaPlanState }>('/api/gpa', {
      method: 'PUT',
      body: JSON.stringify(plan),
    }),

  addTimetableSlot: (payload: Record<string, unknown>) =>
    apiRequest<{ timetableSlots: TimetableSlot[] }>('/api/timetable/slots', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteTimetableSlot: (slotId: string) =>
    apiRequest<{ timetableSlots: TimetableSlot[] }>(
      `/api/timetable/slots/${encodeURIComponent(slotId)}`,
      { method: 'DELETE' }
    ),

  createRequest: (payload: Record<string, unknown>) =>
    apiRequest('/api/requests', { method: 'POST', body: JSON.stringify(payload) }),

  closeRequest: (id: string) =>
    apiRequest(`/api/requests/${encodeURIComponent(id)}/close`, { method: 'POST' }),

  fulfillRequest: (id: string, resourceId: string) =>
    apiRequest(`/api/requests/${encodeURIComponent(id)}/fulfill`, {
      method: 'POST',
      body: JSON.stringify({ resourceId }),
    }),

  addVivaItem: (payload: Record<string, unknown>) =>
    apiRequest('/api/viva', { method: 'POST', body: JSON.stringify(payload) }),

  verifyVivaItem: (id: string) =>
    apiRequest(`/api/viva/${encodeURIComponent(id)}/verify`, { method: 'POST' }),

  createEvent: (payload: Record<string, unknown>) =>
    apiRequest('/api/events', { method: 'POST', body: JSON.stringify(payload) }),

  registerEvent: (eventId: string) =>
    apiRequest(`/api/events/${encodeURIComponent(eventId)}/register`, { method: 'POST' }),

  cancelEventRegistration: (eventId: string, registrationId: string) =>
    apiRequest(`/api/events/${encodeURIComponent(eventId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ registrationId }),
    }),

  fetchQrPass: (eventId: string) =>
    apiRequest<{ token: string; registrationId: string }>(
      `/api/events/${encodeURIComponent(eventId)}/qr-pass`
    ),

  verifyCheckIn: (eventId: string, token: string) =>
    apiRequest<{ ok: boolean; registrationId: string; certificateCode: string }>(
      `/api/events/${encodeURIComponent(eventId)}/checkin`,
      { method: 'POST', body: JSON.stringify({ token }) }
    ),

  createOpportunity: (payload: Record<string, unknown>) =>
    apiRequest('/api/opportunities', { method: 'POST', body: JSON.stringify(payload) }),

  toggleOpportunityBookmark: (id: string) =>
    apiRequest(`/api/opportunities/${encodeURIComponent(id)}/bookmark`, { method: 'POST' }),

  markNotificationRead: (id: string) =>
    apiRequest(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }),

  markAllNotificationsRead: () =>
    apiRequest('/api/notifications/read-all', { method: 'POST' }),

  addSubject: (payload: Record<string, unknown>) =>
    apiRequest('/api/taxonomy/subjects', { method: 'POST', body: JSON.stringify(payload) }),

  toggleSubjectActive: (id: string) =>
    apiRequest(`/api/taxonomy/subjects/${encodeURIComponent(id)}/toggle`, { method: 'PATCH' }),
};
