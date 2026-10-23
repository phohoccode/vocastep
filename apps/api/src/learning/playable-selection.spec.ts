import { Logger } from '@nestjs/common';
import { PublicationService } from '../admin/publication.service';
import { learningTopic } from '../../test/support/learning-fixture';
import { contentSnapshot, MAX_QUESTIONS } from './learning.engine';
import { LearningTopicNotReadyException } from './learning-readiness.error';

const publication = new PublicationService();
const rejection = (topic: ReturnType<typeof learningTopic>) => {
  try {
    contentSnapshot(topic, publication);
  } catch (error) {
    if (error instanceof LearningTopicNotReadyException) return error;
    throw error;
  }
  throw new Error('Expected not-ready content');
};

describe('07O playable selection evidence', () => {
  it('explains five different words reduced to one by shared audio, counts images before greedy filtering, and logs no content', () => {
    const topic = learningTopic();
    const beforeMedia = topic.vocabulary.map(
      (l) => l.vocabularySense.imageMedia!,
    );
    const audio = topic.vocabulary[0].vocabularySense.entry.pronunciationAudio!;
    topic.vocabulary.forEach(({ vocabularySense: s }, i) => {
      s.entry.pronunciationAudio = audio;
      s.entry.pronunciationAudioId = audio.id;
      s.imageMedia = beforeMedia[[0, 1, 1, 3, 1][i]];
      s.imageMediaId = s.imageMedia.id;
    });
    const before = JSON.stringify(topic);
    const debug = jest
      .spyOn(Logger.prototype, 'debug')
      .mockImplementation(() => undefined);
    try {
      const error = rejection(topic);
      expect(error.reasonCodes).toEqual([
        'NOT_ENOUGH_PLAYABLE_VOCABULARY',
        'ACTIVITY_MEDIA_NOT_READY',
      ]);
      expect(error.selection).toEqual({
        linked: 5,
        eligibleStatus: 5,
        mediaApproved: 5,
        uniqueHeadwords: 5,
        uniqueImages: 3,
        uniqueAudio: 1,
        selected: 1,
        required: 5,
        rejections: [1, 2, 3, 4].map((index) => ({
          index,
          codes: ['sharedAudio'],
        })),
        rejectionsTruncated: false,
      });
      expect(error.details[1].messages).toEqual([
        'Some words share the same practice images and pronunciation audio.',
      ]);
      const logged = JSON.stringify(debug.mock.calls);
      for (const secret of [
        topic.id,
        topic.slug,
        audio.id,
        audio.publicUrl!,
        'zebra',
        'meaningVi',
        'reviewer',
        'private-key',
      ])
        expect(logged).not.toContain(secret);
      expect(debug).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(topic)).toBe(before);
    } finally {
      debug.mockRestore();
    }
  });

  it.each(['image', 'audio'] as const)(
    'identifies shared %s without asserting missing approval',
    (kind) => {
      const topic = learningTopic();
      const first = topic.vocabulary[0].vocabularySense;
      for (const { vocabularySense: s } of topic.vocabulary.slice(1)) {
        if (kind === 'image') s.imageMedia = first.imageMedia;
        else s.entry.pronunciationAudio = first.entry.pronunciationAudio;
      }
      const error = rejection(topic);
      expect(error.selection?.selected).toBe(1);
      expect(error.reasonCodes).toEqual([
        'NOT_ENOUGH_PLAYABLE_VOCABULARY',
        'ACTIVITY_MEDIA_NOT_READY',
      ]);
      expect(error.details[1].messages[0]).toContain(
        kind === 'image' ? 'practice image.' : 'pronunciation audio.',
      );
    },
  );

  it('keeps the canonical unique-word error for five senses of one Entry with case/outer-space variants', () => {
    const topic = learningTopic();
    const variants = ['zebra', ' ZEBRA ', 'Zebra', 'zebra ', ' zebra'];
    topic.vocabulary.forEach(({ vocabularySense: s }, i) => {
      s.entry.id = 'same-entry';
      s.entryId = 'same-entry';
      s.entry.headword = variants[i];
    });
    const error = rejection(topic);
    expect(error.reasonCodes).toEqual(['NOT_ENOUGH_PLAYABLE_VOCABULARY']);
    expect(error.selection?.uniqueHeadwords).toBe(1);
    expect(error.selection?.rejections.map((r) => r.codes)).toEqual(
      Array.from({ length: 4 }, () => ['duplicateHeadword']),
    );
  });

  it.each([4, 5, 6])(
    'keeps the minimum-five rule, order and asset identity for %i reviewed words',
    (count) => {
      const topic = learningTopic();
      const extra = learningTopic().vocabulary[0];
      extra.vocabularySense.id = extra.vocabularySenseId = 'sixth-sense';
      extra.vocabularySense.entry.headword = 'suitcase';
      extra.displayOrder = 5;
      topic.vocabulary.push(extra);
      topic.vocabulary = topic.vocabulary.slice(0, count);
      if (count < 5) {
        expect(rejection(topic).reasonCodes).toEqual([
          'NOT_ENOUGH_PLAYABLE_VOCABULARY',
        ]);
      } else {
        const snapshot = contentSnapshot(topic, publication);
        expect(snapshot.items.map((i) => i.senseId)).toEqual(
          topic.vocabulary.map((l) => l.vocabularySenseId),
        );
        expect(snapshot.items.map((i) => i.imageUrl)).toEqual(
          topic.vocabulary.map((l) => l.vocabularySense.imageMedia!.publicUrl),
        );
        expect(contentSnapshot(topic, publication)).toEqual(snapshot);
      }
    },
  );

  it('applies the twenty-question limit after deduplication and selects a later valid fifth word', () => {
    const topic = learningTopic();
    topic.vocabulary = Array.from({ length: 25 }, (_, i) => {
      const link = learningTopic().vocabulary[0];
      link.vocabularySenseId = link.vocabularySense.id = `sense-${i}`;
      link.vocabularySense.entry.headword = i < 5 ? 'same word' : `word ${i}`;
      link.displayOrder = i;
      return link;
    });
    const selected = contentSnapshot(topic, publication).items;
    expect(selected).toHaveLength(MAX_QUESTIONS);
    expect(selected.map((i) => i.senseId)).toEqual(
      [0, ...Array.from({ length: 19 }, (_, i) => i + 5)].map(
        (i) => `sense-${i}`,
      ),
    );
  });

  it('keeps Unicode NFC case variants as one word and takes a valid later item after a media collision', () => {
    const topic = learningTopic();
    const variants = ['CAFÉ', ' café ', 'Café', 'café', ' CAFÉ '];
    topic.vocabulary.forEach(({ vocabularySense: s }, i) => {
      s.entry.headword = variants[i];
    });
    expect(rejection(topic).selection?.uniqueHeadwords).toBe(1);
    const valid = learningTopic();
    const sixth = learningTopic().vocabulary[0];
    sixth.displayOrder = 5;
    sixth.vocabularySenseId = sixth.vocabularySense.id = 'sixth-sense';
    sixth.vocabularySense.entry.headword = 'suitcase';
    valid.vocabulary[1].vocabularySense.imageMedia =
      valid.vocabulary[0].vocabularySense.imageMedia;
    valid.vocabulary.push(sixth);
    expect(
      contentSnapshot(valid, publication).items.map((i) => i.senseId),
    ).toEqual(['sense0', 'sense2', 'sense3', 'sense4', 'sixth-sense']);
  });

  it('bounds sanitized diagnostics even for more than fifty rejected links', () => {
    const topic = learningTopic();
    topic.vocabulary = Array.from({ length: 100 }, (_, i) => {
      const link = learningTopic().vocabulary[0];
      link.displayOrder = i;
      link.vocabularySense.id = link.vocabularySenseId = `sense-${i}`;
      return link;
    });
    const error = rejection(topic);
    expect(error.selection?.selected).toBe(1);
    expect(error.selection?.rejections).toHaveLength(50);
    expect(error.selection?.rejectionsTruncated).toBe(true);
  });
});
