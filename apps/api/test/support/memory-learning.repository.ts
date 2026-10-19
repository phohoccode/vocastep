import type {
  AnswerRecord,
  LearningActivityAttempt,
  LearningQuestion,
  LearningSession,
} from '../../src/generated/prisma/client';
import { opaqueId } from '../../src/learning/learning.engine';
import type {
  LearningRepository,
  LearningStore,
  AttemptRecord,
  SessionRecord,
} from '../../src/learning/learning.repository';
import { learningTopic } from './learning-fixture';

/** Test adapter implements storage only; real LearningService/engine evaluate all rules.
 * Casts below materialize Prisma scalar write inputs into test rows. Real driver,
 * constraints and concurrent transactions are separately exercised by DB tests.
 */
export class MemoryLearningRepository implements Pick<
  LearningRepository,
  'transaction'
> {
  topic = learningTopic();
  sessions = new Map<string, LearningSession>();
  attempts = new Map<string, LearningActivityAttempt>();
  questions = new Map<string, LearningQuestion>();
  answers = new Map<string, AnswerRecord>();
  failAnswer = false;
  failQuestionAt: number | null = null;
  private session(id: string): SessionRecord | null {
    const row = this.sessions.get(id);
    return row
      ? {
          ...row,
          attempts: [...this.attempts.values()]
            .filter((a) => a.sessionId === id)
            .sort(
              (a, b) =>
                a.sequenceOrder - b.sequenceOrder ||
                a.attemptNumber - b.attemptNumber,
            ),
        }
      : null;
  }
  private attempt(id: string): AttemptRecord | null {
    const row = this.attempts.get(id);
    const session = row && this.sessions.get(row.sessionId);
    return row && session
      ? {
          ...row,
          session,
          questions: [...this.questions.values()]
            .filter((q) => q.activityAttemptId === id)
            .sort((a, b) => a.ordinal - b.ordinal)
            .map((q) => ({
              ...q,
              answers: [...this.answers.values()]
                .filter((a) => a.questionId === q.id)
                .sort((a, b) => a.responseNumber - b.responseNumber),
            })),
        }
      : null;
  }
  async transaction<T>(run: (unit: LearningStore) => Promise<T>): Promise<T> {
    const before = structuredClone([
      this.sessions,
      this.attempts,
      this.questions,
      this.answers,
    ] as const);
    const unit: LearningStore = {
      assignmentAccess: () =>
        Promise.reject(
          new Error('Assignment access requires an explicit test adapter.'),
        ),
      topic: (slug) =>
        Promise.resolve(
          this.topic.slug === slug &&
            this.topic.status === 'PUBLISHED' &&
            this.topic.publishedAt &&
            this.topic.publishedAt <= new Date()
            ? this.topic
            : null,
        ),
      session: (id, userId) => {
        const row = this.session(id);
        return Promise.resolve(row?.userId === userId ? row : null);
      },
      activeSession: (key) => {
        const row = [...this.sessions.values()].find(
          (s) => s.activeKey === key,
        );
        return Promise.resolve(row ? this.session(row.id) : null);
      },
      createSession: (data) => {
        const now = new Date();
        const row = {
          id: opaqueId(),
          status: 'ACTIVE',
          completedActivities: 0,
          totalScore: null,
          completedAt: null,
          startedAt: now,
          lastActivityAt: now,
          createdAt: now,
          updatedAt: now,
          ...data,
        } as LearningSession;
        this.sessions.set(row.id, row);
        return Promise.resolve(this.session(row.id)!);
      },
      updateSession: (id, data) => {
        Object.assign(this.sessions.get(id)!, data);
        return Promise.resolve(this.session(id)!);
      },
      attempt: (id, userId) => {
        const row = this.attempt(id);
        return Promise.resolve(row?.session.userId === userId ? row : null);
      },
      createAttempt: (data) => {
        const now = new Date();
        const row = {
          id: opaqueId(),
          status: 'IN_PROGRESS',
          completedAt: null,
          startedAt: now,
          score: null,
          maxScore: null,
          correctCount: null,
          questionCount: null,
          createdAt: now,
          updatedAt: now,
          ...data,
        } as LearningActivityAttempt;
        this.attempts.set(row.id, row);
        return Promise.resolve(row);
      },
      updateAttempt: (id, data) => {
        const row = this.attempts.get(id)!;
        Object.assign(row, data);
        return Promise.resolve(row);
      },
      createQuestion: (data) => {
        if (data.ordinal === this.failQuestionAt)
          throw new Error('Injected question persistence failure');
        const row = { createdAt: new Date(), ...data } as LearningQuestion;
        this.questions.set(row.id, row);
        return Promise.resolve(row);
      },
      createAnswer: (data) => {
        if (this.failAnswer) throw new Error('Injected persistence failure');
        const row = {
          id: opaqueId(),
          responseTimeMs: null,
          audioReplayCount: null,
          submittedAt: new Date(),
          ...data,
        } as AnswerRecord;
        this.answers.set(row.id, row);
        return Promise.resolve(row);
      },
      abandonAttempts: (sessionId) => {
        let count = 0;
        for (const row of this.attempts.values()) {
          if (row.sessionId === sessionId && row.status === 'IN_PROGRESS') {
            row.status = 'ABANDONED';
            row.activeKey = null;
            row.completedAt = new Date();
            count++;
          }
        }
        return Promise.resolve({ count });
      },
    };
    try {
      return await run(unit);
    } catch (error) {
      [this.sessions, this.attempts, this.questions, this.answers] = before;
      throw error;
    }
  }
}
