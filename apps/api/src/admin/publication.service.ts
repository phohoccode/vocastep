import { Injectable, Optional } from '@nestjs/common';
import {
  enrichmentRightsValid,
  enrichmentTargetValid,
  enrichmentTextValid,
  enrichmentStorageValid,
} from '../media-enrichment/media-rights';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../config/environment';
import { browserMediaUrl, mediaGatewayUrl } from '../config/media-url';
import type { Prisma, MediaAsset } from '../generated/prisma/client';
import type { FieldValidationError } from '../common/http/api-response';
import { issue } from './content-errors';
import { CEFR_LEVELS } from '../content/cefr.catalog';

export const editorialTopicInclude = {
  coverMedia: true,
  vocabulary: {
    orderBy: [
      { displayOrder: 'asc' as const },
      { vocabularySenseId: 'asc' as const },
    ],
    include: {
      vocabularySense: {
        include: {
          imageMedia: true,
          entry: { include: { pronunciationAudio: true } },
        },
      },
    },
  },
} satisfies Prisma.TopicInclude;
export type EditorialTopic = Prisma.TopicGetPayload<{
  include: typeof editorialTopicInclude;
}>;

export function usablePublicUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}
const meaningful = (value: string | null | undefined) => Boolean(value?.trim());

@Injectable()
export class PublicationService {
  constructor(
    @Optional() private readonly config?: ConfigService<Environment, true>,
  ) {}
  mediaIssues(
    media: MediaAsset,
    field = 'media',
    approvalRequired = false,
  ): FieldValidationError[] {
    const errors: FieldValidationError[] = [];
    if (
      !enrichmentStorageValid(media, this.config?.get('MEDIA', { infer: true }))
    )
      errors.push(
        issue(
          `${field}.storageScope`,
          'mediaStorageScopeMismatch',
          'Provider media must use the configured managed storage scope.',
        ),
      );
    if (!enrichmentRightsValid(media))
      errors.push(
        issue(
          `${field}.license`,
          'mediaRightsInvalid',
          'Provider media rights must remain verified and match the reviewed license.',
        ),
      );
    const add = (suffix: string, code: string, message: string) =>
      errors.push(issue(`${field}.${suffix}`, code, message));
    if (
      approvalRequired &&
      (media.status !== 'APPROVED' || !media.reviewedAt || !media.reviewedById)
    )
      add(
        'status',
        'reviewRequired',
        'An administrator must explicitly approve this asset.',
      );
    const mode = this.config?.get('NODE_ENV', { infer: true });
    const base = this.config?.get('MEDIA', { infer: true })?.publicBaseUrl;
    if (
      !browserMediaUrl(
        media.publicUrl,
        mode,
        media.storageProvider === 's3' &&
          media.publicUrl === mediaGatewayUrl(base, media.id, mode)
          ? base
          : undefined,
      )
    )
      add(
        'publicUrl',
        'publicUrlRequired',
        'Provide an HTTPS media URL or the configured development loopback gateway, without credentials, query or fragment.',
      );
    for (const key of ['source', 'attribution', 'license'] as const)
      if (!meaningful(media[key]))
        add(
          key,
          'metadataRequired',
          `Provide ${key} metadata for editorial review.`,
        );
    if (media.type === 'IMAGE') {
      if (!meaningful(media.altText))
        add('altText', 'altTextRequired', 'Provide meaningful image alt text.');
      if (
        !media.mimeType ||
        !/^image\/[a-z0-9][a-z0-9!#$&^_.+-]*$/i.test(media.mimeType)
      )
        add('mimeType', 'imageMimeRequired', 'Provide an image MIME type.');
    } else {
      if (
        !media.mimeType ||
        !/^audio\/[a-z0-9][a-z0-9!#$&^_.+-]*$/i.test(media.mimeType)
      )
        add('mimeType', 'audioMimeRequired', 'Provide an audio MIME type.');
      if (
        !media.locale ||
        !/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(media.locale)
      )
        add(
          'locale',
          'localeRequired',
          'Provide a valid audio locale such as en-GB.',
        );
      if (!meaningful(media.accent))
        add('accent', 'accentRequired', 'Provide an audio accent description.');
    }
    return errors;
  }

  topicIssues(topic: EditorialTopic): FieldValidationError[] {
    const errors: FieldValidationError[] = [];
    const add = (field: string, code: string, message: string) =>
      errors.push(issue(field, code, message));
    if (!CEFR_LEVELS.some((level) => level.code === topic.cefrLevel))
      add(
        'cefrLevel',
        'invalidLevel',
        'Choose a supported product target level.',
      );
    if (!topic.title.trim()) add('title', 'titleRequired', 'Provide a title.');
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(topic.slug))
      add('slug', 'slugRequired', 'Provide a normalized lowercase slug.');
    if (!topic.description?.trim())
      add(
        'description',
        'descriptionRequired',
        'Provide a meaningful learner-facing description.',
      );
    if (topic.vocabulary.length < 5)
      add(
        'vocabulary',
        'minimumFiveSenses',
        'Attach at least five distinct vocabulary senses before publishing.',
      );
    const senses = new Set<string>(),
      orders = new Set<number>();
    for (const [i, link] of topic.vocabulary.entries()) {
      const field = `vocabulary.${i}`;
      const sense = link.vocabularySense;
      if (sense.entry.syntheticOnly)
        add(
          field,
          'syntheticContent',
          'Synthetic test content cannot be published.',
        );
      if (senses.has(sense.id))
        add(field, 'duplicateSense', 'Each sense may be attached only once.');
      senses.add(sense.id);
      if (
        !Number.isInteger(link.displayOrder) ||
        link.displayOrder < 0 ||
        orders.has(link.displayOrder)
      )
        add(
          `${field}.displayOrder`,
          'invalidOrder',
          'Use distinct nonnegative display orders.',
        );
      orders.add(link.displayOrder);
      if (sense.cefrLevel !== topic.cefrLevel)
        add(
          `${field}.cefrLevel`,
          'levelMismatch',
          'Sense level must match the topic level.',
        );
      if (sense.status === 'ARCHIVED' || sense.entry.status === 'ARCHIVED')
        add(
          field,
          'archivedContent',
          'Restore or replace archived content before publishing.',
        );
      if (!sense.meaningVi.trim())
        add(
          `${field}.meaningVi`,
          'meaningRequired',
          'Provide a Vietnamese meaning.',
        );
      if (!sense.entry.headword.trim())
        add(
          `${field}.headword`,
          'headwordRequired',
          'Provide a valid written headword or phrase.',
        );
      for (const [key, asset, kind] of [
        ['image', sense.imageMedia, 'IMAGE'],
        ['audio', sense.entry.pronunciationAudio, 'AUDIO'],
      ] as const) {
        if (!asset || asset.type !== kind)
          add(
            `${field}.${key}`,
            'mediaRequired',
            `Attach a usable approved ${key} asset.`,
          );
        else {
          errors.push(...this.mediaIssues(asset, `${field}.${key}`, true));
          if (
            !enrichmentTargetValid(
              asset,
              kind === 'IMAGE' ? sense.id : sense.entry.id,
            ) ||
            (kind === 'AUDIO' &&
              !enrichmentTextValid(asset, sense.entry.headword))
          )
            add(
              `${field}.${key}`,
              'mediaTargetMismatch',
              'Generated media must match its intended sense or current headword.',
            );
        }
      }
    }
    if (topic.coverMediaId) {
      if (!topic.coverMedia || topic.coverMedia.type !== 'IMAGE')
        add(
          'coverMedia',
          'imageRequired',
          'Cover must reference an approved image.',
        );
      else
        errors.push(...this.mediaIssues(topic.coverMedia, 'coverMedia', true));
    }
    return errors.slice(0, 50);
  }
}
