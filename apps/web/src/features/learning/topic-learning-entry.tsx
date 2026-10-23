'use client';

import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useRef, useState, useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { primaryButton, secondaryButton } from '@/components/ui';
import { api } from '@/lib/api-client';
import type { TopicDetail, LearningSession } from '@/lib/types';
import { LearningError } from './learning-error';
import { ArrowRight, CheckCircle2, PlayCircle, Sparkles, Loader2, Info } from 'lucide-react';

export function TopicLearningEntry({ topic }: { topic: TopicDetail }) {
  const { session, level, preferenceReady, selectLevel, user } = useAuth();
  const lock = useRef(false);
  const isMounted = useRef(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [ready, setReady] = useState<LearningSession | null>(null);
  const [readinessWarning, setReadinessWarning] = useState<string | null>(null);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (user?.role === 'STUDENT' && level === topic.level.code) {
      session
        .authenticated((token) => api.learningReadiness(token, topic.slug))
        .then((res) => {
          if (!active) return;
          if (!res.data.learningReady) {
            if (
              res.data.reasonCodes.includes('NOT_ENOUGH_PLAYABLE_VOCABULARY')
            ) {
              setReadinessWarning(
                'Chủ đề hiện chưa đủ số từ khác nhau đáp ứng điều kiện để bắt đầu học.',
              );
            } else if (res.data.reasonCodes.includes('TOPIC_NOT_PUBLISHED')) {
              setReadinessWarning(
                'Chủ đề này chưa được phát hành để luyện tập.',
              );
            }
          } else {
            setReadinessWarning(null);
          }
        })
        .catch(() => {
          // Preflight check does not block the UI
        });
    }
    return () => {
      active = false;
    };
  }, [user?.role, session, level, topic.level.code, topic.slug]);

  async function open() {
    if (lock.current || busy || !level) return;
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
      if (isMounted.current) {
        setReady(result.data);
      }
    } catch (e) {
      if (isMounted.current) {
        setError(e);
      }
    } finally {
      lock.current = false;
      if (isMounted.current) {
        setBusy(false);
      }
    }
  }

  if (!user) {
    return (
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4 text-sm text-foreground">
        <p>Đăng nhập bằng tài khoản học viên để bắt đầu luyện tập chủ đề này.</p>
        <Link
          href={`/login?next=${encodeURIComponent('/topics/' + topic.slug)}`}
          className={`${primaryButton} text-xs h-8 px-3 font-semibold`}
        >
          Đăng nhập để học
        </Link>
      </div>
    );
  }

  if (user.role === 'ADMIN') {
    return (
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm text-foreground">
        <div className="flex items-center gap-3">
          <Sparkles aria-hidden className="size-5 text-primary shrink-0" />
          <p>Tài khoản Quản trị viên xem trước nội dung chủ đề.</p>
        </div>
        <Link
          href={`/admin/topics/${topic.id}`}
          className={`${secondaryButton} text-xs h-8 px-3 font-semibold`}
        >
          Biên tập chủ đề trong Studio
        </Link>
      </div>
    );
  }

  if (user.role !== 'STUDENT') {
    return (
      <div className="mb-8 flex items-center gap-3 rounded-2xl border border-accent/40 bg-accent-soft/60 p-4 text-sm text-accent-foreground">
        <Sparkles aria-hidden className="size-5 text-accent shrink-0" />
        <p>
          Hoạt động học trực tiếp dành cho tài khoản học viên. Giáo viên có thể
          giao chủ đề này trong bài tập lớp học.
        </p>
      </div>
    );
  }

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
              className={`${primaryButton} text-base px-6 shadow-sm hover:shadow-md gap-2`}
            >
              {busy ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  <span>Đang mở phiên học…</span>
                </>
              ) : (
                <>
                  <CheckCircle2 aria-hidden className="size-4" />
                  <span>Bắt đầu / tiếp tục học</span>
                </>
              )}
            </Button>
          )}
        </div>

        {readinessWarning && !error && !ready && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-950 dark:text-amber-200">
            <Info
              aria-hidden
              className="size-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5"
            />
            <p className="leading-relaxed font-medium">{readinessWarning}</p>
          </div>
        )}

        {error !== null && (
          <div className="pt-2">
            <LearningError error={error} onRetry={() => void open()} />
          </div>
        )}
      </section>
    </Card>
  );
}
