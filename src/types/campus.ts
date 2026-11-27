export type UserRole =
  | 'student'
  | 'trusted_contributor'
  | 'moderator'
  | 'college_admin'
  | 'platform_admin';

export type NavRoute =
  | 'dashboard'
  | 'academics'
  | 'hub'
  | 'upload'
  | 'requests'
  | 'exam-survival'
  | 'lab-viva'
  | 'gpa-planner'
  | 'timetable'
  | 'events'
  | 'opportunities'
  | 'notifications'
  | 'admin-moderation'
  | 'admin-drive'
  | 'admin-analytics'
  | 'settings';

export interface College {
  id: string;
  code: string;
  name: string;
  city: string;
}

export interface AcademicYear {
  id: string;
  collegeId: string;
  label: string;
  order: number;
  active: boolean;
}

export interface Branch {
  id: string;
  collegeId: string;
  code: string;
  name: string;
  active: boolean;
}

export interface CurriculumScheme {
  id: string;
  collegeId: string;
  label: string;
  active: boolean;
}

export interface Semester {
  id: string;
  academicYearId: string;
  number: number;
  label: string;
  active: boolean;
}

export interface Subject {
  id: string;
  collegeId: string;
  academicYearId: string;
  branchId: string;
  schemeId: string;
  semesterId: string;
  code: string;
  name: string;
  credits: number;
  active: boolean;
}

export interface ResourceCategory {
  id: string;
  name: string;
  slug: string;
  active: boolean;
}

export type ResourceStatus =
  | 'pending_review'
  | 'ai_reviewed'
  | 'needs_correction'
  | 'approved'
  | 'rejected'
  | 'archived';

export type ResourceSourceType = 'student_upload' | 'drive_import' | 'faculty_curated';

export type ResourceFileType = 'pdf' | 'docx' | 'pptx' | 'md' | 'txt' | 'image';

export interface ResourceVersion {
  version: number;
  uploadedAt: string;
  sha256Hash: string;
  fileSizeBytes: number;
  status: 'approved' | 'pending_review' | 'superseded';
  summary: string;
}

export interface ResourceFeedbackEntry {
  id: string;
  resourceId: string;
  userId: string;
  type: 'helpful' | 'outdated' | 'wrong_subject' | 'low_scan_quality';
  note?: string;
  createdAt: string;
}

export interface AcademicResource {
  id: string;
  collegeId: string;
  academicYearId: string;
  branchId: string;
  schemeId: string;
  semesterId: string;
  subjectId: string;
  categoryId: string;
  title: string;
  description: string;
  fileName: string;
  fileType: ResourceFileType;
  fileSizeBytes: number;
  sha256Hash: string;
  sourceType: ResourceSourceType;
  uploadedById: string;
  uploadedByName: string;
  uploadedAt: string;
  status: ResourceStatus;
  ocrStatus: 'not_needed' | 'extracted' | 'unconfigured';
  aiVerificationSummary: string;
  isExamRelevant: boolean;
  isLabRelevant: boolean;
  moduleNumber?: number;
  accessCount: number;
  duplicateOfResourceId?: string;
  extractedText: string;
  driveFileId?: string;
  drivePreviewUrl?: string;
  driveViewUrl?: string;
  driveDownloadUrl?: string;
  driveFolderPath?: string;
  versions: ResourceVersion[];
  moderationNote?: string;
}

export type RequestStatus = 'open' | 'in_progress' | 'fulfilled' | 'closed';

export interface ResourceRequest {
  id: string;
  collegeId: string;
  subjectId: string;
  categoryId: string;
  title: string;
  details: string;
  requestedById: string;
  requestedByName: string;
  createdAt: string;
  status: RequestStatus;
  fulfilledResourceId?: string;
}

export type VivaProvenance = 'verified_academic' | 'faculty_manual' | 'ai_suggestion';

export interface LabVivaItem {
  id: string;
  collegeId: string;
  subjectId: string;
  labTitle: string;
  question: string;
  answer: string;
  provenance: VivaProvenance;
  addedByName: string;
  verifiedAt?: string;
}

export interface ContributionLedgerEntry {
  id: string;
  userId: string;
  eventKey: string; // e.g. resource_approval:<resourceId>
  points: number;
  reason: string;
  createdAt: string;
}

export interface DriveSource {
  id: string;
  collegeId: string;
  label: string;
  yearTag: string;
  driveFolderId: string;
  lastScannedAt: string | null;
  lastSyncedAt: string | null;
  lastSyncStatus: 'unconfigured' | 'ready' | 'synced' | 'attention_needed';
  discoveredFilesCount: number;
  stagedUpdatesCount: number;
  sourceDeletedCount: number;
  skippedCount?: number;
  duplicateCount?: number;
}

export interface DriveDiscoveredItem {
  id: string;
  sourceId: string;
  driveFileId: string;
  name: string;
  folderPath: string;
  mimeType: string;
  sizeBytes: number;
  mappedSubjectId?: string;
  importStatus:
    | 'discovered'
    | 'imported'
    | 'duplicate_candidate'
    | 'source_deleted'
    | 'external_only';
  modifiedAt: string;
  driveViewUrl?: string;
}

export type EventCategory = 'Workshop' | 'Hackathon' | 'Seminar' | 'Club Meet' | 'Tech Talk';
export type EventStatus = 'pending_review' | 'approved' | 'cancelled' | 'completed';

export interface CampusEvent {
  id: string;
  collegeId: string;
  title: string;
  organizer: string;
  category: EventCategory;
  venue: string;
  startsAt: string; // ISO datetime
  endsAt: string;
  registrationDeadline: string; // ISO datetime
  capacity: number;
  registeredCount: number;
  status: EventStatus;
  description: string;
  requiresAttendanceForCertificate: boolean;
  qrSecretSalt: string; // server-isolated in production (event_qr_secrets)
}

export interface EventRegistration {
  id: string;
  eventId: string;
  userId: string;
  userName: string;
  usn: string;
  registeredAt: string;
  status: 'registered' | 'cancelled';
  checkedInAt?: string;
  certificateCode?: string;
  certificateIssuedAt?: string;
}

export type OpportunityCategory =
  | 'Internship'
  | 'Scholarship'
  | 'Hackathon'
  | 'Research Fellowship'
  | 'Competition';

export interface Opportunity {
  id: string;
  collegeId: string;
  title: string;
  organization: string;
  category: OpportunityCategory;
  deadline: string; // YYYY-MM-DD
  location: string;
  stipendOrAward: string;
  applyUrl: string;
  description: string;
  status: 'approved' | 'pending_review';
  postedByName: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  body: string;
  category: 'resource' | 'event' | 'certificate' | 'system';
  createdAt: string;
  read: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  usn: string;
  email: string;
  collegeId: string;
  academicYearId: string;
  branchId: string;
  schemeId: string;
  semesterId: string;
  role: UserRole;
  compactDensity: boolean;
  avatarUrl: string;
}

export interface CampusState {
  profile: UserProfile;
  college: College;
  academicYears: AcademicYear[];
  branches: Branch[];
  schemes: CurriculumScheme[];
  semesters: Semester[];
  subjects: Subject[];
  categories: ResourceCategory[];
  resources: AcademicResource[];
  bookmarkedResourceIds: string[];
  recentAccessLog: { resourceId: string; accessedAt: string }[];
  feedbackEntries: ResourceFeedbackEntry[];
  requests: ResourceRequest[];
  labVivaItems: LabVivaItem[];
  contributionLedger: ContributionLedgerEntry[];
  driveSources: DriveSource[];
  driveDiscoveredItems: DriveDiscoveredItem[];
  events: CampusEvent[];
  registrations: EventRegistration[];
  opportunities: Opportunity[];
  bookmarkedOpportunityIds: string[];
  notifications: NotificationItem[];
}

export interface ExamSurvivalQuestion {
  id: string;
  collegeId: string;
  subjectId: string;
  branchId: string;
  semesterId: string;
  moduleNumber: number;
  questionType: 'important' | 'pyq' | 'revision';
  question: string;
  guidance: string;
  sourceLabel: string;
  provenance: 'verified_academic' | 'faculty_curated' | 'ai_suggestion';
  examYear?: string;
  createdById: string;
  createdByName: string;
  verifiedByName?: string;
  createdAt: string;
}

export type GpaGrade = 'O' | 'A+' | 'A' | 'B+' | 'B' | 'C' | 'P' | 'F';

export interface GpaCourseEntry {
  id: string;
  subjectCode: string;
  subjectName: string;
  credits: number;
  grade: GpaGrade;
}

export interface GpaPlanState {
  priorCredits: number;
  priorCgpa: number;
  currentCourses: GpaCourseEntry[];
  projectedCourses: GpaCourseEntry[];
}

export type TimetableDay = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';

export interface TimetableSlot {
  id: string;
  userId: string;
  dayOfWeek: TimetableDay;
  startHour: number;
  durationHours: number;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  slotType: 'Theory' | 'Lab';
  room: string;
  faculty: string;
}

export interface DriveSyncReport {
  syncedAt: string;
  triggeredBy: string;
  importedCount: number;
  duplicateCount: number;
  skippedCount: number;
  errorCount: number;
  skippedItems: { path: string; reason: string }[];
  errors: { folderId: string; path: string; reason: string }[];
  totalDiscoveredFiles: number;
}

