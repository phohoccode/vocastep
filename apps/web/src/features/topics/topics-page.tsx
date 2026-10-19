'use client';

import { Card } from '@/components/ui/card';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { MediaCredit, MediaImage } from '@/components/media-preview';
import {
  ErrorNotice,
  inputClass,
  Loading,
  PageHeading,
  Pagination,
  secondaryButton,
} from '@/components/ui';
import { api, ApiClientError } from '@/lib/api-client';
import { loadLevels } from '@/lib/catalogue';
import { useResource } from '@/lib/use-resource';
import { SlidersHorizontal } from 'lucide-react';

export function TopicsPage() {
  const { level, preferenceReady } = useAuth();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');

  useEffect(() => {
    if (preferenceReady && !level) router.replace('/levels');
  }, [level, preferenceReady, router]);

  const load = useCallback(async () => {
    if (!level) return null;
    const levels = await loadLevels();
    const selected = levels.find((item) => item.code === level);
    if (!selected)
      throw new ApiClientError(
        200,
        'INVALID_RESPONSE',
        'Trình độ không khả dụng.',
      );
    const result = await api.topics(selected.code, page, 12, search);
    if (!result.meta)
      throw new ApiClientError(
        200,
        'INVALID_RESPONSE',
        'Thiếu dữ liệu phân trang.',
      );
    return { ...result, meta: result.meta, selected };
  }, [level, page, search]);
  const topics = useResource(load, `topics:${level}:${page}:${search}`);

  return (
    <>
      <PageHeading
        step="Bước 2 · Khám phá chủ đề"
        title="Một chủ đề, thêm nhiều từ mới"
      >
        <p>Khám phá các chủ đề đã được xuất bản dành cho mục tiêu của bạn.</p>
      </PageHeading>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <p className="font-medium">
          Trình độ mục tiêu:{' '}
          <span className="rounded-control bg-accent-soft px-3 py-2">
            {topics.data?.selected.label ??
              (level === 'PRE_A1' ? 'Pre-A1' : level)}
          </span>
        </p>
        <Link className={secondaryButton} href="/levels">
          Đổi trình độ
        </Link>
      </div>
      <form
        className="mb-8 flex flex-wrap gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setSearch(searchInput.trim());
        }}
      >
        <div className="min-w-0 flex-1 basis-60">
          <Label className="sr-only" htmlFor="topic-search">
            Tìm chủ đề
          </Label>
          <Input
            className={inputClass}
            id="topic-search"
            type="search"
            placeholder="Tìm tên hoặc mô tả chủ đề…"
            value={searchInput}
            maxLength={100}
            onChange={(event) => setSearchInput(event.target.value)}
          />
        </div>
        <Button type="submit" className={secondaryButton}>
          <SlidersHorizontal aria-hidden /> Tìm kiếm
        </Button>
      </form>
      {(!preferenceReady || !level || topics.loading) && (
        <Loading>Đang tải chủ đề…</Loading>
      )}
      {topics.error && (
        <ErrorNotice error={topics.error} onRetry={topics.retry} />
      )}
      {topics.data && (
        <>
          {topics.data.data.length === 0 ? (
            <Card asChild>
              <section className="rounded-panel border border-border bg-surface p-8 text-center">
                <h2 className="mb-3 text-xl font-semibold">
                  Chưa có chủ đề được xuất bản ở trình độ này.
                </h2>
                <p className="mb-5 text-text-muted">
                  {search
                    ? 'Thử từ khóa khác hoặc bỏ tìm kiếm.'
                    : 'Bạn có thể chọn trình độ khác hoặc quay lại sau.'}
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                  <Link className={secondaryButton} href="/levels">
                    Đổi trình độ
                  </Link>
                  <Button className={secondaryButton} onClick={topics.retry}>
                    Tải lại
                  </Button>
                </div>
              </section>
            </Card>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {topics.data.data.map((topic) => (
                <Card asChild key={topic.id}>
                  <article className="flex flex-col gap-4 rounded-panel border border-border bg-surface p-5 shadow-sm">
                    <MediaImage media={topic.cover} compact />
                    <span className="text-sm font-semibold text-primary">
                      {topic.level.label}
                    </span>
                    <h2 className="break-words text-xl font-semibold">
                      <Link
                        className="hover:text-primary"
                        href={`/topics/${topic.slug}`}
                      >
                        {topic.title}
                      </Link>
                    </h2>
                    {topic.description && (
                      <p className="break-words text-sm text-text-muted">
                        {topic.description}
                      </p>
                    )}
                    <div className="mt-auto space-y-3">
                      <MediaCredit media={topic.cover} />
                      <Link
                        className={`${secondaryButton} w-full text-primary`}
                        href={`/topics/${topic.slug}`}
                      >
                        Xem từ vựng
                      </Link>
                    </div>
                  </article>
                </Card>
              ))}
            </div>
          )}
          <Pagination {...topics.data.meta} onPage={setPage} />
        </>
      )}
    </>
  );
}
