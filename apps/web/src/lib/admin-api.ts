import { request, ApiClientError } from './api-client';
import { arrayOf, isEmpty, type Guard } from './contracts';
import {
  isAdminTopic,
  isAdminEntry,
  isAdminEntrySummary,
  isAdminSense,
  isAdminMedia,
  isAdminAssociation,
  isTopicReadinessResult,
  isEnrichmentSuggestionDetail,
  isEnrichmentDecisionResult,
  type AdminTopic,
  type AdminEntrySummary,
  type AdminMedia,
  type AdminSense,
  type AdminPage,
  type TopicReadinessResult,
  type EnrichmentDecisionResult,
} from './admin-types';

export type AdminInput = Record<string, string | number | null>;
export interface TopicVocabularyAttachInput {
  vocabularySenseId: string;
  displayOrder: number;
  note?: string | null;
}
const id = (value: string) => {
  if (!/^[A-Za-z0-9_-]{1,30}$/.test(value))
    throw new ApiClientError(404, 'NOT_FOUND', 'Nội dung không tồn tại.');
  return encodeURIComponent(value);
};
async function list<T>(
  token: string,
  path: string,
  guard: Guard<T>,
  query: Record<string, string | number | undefined>,
): Promise<AdminPage<T>> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query))
    if (value !== undefined && value !== '') params.set(key, String(value));
  const result = await request(
    `/admin/${path}?${params}`,
    arrayOf(guard),
    {},
    token,
  );
  if (!result.meta)
    throw new ApiClientError(
      200,
      'INVALID_RESPONSE',
      'Thiếu thông tin phân trang.',
    );
  return { data: result.data, meta: result.meta };
}
function mutation<T>(
  token: string,
  path: string,
  guard: Guard<T>,
  input: AdminInput = {},
  method = 'POST',
) {
  return request(
    `/admin/${path}`,
    guard,
    { method, ...(method === 'DELETE' ? {} : { body: JSON.stringify(input) }) },
    token,
  );
}

export const adminApi = {
  topics: (
    token: string,
    query: Record<string, string | number | undefined> = {},
  ) => {
    const rawLimit = query.limit;
    const safeLimit =
      typeof rawLimit === 'number'
        ? Math.min(Math.max(rawLimit, 1), 50)
        : rawLimit !== undefined
          ? Math.min(Math.max(Number(rawLimit) || 20, 1), 50)
          : undefined;
    return list<AdminTopic>(token, 'topics', isAdminTopic, {
      ...query,
      ...(safeLimit !== undefined ? { limit: safeLimit } : {}),
    });
  },
  allTopics: async (
    token: string,
    query: Record<string, string | number | undefined> = {},
    maxPages = 20,
  ): Promise<{
    data: AdminTopic[];
    meta: {
      total: number;
      totalPages: number;
      pagesLoaded: number;
      hasMore: boolean;
    };
  }> => {
    const limit = 50;
    const firstPage = await adminApi.topics(token, {
      ...query,
      page: 1,
      limit,
    });
    const serverTotalPages = firstPage.meta.totalPages || 1;
    const totalPagesToFetch = Math.min(serverTotalPages, maxPages);

    if (totalPagesToFetch <= 1) {
      return {
        data: firstPage.data,
        meta: {
          total: firstPage.meta.total,
          totalPages: serverTotalPages,
          pagesLoaded: 1,
          hasMore: serverTotalPages > 1,
        },
      };
    }

    const remainingPages = await Promise.all(
      Array.from({ length: totalPagesToFetch - 1 }, (_, i) =>
        adminApi.topics(token, { ...query, page: i + 2, limit }),
      ),
    );

    const all = [...firstPage.data];
    for (const pageRes of remainingPages) {
      all.push(...pageRes.data);
    }

    const deduped = Array.from(new Map(all.map((t) => [t.id, t])).values());
    return {
      data: deduped,
      meta: {
        total: firstPage.meta.total,
        totalPages: serverTotalPages,
        pagesLoaded: totalPagesToFetch,
        hasMore: serverTotalPages > totalPagesToFetch,
      },
    };
  },
  topic: (token: string, value: string) =>
    request(`/admin/topics/${id(value)}`, isAdminTopic, {}, token),
  createTopic: (token: string, input: AdminInput) =>
    mutation(token, 'topics', isAdminTopic, input),
  patchTopic: (token: string, value: string, input: AdminInput) =>
    mutation(token, `topics/${id(value)}`, isAdminTopic, input, 'PATCH'),
  topicAction: (
    token: string,
    value: string,
    action: 'publish' | 'unpublish' | 'archive',
  ) => mutation(token, `topics/${id(value)}/${action}`, isAdminTopic),
  readiness: (token: string, value: string) =>
    request<TopicReadinessResult>(
      `/admin/topics/${id(value)}/readiness`,
      isTopicReadinessResult,
      {},
      token,
    ),
  topicSenseOptions: (
    token: string,
    topicId: string,
    query: Record<string, string | number | undefined> = {},
  ) =>
    list<AdminSense>(
      token,
      `topics/${id(topicId)}/sense-options`,
      isAdminSense,
      query,
    ),
  attach: (
    token: string,
    topic: string,
    input: TopicVocabularyAttachInput | AdminInput,
  ) => {
    const payload: AdminInput = {
      vocabularySenseId: id(String(input.vocabularySenseId)),
      displayOrder: Number(input.displayOrder),
    };
    if (typeof input.note === 'string' && input.note.trim().length > 0) {
      payload.note = input.note.trim();
    }
    return mutation(
      token,
      `topics/${id(topic)}/vocabulary`,
      isAdminAssociation,
      payload,
    );
  },
  association: (
    token: string,
    topic: string,
    sense: string,
    input: AdminInput,
  ) =>
    mutation(
      token,
      `topics/${id(topic)}/vocabulary/${id(sense)}`,
      isAdminAssociation,
      input,
      'PATCH',
    ),
  detach: (token: string, topic: string, sense: string) =>
    mutation(
      token,
      `topics/${id(topic)}/vocabulary/${id(sense)}`,
      isEmpty,
      {},
      'DELETE',
    ),
  entries: (
    token: string,
    query: Record<string, string | number | undefined> = {},
  ) =>
    list<AdminEntrySummary>(
      token,
      'vocabulary-entries',
      isAdminEntrySummary,
      query,
    ),
  entry: (token: string, value: string) =>
    request(`/admin/vocabulary-entries/${id(value)}`, isAdminEntry, {}, token),
  createEntry: (token: string, input: AdminInput) =>
    mutation(token, 'vocabulary-entries', isAdminEntry, input),
  patchEntry: (token: string, value: string, input: AdminInput) =>
    mutation(
      token,
      `vocabulary-entries/${id(value)}`,
      isAdminEntry,
      input,
      'PATCH',
    ),
  archiveEntry: (token: string, value: string) =>
    mutation(token, `vocabulary-entries/${id(value)}/archive`, isAdminEntry),
  createSense: (token: string, entry: string, input: AdminInput) =>
    mutation(
      token,
      `vocabulary-entries/${id(entry)}/senses`,
      isAdminSense,
      input,
    ),
  patchSense: (token: string, value: string, input: AdminInput) =>
    mutation(
      token,
      `vocabulary-senses/${id(value)}`,
      isAdminSense,
      input,
      'PATCH',
    ),
  archiveSense: (token: string, value: string) =>
    mutation(token, `vocabulary-senses/${id(value)}/archive`, isAdminSense),
  media: (
    token: string,
    query: Record<string, string | number | undefined> = {},
  ) => list<AdminMedia>(token, 'media-assets', isAdminMedia, query),
  createMedia: (token: string, input: AdminInput) =>
    mutation(token, 'media-assets', isAdminMedia, input),
  patchMedia: (token: string, value: string, input: AdminInput) =>
    mutation(token, `media-assets/${id(value)}`, isAdminMedia, input, 'PATCH'),
  approveMedia: (token: string, value: string) =>
    mutation(token, `media-assets/${id(value)}/approve`, isAdminMedia),
  rejectMedia: (token: string, value: string, reason: string) =>
    mutation(token, `media-assets/${id(value)}/reject`, isAdminMedia, {
      reason,
    }),
  enrichmentSuggestion: (token: string, value: string) =>
    request(
      `/admin/enrichments/${id(value)}`,
      isEnrichmentSuggestionDetail,
      {},
      token,
    ),
  decideEnrichment: (
    token: string,
    value: string,
    decision: Record<string, unknown>,
  ) =>
    mutation<EnrichmentDecisionResult>(
      token,
      `enrichments/${id(value)}/decide`,
      isEnrichmentDecisionResult,
      decision as AdminInput,
    ),
  mediaOperation: (token: string, value: string) =>
    request(
      `/admin/media-enrichment/operations/${id(value)}`,
      (v): v is Record<string, unknown> => typeof v === 'object' && v !== null,
      {},
      token,
    ),
  retryMediaOperation: (token: string, value: string) =>
    mutation(
      token,
      `media-enrichment/operations/${id(value)}/retry`,
      (v): v is Record<string, unknown> => typeof v === 'object' && v !== null,
      {},
    ),
};
