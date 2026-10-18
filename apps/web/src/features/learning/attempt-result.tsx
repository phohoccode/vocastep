import Link from 'next/link';
import { cardClass, primaryButton, secondaryButton } from '@/components/ui';
import type { LearningAttempt } from '@/lib/types';

export function AttemptResult({
  attempt,
  onRetry,
  busy,
}: {
  attempt: LearningAttempt;
  onRetry?: () => void;
  busy: boolean;
}) {
  return (
    <section aria-label="Kết quả hoạt động" className="space-y-6">
      <header className={`${cardClass} space-y-3`}>
        <p className="font-semibold text-success">
          ✓ Máy chủ đã xác nhận hoàn tất
        </p>
        <h2 className="text-2xl font-bold">
          Kết quả lần {attempt.attemptNumber}
        </h2>
        <p className="text-xl font-bold">
          Điểm lần trả lời đầu: {attempt.score ?? '—'} /{' '}
          {attempt.maxScore ?? '—'}
        </p>
        <p className="text-text-muted">
          {attempt.correctCount ?? '—'} / {attempt.questionCount ?? '—'} câu
          đúng lần đầu. Các lần luyện lại được lưu riêng, không thay thế điểm
          phiên học ban đầu.
        </p>
      </header>
      <div className="flex flex-wrap gap-3">
        <Link className={primaryButton} href={`/learning/${attempt.sessionId}`}>
          Tiếp tục →
        </Link>
        {onRetry && (
          <button
            type="button"
            className={secondaryButton}
            onClick={onRetry}
            disabled={busy}
          >
            Luyện lại hoạt động này
          </button>
        )}
      </div>
      <h3 className="text-xl font-bold">Xem lại câu trả lời</h3>
      <ul className="space-y-4">
        {attempt.review.map((item) => (
          <li key={item.questionId} className={`${cardClass} space-y-3`}>
            <div>
              <h4 className="break-words text-xl font-bold" lang="en">
                {item.headword}
              </h4>
              <p className="break-words">{item.meaningVi}</p>
            </div>
            <p
              className={
                item.firstTryCorrect
                  ? 'font-medium text-success'
                  : 'font-medium text-error'
              }
            >
              {item.firstTryCorrect ? '✓ Đúng lần đầu' : '✕ Chưa đúng lần đầu'}
            </p>
            <p className="text-sm text-text-muted">
              Lần trả lời cuối: {item.finalCorrect ? 'Đúng' : 'Chưa đúng'}
            </p>
            <ul className="space-y-2">
              {item.responses.map((response) => (
                <li
                  key={response.responseNumber}
                  className="break-words text-sm"
                >
                  Lần {response.responseNumber}:{' '}
                  {attempt.sequenceOrder <= 3 ? (
                    'Lựa chọn đã gửi'
                  ) : (
                    <span lang="en">{response.response}</span>
                  )}{' '}
                  · {response.isCorrect ? 'Đúng' : 'Chưa đúng'}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
