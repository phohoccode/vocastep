'use client';

import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { primaryButton, secondaryButton } from '@/components/ui';
import { api } from '@/lib/api-client';
import type { TopicDetail, LearningSession } from '@/lib/types';
import { LearningError } from './learning-error';
import { ArrowRight, CheckCircle2, PlayCircle, Sparkles } from 'lucide-react';

export function TopicLearningEntry({ topic }: { topic: TopicDetail }) {
  const { session, level, preferenceReady, selectLevel, user } = useAuth();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [ready, setReady] = useState<LearningSession | null>(null);

  async function open() {
    if (lock.current || !level) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await session.authenticated((token) =>
        api.createLearningSession(token, {
          topicSlug: topic.slug,
          targetLevel: level,
        }),
      );
      setReady(result.data);
    } catch (e) {
      setError(e);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  if (user?.role !== 'STUDENT')
    return (
      <div className="mb-8 flex items-center gap-3 rounded-2xl border border-accent/40 bg-accent-soft/60 p-4 text-sm text-accent-foreground">
        <Sparkles aria-hidden className="size-5 text-accent shrink-0" />
        <p>Hoạt động học dành cho tài khoản học viên.</p>
      </div>
    );

  return (
    <Card asChild>
      <section
        className="mb-10 space-y-5 rounded-2xl border-2 border-primary/20 bg-gradient-to-br from-surface to-primary-soft/30 p-6 sm:p-8 shadow-card"
        aria-label="Bắt đầu học"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold shadow-xs">
                <PlayCircle aria-hidden className="size-5" />
              </span>
              <h2 className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                Sẵn sàng luyện tập?
              </h2>
            </div>
            <p className="text-sm text-text-muted max-w-xl">
              Năm hoạt động theo thứ tự. Tiến độ đã lưu được tiếp tục từ máy
              chủ.
            </p>
          </div>
        </div>

        <div className="border-t border-border/50 pt-4">
          {!preferenceReady ? (
            <p role="status" className="text-sm text-text-muted">
              Đang tải mục tiêu…
            </p>
          ) : !level ? (
            <Link
              className={`${primaryButton} text-base`}
              href={`/levels?next=${encodeURIComponent('/topics/' + topic.slug)}`}
            >
              Chọn trình độ để học
            </Link>
          ) : level !== topic.level.code ? (
            <div className="space-y-3">
              <p className="text-sm text-text-muted">
                Chủ đề ở trình độ{' '}
                <strong className="text-foreground">{topic.level.label}</strong>
                ; mục tiêu hiện tại là{' '}
                <strong className="text-foreground">{level}</strong>.
              </p>
              <Button
                type="button"
                className={secondaryButton}
                onClick={() => selectLevel(topic.level.code)}
              >
                Chọn {topic.level.label} làm mục tiêu
              </Button>
            </div>
          ) : ready ? (
            <div className="space-y-3">
              <p role="status" className="text-sm font-semibold text-primary">
                Phiên học đã sẵn sàng · {ready.completedActivities}/5 hoạt động
                hoàn tất.
              </p>
              <Link
                className={`${primaryButton} text-base gap-2`}
                href={`/learning/${ready.id}`}
              >
                <ArrowRight aria-hidden /> Tiếp tục học
              </Link>
            </div>
          ) : (
            <Button
              type="button"
              onClick={() => void open()}
              disabled={busy}
              className={`${primaryButton} text-base px-6 shadow-sm hover:shadow-md`}
            >
              {busy ? (
                'Đang mở phiên học…'
              ) : (
                <>
                  <CheckCircle2 aria-hidden className="size-4" /> Bắt đầu / tiếp
                  tục học
                </>
              )}
            </Button>
          )}
        </div>

        {error !== null && <LearningError error={error} />}
      </section>
    </Card>
  );
}
