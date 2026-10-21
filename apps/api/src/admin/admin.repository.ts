import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import { editorialTopicInclude } from './publication.service';
import { conflict } from './content-errors';

export class AdminUnitOfWork {
  constructor(private readonly tx: Prisma.TransactionClient) {}
  topic(id: string) {
    return this.tx.topic.findUnique({
      where: { id },
      include: editorialTopicInclude,
    });
  }
  createTopic(data: Prisma.TopicCreateInput) {
    return this.tx.topic.create({ data });
  }
  updateTopic(id: string, data: Prisma.TopicUpdateInput) {
    return this.tx.topic.update({ where: { id }, data });
  }
  entry(id: string) {
    return this.tx.vocabularyEntry.findUnique({
      where: { id },
      include: { senses: true, pronunciationAudio: true },
    });
  }
  createEntry(data: Prisma.VocabularyEntryCreateInput) {
    return this.tx.vocabularyEntry.create({ data });
  }
  updateEntry(id: string, data: Prisma.VocabularyEntryUpdateInput) {
    return this.tx.vocabularyEntry.update({ where: { id }, data });
  }
  sense(id: string) {
    return this.tx.vocabularySense.findUnique({
      where: { id },
      include: {
        entry: true,
        imageMedia: true,
        topics: { include: { topic: true } },
      },
    });
  }
  async senseOptions(
    where: Prisma.VocabularySenseWhereInput,
    skip: number,
    take: number,
  ) {
    const records = await this.tx.vocabularySense.findMany({
      where,
      skip,
      take,
      orderBy: [{ entry: { headword: 'asc' } }, { id: 'asc' }],
      include: { entry: true },
    });
    const total = await this.tx.vocabularySense.count({ where });
    return { records, total };
  }
  createSense(data: Prisma.VocabularySenseCreateInput) {
    return this.tx.vocabularySense.create({ data });
  }
  updateSense(id: string, data: Prisma.VocabularySenseUpdateInput) {
    return this.tx.vocabularySense.update({ where: { id }, data });
  }
  media(id: string) {
    return this.tx.mediaAsset.findUnique({ where: { id } });
  }
  createMedia(data: Prisma.MediaAssetCreateInput) {
    return this.tx.mediaAsset.create({ data });
  }
  updateMedia(id: string, data: Prisma.MediaAssetUpdateInput) {
    return this.tx.mediaAsset.update({ where: { id }, data });
  }
  addAssociation(data: Prisma.TopicVocabularyCreateInput) {
    return this.tx.topicVocabulary.create({ data });
  }
  updateAssociation(
    topicId: string,
    vocabularySenseId: string,
    data: Prisma.TopicVocabularyUpdateInput,
  ) {
    return this.tx.topicVocabulary.update({
      where: { topicId_vocabularySenseId: { topicId, vocabularySenseId } },
      data,
    });
  }
  removeAssociation(topicId: string, vocabularySenseId: string) {
    return this.tx.topicVocabulary.delete({
      where: { topicId_vocabularySenseId: { topicId, vocabularySenseId } },
    });
  }
  publishedTopics(where: Prisma.TopicWhereInput) {
    return this.tx.topic.findMany({
      where: { AND: [{ status: 'PUBLISHED' }, where] },
      select: { id: true, slug: true },
      orderBy: { id: 'asc' },
    });
  }
  audit(
    actorId: string,
    action: string,
    targetType: string,
    targetId: string,
    metadata: Prisma.InputJsonObject = {},
  ) {
    return this.tx.auditLog.create({
      data: { actorId, action, targetType, targetId, metadata },
      select: { id: true },
    });
  }
}

@Injectable()
export class AdminRepository {
  constructor(private readonly prisma: PrismaService) {}
  async transaction<T>(run: (unit: AdminUnitOfWork) => Promise<T>): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.client.$transaction(
          (tx) => run(new AdminUnitOfWork(tx)),
          { isolationLevel: 'Serializable', maxWait: 5000, timeout: 10000 },
        );
      } catch (error) {
        const code =
          typeof error === 'object' && error !== null && 'code' in error
            ? error.code
            : undefined;
        if (code === 'P2034' && attempt < 2) continue;
        if (code === 'P2002')
          conflict(
            'resource',
            'duplicate',
            'A unique slug, headword, meaning or display order is already in use.',
          );
        if (code === 'P2034')
          conflict(
            'resource',
            'concurrentChange',
            'Content changed concurrently; reload and retry.',
          );
        throw error;
      }
    }
    throw new Error('Transaction did not complete.');
  }
  topic(id: string) {
    return this.prisma.client.topic.findUnique({
      where: { id },
      include: editorialTopicInclude,
    });
  }
  entry(id: string) {
    return this.prisma.client.vocabularyEntry.findUnique({
      where: { id },
      include: {
        senses: { include: { imageMedia: true }, orderBy: { id: 'asc' } },
        pronunciationAudio: true,
      },
    });
  }
  listTopics(where: Prisma.TopicWhereInput, skip: number, take: number) {
    return this.prisma.client.$transaction(async (tx) => ({
      records: await tx.topic.findMany({
        where,
        skip,
        take,
        orderBy: [{ displayOrder: 'asc' }, { title: 'asc' }, { id: 'asc' }],
        include: { _count: { select: { vocabulary: true } } },
      }),
      total: await tx.topic.count({ where }),
    }));
  }
  listEntries(
    where: Prisma.VocabularyEntryWhereInput,
    skip: number,
    take: number,
  ) {
    return this.prisma.client.$transaction(async (tx) => ({
      records: await tx.vocabularyEntry.findMany({
        where,
        skip,
        take,
        orderBy: [{ headword: 'asc' }, { id: 'asc' }],
        include: {
          senses: {
            select: {
              id: true,
              meaningVi: true,
              cefrLevel: true,
              status: true,
            },
            orderBy: { id: 'asc' },
          },
        },
      }),
      total: await tx.vocabularyEntry.count({ where }),
    }));
  }
  listMedia(where: Prisma.MediaAssetWhereInput, skip: number, take: number) {
    return this.prisma.client.$transaction(async (tx) => ({
      records: await tx.mediaAsset.findMany({
        where,
        skip,
        take,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      }),
      total: await tx.mediaAsset.count({ where }),
    }));
  }
}
