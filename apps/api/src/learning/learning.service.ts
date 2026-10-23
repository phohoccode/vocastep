import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../config/environment';
import { PublicationService } from '../admin/publication.service';
import type { LearningActivityType } from '../generated/prisma/enums';
import type { AnswerInputDto, CreateLearningSessionDto } from './learning.dto';
import {
  ACTIVITY_ORDER,
  contentSnapshot,
  learningReadiness,
  generateQuestions,
  json,
  MAX_RESPONSES,
  normalizeAnswer,
  readKey,
  readPrompt,
  readSnapshot,
} from './learning.engine';
import {
  LearningRepository,
  type LearningStore,
  type AttemptRecord,
  type SessionRecord,
} from './learning.repository';

const needed = <T>(value: T | null): T => {
  if (!value) throw new NotFoundException();
  return value;
};

@Injectable()
export class LearningService {
  constructor(
    private readonly repository: LearningRepository,
    private readonly publication: PublicationService,
    @Optional() private readonly config?: ConfigService<Environment, true>,
  ) {}

  private snapshot(topic: Parameters<typeof contentSnapshot>[0]) {
    return contentSnapshot(
      topic,
      this.publication,
      this.config?.get('MEDIA', { infer: true })?.publicBaseUrl,
      this.config?.get('NODE_ENV', { infer: true }),
    );
  }

  private async currentContent(
    unit: LearningStore,
    session: { contentSnapshot: unknown },
  ) {
    const snapshot = readSnapshot(session.contentSnapshot);
    const topic = await unit.topic(snapshot.slug);
    if (!topic) throw new ConflictException();
    const current = this.snapshot(topic);
    if (JSON.stringify(current) !== JSON.stringify(snapshot))
      throw new ConflictException();
    return snapshot;
  }

  private async assignmentAccess(
    unit: LearningStore,
    session: { assignmentId?: string | null },
    userId: string,
    write: boolean,
  ) {
    if (session.assignmentId)
      await unit.assignmentAccess(userId, session.assignmentId, write);
  }

  private sessionView(session: SessionRecord) {
    const snapshot = readSnapshot(session.contentSnapshot);
    const completed = new Set(
      session.attempts
        .filter((attempt) => attempt.status === 'COMPLETED')
        .map((attempt) => attempt.activityType),
    );
    const inProgress = session.attempts.find(
      (attempt) => attempt.status === 'IN_PROGRESS',
    );
    return {
      id: session.id,
      status: session.status,
      topic: {
        slug: snapshot.slug,
        title: snapshot.title,
        level: session.targetCefrLevel,
      },
      startedAt: session.startedAt,
      completedAt: session.completedAt,
      completedActivities: session.completedActivities,
      totalScore: session.totalScore,
      activities: ACTIVITY_ORDER.map((activityType, index) => {
        const attempts = session.attempts.filter(
          (attempt) => attempt.activityType === activityType,
        );
        const active = attempts.find(
          (attempt) => attempt.status === 'IN_PROGRESS',
        );
        return {
          activityType,
          sequenceOrder: index + 1,
          completed: completed.has(activityType),
          available:
            session.status !== 'ABANDONED' &&
            (!session.assignmentId ||
              (session.status === 'ACTIVE' && !completed.has(activityType))) &&
            (!inProgress || inProgress.activityType === activityType) &&
            ACTIVITY_ORDER.slice(0, index).every((type) => completed.has(type)),
          inProgressAttemptId: active?.id ?? null,
          attempts: attempts.map((attempt) => ({
            id: attempt.id,
            attemptNumber: attempt.attemptNumber,
            status: attempt.status,
            score: attempt.score,
            maxScore: attempt.maxScore,
            correctCount: attempt.correctCount,
            questionCount: attempt.questionCount,
          })),
        };
      }),
    };
  }

  private attemptView(attempt: AttemptRecord) {
    const completed = attempt.status === 'COMPLETED';
    if (
      attempt.questions.length < 5 ||
      attempt.questions.length > 20 ||
      attempt.questions.some(
        (question, index) =>
          question.ordinal !== index + 1 ||
          question.activityType !== attempt.activityType,
      )
    )
      throw new ConflictException();
    return {
      id: attempt.id,
      sessionId: attempt.sessionId,
      activityType: attempt.activityType,
      sequenceOrder: attempt.sequenceOrder,
      attemptNumber: attempt.attemptNumber,
      status: attempt.status,
      startedAt: attempt.startedAt,
      completedAt: attempt.completedAt,
      score: attempt.score,
      maxScore: attempt.maxScore,
      correctCount: attempt.correctCount,
      questionCount: attempt.questionCount,
      durationMs:
        completed && attempt.completedAt
          ? Math.max(
              0,
              attempt.completedAt.getTime() - attempt.startedAt.getTime(),
            )
          : null,
      questions:
        attempt.status === 'IN_PROGRESS'
          ? attempt.questions.map((question) => ({
              id: question.id,
              ordinal: question.ordinal,
              prompt: readPrompt(question.prompt, attempt.activityType),
              responses: question.answers.map((answer) => ({
                responseNumber: answer.responseNumber,
                response: answer.rawResponse,
                submittedAt: answer.submittedAt,
              })),
            }))
          : [],
      review: completed
        ? attempt.questions.map((question) => {
            const key = readKey(question.answerKey);
            return {
              questionId: question.id,
              headword: key.headword,
              meaningVi: key.meaningVi,
              responses: question.answers.map((answer) => ({
                responseNumber: answer.responseNumber,
                response: answer.rawResponse,
                isCorrect: answer.isCorrect,
                submittedAt: answer.submittedAt,
              })),
              firstTryCorrect: question.answers[0]?.isCorrect ?? false,
              finalCorrect: question.answers.at(-1)?.isCorrect ?? false,
            };
          })
        : [],
    };
  }

  create(userId: string, input: CreateLearningSessionDto) {
    return this.repository.transaction((unit) =>
      this.createInStore(userId, input, unit),
    );
  }
  readiness(slug: string) {
    return this.repository.transaction(async (unit) => {
      const topic = needed(await unit.topic(slug));
      return {
        topicSlug: topic.slug,
        level: topic.cefrLevel,
        ...learningReadiness(
          topic,
          this.publication,
          this.config?.get('MEDIA', { infer: true })?.publicBaseUrl,
          this.config?.get('NODE_ENV', { infer: true }),
        ),
        checkedAt: new Date().toISOString(),
      };
    });
  }

  /** AssignmentService owns the surrounding Serializable transaction and retry budget. */
  async createInStore(
    userId: string,
    input: CreateLearningSessionDto,
    unit: LearningStore,
    assignmentId?: string,
  ) {
    const topic = needed(await unit.topic(input.topicSlug));
    if (input.targetLevel && input.targetLevel !== topic.cefrLevel)
      throw new BadRequestException();
    const snapshot = this.snapshot(topic);
    const activeKey = assignmentId
      ? `assignment:${userId}:${assignmentId}`
      : `${userId}:${topic.id}`;
    const existing = await unit.activeSession(activeKey);
    if (existing) {
      await this.currentContent(unit, existing);
      return this.sessionView(existing);
    }
    return this.sessionView(
      await unit.createSession({
        userId,
        topicId: topic.id,
        ...(assignmentId ? { assignmentId } : {}),
        targetCefrLevel: topic.cefrLevel,
        activeKey,
        contentSnapshot: json(snapshot),
      }),
    );
  }

  async sessionInStore(userId: string, id: string, unit: LearningStore) {
    const session = needed(await unit.session(id, userId));
    await this.assignmentAccess(unit, session, userId, false);
    if (session.status === 'ACTIVE') await this.currentContent(unit, session);
    return this.sessionView(session);
  }

  session(userId: string, id: string) {
    return this.repository.transaction(async (unit) => {
      const session = needed(await unit.session(id, userId));
      await this.assignmentAccess(unit, session, userId, false);
      return this.sessionView(session);
    });
  }

  start(userId: string, sessionId: string, activityType: LearningActivityType) {
    return this.repository.transaction(async (unit) => {
      const session = needed(await unit.session(sessionId, userId));
      await this.assignmentAccess(unit, session, userId, true);
      if (session.assignmentId && session.status === 'COMPLETED')
        throw new ConflictException();
      if (session.status === 'ABANDONED') throw new ConflictException();
      const snapshot = await this.currentContent(unit, session);
      const order = ACTIVITY_ORDER.indexOf(activityType);
      if (order < 0) throw new BadRequestException();
      const completed = new Set(
        session.attempts
          .filter((attempt) => attempt.status === 'COMPLETED')
          .map((attempt) => attempt.activityType),
      );
      if (session.assignmentId && completed.has(activityType))
        throw new ConflictException();
      if (!ACTIVITY_ORDER.slice(0, order).every((type) => completed.has(type)))
        throw new ConflictException();
      const inProgress = session.attempts.find(
        (attempt) => attempt.status === 'IN_PROGRESS',
      );
      if (inProgress) {
        if (inProgress.activityType !== activityType)
          throw new ConflictException();
        return this.attemptView(
          needed(await unit.attempt(inProgress.id, userId)),
        );
      }
      const attemptNumber =
        Math.max(
          0,
          ...session.attempts
            .filter((attempt) => attempt.activityType === activityType)
            .map((attempt) => attempt.attemptNumber),
        ) + 1;
      const generated = generateQuestions(snapshot, activityType);
      const attempt = await unit.createAttempt({
        sessionId,
        activityType,
        sequenceOrder: order + 1,
        attemptNumber,
        activeKey: sessionId,
      });
      for (const question of generated.questions)
        await unit.createQuestion({
          id: question.id,
          activityAttemptId: attempt.id,
          activityType,
          senseId: question.senseId,
          ordinal: question.ordinal,
          prompt: json(question.prompt),
          answerKey: json(question.answerKey),
        });
      await unit.updateSession(sessionId, { lastActivityAt: new Date() });
      return this.attemptView(needed(await unit.attempt(attempt.id, userId)));
    });
  }

  attempt(userId: string, id: string) {
    return this.repository.transaction(async (unit) => {
      const attempt = needed(await unit.attempt(id, userId));
      await this.assignmentAccess(unit, attempt.session, userId, false);
      if (attempt.status === 'IN_PROGRESS')
        await this.currentContent(unit, attempt.session);
      return this.attemptView(attempt);
    });
  }

  answers(userId: string, id: string, inputs: AnswerInputDto[]) {
    return this.repository.transaction(async (unit) => {
      const attempt = needed(await unit.attempt(id, userId));
      await this.assignmentAccess(unit, attempt.session, userId, true);
      if (
        attempt.status !== 'IN_PROGRESS' ||
        attempt.session.status === 'ABANDONED'
      )
        throw new ConflictException();
      await this.currentContent(unit, attempt.session);
      if (
        !inputs.length ||
        inputs.length > 20 ||
        new Set(inputs.map((input) => input.questionId)).size !== inputs.length
      )
        throw new BadRequestException();
      const matching = ACTIVITY_ORDER.indexOf(attempt.activityType) < 3;
      const latest = new Map(
        attempt.questions.flatMap((question) => {
          const last = question.answers.at(-1);
          return last ? [[question.id, last.rawResponse] as const] : [];
        }),
      );
      const records = inputs.map((input) => {
        const question = attempt.questions.find(
          (q) => q.id === input.questionId,
        );
        if (!question) throw new NotFoundException();
        if (
          input.responseNumber !== question.answers.length + 1 ||
          input.responseNumber > MAX_RESPONSES
        )
          throw new ConflictException();
        if (
          !input.response.trim() ||
          input.response.length > (matching ? 30 : 255)
        )
          throw new BadRequestException();
        if (
          matching &&
          !readPrompt(question.prompt, attempt.activityType).options?.some(
            (option) => option.id === input.response,
          )
        )
          throw new BadRequestException();
        if (
          attempt.activityType === 'WORD_TO_IMAGE' &&
          input.audioReplayCount !== undefined
        )
          throw new BadRequestException();
        if (
          attempt.activityType === 'FILL_IN' &&
          input.audioReplayCount !== undefined
        )
          throw new BadRequestException();
        latest.set(question.id, input.response);
        const normalized = matching
          ? input.response
          : normalizeAnswer(input.response);
        return {
          questionId: question.id,
          activityAttemptId: id,
          responseNumber: input.responseNumber,
          rawResponse: input.response,
          normalizedResponse: normalized,
          isCorrect: normalized === readKey(question.answerKey).expected,
          responseTimeMs: input.responseTimeMs,
          audioReplayCount: input.audioReplayCount,
        };
      });
      if (matching && new Set(latest.values()).size !== latest.size)
        throw new BadRequestException();
      for (const record of records) await unit.createAnswer(record);
      await unit.updateSession(attempt.sessionId, {
        lastActivityAt: new Date(),
      });
      // Receipts do not reveal correctness or keys before final submission.
      return {
        attemptId: id,
        accepted: records.map((record) => ({
          questionId: record.questionId,
          responseNumber: record.responseNumber,
        })),
      };
    });
  }

  submit(userId: string, id: string) {
    return this.repository.transaction(async (unit) => {
      const attempt = needed(await unit.attempt(id, userId));
      await this.assignmentAccess(unit, attempt.session, userId, true);
      if (attempt.status === 'COMPLETED') return this.attemptView(attempt);
      if (
        attempt.status !== 'IN_PROGRESS' ||
        attempt.session.status === 'ABANDONED'
      )
        throw new ConflictException();
      await this.currentContent(unit, attempt.session);
      if (
        !attempt.questions.length ||
        attempt.questions.some((question) => !question.answers.length)
      )
        throw new ConflictException();
      const correctCount = attempt.questions.filter(
        (question) => question.answers[0].isCorrect,
      ).length;
      await unit.updateAttempt(id, {
        status: 'COMPLETED',
        activeKey: null,
        completedAt: new Date(),
        score: correctCount,
        maxScore: attempt.questions.length,
        correctCount,
        questionCount: attempt.questions.length,
      });
      const session = needed(await unit.session(attempt.sessionId, userId));
      const firsts = ACTIVITY_ORDER.map((activityType) =>
        session.attempts.find(
          (candidate) =>
            candidate.activityType === activityType &&
            candidate.status === 'COMPLETED',
        ),
      ).filter((candidate) => candidate !== undefined);
      const complete = firsts.length === ACTIVITY_ORDER.length;
      await unit.updateSession(session.id, {
        completedActivities: firsts.length,
        lastActivityAt: new Date(),
        ...(complete && session.status === 'ACTIVE'
          ? {
              status: 'COMPLETED',
              activeKey: null,
              completedAt: new Date(),
              totalScore: firsts.reduce(
                (score, candidate) => score + (candidate.score ?? 0),
                0,
              ),
            }
          : {}),
      });
      return this.attemptView(needed(await unit.attempt(id, userId)));
    });
  }

  abandon(userId: string, id: string) {
    return this.repository.transaction(async (unit) => {
      const session = needed(await unit.session(id, userId));
      await this.assignmentAccess(unit, session, userId, true);
      await unit.abandonAttempts(session.id);
      if (session.status === 'ACTIVE')
        await unit.updateSession(id, {
          status: 'ABANDONED',
          activeKey: null,
          completedAt: new Date(),
        });
      return this.sessionView(needed(await unit.session(id, userId)));
    });
  }
}
