'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import type { TeacherAssignmentView } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ErrorNotice } from '@/components/ui';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EditAssignmentDialog } from './edit-assignment-dialog';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Pencil,
  Send,
  Search,
  Users,
} from 'lucide-react';

interface TeacherAssignmentDetailPageProps {
  assignmentId: string;
}

export function TeacherAssignmentDetailPage({
  assignmentId,
}: TeacherAssignmentDetailPageProps) {
  const { session } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [localAssignment, setLocalAssignment] =
    useState<TeacherAssignmentView | null>(null);
  const [now] = useState(() => Date.now());

  // Edit dialog state
  const [editOpen, setEditOpen] = useState(false);

  // Lifecycle modals
  const [publishDialogOpen, setPublishDialogOpen] = useState(false);
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Student results pagination & search
  const [resultsPage, setResultsPage] = useState(1);
  const [studentSearch, setStudentSearch] = useState('');

  function formatDate(iso: string | null | undefined): string {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      if (!Number.isFinite(d.getTime())) return '—';
      return new Intl.DateTimeFormat('vi-VN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(d);
    } catch {
      return '—';
    }
  }

  function isOverdue(iso: string | null | undefined): boolean {
    if (!iso) return false;
    const d = new Date(iso);
    return Number.isFinite(d.getTime()) && d.getTime() < now;
  }

  // Load assignment detail
  const loadAssignment = useCallback(() => {
    return session.authenticated(async (token) => {
      const res = await api.teacherAssignmentDetail(token, assignmentId);
      return res.data;
    });
  }, [session, assignmentId]);

  const assignmentResource = useResource(
    loadAssignment,
    `teacher:assignment:${assignmentId}:${refreshKey}`,
  );

  // Load student results
  const loadResults = useCallback(() => {
    return session.authenticated(async (token) => {
      const res = await api.teacherAssignmentResults(
        token,
        assignmentId,
        resultsPage,
        20,
      );
      return {
        results: res.data,
        meta: res.meta ?? null,
      };
    });
  }, [session, assignmentId, resultsPage]);

  const resultsResource = useResource(
    loadResults,
    `teacher:assignment-results:${assignmentId}:${resultsPage}:${refreshKey}`,
  );

  const assignment = localAssignment ?? assignmentResource.data;

  // Publish handler
  async function handlePublish() {
    if (!session || !assignment || actionBusy) return;
    setActionBusy(true);
    setActionError(null);

    try {
      const res = await session.authenticated(async (token) =>
        api.publishAssignment(token, assignment.id),
      );
      setLocalAssignment(res.data);
      setPublishDialogOpen(false);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setActionError(err.message || 'Không thể giao bài tập.');
      } else {
        setActionError('Lỗi kết nối khi giao bài tập.');
      }
    } finally {
      setActionBusy(false);
    }
  }

  // Archive handler
  async function handleArchive() {
    if (!session || !assignment || actionBusy) return;
    setActionBusy(true);
    setActionError(null);

    try {
      const res = await session.authenticated(async (token) =>
        api.archiveAssignment(token, assignment.id),
      );
      setLocalAssignment(res.data);
      setArchiveDialogOpen(false);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setActionError(err.message || 'Không thể lưu trữ bài tập.');
      } else {
        setActionError('Lỗi kết nối khi lưu trữ bài tập.');
      }
    } finally {
      setActionBusy(false);
    }
  }

  if (assignmentResource.loading && !assignment) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Card className="rounded-2xl border border-border/80 p-6 space-y-4">
          <Skeleton className="h-7 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-20 w-full" />
        </Card>
      </div>
    );
  }

  if (assignmentResource.error && !assignment) {
    return (
      <div className="space-y-6">
        <Link
          href="/teacher/assignments"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-muted hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="size-4" />
          <span>Quay lại danh sách bài tập</span>
        </Link>
        <ErrorNotice
          error={assignmentResource.error}
          onRetry={assignmentResource.retry}
        />
      </div>
    );
  }

  if (!assignment) return null;

  const overdue = isOverdue(assignment.dueAt);
  const results = resultsResource.data?.results ?? [];
  const resultsMeta = resultsResource.data?.meta ?? null;

  const filteredResults = results.filter((item) => {
    if (!studentSearch.trim()) return true;
    return item.student.displayName
      .toLowerCase()
      .includes(studentSearch.trim().toLowerCase());
  });

  // Calculate summary counts
  const totalAssigned = results.length;
  const completedCount = results.filter(
    (r) => r.progress.state === 'COMPLETED',
  ).length;
  const inProgressCount = results.filter(
    (r) => r.progress.state === 'IN_PROGRESS',
  ).length;
  const notStartedCount = results.filter(
    (r) => r.progress.state === 'AVAILABLE',
  ).length;
  const passedCount = results.filter((r) => r.progress.passed === true).length;

  return (
    <div className="space-y-6">
      {/* Back link */}
      <div>
        <Link
          href="/teacher/assignments"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-muted hover:text-foreground transition-colors"
        >
          <ArrowLeft aria-hidden className="size-4" />
          <span>Tất cả bài tập</span>
        </Link>
      </div>

      {/* Hero / Header Card */}
      <Card className="rounded-2xl border border-border/80 bg-surface p-6 shadow-card space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              {assignment.status === 'PUBLISHED' ? (
                <Badge
                  variant="outline"
                  className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 font-semibold gap-1"
                >
                  <CheckCircle2 aria-hidden className="size-3.5" />
                  <span>Đã giao</span>
                </Badge>
              ) : assignment.status === 'DRAFT' ? (
                <Badge
                  variant="outline"
                  className="border-amber-500/30 bg-amber-500/10 text-amber-600 font-semibold gap-1"
                >
                  <Clock aria-hidden className="size-3.5" />
                  <span>Bản nháp</span>
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="border-muted-foreground/30 bg-muted text-muted-foreground font-semibold gap-1"
                >
                  <Archive aria-hidden className="size-3.5" />
                  <span>Đã lưu trữ</span>
                </Badge>
              )}

              {overdue && assignment.status === 'PUBLISHED' && (
                <Badge
                  variant="outline"
                  className="border-destructive/30 bg-destructive/10 text-destructive font-semibold"
                >
                  Đã hết hạn
                </Badge>
              )}

              {assignment.targetCefrLevel && (
                <Badge
                  variant="secondary"
                  className="font-mono text-xs font-bold"
                >
                  CEFR {assignment.targetCefrLevel}
                </Badge>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              {assignment.title}
            </h1>

            {assignment.instructions && (
              <p className="text-sm text-text-muted leading-relaxed max-w-3xl">
                {assignment.instructions}
              </p>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {assignment.status === 'DRAFT' && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setEditOpen(true)}
                  className="gap-1.5 h-9"
                >
                  <Pencil aria-hidden className="size-4" />
                  <span>Chỉnh sửa</span>
                </Button>

                <Button
                  size="sm"
                  onClick={() => {
                    setActionError(null);
                    setPublishDialogOpen(true);
                  }}
                  className="gap-1.5 h-9 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <Send aria-hidden className="size-4" />
                  <span>Giao bài tập</span>
                </Button>
              </>
            )}

            {assignment.status !== 'ARCHIVED' && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setActionError(null);
                  setArchiveDialogOpen(true);
                }}
                className="gap-1.5 h-9 text-text-muted hover:text-destructive hover:border-destructive/40"
              >
                <Archive aria-hidden className="size-4" />
                <span>Lưu trữ</span>
              </Button>
            )}
          </div>
        </div>

        {/* Configuration details grid */}
        <div className="grid gap-3 pt-3 border-t border-border/60 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          {/* Topic */}
          <div className="space-y-1 rounded-xl border border-border/50 bg-muted/20 p-3">
            <span className="text-text-muted font-medium flex items-center gap-1.5">
              <BookOpen aria-hidden className="size-3.5 text-primary" />
              Chủ đề bài học
            </span>
            <p className="text-sm font-semibold text-foreground truncate">
              {assignment.topic?.title ?? 'Không xác định'}
            </p>
            {assignment.topic && (
              <p className="text-[11px] text-text-muted">
                CEFR {assignment.topic.cefrLevel}
              </p>
            )}
          </div>

          {/* Due date */}
          <div className="space-y-1 rounded-xl border border-border/50 bg-muted/20 p-3">
            <span className="text-text-muted font-medium flex items-center gap-1.5">
              <Calendar aria-hidden className="size-3.5" />
              Hạn hoàn thành
            </span>
            <p
              className={`text-sm font-semibold ${overdue ? 'text-destructive' : 'text-foreground'}`}
            >
              {formatDate(assignment.dueAt)}
            </p>
            <p className="text-[11px] text-text-muted">
              {overdue
                ? 'Học viên không thể nộp bài trễ'
                : 'Đang trong thời hạn làm bài'}
            </p>
          </div>

          {/* Criteria */}
          <div className="space-y-1 rounded-xl border border-border/50 bg-muted/20 p-3">
            <span className="text-text-muted font-medium flex items-center gap-1.5">
              <ClipboardCheck
                aria-hidden
                className="size-3.5 text-emerald-600"
              />
              Quy định làm bài
            </span>
            <p className="text-sm font-semibold text-foreground">
              Tối đa {assignment.maxRuns} lượt làm
            </p>
            <p className="text-[11px] text-text-muted">
              Điểm đạt yêu cầu:{' '}
              <span className="font-semibold text-foreground">
                {assignment.passPercent}%
              </span>
            </p>
          </div>

          {/* Targets */}
          <div className="space-y-1 rounded-xl border border-border/50 bg-muted/20 p-3">
            <span className="text-text-muted font-medium flex items-center gap-1.5">
              <Users aria-hidden className="size-3.5" />
              Đối tượng giao bài
            </span>
            <p className="text-sm font-semibold text-foreground">
              {assignment.classroomTargets?.length ?? 0} lớp học ·{' '}
              {assignment.studentTargets?.length ?? 0} học viên
            </p>
            <p className="text-[11px] text-text-muted truncate">
              {assignment.classroomTargets &&
              assignment.classroomTargets.length > 0
                ? assignment.classroomTargets
                    .map((c) => c.classroom.name)
                    .join(', ')
                : 'Chỉ giao trực tiếp cho học viên'}
            </p>
          </div>
        </div>
      </Card>

      {/* Progress & Results Section */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <span>Tiến độ và Kết quả học viên</span>
              <Badge variant="outline" className="text-xs font-mono">
                {totalAssigned} học viên
              </Badge>
            </h2>
            <p className="text-xs text-text-muted">
              Theo dõi số lượt làm bài, trạng thái hoàn thành và điểm số cao
              nhất của từng học viên.
            </p>
          </div>

          {/* Search student */}
          <div className="relative w-full sm:w-64">
            <Search
              aria-hidden
              className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-text-muted"
            />
            <Input
              placeholder="Tìm theo tên học viên…"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              size="sm"
              className="pl-9"
            />
          </div>
        </div>

        {/* Metric summary badges */}
        {totalAssigned > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card className="rounded-xl border border-border/60 bg-surface p-3.5 text-center shadow-2xs">
              <span className="text-xs text-text-muted">Hoàn thành</span>
              <p className="text-xl font-extrabold text-emerald-600">
                {completedCount}
              </p>
            </Card>
            <Card className="rounded-xl border border-border/60 bg-surface p-3.5 text-center shadow-2xs">
              <span className="text-xs text-text-muted">Đang làm dở</span>
              <p className="text-xl font-extrabold text-amber-600">
                {inProgressCount}
              </p>
            </Card>
            <Card className="rounded-xl border border-border/60 bg-surface p-3.5 text-center shadow-2xs">
              <span className="text-xs text-text-muted">Chưa bắt đầu</span>
              <p className="text-xl font-extrabold text-text-muted">
                {notStartedCount}
              </p>
            </Card>
            <Card className="rounded-xl border border-border/60 bg-surface p-3.5 text-center shadow-2xs">
              <span className="text-xs text-text-muted">Đã đạt tiêu chuẩn</span>
              <p className="text-xl font-extrabold text-primary">
                {passedCount}
              </p>
            </Card>
          </div>
        )}

        {/* Results Error */}
        {resultsResource.error && (
          <ErrorNotice
            error={resultsResource.error}
            onRetry={resultsResource.retry}
          />
        )}

        {/* Results Loading Skeleton */}
        {resultsResource.loading ? (
          <Card className="rounded-2xl border border-border/80 p-5 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="flex items-center justify-between py-2 border-b border-border/40"
              >
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 w-20" />
              </div>
            ))}
          </Card>
        ) : filteredResults.length === 0 ? (
          /* Empty Results State */
          <Card className="rounded-2xl border border-border/80 p-8 text-center shadow-card">
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-muted text-text-muted mb-3">
              <Users aria-hidden className="size-6" />
            </div>
            <h3 className="text-sm font-bold text-foreground">
              {studentSearch.trim()
                ? 'Không tìm thấy học viên phù hợp'
                : 'Chưa có dữ liệu học viên'}
            </h3>
            <p className="mt-1 text-xs text-text-muted max-w-sm mx-auto">
              {studentSearch.trim()
                ? 'Hãy thử tìm kiếm với tên hoặc từ khóa khác.'
                : assignment.status === 'DRAFT'
                  ? 'Bài tập đang ở trạng thái Bản nháp. Hãy bấm "Giao bài tập" để học viên có thể nhận và làm bài.'
                  : 'Học viên được giao bài tập này sẽ hiển thị tiến độ tại đây ngay khi có danh sách.'}
            </p>
          </Card>
        ) : (
          /* Student Results Table / Card view */
          <Card className="rounded-2xl border border-border/80 bg-surface shadow-card overflow-hidden">
            {/* Desktop Table View */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border/60 bg-muted/30 text-text-muted font-semibold">
                    <th scope="col" className="px-5 py-3">
                      Học viên
                    </th>
                    <th scope="col" className="px-5 py-3">
                      Trạng thái
                    </th>
                    <th scope="col" className="px-5 py-3">
                      Lượt làm bài
                    </th>
                    <th scope="col" className="px-5 py-3">
                      Điểm cao nhất
                    </th>
                    <th scope="col" className="px-5 py-3">
                      Kết quả
                    </th>
                    <th scope="col" className="px-5 py-3">
                      Hoàn thành lúc
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {filteredResults.map((item) => {
                    const p = item.progress;
                    return (
                      <tr
                        key={item.student.id}
                        className="hover:bg-muted/15 transition-colors"
                      >
                        <td className="px-5 py-3.5 font-semibold text-foreground">
                          {item.student.displayName}
                        </td>
                        <td className="px-5 py-3.5">
                          {p.state === 'COMPLETED' ? (
                            <Badge
                              variant="outline"
                              className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 font-semibold gap-1 text-[11px]"
                            >
                              <CheckCircle2 aria-hidden className="size-3" />
                              <span>Hoàn thành</span>
                            </Badge>
                          ) : p.state === 'IN_PROGRESS' ? (
                            <Badge
                              variant="outline"
                              className="border-amber-500/30 bg-amber-500/10 text-amber-600 font-semibold gap-1 text-[11px]"
                            >
                              <Clock aria-hidden className="size-3" />
                              <span>Đang làm dở</span>
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="border-muted bg-muted/40 text-muted-foreground font-semibold text-[11px]"
                            >
                              Chưa làm
                            </Badge>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-text-muted font-medium">
                          {p.runsStarted} / {assignment.maxRuns}
                        </td>
                        <td className="px-5 py-3.5 font-mono font-bold text-foreground">
                          {p.percent != null ? `${p.percent}%` : '—'}
                          {p.bestScore != null && (
                            <span className="text-[11px] text-text-muted font-normal ml-1">
                              ({p.bestScore}đ)
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          {p.passed === true ? (
                            <Badge
                              variant="outline"
                              className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 font-semibold text-[11px]"
                            >
                              ĐẠT
                            </Badge>
                          ) : p.passed === false ? (
                            <Badge
                              variant="outline"
                              className="border-destructive/30 bg-destructive/10 text-destructive font-semibold text-[11px]"
                            >
                              CHƯA ĐẠT
                            </Badge>
                          ) : (
                            <span className="text-text-muted">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-text-muted">
                          {formatDate(p.completedAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards View */}
            <div className="sm:hidden divide-y divide-border/40">
              {filteredResults.map((item) => {
                const p = item.progress;
                return (
                  <div key={item.student.id} className="p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-foreground">
                        {item.student.displayName}
                      </span>
                      {p.state === 'COMPLETED' ? (
                        <Badge
                          variant="outline"
                          className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 font-semibold text-[11px]"
                        >
                          Hoàn thành
                        </Badge>
                      ) : p.state === 'IN_PROGRESS' ? (
                        <Badge
                          variant="outline"
                          className="border-amber-500/30 bg-amber-500/10 text-amber-600 font-semibold text-[11px]"
                        >
                          Đang làm
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="text-muted-foreground text-[11px]"
                        >
                          Chưa làm
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-text-muted">
                      <span>
                        Lượt: {p.runsStarted} / {assignment.maxRuns}
                      </span>
                      <span>
                        Điểm:{' '}
                        <span className="font-bold text-foreground">
                          {p.percent != null ? `${p.percent}%` : '—'}
                        </span>
                        {p.passed === true && (
                          <span className="ml-1 text-emerald-600 font-semibold">
                            (Đạt)
                          </span>
                        )}
                        {p.passed === false && (
                          <span className="ml-1 text-destructive font-semibold">
                            (Chưa đạt)
                          </span>
                        )}
                      </span>
                    </div>
                    {p.completedAt && (
                      <p className="text-[11px] text-text-muted">
                        Nộp lúc: {formatDate(p.completedAt)}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {/* Results Pagination */}
        {resultsMeta && resultsMeta.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border/60 pt-4">
            <p className="text-xs text-text-muted">
              Trang{' '}
              <span className="font-semibold text-foreground">
                {resultsMeta.page}
              </span>{' '}
              /{' '}
              <span className="font-semibold text-foreground">
                {resultsMeta.totalPages}
              </span>
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setResultsPage((p) => Math.max(1, p - 1))}
                disabled={resultsMeta.page <= 1}
                className="gap-1 h-8 px-2.5 text-xs"
              >
                <ChevronLeft aria-hidden className="size-3.5" />
                <span>Trước</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setResultsPage((p) => Math.min(resultsMeta.totalPages, p + 1))
                }
                disabled={resultsMeta.page >= resultsMeta.totalPages}
                className="gap-1 h-8 px-2.5 text-xs"
              >
                <span>Sau</span>
                <ChevronRight aria-hidden className="size-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Edit Dialog (DRAFT only) */}
      {assignment.status === 'DRAFT' && (
        <EditAssignmentDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          assignment={assignment}
          onSuccess={(updated) => {
            setLocalAssignment(updated);
            setRefreshKey((k) => k + 1);
          }}
        />
      )}

      {/* Publish Confirmation Dialog */}
      <Dialog open={publishDialogOpen} onOpenChange={setPublishDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-foreground">
              <Send aria-hidden className="size-5 text-emerald-600" />
              <span>Xác nhận giao bài tập</span>
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed text-text-muted">
              Giao bài tập sẽ kích hoạt bài tập và chuyển trạng thái sang{' '}
              <strong className="text-foreground">ĐÃ GIAO</strong>. Học viên
              trong các lớp được chọn sẽ nhìn thấy bài tập trong mục Bài tập
              được giao và có thể bắt đầu làm bài.
            </DialogDescription>
          </DialogHeader>

          {actionError && (
            <Alert variant="destructive" className="py-2.5">
              <AlertCircle className="size-4" />
              <AlertDescription className="text-xs">
                {actionError}
              </AlertDescription>
            </Alert>
          )}

          <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
            <p className="font-semibold mb-1">Lưu ý quan trọng:</p>
            <p>
              Sau khi giao bài tập thành công, cấu hình bài tập (chủ đề, hạn
              nộp, tiêu chí đạt) sẽ được khóa cố định để đảm bảo tính công bằng
              và toàn vẹn kết quả của học viên.
            </p>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={actionBusy}
              onClick={() => setPublishDialogOpen(false)}
            >
              Hủy bỏ
            </Button>
            <Button
              type="button"
              disabled={actionBusy}
              onClick={() => void handlePublish()}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {actionBusy ? 'Đang giao bài…' : 'Xác nhận giao bài'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Archive Confirmation Dialog */}
      <Dialog open={archiveDialogOpen} onOpenChange={setArchiveDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-foreground">
              <Archive aria-hidden className="size-5 text-text-muted" />
              <span>Xác nhận lưu trữ bài tập</span>
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed text-text-muted">
              Lưu trữ bài tập sẽ ngăn học viên bắt đầu lượt làm bài mới. Toàn bộ
              lịch sử và kết quả bài làm của học viên trước đây vẫn được lưu trữ
              và hiển thị đầy đủ cho bạn xem lại.
            </DialogDescription>
          </DialogHeader>

          {actionError && (
            <Alert variant="destructive" className="py-2.5">
              <AlertCircle className="size-4" />
              <AlertDescription className="text-xs">
                {actionError}
              </AlertDescription>
            </Alert>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={actionBusy}
              onClick={() => setArchiveDialogOpen(false)}
            >
              Hủy bỏ
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={actionBusy}
              onClick={() => void handleArchive()}
            >
              {actionBusy ? 'Đang lưu trữ…' : 'Xác nhận lưu trữ'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
