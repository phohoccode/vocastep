'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { api } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  EmptyState,
  ErrorNotice,
  Loading,
  primaryButton,
  secondaryButton,
} from '@/components/ui';
import type { LearnerSessionItem } from '@/lib/types';
import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Compass,
  GraduationCap,
  History,
  Layers,
  Play,
  Sparkles,
  Target,
  ShieldAlert,
} from 'lucide-react';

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

function statusBadge(status: LearnerSessionItem['status']) {
  switch (status) {
    case 'COMPLETED':
      return (
        <Badge
          variant="outline"
          className="border-success/30 bg-success/10 text-success font-semibold"
        >
          <CheckCircle2 aria-hidden className="mr-1 size-3.5" />
          Hoàn thành
        </Badge>
      );
    case 'ACTIVE':
      return (
        <Badge
          variant="outline"
          className="border-primary/30 bg-primary/10 text-primary font-semibold"
        >
          <Clock aria-hidden className="mr-1 size-3.5" />
          Đang học
        </Badge>
      );
    case 'ABANDONED':
      return (
        <Badge
          variant="outline"
          className="border-border bg-muted/30 text-text-muted font-medium"
        >
          Đã dừng
        </Badge>
      );
  }
}

function AdminRoleNotice() {
  return (
    <Card asChild>
      <section className="mx-auto max-w-lg space-y-4 rounded-2xl border border-border/80 bg-surface p-8 text-center shadow-card">
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary mb-2">
          <ShieldAlert aria-hidden className="size-7" />
        </span>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
          Bảng tổng quan học tập dành cho học viên
        </h1>
        <p className="text-sm text-text-muted leading-relaxed">
          Bạn đang đăng nhập với tài khoản Quản trị viên (ADMIN). Dữ liệu tiến
          độ học tập và ôn tập từ vựng chỉ dành cho tài khoản Học viên
          (STUDENT).
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <Link href="/admin/content" className={primaryButton}>
            Đến Content Studio
          </Link>
          <Link href="/topics" className={secondaryButton}>
            Xem kho chủ đề
          </Link>
        </div>
      </section>
    </Card>
  );
}

function TeacherRoleNotice() {
  return (
    <Card asChild>
      <section className="mx-auto max-w-lg space-y-4 rounded-2xl border border-border/80 bg-surface p-8 text-center shadow-card">
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 mb-2">
          <GraduationCap aria-hidden className="size-7" />
        </span>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
          Bảng tổng quan học tập dành cho học viên
        </h1>
        <p className="text-sm text-text-muted leading-relaxed">
          Bạn đang đăng nhập với tài khoản Giáo viên (TEACHER). Dữ liệu học tập
          cá nhân chỉ khả dụng cho tài khoản Học viên (STUDENT). Bạn có thể truy
          cập khu vực Quản lý lớp học để tạo lớp và quản lý học viên.
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <Link href="/teacher/classrooms" className={primaryButton}>
            Đến Quản lý lớp học
          </Link>
          <Link href="/topics" className={secondaryButton}>
            Xem kho chủ đề
          </Link>
        </div>
      </section>
    </Card>
  );
}

function StudentDashboard() {
  const { session, user, level } = useAuth();
  const [selectedProgressLevel, setSelectedProgressLevel] = useState<
    string | null
  >(null);

  const loadDashboard = useCallback(async () => {
    return session.authenticated(async (token) => {
      const [dashRes, progRes, revRes] = await Promise.all([
        api.learnerDashboard(token),
        api.learnerProgress(token),
        api.learnerReviewWords(token, 1, 20),
      ]);
      return {
        dashboard: dashRes.data,
        progress: progRes.data,
        reviewWords: revRes.data,
      };
    });
  }, [session]);

  const resource = useResource(
    loadDashboard,
    `learner:dashboard:${user?.id ?? 'anon'}`,
  );

  if (resource.loading) {
    return <Loading>Đang tải bảng tổng quan học tập…</Loading>;
  }

  if (resource.error) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Compass aria-hidden className="size-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Tổng quan học tập
            </h1>
            <p className="text-sm text-text-muted">
              Theo dõi tiến độ và các hoạt động học từ vựng của bạn
            </p>
          </div>
        </div>
        <ErrorNotice error={resource.error} onRetry={resource.retry} />
      </div>
    );
  }

  const data = resource.data;
  if (!data) return null;

  const { dashboard, progress, reviewWords } = data;
  const { summary, recentSessions } = dashboard;

  // Find first resumable active session
  const activeSession = recentSessions.find((s) => s.status === 'ACTIVE');

  // Filter topics in progress view by level if selected
  const activeLevelCode = selectedProgressLevel ?? level ?? 'A1';
  const displayedTopics = progress.topics.filter(
    (t) => t.topic.level.code === activeLevelCode,
  );

  return (
    <div className="space-y-10">
      {/* 1. Header & Target Level Greeting */}
      <section
        aria-labelledby="dashboard-heading"
        className="flex flex-col gap-4 rounded-3xl border border-border/80 bg-gradient-to-br from-surface via-surface to-primary-soft/30 p-6 shadow-xs backdrop-blur-xs sm:p-8"
      >
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              <Sparkles aria-hidden className="size-3.5" />
              <span>Tiến độ học tập cá nhân</span>
            </div>
            <h1
              id="dashboard-heading"
              className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl"
            >
              Chào mừng trở lại, {user?.displayName ?? 'bạn'}!
            </h1>
            <p className="text-sm text-text-muted">
              {summary.hasActivity
                ? 'Tiếp tục rèn luyện vốn từ vựng với các hoạt động tương tác khoa học.'
                : 'Bắt đầu bài học đầu tiên để từng bước mở rộng vốn từ vựng tiếng Anh.'}
            </p>
          </div>

          {/* Current Target Level Chip */}
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/70 bg-surface/90 p-3.5 shadow-2xs">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-foreground border border-accent/20">
              <GraduationCap aria-hidden className="size-5 text-accent" />
            </span>
            <div className="space-y-0.5">
              <span className="text-xs font-medium text-text-muted block">
                Mục tiêu hiện tại
              </span>
              <span className="font-bold text-sm text-foreground">
                {level ? (level === 'PRE_A1' ? 'Pre-A1' : level) : 'Chưa chọn'}
              </span>
            </div>
            <Link
              href="/levels"
              className={`${secondaryButton} ml-auto px-3 py-1.5 text-xs font-semibold`}
            >
              Đổi mục tiêu
            </Link>
          </div>
        </div>

        {summary.lastActivityAt && (
          <div className="flex items-center gap-2 border-t border-border/40 pt-3 text-xs text-text-muted">
            <Clock aria-hidden className="size-3.5 text-text-muted" />
            <span>
              Hoạt động gần nhất: {formatDate(summary.lastActivityAt)}
            </span>
          </div>
        )}
      </section>

      {/* 2. Primary Hero Action ("Tiếp tục học" vs "Khám phá chủ đề") */}
      <section aria-labelledby="primary-action-heading">
        {activeSession ? (
          <Card className="overflow-hidden border-2 border-primary/40 bg-gradient-to-r from-primary-soft/80 via-surface to-surface p-6 shadow-sm sm:p-7">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Badge
                    variant="default"
                    className="bg-primary text-primary-foreground font-semibold"
                  >
                    Đang học dở
                  </Badge>
                  <Badge variant="outline" className="font-medium text-xs">
                    {activeSession.topic.level.label}
                  </Badge>
                </div>
                <div>
                  <h2
                    id="primary-action-heading"
                    className="text-xl font-bold tracking-tight text-foreground sm:text-2xl"
                  >
                    {activeSession.topic.title}
                  </h2>
                  <p className="mt-1 text-sm text-text-muted">
                    Đã hoàn thành {activeSession.completedActivities}/5 hoạt
                    động học.
                  </p>
                </div>
                <div className="w-full max-w-xs space-y-1">
                  <Progress
                    value={(activeSession.completedActivities / 5) * 100}
                    className="h-2"
                  />
                  <span className="text-[11px] text-text-muted font-medium">
                    {Math.round((activeSession.completedActivities / 5) * 100)}%
                    chuỗi bài học
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center">
                <Link
                  href={`/learning/${activeSession.id}`}
                  className={`${primaryButton} gap-2 px-6 py-3 text-sm font-semibold shadow-md shadow-primary/20 hover:shadow-lg hover:shadow-primary/30`}
                >
                  <Play aria-hidden className="size-4 fill-current" />
                  <span>Tiếp tục học ngay</span>
                </Link>
              </div>
            </div>
          </Card>
        ) : (
          <Card className="overflow-hidden border border-border/80 bg-gradient-to-r from-surface via-surface to-accent-soft/20 p-6 shadow-xs sm:p-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                  <Sparkles aria-hidden className="size-3.5" />
                  <span>Sẵn sàng cho bài học tiếp theo</span>
                </div>
                <h2
                  id="primary-action-heading"
                  className="text-xl font-bold tracking-tight text-foreground sm:text-2xl"
                >
                  Khám phá kho chủ đề từ vựng
                </h2>
                <p className="text-sm text-text-muted max-w-xl">
                  Lựa chọn một chủ đề mới để bắt đầu chuỗi 5 hoạt động học tương
                  tác: nghe, nhìn, nối cặp, điền từ và chính tả.
                </p>
              </div>

              <div className="flex shrink-0 items-center">
                <Link
                  href="/topics"
                  className={`${primaryButton} gap-2 px-6 py-3 text-sm font-semibold shadow-sm hover:shadow-md`}
                >
                  <BookOpen aria-hidden className="size-4" />
                  <span>Khám phá chủ đề</span>
                </Link>
              </div>
            </div>
          </Card>
        )}
      </section>

      {/* 3. Summary Metrics Grid (SaaS Dashboard layout) */}
      <section aria-labelledby="metrics-heading" className="space-y-4">
        <h2
          id="metrics-heading"
          className="text-lg font-bold tracking-tight text-foreground"
        >
          Chỉ số học tập tổng quan
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Metric 1: Topics Started & Completed */}
          <Card className="rounded-2xl border-border/70 p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-text-muted">
                Chủ đề đã học
              </span>
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <BookOpenCheck aria-hidden className="size-4" />
              </span>
            </div>
            <div className="mt-3">
              <p className="text-2xl font-extrabold text-foreground">
                {summary.startedTopics}
              </p>
              <div className="mt-1 flex items-center justify-between text-xs text-text-muted">
                <span>{summary.completedTopics} đã hoàn thành</span>
                {summary.topicCompletionPercent !== null && (
                  <Badge
                    variant="secondary"
                    className="font-semibold text-[11px] px-1.5 py-0"
                  >
                    {summary.topicCompletionPercent}%
                  </Badge>
                )}
              </div>
            </div>
          </Card>

          {/* Metric 2: Completed Activities */}
          <Card className="rounded-2xl border-border/70 p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-text-muted">
                Hoạt động hoàn thành
              </span>
              <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
                <Layers aria-hidden className="size-4" />
              </span>
            </div>
            <div className="mt-3">
              <p className="text-2xl font-extrabold text-foreground">
                {summary.completedActivities}
              </p>
              <p className="mt-1 text-xs text-text-muted">
                Qua 5 dạng hoạt động tương tác
              </p>
            </div>
          </Card>

          {/* Metric 3: Started Sessions */}
          <Card className="rounded-2xl border-border/70 p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-text-muted">
                Tổng phiên học
              </span>
              <span className="flex size-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
                <History aria-hidden className="size-4" />
              </span>
            </div>
            <div className="mt-3">
              <p className="text-2xl font-extrabold text-foreground">
                {summary.startedSessions}
              </p>
              <p className="mt-1 text-xs text-text-muted truncate">
                {summary.activeSessions} đang học · {summary.completedSessions}{' '}
                xong · {summary.abandonedSessions} dừng
              </p>
            </div>
          </Card>

          {/* Metric 4: First-Try Accuracy */}
          <Card className="rounded-2xl border-border/70 p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-text-muted">
                Độ chính xác lần đầu
              </span>
              <span className="flex size-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600">
                <Target aria-hidden className="size-4" />
              </span>
            </div>
            <div className="mt-3">
              <p className="text-2xl font-extrabold text-foreground">
                {summary.accuracyPercent !== null
                  ? `${summary.accuracyPercent}%`
                  : 'Chưa có'}
              </p>
              <p className="mt-1 text-xs text-text-muted">
                {summary.totalScore !== null && summary.maxScore !== null
                  ? `${summary.totalScore}/${summary.maxScore} điểm hoàn tất`
                  : 'Tính trên các phiên đã hoàn tất'}
              </p>
            </div>
          </Card>
        </div>
      </section>

      {/* 4. Recent Learning Sessions */}
      <section aria-labelledby="recent-sessions-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="recent-sessions-heading"
              className="text-lg font-bold tracking-tight text-foreground"
            >
              Phiên học gần đây
            </h2>
            <p className="text-xs text-text-muted">
              Lịch sử các phiên học được cập nhật trực tiếp từ máy chủ
            </p>
          </div>
          <Link
            href="/topics"
            className={`${secondaryButton} text-xs font-semibold gap-1`}
          >
            <span>Tất cả chủ đề</span>
            <ArrowRight aria-hidden className="size-3.5" />
          </Link>
        </div>

        {recentSessions.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {recentSessions.map((item) => (
              <Card
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border-border/70 p-5 shadow-2xs transition-all hover:border-primary/40 hover:shadow-xs"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className="font-semibold text-xs">
                      {item.topic.level.label}
                    </Badge>
                    {statusBadge(item.status)}
                  </div>

                  <div>
                    <h3 className="font-bold text-base text-foreground line-clamp-1">
                      {item.topic.title}
                    </h3>
                    <p className="text-xs text-text-muted mt-1">
                      Đã làm: {item.completedActivities}/5 hoạt động
                    </p>
                  </div>

                  {item.status === 'COMPLETED' &&
                    item.totalScore !== null &&
                    item.maxScore !== null && (
                      <div className="rounded-xl border border-success/20 bg-success/5 p-2.5 text-xs text-success font-medium">
                        Điểm: {item.totalScore}/{item.maxScore} (
                        {item.accuracyPercent}%)
                      </div>
                    )}

                  <p className="text-[11px] text-text-muted">
                    Cập nhật: {formatDate(item.lastActivityAt)}
                  </p>
                </div>

                <div className="pt-4 border-t border-border/40 mt-4 flex items-center justify-end">
                  {item.status === 'ACTIVE' ? (
                    <Link
                      href={`/learning/${item.id}`}
                      className={`${primaryButton} w-full text-xs font-semibold gap-1.5`}
                    >
                      <Play aria-hidden className="size-3.5 fill-current" />
                      <span>Tiếp tục phiên này</span>
                    </Link>
                  ) : (
                    <Link
                      href={`/topics/${item.topic.slug}`}
                      className={`${secondaryButton} w-full text-xs font-semibold gap-1.5`}
                    >
                      <BookOpen aria-hidden className="size-3.5" />
                      <span>Xem lại chủ đề</span>
                    </Link>
                  )}
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState>
            <p className="font-semibold text-foreground">
              Bạn chưa có phiên học nào
            </p>
            <p className="text-xs text-text-muted mt-1">
              Hãy chọn một chủ đề để bắt đầu bài học đầu tiên của bạn!
            </p>
            <div className="mt-4">
              <Link
                href="/topics"
                className={`${primaryButton} text-xs font-semibold`}
              >
                Bắt đầu học ngay
              </Link>
            </div>
          </EmptyState>
        )}
      </section>

      {/* 5. CEFR / Level Progress Section */}
      <section aria-labelledby="level-progress-heading" className="space-y-5">
        <div className="space-y-1">
          <h2
            id="level-progress-heading"
            className="text-lg font-bold tracking-tight text-foreground"
          >
            Tiến độ theo trình độ CEFR
          </h2>
          <p className="text-xs text-text-muted">
            Theo dõi phân bổ các chủ đề và hoạt động bạn đã hoàn thành qua từng
            cấp độ
          </p>
        </div>

        {/* Level Cards Selector */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
          {progress.levels.map((item) => {
            const isSelected = item.level.code === activeLevelCode;
            const hasData = item.hasActivity;

            return (
              <button
                type="button"
                key={item.level.code}
                onClick={() => setSelectedProgressLevel(item.level.code)}
                aria-pressed={isSelected}
                className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  isSelected
                    ? 'border-primary bg-primary-soft shadow-xs ring-1 ring-primary/30'
                    : 'border-border/70 bg-surface hover:border-border hover:bg-muted/20'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-extrabold text-sm text-foreground">
                      {item.level.label}
                    </span>
                    {hasData && (
                      <span
                        className="size-2 rounded-full bg-primary"
                        aria-label="Có dữ liệu"
                      />
                    )}
                  </div>
                  <p className="text-[11px] text-text-muted mt-1 line-clamp-1">
                    {hasData
                      ? `${item.completedTopics}/${item.startedTopics} chủ đề`
                      : 'Chưa có hoạt động'}
                  </p>
                </div>

                <div className="mt-3 pt-2 border-t border-border/40 text-[11px] text-text-muted">
                  {item.accuracyPercent !== null ? (
                    <span className="font-semibold text-foreground">
                      {item.accuracyPercent}% chính xác
                    </span>
                  ) : (
                    <span>—</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Level Topics Detail Card */}
        <Card className="rounded-2xl border-border/80 bg-surface/90 p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <GraduationCap aria-hidden className="size-5" />
              </span>
              <div>
                <h3 className="font-bold text-sm text-foreground">
                  Chủ đề đã bắt đầu ở cấp độ{' '}
                  {activeLevelCode === 'PRE_A1' ? 'Pre-A1' : activeLevelCode}
                </h3>
                <p className="text-xs text-text-muted">
                  Danh sách chủ đề theo mục tiêu học tập đã ghi nhận
                </p>
              </div>
            </div>

            <Link
              href={`/topics?level=${activeLevelCode}`}
              className={`${secondaryButton} text-xs font-semibold gap-1`}
            >
              <span>
                Xem tất cả chủ đề{' '}
                {activeLevelCode === 'PRE_A1' ? 'Pre-A1' : activeLevelCode}
              </span>
              <ArrowRight aria-hidden className="size-3.5" />
            </Link>
          </div>

          <div className="pt-4">
            {displayedTopics.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {displayedTopics.map((item) => (
                  <div
                    key={item.topic.id}
                    className="flex flex-col justify-between rounded-xl border border-border/60 bg-muted/10 p-3.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-semibold text-sm text-foreground">
                          {item.topic.title}
                        </h4>
                        <Badge variant="outline" className="text-[10px]">
                          {item.completedSessions > 0 ? 'Đã xong' : 'Đang học'}
                        </Badge>
                      </div>
                      <p className="text-xs text-text-muted mt-1">
                        {item.startedSessions} phiên học ·{' '}
                        {item.completedActivities} hoạt động đã làm
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-border/40 pt-2 text-xs">
                      <span className="text-text-muted">
                        {item.accuracyPercent !== null
                          ? `Độ chính xác: ${item.accuracyPercent}%`
                          : 'Chưa có điểm'}
                      </span>
                      <Link
                        href={`/topics/${item.topic.slug}`}
                        className="font-medium text-primary hover:underline"
                      >
                        Học lại &rarr;
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-text-muted">
                Bạn chưa bắt đầu chủ đề nào ở cấp độ này.{' '}
                <Link
                  href={`/topics?level=${activeLevelCode}`}
                  className="font-semibold text-primary underline"
                >
                  Khám phá chủ đề{' '}
                  {activeLevelCode === 'PRE_A1' ? 'Pre-A1' : activeLevelCode}{' '}
                  ngay!
                </Link>
              </div>
            )}
          </div>
        </Card>
      </section>

      {/* 6. Words to Review Section */}
      <section aria-labelledby="review-heading" className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="review-heading"
              className="text-lg font-bold tracking-tight text-foreground"
            >
              Từ vựng cần ôn tập
            </h2>
            <p className="text-xs text-text-muted">
              Tập hợp các từ vựng bạn trả lời chưa đúng trong lần thử đầu tiên
              của các bài học đã hoàn thành
            </p>
          </div>
        </div>

        {reviewWords.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {reviewWords.map((word) => (
              <Card
                key={word.senseId}
                className="flex flex-col justify-between rounded-2xl border-border/70 p-4 shadow-2xs hover:border-amber-400/40 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="font-extrabold text-base text-foreground tracking-tight"
                      lang="en"
                    >
                      {word.headword}
                    </span>
                    <Badge
                      variant="outline"
                      className="border-amber-300 bg-amber-50 text-amber-700 text-[11px] font-semibold"
                    >
                      {word.incorrectFirstAnswers} lần chưa đúng
                    </Badge>
                  </div>

                  <p className="text-sm text-text-muted font-medium">
                    {word.meaningVi}
                  </p>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <Badge
                      variant="secondary"
                      className="text-[10px] font-medium"
                    >
                      {word.level.label}
                    </Badge>
                    {word.topics.map((t) => (
                      <Badge
                        key={t.id}
                        variant="outline"
                        className="text-[10px] font-normal text-text-muted"
                      >
                        {t.title}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="mt-3 border-t border-border/40 pt-2 text-[11px] text-text-muted flex items-center justify-between">
                  <span>
                    Lần sai gần nhất: {formatDate(word.lastIncorrectAt)}
                  </span>
                  {word.topics[0] && (
                    <Link
                      href={`/topics/${word.topics[0].slug}`}
                      className="font-medium text-primary hover:underline text-[11px]"
                    >
                      Ôn theo chủ đề
                    </Link>
                  )}
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="rounded-2xl border border-dashed border-border/80 bg-surface/60 p-8 text-center shadow-none">
            <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
              <CheckCircle2 aria-hidden className="size-6" />
            </span>
            <h3 className="mt-3 font-semibold text-sm text-foreground">
              Không có từ vựng cần ôn tập
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-xs text-text-muted leading-relaxed">
              Các từ bạn trả lời chưa đúng trong lần làm bài đầu tiên của các
              bài học đã hoàn thành sẽ tự động xuất hiện tại đây để bạn tiện ôn
              luyện.
            </p>
          </Card>
        )}
      </section>

      {/* 7. Quick Entry Points */}
      <section
        aria-labelledby="quick-actions-heading"
        className="space-y-4 pt-2"
      >
        <h2
          id="quick-actions-heading"
          className="text-sm font-semibold text-text-muted uppercase tracking-wider"
        >
          Lối tắt học tập
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            href="/topics"
            className="flex items-center justify-between rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs transition-all hover:border-primary/40 hover:shadow-xs group"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary group-hover:scale-105 transition-transform">
                <BookOpen aria-hidden className="size-5" />
              </span>
              <div>
                <p className="font-bold text-sm text-foreground">
                  Thư viện chủ đề
                </p>
                <p className="text-xs text-text-muted">
                  Duyệt và chọn chủ đề từ vựng theo cấp độ
                </p>
              </div>
            </div>
            <ArrowRight
              aria-hidden
              className="size-4 text-text-muted group-hover:text-primary group-hover:translate-x-0.5 transition-all"
            />
          </Link>

          <Link
            href="/levels"
            className="flex items-center justify-between rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs transition-all hover:border-primary/40 hover:shadow-xs group"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-accent-soft text-accent group-hover:scale-105 transition-transform">
                <GraduationCap aria-hidden className="size-5" />
              </span>
              <div>
                <p className="font-bold text-sm text-foreground">
                  Chọn mục tiêu CEFR
                </p>
                <p className="text-xs text-text-muted">
                  Thay đổi cấp độ từ Pre-A1 đến C2 bất kỳ lúc nào
                </p>
              </div>
            </div>
            <ArrowRight
              aria-hidden
              className="size-4 text-text-muted group-hover:text-primary group-hover:translate-x-0.5 transition-all"
            />
          </Link>
        </div>
      </section>
    </div>
  );
}

export function DashboardPage() {
  const { user, status } = useAuth();

  if (status === 'loading') {
    return <Loading>Đang tải bảng tổng quan học tập…</Loading>;
  }

  if (user?.role === 'ADMIN') {
    return <AdminRoleNotice />;
  }

  if (user?.role === 'TEACHER') {
    return <TeacherRoleNotice />;
  }

  return <StudentDashboard />;
}
