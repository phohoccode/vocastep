'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import type { ClassroomRosterMember } from '@/lib/types';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ErrorNotice } from '@/components/ui';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Users,
  UserMinus,
  Calendar,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  UserCheck,
} from 'lucide-react';

interface RosterPanelProps {
  classroomId: string;
  isArchived: boolean;
  onMemberCountChange?: (count: number) => void;
}

export function RosterPanel({
  classroomId,
  isArchived,
  onMemberCountChange,
}: RosterPanelProps) {
  const { session } = useAuth();
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);

  // Removal state
  const [memberToRemove, setMemberToRemove] =
    useState<ClassroomRosterMember | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removalError, setRemovalError] = useState<string | null>(null);

  // Stabilize onMemberCountChange callback via ref to prevent query feedback loop
  const onMemberCountChangeRef = useRef(onMemberCountChange);
  useEffect(() => {
    onMemberCountChangeRef.current = onMemberCountChange;
  }, [onMemberCountChange]);

  const lastReportedCountRef = useRef<number | null>(null);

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
      const res = await api.teacherClassroomRoster(
        token,
        classroomId,
        page,
        20,
      );
      if (res.meta && lastReportedCountRef.current !== res.meta.total) {
        lastReportedCountRef.current = res.meta.total;
        onMemberCountChangeRef.current?.(res.meta.total);
      }
      return {
        members: res.data,
        meta: res.meta ?? null,
      };
    });
  }, [session, classroomId, page]);

  const resource = useResource(
    load,
    `teacher:roster:${classroomId}:${page}:${refreshKey}`,
  );

  const members = resource.data?.members ?? [];
  const meta = resource.data?.meta ?? null;

  async function handleConfirmRemove() {
    if (!session || !memberToRemove || removing) return;
    setRemoving(true);
    setRemovalError(null);

    try {
      await session.authenticated(async (token) =>
        api.removeRosterMember(token, classroomId, memberToRemove.id),
      );
      setMemberToRemove(null);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setRemovalError(
          err.message || 'Không thể xóa học viên khỏi lớp. Vui lòng thử lại.',
        );
      } else {
        setRemovalError('Lỗi kết nối khi thực hiện xóa học viên.');
      }
    } finally {
      setRemoving(false);
    }
  }

  return (
    <>
      <Card className="rounded-2xl border border-border/80 bg-surface shadow-card">
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-lg font-bold text-foreground">
                <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Users aria-hidden className="size-4" />
                </span>
                Danh sách học viên trong lớp
              </CardTitle>
              <CardDescription className="text-xs text-text-muted">
                Các học viên đã tham gia lớp học qua mã tham gia.
              </CardDescription>
            </div>

            <Badge
              variant="outline"
              className="border-primary/30 bg-primary/10 text-primary font-semibold"
            >
              <UserCheck aria-hidden className="mr-1 size-3.5" />
              {meta ? meta.total : members.length} học viên
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {resource.error && (
            <ErrorNotice error={resource.error} onRetry={resource.retry} />
          )}

          {resource.loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/20 p-3.5"
                >
                  <div className="flex items-center gap-3">
                    <Skeleton className="size-9 rounded-full" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-36" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                  </div>
                  <Skeleton className="h-8 w-24" />
                </div>
              ))}
            </div>
          ) : members.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/80 bg-muted/20 py-12 px-4 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-text-muted mb-3">
                <Users aria-hidden className="size-6" />
              </span>
              <p className="font-semibold text-foreground text-base">
                Chưa có học viên nào trong lớp
              </p>
              <p className="mt-1 max-w-sm text-xs text-text-muted">
                {isArchived
                  ? 'Lớp học này đã lưu trữ nên không thể nhận thêm học viên.'
                  : 'Bật mã tham gia và gửi mã cho học viên để họ bắt đầu tham gia lớp học.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/60 rounded-xl border border-border/80 overflow-hidden">
              {members.map((member) => (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-3 bg-surface p-3.5 sm:p-4 hover:bg-muted/30 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-sm">
                      {member.student.displayName.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground text-sm truncate max-w-56 sm:max-w-xs">
                        {member.student.displayName}
                      </p>
                      <p className="flex items-center gap-1.5 text-xs text-text-muted">
                        <Calendar aria-hidden className="size-3" />
                        Tham gia: {formatDate(member.joinedAt)}
                      </p>
                    </div>
                  </div>

                  {!isArchived && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setMemberToRemove(member)}
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive gap-1.5 h-8 text-xs font-medium"
                    >
                      <UserMinus aria-hidden className="size-3.5" />
                      <span>Xóa khỏi lớp</span>
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/40">
              <p className="text-xs text-text-muted">
                Trang {meta.page} / {meta.totalPages} ({meta.total} học viên)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1 || resource.loading}
                  className="h-8 gap-1"
                >
                  <ChevronLeft aria-hidden className="size-3.5" />
                  Trước
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setPage((p) => Math.min(meta.totalPages, p + 1))
                  }
                  disabled={page >= meta.totalPages || resource.loading}
                  className="h-8 gap-1"
                >
                  Sau
                  <ChevronRight aria-hidden className="size-3.5" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Confirmation Dialog for Member Removal */}
      <Dialog
        open={Boolean(memberToRemove)}
        onOpenChange={(open) => {
          if (!removing && !open) {
            setMemberToRemove(null);
            setRemovalError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-destructive">
              <UserMinus aria-hidden className="size-5" />
              Xác nhận xóa học viên
            </DialogTitle>
            <DialogDescription className="text-sm text-text-muted leading-relaxed pt-2">
              Bạn có chắc chắn muốn xóa học viên{' '}
              <strong className="text-foreground">
                {memberToRemove?.student.displayName}
              </strong>{' '}
              khỏi lớp học này?
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-xl border border-border/80 bg-muted/30 p-3.5 text-xs text-text-muted leading-relaxed">
            Thao tác này sẽ hủy tư cách thành viên của học viên trong lớp học
            này.
            <strong className="block text-foreground mt-1">
              Lưu ý: Toàn bộ tiến độ học tập, lịch sử luyện tập và từ vựng cá
              nhân của học viên trên VocaStep KHÔNG bị xóa.
            </strong>
          </div>

          {removalError && (
            <Alert variant="destructive">
              <AlertCircle aria-hidden className="size-4" />
              <AlertDescription>{removalError}</AlertDescription>
            </Alert>
          )}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setMemberToRemove(null)}
              disabled={removing}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmRemove}
              disabled={removing}
            >
              {removing ? 'Đang xóa…' : 'Xác nhận xóa'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
