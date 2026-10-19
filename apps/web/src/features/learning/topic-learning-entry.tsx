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
import { ArrowRight, CheckCircle2 } from 'lucide-react';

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
      <p className="mb-6 rounded-control bg-accent-soft p-4">
        Hoạt động học dành cho tài khoản học viên.
      </p>
    );
  return (
    <Card asChild>
      <section
        className="mb-8 space-y-4 rounded-panel border border-border bg-surface p-5 sm:p-6"
        aria-label="Bắt đầu học"
      >
        <div>
          <h2 className="text-xl font-bold">Sẵn sàng luyện tập?</h2>
          <p className="text-text-muted">
            Năm hoạt động theo thứ tự. Tiến độ đã lưu được tiếp tục từ máy chủ.
          </p>
        </div>
        {!preferenceReady ? (
          <p role="status">Đang tải mục tiêu…</p>
        ) : !level ? (
          <Link
            className={primaryButton}
            href={`/levels?next=${encodeURIComponent('/topics/' + topic.slug)}`}
          >
            Chọn trình độ để học
          </Link>
        ) : level !== topic.level.code ? (
          <>
            <p>
              Chủ đề ở trình độ {topic.level.label}; mục tiêu hiện tại là{' '}
              {level}.
            </p>
            <Button
              type="button"
              className={secondaryButton}
              onClick={() => selectLevel(topic.level.code)}
            >
              Chọn {topic.level.label} làm mục tiêu
            </Button>
          </>
        ) : ready ? (
          <>
            <p role="status">
              Phiên học đã sẵn sàng · {ready.completedActivities}/5 hoạt động
              hoàn tất.
            </p>
            <Link className={primaryButton} href={`/learning/${ready.id}`}>
              <>
                <ArrowRight aria-hidden /> Tiếp tục học
              </>
            </Link>
          </>
        ) : (
          <Button
            type="button"
            onClick={() => void open()}
            disabled={busy}
            className={primaryButton}
          >
            {busy ? (
              'Đang mở phiên học…'
            ) : (
              <>
                <CheckCircle2 aria-hidden /> Bắt đầu / tiếp tục học
              </>
            )}
          </Button>
        )}
        {error !== null && <LearningError error={error} />}
      </section>
    </Card>
  );
}
