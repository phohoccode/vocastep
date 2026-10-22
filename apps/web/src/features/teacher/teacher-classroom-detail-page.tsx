'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import type { ClassroomTeacherView } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ErrorNotice } from '@/components/ui';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EditClassroomDialog } from './edit-classroom-dialog';
import { JoinCodePanel } from './join-code-panel';
import { RosterPanel } from './roster-panel';
import { AttendanceSessionsPanel } from './attendance/attendance-sessions-panel';
import {
  ArrowLeft,
  BarChart3,
  Pencil,
  Archive,
  ArchiveRestore,
  CheckCircle2,
  Calendar,
  AlertCircle,
  GraduationCap,
  Users,
} from 'lucide-react';

interface TeacherClassroomDetailPageProps {
  classroomId: string;
}

export function TeacherClassroomDetailPage({
  classroomId,
}: TeacherClassroomDetailPageProps) {
  const { session } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [localClassroom, setLocalClassroom] =
    useState<ClassroomTeacherView | null>(null);

  // Edit dialog state
  const [editOpen, setEditOpen] = useState(false);

  // Lifecycle confirmation dialog state
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [unarchiveDialogOpen, setUnarchiveDialogOpen] = useState(false);
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);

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

  const load = useCallback(() => {
    return session.authenticated(async (token) => {
      const res = await api.teacherClassroomDetail(token, classroomId);
      return res.data;
    });
  }, [session, classroomId]);

  const resource = useResource(
    load,
    `teacher:classroom:${classroomId}:${refreshKey}`,
  );

  const classroom = localClassroom ?? resource.data;

  const handleClassroomUpdate = useCallback((updated: ClassroomTeacherView) => {
    setLocalClassroom(updated);
  }, []);

  const handleMemberCountChange = useCallback((newCount: number) => {
    setLocalClassroom((prev) => {
      if (!prev || prev._count?.memberships === newCount) {
        return prev;
      }
      return {
        ...prev,
        _count: {
          ...prev._count,
          memberships: newCount,
        },
      };
    });
  }, []);

  async function handleArchive() {
    if (!session || !classroom || lifecycleBusy) return;
    setLifecycleBusy(true);
    setLifecycleError(null);

    try {
      const res = await session.authenticated(async (token) =>
        api.archiveClassroom(token, classroom.id),
      );
      setLocalClassroom(res.data);
      setArchiveDialogOpen(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setLifecycleError(err.message || 'Không thể lưu trữ lớp học.');
      } else {
        setLifecycleError('Lỗi kết nối khi lưu trữ lớp học.');
      }
    } finally {
      setLifecycleBusy(false);
    }
  }

  async function handleUnarchive() {
    if (!session || !classroom || lifecycleBusy) return;
    setLifecycleBusy(true);
    setLifecycleError(null);

    try {
      const res = await session.authenticated(async (token) =>
        api.unarchiveClassroom(token, classroom.id),
      );
      setLocalClassroom(res.data);
      setUnarchiveDialogOpen(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setLifecycleError(err.message || 'Không thể khôi phục lớp học.');
      } else {
        setLifecycleError('Lỗi kết nối khi khôi phục lớp học.');
      }
    } finally {
      setLifecycleBusy(false);
    }
  }

  if (resource.loading && !classroom) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <Link
            href="/teacher/classrooms"
            className="inline-flex items-center gap-1.5 text-xs text-text-muted hover:text-foreground"
          >
            <ArrowLeft aria-hidden className="size-4" />
            <span>Quay lại danh sách lớp học</span>
          </Link>
        </div>
        <div className="h-32 rounded-2xl border border-border/80 bg-muted/20 animate-pulse" />
        <div className="h-48 rounded-2xl border border-border/80 bg-muted/20 animate-pulse" />
      </div>
    );
  }

  if (resource.error && !classroom) {
    return (
      <div className="space-y-6">
        <Link
          href="/teacher/classrooms"
          className="inline-flex items-center gap-1.5 text-xs text-text-muted hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="size-4" />
          <span>Quay lại danh sách lớp học</span>
        </Link>
        <ErrorNotice error={resource.error} onRetry={resource.retry} />
      </div>
    );
  }

  if (!classroom) return null;

  const isArchived = classroom.status === 'ARCHIVED';

  return (
    <div className="space-y-6">
      {/* Top back navigation */}
      <div>
        <Link
          href="/teacher/classrooms"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-foreground transition-colors"
        >
          <ArrowLeft aria-hidden className="size-3.5" />
          <span>Quay lại danh sách lớp học</span>
        </Link>
      </div>

      {/* Classroom Hero Card */}
      <div className="rounded-2xl border border-border/80 bg-surface p-6 sm:p-8 shadow-card space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {classroom.status === 'ACTIVE' ? (
                <Badge
                  variant="outline"
                  className="border-success/30 bg-success/10 text-success text-xs font-semibold"
                >
                  <CheckCircle2 aria-hidden className="mr-1 size-3.5" />
                  Đang hoạt động
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="border-border bg-muted/50 text-text-muted text-xs"
                >
                  <Archive aria-hidden className="mr-1 size-3.5" />
                  Đã lưu trữ
                </Badge>
              )}

              {classroom.targetCefrLevel ? (
                <Badge
                  variant="secondary"
                  className="bg-primary/10 text-primary text-xs font-bold"
                >
                  <GraduationCap aria-hidden className="mr-1 size-3.5" />
                  Mục tiêu CEFR: {classroom.targetCefrLevel}
                </Badge>
              ) : (
                <span className="text-xs text-text-muted">Đa trình độ</span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              {classroom.name}
            </h1>

            <p className="text-sm text-text-muted leading-relaxed max-w-2xl">
              {classroom.description ||
                'Chưa có thông tin mô tả chi tiết cho lớp học này.'}
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-2 sm:pt-0">
            <Button
              asChild
              variant="outline"
              className="gap-1.5 text-xs h-9 bg-primary/5 text-primary border-primary/20 hover:bg-primary/10"
            >
              <Link href={`/teacher/reports?classroomId=${classroom.id}`}>
                <BarChart3 aria-hidden className="size-3.5" />
                <span>Xem báo cáo</span>
              </Link>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => setEditOpen(true)}
              className="gap-1.5 text-xs h-9"
            >
              <Pencil aria-hidden className="size-3.5" />
              <span>Chỉnh sửa</span>
            </Button>

            {!isArchived ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setArchiveDialogOpen(true)}
                className="gap-1.5 text-xs h-9 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <Archive aria-hidden className="size-3.5" />
                <span>Lưu trữ lớp</span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => setUnarchiveDialogOpen(true)}
                className="gap-1.5 text-xs h-9 border-success/30 text-success hover:bg-success/10 hover:text-success"
              >
                <ArchiveRestore aria-hidden className="size-3.5" />
                <span>Khôi phục lớp</span>
              </Button>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-border/60 flex flex-wrap items-center gap-4 sm:gap-6 text-xs text-text-muted">
          <span className="flex items-center gap-1.5 font-medium text-foreground">
            <Users aria-hidden className="size-3.5 text-primary" />
            {classroom._count.memberships} học viên đã tham gia
          </span>
          <span className="flex items-center gap-1.5">
            <Calendar aria-hidden className="size-3.5" />
            Tạo ngày: {formatDate(classroom.createdAt)}
          </span>
          {classroom.archivedAt && (
            <span className="flex items-center gap-1.5 text-destructive">
              <Archive aria-hidden className="size-3.5" />
              Lưu trữ ngày: {formatDate(classroom.archivedAt)}
            </span>
          )}
        </div>
      </div>

      {/* Join Code Panel */}
      <JoinCodePanel
        classroom={classroom}
        onClassroomUpdate={handleClassroomUpdate}
      />

      {/* Student Roster Panel */}
      <RosterPanel
        classroomId={classroom.id}
        isArchived={isArchived}
        onMemberCountChange={handleMemberCountChange}
      />

      {/* Attendance Sessions Panel */}
      <AttendanceSessionsPanel
        classroomId={classroom.id}
        isArchived={isArchived}
      />

      {/* Edit Classroom Dialog */}
      <EditClassroomDialog
        classroom={classroom}
        open={editOpen}
        onOpenChange={setEditOpen}
        onSuccess={(updated) => {
          setLocalClassroom(updated);
          setRefreshKey((k) => k + 1);
        }}
      />

      {/* Archive Confirmation Dialog */}
      <Dialog open={archiveDialogOpen} onOpenChange={setArchiveDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-destructive">
              <Archive aria-hidden className="size-5" />
              Xác nhận lưu trữ lớp học
            </DialogTitle>
            <DialogDescription className="text-sm text-text-muted leading-relaxed pt-2">
              Bạn có chắc chắn muốn lưu trữ lớp học{' '}
              <strong className="text-foreground">{classroom.name}</strong>?
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-xl border border-border/80 bg-muted/30 p-3.5 text-xs text-text-muted leading-relaxed space-y-2">
            <p>
              • Mã tham gia sẽ được{' '}
              <strong>khóa và thu hồi ngay lập tức</strong>. Học viên mới không
              thể tham gia lớp học này nữa.
            </p>
            <p>
              • Danh sách học viên và toàn bộ lịch sử học tập được{' '}
              <strong>giữ nguyên vẹn</strong> an toàn.
            </p>
          </div>

          {lifecycleError && (
            <Alert variant="destructive">
              <AlertCircle aria-hidden className="size-4" />
              <AlertDescription>{lifecycleError}</AlertDescription>
            </Alert>
          )}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setArchiveDialogOpen(false)}
              disabled={lifecycleBusy}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleArchive}
              disabled={lifecycleBusy}
            >
              {lifecycleBusy ? 'Đang lưu trữ…' : 'Xác nhận lưu trữ'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Unarchive Confirmation Dialog */}
      <Dialog open={unarchiveDialogOpen} onOpenChange={setUnarchiveDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-success">
              <ArchiveRestore aria-hidden className="size-5" />
              Khôi phục lớp học hoạt động
            </DialogTitle>
            <DialogDescription className="text-sm text-text-muted leading-relaxed pt-2">
              Khôi phục lớp học{' '}
              <strong className="text-foreground">{classroom.name}</strong> về
              trạng thái hoạt động?
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-xl border border-border/80 bg-muted/30 p-3.5 text-xs text-text-muted leading-relaxed">
            Lớp học sẽ trở lại danh sách hoạt động. Vì lý do bảo mật, mã tham
            gia cũ vẫn bị tắt cho đến khi bạn bấm{' '}
            <strong>Cấp lại mã mới</strong>.
          </div>

          {lifecycleError && (
            <Alert variant="destructive">
              <AlertCircle aria-hidden className="size-4" />
              <AlertDescription>{lifecycleError}</AlertDescription>
            </Alert>
          )}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setUnarchiveDialogOpen(false)}
              disabled={lifecycleBusy}
            >
              Hủy
            </Button>
            <Button
              type="button"
              onClick={handleUnarchive}
              disabled={lifecycleBusy}
            >
              {lifecycleBusy ? 'Đang khôi phục…' : 'Khôi phục lớp học'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
