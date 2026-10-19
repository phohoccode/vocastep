'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { api } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ErrorNotice } from '@/components/ui';
import { Skeleton } from '@/components/ui/skeleton';
import { JoinClassroomDialog } from './join-classroom-dialog';
import {
  Users,
  KeyRound,
  GraduationCap,
  Calendar,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

export function StudentClassroomsPage() {
  const { session } = useAuth();
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [joinOpen, setJoinOpen] = useState(false);

  function formatDate(iso: string | null | undefined): string {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      if (!Number.isFinite(d.getTime())) return '—';
      return new Intl.DateTimeFormat('vi-VN', {
        dateStyle: 'medium',
      }).format(d);
    } catch {
      return '—';
    }
  }

  const load = useCallback(() => {
    return session.authenticated(async (token) => {
      const res = await api.studentClassrooms(token, page, 12);
      return {
        memberships: res.data,
        meta: res.meta ?? null,
      };
    });
  }, [session, page]);

  const resource = useResource(
    load,
    `student:classrooms:${page}:${refreshKey}`,
  );

  function handleJoinSuccess() {
    setPage(1);
    setRefreshKey((k) => k + 1);
  }

  const memberships = resource.data?.memberships ?? [];
  const meta = resource.data?.meta ?? null;

  return (
    <div className="space-y-6">
      {/* Header and Hero */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              Lớp học của tôi
            </h1>
            <Badge
              variant="outline"
              className="border-primary/30 bg-primary/10 text-primary font-semibold"
            >
              Học viên
            </Badge>
          </div>
          <p className="text-sm text-text-muted">
            Danh sách các lớp học bạn đã tham gia cùng giáo viên trên VocaStep.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => setJoinOpen(true)}
          className="gap-2 shadow-xs min-h-11"
        >
          <KeyRound aria-hidden className="size-4" />
          <span>Tham gia lớp học bằng mã</span>
        </Button>
      </div>

      {/* Error state */}
      {resource.error && (
        <ErrorNotice error={resource.error} onRetry={resource.retry} />
      )}

      {/* Loading Skeleton */}
      {resource.loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card
              key={i}
              className="rounded-2xl border border-border/80 p-5 space-y-3"
            >
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <div className="pt-2 flex justify-between">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-8 w-24" />
              </div>
            </Card>
          ))}
        </div>
      ) : memberships.length === 0 ? (
        /* Empty State */
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/80 bg-surface/50 py-16 px-4 text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary mb-3">
            <Users aria-hidden className="size-7" />
          </span>
          <h2 className="text-xl font-bold text-foreground">
            Bạn chưa tham gia lớp học nào
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-text-muted leading-relaxed">
            Nếu giáo viên của bạn đã cung cấp mã tham gia lớp học (32 ký tự),
            hãy bấm nút bên dưới để tham gia ngay.
          </p>
          <Button
            type="button"
            onClick={() => setJoinOpen(true)}
            className="mt-5 gap-2"
          >
            <KeyRound aria-hidden className="size-4" />
            <span>Nhập mã tham gia lớp học</span>
          </Button>
        </div>
      ) : (
        /* Classroom Cards Grid */
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {memberships.map((m) => (
            <Card
              key={m.id}
              className="group flex flex-col justify-between rounded-2xl border border-border/80 bg-surface p-5 shadow-card hover:border-primary/40 hover:shadow-md transition-all"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  {m.classroom.targetCefrLevel ? (
                    <Badge
                      variant="secondary"
                      className="bg-primary/10 text-primary text-[11px] font-bold"
                    >
                      <GraduationCap aria-hidden className="mr-1 size-3" />
                      Cấp độ {m.classroom.targetCefrLevel}
                    </Badge>
                  ) : (
                    <span className="text-[11px] text-text-muted">
                      Đa trình độ
                    </span>
                  )}

                  <span className="text-[11px] text-text-muted flex items-center gap-1">
                    <Calendar aria-hidden className="size-3" />
                    Tham gia: {formatDate(m.joinedAt)}
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="font-bold text-base text-foreground group-hover:text-primary transition-colors line-clamp-1">
                    {m.classroom.name}
                  </h3>
                  <p className="text-xs text-text-muted line-clamp-2 min-h-[2rem]">
                    {m.classroom.description ||
                      'Lớp học không có mô tả chi tiết.'}
                  </p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between gap-2">
                <div className="text-xs text-text-muted flex items-center gap-1.5">
                  <Users aria-hidden className="size-3.5 text-primary" />
                  <span>Đang theo học</span>
                </div>

                <Link
                  href={`/classrooms/${m.classroom.id}`}
                  className="inline-flex items-center gap-1 rounded-xl bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-foreground transition-all"
                >
                  <span>Xem lớp học</span>
                  <ArrowRight aria-hidden className="size-3.5" />
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {meta && meta.totalPages > 1 && (
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/40">
          <p className="text-xs text-text-muted">
            Trang {meta.page} / {meta.totalPages} (Tổng số {meta.total} lớp học)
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
              onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              disabled={page >= meta.totalPages || resource.loading}
              className="h-8 gap-1"
            >
              Sau
              <ChevronRight aria-hidden className="size-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* Join Dialog */}
      <JoinClassroomDialog
        open={joinOpen}
        onOpenChange={setJoinOpen}
        onSuccess={handleJoinSuccess}
      />
    </div>
  );
}
