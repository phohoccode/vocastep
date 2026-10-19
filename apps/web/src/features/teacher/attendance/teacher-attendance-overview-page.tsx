'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import type {
  AttendanceSessionListItem,
  AttendanceSessionStatus,
} from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  CalendarCheck,
  CalendarDays,
  Clock,
  ArrowRight,
  Lock,
  RotateCcw,
  AlertCircle,
  Search,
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

export function TeacherAttendanceOverviewPage() {
  const { session } = useAuth();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | AttendanceSessionStatus
  >('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const loadSessions = useCallback(() => {
    return session.authenticated(async (token) => {
      const res = await api.teacherAttendanceOverview(token, {
        page,
        limit: 20,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      });
      return {
        items: res.data,
        meta: res.meta,
      };
    });
  }, [session, page, statusFilter]);

  const resource = useResource(
    loadSessions,
    `teacher:attendance:overview:s${statusFilter}:p${page}:${refreshKey}`,
  );

  const rawItems = resource.data?.items ?? [];
  const meta = resource.data?.meta;

  const filteredItems = searchQuery.trim()
    ? rawItems.filter(
        (item: AttendanceSessionListItem) =>
          item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          item.classroom.name.toLowerCase().includes(searchQuery.toLowerCase()),
      )
    : rawItems;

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
              Quản lý Điểm danh
            </h1>
          </div>
          <p className="text-xs text-text-muted">
            Theo dõi và ghi nhận hiện diện của học viên tại các buổi học thuộc
            các lớp học của bạn.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            asChild
            size="sm"
            variant="outline"
            className="gap-1.5 text-xs"
          >
            <Link href="/teacher/classrooms">
              <Users aria-hidden className="size-3.5" />
              <span>Xem danh sách lớp học</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <Card className="rounded-2xl border border-border/80 bg-surface p-4 shadow-card space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          {/* Status Tabs */}
          <div
            role="tablist"
            aria-label="Lọc theo trạng thái buổi điểm danh"
            className="flex items-center gap-1 rounded-xl bg-muted/60 p-1 border border-border/50 text-xs w-full sm:w-auto"
          >
            {(
              [
                { key: 'ALL', label: 'Tất cả' },
                { key: 'OPEN', label: 'Đang mở' },
                { key: 'CLOSED', label: 'Đã đóng' },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setStatusFilter(tab.key);
                    setPage(1);
                  }}
                  className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg font-medium transition-all ${
                    active
                      ? 'bg-surface text-primary font-semibold shadow-2xs'
                      : 'text-text-muted hover:text-foreground'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Search Input */}
          <div className="relative w-full md:w-72">
            <Search
              aria-hidden
              className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-text-muted"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tiêu đề hoặc tên lớp..."
              size="sm"
              className="pl-8"
            />
          </div>
        </div>
      </Card>

      {/* Content states */}
      {resource.loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <Card
              key={i}
              className="p-4 rounded-xl border border-border/60 bg-surface space-y-2"
            >
              <Skeleton className="h-5 w-64" />
              <Skeleton className="h-4 w-40" />
            </Card>
          ))}
        </div>
      ) : resource.error ? (
        <Card className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center space-y-3 shadow-card">
          <div className="flex items-center justify-center gap-2 text-destructive text-sm font-semibold">
            <AlertCircle aria-hidden className="size-4" />
            <span>Không thể tải danh sách buổi điểm danh</span>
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
      ) : filteredItems.length === 0 ? (
        <Card className="rounded-2xl border border-dashed border-border/80 bg-muted/20 py-12 px-4 text-center space-y-2">
          <CalendarDays
            aria-hidden
            className="size-10 mx-auto text-text-muted/60"
          />
          <h3 className="text-sm font-semibold text-foreground">
            {searchQuery
              ? 'Không tìm thấy buổi điểm danh nào phù hợp'
              : 'Chưa có buổi điểm danh nào'}
          </h3>
          <p className="text-xs text-text-muted max-w-sm mx-auto">
            {searchQuery
              ? 'Thử thay đổi từ khóa tìm kiếm hoặc chuyển sang bộ lọc khác.'
              : 'Hãy vào trang chi tiết một lớp học để tạo buổi điểm danh mới cho lớp đó.'}
          </p>
          {!searchQuery && (
            <div className="pt-2">
              <Button asChild size="sm" variant="default" className="text-xs">
                <Link href="/teacher/classrooms">Đến danh sách lớp học</Link>
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item: AttendanceSessionListItem) => {
            const isOpen = item.status === 'OPEN';
            return (
              <Card
                key={item.id}
                className="rounded-xl border border-border/80 bg-surface p-4 transition-colors hover:border-primary/40 hover:bg-muted/10 shadow-2xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-foreground truncate">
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
                      <span className="flex items-center gap-1 font-medium text-foreground">
                        <Users aria-hidden className="size-3.5 text-primary" />
                        Lớp: {item.classroom.name}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock
                          aria-hidden
                          className="size-3.5 text-text-muted"
                        />
                        {formatLocalDateTime(item.startsAt)}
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
                        <span>{isOpen ? 'Vào điểm danh' : 'Xem kết quả'}</span>
                        <ArrowRight aria-hidden className="size-3.5" />
                      </Link>
                    </Button>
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
