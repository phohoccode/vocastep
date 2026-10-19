'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import type { AttendanceSessionListItem } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { CreateAttendanceDialog } from './create-attendance-dialog';
import {
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  Clock,
  ArrowRight,
  Lock,
  RotateCcw,
  AlertCircle,
} from 'lucide-react';

interface AttendanceSessionsPanelProps {
  classroomId: string;
  isArchived: boolean;
}

function formatLocalDateTime(isoString: string): string {
  try {
    const d = new Date(isoString);
    if (!Number.isFinite(d.getTime())) return isoString;
    return new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(d);
  } catch {
    return isoString;
  }
}

export function AttendanceSessionsPanel({
  classroomId,
  isArchived,
}: AttendanceSessionsPanelProps) {
  const { session } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  const loadSessions = useCallback(() => {
    return session.authenticated(async (token) => {
      const res = await api.classroomAttendanceSessions(token, classroomId, {
        limit: 20,
      });
      return res.data;
    });
  }, [session, classroomId]);

  const resource = useResource(
    loadSessions,
    `teacher:classroom:${classroomId}:attendance:${refreshKey}`,
  );

  return (
    <Card className="rounded-2xl border border-border/80 bg-surface p-5 sm:p-6 shadow-card space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <CalendarCheck aria-hidden className="size-4" />
            </span>
            <h2 className="text-lg font-bold tracking-tight text-foreground">
              Buổi điểm danh lớp học
            </h2>
          </div>
          <p className="text-xs text-text-muted">
            Quản lý các buổi họp mặt, lớp học trực tiếp và điểm danh hiện diện
            của học viên.
          </p>
        </div>

        <div>
          <Button
            size="sm"
            onClick={() => setCreateDialogOpen(true)}
            disabled={isArchived}
            className="gap-1.5 w-full sm:w-auto"
            title={
              isArchived
                ? 'Lớp học đã lưu trữ không thể tạo buổi điểm danh mới'
                : 'Tạo buổi điểm danh mới'
            }
          >
            <CalendarPlus aria-hidden className="size-4" />
            <span>Tạo buổi điểm danh</span>
          </Button>
        </div>
      </div>

      {/* Content states */}
      {resource.loading ? (
        <div className="space-y-3 pt-1">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="flex items-center justify-between rounded-xl border border-border/60 bg-muted/20 p-4"
            >
              <div className="space-y-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3 w-32" />
              </div>
              <Skeleton className="h-8 w-24 rounded-lg" />
            </div>
          ))}
        </div>
      ) : resource.error ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-center space-y-3">
          <div className="flex items-center justify-center gap-2 text-destructive text-sm font-semibold">
            <AlertCircle aria-hidden className="size-4" />
            <span>Không thể tải danh sách buổi điểm danh</span>
          </div>
          <p className="text-xs text-text-muted">
            {resource.error instanceof ApiClientError
              ? resource.error.message
              : 'Đã xảy ra lỗi khi kết nối với máy chủ.'}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRefreshKey((k) => k + 1)}
            className="gap-1.5 text-xs"
          >
            <RotateCcw aria-hidden className="size-3.5" />
            <span>Thử lại</span>
          </Button>
        </div>
      ) : !resource.data || resource.data.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border/80 bg-muted/20 py-8 px-4 text-center space-y-2">
          <CalendarDays
            aria-hidden
            className="size-8 mx-auto text-text-muted/60"
          />
          <h3 className="text-sm font-semibold text-foreground">
            Chưa có buổi điểm danh nào
          </h3>
          <p className="text-xs text-text-muted max-w-sm mx-auto">
            Lớp học này chưa có buổi điểm danh nào được tạo. Bấm nút{' '}
            <strong>Tạo buổi điểm danh</strong> ở trên để bắt đầu ghi nhận hiện
            diện.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {resource.data.map((item: AttendanceSessionListItem) => {
            const isOpen = item.status === 'OPEN';
            return (
              <div
                key={item.id}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-border/70 bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted/10"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-foreground truncate">
                      {item.title}
                    </span>
                    {isOpen ? (
                      <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[11px] font-medium">
                        Đang mở
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="text-text-muted gap-1 text-[11px]"
                      >
                        <Lock aria-hidden className="size-3" />
                        Đã đóng
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-4 text-xs text-text-muted flex-wrap">
                    <span className="flex items-center gap-1">
                      <Clock aria-hidden className="size-3.5 text-text-muted" />
                      Thời gian: {formatLocalDateTime(item.startsAt)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                  <Button
                    asChild
                    size="sm"
                    variant={isOpen ? 'default' : 'outline'}
                    className="gap-1 text-xs"
                  >
                    <Link href={`/teacher/attendance/${item.id}`}>
                      <span>{isOpen ? 'Vào điểm danh' : 'Xem chi tiết'}</span>
                      <ArrowRight aria-hidden className="size-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Attendance Dialog */}
      <CreateAttendanceDialog
        classroomId={classroomId}
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        onSuccess={() => {
          setRefreshKey((k) => k + 1);
        }}
      />
    </Card>
  );
}
