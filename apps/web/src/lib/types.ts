export const CEFR_CODES = [
  'PRE_A1',
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'C2',
] as const;

export type CefrCode = (typeof CEFR_CODES)[number];
export type UserRole = 'STUDENT' | 'TEACHER' | 'ADMIN';

export interface CefrLevel {
  code: CefrCode;
  label: string;
  sortOrder: number;
  description: string;
}

export interface PublicMedia {
  type: 'IMAGE' | 'AUDIO';
  url: string;
  mimeType: string | null;
  altText: string | null;
  locale: string | null;
  accent: string | null;
  source: string | null;
  attribution: string | null;
  license: string | null;
}

export interface Topic {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  level: CefrLevel;
  publishedAt: string | null;
  cover: PublicMedia | null;
}

export interface TopicDetail extends Topic {
  vocabularyCount: number;
}

export interface VocabularyPreviewItem {
  senseId: string;
  headword: string;
  meaningVi: string;
  definitionEn: string | null;
  partOfSpeech: string | null;
  exampleSentence: string | null;
  exampleTranslationVi: string | null;
  ipa: string | null;
  topicLevel: CefrLevel;
  senseLevel: CefrLevel;
  image: PublicMedia | null;
  audio: PublicMedia | null;
  displayOrder: number;
  note: string | null;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Identity {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  learnerProfile: { selectedCefrLevel: CefrCode | null } | null;
}

export interface AccessSession {
  user: Identity;
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface FieldValidationError {
  field: string;
  codes: string[];
  messages: string[];
  displayCount?: number;
  eligibleCount?: number;
  minRequired?: number;
}

export const LEARNING_ACTIVITY_ORDER = [
  'AUDIO_TO_WORD',
  'WORD_TO_IMAGE',
  'AUDIO_TO_IMAGE',
  'FILL_IN',
  'DICTATION',
] as const;
export type LearningActivityType = (typeof LEARNING_ACTIVITY_ORDER)[number];
export type LearningSessionStatus = 'ACTIVE' | 'COMPLETED' | 'ABANDONED';
export type LearningAttemptStatus = 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED';
export interface LearningPromptImage {
  url: string;
  altText: string;
}
export interface LearningPromptOption {
  id: string;
  word?: string;
  image?: LearningPromptImage;
}
export interface LearningPrompt {
  word?: string;
  audio?: { url: string };
  image?: LearningPromptImage;
  options?: LearningPromptOption[];
  mask?: string;
  answerMode?: 'WHOLE_WORD';
}
export interface LearningSavedResponse {
  responseNumber: number;
  response: string;
  submittedAt: string;
}
export interface LearningQuestion {
  id: string;
  ordinal: number;
  prompt: LearningPrompt;
  responses: LearningSavedResponse[];
}
export interface LearningReviewResponse extends LearningSavedResponse {
  isCorrect: boolean;
}
export interface LearningReviewQuestion {
  questionId: string;
  headword: string;
  meaningVi: string;
  responses: LearningReviewResponse[];
  firstTryCorrect: boolean;
  finalCorrect: boolean;
}
export interface LearningAttemptSummary {
  id: string;
  attemptNumber: number;
  status: LearningAttemptStatus;
  score: number | null;
  maxScore: number | null;
  correctCount: number | null;
  questionCount: number | null;
}
export interface LearningSessionActivity {
  activityType: LearningActivityType;
  sequenceOrder: number;
  completed: boolean;
  available: boolean;
  inProgressAttemptId: string | null;
  attempts: LearningAttemptSummary[];
}
export interface LearningSession {
  id: string;
  status: LearningSessionStatus;
  topic: { slug: string; title: string; level: CefrCode };
  startedAt: string;
  completedAt: string | null;
  completedActivities: number;
  totalScore: number | null;
  activities: LearningSessionActivity[];
}
export interface LearnerTopicReadiness {
  topicSlug: string;
  level: CefrCode;
  learningReady: boolean;
  reasonCodes: string[];
  checkedAt: string;
}
export interface LearningAttempt {
  id: string;
  sessionId: string;
  activityType: LearningActivityType;
  sequenceOrder: number;
  attemptNumber: number;
  status: LearningAttemptStatus;
  startedAt: string;
  completedAt: string | null;
  score: number | null;
  maxScore: number | null;
  correctCount: number | null;
  questionCount: number | null;
  durationMs: number | null;
  questions: LearningQuestion[];
  review: LearningReviewQuestion[];
}
export interface LearningReceipt {
  attemptId: string;
  accepted: { questionId: string; responseNumber: number }[];
}

export interface LearnerMetrics {
  hasActivity: boolean;
  startedSessions: number;
  activeSessions: number;
  completedSessions: number;
  abandonedSessions: number;
  completedActivities: number;
  startedTopics: number;
  completedTopics: number;
  scoredCompletedSessions: number;
  topicCompletionPercent: number | null;
  totalScore: number | null;
  maxScore: number | null;
  accuracyPercent: number | null;
  lastActivityAt: string | null;
}

export interface LearnerSessionItem {
  id: string;
  status: LearningSessionStatus;
  topic: {
    id: string;
    slug: string;
    title: string;
    level: CefrLevel;
  };
  startedAt: string;
  completedAt: string | null;
  lastActivityAt: string;
  completedActivities: number;
  totalScore: number | null;
  maxScore: number | null;
  accuracyPercent: number | null;
}

export interface LearnerDashboardData {
  summary: LearnerMetrics;
  recentSessions: LearnerSessionItem[];
}

export interface LearnerLevelProgress extends LearnerMetrics {
  level: CefrLevel;
}

export interface LearnerTopicProgress extends LearnerMetrics {
  topic: {
    id: string;
    slug: string;
    title: string;
    level: CefrLevel;
  };
}

export interface LearnerProgressData {
  levels: LearnerLevelProgress[];
  topics: LearnerTopicProgress[];
}

export interface LearnerReviewWord {
  senseId: string;
  entryId: string;
  headword: string;
  meaningVi: string;
  level: CefrLevel;
  incorrectFirstAnswers: number;
  lastIncorrectAt: string;
  topics: {
    id: string;
    slug: string;
    title: string;
    level: CefrLevel;
  }[];
}

export type ClassroomStatus = 'ACTIVE' | 'ARCHIVED';
export type MembershipStatus = 'ACTIVE' | 'REMOVED';

export interface ClassroomTeacherView {
  id: string;
  teacherId: string;
  name: string;
  description: string | null;
  targetCefrLevel: CefrCode | null;
  status: ClassroomStatus;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  joinCodeEnabled: boolean;
  joinCodeExpiresAt: string | null;
  joinCodeRotatedAt: string | null;
  _count: {
    memberships: number;
  };
}

export interface ClassroomMembership {
  id: string;
  classroomId: string;
  studentId: string;
  status: MembershipStatus;
  joinedAt: string;
  removedAt: string | null;
}

export interface ClassroomRosterMember extends ClassroomMembership {
  student: {
    id: string;
    displayName: string;
  };
}

export interface StudentClassroomView {
  id: string;
  teacherId: string;
  name: string;
  description: string | null;
  targetCefrLevel: CefrCode | null;
  status: ClassroomStatus;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudentClassroomMembership {
  id: string;
  classroomId: string;
  studentId: string;
  status: MembershipStatus;
  joinedAt: string;
  removedAt: string | null;
  classroom: StudentClassroomView;
}

export interface JoinCodeRotateResponse {
  classroomId: string;
  code: string;
  expiresAt: string;
}

export interface CreateClassroomInput {
  name: string;
  description?: string | null;
  targetCefrLevel?: CefrCode | null;
}

export interface UpdateClassroomInput {
  name?: string;
  description?: string | null;
  targetCefrLevel?: CefrCode | null;
}

export type AssignmentStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type AssignmentProgressState = 'AVAILABLE' | 'IN_PROGRESS' | 'COMPLETED';

export interface AssignmentProgressDto {
  state: AssignmentProgressState;
  isOverdue: boolean;
  runsStarted: number;
  completedRuns: number;
  mayStart: boolean;
  mayRetry: boolean;
  bestScore: number | null;
  maxScore: number | null;
  percent: number | null;
  passed: boolean | null;
  completedAt: string | null;
}

export interface TeacherAssignmentView {
  id: string;
  teacherId: string;
  topicId: string;
  title: string;
  instructions: string | null;
  targetCefrLevel: CefrCode;
  dueAt: string | null;
  maxRuns: number;
  passPercent: number | null;
  status: AssignmentStatus;
  publishedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  topic: {
    id: string;
    slug: string;
    title: string;
    cefrLevel: CefrCode;
  };
  classroomTargets: {
    classroomId: string;
    classroom: {
      id: string;
      name: string;
      status: ClassroomStatus;
    };
  }[];
  studentTargets: {
    studentId: string;
    student: {
      id: string;
      displayName: string;
    };
  }[];
}

export interface TeacherAssignmentResultItem {
  student: {
    id: string;
    displayName: string;
  };
  progress: AssignmentProgressDto;
}

export interface LearnerAssignmentView {
  id: string;
  title: string;
  instructions: string | null;
  topic: {
    id: string;
    slug: string;
    title: string;
    cefrLevel: CefrCode;
  };
  targetCefrLevel: CefrCode;
  dueAt: string | null;
  maxRuns: number;
  passPercent: number | null;
  publishedAt: string;
  progress: AssignmentProgressDto;
  latestSessionId: string | null;
}

export interface CreateAssignmentInput {
  title: string;
  instructions?: string | null;
  topicId: string;
  targetCefrLevel: CefrCode;
  dueAt?: string | null;
  maxRuns?: number;
  passPercent?: number | null;
  classroomIds?: string[];
  studentIds?: string[];
}

export interface UpdateAssignmentInput {
  title?: string;
  instructions?: string | null;
  topicId?: string;
  targetCefrLevel?: CefrCode;
  dueAt?: string | null;
  maxRuns?: number;
  passPercent?: number | null;
  classroomIds?: string[];
  studentIds?: string[];
}

export interface TeacherAssignmentQuery {
  page?: number;
  limit?: number;
  status?: AssignmentStatus;
  classroomId?: string;
  topicId?: string;
  search?: string;
}

// Attendance Types (Prompt 29A & 29B)
export type AttendanceSessionStatus = 'OPEN' | 'CLOSED';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

export interface AttendanceClassInfo {
  id: string;
  name: string;
}

export interface AttendanceSession {
  id: string;
  classroomId: string;
  createdById: string;
  title: string;
  startsAt: string;
  status: AttendanceSessionStatus;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceSessionListItem extends AttendanceSession {
  classroom: AttendanceClassInfo;
}

export interface AttendanceRecord {
  sessionId: string;
  studentId: string;
  status: AttendanceStatus;
  note: string | null;
  markedById: string;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceStudentInfo {
  id: string;
  displayName: string;
}

export interface AttendanceRosterItem {
  student: AttendanceStudentInfo;
  record: AttendanceRecord | null; // null represents UNMARKED, never ABSENT
}

export interface AttendanceSummary {
  total: number;
  unmarked: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
}

export interface AttendanceDetailView {
  session: AttendanceSession;
  summary: AttendanceSummary;
  roster: {
    items: AttendanceRosterItem[];
    meta: PaginationMeta;
  };
}

export interface StudentAttendanceHistoryItem {
  status: AttendanceStatus;
  note: string | null;
  createdAt: string;
  updatedAt: string;
  session: {
    id: string;
    title: string;
    startsAt: string;
    status: AttendanceSessionStatus;
    closedAt: string | null;
    classroom: AttendanceClassInfo;
  };
}

export interface CreateAttendanceInput {
  title: string;
  startsAt: string;
}

export interface MarkAttendanceInput {
  status: AttendanceStatus;
  note?: string | null;
}

export interface AttendanceQuery {
  page?: number;
  limit?: number;
  status?: AttendanceSessionStatus;
}

// Teacher Reports Types (Prompt 31A & 31B)
export interface ReportPeriodView {
  from: string;
  toExclusive: string;
  asOf: string;
  timezone: 'UTC';
}

export interface ReportAssignmentMetrics {
  availability: 'AVAILABLE';
  recipients: number;
  completed: number;
  overdue: number;
  scoredRecipients: number;
  completionPercent: number | null;
  averageBestPercent: number | null;
}

export interface ReportAttendanceMetrics {
  availability: 'AVAILABLE';
  opportunities: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  unmarked: number;
  attendancePercent: number | null;
}

export interface ReportAttendanceSummary extends ReportAttendanceMetrics {
  sessions: number;
}

export interface ReportLearningMetrics {
  availability: 'AVAILABLE';
  startedRuns: number;
  completedRuns: number;
  scoredRuns: number;
  totalScore: number | null;
  maxScore: number | null;
  accuracyPercent: number | null;
}

export interface ReportUnavailable {
  availability: 'UNAVAILABLE';
  reason: 'SELF_STUDY_NOT_CLASS_ATTRIBUTABLE';
}

export interface ReportSummaryView {
  period: ReportPeriodView;
  classroomCount: number;
  learnerCount: number;
  assignments: ReportAssignmentMetrics;
  attendance: ReportAttendanceSummary;
  learning: ReportLearningMetrics;
  selfStudy: ReportUnavailable;
}

export interface ReportStudentIdentity {
  id: string;
  displayName: string;
}

export interface ReportStudentItem {
  student: ReportStudentIdentity;
  period: ReportPeriodView;
  assignments: ReportAssignmentMetrics;
  attendance: ReportAttendanceMetrics;
  learning: ReportLearningMetrics;
}

export interface ReportAssignmentIdentity {
  id: string;
  title: string;
  status: 'PUBLISHED' | 'ARCHIVED';
  dueAt: string | null;
  publishedAt: string;
}

export interface ReportAssignmentItem extends ReportAssignmentMetrics {
  assignment: ReportAssignmentIdentity;
  period: ReportPeriodView;
}

export interface ReportMeetingIdentity {
  id: string;
  title: string;
  status: 'OPEN' | 'CLOSED';
  startsAt: string;
}

export interface ReportAttendanceItem extends ReportAttendanceMetrics {
  session: ReportMeetingIdentity;
  period: ReportPeriodView;
}

export interface ReportTopicIdentity {
  id: string;
  title: string;
}

export interface ReportLearningItem {
  topic: ReportTopicIdentity;
  level: CefrCode;
  activityType: LearningActivityType;
  period: ReportPeriodView;
  completedAttempts: number;
  scoredAttempts: number;
  totalScore: number | null;
  maxScore: number | null;
  accuracyPercent: number | null;
}

export interface ReportPeriodQuery {
  from?: string;
  to?: string;
}

export interface ReportOverviewQuery extends ReportPeriodQuery {
  classroomId?: string;
}

export interface ReportLearningQuery extends ReportPeriodQuery {
  level?: CefrCode;
  topicId?: string;
}
