'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { api } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import type { ClassroomStatus } from '@/lib/types';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { ErrorNotice } from '@/components/ui';
import { Skeleton } from '@/components/ui/skeleton';
import { CreateClassroomDialog } from './create-classroom-dialog';
import {
  Users,
  Plus,
  Search,
  CheckCircle2,
  Archive,
  KeyRound,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
} from 'lucide-react';

export function TeacherClassroomsPage() {
  const { session } = useAuth();
  const [statusFilter, setStatusFilter] = useState<ClassroomStatus>('ACTIVE');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(() => {
    return session.authenticated(async (token) => {
      const res = await api.teacherClassrooms(token, {
        status: statusFilter,
        page,
        limit: 12,
      });
      return {
        classrooms: res.data,
        meta: res.meta ?? null,
      };
    });
  }, [session, statusFilter, page]);

  const resource = useResource(
    load,
    `teacher:classrooms:${statusFilter}:${page}:${refreshKey}`,
  );

  function handleTabChange(newStatus: ClassroomStatus) {
    if (newStatus !== statusFilter) {
      setStatusFilter(newStatus);
      setPage(1);
    }
  }

  function handleCreated() {
    setStatusFilter('ACTIVE');
    setPage(1);
    setRefreshKey((k) => k + 1);
  }

  const classrooms = resource.data?.classrooms ?? [];
  const meta = resource.data?.meta ?? null;

  const filteredClassrooms = classrooms.filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.description && c.description.toLowerCase().includes(q)) ||
      (c.targetCefrLevel && c.targetCefrLevel.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      {/* Header and Hero */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              Quản lý lớp học
            </h1>
            <Badge
              variant="outline"
              className="border-amber-500/30 bg-amber-500/10 text-amber-600 font-semibold"
            >
              Giáo viên
            </Badge>
          </div>
          <p className="text-sm text-text-muted">
            Tạo và điều hành lớp học từ vựng, theo dõi học viên và cấp mã tham
            gia an toàn.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="gap-2 shadow-xs min-h-11"
        >
          <Plus aria-hidden className="size-4" />
          <span>Tạo lớp học mới</span>
        </Button>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Lọc theo trạng thái lớp học"
          className="flex items-center gap-1 rounded-xl border border-border/60 bg-muted/40 p-1 shadow-2xs"
        >
          <button
            role="tab"
            aria-selected={statusFilter === 'ACTIVE'}
            type="button"
            onClick={() => handleTabChange('ACTIVE')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
              statusFilter === 'ACTIVE'
                ? 'bg-surface text-primary shadow-2xs border border-border/50'
                : 'text-text-muted hover:text-foreground'
            }`}
          >
            <CheckCircle2 aria-hidden className="size-3.5" />
            <span>Đang hoạt động</span>
          </button>
          <button
            role="tab"
            aria-selected={statusFilter === 'ARCHIVED'}
            type="button"
            onClick={() => handleTabChange('ARCHIVED')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
              statusFilter === 'ARCHIVED'
                ? 'bg-surface text-foreground shadow-2xs border border-border/50'
                : 'text-text-muted hover:text-foreground'
            }`}
          >
            <Archive aria-hidden className="size-3.5" />
            <span>Đã lưu trữ</span>
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            aria-hidden
            className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-text-muted"
          />
          <Input
            placeholder="Tìm theo tên lớp học…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            size="sm"
            className="pl-9"
          />
        </div>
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
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 w-16" />
              </div>
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <div className="pt-2 flex justify-between">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-8 w-28" />
              </div>
            </Card>
          ))}
        </div>
      ) : filteredClassrooms.length === 0 ? (
        /* Empty State */
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/80 bg-surface/50 py-16 px-4 text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary mb-3">
            <Users aria-hidden className="size-7" />
          </span>
          <h2 className="text-xl font-bold text-foreground">
            {statusFilter === 'ACTIVE'
              ? 'Chưa có lớp học nào đang hoạt động'
              : 'Không có lớp học nào được lưu trữ'}
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-text-muted leading-relaxed">
            {statusFilter === 'ACTIVE'
              ? 'Hãy tạo lớp học đầu tiên để mời học viên, phân cấp độ và tổ chức bài học từ vựng hiệu quả.'
              : 'Các lớp học khi hoàn thành khóa học có thể lưu trữ để giữ an toàn dữ liệu lịch sử.'}
          </p>
          {statusFilter === 'ACTIVE' && (
            <Button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="mt-5 gap-2"
            >
              <Plus aria-hidden className="size-4" />
              <span>Tạo lớp học đầu tiên</span>
            </Button>
          )}
        </div>
      ) : (
        /* Classroom Cards Grid */
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredClassrooms.map((c) => (
            <Card
              key={c.id}
              className="group flex flex-col justify-between rounded-2xl border border-border/80 bg-surface p-5 shadow-card hover:border-primary/40 hover:shadow-md transition-all"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  {c.status === 'ACTIVE' ? (
                    <Badge
                      variant="outline"
                      className="border-success/30 bg-success/10 text-success text-[11px] font-semibold"
                    >
                      <CheckCircle2 aria-hidden className="mr-1 size-3" />
                      Hoạt động
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="border-border bg-muted/40 text-text-muted text-[11px]"
                    >
                      <Archive aria-hidden className="mr-1 size-3" />
                      Đã lưu trữ
                    </Badge>
                  )}

                  {c.targetCefrLevel ? (
                    <Badge
                      variant="secondary"
                      className="bg-primary/10 text-primary text-[11px] font-bold"
                    >
                      <GraduationCap aria-hidden className="mr-1 size-3" />
                      Cấp độ {c.targetCefrLevel}
                    </Badge>
                  ) : (
                    <span className="text-[11px] text-text-muted">
                      Đa trình độ
                    </span>
                  )}
                </div>

                <div className="space-y-1">
                  <h3 className="font-bold text-base text-foreground group-hover:text-primary transition-colors line-clamp-1">
                    {c.name}
                  </h3>
                  <p className="text-xs text-text-muted line-clamp-2 min-h-[2rem]">
                    {c.description || 'Chưa có mô tả cho lớp học này.'}
                  </p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between gap-2">
                <div className="space-y-1">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Users aria-hidden className="size-3.5 text-primary" />
                    <span>{c._count.memberships} học viên</span>
                  </p>
                  <p className="flex items-center gap-1 text-[11px] text-text-muted">
                    <KeyRound aria-hidden className="size-3" />
                    <span>{c.joinCodeEnabled ? 'Mã đang bật' : 'Mã tắt'}</span>
                  </p>
                </div>

                <Link
                  href={`/teacher/classrooms/${c.id}`}
                  className="inline-flex items-center gap-1 rounded-xl bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-foreground transition-all"
                >
                  <span>Chi tiết</span>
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

      {/* Create Dialog */}
      <CreateClassroomDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSuccess={handleCreated}
      />
    </div>
  );
}
