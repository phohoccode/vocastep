import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import { editorialTopicInclude } from '../admin/publication.service';
import { requireAssignmentAccess } from '../assignments/assignment.policy';

const sessionInclude = {
  attempts: {
    orderBy: [
      { sequenceOrder: 'asc' as const },
      { attemptNumber: 'asc' as const },
    ],
  },
} satisfies Prisma.LearningSessionInclude;
const attemptInclude = {
  session: true,
  questions: {
    orderBy: { ordinal: 'asc' as const },
    include: { answers: { orderBy: { responseNumber: 'asc' as const } } },
  },
} satisfies Prisma.LearningActivityAttemptInclude;
export type SessionRecord = Prisma.LearningSessionGetPayload<{
  include: typeof sessionInclude;
}>;
export type AttemptRecord = Prisma.LearningActivityAttemptGetPayload<{
  include: typeof attemptInclude;
}>;
export type LearningStore = {
  [K in keyof LearningUnitOfWork]: LearningUnitOfWork[K] extends (
    ...args: infer A
  ) => infer R
    ? (...args: A) => Promise<Awaited<R>>
    : never;
};

export class LearningUnitOfWork {
  constructor(private readonly tx: Prisma.TransactionClient) {}
  assignmentAccess(userId: string, assignmentId: string, write: boolean) {
    return requireAssignmentAccess(this.tx, userId, assignmentId, write);
  }
  topic(slug: string) {
    return this.tx.topic.findFirst({
      where: { slug, status: 'PUBLISHED', publishedAt: { lte: new Date() } },
      include: editorialTopicInclude,
    });
  }
  session(id: string, userId: string) {
    return this.tx.learningSession.findFirst({
      where: { id, userId },
      include: sessionInclude,
    });
  }
  activeSession(activeKey: string) {
    return this.tx.learningSession.findUnique({
      where: { activeKey },
      include: sessionInclude,
    });
  }
  createSession(data: Prisma.LearningSessionUncheckedCreateInput) {
    return this.tx.learningSession.create({ data, include: sessionInclude });
  }
  updateSession(id: string, data: Prisma.LearningSessionUpdateInput) {
    return this.tx.learningSession.update({
      where: { id },
      data,
      include: sessionInclude,
    });
  }
  attempt(id: string, userId: string) {
    return this.tx.learningActivityAttempt.findFirst({
      where: { id, session: { userId } },
      include: attemptInclude,
    });
  }
  createAttempt(data: Prisma.LearningActivityAttemptUncheckedCreateInput) {
    return this.tx.learningActivityAttempt.create({ data });
  }
  updateAttempt(id: string, data: Prisma.LearningActivityAttemptUpdateInput) {
    return this.tx.learningActivityAttempt.update({ where: { id }, data });
  }
  createQuestion(data: Prisma.LearningQuestionUncheckedCreateInput) {
    return this.tx.learningQuestion.create({ data });
  }
  createAnswer(data: Prisma.AnswerRecordUncheckedCreateInput) {
    return this.tx.answerRecord.create({ data });
  }
  abandonAttempts(sessionId: string) {
    return this.tx.learningActivityAttempt.updateMany({
      where: { sessionId, status: 'IN_PROGRESS' },
      data: { status: 'ABANDONED', activeKey: null, completedAt: new Date() },
    });
  }
}

@Injectable()
export class LearningRepository {
  constructor(private readonly prisma: PrismaService) {}
  async transaction<T>(run: (unit: LearningStore) => Promise<T>): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.client.$transaction(
          (tx) => run(new LearningUnitOfWork(tx)),
          { isolationLevel: 'Serializable', maxWait: 5000, timeout: 10000 },
        );
      } catch (error) {
        const code =
          typeof error === 'object' && error !== null && 'code' in error
            ? error.code
            : undefined;
        if ((code === 'P2034' || code === 'P2002') && attempt < 2) continue;
        if (code === 'P2034' || code === 'P2002') throw new ConflictException();
        throw error;
      }
    }
    throw new ConflictException();
  }
}
