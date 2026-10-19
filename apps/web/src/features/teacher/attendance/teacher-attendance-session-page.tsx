'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import type {
  AttendanceDetailView,
  AttendanceRosterItem,
  AttendanceStatus,
} from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { CloseAttendanceDialog } from './close-attendance-dialog';
import {
  ArrowLeft,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  Clock3,
  HelpCircle,
  Lock,
  MessageSquare,
  RotateCcw,
  AlertCircle,
  Loader2,
  Users,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
} from 'lucide-react';

interface TeacherAttendanceSessionPageProps {
  sessionId: string;
}

function formatLocalDateTime(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  try {
    const d = new Date(isoString);
    if (!Number.isFinite(d.getTime())) return isoString;
    return new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'full',
      timeStyle: 'short',
    }).format(d);
  } catch {
    return isoString;
  }
}

export function TeacherAttendanceSessionPage({
  sessionId,
}: TeacherAttendanceSessionPageProps) {
  const { session } = useAuth();
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);

  // Close dialog state
  const [closeDialogOpen, setCloseDialogOpen] = useState(false);

  // Marking in-flight tracking
  const [markingStudentId, setMarkingStudentId] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});

  // Local note draft state per student
  const [activeNoteStudentId, setActiveNoteStudentId] = useState<string | null>(
    null,
  );
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const loadDetail = useCallback(() => {
    return session.authenticated(async (token) => {
      const res = await api.teacherAttendanceDetail(token, sessionId, page, 20);
      return res.data;
    });
  }, [session, sessionId, page]);

  const resource = useResource(
    loadDetail,
    `teacher:attendance:${sessionId}:p${page}:${refreshKey}`,
  );

  async function handleMark(
    studentId: string,
    status: AttendanceStatus,
    note?: string | null,
  ) {
    if (markingStudentId) return;
    setMarkingStudentId(studentId);
    setRowErrors((prev) => {
      const copy = { ...prev };
      delete copy[studentId];
      return copy;
    });

    try {
      await session.authenticated(async (token) =>
        api.markAttendance(token, sessionId, studentId, {
          status,
          note,
        }),
      );
      // Refresh session detail to sync summary and roster
      setRefreshKey((k) => k + 1);
      setActiveNoteStudentId(null);
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 409) {
          setRowErrors((prev) => ({
            ...prev,
            [studentId]:
              'Buổi điểm danh đã đóng hoặc lớp học đã lưu trữ. Không thể ghi điểm danh.',
          }));
        } else {
          setRowErrors((prev) => ({
            ...prev,
            [studentId]: err.message || 'Không thể lưu điểm danh.',
          }));
        }
      } else {
        setRowErrors((prev) => ({
          ...prev,
          [studentId]: 'Lỗi kết nối mạng.',
        }));
      }
    } finally {
      setMarkingStudentId(null);
    }
  }

  if (resource.loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Skeleton className="h-9 w-24 rounded-lg" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-8 w-72" />
          <Skeleton className="h-4 w-48" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  }

  if (resource.error || !resource.data) {
    const isForbidden =
      resource.error instanceof ApiClientError && resource.error.status === 403;
    const isNotFound =
      resource.error instanceof ApiClientError && resource.error.status === 404;

    return (
      <div className="space-y-6">
        <Button asChild variant="ghost" size="sm" className="gap-1.5 text-xs">
          <Link href="/teacher/classrooms">
            <ArrowLeft aria-hidden className="size-3.5" />
            <span>Quay lại lớp học</span>
          </Link>
        </Button>

        <Card className="rounded-2xl border border-border/80 bg-surface p-8 text-center max-w-md mx-auto space-y-4 shadow-card">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            {isForbidden ? (
              <ShieldAlert aria-hidden className="size-6" />
            ) : (
              <AlertCircle aria-hidden className="size-6" />
            )}
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-foreground">
              {isNotFound
                ? 'Không tìm thấy buổi điểm danh'
                : isForbidden
                  ? '403 — Không có quyền truy cập'
                  : 'Lỗi tải dữ liệu buổi điểm danh'}
            </h1>
            <p className="text-xs text-text-muted leading-relaxed">
              {isNotFound
                ? 'Buổi điểm danh này không tồn tại hoặc bạn không phải là giáo viên sở hữu.'
                : isForbidden
                  ? 'Bạn không có quyền quản lý buổi điểm danh này.'
                  : resource.error instanceof ApiClientError
                    ? resource.error.message
                    : 'Đã xảy ra lỗi mạng khi kết nối tới máy chủ.'}
            </p>
          </div>
          <div className="pt-2 flex justify-center gap-3">
            <Button asChild variant="outline" size="sm">
              <Link href="/teacher/classrooms">Về danh sách lớp học</Link>
            </Button>
            {!isNotFound && !isForbidden && (
              <Button
                size="sm"
                onClick={() => setRefreshKey((k) => k + 1)}
                className="gap-1.5"
              >
                <RotateCcw aria-hidden className="size-3.5" />
                <span>Thử lại</span>
              </Button>
            )}
          </div>
        </Card>
      </div>
    );
  }

  const {
    session: sess,
    summary,
    roster,
  } = resource.data as AttendanceDetailView;
  const isClosed = sess.status === 'CLOSED';

  return (
    <div className="space-y-6">
      {/* Top navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="gap-1.5 text-xs text-text-muted hover:text-foreground"
        >
          <Link href={`/teacher/classrooms/${sess.classroomId}`}>
            <ArrowLeft aria-hidden className="size-3.5" />
            <span>Về trang lớp học</span>
          </Link>
        </Button>

        {isClosed ? (
          <Badge
            variant="outline"
            className="gap-1.5 text-xs py-1 px-3 border-border/80 bg-muted/40 text-text-muted"
          >
            <Lock aria-hidden className="size-3.5" />
            <span>Đã đóng lúc: {formatLocalDateTime(sess.closedAt)}</span>
          </Badge>
        ) : (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setCloseDialogOpen(true)}
            className="gap-1.5 text-xs"
          >
            <Lock aria-hidden className="size-3.5" />
            <span>Đóng buổi điểm danh</span>
          </Button>
        )}
      </div>

      {/* Session Hero Header */}
      <Card className="rounded-2xl border border-border/80 bg-surface p-6 shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-black tracking-tight text-foreground">
                {sess.title}
              </h1>
              {isClosed ? (
                <Badge
                  variant="outline"
                  className="gap-1 text-xs border-zinc-400 text-zinc-600 dark:text-zinc-400"
                >
                  <Lock aria-hidden className="size-3" />
                  Chế độ chỉ đọc
                </Badge>
              ) : (
                <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-xs">
                  Đang điểm danh (Mở)
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-4 text-xs text-text-muted flex-wrap pt-1">
              <span className="flex items-center gap-1.5 text-foreground font-medium">
                <Clock aria-hidden className="size-3.5 text-primary" />
                Thời gian: {formatLocalDateTime(sess.startsAt)}
              </span>
              <span className="flex items-center gap-1.5">
                <Calendar aria-hidden className="size-3.5" />
                Tạo lúc: {formatLocalDateTime(sess.createdAt)}
              </span>
            </div>
          </div>
        </div>

        {isClosed && (
          <Alert className="border-border bg-muted/30 text-xs text-text-muted">
            <Lock aria-hidden className="size-4 text-text-muted" />
            <AlertDescription>
              Buổi điểm danh này đã được đóng và đang ở{' '}
              <strong>chế độ chỉ đọc</strong>. Toàn bộ bản ghi đã được cố định
              và không thể thay đổi.
            </AlertDescription>
          </Alert>
        )}
      </Card>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="rounded-xl border border-border/70 bg-surface p-4 shadow-2xs space-y-1">
          <span className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">
            Tổng học viên
          </span>
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-black text-foreground">
              {summary.total}
            </span>
            <span className="text-xs text-text-muted">bạn</span>
          </div>
        </Card>

        <Card className="rounded-xl border border-border/70 bg-surface p-4 shadow-2xs space-y-1">
          <span className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">
            Chưa điểm danh
          </span>
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-black text-text-muted">
              {summary.unmarked}
            </span>
            <span className="text-xs text-text-muted">bạn</span>
          </div>
        </Card>

        <Card className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 shadow-2xs space-y-1">
          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
            Có mặt
          </span>
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-black text-emerald-600">
              {summary.present}
            </span>
            <span className="text-xs text-emerald-700/70">bạn</span>
          </div>
        </Card>

        <Card className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 shadow-2xs space-y-1">
          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
            Đi muộn
          </span>
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-black text-amber-600">
              {summary.late}
            </span>
            <span className="text-xs text-amber-700/70">bạn</span>
          </div>
        </Card>

        <Card className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-4 shadow-2xs space-y-1">
          <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 uppercase tracking-wider">
            Có phép
          </span>
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-black text-sky-600">
              {summary.excused}
            </span>
            <span className="text-xs text-sky-700/70">bạn</span>
          </div>
        </Card>

        <Card className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 shadow-2xs space-y-1">
          <span className="text-[11px] font-semibold text-destructive uppercase tracking-wider">
            Vắng mặt
          </span>
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-black text-destructive">
              {summary.absent}
            </span>
            <span className="text-xs text-destructive/70">bạn</span>
          </div>
        </Card>
      </div>

      {/* Roster Section */}
      <Card className="rounded-2xl border border-border/80 bg-surface p-5 sm:p-6 shadow-card space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <h2 className="text-base font-bold text-foreground flex items-center gap-2">
              <Users aria-hidden className="size-4 text-primary" />
              Danh sách học viên điểm danh
            </h2>
            <p className="text-xs text-text-muted">
              {isClosed
                ? 'Danh sách ở chế độ chỉ đọc. Học viên không có bản ghi được hiển thị là Chưa điểm danh.'
                : 'Bấm chọn trạng thái điểm danh cho từng học viên. Dữ liệu được lưu tự động lên máy chủ.'}
            </p>
          </div>
          <span className="text-xs text-text-muted">
            Trang {roster.meta.page} / {roster.meta.totalPages || 1}
          </span>
        </div>

        {roster.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border py-12 text-center space-y-2">
            <Users aria-hidden className="size-8 mx-auto text-text-muted/60" />
            <h3 className="text-sm font-semibold text-foreground">
              Lớp học chưa có học viên nào
            </h3>
            <p className="text-xs text-text-muted max-w-sm mx-auto">
              Chưa có học viên nào tham gia lớp học này để điểm danh.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {roster.items.map((item: AttendanceRosterItem) => {
              const currentStatus = item.record?.status ?? null;
              const currentNote = item.record?.note ?? '';
              const isMarking = markingStudentId === item.student.id;
              const rowError = rowErrors[item.student.id];
              const isNoteOpen = activeNoteStudentId === item.student.id;
              const draftNote =
                noteDrafts[item.student.id] !== undefined
                  ? noteDrafts[item.student.id]
                  : currentNote;

              return (
                <div
                  key={item.student.id}
                  data-testid={`roster-row-${item.student.id}`}
                  className="rounded-xl border border-border/70 bg-card p-4 transition-colors space-y-3 hover:border-border"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    {/* Student Info */}
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-foreground">
                          {item.student.displayName}
                        </span>
                        {/* Current Status Badge */}
                        {currentStatus === null ? (
                          <Badge
                            variant="outline"
                            className="text-[11px] text-text-muted border-border font-normal"
                          >
                            Chưa điểm danh
                          </Badge>
                        ) : currentStatus === 'PRESENT' ? (
                          <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[11px] gap-1">
                            <CheckCircle2 aria-hidden className="size-3" />
                            Có mặt
                          </Badge>
                        ) : currentStatus === 'LATE' ? (
                          <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-[11px] gap-1">
                            <Clock3 aria-hidden className="size-3" />
                            Đi muộn
                          </Badge>
                        ) : currentStatus === 'EXCUSED' ? (
                          <Badge className="bg-sky-500/10 text-sky-600 border-sky-500/20 text-[11px] gap-1">
                            <HelpCircle aria-hidden className="size-3" />
                            Có phép
                          </Badge>
                        ) : (
                          <Badge className="bg-destructive/10 text-destructive border-destructive/20 text-[11px] gap-1">
                            <XCircle aria-hidden className="size-3" />
                            Vắng mặt
                          </Badge>
                        )}
                      </div>

                      {/* Display existing note if closed and note exists */}
                      {isClosed && currentNote && (
                        <p className="text-xs text-text-muted italic flex items-center gap-1.5 pt-0.5">
                          <MessageSquare
                            aria-hidden
                            className="size-3 text-text-muted/70"
                          />
                          Ghi chú: {currentNote}
                        </p>
                      )}
                    </div>

                    {/* Marking Controls (Disabled when Closed) */}
                    <div className="flex items-center gap-1.5 flex-wrap self-end sm:self-auto">
                      {isClosed ? (
                        <span className="text-xs text-text-muted italic">
                          (Đã khóa)
                        </span>
                      ) : (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant={
                              currentStatus === 'PRESENT'
                                ? 'default'
                                : 'outline'
                            }
                            disabled={isMarking}
                            onClick={() =>
                              handleMark(
                                item.student.id,
                                'PRESENT',
                                draftNote ? draftNote : undefined,
                              )
                            }
                            className={`h-8 px-2.5 text-xs gap-1 ${
                              currentStatus === 'PRESENT'
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                : 'hover:border-emerald-500 hover:text-emerald-600'
                            }`}
                          >
                            <CheckCircle2 aria-hidden className="size-3.5" />
                            <span>Có mặt</span>
                          </Button>

                          <Button
                            type="button"
                            size="sm"
                            variant={
                              currentStatus === 'LATE' ? 'default' : 'outline'
                            }
                            disabled={isMarking}
                            onClick={() =>
                              handleMark(
                                item.student.id,
                                'LATE',
                                draftNote ? draftNote : undefined,
                              )
                            }
                            className={`h-8 px-2.5 text-xs gap-1 ${
                              currentStatus === 'LATE'
                                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                                : 'hover:border-amber-500 hover:text-amber-600'
                            }`}
                          >
                            <Clock3 aria-hidden className="size-3.5" />
                            <span>Đi muộn</span>
                          </Button>

                          <Button
                            type="button"
                            size="sm"
                            variant={
                              currentStatus === 'EXCUSED'
                                ? 'default'
                                : 'outline'
                            }
                            disabled={isMarking}
                            onClick={() =>
                              handleMark(
                                item.student.id,
                                'EXCUSED',
                                draftNote ? draftNote : undefined,
                              )
                            }
                            className={`h-8 px-2.5 text-xs gap-1 ${
                              currentStatus === 'EXCUSED'
                                ? 'bg-sky-600 hover:bg-sky-700 text-white'
                                : 'hover:border-sky-500 hover:text-sky-600'
                            }`}
                          >
                            <HelpCircle aria-hidden className="size-3.5" />
                            <span>Có phép</span>
                          </Button>

                          <Button
                            type="button"
                            size="sm"
                            variant={
                              currentStatus === 'ABSENT' ? 'default' : 'outline'
                            }
                            disabled={isMarking}
                            onClick={() =>
                              handleMark(
                                item.student.id,
                                'ABSENT',
                                draftNote ? draftNote : undefined,
                              )
                            }
                            className={`h-8 px-2.5 text-xs gap-1 ${
                              currentStatus === 'ABSENT'
                                ? 'bg-destructive hover:bg-destructive/90 text-white'
                                : 'hover:border-destructive hover:text-destructive'
                            }`}
                          >
                            <XCircle aria-hidden className="size-3.5" />
                            <span>Vắng</span>
                          </Button>

                          {/* Toggle Note Input */}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={isMarking}
                            onClick={() =>
                              setActiveNoteStudentId((cur) =>
                                cur === item.student.id
                                  ? null
                                  : item.student.id,
                              )
                            }
                            title="Thêm hoặc sửa ghi chú cho học viên"
                            className={`h-8 px-2 text-xs gap-1 text-text-muted hover:text-foreground ${
                              currentNote ? 'text-primary font-medium' : ''
                            }`}
                          >
                            <MessageSquare aria-hidden className="size-3.5" />
                            <span className="hidden sm:inline">
                              {currentNote ? 'Ghi chú' : '+ Ghi chú'}
                            </span>
                          </Button>

                          {isMarking && (
                            <Loader2
                              aria-hidden
                              className="size-4 animate-spin text-primary ml-1"
                            />
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Inline Error for this row */}
                  {rowError && (
                    <Alert variant="destructive" className="py-2 text-xs">
                      <AlertCircle aria-hidden className="size-3.5" />
                      <AlertDescription>{rowError}</AlertDescription>
                    </Alert>
                  )}

                  {/* Note Editing Row (Open when toggled) */}
                  {!isClosed && isNoteOpen && (
                    <div className="pt-2 border-t border-border/60 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <Input
                        placeholder="Nhập ghi chú cho học viên (tối đa 500 ký tự)..."
                        value={draftNote}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({
                            ...prev,
                            [item.student.id]: e.target.value,
                          }))
                        }
                        maxLength={500}
                        size="sm"
                        className="flex-1"
                        disabled={isMarking}
                      />
                      <div className="flex items-center gap-1.5 self-end sm:self-auto">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            if (!currentStatus) {
                              setRowErrors((prev) => ({
                                ...prev,
                                [item.student.id]:
                                  'Vui lòng chọn trạng thái điểm danh trước khi lưu ghi chú.',
                              }));
                              return;
                            }
                            handleMark(
                              item.student.id,
                              currentStatus,
                              draftNote ? draftNote : null,
                            );
                          }}
                          disabled={isMarking}
                          className="h-8 text-xs px-3"
                        >
                          Lưu ghi chú
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setActiveNoteStudentId(null)}
                          className="h-8 text-xs"
                        >
                          Đóng
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination controls */}
        {roster.meta.totalPages > 1 && (
          <div className="pt-4 flex items-center justify-between border-t border-border/60">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="gap-1 text-xs"
            >
              <ChevronLeft aria-hidden className="size-3.5" />
              <span>Trang trước</span>
            </Button>
            <span className="text-xs text-text-muted">
              Trang {page} / {roster.meta.totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= roster.meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="gap-1 text-xs"
            >
              <span>Trang sau</span>
              <ChevronRight aria-hidden className="size-3.5" />
            </Button>
          </div>
        )}
      </Card>

      {/* Close Confirmation Dialog */}
      <CloseAttendanceDialog
        sessionData={sess}
        open={closeDialogOpen}
        onOpenChange={setCloseDialogOpen}
        onSuccess={() => {
          setRefreshKey((k) => k + 1);
        }}
      />
    </div>
  );
}
