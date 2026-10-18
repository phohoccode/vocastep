import { PublicationService } from '../admin/publication.service';
import {
  ACTIVITY_ORDER,
  contentSnapshot,
  generateQuestions,
  normalizeAnswer,
  readPrompt,
  safeGameUrl,
  shuffle,
} from './learning.engine';
import {
  assertNoAnswerMaterial,
  learningTopic,
} from '../../test/support/learning-fixture';

describe('learning generation and secrecy', () => {
  it('fixes the five-type order and shuffles without losing content', () => {
    expect(ACTIVITY_ORDER).toEqual([
      'AUDIO_TO_WORD',
      'WORD_TO_IMAGE',
      'AUDIO_TO_IMAGE',
      'FILL_IN',
      'DICTATION',
    ]);
    expect(shuffle([1, 2, 3], () => 0)).toEqual([2, 3, 1]);
  });
  it.each(ACTIVITY_ORDER)(
    'persists opaque questions/options for %s with safe projections',
    (type) => {
      const snapshot = contentSnapshot(
        learningTopic(),
        new PublicationService(),
      );
      const generated = generateQuestions(snapshot, type);
      expect(generated.questions).toHaveLength(5);
      const publicPrompts = generated.questions.map((q) => ({
        id: q.id,
        prompt: readPrompt({
          ...q.prompt,
          answerKey: q.answerKey,
          debug: 'private',
        }),
      }));
      assertNoAnswerMaterial(
        publicPrompts,
        ['AUDIO_TO_IMAGE', 'DICTATION', 'FILL_IN'].includes(type)
          ? snapshot.items.flatMap((i) => [i.headword, i.meaningVi])
          : [],
      );
      for (const q of generated.questions) {
        expect(q.id).toMatch(/^[a-f0-9]{24}$/);
        expect(snapshot.items.some((i) => i.senseId === q.senseId)).toBe(true);
        if (ACTIVITY_ORDER.indexOf(type) < 3)
          expect(
            q.prompt.options?.some((o) => o.id === q.answerKey.expected),
          ).toBe(true);
        if (type === 'FILL_IN') expect(q.prompt.answerMode).toBe('WHOLE_WORD');
      }
    },
  );
  it.each(['DRAFT', 'ARCHIVED'] as const)('rejects %s content', (status) => {
    const topic = learningTopic();
    topic.status = status;
    expect(() => contentSnapshot(topic, new PublicationService())).toThrow();
  });
  it('rejects insufficient, cross-level, unapproved or ambiguous media', () => {
    for (const mutate of [
      (t: ReturnType<typeof learningTopic>) => {
        t.vocabulary.pop();
      },
      (t: ReturnType<typeof learningTopic>) => {
        t.vocabulary[0].vocabularySense.cefrLevel = 'B1';
      },
      (t: ReturnType<typeof learningTopic>) => {
        t.vocabulary[0].vocabularySense.imageMedia!.status = 'DRAFT';
      },
      (t: ReturnType<typeof learningTopic>) => {
        t.vocabulary[0].vocabularySense.entry.status = 'DRAFT';
      },
      (t: ReturnType<typeof learningTopic>) => {
        t.vocabulary[1].vocabularySense.imageMedia!.publicUrl =
          t.vocabulary[0].vocabularySense.imageMedia!.publicUrl;
      },
    ]) {
      const topic = learningTopic();
      mutate(topic);
      expect(() => contentSnapshot(topic, new PublicationService())).toThrow();
    }
  });
  it('rejects lexical, encoded, nonopaque and paired media filenames', () => {
    for (const url of [
      'https://media.example.test/zebra.mp3',
      'https://media.example.test/%7Aebra.mp3',
      'https://media.example.test/%257Aebra.mp3',
      'http://media.example.test/abc.mp3',
      'https://media.example.test/fixture.mp3',
      'https://media.example.test/1111111111111111.mp3?answer=zebra',
    ])
      expect(safeGameUrl(url, ['zebra'])).toBe(false);
    const topic = learningTopic();
    const sense = topic.vocabulary[0].vocabularySense;
    sense.entry.pronunciationAudio!.publicUrl =
      sense.imageMedia!.publicUrl!.replace('.png', '.mp3');
    expect(() => contentSnapshot(topic, new PublicationService())).toThrow();
  });
  it('normalizes only trim and case, preserving punctuation and internal spacing', () => {
    expect(normalizeAnswer('  Ice Cream  ')).toBe('ice cream');
    expect(normalizeAnswer('ice  cream')).not.toBe('ice cream');
    expect(normalizeAnswer("can't")).not.toBe('cant');
  });
  it('rejects persisted prompts whose shape could reveal a key for another activity', () => {
    const snapshot = contentSnapshot(learningTopic(), new PublicationService());
    const wordPrompt = generateQuestions(snapshot, 'WORD_TO_IMAGE').questions[0]
      .prompt;
    expect(() => readPrompt(wordPrompt, 'DICTATION')).toThrow();
    expect(() => readPrompt(wordPrompt, 'AUDIO_TO_IMAGE')).toThrow();
    const dictation = generateQuestions(snapshot, 'DICTATION').questions[0]
      .prompt;
    expect(() =>
      readPrompt({ ...dictation, word: 'private' }, 'DICTATION'),
    ).toThrow();
  });
});
