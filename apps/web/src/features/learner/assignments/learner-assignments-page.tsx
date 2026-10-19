'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import type { LearnerAssignmentView } from '@/lib/types';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ErrorNotice } from '@/components/ui';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';

type TabOption = 'ALL' | 'PENDING' | 'COMPLETED';

export function LearnerAssignmentsPage() {
  const { session } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<TabOption>('ALL');
  const [page, setPage] = useState(1);
  const [refreshKey] = useState(0);
  const [now] = useState(() => Date.now());

  // Start assignment action state
  const [startingId, setStartingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(() => {
    return session.authenticated(async (token) => {
      const res = await api.learnerAssignments(token, page, 12);
      return {
        assignments: res.data,
        meta: res.meta ?? null,
      };
    });
  }, [session, page]);

  const resource = useResource(
    load,
    `learner:assignments:${page}:${refreshKey}`,
  );

  const allAssignments = resource.data?.assignments ?? [];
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

  async function handleStartOrContinue(
    assignment: LearnerAssignmentView,
    retry = false,
  ) {
    if (startingId) return;
    setStartingId(assignment.id);
    setActionError(null);

    try {
      const res = await session.authenticated(async (token) =>
        api.startAssignment(token, assignment.id, retry),
      );
      // Navigate directly to the learning session runner
      router.push(`/learning/${res.data.id}`);
    } catch (err) {
      setStartingId(null);
      if (err instanceof ApiClientError) {
        setActionError(err.message || 'Không thể bắt đầu làm bài tập.');
      } else {
        setActionError('Lỗi kết nối khi bắt đầu làm bài tập.');
      }
    }
  }

  // Filter based on tab
  const filteredAssignments = allAssignments.filter((a) => {
    if (tab === 'PENDING') {
      return (
        a.progress.state === 'AVAILABLE' || a.progress.state === 'IN_PROGRESS'
      );
    }
    if (tab === 'COMPLETED') {
      return a.progress.state === 'COMPLETED';
    }
    return true;
  });

  const pendingCount = allAssignments.filter(
    (a) =>
      a.progress.state === 'AVAILABLE' || a.progress.state === 'IN_PROGRESS',
  ).length;
  const completedCount = allAssignments.filter(
    (a) => a.progress.state === 'COMPLETED',
  ).length;

  return (
    <div className="space-y-6">
      {/* Header and Hero */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              Bài tập được giao
            </h1>
            <Badge
              variant="outline"
              className="border-primary/30 bg-primary/10 text-primary font-semibold"
            >
              Học viên
            </Badge>
          </div>
          <p className="text-sm text-text-muted">
            Hoàn thành các bài tập từ vựng đúng thời hạn để rèn luyện và ghi
            nhận điểm số lớp học.
          </p>
        </div>
      </div>

      {/* Action error banner */}
      {actionError && (
        <Alert variant="destructive" className="py-3">
          <AlertCircle className="size-4" />
          <AlertDescription className="text-xs">{actionError}</AlertDescription>
        </Alert>
      )}

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Lọc bài tập theo trạng thái"
        className="flex items-center gap-1 rounded-xl border border-border/60 bg-muted/40 p-1 shadow-2xs max-w-fit"
      >
        <button
          role="tab"
          aria-selected={tab === 'ALL'}
          type="button"
          onClick={() => setTab('ALL')}
          className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
            tab === 'ALL'
              ? 'bg-surface text-primary shadow-2xs border border-border/50'
              : 'text-text-muted hover:text-foreground'
          }`}
        >
          <span>Tất cả</span>
          <span className="rounded-full bg-muted px-1.5 py-0.2 text-[10px] font-bold">
            {allAssignments.length}
          </span>
        </button>
        <button
          role="tab"
          aria-selected={tab === 'PENDING'}
          type="button"
          onClick={() => setTab('PENDING')}
          className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
            tab === 'PENDING'
              ? 'bg-surface text-primary shadow-2xs border border-border/50'
              : 'text-text-muted hover:text-foreground'
          }`}
        >
          <span>Cần làm</span>
          {pendingCount > 0 && (
            <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0.2 text-[10px] font-bold">
              {pendingCount}
            </span>
          )}
        </button>
        <button
          role="tab"
          aria-selected={tab === 'COMPLETED'}
          type="button"
          onClick={() => setTab('COMPLETED')}
          className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
            tab === 'COMPLETED'
              ? 'bg-surface text-emerald-600 shadow-2xs border border-border/50'
              : 'text-text-muted hover:text-foreground'
          }`}
        >
          <span>Đã hoàn thành</span>
          {completedCount > 0 && (
            <span className="rounded-full bg-emerald-500/15 text-emerald-600 px-1.5 py-0.2 text-[10px] font-bold">
              {completedCount}
            </span>
          )}
        </button>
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
              <Skeleton className="h-9 w-full rounded-xl" />
            </Card>
          ))}
        </div>
      ) : filteredAssignments.length === 0 ? (
        /* Empty State */
        <Card className="rounded-2xl border border-border/80 p-12 text-center shadow-card">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary mb-4">
            <ClipboardList aria-hidden className="size-7" />
          </div>
          <h2 className="text-lg font-bold text-foreground">
            {tab === 'PENDING'
              ? 'Tuyệt vời! Không còn bài tập nào cần làm'
              : tab === 'COMPLETED'
                ? 'Bạn chưa hoàn thành bài tập nào'
                : 'Chưa có bài tập nào được giao'}
          </h2>
          <p className="mt-1 text-sm text-text-muted max-w-md mx-auto">
            {tab === 'PENDING'
              ? 'Bạn đã hoàn tất tất cả các bài tập được giao. Hãy tiếp tục luyện tập tự do để nâng cao vốn từ vựng.'
              : tab === 'COMPLETED'
                ? 'Hãy hoàn thành bài tập đầu tiên để ghi nhận điểm số và xem lại kết quả tại đây.'
                : 'Khi giáo viên giao bài tập cho lớp học của bạn, bài tập sẽ xuất hiện tại đây.'}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/topics"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 transition-colors"
            >
              <Sparkles aria-hidden className="size-4" />
              <span>Luyện tập tự do</span>
            </Link>
          </div>
        </Card>
      ) : (
        /* Assignments Grid */
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredAssignments.map((assignment) => {
            const overdue = isOverdue(assignment.dueAt);
            const p = assignment.progress;
            const isStarting = startingId === assignment.id;

            return (
              <Card
                key={assignment.id}
                className="group flex flex-col justify-between rounded-2xl border border-border/80 bg-surface p-5 shadow-card transition-all hover:border-primary/40 hover:shadow-hover"
              >
                <div className="space-y-3">
                  {/* Status & Level Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {p.state === 'COMPLETED' ? (
                        <Badge
                          variant="outline"
                          className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 font-semibold gap-1 text-xs"
                        >
                          <CheckCircle2 aria-hidden className="size-3" />
                          <span>Đã hoàn thành</span>
                        </Badge>
                      ) : p.state === 'IN_PROGRESS' ? (
                        <Badge
                          variant="outline"
                          className="border-amber-500/30 bg-amber-500/10 text-amber-600 font-semibold gap-1 text-xs"
                        >
                          <Clock aria-hidden className="size-3" />
                          <span>Đang làm dở</span>
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="border-primary/30 bg-primary/10 text-primary font-semibold text-xs"
                        >
                          Chưa làm
                        </Badge>
                      )}

                      {overdue && (
                        <Badge
                          variant="outline"
                          className="border-destructive/30 bg-destructive/10 text-destructive text-[11px] font-semibold"
                        >
                          Hết hạn
                        </Badge>
                      )}

                      {p.passed === true && (
                        <Badge
                          variant="outline"
                          className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 text-[11px] font-bold"
                        >
                          ĐẠT
                        </Badge>
                      )}
                      {p.passed === false && (
                        <Badge
                          variant="outline"
                          className="border-destructive/30 bg-destructive/10 text-destructive text-[11px] font-bold"
                        >
                          CHƯA ĐẠT
                        </Badge>
                      )}
                    </div>

                    {(assignment.targetCefrLevel ||
                      assignment.topic?.cefrLevel) && (
                      <Badge
                        variant="secondary"
                        className="font-mono text-xs font-bold"
                      >
                        {assignment.targetCefrLevel ??
                          assignment.topic?.cefrLevel}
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
                        Bài tập luyện từ vựng theo chủ đề
                      </p>
                    )}
                  </div>

                  {/* Topic & Metadata Card */}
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
                      <span
                        className={
                          overdue ? 'text-destructive font-semibold' : ''
                        }
                      >
                        Hạn: {formatDate(assignment.dueAt)}
                      </span>
                    </div>

                    {/* Progress details */}
                    <div className="flex items-center justify-between pt-1 border-t border-border/40 text-[11px] text-text-muted">
                      <span>
                        Lượt làm:{' '}
                        <strong className="text-foreground">
                          {p.runsStarted}
                        </strong>{' '}
                        / {assignment.maxRuns}
                      </span>
                      <span>
                        Điểm cao nhất:{' '}
                        <strong className="text-foreground font-mono">
                          {p.percent != null ? `${p.percent}%` : '—'}
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="mt-4 pt-3 border-t border-border/60 space-y-2">
                  {p.state === 'IN_PROGRESS' && p.mayStart ? (
                    <Button
                      onClick={() =>
                        void handleStartOrContinue(assignment, false)
                      }
                      disabled={isStarting}
                      className="w-full gap-2 h-10 font-semibold shadow-xs"
                    >
                      <Play aria-hidden className="size-4 fill-current" />
                      <span>
                        {isStarting ? 'Đang tải bài làm…' : 'Tiếp tục bài làm'}
                      </span>
                    </Button>
                  ) : p.state === 'AVAILABLE' && p.mayStart ? (
                    <Button
                      onClick={() =>
                        void handleStartOrContinue(assignment, false)
                      }
                      disabled={isStarting}
                      className="w-full gap-2 h-10 font-semibold shadow-xs"
                    >
                      <Play aria-hidden className="size-4 fill-current" />
                      <span>
                        {isStarting ? 'Đang chuẩn bị…' : 'Bắt đầu làm bài'}
                      </span>
                    </Button>
                  ) : p.state === 'COMPLETED' && p.mayRetry ? (
                    <Button
                      variant="outline"
                      onClick={() =>
                        void handleStartOrContinue(assignment, true)
                      }
                      disabled={isStarting}
                      className="w-full gap-2 h-10 font-semibold border-primary/40 text-primary hover:bg-primary/10"
                    >
                      <RotateCcw aria-hidden className="size-4" />
                      <span>
                        {isStarting
                          ? 'Đang chuẩn bị…'
                          : 'Làm lại để cải thiện điểm'}
                      </span>
                    </Button>
                  ) : (
                    <Link
                      href={`/assignments/${assignment.id}`}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-border/80 bg-surface py-2 text-xs font-semibold text-foreground hover:bg-muted/30 transition-colors"
                    >
                      <span>Xem chi tiết kết quả</span>
                      <ArrowRight aria-hidden className="size-3.5" />
                    </Link>
                  )}

                  <div className="flex justify-center">
                    <Link
                      href={`/assignments/${assignment.id}`}
                      className="text-[11px] text-text-muted hover:text-primary transition-colors underline-offset-2 hover:underline"
                    >
                      Xem thông tin bài tập
                    </Link>
                  </div>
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
    </div>
  );
}
