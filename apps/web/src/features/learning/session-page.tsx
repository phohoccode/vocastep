'use client';

import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import {
  BackToTopics,
  Loading,
  PageHeading,
  primaryButton,
  secondaryButton,
} from '@/components/ui';
import { api, ApiClientError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import { learningId } from '@/lib/learning-contracts';
import { activityLabels } from '@/lib/learning';
import type { LearningActivityType, LearningAttempt } from '@/lib/types';
import { LearningError } from './learning-error';
import { AttemptCanvas } from './attempt-canvas';
import { AttemptResult } from './attempt-result';
import { CheckCircle2, CircleStop, Play, RotateCcw } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { ActivityIcon } from '@/components/activity-icon';

export function LearningSessionPage({ sessionId }: { sessionId: string }) {
  const { session: auth } = useAuth();
  const router = useRouter();
  const search = useSearchParams();
  const attemptId = search.get('attempt');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>(
    {},
  );
  const lock = useRef(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const abandonTrigger = useRef<HTMLButtonElement>(null);

  const load = useCallback(async () => {
    if (!learningId(sessionId))
      throw new ApiClientError(404, 'NOT_FOUND', 'Bài học không khả dụng.');
    const { data: session } = await auth.authenticated((token) =>
      api.learningSession(token, sessionId),
    );
    let attempt: LearningAttempt | null = null;
    let attemptError: unknown = null;
    if (attemptId) {
      try {
        if (
          !learningId(attemptId) ||
          !session.activities.some((a) =>
            a.attempts.some((t) => t.id === attemptId),
          )
        )
          throw new ApiClientError(404, 'NOT_FOUND', 'Bài học không khả dụng.');
        const response = await auth.authenticated((token) =>
          api.learningAttempt(token, attemptId),
        );
        if (response.data.sessionId !== sessionId)
          throw new ApiClientError(404, 'NOT_FOUND', 'Bài học không khả dụng.');
        attempt = response.data;
      } catch (e) {
        attemptError = e;
      }
    }
    return { session, attempt, attemptError };
  }, [auth, sessionId, attemptId]);

  const result = useResource(load, `learning:${sessionId}:${attemptId ?? ''}`);

  function reload() {
    setError(null);
    result.retry();
  }

  async function action(operation: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      await operation();
    } catch (e) {
      setError(e);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function start(type: LearningActivityType) {
    await action(async () => {
      const { data } = await auth.authenticated((token) =>
        api.startLearningAttempt(token, sessionId, type),
      );
      router.push(
        `/learning/${sessionId}?attempt=${encodeURIComponent(data.id)}`,
      );
      result.retry();
    });
  }

  async function abandon() {
    setConfirmOpen(false);
    await action(async () => {
      await auth.authenticated((token) =>
        api.abandonLearningSession(token, sessionId),
      );
      router.replace(`/learning/${sessionId}`);
      result.retry();
    });
  }

  const state = result.data;
  const current = state?.session;
  const attempt = state?.attempt;
  const hasActive =
    current?.status === 'ACTIVE' ||
    current?.activities.some((a) => a.inProgressAttemptId);

  return (
    <div className="space-y-6">
      <BackToTopics />
      {result.loading && <Loading>Đang tải phiên học…</Loading>}
      {result.error !== null && (
        <LearningError error={result.error} onRetry={reload} />
      )}
      {current && (
        <>
          <PageHeading
            step={`Bước 4 · Luyện tập · ${current.topic.level}`}
            title={current.topic.title}
          >
            <p>
              {attempt
                ? `Hoạt động ${attempt.sequenceOrder}/5 · Lần ${attempt.attemptNumber}`
                : `Đã hoàn tất ${current.completedActivities}/5 hoạt động`}
            </p>
          </PageHeading>

          {/* Stepper Navigation */}
          <nav
            aria-label="Các bước học"
            className="mb-8 grid gap-2.5 sm:grid-cols-5"
          >
            {current.activities.map((a) => {
              const isCurrentStep = attempt?.activityType === a.activityType;

              return (
                <div
                  key={a.activityType}
                  aria-current={isCurrentStep ? 'step' : undefined}
                  className={`flex flex-col justify-between rounded-2xl border p-4 text-sm transition-all duration-200 ${
                    isCurrentStep
                      ? 'border-primary ring-2 ring-primary/25 bg-primary-soft/80 shadow-xs'
                      : a.completed
                        ? 'border-success/30 bg-success/5'
                        : a.available
                          ? 'border-border/80 bg-surface'
                          : 'border-border/40 bg-muted/30 opacity-70'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
                        {a.sequenceOrder}
                      </span>
                      <ActivityIcon type={a.activityType} className="size-4" />
                    </div>
                    <p className="font-bold text-foreground text-sm line-clamp-1">
                      <span className="font-semibold">{a.sequenceOrder}. </span>
                      {activityLabels[a.activityType]}
                    </p>
                  </div>
                  <span
                    className={`mt-3 block text-xs font-semibold ${
                      a.completed
                        ? 'text-success'
                        : isCurrentStep
                          ? 'text-primary'
                          : 'text-text-muted'
                    }`}
                  >
                    {a.completed
                      ? 'Hoàn tất'
                      : a.inProgressAttemptId
                        ? 'Đang học'
                        : a.available
                          ? 'Sẵn sàng'
                          : 'Chưa mở'}
                  </span>
                </div>
              );
            })}
          </nav>

          {error !== null && (
            <div className="mb-6">
              <LearningError error={error} onRetry={reload} />
            </div>
          )}

          {state.attemptError !== null ? (
            <LearningError error={state.attemptError} onRetry={reload} />
          ) : attempt ? (
            <>
              {attempt.status === 'COMPLETED' ? (
                <AttemptResult
                  attempt={attempt}
                  onRetry={
                    current.activities.find(
                      (a) => a.activityType === attempt.activityType,
                    )?.available && error === null
                      ? () => void start(attempt.activityType)
                      : undefined
                  }
                  busy={busy}
                />
              ) : attempt.status === 'ABANDONED' ? (
                <Card asChild>
                  <div className="space-y-4 rounded-2xl border border-border/80 bg-surface p-8 text-center shadow-xs">
                    <h2 className="text-xl font-bold text-foreground">
                      Lần học đã kết thúc
                    </h2>
                    <p className="text-sm text-text-muted">
                      Lịch sử được giữ lại. Bạn có thể trở về phiên học.
                    </p>
                    <Link
                      className={secondaryButton}
                      href={`/learning/${sessionId}`}
                    >
                      Xem phiên học
                    </Link>
                  </div>
                </Card>
              ) : (
                <AttemptCanvas
                  key={
                    attempt.id +
                    ':' +
                    attempt.questions.map((q) => q.responses.length).join(',')
                  }
                  attempt={attempt}
                  onReload={reload}
                  cachedDraft={drafts[attempt.id] ?? {}}
                  onDraftChange={(draft) =>
                    setDrafts((values) => ({ ...values, [attempt.id]: draft }))
                  }
                  disabled={busy}
                  onBusyChange={(value) => {
                    lock.current = value;
                    setBusy(value);
                  }}
                />
              )}
            </>
          ) : (
            <>
              {current.status === 'COMPLETED' && (
                <Card asChild>
                  <section
                    aria-label="Tổng kết phiên học"
                    className="mb-8 space-y-4 rounded-2xl border-2 border-success/30 bg-gradient-to-br from-surface to-success/10 p-6 sm:p-8 shadow-card"
                  >
                    <h2 className="flex items-center gap-2.5 text-2xl font-extrabold text-foreground tracking-tight">
                      <CheckCircle2
                        aria-hidden
                        className="size-6 text-success"
                      />
                      <span>Hoàn tất chủ đề</span>
                    </h2>
                    <p className="text-2xl font-black text-foreground">
                      Điểm phiên học ban đầu:{' '}
                      <span className="text-primary">
                        {current.totalScore ?? '—'}
                      </span>
                    </p>
                    <p className="text-sm text-text-muted leading-relaxed max-w-xl">
                      Tổng điểm từ lần hoàn tất đầu tiên của mỗi hoạt động.
                      Luyện lại không thay đổi tổng điểm này.
                    </p>
                  </section>
                </Card>
              )}

              {current.status === 'ABANDONED' && (
                <div
                  role="status"
                  className="mb-6 rounded-xl border border-accent/40 bg-accent-soft/60 p-4 text-sm text-accent-foreground"
                >
                  Phiên học đã kết thúc theo lựa chọn của bạn. Lịch sử đã lưu
                  được giữ lại.
                </div>
              )}

              {/* Activity Cards List */}
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-border/50 pb-3">
                  <h3 className="text-lg font-bold text-foreground">
                    Danh sách các hoạt động học
                  </h3>
                  <span className="text-xs text-text-muted">
                    {current.completedActivities}/5 hoàn tất
                  </span>
                </div>

                <ul className="space-y-4">
                  {current.activities.map((a) => (
                    <Card asChild key={a.activityType}>
                      <li className="space-y-5 rounded-2xl border border-border/80 bg-surface p-6 shadow-xs transition-all duration-200 hover:border-primary/40 hover:shadow-card">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/40 pb-3">
                          <div className="flex items-center gap-3">
                            <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                              <ActivityIcon
                                type={a.activityType}
                                className="size-5"
                              />
                            </span>
                            <div>
                              <h2 className="text-lg font-extrabold text-foreground">
                                {a.sequenceOrder}.{' '}
                                {activityLabels[a.activityType]}
                              </h2>
                              <p className="text-xs text-text-muted">
                                {a.completed
                                  ? 'Hoạt động đã hoàn tất'
                                  : a.inProgressAttemptId
                                    ? 'Đang có lần học mở dở'
                                    : a.available
                                      ? 'Sẵn sàng để bắt đầu'
                                      : 'Hoàn thành các hoạt động trước để mở'}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {a.inProgressAttemptId ? (
                              <Link
                                className={`${primaryButton} text-sm font-semibold`}
                                href={`/learning/${sessionId}?attempt=${encodeURIComponent(a.inProgressAttemptId)}`}
                              >
                                Tiếp tục hoạt động {a.sequenceOrder}
                              </Link>
                            ) : (
                              <Button
                                type="button"
                                className={`${a.completed ? secondaryButton : primaryButton} text-sm font-semibold`}
                                disabled={
                                  !a.available || busy || error !== null
                                }
                                onClick={() => void start(a.activityType)}
                              >
                                {a.completed ? (
                                  <>
                                    <RotateCcw aria-hidden className="size-4" />{' '}
                                    Luyện lại hoạt động {a.sequenceOrder}
                                  </>
                                ) : a.available ? (
                                  <>
                                    <Play aria-hidden className="size-4" /> Bắt
                                    đầu hoạt động {a.sequenceOrder}
                                  </>
                                ) : (
                                  `Hoạt động ${a.sequenceOrder} chưa mở`
                                )}
                              </Button>
                            )}
                          </div>
                        </div>

                        {a.attempts.length > 0 && (
                          <div className="rounded-xl border border-border/50 bg-muted/20 p-4">
                            <p className="text-xs font-bold uppercase tracking-wider text-text-muted mb-2">
                              Lịch sử các lần luyện:
                            </p>
                            <ul
                              aria-label={`Lịch sử hoạt động ${a.sequenceOrder}`}
                              className="space-y-2 text-sm"
                            >
                              {a.attempts.map((t) => (
                                <li
                                  key={t.id}
                                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/40 bg-surface/70 px-3 py-2"
                                >
                                  <span className="text-text-muted">
                                    <strong className="text-foreground">
                                      Lần {t.attemptNumber}
                                    </strong>{' '}
                                    ·{' '}
                                    {t.status === 'COMPLETED'
                                      ? `Hoàn tất · Điểm ${t.score ?? '—'}/${t.maxScore ?? '—'}`
                                      : t.status === 'ABANDONED'
                                        ? 'Đã kết thúc'
                                        : 'Đang học'}
                                  </span>
                                  <Link
                                    className="inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4 hover:text-primary-hover text-xs"
                                    href={`/learning/${sessionId}?attempt=${encodeURIComponent(t.id)}`}
                                  >
                                    {t.status === 'COMPLETED'
                                      ? 'Xem kết quả'
                                      : 'Xem lần học'}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </li>
                    </Card>
                  ))}
                </ul>
              </div>
            </>
          )}

          {/* Navigation Action Footer */}
          <div className="mt-10 flex flex-wrap items-center gap-3 border-t border-border/60 pt-6">
            <Link
              className={secondaryButton}
              href={`/topics/${current.topic.slug}`}
            >
              Về chi tiết chủ đề
            </Link>
            <Link className={secondaryButton} href={`/learning/${sessionId}`}>
              Tổng quan phiên học
            </Link>
            {hasActive && (
              <Button
                type="button"
                className={`${secondaryButton} text-error hover:bg-error/10 hover:border-error/30`}
                disabled={busy}
                ref={abandonTrigger}
                onClick={() => setConfirmOpen(true)}
              >
                <CircleStop aria-hidden className="size-4" /> Kết thúc phiên /
                lần luyện đang mở
              </Button>
            )}
          </div>

          {/* Abandon Dialog */}
          <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
            <DialogContent
              showCloseButton={false}
              className="rounded-2xl border-border/80 bg-surface p-6 sm:p-8 shadow-card"
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                abandonTrigger.current?.focus();
              }}
            >
              <DialogTitle className="text-xl font-extrabold tracking-tight text-foreground">
                Kết thúc phần học đang mở?
              </DialogTitle>
              <DialogDescription className="text-sm text-text-muted leading-relaxed">
                Lịch sử đã lưu được giữ lại. Phiên đang học sẽ được kết thúc;
                phiên đã hoàn tất chỉ hủy lần luyện lại đang mở.
              </DialogDescription>
              <div className="flex flex-wrap gap-3 pt-3">
                <Button
                  type="button"
                  className={secondaryButton}
                  onClick={() => setConfirmOpen(false)}
                >
                  Tiếp tục học
                </Button>
                <Button
                  type="button"
                  className={`${primaryButton} bg-destructive text-destructive-foreground hover:bg-destructive/90 text-white`}
                  disabled={busy}
                  onClick={() => void abandon()}
                >
                  Xác nhận kết thúc
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}
