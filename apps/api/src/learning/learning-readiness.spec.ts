import { ServiceUnavailableException } from '@nestjs/common';
import {
  PublicationService,
  type EditorialTopic,
} from '../admin/publication.service';
import { contentSnapshot, learningReadiness } from './learning.engine';
import {
  LearningTopicNotReadyException,
  type LearningReadinessReason,
} from './learning-readiness.error';
import { learningTopic } from '../../test/support/learning-fixture';

const cases: [
  string,
  LearningReadinessReason,
  (topic: EditorialTopic) => void,
][] = [
  [
    'four senses',
    'NOT_ENOUGH_PLAYABLE_VOCABULARY',
    (t) => {
      t.vocabulary.pop();
    },
  ],
  [
    'missing image',
    'MISSING_APPROVED_IMAGES',
    (t) => {
      t.vocabulary[0].vocabularySense.imageMedia = null;
    },
  ],
  [
    'draft image',
    'MISSING_APPROVED_IMAGES',
    (t) => {
      t.vocabulary[0].vocabularySense.imageMedia!.status = 'DRAFT';
    },
  ],
  [
    'missing audio',
    'MISSING_APPROVED_AUDIO',
    (t) => {
      t.vocabulary[0].vocabularySense.entry.pronunciationAudio = null;
    },
  ],
  [
    'draft audio',
    'MISSING_APPROVED_AUDIO',
    (t) => {
      t.vocabulary[0].vocabularySense.entry.pronunciationAudio!.status =
        'DRAFT';
    },
  ],
  [
    'draft sense',
    'CONTENT_REVIEW_PENDING',
    (t) => {
      t.vocabulary[0].vocabularySense.status = 'DRAFT';
    },
  ],
  [
    'draft entry',
    'CONTENT_REVIEW_PENDING',
    (t) => {
      t.vocabulary[0].vocabularySense.entry.status = 'DRAFT';
    },
  ],
  [
    'level mismatch',
    'CONTENT_LEVEL_MISMATCH',
    (t) => {
      t.vocabulary[0].vocabularySense.cefrLevel = 'B1';
    },
  ],
  [
    'approved image without URL',
    'MEDIA_NOT_READY',
    (t) => {
      t.vocabulary[0].vocabularySense.imageMedia!.publicUrl = null;
    },
  ],
  [
    'invalid provider rights',
    'MEDIA_NOT_READY',
    (t) => {
      t.vocabulary[0].vocabularySense.imageMedia!.enrichmentProvenance = {
        rightsVerified: false,
      };
    },
  ],
  [
    'lexical media URL',
    'ACTIVITY_MEDIA_NOT_READY',
    (t) => {
      t.vocabulary[0].vocabularySense.imageMedia!.publicUrl =
        'https://media.example.test/zebra.png';
    },
  ],
  [
    'duplicate headwords',
    'NOT_ENOUGH_PLAYABLE_VOCABULARY',
    (t) => {
      t.vocabulary[1].vocabularySense.entry.headword =
        t.vocabulary[0].vocabularySense.entry.headword;
    },
  ],
  [
    'duplicate images',
    'NOT_ENOUGH_PLAYABLE_VOCABULARY',
    (t) => {
      t.vocabulary[1].vocabularySense.imageMedia!.publicUrl =
        t.vocabulary[0].vocabularySense.imageMedia!.publicUrl;
    },
  ],
  [
    'unreviewed description',
    'CONTENT_QUALITY_REVIEW_REQUIRED',
    (t) => {
      t.description = '';
    },
  ],
  [
    'unpublished topic domain call',
    'TOPIC_NOT_PUBLISHED',
    (t) => {
      t.status = 'DRAFT';
    },
  ],
];
describe('07L one snapshot validator and safe readiness reasons', () => {
  it.each(cases)(
    'explains %s without leaking editorial data',
    (_label, reason, mutate) => {
      const topic = learningTopic();
      mutate(topic);
      const publication = new PublicationService();
      expect(learningReadiness(topic, publication).reasonCodes).toContain(
        reason,
      );
      try {
        contentSnapshot(topic, publication);
        throw new Error('Expected rejection');
      } catch (error) {
        expect(error).toBeInstanceOf(LearningTopicNotReadyException);
        if (!(error instanceof LearningTopicNotReadyException)) throw error;
        expect(error.getStatus()).toBe(422);
        expect(error.reasonCodes).toContain(reason);
        const serialized = JSON.stringify(error.details);
        for (const secret of [
          topic.slug,
          'http',
          'sense0',
          'storageKey',
          'sha256',
          'enrichmentProvenance',
          'reviewer',
        ])
          expect(serialized.includes(secret)).toBe(false);
        expect(
          error.details.every(
            (d) =>
              d.field === 'topic' &&
              d.codes.length === 1 &&
              d.messages.length === 1,
          ),
        ).toBe(true);
      }
    },
  );
  it('reports ready for valid published content and does not mutate it', () => {
    const topic = learningTopic(),
      before = JSON.stringify(topic);
    expect(learningReadiness(topic, new PublicationService())).toEqual({
      learningReady: true,
      reasonCodes: [],
    });
    expect(contentSnapshot(topic, new PublicationService()).items).toHaveLength(
      5,
    );
    expect(JSON.stringify(topic)).toBe(before);
  });
  it('does not convert a service/config failure into content-not-ready', () => {
    const publication = new PublicationService();
    jest.spyOn(publication, 'topicIssues').mockImplementation(() => {
      throw new ServiceUnavailableException();
    });
    expect(() => learningReadiness(learningTopic(), publication)).toThrow(
      ServiceUnavailableException,
    );
  });
});
