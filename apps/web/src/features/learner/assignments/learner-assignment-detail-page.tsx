'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ErrorNotice } from '@/components/ui';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  GraduationCap,
  Play,
  RotateCcw,
  Trophy,
} from 'lucide-react';

interface LearnerAssignmentDetailPageProps {
  assignmentId: string;
}

export function LearnerAssignmentDetailPage({
  assignmentId,
}: LearnerAssignmentDetailPageProps) {
  const { session } = useAuth();
  const router = useRouter();
  const [refreshKey] = useState(0);
  const [now] = useState(() => Date.now());

  // Start / retry state
  const [starting, setStarting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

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

  const load = useCallback(() => {
    return session.authenticated(async (token) => {
      const res = await api.learnerAssignmentDetail(token, assignmentId);
      return res.data;
    });
  }, [session, assignmentId]);

  const resource = useResource(
    load,
    `learner:assignment:${assignmentId}:${refreshKey}`,
  );

  const assignment = resource.data;

  async function handleStart(retry = false) {
    if (!session || !assignment || starting) return;
    setStarting(true);
    setActionError(null);

    try {
      const res = await session.authenticated(async (token) =>
        api.startAssignment(token, assignment.id, retry),
      );
      router.push(`/learning/${res.data.id}`);
    } catch (err) {
      setStarting(false);
      if (err instanceof ApiClientError) {
        setActionError(err.message || 'Không thể bắt đầu làm bài tập.');
      } else {
        setActionError('Lỗi kết nối khi bắt đầu làm bài tập.');
      }
    }
  }

  if (resource.loading && !assignment) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-6 w-32" />
        <Card className="rounded-2xl border border-border/80 p-6 space-y-4">
          <Skeleton className="h-7 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-24 w-full" />
        </Card>
      </div>
    );
  }

  if (resource.error && !assignment) {
    return (
      <div className="space-y-6">
        <Link
          href="/assignments"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-muted hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="size-4" />
          <span>Quay lại danh sách bài tập</span>
        </Link>
        <ErrorNotice error={resource.error} onRetry={resource.retry} />
      </div>
    );
  }

  if (!assignment) return null;

  const overdue = isOverdue(assignment.dueAt);
  const p = assignment.progress;

  return (
    <div className="space-y-6">
      {/* Back link */}
      <div>
        <Link
          href="/assignments"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-muted hover:text-foreground transition-colors"
        >
          <ArrowLeft aria-hidden className="size-4" />
          <span>Danh sách bài tập</span>
        </Link>
      </div>

      {/* Action error banner */}
      {actionError && (
        <Alert variant="destructive" className="py-3">
          <AlertCircle className="size-4" />
          <AlertDescription className="text-xs">{actionError}</AlertDescription>
        </Alert>
      )}

      {/* Hero Card */}
      <Card className="rounded-2xl border border-border/80 bg-surface p-6 shadow-card space-y-5">
        <div className="space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            {p.state === 'COMPLETED' ? (
              <Badge
                variant="outline"
                className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 font-semibold gap-1"
              >
                <CheckCircle2 aria-hidden className="size-3.5" />
                <span>Đã hoàn thành</span>
              </Badge>
            ) : p.state === 'IN_PROGRESS' ? (
              <Badge
                variant="outline"
                className="border-amber-500/30 bg-amber-500/10 text-amber-600 font-semibold gap-1"
              >
                <Clock aria-hidden className="size-3.5" />
                <span>Đang làm dở</span>
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="border-primary/30 bg-primary/10 text-primary font-semibold"
              >
                Chưa làm
              </Badge>
            )}

            {overdue && (
              <Badge
                variant="outline"
                className="border-destructive/30 bg-destructive/10 text-destructive font-semibold"
              >
                Đã hết hạn
              </Badge>
            )}

            {(assignment.targetCefrLevel || assignment.topic?.cefrLevel) && (
              <Badge
                variant="secondary"
                className="font-mono text-xs font-bold"
              >
                CEFR {assignment.targetCefrLevel ?? assignment.topic?.cefrLevel}
              </Badge>
            )}

            {p.passed === true && (
              <Badge
                variant="outline"
                className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 font-bold"
              >
                ĐÃ ĐẠT TIÊU CHUẨN
              </Badge>
            )}
            {p.passed === false && (
              <Badge
                variant="outline"
                className="border-destructive/30 bg-destructive/10 text-destructive font-bold"
              >
                CHƯA ĐẠT TIÊU CHUẨN
              </Badge>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            {assignment.title}
          </h1>

          {assignment.instructions && (
            <p className="text-sm text-text-muted leading-relaxed max-w-3xl">
              {assignment.instructions}
            </p>
          )}
        </div>

        {/* Configuration grid */}
        <div className="grid gap-3 pt-3 border-t border-border/60 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          {/* Topic */}
          <div className="space-y-1 rounded-xl border border-border/50 bg-muted/20 p-3">
            <span className="text-text-muted font-medium flex items-center gap-1.5">
              <BookOpen aria-hidden className="size-3.5 text-primary" />
              Chủ đề bài học
            </span>
            <p className="text-sm font-semibold text-foreground truncate">
              {assignment.topic?.title ?? 'Không xác định'}
            </p>
            {assignment.topic && (
              <p className="text-[11px] text-text-muted">
                CEFR {assignment.topic.cefrLevel}
              </p>
            )}
          </div>

          {/* Due date */}
          <div className="space-y-1 rounded-xl border border-border/50 bg-muted/20 p-3">
            <span className="text-text-muted font-medium flex items-center gap-1.5">
              <Calendar aria-hidden className="size-3.5" />
              Hạn nộp bài
            </span>
            <p
              className={`text-sm font-semibold ${overdue ? 'text-destructive' : 'text-foreground'}`}
            >
              {formatDate(assignment.dueAt)}
            </p>
            <p className="text-[11px] text-text-muted">
              {overdue
                ? 'Đã quá thời hạn nộp bài'
                : 'Vui lòng hoàn thành trước hạn'}
            </p>
          </div>

          {/* Criteria */}
          <div className="space-y-1 rounded-xl border border-border/50 bg-muted/20 p-3">
            <span className="text-text-muted font-medium flex items-center gap-1.5">
              <ClipboardCheck
                aria-hidden
                className="size-3.5 text-emerald-600"
              />
              Yêu cầu hoàn thành
            </span>
            <p className="text-sm font-semibold text-foreground">
              Điểm đạt: {assignment.passPercent}%
            </p>
            <p className="text-[11px] text-text-muted">
              Tối đa {assignment.maxRuns} lượt làm
            </p>
          </div>

          {/* Target Level */}
          <div className="space-y-1 rounded-xl border border-border/50 bg-muted/20 p-3">
            <span className="text-text-muted font-medium flex items-center gap-1.5">
              <GraduationCap aria-hidden className="size-3.5" />
              Cấp độ mục tiêu
            </span>
            <p className="text-sm font-semibold text-foreground truncate">
              CEFR {assignment.targetCefrLevel}
            </p>
            <p className="text-[11px] text-text-muted">
              Được giao cho học viên
            </p>
          </div>
        </div>
      </Card>

      {/* Progress & Results Card */}
      <Card className="rounded-2xl border border-border/80 bg-surface p-6 shadow-card space-y-5">
        <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
          <Trophy aria-hidden className="size-5 text-amber-500" />
          <span>Kết quả và Tiến độ bài làm</span>
        </h2>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-border/60 bg-muted/20 p-4 text-center">
            <span className="text-xs text-text-muted">Lượt đã làm</span>
            <p className="mt-1 text-2xl font-extrabold text-foreground">
              {p.runsStarted}{' '}
              <span className="text-sm font-normal text-text-muted">
                / {assignment.maxRuns}
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-border/60 bg-muted/20 p-4 text-center">
            <span className="text-xs text-text-muted">Điểm cao nhất</span>
            <p className="mt-1 text-2xl font-extrabold text-primary font-mono">
              {p.percent != null ? `${p.percent}%` : '—'}
            </p>
          </div>

          <div className="rounded-xl border border-border/60 bg-muted/20 p-4 text-center">
            <span className="text-xs text-text-muted">Trạng thái đạt</span>
            <p className="mt-1 text-base font-extrabold">
              {p.passed === true ? (
                <span className="text-emerald-600">ĐẠT CHUẨN</span>
              ) : p.passed === false ? (
                <span className="text-destructive">CHƯA ĐẠT</span>
              ) : (
                <span className="text-text-muted">Chưa nộp bài</span>
              )}
            </p>
          </div>

          <div className="rounded-xl border border-border/60 bg-muted/20 p-4 text-center">
            <span className="text-xs text-text-muted">Hoàn thành gần nhất</span>
            <p className="mt-1 text-xs font-semibold text-foreground">
              {formatDate(p.completedAt)}
            </p>
          </div>
        </div>

        {/* Actions bar */}
        <div className="pt-4 border-t border-border/60 flex flex-col sm:flex-row items-center gap-3">
          {p.state === 'IN_PROGRESS' && p.mayStart ? (
            <Button
              onClick={() => void handleStart(false)}
              disabled={starting}
              className="w-full sm:w-auto gap-2 min-h-11 px-6 font-semibold"
            >
              <Play aria-hidden className="size-4 fill-current" />
              <span>
                {starting ? 'Đang chuẩn bị phiên học…' : 'Tiếp tục bài làm'}
              </span>
            </Button>
          ) : p.state === 'AVAILABLE' && p.mayStart ? (
            <Button
              onClick={() => void handleStart(false)}
              disabled={starting}
              className="w-full sm:w-auto gap-2 min-h-11 px-6 font-semibold"
            >
              <Play aria-hidden className="size-4 fill-current" />
              <span>
                {starting ? 'Đang chuẩn bị phiên học…' : 'Bắt đầu làm bài'}
              </span>
            </Button>
          ) : p.state === 'COMPLETED' && p.mayRetry ? (
            <Button
              onClick={() => void handleStart(true)}
              disabled={starting}
              className="w-full sm:w-auto gap-2 min-h-11 px-6 font-semibold"
            >
              <RotateCcw aria-hidden className="size-4" />
              <span>
                {starting
                  ? 'Đang chuẩn bị phiên học…'
                  : 'Làm lại bài (Còn lượt)'}
              </span>
            </Button>
          ) : (
            <div className="flex items-center gap-2 text-xs text-text-muted">
              {overdue ? (
                <span className="text-destructive font-medium">
                  Bài tập đã kết thúc thời hạn nộp bài.
                </span>
              ) : p.runsStarted >= assignment.maxRuns ? (
                <span>
                  Bạn đã sử dụng hết {assignment.maxRuns} lượt làm bài cho phép.
                </span>
              ) : (
                <span>Bài tập hiện không khả dụng để làm tiếp.</span>
              )}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
