import { randomBytes, randomInt } from 'node:crypto';
import { ConflictException, Logger } from '@nestjs/common';
import {
  LearningTopicNotReadyException,
  type LearningReadinessReason,
  type PlayableSelectionDiagnostics,
  type SelectionRejectionCode,
} from './learning-readiness.error';
import { LearningActivityType } from '../generated/prisma/enums';
import type { MediaAsset, Prisma } from '../generated/prisma/client';
import { browserMediaUrl, mediaGatewayBase } from '../config/media-url';
import { canonicalAudioTypes } from '../media/audio-formats';
import type {
  EditorialTopic,
  PublicationService,
} from '../admin/publication.service';

export const ACTIVITY_ORDER = Object.freeze([
  LearningActivityType.AUDIO_TO_WORD,
  LearningActivityType.WORD_TO_IMAGE,
  LearningActivityType.AUDIO_TO_IMAGE,
  LearningActivityType.FILL_IN,
  LearningActivityType.DICTATION,
]);
export const MAX_QUESTIONS = 20;
export const MAX_RESPONSES = 5;
export const opaqueId = () => randomBytes(12).toString('hex');
export const normalizeAnswer = (text: string) => text.trim().toLowerCase();
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === 'string';

export type ContentItem = {
  senseId: string;
  headword: string;
  meaningVi: string;
  imageUrl: string;
  audioUrl: string;
};
export type ContentSnapshot = {
  version: 1;
  topicId: string;
  slug: string;
  title: string;
  level: string;
  publishedAt: string;
  items: ContentItem[];
};
export type GameImage = { url: string; altText: string };
export type GamePrompt = {
  word?: string;
  audio?: { url: string };
  image?: GameImage;
  options?: GameOption[];
  mask?: string;
  answerMode?: 'WHOLE_WORD';
};
export type GameOption = { id: string; word?: string; image?: GameImage };
export type AnswerKey = {
  expected: string;
  headword: string;
  meaningVi: string;
};
export type GeneratedQuestion = {
  id: string;
  senseId: string;
  ordinal: number;
  prompt: GamePrompt;
  answerKey: AnswerKey;
};

export function json(value: unknown): Prisma.InputJsonValue {
  // JSON round trip produces only the supported persistence value domain; guards
  // below validate every snapshot/payload loaded back from the database.
  const result: unknown = JSON.parse(JSON.stringify(value));
  return result as Prisma.InputJsonValue;
}

export function readSnapshot(value: unknown): ContentSnapshot {
  if (
    !object(value) ||
    value.version !== 1 ||
    !['topicId', 'slug', 'title', 'level', 'publishedAt'].every((key) =>
      text(value[key]),
    ) ||
    !Array.isArray(value.items) ||
    value.items.length < 5 ||
    value.items.length > MAX_QUESTIONS ||
    !value.items.every(
      (item: unknown) =>
        object(item) &&
        ['senseId', 'headword', 'meaningVi', 'imageUrl', 'audioUrl'].every(
          (key) => text(item[key]),
        ),
    )
  )
    throw new ConflictException();
  return value as unknown as ContentSnapshot;
}

/** Game assets must not expose lexical answer material in their URL/path. */
export function safeGameUrl(
  value: string,
  answers: readonly string[],
  managed?: { asset: MediaAsset; gatewayBaseUrl: string; mode?: string },
): boolean {
  try {
    const url = new URL(value);
    if (!browserMediaUrl(value, managed?.mode, managed?.gatewayBaseUrl))
      return false;
    const asset = managed?.asset;
    const gateway = managed && new URL(managed.gatewayBaseUrl);
    const trustedManaged =
      asset &&
      gateway &&
      mediaGatewayBase(managed.gatewayBaseUrl, managed?.mode) &&
      !gateway.username &&
      !gateway.password &&
      !gateway.search &&
      !gateway.hash &&
      gateway.pathname.replace(/\/$/, '').endsWith('/api/v1/media-assets') &&
      value === `${gateway.href.replace(/\/$/, '')}/${asset.id}` &&
      /^[a-f0-9]{30}$/.test(asset.id) &&
      asset.publicUrl === value &&
      asset.storageProvider === 's3' &&
      /^vocastep-media\/verified\/[a-f0-9]{64}$/.test(asset.storageKey ?? '') &&
      /^[a-f0-9]{64}$/.test(asset.storageScope ?? '') &&
      /^[a-f0-9]{64}$/.test(asset.sha256 ?? '') &&
      Number.isSafeInteger(asset.byteSize) &&
      (asset.byteSize ?? 0) > 0 &&
      asset.status === 'APPROVED' &&
      asset.reviewedAt &&
      asset.reviewedById &&
      (asset.type === 'IMAGE'
        ? ['image/png', 'image/jpeg', 'image/webp']
        : canonicalAudioTypes
      ).includes(asset.mimeType ?? '');
    if (
      managed
        ? !trustedManaged
        : !/\/[a-f0-9-]{16,64}\.(?:png|jpe?g|webp|avif|gif|mp3|wav|ogg|m4a)$/i.test(
            url.pathname,
          )
    )
      return false;
    const decoded = decodeURIComponent(
      decodeURIComponent(url.hostname + url.pathname),
    ).toLowerCase();
    const words = decoded.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    return !answers.some((answer) => {
      const candidate = answer
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
      return (
        candidate &&
        (candidate.length >= 3
          ? words.includes(candidate)
          : ` ${words} `.includes(` ${candidate} `))
      );
    });
  } catch {
    return false;
  }
}

export function contentSnapshot(
  topic: EditorialTopic,
  publication: PublicationService,
  gatewayBaseUrl?: string,
  mode = 'production',
): ContentSnapshot {
  if (
    topic.status !== 'PUBLISHED' ||
    !topic.publishedAt ||
    topic.publishedAt > new Date()
  )
    throw new LearningTopicNotReadyException(['TOPIC_NOT_PUBLISHED']);
  const publicationIssues = publication.topicIssues(topic);
  const reasons: LearningReadinessReason[] = [];
  for (const issue of publicationIssues)
    for (const code of issue.codes) {
      if (code === 'minimumFiveSenses')
        reasons.push('NOT_ENOUGH_PLAYABLE_VOCABULARY');
      else if (code === 'levelMismatch' || code === 'invalidLevel')
        reasons.push('CONTENT_LEVEL_MISMATCH');
      else if (
        (code === 'mediaRequired' || code === 'reviewRequired') &&
        issue.field.includes('.image')
      )
        reasons.push('MISSING_APPROVED_IMAGES');
      else if (
        (code === 'mediaRequired' || code === 'reviewRequired') &&
        issue.field.includes('.audio')
      )
        reasons.push('MISSING_APPROVED_AUDIO');
      else if (
        issue.field.includes('.image') ||
        issue.field.includes('.audio') ||
        issue.field.startsWith('coverMedia')
      )
        reasons.push('MEDIA_NOT_READY');
      else reasons.push('CONTENT_QUALITY_REVIEW_REQUIRED');
    }
  if (
    topic.vocabulary.some(
      ({ vocabularySense: sense }) =>
        sense.status !== 'PUBLISHED' || sense.entry.status !== 'PUBLISHED',
    )
  )
    reasons.push('CONTENT_REVIEW_PENDING');
  if (reasons.length) throw new LearningTopicNotReadyException(reasons);
  const selected: ContentItem[] = [];
  const headwords = new Set<string>(),
    images = new Set<string>(),
    audios = new Set<string>();
  const rejections: PlayableSelectionDiagnostics['rejections'] = [];
  let rejected = 0;
  for (const [
    index,
    { vocabularySense: sense },
  ] of topic.vocabulary.entries()) {
    const imageUrl = sense.imageMedia?.publicUrl,
      audioUrl = sense.entry.pronunciationAudio?.publicUrl;
    if (!imageUrl || !audioUrl)
      throw new LearningTopicNotReadyException(['MEDIA_NOT_READY']);
    const headword = normalizeAnswer(sense.entry.headword);
    const codes: SelectionRejectionCode[] = [];
    if (headwords.has(headword)) codes.push('duplicateHeadword');
    if (images.has(imageUrl)) codes.push('sharedImage');
    if (audios.has(audioUrl)) codes.push('sharedAudio');
    if (codes.length) {
      rejected++;
      if (rejections.length < 50) rejections.push({ index, codes });
      continue;
    }
    headwords.add(headword);
    images.add(imageUrl);
    audios.add(audioUrl);
    selected.push({
      senseId: sense.id,
      headword: sense.entry.headword,
      meaningVi: sense.meaningVi,
      imageUrl,
      audioUrl,
    });
    if (selected.length === MAX_QUESTIONS) break;
  }

  if (selected.length < 5) {
    // Reached only after every linked row passed publication/status/media review.
    // Count the full candidate set independently of the greedy selected subset.
    const selection: PlayableSelectionDiagnostics = {
      linked: topic.vocabulary.length,
      eligibleStatus: topic.vocabulary.length,
      mediaApproved: topic.vocabulary.length,
      uniqueHeadwords: new Set(
        topic.vocabulary.map(({ vocabularySense: s }) =>
          normalizeAnswer(s.entry.headword),
        ),
      ).size,
      uniqueImages: new Set(
        topic.vocabulary.map(
          ({ vocabularySense: s }) => s.imageMedia!.publicUrl,
        ),
      ).size,
      uniqueAudio: new Set(
        topic.vocabulary.map(
          ({ vocabularySense: s }) => s.entry.pronunciationAudio!.publicUrl,
        ),
      ).size,
      selected: selected.length,
      required: 5,
      rejections,
      rejectionsTruncated: rejected > rejections.length,
    };
    const reasons: LearningReadinessReason[] = [
      'NOT_ENOUGH_PLAYABLE_VOCABULARY',
    ];
    if (
      selection.uniqueHeadwords >= 5 &&
      (selection.uniqueImages < 5 || selection.uniqueAudio < 5)
    )
      reasons.push('ACTIVITY_MEDIA_NOT_READY');
    new Logger('LearningSnapshot').debug(
      JSON.stringify({
        event: 'playable_selection_rejected',
        linked: selection.linked,
        eligibleStatus: selection.eligibleStatus,
        mediaApproved: selection.mediaApproved,
        uniqueHeadwords: selection.uniqueHeadwords,
        uniqueImages: selection.uniqueImages,
        uniqueAudio: selection.uniqueAudio,
        selected: selection.selected,
        required: selection.required,
        rejected,
        sampledRejectionCodes: [...new Set(rejections.flatMap((r) => r.codes))],
      }),
    );
    throw new LearningTopicNotReadyException(reasons, selection);
  }
  const answers = selected.flatMap((item) => [item.headword, item.meaningVi]);
  const stems = selected
    .flatMap((item) => [item.imageUrl, item.audioUrl])
    .map((url) => new URL(url).pathname.split('/').at(-1)?.split('.')[0]);
  if (new Set(stems).size !== stems.length)
    throw new LearningTopicNotReadyException(['ACTIVITY_MEDIA_NOT_READY']);
  // Per-answer directories and shared filename prefixes can reveal the hidden
  // audio/image pairing even when both final filenames look opaque.
  for (const kind of ['imageUrl', 'audioUrl'] as const) {
    const parents = selected.map((item) => {
      const url = new URL(item[kind]);
      return url.origin + url.pathname.slice(0, url.pathname.lastIndexOf('/'));
    });
    if (new Set(parents).size !== 1)
      throw new LearningTopicNotReadyException(['ACTIVITY_MEDIA_NOT_READY']);
  }
  if (new Set(stems.map((stem) => stem?.slice(0, 8))).size !== stems.length)
    throw new LearningTopicNotReadyException(['ACTIVITY_MEDIA_NOT_READY']);
  if (
    selected.some((item) => {
      const sense = topic.vocabulary.find(
        ({ vocabularySense }) => vocabularySense.id === item.senseId,
      )!.vocabularySense;
      return [sense.imageMedia!, sense.entry.pronunciationAudio!].some(
        (asset) =>
          (asset.storageProvider && !gatewayBaseUrl) ||
          !safeGameUrl(
            asset.publicUrl!,
            answers,
            asset.storageProvider && gatewayBaseUrl
              ? { asset, gatewayBaseUrl, mode }
              : undefined,
          ),
      );
    })
  )
    throw new LearningTopicNotReadyException(['ACTIVITY_MEDIA_NOT_READY']);
  return {
    version: 1,
    topicId: topic.id,
    slug: topic.slug,
    title: topic.title,
    level: topic.cefrLevel,
    publishedAt: topic.publishedAt.toISOString(),
    items: selected,
  };
}

/** The preflight is the same snapshot validator used by create/resume, never a second policy. */
export function learningReadiness(
  ...args: Parameters<typeof contentSnapshot>
): {
  learningReady: boolean;
  reasonCodes: LearningReadinessReason[];
} {
  try {
    contentSnapshot(...args);
    return { learningReady: true, reasonCodes: [] };
  } catch (error) {
    if (!(error instanceof LearningTopicNotReadyException)) throw error;
    return { learningReady: false, reasonCodes: error.reasonCodes };
  }
}

export function shuffle<T>(input: readonly T[], random = randomInt): T[] {
  const result = [...input];
  for (let i = result.length - 1; i > 0; i--) {
    const index = random(i + 1);
    [result[i], result[index]] = [result[index], result[i]];
  }
  return result;
}

export function generateQuestions(
  content: ContentSnapshot,
  activity: LearningActivityType,
) {
  const matching = ACTIVITY_ORDER.indexOf(activity) < 3;
  const targets = content.items.map((item) => ({ item, id: opaqueId() }));
  const options: GameOption[] = matching
    ? shuffle(targets).map(({ item, id }, index) =>
        activity === 'AUDIO_TO_WORD'
          ? { id, word: item.headword }
          : {
              id,
              image: {
                url: item.imageUrl,
                altText: `Hình lựa chọn ${index + 1}`,
              },
            },
      )
    : [];
  const questions: GeneratedQuestion[] = shuffle(targets).map(
    ({ item, id }, index) => {
      let prompt: GamePrompt;
      if (activity === 'WORD_TO_IMAGE')
        prompt = { word: item.headword, options };
      else if (activity === 'FILL_IN')
        prompt = {
          image: { url: item.imageUrl, altText: 'Hình minh họa cho câu hỏi' },
          mask: Array.from(item.headword)
            .map((char) => (/[\p{L}\p{N}]/u.test(char) ? '_' : char))
            .join(''),
          answerMode: 'WHOLE_WORD',
        };
      else if (activity === 'AUDIO_TO_WORD')
        prompt = { audio: { url: item.audioUrl }, options };
      else if (activity === 'AUDIO_TO_IMAGE')
        prompt = { audio: { url: item.audioUrl }, options };
      else prompt = { audio: { url: item.audioUrl } };
      return {
        id: opaqueId(),
        senseId: item.senseId,
        ordinal: index + 1,
        prompt,
        answerKey: {
          expected: matching ? id : normalizeAnswer(item.headword),
          headword: item.headword,
          meaningVi: item.meaningVi,
        },
      };
    },
  );
  return { options, questions };
}

export function readKey(value: unknown): AnswerKey {
  if (
    !object(value) ||
    !text(value.expected) ||
    !text(value.headword) ||
    !text(value.meaningVi)
  )
    throw new ConflictException();
  return {
    expected: value.expected,
    headword: value.headword,
    meaningVi: value.meaningVi,
  };
}

export function readOptions(value: unknown): GameOption[] {
  if (!Array.isArray(value) || value.length < 5 || value.length > MAX_QUESTIONS)
    throw new ConflictException();
  return value.map((item: unknown) => {
    if (!object(item) || !text(item.id)) throw new ConflictException();
    if (text(item.word)) return { id: item.id, word: item.word };
    if (object(item.image) && text(item.image.url) && text(item.image.altText))
      return {
        id: item.id,
        image: { url: item.image.url, altText: item.image.altText },
      };
    throw new ConflictException();
  });
}

/** Explicit projection: no arbitrary persisted/debug fields can leave the API. */
export function readPrompt(
  value: unknown,
  activity?: LearningActivityType,
): GamePrompt {
  if (!object(value)) throw new ConflictException();
  if (activity) {
    const audio = object(value.audio) && text(value.audio.url);
    const image = object(value.image) && text(value.image.url);
    const options = Array.isArray(value.options)
      ? readOptions(value.options)
      : [];
    const ids = new Set(options.map((option) => option.id));
    const wordOptions =
      options.length >= 5 && options.every((option) => text(option.word));
    const imageOptions =
      options.length >= 5 &&
      options.every(
        (option) => option.image !== undefined && option.word === undefined,
      );
    const valid =
      activity === 'AUDIO_TO_WORD'
        ? audio && wordOptions && value.word === undefined
        : activity === 'WORD_TO_IMAGE'
          ? text(value.word) && imageOptions && !audio
          : activity === 'AUDIO_TO_IMAGE'
            ? audio && imageOptions && value.word === undefined
            : activity === 'FILL_IN'
              ? image &&
                text(value.mask) &&
                value.answerMode === 'WHOLE_WORD' &&
                value.word === undefined &&
                !audio &&
                !options.length
              : audio && value.word === undefined && !image && !options.length;
    if (!valid || ids.size !== options.length) throw new ConflictException();
  }
  if (text(value.word) && Array.isArray(value.options))
    return { word: value.word, options: readOptions(value.options) };
  if (
    object(value.audio) &&
    text(value.audio.url) &&
    Array.isArray(value.options)
  )
    return {
      audio: { url: value.audio.url },
      options: readOptions(value.options),
    };
  if (object(value.audio) && text(value.audio.url))
    return { audio: { url: value.audio.url } };
  if (
    object(value.image) &&
    text(value.image.url) &&
    text(value.image.altText) &&
    text(value.mask) &&
    value.answerMode === 'WHOLE_WORD'
  )
    return {
      image: { url: value.image.url, altText: value.image.altText },
      mask: value.mask,
      answerMode: 'WHOLE_WORD',
    };
  throw new ConflictException();
}
