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
    <>
      <BackToTopics />
      {result.loading && <Loading>Đang tải từ vựng…</Loading>}
      {result.error && (
        <>
          <h1 className="mb-4 text-2xl font-bold">
            {result.error instanceof ApiClientError &&
            result.error.status === 404
              ? 'Chủ đề chưa khả dụng'
              : 'Chưa thể tải chủ đề'}
          </h1>
          <ErrorNotice error={result.error} onRetry={result.retry} />
        </>
      )}
      {result.data && (
        <>
          <PageHeading
            step={`Bước 3 · Xem trước từ vựng · ${result.data.topic.level.label}`}
            title={result.data.topic.title}
          >
            {result.data.topic.description && (
              <p className="break-words">{result.data.topic.description}</p>
            )}
            <p className="mt-2">
              {result.data.topic.vocabularyCount} nghĩa từ trong chủ đề
            </p>
          </PageHeading>
          <TopicLearningEntry key={slug} topic={result.data.topic} />
          {result.data.preview.length === 0 ? (
            <EmptyState>Chưa có từ vựng để xem trước.</EmptyState>
          ) : (
            <ul className="space-y-5" aria-label="Từ vựng trong chủ đề">
              {result.data.preview.map((item) => (
                <Card asChild key={item.senseId}>
                  <li className="flex min-w-0 flex-col gap-6 rounded-panel border border-border bg-surface p-5 shadow-sm sm:flex-row sm:p-6">
                    <MediaImage media={item.image} />
                    <article className="min-w-0 flex-1 space-y-3 break-words">
                      <header>
                        <h2 className="text-2xl font-bold" lang="en">
                          {item.headword}
                        </h2>
                        {(item.ipa || item.partOfSpeech) && (
                          <p className="text-sm text-text-muted" lang="en">
                            {[item.ipa, item.partOfSpeech]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </header>
                      <p className="text-lg font-semibold">{item.meaningVi}</p>
                      {item.definitionEn && (
                        <p lang="en">{item.definitionEn}</p>
                      )}
                      {item.exampleSentence && (
                        <blockquote className="border-l-4 border-accent pl-4">
                          <p lang="en">{item.exampleSentence}</p>
                          {item.exampleTranslationVi && (
                            <p className="mt-1 text-sm text-text-muted">
                              {item.exampleTranslationVi}
                            </p>
                          )}
                        </blockquote>
                      )}
                      {!item.exampleSentence && item.exampleTranslationVi && (
                        <p>{item.exampleTranslationVi}</p>
                      )}
                      {item.note && (
                        <p className="text-sm text-text-muted">{item.note}</p>
                      )}
                      <MediaAudio media={item.audio} headword={item.headword} />
                      <MediaCredit media={item.image} />
                      <MediaCredit media={item.audio} />
                    </article>
                  </li>
                </Card>
              ))}
            </ul>
          )}
          <Pagination {...result.data.meta} onPage={setPage} />
        </>
      )}
    </>
  );
}
