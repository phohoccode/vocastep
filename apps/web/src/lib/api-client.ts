import type {
  AccessSession,
  CefrLevel,
  FieldValidationError,
  Identity,
  PaginationMeta,
  Topic,
  TopicDetail,
  VocabularyPreviewItem,
  CefrCode,
  LearningActivityType,
  LearnerDashboardData,
  LearnerProgressData,
  LearnerReviewWord,
  LearnerSessionItem,
  ClassroomTeacherView,
  ClassroomMembership,
  ClassroomRosterMember,
  StudentClassroomMembership,
  JoinCodeRotateResponse,
  CreateClassroomInput,
  UpdateClassroomInput,
  ClassroomStatus,
  TeacherAssignmentView,
  TeacherAssignmentResultItem,
  LearnerAssignmentView,
  CreateAssignmentInput,
  UpdateAssignmentInput,
  TeacherAssignmentQuery,
  LearningSession,
  AttendanceSession,
  AttendanceSessionListItem,
  AttendanceRecord,
  AttendanceDetailView,
  StudentAttendanceHistoryItem,
  CreateAttendanceInput,
  MarkAttendanceInput,
  AttendanceQuery,
  ReportSummaryView,
  ReportStudentItem,
  ReportAssignmentItem,
  ReportAttendanceItem,
  ReportLearningItem,
  ReportPeriodQuery,
  ReportOverviewQuery,
  ReportLearningQuery,
  LearnerTopicReadiness,
} from './types';
import {
  arrayOf,
  type Guard,
  isEmpty,
  isIdentity,
  isLevel,
  isMeta,
  isPreview,
  isSession,
  isTopic,
  isTopicDetail,
  record,
} from './contracts';
import {
  isLearningSession,
  isLearningAttempt,
  isLearningReceipt,
  isLearnerTopicReadiness,
} from './learning-contracts';
import {
  isLearnerDashboardData,
  isLearnerProgressData,
  isLearnerReviewWord,
  isLearnerSessionItem,
} from './learner-progress-contracts';
import {
  isClassroomTeacherView,
  isClassroomMembership,
  isClassroomRosterMember,
  isStudentClassroomMembership,
  isJoinCodeRotateResponse,
} from './classroom-contracts';
import {
  isTeacherAssignmentView,
  isTeacherAssignmentResultItem,
  isLearnerAssignmentView,
} from './assignment-contracts';
import {
  isAttendanceSession,
  isAttendanceSessionListItem,
  isAttendanceRecord,
  isAttendanceDetailView,
  isStudentAttendanceHistoryItem,
} from './attendance-contracts';
import {
  isReportSummaryView,
  isReportStudentItem,
  isReportAssignmentItem,
  isReportAttendanceItem,
  isReportLearningItem,
} from './report-contracts';

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL?.trim() ?? 'http://localhost:3001/api/v1'
).replace(/\/$/, '');

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: FieldValidationError[];
  readonly requestId?: string;
  readonly reasons: string[];

  constructor(
    status: number,
    code: string,
    message: string,
    details: FieldValidationError[] = [],
    requestId?: string,
    reasons: string[] = [],
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
    this.reasons = reasons;
  }
}

export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
  meta?: PaginationMeta;
}

function isSuccess<T>(value: unknown, guard: Guard<T>): value is ApiSuccess<T> {
  return (
    record(value) &&
    value.success === true &&
    typeof value.message === 'string' &&
    guard(value.data) &&
    (value.meta === undefined || isMeta(value.meta))
  );
}

export interface PageResult<T> {
  data: T;
  meta: PaginationMeta;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function safeString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.length <= 200 ? value : fallback;
}

function safeReasons(
  error: Record<string, unknown>,
  failure: Record<string, unknown>,
): string[] {
  const reasons: string[] = [];
  const check = (list: unknown) => {
    if (Array.isArray(list)) {
      for (const item of list) {
        if (typeof item === 'string' && item.length <= 100) reasons.push(item);
        else if (isRecord(item) && typeof item.code === 'string')
          reasons.push(item.code);
        else if (isRecord(item) && typeof item.reason === 'string')
          reasons.push(item.reason);
        else if (isRecord(item) && Array.isArray(item.codes)) {
          for (const c of item.codes) {
            if (typeof c === 'string' && c.length <= 100) reasons.push(c);
          }
        }
      }
    }
  };
  check(error.reasons);
  check(error.reasonCodes);
  check(error.details);
  check(failure.reasons);
  check(failure.reasonCodes);
  check(failure.details);
  return reasons;
}

function safeDetails(value: unknown): FieldValidationError[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 50).flatMap((item) => {
    if (!isRecord(item) || typeof item.field !== 'string') return [];
    const codes = Array.isArray(item.codes)
      ? item.codes
          .filter(
            (code): code is string =>
              typeof code === 'string' && /^[A-Za-z0-9_]{1,64}$/.test(code),
          )
          .slice(0, 10)
      : [];
    const messages = Array.isArray(item.messages)
      ? item.messages
          .filter(
            (message): message is string =>
              typeof message === 'string' && message.length <= 200,
          )
          .slice(0, 10)
      : [];
    const displayCount =
      typeof item.displayCount === 'number'
        ? item.displayCount
        : typeof item.linked === 'number'
          ? item.linked
          : undefined;
    const eligibleCount =
      typeof item.eligibleCount === 'number'
        ? item.eligibleCount
        : typeof item.selected === 'number'
          ? item.selected
          : undefined;
    const minRequired =
      typeof item.minRequired === 'number'
        ? item.minRequired
        : typeof item.required === 'number'
          ? item.required
          : undefined;
    return [
      {
        field: item.field.slice(0, 100),
        codes,
        messages,
        ...(displayCount !== undefined ? { displayCount } : {}),
        ...(eligibleCount !== undefined ? { eligibleCount } : {}),
        ...(minRequired !== undefined ? { minRequired } : {}),
      },
    ];
  });
}

async function parseJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

export async function request<T>(
  path: string,
  guard: Guard<T>,
  options: RequestInit = {},
  accessToken?: string,
): Promise<{ data: T; meta?: PaginationMeta }> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      cache: 'no-store',
      signal: options.signal ?? AbortSignal.timeout(15000),
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Không thể kết nối tới máy chủ.',
    );
  }

  const body = await parseJson(response);
  if (!response.ok) {
    const failure = isRecord(body) ? body : {};
    const error = isRecord(failure.error) ? failure.error : {};
    throw new ApiClientError(
      response.status,
      safeString(
        error.code,
        response.status === 503 ? 'SERVICE_UNAVAILABLE' : 'HTTP_ERROR',
      ),
      safeString(
        failure.message,
        response.status === 401
          ? 'Phiên đăng nhập không hợp lệ.'
          : response.status === 403
            ? 'Không có quyền truy cập.'
            : 'Yêu cầu chưa thực hiện được.',
      ),
      safeDetails(error.details),
      safeString(failure.requestId, response.headers.get('X-Request-ID') ?? ''),
      safeReasons(error, failure),
    );
  }
  const empty: unknown = undefined;
  if (response.status === 204 && guard(empty)) return { data: empty };
  if (!isSuccess(body, guard))
    throw new ApiClientError(
      response.status,
      'INVALID_RESPONSE',
      'Phản hồi từ máy chủ không hợp lệ.',
    );
  return { data: body.data, meta: body.meta };
}

export const api = {
  createLearningSession(
    token: string,
    input: { topicSlug: string; targetLevel?: CefrCode },
  ) {
    return request(
      '/learning/sessions',
      isLearningSession,
      { method: 'POST', body: JSON.stringify(input) },
      token,
    );
  },
  learningReadiness(token: string, slug: string) {
    return request<LearnerTopicReadiness>(
      `/learning/topics/${encodeURIComponent(slug)}/readiness`,
      isLearnerTopicReadiness,
      {},
      token,
    );
  },
  learningSession(token: string, id: string) {
    return request(
      `/learning/sessions/${encodeURIComponent(id)}`,
      isLearningSession,
      {},
      token,
    );
  },
  startLearningAttempt(token: string, id: string, type: LearningActivityType) {
    return request(
      `/learning/sessions/${encodeURIComponent(id)}/activities/${type}/attempts`,
      isLearningAttempt,
      { method: 'POST', body: '{}' },
      token,
    );
  },
  learningAttempt(token: string, id: string) {
    return request(
      `/learning/attempts/${encodeURIComponent(id)}`,
      isLearningAttempt,
      {},
      token,
    );
  },
  saveLearningAnswers(
    token: string,
    id: string,
    answers: { questionId: string; response: string; responseNumber: number }[],
  ) {
    return request(
      `/learning/attempts/${encodeURIComponent(id)}/answers`,
      isLearningReceipt,
      { method: 'POST', body: JSON.stringify({ answers }) },
      token,
    );
  },
  submitLearningAttempt(token: string, id: string) {
    return request(
      `/learning/attempts/${encodeURIComponent(id)}/submit`,
      isLearningAttempt,
      { method: 'POST', body: '{}' },
      token,
    );
  },
  abandonLearningSession(token: string, id: string) {
    return request(
      `/learning/sessions/${encodeURIComponent(id)}/abandon`,
      isLearningSession,
      { method: 'POST', body: '{}' },
      token,
    );
  },
  login(input: { email: string; password: string }) {
    return request<AccessSession>('/auth/login', isSession, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  register(input: { email: string; password: string; displayName: string }) {
    return request<Identity>('/auth/register', isIdentity, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  refresh() {
    return request<AccessSession>('/auth/refresh', isSession, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  logout() {
    return request<undefined>('/auth/logout', isEmpty, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  me(accessToken: string) {
    return request<Identity>('/auth/me', isIdentity, {}, accessToken);
  },
  levels() {
    return request<CefrLevel[]>('/cefr-levels', arrayOf(isLevel));
  },
  topics(level?: string, page = 1, limit = 12, search?: string) {
    const safeLimit = Math.min(Math.max(limit, 1), 50);
    const safePage = Math.max(page, 1);
    const params = new URLSearchParams({
      page: String(safePage),
      limit: String(safeLimit),
    });
    if (level && level.trim()) {
      params.set('level', level.trim());
    }
    if (search && search.trim()) {
      params.set('search', search.trim().slice(0, 100));
    }
    return request<Topic[]>(`/topics?${params.toString()}`, arrayOf(isTopic));
  },
  async allTopics(
    options: { level?: string; search?: string; maxPages?: number } = {},
  ): Promise<{
    data: Topic[];
    meta: {
      total: number;
      totalPages: number;
      pagesLoaded: number;
      hasMore: boolean;
    };
  }> {
    const limit = 50;
    const maxPages = options.maxPages ?? 10;
    const firstPage = await api.topics(options.level, 1, limit, options.search);
    const serverTotalPages = firstPage.meta?.totalPages || 1;
    const totalPagesToFetch = Math.min(serverTotalPages, maxPages);

    if (totalPagesToFetch <= 1) {
      return {
        data: firstPage.data,
        meta: {
          total: firstPage.meta?.total ?? firstPage.data.length,
          totalPages: serverTotalPages,
          pagesLoaded: 1,
          hasMore: serverTotalPages > 1,
        },
      };
    }

    const remainingPages = await Promise.all(
      Array.from({ length: totalPagesToFetch - 1 }, (_, i) =>
        api.topics(options.level, i + 2, limit, options.search),
      ),
    );

    const all = [...firstPage.data];
    for (const pageRes of remainingPages) {
      all.push(...pageRes.data);
    }

    const deduped = Array.from(new Map(all.map((t) => [t.id, t])).values());
    return {
      data: deduped,
      meta: {
        total: firstPage.meta?.total ?? deduped.length,
        totalPages: serverTotalPages,
        pagesLoaded: totalPagesToFetch,
        hasMore: serverTotalPages > totalPagesToFetch,
      },
    };
  },
  topic(slug: string) {
    return request<TopicDetail>(
      `/topics/${encodeURIComponent(slug)}`,
      isTopicDetail,
    );
  },
  preview(slug: string, page = 1, limit = 20) {
    return request<VocabularyPreviewItem[]>(
      `/topics/${encodeURIComponent(slug)}/vocabulary-preview?page=${page}&limit=${limit}`,
      arrayOf(isPreview),
    );
  },
  learnerDashboard(token: string) {
    return request<LearnerDashboardData>(
      '/learner/dashboard',
      isLearnerDashboardData,
      {},
      token,
    );
  },
  learnerSessions(token: string, page = 1, limit = 20) {
    return request<LearnerSessionItem[]>(
      `/learner/sessions?page=${page}&limit=${limit}`,
      arrayOf(isLearnerSessionItem),
      {},
      token,
    );
  },
  learnerProgress(token: string, level?: string, page = 1, limit = 20) {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });
    if (level) params.set('level', level);
    return request<LearnerProgressData>(
      `/learner/progress?${params.toString()}`,
      isLearnerProgressData,
      {},
      token,
    );
  },
  learnerReviewWords(token: string, page = 1, limit = 20) {
    return request<LearnerReviewWord[]>(
      `/learner/review-words?page=${page}&limit=${limit}`,
      arrayOf(isLearnerReviewWord),
      {},
      token,
    );
  },

  // Teacher Classrooms
  teacherClassrooms(
    token: string,
    query?: { status?: ClassroomStatus; page?: number; limit?: number },
  ) {
    const params = new URLSearchParams();
    if (query?.status) params.set('status', query.status);
    params.set('page', String(query?.page ?? 1));
    params.set(
      'limit',
      String(Math.min(Math.max(Number(query?.limit) || 20, 1), 50)),
    );
    return request<ClassroomTeacherView[]>(
      `/classrooms?${params.toString()}`,
      arrayOf(isClassroomTeacherView),
      {},
      token,
    );
  },
  createClassroom(token: string, body: CreateClassroomInput) {
    return request<ClassroomTeacherView>(
      '/classrooms',
      isClassroomTeacherView,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      token,
    );
  },
  teacherClassroomDetail(token: string, classroomId: string) {
    return request<ClassroomTeacherView>(
      `/classrooms/${encodeURIComponent(classroomId)}`,
      isClassroomTeacherView,
      {},
      token,
    );
  },
  updateClassroom(
    token: string,
    classroomId: string,
    body: UpdateClassroomInput,
  ) {
    return request<ClassroomTeacherView>(
      `/classrooms/${encodeURIComponent(classroomId)}`,
      isClassroomTeacherView,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      token,
    );
  },
  archiveClassroom(token: string, classroomId: string) {
    return request<ClassroomTeacherView>(
      `/classrooms/${encodeURIComponent(classroomId)}/archive`,
      isClassroomTeacherView,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      },
      token,
    );
  },
  unarchiveClassroom(token: string, classroomId: string) {
    return request<ClassroomTeacherView>(
      `/classrooms/${encodeURIComponent(classroomId)}/unarchive`,
      isClassroomTeacherView,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      },
      token,
    );
  },
  rotateJoinCode(token: string, classroomId: string) {
    return request<JoinCodeRotateResponse>(
      `/classrooms/${encodeURIComponent(classroomId)}/join-code/rotate`,
      isJoinCodeRotateResponse,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      },
      token,
    );
  },
  disableJoinCode(token: string, classroomId: string) {
    return request<ClassroomTeacherView>(
      `/classrooms/${encodeURIComponent(classroomId)}/join-code/disable`,
      isClassroomTeacherView,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      },
      token,
    );
  },
  teacherClassroomRoster(
    token: string,
    classroomId: string,
    page = 1,
    limit = 20,
  ) {
    return request<ClassroomRosterMember[]>(
      `/classrooms/${encodeURIComponent(classroomId)}/members?page=${page}&limit=${limit}`,
      arrayOf(isClassroomRosterMember),
      {},
      token,
    );
  },
  removeRosterMember(token: string, classroomId: string, membershipId: string) {
    return request<ClassroomMembership>(
      `/classrooms/${encodeURIComponent(classroomId)}/members/${encodeURIComponent(membershipId)}/remove`,
      isClassroomMembership,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      },
      token,
    );
  },

  // Student Classrooms
  studentClassrooms(token: string, page = 1, limit = 20) {
    return request<StudentClassroomMembership[]>(
      `/student/classrooms?page=${page}&limit=${limit}`,
      arrayOf(isStudentClassroomMembership),
      {},
      token,
    );
  },
  studentClassroomDetail(token: string, classroomId: string) {
    return request<StudentClassroomMembership>(
      `/student/classrooms/${encodeURIComponent(classroomId)}`,
      isStudentClassroomMembership,
      {},
      token,
    );
  },
  joinClassroom(token: string, code: string) {
    return request<StudentClassroomMembership>(
      '/student/classrooms/join',
      isStudentClassroomMembership,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim().toLowerCase() }),
      },
      token,
    );
  },

  // Teacher Assignments
  teacherAssignments(token: string, query: TeacherAssignmentQuery = {}) {
    const params = new URLSearchParams();
    if (query.page) params.set('page', String(query.page));
    if (query.limit) params.set('limit', String(query.limit));
    if (query.status) params.set('status', query.status);
    if (query.classroomId) params.set('classroomId', query.classroomId);
    if (query.topicId) params.set('topicId', query.topicId);
    if (query.search?.trim()) params.set('search', query.search.trim());

    const qs = params.toString();
    return request<TeacherAssignmentView[]>(
      `/teacher/assignments${qs ? `?${qs}` : ''}`,
      arrayOf(isTeacherAssignmentView),
      {},
      token,
    );
  },
  createAssignment(token: string, input: CreateAssignmentInput) {
    return request<TeacherAssignmentView>(
      '/teacher/assignments',
      isTeacherAssignmentView,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      },
      token,
    );
  },
  teacherAssignmentDetail(token: string, assignmentId: string) {
    return request<TeacherAssignmentView>(
      `/teacher/assignments/${encodeURIComponent(assignmentId)}`,
      isTeacherAssignmentView,
      {},
      token,
    );
  },
  updateAssignment(
    token: string,
    assignmentId: string,
    input: UpdateAssignmentInput,
  ) {
    return request<TeacherAssignmentView>(
      `/teacher/assignments/${encodeURIComponent(assignmentId)}`,
      isTeacherAssignmentView,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      },
      token,
    );
  },
  publishAssignment(token: string, assignmentId: string) {
    return request<TeacherAssignmentView>(
      `/teacher/assignments/${encodeURIComponent(assignmentId)}/publish`,
      isTeacherAssignmentView,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      },
      token,
    );
  },
  archiveAssignment(token: string, assignmentId: string) {
    return request<TeacherAssignmentView>(
      `/teacher/assignments/${encodeURIComponent(assignmentId)}/archive`,
      isTeacherAssignmentView,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      },
      token,
    );
  },
  teacherAssignmentResults(
    token: string,
    assignmentId: string,
    page = 1,
    limit = 20,
  ) {
    return request<TeacherAssignmentResultItem[]>(
      `/teacher/assignments/${encodeURIComponent(assignmentId)}/results?page=${page}&limit=${limit}`,
      arrayOf(isTeacherAssignmentResultItem),
      {},
      token,
    );
  },

  // Learner Assignments
  learnerAssignments(token: string, page = 1, limit = 20) {
    return request<LearnerAssignmentView[]>(
      `/learner/assignments?page=${page}&limit=${limit}`,
      arrayOf(isLearnerAssignmentView),
      {},
      token,
    );
  },
  learnerAssignmentDetail(token: string, assignmentId: string) {
    return request<LearnerAssignmentView>(
      `/learner/assignments/${encodeURIComponent(assignmentId)}`,
      isLearnerAssignmentView,
      {},
      token,
    );
  },
  startAssignment(token: string, assignmentId: string, retry = false) {
    return request<LearningSession>(
      `/learner/assignments/${encodeURIComponent(assignmentId)}/start`,
      isLearningSession,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(retry ? { retry: true } : {}),
      },
      token,
    );
  },

  // Teacher Attendance (Prompt 29A & 29B)
  createAttendanceSession(
    token: string,
    classroomId: string,
    input: CreateAttendanceInput,
  ) {
    return request<AttendanceSession>(
      `/classrooms/${encodeURIComponent(classroomId)}/attendance-sessions`,
      isAttendanceSession,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: input.title.trim(),
          startsAt: input.startsAt,
        }),
      },
      token,
    );
  },
  classroomAttendanceSessions(
    token: string,
    classroomId: string,
    query: AttendanceQuery = {},
  ) {
    const params = new URLSearchParams();
    if (query.page) params.set('page', String(query.page));
    if (query.limit) params.set('limit', String(query.limit));
    if (query.status) params.set('status', query.status);
    const qs = params.toString();
    return request<AttendanceSessionListItem[]>(
      `/classrooms/${encodeURIComponent(classroomId)}/attendance-sessions${qs ? `?${qs}` : ''}`,
      arrayOf(isAttendanceSessionListItem),
      {},
      token,
    );
  },
  teacherAttendanceOverview(token: string, query: AttendanceQuery = {}) {
    const params = new URLSearchParams();
    if (query.page) params.set('page', String(query.page));
    if (query.limit) params.set('limit', String(query.limit));
    if (query.status) params.set('status', query.status);
    const qs = params.toString();
    return request<AttendanceSessionListItem[]>(
      `/attendance-sessions${qs ? `?${qs}` : ''}`,
      arrayOf(isAttendanceSessionListItem),
      {},
      token,
    );
  },
  teacherAttendanceDetail(
    token: string,
    sessionId: string,
    page = 1,
    limit = 20,
  ) {
    return request<AttendanceDetailView>(
      `/attendance-sessions/${encodeURIComponent(sessionId)}?page=${page}&limit=${limit}`,
      isAttendanceDetailView,
      {},
      token,
    );
  },
  markAttendance(
    token: string,
    sessionId: string,
    studentId: string,
    input: MarkAttendanceInput,
  ) {
    const payload: { status: string; note?: string | null } = {
      status: input.status,
    };
    if (input.note !== undefined) {
      payload.note = input.note === null ? null : input.note.trim();
    }
    return request<AttendanceRecord>(
      `/attendance-sessions/${encodeURIComponent(sessionId)}/records/${encodeURIComponent(studentId)}`,
      isAttendanceRecord,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      token,
    );
  },
  closeAttendanceSession(token: string, sessionId: string) {
    return request<AttendanceSession>(
      `/attendance-sessions/${encodeURIComponent(sessionId)}/close`,
      isAttendanceSession,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      },
      token,
    );
  },

  // Student Attendance (Prompt 29A & 29B)
  studentAttendanceHistory(token: string, page = 1, limit = 20) {
    return request<StudentAttendanceHistoryItem[]>(
      `/student/attendance?page=${page}&limit=${limit}`,
      arrayOf(isStudentAttendanceHistoryItem),
      {},
      token,
    );
  },

  // Teacher Reports (Prompt 31A & 31B)
  teacherReportOverview(token: string, query?: ReportOverviewQuery) {
    const params = new URLSearchParams();
    if (query?.classroomId) params.set('classroomId', query.classroomId);
    if (query?.from) params.set('from', query.from);
    if (query?.to) params.set('to', query.to);
    const qs = params.toString();
    return request<ReportSummaryView>(
      `/teacher/reports/overview${qs ? `?${qs}` : ''}`,
      isReportSummaryView,
      {},
      token,
    );
  },
  classroomReportSummary(
    token: string,
    classroomId: string,
    query?: ReportPeriodQuery,
  ) {
    const params = new URLSearchParams();
    if (query?.from) params.set('from', query.from);
    if (query?.to) params.set('to', query.to);
    const qs = params.toString();
    return request<ReportSummaryView>(
      `/classrooms/${encodeURIComponent(classroomId)}/reports/summary${qs ? `?${qs}` : ''}`,
      isReportSummaryView,
      {},
      token,
    );
  },
  classroomReportStudents(
    token: string,
    classroomId: string,
    query?: ReportPeriodQuery & { page?: number; limit?: number },
  ) {
    const params = new URLSearchParams();
    if (query?.page !== undefined) params.set('page', String(query.page));
    if (query?.limit !== undefined) params.set('limit', String(query.limit));
    if (query?.from) params.set('from', query.from);
    if (query?.to) params.set('to', query.to);
    const qs = params.toString();
    return request<ReportStudentItem[]>(
      `/classrooms/${encodeURIComponent(classroomId)}/reports/students${qs ? `?${qs}` : ''}`,
      arrayOf(isReportStudentItem),
      {},
      token,
    );
  },
  classroomReportStudentDetail(
    token: string,
    classroomId: string,
    studentId: string,
    query?: ReportPeriodQuery,
  ) {
    const params = new URLSearchParams();
    if (query?.from) params.set('from', query.from);
    if (query?.to) params.set('to', query.to);
    const qs = params.toString();
    return request<ReportStudentItem>(
      `/classrooms/${encodeURIComponent(classroomId)}/reports/students/${encodeURIComponent(studentId)}${qs ? `?${qs}` : ''}`,
      isReportStudentItem,
      {},
      token,
    );
  },
  classroomReportAssignments(
    token: string,
    classroomId: string,
    query?: ReportPeriodQuery & { page?: number; limit?: number },
  ) {
    const params = new URLSearchParams();
    if (query?.page !== undefined) params.set('page', String(query.page));
    if (query?.limit !== undefined) params.set('limit', String(query.limit));
    if (query?.from) params.set('from', query.from);
    if (query?.to) params.set('to', query.to);
    const qs = params.toString();
    return request<ReportAssignmentItem[]>(
      `/classrooms/${encodeURIComponent(classroomId)}/reports/assignments${qs ? `?${qs}` : ''}`,
      arrayOf(isReportAssignmentItem),
      {},
      token,
    );
  },
  classroomReportAttendance(
    token: string,
    classroomId: string,
    query?: ReportPeriodQuery & { page?: number; limit?: number },
  ) {
    const params = new URLSearchParams();
    if (query?.page !== undefined) params.set('page', String(query.page));
    if (query?.limit !== undefined) params.set('limit', String(query.limit));
    if (query?.from) params.set('from', query.from);
    if (query?.to) params.set('to', query.to);
    const qs = params.toString();
    return request<ReportAttendanceItem[]>(
      `/classrooms/${encodeURIComponent(classroomId)}/reports/attendance${qs ? `?${qs}` : ''}`,
      arrayOf(isReportAttendanceItem),
      {},
      token,
    );
  },
  classroomReportLearning(
    token: string,
    classroomId: string,
    query?: ReportLearningQuery & { page?: number; limit?: number },
  ) {
    const params = new URLSearchParams();
    if (query?.page !== undefined) params.set('page', String(query.page));
    if (query?.limit !== undefined) params.set('limit', String(query.limit));
    if (query?.from) params.set('from', query.from);
    if (query?.to) params.set('to', query.to);
    if (query?.level) params.set('level', query.level);
    if (query?.topicId) params.set('topicId', query.topicId);
    const qs = params.toString();
    return request<ReportLearningItem[]>(
      `/classrooms/${encodeURIComponent(classroomId)}/reports/learning${qs ? `?${qs}` : ''}`,
      arrayOf(isReportLearningItem),
      {},
      token,
    );
  },
};

export { API_BASE_URL };
