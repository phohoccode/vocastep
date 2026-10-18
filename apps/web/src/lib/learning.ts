import type { LearningActivityType, LearningAttempt } from './types';

export const activityLabels: Record<LearningActivityType, string> = {
  AUDIO_TO_WORD: 'Nghe và ghép từ',
  WORD_TO_IMAGE: 'Ghép từ với hình',
  AUDIO_TO_IMAGE: 'Nghe và ghép hình',
  FILL_IN: 'Hoàn thành từ',
  DICTATION: 'Nghe và viết',
};

export function savedDraft(attempt: LearningAttempt): Record<string, string> {
  return Object.fromEntries(
    attempt.questions.map((q) => [q.id, q.responses.at(-1)?.response ?? '']),
  );
}

/** Only unanswered questions are written here. Saved first answers stay immutable in the UI. */
export function pendingAnswers(
  attempt: LearningAttempt,
  draft: Record<string, string>,
) {
  return attempt.questions
    .filter((q) => !q.responses.length)
    .map((q) => ({
      questionId: q.id,
      response: draft[q.id] ?? '',
      responseNumber: (q.responses.at(-1)?.responseNumber ?? 0) + 1,
    }));
}

export function safeLearningMedia(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' &&
      !parsed.username &&
      !parsed.password &&
      !parsed.search &&
      !parsed.hash
      ? parsed.href
      : null;
  } catch {
    return null;
  }
}
