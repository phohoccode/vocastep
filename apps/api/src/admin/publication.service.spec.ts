import type { MediaAsset } from '../generated/prisma/client';
import { PublicationService, type EditorialTopic } from './publication.service';
import { canonicalHeadword } from './admin.service';

const now = new Date('2026-10-18T00:00:00Z');
function asset(type: 'IMAGE' | 'AUDIO'): MediaAsset {
  return {
    id: type.toLowerCase(),
    type,
    enrichmentProvenance: null,
    status: 'APPROVED',
    publicUrl: `https://media.example.test/fixture.${type === 'IMAGE' ? 'png' : 'mp3'}`,
    storageKey: null,
    storageProvider: null,
    storageScope: null,
    byteSize: null,
    sha256: null,
    mimeType: type === 'IMAGE' ? 'image/png' : 'audio/mpeg',
    altText: type === 'IMAGE' ? 'A distinct test object' : null,
    locale: type === 'AUDIO' ? 'en-GB' : null,
    accent: type === 'AUDIO' ? 'British English' : null,
    source: 'Synthetic test fixture',
    attribution: 'Synthetic test author',
    license: 'Test-only editorial assertion',
    reviewedAt: now,
    reviewedById: 'reviewer',
    rejectionReason: null,
    createdAt: now,
    updatedAt: now,
  };
}
function topic(): EditorialTopic {
  return {
    id: 'topic',
    slug: 'sample-topic',
    title: 'Sample topic',
    description: 'A meaningful learner-facing description.',
    cefrLevel: 'A1',
    displayOrder: 0,
    status: 'DRAFT',
    publishedAt: null,
    coverMediaId: null,
    coverMedia: null,
    createdAt: now,
    updatedAt: now,
    vocabulary: Array.from({ length: 5 }, (_, i) => ({
      topicId: 'topic',
      vocabularySenseId: 'sense' + i,
      displayOrder: i,
      note: null,
      vocabularySense: {
        id: 'sense' + i,
        entryId: 'entry' + i,
        meaningVi: 'nghĩa từ ' + i,
        definitionEn: null,
        partOfSpeech: null,
        exampleSentence: null,
        exampleTranslationVi: null,
        cefrLevel: 'A1',
        status: 'DRAFT',
        imageMediaId: 'image',
        imageMedia: asset('IMAGE'),
        createdAt: now,
        updatedAt: now,
        entry: {
          id: 'entry' + i,
          headword: 'word' + i,
          normalizedHeadword: 'word' + i,
          syntheticOnly: false,
          status: 'DRAFT',
          ipa: null,
          pronunciationAudioId: 'audio',
          pronunciationAudio: asset('AUDIO'),
          createdAt: now,
          updatedAt: now,
        },
      },
    })),
  };
}

describe('publication quality policy', () => {
  const service = new PublicationService();
  it('accepts five distinct matching-level senses with explicitly reviewed image/audio', () => {
    expect(service.topicIssues(topic())).toEqual([]);
  });
  it.each<[(t: EditorialTopic) => void, string]>([
    [
      (t) => {
        t.title = ' ';
      },
      'titleRequired',
    ],
    [
      (t) => {
        t.slug = 'INVALID_slug';
      },
      'slugRequired',
    ],
    [
      (t) => {
        t.description = ' ';
      },
      'descriptionRequired',
    ],
    [
      (t) => {
        t.vocabulary.pop();
      },
      'minimumFiveSenses',
    ],
    [
      (t) => {
        t.vocabulary[1].vocabularySense.id = t.vocabulary[0].vocabularySense.id;
      },
      'duplicateSense',
    ],
    [
      (t) => {
        t.vocabulary[1].displayOrder = 0;
      },
      'invalidOrder',
    ],
    [
      (t) => {
        t.vocabulary[0].displayOrder = -1;
      },
      'invalidOrder',
    ],
    [
      (t) => {
        t.vocabulary[0].vocabularySense.cefrLevel = 'B1';
      },
      'levelMismatch',
    ],
    [
      (t) => {
        t.vocabulary[0].vocabularySense.status = 'ARCHIVED';
      },
      'archivedContent',
    ],
    [
      (t) => {
        t.vocabulary[0].vocabularySense.entry.status = 'ARCHIVED';
      },
      'archivedContent',
    ],
    [
      (t) => {
        t.vocabulary[0].vocabularySense.meaningVi = ' ';
      },
      'meaningRequired',
    ],
    [
      (t) => {
        t.vocabulary[0].vocabularySense.entry.headword = ' ';
      },
      'headwordRequired',
    ],
    [
      (t) => {
        t.vocabulary[0].vocabularySense.imageMedia = null;
      },
      'mediaRequired',
    ],
    [
      (t) => {
        t.vocabulary[0].vocabularySense.entry.pronunciationAudio = null;
      },
      'mediaRequired',
    ],
    [
      (t) => {
        const m = t.vocabulary[0].vocabularySense.imageMedia;
        if (m) m.status = 'DRAFT';
      },
      'reviewRequired',
    ],
    [
      (t) => {
        const m = t.vocabulary[0].vocabularySense.entry.pronunciationAudio;
        if (m) m.reviewedById = null;
      },
      'reviewRequired',
    ],
    [
      (t) => {
        t.coverMediaId = 'unapproved';
        t.coverMedia = { ...asset('IMAGE'), status: 'DRAFT' };
      },
      'reviewRequired',
    ],
    [
      (t) => {
        t.coverMediaId = 'wrong-kind';
        t.coverMedia = asset('AUDIO');
      },
      'imageRequired',
    ],
  ])(
    'rejects incomplete content with actionable issues (%#)',
    (mutate, code) => {
      const value = topic();
      mutate(value);
      expect(service.topicIssues(value)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: expect.any(String) as unknown,
            codes: [code],
            messages: [expect.any(String)],
          }),
        ]),
      );
    },
  );
  it.each<[(m: MediaAsset) => void, string]>([
    [
      (m) => {
        m.publicUrl = null;
      },
      'publicUrlRequired',
    ],
    [
      (m) => {
        m.publicUrl = 'https://secret:credential@example.test/asset';
      },
      'publicUrlRequired',
    ],
    [
      (m) => {
        m.publicUrl = 'https://example.test/asset?token=secret';
      },
      'publicUrlRequired',
    ],
    [
      (m) => {
        m.publicUrl = 'http://example.test/asset';
      },
      'publicUrlRequired',
    ],
    [
      (m) => {
        m.altText = ' ';
      },
      'altTextRequired',
    ],
    [
      (m) => {
        m.license = null;
      },
      'metadataRequired',
    ],
    [
      (m) => {
        m.source = null;
      },
      'metadataRequired',
    ],
    [
      (m) => {
        m.attribution = null;
      },
      'metadataRequired',
    ],
    [
      (m) => {
        m.mimeType = 'audio/mpeg';
      },
      'imageMimeRequired',
    ],
    [
      (m) => {
        m.mimeType = 'image/';
      },
      'imageMimeRequired',
    ],
  ])(
    'requires honest usable metadata before approving images (%#)',
    (mutate, code) => {
      const m = asset('IMAGE');
      mutate(m);
      expect(service.mediaIssues(m).flatMap((e) => e.codes)).toContain(code);
    },
  );
  it.each(['locale', 'accent', 'mimeType'] as const)(
    'requires audio %s',
    (key) => {
      const m = asset('AUDIO');
      m[key] = null;
      expect(service.mediaIssues(m).length).toBeGreaterThan(0);
    },
  );
  it('normalizes lookup using NFC, trim and lowercase without losing displayed spelling', () => {
    expect(canonicalHeadword('  CAFÉ ')).toBe('café');
    expect(canonicalHeadword('cafe\u0301')).toBe('café');
    expect(canonicalHeadword('ice cream')).toBe('ice cream');
    expect(() => canonicalHeadword('\u0130'.repeat(255))).toThrow();
  });
});
