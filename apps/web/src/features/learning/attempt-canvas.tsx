'use client';

import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useRef, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { primaryButton, secondaryButton } from '@/components/ui';
import { api, ApiClientError } from '@/lib/api-client';
import { activityLabels, pendingAnswers, savedDraft } from '@/lib/learning';
import type { LearningAttempt } from '@/lib/types';
import { ActivityInteraction } from './activities';
import { LearningError } from './learning-error';
import { Progress } from '@/components/ui/progress';
import { Save, CheckCircle2, Send } from 'lucide-react';
import { ActivityIcon } from '@/components/activity-icon';

export function AttemptCanvas({
  attempt,
  onReload,
  disabled = false,
  onBusyChange,
  cachedDraft,
  onDraftChange,
}: {
  attempt: LearningAttempt;
  onReload: () => void;
  disabled?: boolean;
  onBusyChange: (busy: boolean) => void;
  cachedDraft: Record<string, string>;
  onDraftChange: (draft: Record<string, string>) => void;
}) {
  const { session } = useAuth();
  const [draft, setDraft] = useState(() => {
    const restored = { ...cachedDraft };
    // A response read back from the server always supersedes an uncertain local write.
    for (const [id, value] of Object.entries(savedDraft(attempt))) {
      if (attempt.questions.find((q) => q.id === id)?.responses.length)
        restored[id] = value;
    }
    return restored;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [receipt, setReceipt] = useState(false);
  const lock = useRef(false);
  const savedCount = attempt.questions.filter((q) => q.responses.length).length;
  const filled = attempt.questions.filter((q) => !!draft[q.id]?.trim()).length;
  const allSaved = savedCount === attempt.questions.length && savedCount > 0;

  async function write(submit: boolean) {
    if (lock.current || error !== null || disabled) return;
    lock.current = true;
    setBusy(true);
    onBusyChange(true);
    try {
      if (submit) {
        await session.authenticated((token) =>
          api.submitLearningAttempt(token, attempt.id),
        );
      } else {
        const answers = pendingAnswers(attempt, draft);
        if (!answers.length || answers.some((a) => !a.response.trim())) return;
        const { data } = await session.authenticated((token) =>
          api.saveLearningAnswers(token, attempt.id, answers),
        );
        if (
          data.attemptId !== attempt.id ||
          data.accepted.length !== answers.length ||
          !answers.every((a) =>
            data.accepted.some(
              (r) =>
                r.questionId === a.questionId &&
                r.responseNumber === a.responseNumber,
            ),
          )
        )
          throw new ApiClientError(
            200,
            'INVALID_RESPONSE',
            'Biên nhận chưa hợp lệ.',
          );
        setReceipt(true);
      }
      // Re-fetch saved state. Never infer completion/correctness from a local click.
      onReload();
    } catch (e) {
      setError(e);
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  if (attempt.questions.length === 0)
    return (
      <Card asChild>
        <div className="space-y-4 rounded-2xl border border-border/80 bg-surface p-8 text-center shadow-xs">
          <h2 className="text-xl font-bold text-foreground">Chưa có câu hỏi</h2>
          <p className="text-sm text-text-muted">
            Bài học chưa có câu hỏi phù hợp. Tải lại trạng thái hoặc trở về chủ
            đề.
          </p>
          <Button className={secondaryButton} onClick={onReload}>
            Tải lại trạng thái
          </Button>
        </div>
      </Card>
    );

  return (
    <section aria-label="Bài luyện tập" className="space-y-6">
      {/* Activity Canvas Header Card */}
      <Card className="space-y-4 rounded-2xl border border-border/80 bg-surface/90 p-6 shadow-xs backdrop-blur-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-4">
          <h2 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ActivityIcon
                type={attempt.activityType}
                className="size-5 text-primary"
              />
            </span>
            <span>{activityLabels[attempt.activityType]}</span>
          </h2>

          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-muted px-2.5 py-1 text-xs font-semibold text-text-muted">
              Đã điền <strong className="text-foreground">{filled}</strong>/
              {attempt.questions.length}
            </span>
            <span className="rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
              Đã lưu{' '}
              <strong className="text-primary font-bold">{savedCount}</strong>/
              {attempt.questions.length}
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex justify-between text-xs text-text-muted">
            <span>Tiến độ lưu bài</span>
            <span>
              {Math.round((savedCount / attempt.questions.length) * 100)}%
            </span>
          </div>
          <Progress
            value={(savedCount / attempt.questions.length) * 100}
            getValueLabel={() => `${savedCount}/${attempt.questions.length}`}
            aria-label="Số câu đã lưu"
            className="h-2.5"
          />
        </div>

        <p className="text-xs text-text-muted leading-relaxed">
          Bạn có thể sửa lựa chọn trước khi lưu. Điểm tính theo câu trả lời đầu
          tiên đã lưu. Chỉ sau khi nộp bài mới có kết quả.
        </p>
      </Card>

      {error !== null && <LearningError error={error} onRetry={onReload} />}

      {receipt && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-success/30 bg-success/10 p-4 text-sm font-medium text-success"
        >
          <CheckCircle2 aria-hidden className="size-5 shrink-0" />
          <span>Máy chủ đã xác nhận lưu câu trả lời.</span>
        </div>
      )}

      {/* Main Interactive Stage */}
      <ActivityInteraction
        attempt={attempt}
        draft={draft}
        disabled={busy || error !== null || disabled}
        onChange={(id, response) => {
          const next = { ...draft, [id]: response };
          setDraft(next);
          onDraftChange(next);
        }}
      />

      {/* Submission Action Bar */}
      <Card asChild>
        <div
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/80 bg-surface/95 p-5 sm:p-6 shadow-sm backdrop-blur-xs"
          aria-busy={busy}
        >
          <div className="min-w-0 flex-1">
            {!allSaved && (
              <p className="text-sm text-text-muted">
                Điền đủ các câu trước khi lưu. Đáp án đã lưu không bị ghi lại
                khi tải lại.
              </p>
            )}
            {allSaved && (
              <p
                role="status"
                className="flex items-center gap-2 text-sm font-semibold text-primary"
              >
                <CheckCircle2 aria-hidden className="size-4" />
                Máy chủ đã xác nhận lưu đủ câu trả lời. Sẵn sàng nộp bài.
              </p>
            )}
          </div>

          <Button
            type="button"
            className={`${primaryButton} min-w-44 text-base font-semibold shadow-xs hover:shadow-md`}
            disabled={
              busy ||
              disabled ||
              error !== null ||
              (allSaved ? false : filled !== attempt.questions.length)
            }
            onClick={() => void write(allSaved)}
          >
            {allSaved ? (
              <Send aria-hidden className="size-4" />
            ) : (
              <Save aria-hidden className="size-4" />
            )}
            {busy
              ? 'Đang lưu…'
              : allSaved
                ? 'Nộp bài để xem kết quả'
                : 'Lưu câu trả lời'}
          </Button>
        </div>
      </Card>
    </section>
  );
}
