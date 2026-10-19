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
import {
  SlidersHorizontal,
  ArrowRight,
  BookOpen,
  GraduationCap,
  Search,
} from 'lucide-react';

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
    <div className="space-y-8">
      <PageHeading
        step="Bước 2 · Khám phá chủ đề"
        title="Một chủ đề, thêm nhiều từ mới"
      >
        <p>Khám phá các chủ đề đã được xuất bản dành cho mục tiêu của bạn.</p>
      </PageHeading>

      {/* Target Level Banner & Search Toolbar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border/80 bg-surface/80 p-4 shadow-xs backdrop-blur-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <GraduationCap aria-hidden className="size-5" />
            </span>
            <p className="font-semibold text-sm text-foreground">
              Trình độ mục tiêu:{' '}
              <span className="rounded-lg bg-accent-soft px-3 py-1 font-bold text-accent-foreground border border-accent/20">
                {topics.data?.selected.label ??
                  (level === 'PRE_A1' ? 'Pre-A1' : level)}
              </span>
            </p>
          </div>
          <Link
            className={`${secondaryButton} text-xs font-semibold`}
            href="/levels"
          >
            Đổi trình độ
          </Link>
        </div>

        <form
          className="flex flex-wrap gap-2.5 pt-1"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setSearch(searchInput.trim());
          }}
        >
          <div className="relative min-w-0 flex-1 basis-60">
            <Label className="sr-only" htmlFor="topic-search">
              Tìm chủ đề
            </Label>
            <Input
              className={`${inputClass} pl-10`}
              id="topic-search"
              type="search"
              placeholder="Tìm tên hoặc mô tả chủ đề…"
              value={searchInput}
              maxLength={100}
              onChange={(event) => setSearchInput(event.target.value)}
            />
            <Search
              aria-hidden
              className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-text-muted opacity-60"
            />
          </div>
          <Button type="submit" className={secondaryButton}>
            <SlidersHorizontal aria-hidden /> Tìm kiếm
          </Button>
        </form>
      </div>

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
              <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/80 bg-surface/60 p-12 text-center shadow-none">
                <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary mb-4">
                  <BookOpen aria-hidden className="size-7" />
                </span>
                <h2 className="mb-2 text-xl font-bold text-foreground">
                  Chưa có chủ đề được xuất bản ở trình độ này.
                </h2>
                <p className="mb-6 max-w-md text-sm text-text-muted leading-relaxed">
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
                  <article className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-border/80 bg-surface p-5 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:border-primary/40 hover:shadow-card">
                    <div className="space-y-4">
                      <div className="relative overflow-hidden rounded-xl border border-border/60 bg-muted/40">
                        <MediaImage media={topic.cover} compact />
                        <span className="absolute top-3 left-3 rounded-md bg-surface/90 px-2.5 py-0.5 text-xs font-bold text-primary shadow-xs backdrop-blur-xs">
                          {topic.level.label}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <h2 className="break-words text-xl font-bold leading-snug">
                          <Link
                            className="text-foreground transition-colors group-hover:text-primary"
                            href={`/topics/${topic.slug}`}
                          >
                            {topic.title}
                          </Link>
                        </h2>
                        {topic.description && (
                          <p className="line-clamp-2 break-words text-sm text-text-muted leading-relaxed">
                            {topic.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 space-y-3 border-t border-border/40 pt-3">
                      <MediaCredit media={topic.cover} />
                      <Link
                        className={`${secondaryButton} w-full justify-between font-semibold text-primary group-hover:border-primary/40 group-hover:bg-primary-soft/50`}
                        href={`/topics/${topic.slug}`}
                      >
                        <span>Xem từ vựng</span>
                        <ArrowRight
                          aria-hidden
                          className="size-4 transition-transform group-hover:translate-x-1"
                        />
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
    </div>
  );
}
