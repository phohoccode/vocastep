'use client';

import { Card } from '@/components/ui/card';
import { useCallback, useState } from 'react';
import {
  BackToTopics,
  EmptyState,
  ErrorNotice,
  Loading,
  PageHeading,
  Pagination,
} from '@/components/ui';
import {
  MediaAudio,
  MediaCredit,
  MediaImage,
} from '@/components/media-preview';
import { api, ApiClientError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import { TopicLearningEntry } from '@/features/learning/topic-learning-entry';
import { BookOpen } from 'lucide-react';

export function TopicDetailPage({ slug }: { slug: string }) {
  const [page, setPage] = useState(1);
  const load = useCallback(async () => {
    const [topic, preview] = await Promise.all([
      api.topic(slug),
      api.preview(slug, page),
    ]);
    if (!preview.meta)
      throw new ApiClientError(
        200,
        'INVALID_RESPONSE',
        'Thiếu dữ liệu phân trang.',
      );
    return { topic: topic.data, preview: preview.data, meta: preview.meta };
  }, [slug, page]);
  const result = useResource(load, `preview:${slug}:${page}`);

  return (
    <div className="space-y-6">
      <BackToTopics />
      {result.loading && <Loading>Đang tải từ vựng…</Loading>}
      {result.error && (
        <div className="space-y-4">
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            {result.error instanceof ApiClientError &&
            result.error.status === 404
              ? 'Chủ đề chưa khả dụng'
              : 'Chưa thể tải chủ đề'}
          </h1>
          <ErrorNotice error={result.error} onRetry={result.retry} />
        </div>
      )}
      {result.data && (
        <>
          <PageHeading
            step={`Bước 3 · Xem trước từ vựng · ${result.data.topic.level.label}`}
            title={result.data.topic.title}
          >
            {result.data.topic.description && (
              <p className="break-words text-text-muted">
                {result.data.topic.description}
              </p>
            )}
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1 text-xs font-semibold text-text-muted border border-border/50">
              <BookOpen aria-hidden className="size-3.5 text-primary" />
              <span>
                {result.data.topic.vocabularyCount} nghĩa từ trong chủ đề
              </span>
            </p>
          </PageHeading>

          <TopicLearningEntry key={slug} topic={result.data.topic} />

          {result.data.preview.length === 0 ? (
            <EmptyState>Chưa có từ vựng để xem trước.</EmptyState>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-border/60 pb-3">
                <h2 className="text-lg font-bold text-foreground">
                  Danh sách từ vựng preview
                </h2>
                <span className="text-xs text-text-muted">
                  Trang {page} / {result.data.meta.totalPages}
                </span>
              </div>

              <ul className="space-y-5" aria-label="Từ vựng trong chủ đề">
                {result.data.preview.map((item) => (
                  <Card asChild key={item.senseId}>
                    <li className="flex min-w-0 flex-col gap-6 rounded-2xl border border-border/80 bg-surface p-5 sm:p-7 shadow-xs transition-all duration-200 hover:border-primary/30 hover:shadow-card sm:flex-row">
                      <div className="sm:w-44 sm:shrink-0">
                        <MediaImage media={item.image} />
                      </div>
                      <article className="min-w-0 flex-1 space-y-3.5 break-words">
                        <header className="flex flex-wrap items-baseline gap-3">
                          <h2
                            className="text-2xl font-extrabold tracking-tight text-foreground"
                            lang="en"
                          >
                            {item.headword}
                          </h2>
                          {(item.ipa || item.partOfSpeech) && (
                            <div className="flex items-center gap-2">
                              {item.ipa && (
                                <span
                                  className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-text-muted border border-border/40"
                                  lang="en"
                                >
                                  {item.ipa}
                                </span>
                              )}
                              {item.partOfSpeech && (
                                <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                                  {item.partOfSpeech}
                                </span>
                              )}
                            </div>
                          )}
                        </header>

                        <div className="rounded-xl border border-border/40 bg-muted/30 p-3.5">
                          <p className="text-lg font-bold text-foreground">
                            {item.meaningVi}
                          </p>
                          {item.definitionEn && (
                            <p
                              className="mt-1 text-sm text-text-muted leading-relaxed"
                              lang="en"
                            >
                              {item.definitionEn}
                            </p>
                          )}
                        </div>

                        {item.exampleSentence && (
                          <blockquote className="relative rounded-xl border-l-4 border-accent bg-accent-soft/20 py-2.5 px-4 text-sm">
                            <p
                              className="font-medium text-foreground italic"
                              lang="en"
                            >
                              &ldquo;{item.exampleSentence}&rdquo;
                            </p>
                            {item.exampleTranslationVi && (
                              <p className="mt-1 text-xs text-text-muted not-italic">
                                {item.exampleTranslationVi}
                              </p>
                            )}
                          </blockquote>
                        )}
                        {!item.exampleSentence && item.exampleTranslationVi && (
                          <p className="text-sm text-text-muted">
                            {item.exampleTranslationVi}
                          </p>
                        )}

                        {item.note && (
                          <p className="rounded-lg bg-muted/50 p-2.5 text-xs text-text-muted">
                            <strong className="font-semibold text-foreground">
                              Ghi chú:
                            </strong>{' '}
                            {item.note}
                          </p>
                        )}

                        <div className="pt-2">
                          <MediaAudio
                            media={item.audio}
                            headword={item.headword}
                          />
                        </div>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted border-t border-border/40 pt-2.5">
                          <MediaCredit media={item.image} />
                          <MediaCredit media={item.audio} />
                        </div>
                      </article>
                    </li>
                  </Card>
                ))}
              </ul>
            </div>
          )}
          <Pagination {...result.data.meta} onPage={setPage} />
        </>
      )}
    </div>
  );
}
