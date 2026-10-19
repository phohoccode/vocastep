import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { primaryButton, secondaryButton } from '@/components/ui';
import type { LearningAttempt } from '@/lib/types';
import {
  CheckCircle2,
  RotateCcw,
  ArrowRight,
  Award,
  Check,
  X,
} from 'lucide-react';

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
      {/* Celebration Header Card */}
      <Card asChild>
        <header className="space-y-4 rounded-2xl border-2 border-success/30 bg-gradient-to-br from-surface to-success/5 p-6 sm:p-8 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/50 pb-4">
            <p className="flex items-center gap-2 text-sm font-bold text-success">
              <CheckCircle2 aria-hidden className="size-5" />
              <span>Máy chủ đã xác nhận hoàn tất</span>
            </p>
            <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
              Lần học {attempt.attemptNumber}
            </span>
          </div>

          <div className="grid gap-6 sm:grid-cols-[1fr_auto] items-center">
            <div className="space-y-2">
              <h2 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                Kết quả lần {attempt.attemptNumber}
              </h2>
              <p className="text-xl font-extrabold text-foreground">
                Điểm lần trả lời đầu:{' '}
                <span className="text-primary">{attempt.score ?? '—'}</span> /{' '}
                {attempt.maxScore ?? '—'}
              </p>
              <p className="text-sm text-text-muted leading-relaxed max-w-xl">
                {attempt.correctCount ?? '—'} / {attempt.questionCount ?? '—'}{' '}
                câu đúng lần đầu. Các lần luyện lại được lưu riêng, không thay
                thế điểm phiên học ban đầu.
              </p>
            </div>

            <div className="flex flex-col items-center justify-center rounded-2xl border border-primary/20 bg-primary-soft/60 p-5 text-center min-w-32 shadow-2xs">
              <Award aria-hidden className="size-7 text-primary mb-1" />
              <span className="text-2xl font-black text-primary">
                {attempt.score ?? 0}/{attempt.maxScore ?? 0}
              </span>
              <span className="text-[11px] font-semibold text-text-muted uppercase tracking-wider">
                Điểm số
              </span>
            </div>
          </div>
        </header>
      </Card>

      {/* Action Buttons */}
      <div className="flex flex-wrap gap-3">
        <Link
          className={`${primaryButton} text-base gap-2 px-6 shadow-xs hover:shadow-sm`}
          href={`/learning/${attempt.sessionId}`}
        >
          <span>Tiếp tục</span>
          <ArrowRight aria-hidden className="size-4" />
        </Link>
        {onRetry && (
          <Button
            type="button"
            className={`${secondaryButton} text-base gap-2`}
            onClick={onRetry}
            disabled={busy}
          >
            <RotateCcw aria-hidden className="size-4" />
            <span>Luyện lại hoạt động này</span>
          </Button>
        )}
      </div>

      {/* Review Section */}
      <div className="space-y-4 pt-2">
        <div className="flex items-center justify-between border-b border-border/50 pb-3">
          <h3 className="text-xl font-extrabold tracking-tight text-foreground">
            Xem lại câu trả lời
          </h3>
          <span className="text-xs text-text-muted">
            {attempt.review.length} câu hỏi
          </span>
        </div>

        <ul className="space-y-4">
          {attempt.review.map((item) => (
            <Card asChild key={item.questionId}>
              <li className="space-y-4 rounded-2xl border border-border/80 bg-surface p-5 sm:p-6 shadow-xs">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/40 pb-3">
                  <div>
                    <h4
                      className="break-words text-xl font-extrabold text-foreground tracking-tight"
                      lang="en"
                    >
                      {item.headword}
                    </h4>
                    <p className="text-sm text-text-muted mt-0.5">
                      {item.meaningVi}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                      item.firstTryCorrect
                        ? 'bg-success/10 text-success border border-success/20'
                        : 'bg-error/10 text-error border border-error/20'
                    }`}
                  >
                    {item.firstTryCorrect ? (
                      <Check aria-hidden className="size-3.5" />
                    ) : (
                      <X aria-hidden className="size-3.5" />
                    )}
                    {item.firstTryCorrect
                      ? 'Đúng lần đầu'
                      : 'Chưa đúng lần đầu'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
                  <p>
                    Lần trả lời cuối:{' '}
                    <strong
                      className={
                        item.finalCorrect
                          ? 'text-success font-semibold'
                          : 'text-error font-semibold'
                      }
                    >
                      {item.finalCorrect ? 'Đúng' : 'Chưa đúng'}
                    </strong>
                  </p>
                </div>

                <div className="rounded-xl border border-border/50 bg-muted/30 p-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-text-muted mb-2">
                    Lịch sử các lần trả lời:
                  </p>
                  <ul className="space-y-1.5">
                    {item.responses.map((response) => (
                      <li
                        key={response.responseNumber}
                        className="flex flex-wrap items-center justify-between gap-2 text-sm"
                      >
                        <span className="text-text-muted">
                          Lần {response.responseNumber}:{' '}
                          <span className="font-semibold text-foreground">
                            {attempt.sequenceOrder <= 3 ? (
                              'Lựa chọn đã gửi'
                            ) : (
                              <span lang="en">{response.response}</span>
                            )}
                          </span>
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold ${
                            response.isCorrect
                              ? 'bg-success/10 text-success'
                              : 'bg-error/10 text-error'
                          }`}
                        >
                          {response.isCorrect ? 'Đúng' : 'Chưa đúng'}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            </Card>
          ))}
        </ul>
      </div>
    </section>
  );
}
