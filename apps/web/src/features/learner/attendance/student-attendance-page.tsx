'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import type { StudentAttendanceHistoryItem } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  CalendarCheck,
  CalendarDays,
  Clock,
  CheckCircle2,
  XCircle,
  Clock3,
  HelpCircle,
  MessageSquare,
  RotateCcw,
  AlertCircle,
  Users,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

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

export function StudentAttendancePage() {
  const { session } = useAuth();
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadHistory = useCallback(() => {
    return session.authenticated(async (token) => {
      const res = await api.studentAttendanceHistory(token, page, 20);
      return {
        items: res.data,
        meta: res.meta,
      };
    });
  }, [session, page]);

  const resource = useResource(
    loadHistory,
    `student:attendance:p${page}:${refreshKey}`,
  );

  const items = resource.data?.items ?? [];
  const meta = resource.data?.meta;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <CalendarCheck aria-hidden className="size-5" />
            </span>
            <h1 className="text-2xl font-black tracking-tight text-foreground">
              Lịch sử Điểm danh
            </h1>
          </div>
          <p className="text-xs text-text-muted">
            Theo dõi danh sách các buổi học trên lớp đã được giáo viên ghi nhận
            hiện diện.
          </p>
        </div>

        <div>
          <Button
            asChild
            size="sm"
            variant="outline"
            className="gap-1.5 text-xs"
          >
            <Link href="/classrooms">
              <Users aria-hidden className="size-3.5" />
              <span>Lớp học của tôi</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Content states */}
      {resource.loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <Card
              key={i}
              className="p-4 rounded-xl border border-border/60 bg-surface space-y-2"
            >
              <Skeleton className="h-5 w-56" />
              <Skeleton className="h-4 w-40" />
            </Card>
          ))}
        </div>
      ) : resource.error ? (
        <Card className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center space-y-3 shadow-card">
          <div className="flex items-center justify-center gap-2 text-destructive text-sm font-semibold">
            <AlertCircle aria-hidden className="size-4" />
            <span>Không thể tải lịch sử điểm danh</span>
          </div>
          <p className="text-xs text-text-muted">
            {resource.error instanceof ApiClientError
              ? resource.error.message
              : 'Đã xảy ra lỗi khi kết nối tới máy chủ.'}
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
        </Card>
      ) : items.length === 0 ? (
        <Card className="rounded-2xl border border-dashed border-border/80 bg-muted/20 py-12 px-4 text-center space-y-2">
          <CalendarDays
            aria-hidden
            className="size-10 mx-auto text-text-muted/60"
          />
          <h3 className="text-sm font-semibold text-foreground">
            Chưa có bản ghi điểm danh nào
          </h3>
          <p className="text-xs text-text-muted max-w-sm mx-auto">
            Khi giáo viên thực hiện điểm danh cho buổi học trong lớp của bạn,
            kết quả hiện diện sẽ xuất hiện tại đây.
          </p>
          <div className="pt-2">
            <Button asChild size="sm" variant="outline" className="text-xs">
              <Link href="/classrooms">Xem lớp học của tôi</Link>
            </Button>
          </div>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item: StudentAttendanceHistoryItem) => {
            const status = item.status;
            return (
              <Card
                key={`${item.session.id}-${item.createdAt}`}
                className="rounded-xl border border-border/80 bg-surface p-4 transition-colors hover:border-primary/40 shadow-2xs space-y-2"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-foreground">
                        {item.session.title}
                      </span>
                      {status === 'PRESENT' ? (
                        <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[11px] gap-1 font-medium">
                          <CheckCircle2 aria-hidden className="size-3" />
                          Có mặt
                        </Badge>
                      ) : status === 'LATE' ? (
                        <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-[11px] gap-1 font-medium">
                          <Clock3 aria-hidden className="size-3" />
                          Đi muộn
                        </Badge>
                      ) : status === 'EXCUSED' ? (
                        <Badge className="bg-sky-500/10 text-sky-600 border-sky-500/20 text-[11px] gap-1 font-medium">
                          <HelpCircle aria-hidden className="size-3" />
                          Có phép
                        </Badge>
                      ) : (
                        <Badge className="bg-destructive/10 text-destructive border-destructive/20 text-[11px] gap-1 font-medium">
                          <XCircle aria-hidden className="size-3" />
                          Vắng mặt
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-4 text-xs text-text-muted flex-wrap">
                      <span className="flex items-center gap-1 font-medium text-foreground">
                        <Users aria-hidden className="size-3.5 text-primary" />
                        Lớp: {item.session.classroom.name}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock
                          aria-hidden
                          className="size-3.5 text-text-muted"
                        />
                        Thời gian buổi học:{' '}
                        {formatLocalDateTime(item.session.startsAt)}
                      </span>
                    </div>

                    {item.note && (
                      <p className="text-xs text-text-muted italic flex items-center gap-1.5 pt-1">
                        <MessageSquare
                          aria-hidden
                          className="size-3 text-primary/70"
                        />
                        <span>Ghi chú từ giáo viên: {item.note}</span>
                      </p>
                    )}
                  </div>

                  <div className="self-end sm:self-auto text-right">
                    <span className="text-[11px] text-text-muted block">
                      Ghi nhận lúc: {formatLocalDateTime(item.createdAt)}
                    </span>
                  </div>
                </div>
              </Card>
            );
          })}

          {/* Pagination */}
          {meta && meta.totalPages > 1 && (
            <div className="pt-4 flex items-center justify-between">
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
                Trang {page} / {meta.totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="gap-1 text-xs"
              >
                <span>Trang sau</span>
                <ChevronRight aria-hidden className="size-3.5" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
