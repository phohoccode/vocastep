import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { CefrLevel, Prisma } from '../generated/prisma/client';
import type { PaginationDto, TopicQueryDto } from './content.dto';

export const publicMediaSelect = {
  id: true,
  storageProvider: true,
  type: true,
  status: true,
  publicUrl: true,
  mimeType: true,
  altText: true,
  locale: true,
  accent: true,
  source: true,
  attribution: true,
  license: true,
} satisfies Prisma.MediaAssetSelect;
const topicSelect = {
  id: true,
  slug: true,
  title: true,
  description: true,
  cefrLevel: true,
  publishedAt: true,
  coverMedia: { select: publicMediaSelect },
} satisfies Prisma.TopicSelect;
export type TopicRecord = Prisma.TopicGetPayload<{
  select: typeof topicSelect;
}>;
export type MediaRecord = Prisma.MediaAssetGetPayload<{
  select: typeof publicMediaSelect;
}>;
const previewSelect = {
  vocabularySenseId: true,
  displayOrder: true,
  note: true,
  vocabularySense: {
    select: {
      id: true,
      cefrLevel: true,
      meaningVi: true,
      definitionEn: true,
      partOfSpeech: true,
      exampleSentence: true,
      exampleTranslationVi: true,
      imageMedia: { select: publicMediaSelect },
      entry: {
        select: {
          headword: true,
          ipa: true,
          pronunciationAudio: { select: publicMediaSelect },
        },
      },
    },
  },
} satisfies Prisma.TopicVocabularySelect;
export type PreviewRecord = Prisma.TopicVocabularyGetPayload<{
  select: typeof previewSelect;
}>;

@Injectable()
export class ContentRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(
    query: TopicQueryDto,
  ): Promise<{ topics: TopicRecord[]; total: number }> {
    // Prisma parameterizes values; escape LIKE metacharacters for literal search.
    const literal = query.search?.replace(/[\\%_]/g, '\\$&');
    const where: Prisma.TopicWhereInput = {
      status: 'PUBLISHED',
      publishedAt: { lte: new Date() },
      ...(query.level ? { cefrLevel: query.level } : {}),
      ...(literal
        ? {
            OR: [
              { title: { contains: literal } },
              { description: { contains: literal } },
            ],
          }
        : {}),
    };
    return this.prisma.client.$transaction(async (tx) => {
      const [topics, total] = await Promise.all([
        tx.topic.findMany({
          where,
          select: topicSelect,
          orderBy: [{ displayOrder: 'asc' }, { title: 'asc' }, { id: 'asc' }],
          skip: (query.page - 1) * query.limit,
          take: query.limit,
        }),
        tx.topic.count({ where }),
      ]);
      return { topics, total };
    });
  }

  async detail(slug: string): Promise<TopicRecord | null> {
    return this.prisma.client.topic.findFirst({
      where: { slug, status: 'PUBLISHED', publishedAt: { lte: new Date() } },
      select: topicSelect,
    });
  }

  preview(
    topicId: string,
    level: CefrLevel,
    pagination: PaginationDto,
  ): Promise<{ records: PreviewRecord[]; total: number }> {
    const where: Prisma.TopicVocabularyWhereInput = {
      topicId,
      topic: { status: 'PUBLISHED', publishedAt: { lte: new Date() } },
      vocabularySense: {
        status: 'PUBLISHED',
        cefrLevel: level,
        entry: { status: { not: 'ARCHIVED' } },
      },
    };
    return this.prisma.client.$transaction(async (tx) => {
      const [records, total] = await Promise.all([
        tx.topicVocabulary.findMany({
          where,
          select: previewSelect,
          orderBy: [{ displayOrder: 'asc' }, { vocabularySenseId: 'asc' }],
          skip: (pagination.page - 1) * pagination.limit,
          take: pagination.limit,
        }),
        tx.topicVocabulary.count({ where }),
      ]);
      return { records, total };
    });
  }

  countVocabulary(topicId: string, level: CefrLevel): Promise<number> {
    return this.prisma.client.topicVocabulary.count({
      where: {
        topicId,
        vocabularySense: {
          status: 'PUBLISHED',
          cefrLevel: level,
          entry: { status: { not: 'ARCHIVED' } },
        },
      },
    });
  }
}
