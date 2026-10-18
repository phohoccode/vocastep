import type {
  LearningAttempt,
  LearningSession,
  LearningActivityType,
} from '../src/lib/types';
import { LEARNING_ACTIVITY_ORDER } from '../src/lib/types';

const timestamp = '2026-01-01T00:00:00.000Z';
export function sessionFixture(): LearningSession {
  return {
    id: 'learning-session',
    status: 'ACTIVE',
    topic: { slug: 'sample-topic', title: 'Synthetic topic', level: 'A1' },
    startedAt: timestamp,
    completedAt: null,
    completedActivities: 0,
    totalScore: null,
    activities: LEARNING_ACTIVITY_ORDER.map((activityType, i) => ({
      activityType,
      sequenceOrder: i + 1,
      completed: false,
      available: i === 0,
      inProgressAttemptId: null,
      attempts: [],
    })),
  };
}
export function attemptFixture(
  type: LearningActivityType = 'AUDIO_TO_WORD',
): LearningAttempt {
  const image = {
    url: 'https://media.example.test/0123456789abcdef.png',
    altText: 'Hình minh họa',
  };
  const audio = { url: 'https://media.example.test/fedcba9876543210.mp3' };
  const options = Array.from({ length: 5 }, (_, i) =>
    type === 'AUDIO_TO_WORD'
      ? { id: `option-${i}`, word: `Displayed word ${i}` }
      : { id: `option-${i}`, image },
  );
  return {
    id: 'learning-attempt',
    sessionId: 'learning-session',
    activityType: type,
    sequenceOrder: LEARNING_ACTIVITY_ORDER.indexOf(type) + 1,
    attemptNumber: 1,
    status: 'IN_PROGRESS',
    startedAt: timestamp,
    completedAt: null,
    score: null,
    maxScore: null,
    correctCount: null,
    questionCount: null,
    durationMs: null,
    questions: Array.from({ length: 5 }, (_, i) => ({
      id: `question-${i}`,
      ordinal: i + 1,
      prompt:
        type === 'AUDIO_TO_WORD' || type === 'AUDIO_TO_IMAGE'
          ? { audio, options }
          : type === 'WORD_TO_IMAGE'
            ? { word: `Displayed word ${i}`, options }
            : type === 'FILL_IN'
              ? { image, mask: '___ _____', answerMode: 'WHOLE_WORD' }
              : { audio },
      responses: [],
    })),
    review: [],
  };
}
