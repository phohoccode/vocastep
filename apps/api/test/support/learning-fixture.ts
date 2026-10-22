import { randomBytes } from 'node:crypto';
import type { EditorialTopic } from '../../src/admin/publication.service';
import type { MediaAsset } from '../../src/generated/prisma/client';

export function learningTopic(): EditorialTopic {
  const now = new Date('2026-01-01T00:00:00Z');
  const asset = (type: 'IMAGE' | 'AUDIO'): MediaAsset => ({
    id: randomBytes(12).toString('hex'),
    type,
    enrichmentProvenance: null,
    status: 'APPROVED',
    publicUrl: `https://media.example.test/${randomBytes(12).toString('hex')}.${type === 'IMAGE' ? 'png' : 'mp3'}`,
    storageKey: 'private-key',
    storageProvider: null,
    storageScope: null,
    byteSize: null,
    sha256: null,
    mimeType: type === 'IMAGE' ? 'image/png' : 'audio/mpeg',
    altText: 'Exact lexical answer must never be copied into a game',
    locale: 'en-GB',
    accent: 'British English',
    source: 'Synthetic fixture',
    attribution: 'Synthetic fixture author',
    license: 'Test-only assertion',
    reviewedById: 'reviewer',
    reviewedAt: now,
    rejectionReason: null,
    createdAt: now,
    updatedAt: now,
  });
  return {
    id: 'topic',
    slug: 'sample-topic',
    title: 'Synthetic topic',
    description: 'Test-only learning topic.',
    cefrLevel: 'A1',
    status: 'PUBLISHED',
    displayOrder: 0,
    publishedAt: now,
    coverMediaId: null,
    coverMedia: null,
    createdAt: now,
    updatedAt: now,
    vocabulary: ['zebra', 'pencil', 'orange', 'window', 'ice cream'].map(
      (headword, i) => {
        const image = asset('IMAGE'),
          audio = asset('AUDIO');
        return {
          topicId: 'topic',
          vocabularySenseId: 'sense' + i,
          displayOrder: i,
          note: null,
          vocabularySense: {
            id: 'sense' + i,
            entryId: 'entry' + i,
            meaningVi: 'Synthetic meaning ' + i,
            definitionEn: null,
            partOfSpeech: null,
            exampleSentence: null,
            exampleTranslationVi: null,
            cefrLevel: 'A1',
            status: 'PUBLISHED',
            imageMediaId: image.id,
            imageMedia: image,
            createdAt: now,
            updatedAt: now,
            entry: {
              id: 'entry' + i,
              headword,
              normalizedHeadword: headword,
              syntheticOnly: false,
              status: 'PUBLISHED',
              ipa: null,
              pronunciationAudioId: audio.id,
              pronunciationAudio: audio,
              createdAt: now,
              updatedAt: now,
            },
          },
        };
      },
    ),
  };
}

/** Synthetic managed metadata; never uploads, approves or publishes real data. */
export function managedLearningTopic(
  gatewayBaseUrl = 'https://api.example.test/api/v1/media-assets',
): EditorialTopic {
  const topic = learningTopic();
  for (const { vocabularySense: sense } of topic.vocabulary) {
    for (const asset of [sense.imageMedia!, sense.entry.pronunciationAudio!]) {
      // Upload finalization explicitly reserves independent random 30-hex IDs;
      // the schema's CUID default is not used for managed assets.
      asset.id = randomBytes(15).toString('hex');
      asset.publicUrl = `${gatewayBaseUrl}/${asset.id}`;
      asset.storageProvider = 's3';
      asset.storageKey = `vocastep-media/verified/${randomBytes(32).toString('hex')}`;
      asset.storageScope = randomBytes(32).toString('hex');
      asset.sha256 = randomBytes(32).toString('hex');
      asset.byteSize = 128;
    }
    sense.imageMediaId = sense.imageMedia!.id;
    sense.entry.pronunciationAudioId = sense.entry.pronunciationAudio!.id;
  }
  return topic;
}

/** Recursive assertion helper shared by offline HTTP and real DB HTTP checks. */
export function assertNoAnswerMaterial(
  value: unknown,
  forbiddenText: readonly string[] = [],
): void {
  const visit = (item: unknown) => {
    if (Array.isArray(item)) {
      item.forEach(visit);
      return;
    }
    if (item && typeof item === 'object') {
      for (const [key, child] of Object.entries(item)) {
        if (
          /^(answerKey|expected|correctAnswer|acceptedAlternatives|isCorrect|senseId|storageKey|normalizedResponse|contentSnapshot)$/i.test(
            key,
          )
        )
          throw new Error('Private property leaked');
        visit(child);
      }
    }
    if (
      typeof item === 'string' &&
      forbiddenText.some((word) =>
        item.toLowerCase().includes(word.toLowerCase()),
      )
    )
      throw new Error('Lexical answer leaked');
  };
  visit(value);
}
