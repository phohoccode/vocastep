'use client';

import { Card } from '@/components/ui/card';

import { Button } from '@/components/ui/button';

import { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import {
  BackToTopics,
  cardClass,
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
    <>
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
          <nav
            aria-label="Các bước học"
            className="mb-6 grid gap-2 sm:grid-cols-5"
          >
            {current.activities.map((a) => (
              <div
                key={a.activityType}
                aria-current={
                  attempt?.activityType === a.activityType ? 'step' : undefined
                }
                className={`rounded-control border px-3 py-3 text-sm ${attempt?.activityType === a.activityType ? 'border-primary bg-primary-soft font-semibold' : 'border-border bg-surface'}`}
              >
                <ActivityIcon type={a.activityType} />
                <span className="font-semibold">{a.sequenceOrder}. </span>
                {activityLabels[a.activityType]}
                <span className="mt-1 block text-xs">
                  {a.completed
                    ? 'Hoàn tất'
                    : a.inProgressAttemptId
                      ? 'Đang học'
                      : a.available
                        ? 'Sẵn sàng'
                        : 'Chưa mở'}
                </span>
              </div>
            ))}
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
                  <div className={cardClass}>
                    <h2 className="text-xl font-bold">Lần học đã kết thúc</h2>
                    <p>Lịch sử được giữ lại. Bạn có thể trở về phiên học.</p>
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
                    className={`${cardClass} mb-6 space-y-3`}
                  >
                    <h2 className="flex items-center gap-2 text-2xl font-bold">
                      <CheckCircle2 aria-hidden /> Hoàn tất chủ đề
                    </h2>
                    <p className="text-xl font-bold">
                      Điểm phiên học ban đầu: {current.totalScore ?? '—'}
                    </p>
                    <p className="text-text-muted">
                      Tổng điểm từ lần hoàn tất đầu tiên của mỗi hoạt động.
                      Luyện lại không thay đổi tổng điểm này.
                    </p>
                  </section>
                </Card>
              )}
              {current.status === 'ABANDONED' && (
                <p
                  role="status"
                  className="mb-6 rounded-control bg-accent-soft p-4"
                >
                  Phiên học đã kết thúc theo lựa chọn của bạn. Lịch sử đã lưu
                  được giữ lại.
                </p>
              )}
              <ul className="space-y-4">
                {current.activities.map((a) => (
                  <Card asChild key={a.activityType}>
                    <li className={`${cardClass} space-y-4`}>
                      <h2 className="text-lg font-bold">
                        {a.sequenceOrder}. {activityLabels[a.activityType]}
                      </h2>
                      <div className="flex flex-wrap gap-3">
                        {a.inProgressAttemptId ? (
                          <Link
                            className={primaryButton}
                            href={`/learning/${sessionId}?attempt=${encodeURIComponent(a.inProgressAttemptId)}`}
                          >
                            Tiếp tục hoạt động {a.sequenceOrder}
                          </Link>
                        ) : (
                          <Button
                            type="button"
                            className={
                              a.completed ? secondaryButton : primaryButton
                            }
                            disabled={!a.available || busy || error !== null}
                            onClick={() => void start(a.activityType)}
                          >
                            {a.completed ? (
                              <>
                                <RotateCcw aria-hidden /> Luyện lại hoạt động{' '}
                                {a.sequenceOrder}
                              </>
                            ) : a.available ? (
                              <>
                                <Play aria-hidden /> Bắt đầu hoạt động{' '}
                                {a.sequenceOrder}
                              </>
                            ) : (
                              `Hoạt động ${a.sequenceOrder} chưa mở`
                            )}
                          </Button>
                        )}
                      </div>
                      {a.attempts.length > 0 && (
                        <ul
                          aria-label={`Lịch sử hoạt động ${a.sequenceOrder}`}
                          className="space-y-2 text-sm"
                        >
                          {a.attempts.map((t) => (
                            <li
                              key={t.id}
                              className="flex flex-wrap items-center justify-between gap-3"
                            >
                              <span>
                                Lần {t.attemptNumber} ·{' '}
                                {t.status === 'COMPLETED'
                                  ? `Hoàn tất · Điểm ${t.score ?? '—'}/${t.maxScore ?? '—'}`
                                  : t.status === 'ABANDONED'
                                    ? 'Đã kết thúc'
                                    : 'Đang học'}
                              </span>
                              <Link
                                className="inline-flex min-h-11 items-center text-primary underline"
                                href={`/learning/${sessionId}?attempt=${encodeURIComponent(t.id)}`}
                              >
                                {t.status === 'COMPLETED'
                                  ? 'Xem kết quả'
                                  : 'Xem lần học'}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  </Card>
                ))}
              </ul>
            </>
          )}
          <div className="mt-8 flex flex-wrap gap-4">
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
                className={secondaryButton}
                disabled={busy}
                ref={abandonTrigger}
                onClick={() => setConfirmOpen(true)}
              >
                <CircleStop aria-hidden /> Kết thúc phiên / lần luyện đang mở
              </Button>
            )}
          </div>
          <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
            <DialogContent
              showCloseButton={false}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                abandonTrigger.current?.focus();
              }}
            >
              <DialogTitle className="text-xl font-bold">
                Kết thúc phần học đang mở?
              </DialogTitle>
              <DialogDescription>
                Lịch sử đã lưu được giữ lại. Phiên đang học sẽ được kết thúc;
                phiên đã hoàn tất chỉ hủy lần luyện lại đang mở.
              </DialogDescription>
              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  className={secondaryButton}
                  onClick={() => setConfirmOpen(false)}
                >
                  Tiếp tục học
                </Button>
                <Button
                  type="button"
                  className={primaryButton}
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
    </>
  );
}
