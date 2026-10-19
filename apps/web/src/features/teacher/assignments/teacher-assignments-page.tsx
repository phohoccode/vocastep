'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { api } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import type {
  AssignmentStatus,
  ClassroomTeacherView,
  TeacherAssignmentQuery,
} from '@/lib/types';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { ErrorNotice } from '@/components/ui';
import { Skeleton } from '@/components/ui/skeleton';
import { CreateAssignmentDialog } from './create-assignment-dialog';
import {
  Archive,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Filter,
  Plus,
  Search,
  Users,
} from 'lucide-react';

type StatusFilterOption = 'ALL' | AssignmentStatus;

export function TeacherAssignmentsPage() {
  const { session } = useAuth();
  const [statusFilter, setStatusFilter] = useState<StatusFilterOption>('ALL');
  const [selectedClassroomId, setSelectedClassroomId] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [now] = useState(() => Date.now());

  // Classroom filter options
  const [classrooms, setClassrooms] = useState<ClassroomTeacherView[]>([]);

  useEffect(() => {
    let active = true;
    void session
      .authenticated(async (token) => {
        const res = await api.teacherClassrooms(token, { limit: 100 });
        if (active) {
          setClassrooms(res.data);
        }
      })
      .catch(() => {
        // Soft fail for filter options
      });
    return () => {
      active = false;
    };
  }, [session]);

  const load = useCallback(() => {
    return session.authenticated(async (token) => {
      const query: TeacherAssignmentQuery = {
        page,
        limit: 12,
      };
      if (statusFilter !== 'ALL') {
        query.status = statusFilter;
      }
      if (selectedClassroomId !== 'ALL') {
        query.classroomId = selectedClassroomId;
      }
      if (search.trim()) {
        query.search = search.trim();
      }

      const res = await api.teacherAssignments(token, query);
      return {
        assignments: res.data,
        meta: res.meta ?? null,
      };
    });
  }, [session, statusFilter, selectedClassroomId, search, page]);

  const resource = useResource(
    load,
    `teacher:assignments:${statusFilter}:${selectedClassroomId}:${search}:${page}:${refreshKey}`,
  );

  function handleTabChange(opt: StatusFilterOption) {
    if (opt !== statusFilter) {
      setStatusFilter(opt);
      setPage(1);
    }
  }

  function handleClassroomFilterChange(classroomId: string) {
    setSelectedClassroomId(classroomId);
    setPage(1);
  }

  function handleAssignmentCreated() {
    setRefreshKey((k) => k + 1);
  }

  const assignments = resource.data?.assignments ?? [];
  const meta = resource.data?.meta ?? null;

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

  return (
    <div className="space-y-6">
      {/* Header and Hero */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              Quản lý Bài tập
            </h1>
            <Badge
              variant="outline"
              className="border-amber-500/30 bg-amber-500/10 text-amber-600 font-semibold"
            >
              Giáo viên
            </Badge>
          </div>
          <p className="text-sm text-text-muted">
            Tạo bài tập từ vựng, giao cho lớp học hoặc từng học viên, thiết lập
            số lần làm bài và điểm đạt.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="gap-2 shadow-xs min-h-11"
        >
          <Plus aria-hidden className="size-4" />
          <span>Tạo bài tập mới</span>
        </Button>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Status Tablist */}
          <div
            role="tablist"
            aria-label="Lọc theo trạng thái bài tập"
            className="flex items-center gap-1 rounded-xl border border-border/60 bg-muted/40 p-1 shadow-2xs overflow-x-auto"
          >
            <button
              role="tab"
              aria-selected={statusFilter === 'ALL'}
              type="button"
              onClick={() => handleTabChange('ALL')}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-all ${
                statusFilter === 'ALL'
                  ? 'bg-surface text-primary shadow-2xs border border-border/50'
                  : 'text-text-muted hover:text-foreground'
              }`}
            >
              <span>Tất cả</span>
            </button>
            <button
              role="tab"
              aria-selected={statusFilter === 'DRAFT'}
              type="button"
              onClick={() => handleTabChange('DRAFT')}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-all ${
                statusFilter === 'DRAFT'
                  ? 'bg-surface text-amber-600 shadow-2xs border border-border/50'
                  : 'text-text-muted hover:text-foreground'
              }`}
            >
              <Clock aria-hidden className="size-3.5" />
              <span>Bản nháp</span>
            </button>
            <button
              role="tab"
              aria-selected={statusFilter === 'PUBLISHED'}
              type="button"
              onClick={() => handleTabChange('PUBLISHED')}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-all ${
                statusFilter === 'PUBLISHED'
                  ? 'bg-surface text-emerald-600 shadow-2xs border border-border/50'
                  : 'text-text-muted hover:text-foreground'
              }`}
            >
              <CheckCircle2 aria-hidden className="size-3.5" />
              <span>Đã giao</span>
            </button>
            <button
              role="tab"
              aria-selected={statusFilter === 'ARCHIVED'}
              type="button"
              onClick={() => handleTabChange('ARCHIVED')}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-all ${
                statusFilter === 'ARCHIVED'
                  ? 'bg-surface text-foreground shadow-2xs border border-border/50'
                  : 'text-text-muted hover:text-foreground'
              }`}
            >
              <Archive aria-hidden className="size-3.5" />
              <span>Đã lưu trữ</span>
            </button>
          </div>

          {/* Search Input */}
          <div className="relative w-full sm:w-64">
            <Search
              aria-hidden
              className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-text-muted"
            />
            <Input
              placeholder="Tìm theo tiêu đề bài tập…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              size="sm"
              className="pl-9"
            />
          </div>
        </div>

        {/* Classroom selector secondary filter */}
        {classrooms.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="flex items-center gap-1 text-text-muted font-medium shrink-0">
              <Filter aria-hidden className="size-3.5" />
              Lớp học:
            </span>
            <div className="w-auto min-w-48">
              <NativeSelect
                size="sm"
                aria-label="Lọc theo lớp học"
                value={selectedClassroomId}
                onChange={(e) => handleClassroomFilterChange(e.target.value)}
              >
                <option value="ALL">
                  Tất cả lớp học ({classrooms.length})
                </option>
                {classrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c._count.memberships} học viên)
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
        )}
      </div>

      {/* Error State */}
      {resource.error && (
        <ErrorNotice error={resource.error} onRetry={resource.retry} />
      )}

      {/* Loading Skeleton */}
      {resource.loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card
              key={i}
              className="rounded-2xl border border-border/80 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-5 w-16" />
              </div>
              <Skeleton className="h-6 w-4/5" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
              <div className="pt-2 flex justify-between">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-20" />
              </div>
            </Card>
          ))}
        </div>
      ) : assignments.length === 0 ? (
        /* Empty State */
        <Card className="rounded-2xl border border-border/80 p-12 text-center shadow-card">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary mb-4">
            <ClipboardList aria-hidden className="size-7" />
          </div>
          <h2 className="text-lg font-bold text-foreground">
            {search.trim() ||
            statusFilter !== 'ALL' ||
            selectedClassroomId !== 'ALL'
              ? 'Không tìm thấy bài tập phù hợp'
              : 'Chưa có bài tập nào'}
          </h2>
          <p className="mt-1 text-sm text-text-muted max-w-md mx-auto">
            {search.trim() ||
            statusFilter !== 'ALL' ||
            selectedClassroomId !== 'ALL'
              ? 'Hãy thử thay đổi điều kiện tìm kiếm hoặc chuyển sang bộ lọc khác.'
              : 'Tạo bài tập đầu tiên để giao nhiệm vụ học từ vựng cho học viên của bạn.'}
          </p>
          <div className="mt-6 flex justify-center">
            {search.trim() ||
            statusFilter !== 'ALL' ||
            selectedClassroomId !== 'ALL' ? (
              <Button
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('ALL');
                  setSelectedClassroomId('ALL');
                  setPage(1);
                }}
              >
                Xóa bộ lọc
              </Button>
            ) : (
              <Button onClick={() => setCreateOpen(true)} className="gap-2">
                <Plus aria-hidden className="size-4" />
                <span>Tạo bài tập đầu tiên</span>
              </Button>
            )}
          </div>
        </Card>
      ) : (
        /* Assignment Cards Grid */
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {assignments.map((assignment) => {
            const overdue = isOverdue(assignment.dueAt);
            const classCount = assignment.classroomTargets?.length ?? 0;
            const studentCount = assignment.studentTargets?.length ?? 0;

            return (
              <Card
                key={assignment.id}
                className="group flex flex-col justify-between rounded-2xl border border-border/80 bg-surface p-5 shadow-card transition-all hover:border-primary/40 hover:shadow-hover"
              >
                <div className="space-y-3">
                  {/* Status & Level Badges */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {assignment.status === 'PUBLISHED' ? (
                        <Badge
                          variant="outline"
                          className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 font-semibold gap-1 text-xs"
                        >
                          <CheckCircle2 aria-hidden className="size-3" />
                          <span>Đã giao</span>
                        </Badge>
                      ) : assignment.status === 'DRAFT' ? (
                        <Badge
                          variant="outline"
                          className="border-amber-500/30 bg-amber-500/10 text-amber-600 font-semibold gap-1 text-xs"
                        >
                          <Clock aria-hidden className="size-3" />
                          <span>Bản nháp</span>
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="border-muted-foreground/30 bg-muted text-muted-foreground font-semibold gap-1 text-xs"
                        >
                          <Archive aria-hidden className="size-3" />
                          <span>Đã lưu trữ</span>
                        </Badge>
                      )}

                      {overdue && assignment.status === 'PUBLISHED' && (
                        <Badge
                          variant="outline"
                          className="border-destructive/30 bg-destructive/10 text-destructive text-[11px] font-semibold"
                        >
                          Hết hạn
                        </Badge>
                      )}
                    </div>

                    {assignment.targetCefrLevel && (
                      <Badge
                        variant="secondary"
                        className="font-mono text-xs font-bold"
                      >
                        {assignment.targetCefrLevel}
                      </Badge>
                    )}
                  </div>

                  {/* Title & Instructions */}
                  <div>
                    <h2 className="text-base font-bold text-foreground group-hover:text-primary transition-colors line-clamp-1">
                      {assignment.title}
                    </h2>
                    {assignment.instructions ? (
                      <p className="mt-1 text-xs text-text-muted line-clamp-2">
                        {assignment.instructions}
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-text-muted italic">
                        Không có hướng dẫn bổ sung
                      </p>
                    )}
                  </div>

                  {/* Topic & Metadata */}
                  <div className="space-y-1.5 rounded-xl border border-border/50 bg-muted/20 p-3 text-xs">
                    {assignment.topic && (
                      <div className="flex items-center gap-2 text-foreground font-medium">
                        <BookOpen
                          aria-hidden
                          className="size-3.5 text-primary shrink-0"
                        />
                        <span className="truncate">
                          {assignment.topic.title}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center gap-2 text-text-muted">
                      <Calendar aria-hidden className="size-3.5 shrink-0" />
                      <span>Hạn: {formatDate(assignment.dueAt)}</span>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-border/40 text-[11px] text-text-muted">
                      <span className="flex items-center gap-1">
                        <Users aria-hidden className="size-3" />
                        {classCount > 0 && `${classCount} lớp`}
                        {classCount > 0 && studentCount > 0 && ' · '}
                        {studentCount > 0 && `${studentCount} học viên`}
                        {classCount === 0 && studentCount === 0 && 'Chưa gán'}
                      </span>
                      <span>
                        Tối đa {assignment.maxRuns} lần · Đạt{' '}
                        {assignment.passPercent}%
                      </span>
                    </div>
                  </div>
                </div>

                {/* Footer Action */}
                <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between">
                  <span className="text-[11px] text-text-muted">
                    Tạo: {formatDate(assignment.createdAt)}
                  </span>

                  <Link
                    href={`/teacher/assignments/${assignment.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring rounded-md p-1"
                  >
                    <span>Chi tiết & Kết quả</span>
                    <ArrowRight
                      aria-hidden
                      className="size-3.5 transition-transform group-hover:translate-x-0.5"
                    />
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {meta && meta.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-border/60 pt-4">
          <p className="text-xs text-text-muted">
            Trang{' '}
            <span className="font-semibold text-foreground">{meta.page}</span> /{' '}
            <span className="font-semibold text-foreground">
              {meta.totalPages}
            </span>{' '}
            ({meta.total} bài tập)
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={meta.page <= 1}
              className="gap-1 h-8 px-2.5 text-xs"
            >
              <ChevronLeft aria-hidden className="size-3.5" />
              <span>Trước</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              disabled={meta.page >= meta.totalPages}
              className="gap-1 h-8 px-2.5 text-xs"
            >
              <span>Sau</span>
              <ChevronRight aria-hidden className="size-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* Create Assignment Dialog */}
      <CreateAssignmentDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSuccess={handleAssignmentCreated}
      />
    </div>
  );
}
