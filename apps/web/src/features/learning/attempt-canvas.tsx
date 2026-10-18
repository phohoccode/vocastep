'use client';

import { useRef, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { primaryButton, secondaryButton } from '@/components/ui';
import { api, ApiClientError } from '@/lib/api-client';
import { activityLabels, pendingAnswers, savedDraft } from '@/lib/learning';
import type { LearningAttempt } from '@/lib/types';
import { ActivityInteraction } from './activities';
import { LearningError } from './learning-error';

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
      <div className="space-y-3 rounded-panel border border-border bg-surface p-6">
        <h2 className="text-xl font-bold">Chưa có câu hỏi</h2>
        <p>
          Bài học chưa có câu hỏi phù hợp. Tải lại trạng thái hoặc trở về chủ
          đề.
        </p>
        <button className={secondaryButton} onClick={onReload}>
          Tải lại trạng thái
        </button>
      </div>
    );
  return (
    <section aria-label="Bài luyện tập" className="space-y-6">
      <header className="space-y-3">
        <h2 className="text-xl font-bold">
          {activityLabels[attempt.activityType]}
        </h2>
        <p className="text-text-muted">
          Hoàn thành {filled}/{attempt.questions.length} câu · Đã lưu{' '}
          {savedCount}/{attempt.questions.length}
        </p>
        <progress
          className="h-3 w-full accent-primary"
          value={savedCount}
          max={attempt.questions.length}
          aria-label="Số câu đã lưu"
        />
        <p className="text-sm text-text-muted">
          Bạn có thể sửa lựa chọn trước khi lưu. Điểm tính theo câu trả lời đầu
          tiên đã lưu. Chỉ sau khi nộp bài mới có kết quả.
        </p>
      </header>
      {error !== null && <LearningError error={error} onRetry={onReload} />}
      {receipt && (
        <p role="status" className="rounded-control bg-primary-soft p-4">
          Máy chủ đã xác nhận lưu câu trả lời.
        </p>
      )}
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
      <div
        className="flex flex-wrap items-center gap-4 rounded-panel border border-border bg-surface p-5"
        aria-busy={busy}
      >
        <button
          type="button"
          className={primaryButton}
          disabled={
            busy ||
            disabled ||
            error !== null ||
            (allSaved ? false : filled !== attempt.questions.length)
          }
          onClick={() => void write(allSaved)}
        >
          {busy
            ? 'Đang lưu…'
            : allSaved
              ? 'Nộp bài để xem kết quả'
              : 'Lưu câu trả lời'}
        </button>
        {!allSaved && (
          <p className="text-sm text-text-muted">
            Điền đủ các câu trước khi lưu. Đáp án đã lưu không bị ghi lại khi
            tải lại.
          </p>
        )}
        {allSaved && (
          <p role="status" className="text-sm text-text-muted">
            Máy chủ đã xác nhận lưu đủ câu trả lời. Sẵn sàng nộp bài.
          </p>
        )}
      </div>
    </section>
  );
}
