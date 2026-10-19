import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../config/environment';
import { browserMediaUrl, mediaGatewayUrl } from '../config/media-url';
import type { CefrLevel } from '../generated/prisma/enums';
import { ResponsePayload } from '../common/http/api-response';
import { levelMetadata } from './cefr.catalog';
import {
  ContentRepository,
  type TopicRecord,
  type MediaRecord,
} from './content.repository';
import type { PaginationDto, TopicQueryDto } from './content.dto';

export function requireMatchingLevel(topic: CefrLevel, sense: CefrLevel): void {
  if (topic !== sense) throw new BadRequestException();
}
export function approvedMedia(
  media: MediaRecord | null,
  expected: 'IMAGE' | 'AUDIO',
  config?: Pick<Environment, 'NODE_ENV' | 'MEDIA'>,
) {
  if (
    !media ||
    media.type !== expected ||
    media.status !== 'APPROVED' ||
    !media.publicUrl ||
    (expected === 'IMAGE' && !media.altText?.trim())
  )
    return null;
  const gateway =
    media.storageProvider === 's3' &&
    media.publicUrl ===
      mediaGatewayUrl(config?.MEDIA?.publicBaseUrl, media.id, config?.NODE_ENV)
      ? config?.MEDIA?.publicBaseUrl
      : undefined;
  if (!browserMediaUrl(media.publicUrl, config?.NODE_ENV, gateway)) return null;
  return {
    type: media.type,
    url: media.publicUrl,
    mimeType: media.mimeType,
    altText: media.altText,
    locale: media.locale,
    accent: media.accent,
    source: media.source,
    attribution: media.attribution,
    license: media.license,
  };
}
const metadata = (query: PaginationDto, total: number) => ({
  page: query.page,
  limit: query.limit,
  total,
  totalPages: Math.ceil(total / query.limit),
});
const publicTopic = (
  topic: TopicRecord,
  config?: Pick<Environment, 'NODE_ENV' | 'MEDIA'>,
) => ({
  id: topic.id,
  slug: topic.slug,
  title: topic.title,
  description: topic.description,
  level: levelMetadata(topic.cefrLevel),
  publishedAt: topic.publishedAt,
  cover: approvedMedia(topic.coverMedia, 'IMAGE', config),
});

@Injectable()
export class ContentService {
  constructor(
    private readonly repository: ContentRepository,
    @Optional() private readonly config?: ConfigService<Environment, true>,
  ) {}

  private mediaConfig(): Pick<Environment, 'NODE_ENV' | 'MEDIA'> | undefined {
    if (!this.config) return undefined;
    return {
      NODE_ENV: this.config.get('NODE_ENV', { infer: true }),
      MEDIA: this.config.get('MEDIA', { infer: true }),
    };
  }

  async list(query: TopicQueryDto) {
    const result = await this.repository.list(query);
    return new ResponsePayload(
      result.topics.map((topic) => publicTopic(topic, this.mediaConfig())),
      metadata(query, result.total),
    );
  }

  private async published(slug: string): Promise<TopicRecord> {
    const topic = await this.repository.detail(slug);
    if (!topic) throw new NotFoundException();
    return topic;
  }

  async detail(slug: string) {
    const topic = await this.published(slug);
    return {
      ...publicTopic(topic, this.mediaConfig()),
      vocabularyCount: await this.repository.countVocabulary(
        topic.id,
        topic.cefrLevel,
      ),
    };
  }

  async preview(slug: string, query: PaginationDto) {
    const topic = await this.published(slug);
    const result = await this.repository.preview(
      topic.id,
      topic.cefrLevel,
      query,
    );
    const records = result.records.map(
      ({ vocabularySense: sense, displayOrder, note }) => {
        requireMatchingLevel(topic.cefrLevel, sense.cefrLevel);
        return {
          senseId: sense.id,
          headword: sense.entry.headword,
          meaningVi: sense.meaningVi,
          definitionEn: sense.definitionEn,
          partOfSpeech: sense.partOfSpeech,
          exampleSentence: sense.exampleSentence,
          exampleTranslationVi: sense.exampleTranslationVi,
          ipa: sense.entry.ipa,
          topicLevel: levelMetadata(topic.cefrLevel),
          senseLevel: levelMetadata(sense.cefrLevel),
          displayOrder,
          note,
          image: approvedMedia(sense.imageMedia, 'IMAGE', this.mediaConfig()),
          audio: approvedMedia(
            sense.entry.pronunciationAudio,
            'AUDIO',
            this.mediaConfig(),
          ),
        };
      },
    );
    return new ResponsePayload(records, metadata(query, result.total));
  }
}
