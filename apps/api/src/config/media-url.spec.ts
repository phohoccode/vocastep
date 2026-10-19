import { randomBytes } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { mediaSettings } from './media-settings';
import {
  browserMediaUrl,
  mediaGatewayBase,
  mediaGatewayUrl,
} from './media-url';
import { validateEnvironment } from './environment';
import {
  PublicationService,
  usablePublicUrl,
} from '../admin/publication.service';
import { approvedMedia } from '../content/content.service';
import { contentSnapshot } from '../learning/learning.engine';
import { managedLearningTopic } from '../../test/support/learning-fixture';
import type { Environment } from './environment';

const storage = () => ({
  MEDIA_STORAGE_PROVIDER: 's3',
  MEDIA_STORAGE_ENDPOINT: `https://${'a'.repeat(32)}.r2.cloudflarestorage.com`,
  MEDIA_STORAGE_REGION: 'auto',
  MEDIA_STORAGE_BUCKET: 'synthetic-test-bucket',
  MEDIA_STORAGE_ACCESS_KEY_ID: randomBytes(16).toString('hex'),
  MEDIA_STORAGE_SECRET_ACCESS_KEY: randomBytes(32).toString('hex'),
});
describe('development-only loopback media gateway', () => {
  it.each(['localhost', '127.0.0.1', '[::1]'])(
    'accepts the explicit %s gateway only in development',
    (host) => {
      const base = `http://${host}:3001/api/v1/media-assets`;
      expect(
        mediaSettings({
          ...storage(),
          NODE_ENV: 'development',
          MEDIA_PUBLIC_BASE_URL: base + '/',
        })?.publicBaseUrl,
      ).toBe(base);
      expect(mediaGatewayUrl(base + '/', 'a'.repeat(30), 'development')).toBe(
        `${base}/${'a'.repeat(30)}`,
      );
      for (const mode of ['test', 'production', 'staging'])
        expect(mediaGatewayBase(base, mode)).toBeNull();
      expect(() =>
        mediaSettings({
          ...storage(),
          NODE_ENV: 'production',
          MEDIA_PUBLIC_BASE_URL: base,
        }),
      ).toThrow('MEDIA_PUBLIC_BASE_URL');
    },
  );
  it('keeps remote storage and external media HTTPS-only, accepting independent custom HTTPS origins', () => {
    expect(
      mediaSettings({
        ...storage(),
        NODE_ENV: 'production',
        MEDIA_PUBLIC_BASE_URL: 'https://api.example.test/api/v1/media-assets',
      })?.endpoint,
    ).toMatch(/^https:/);
    expect(
      usablePublicUrl('https://custom.example.test/assets/opaque.png'),
    ).toBe(true);
    expect(
      usablePublicUrl(
        'http://localhost:3001/api/v1/media-assets/' + 'a'.repeat(30),
      ),
    ).toBe(false);
    expect(() =>
      mediaSettings({
        ...storage(),
        MEDIA_STORAGE_ENDPOINT: 'http://localhost:3001',
      }),
    ).toThrow('MEDIA_STORAGE_ENDPOINT');
    expect(mediaSettings(storage())?.publicBaseUrl).toBeUndefined();
  });
  it.each([
    '',
    'invalid',
    'http://localhost:3001/api/v1/media-assets?',
    'https://api.example.test/api/v1/media-assets#',
    'http://remote.example.test/api/v1/media-assets',
    'http://localhost.evil.test/api/v1/media-assets',
    'http://127.1/api/v1/media-assets',
    'http://2130706433/api/v1/media-assets',
    'http://%6cocalhost/api/v1/media-assets',
    'http://localhost:3001/api/v1/media-assets?secret=private',
    'http://user:private@localhost:3001/api/v1/media-assets',
    'https://api.example.test/api/v1/media-assets#private',
    'http://localhost:3001/api/v1/%6dedia-assets',
    'http://localhost:3001/api/v1/../v1/media-assets',
    'http://localhost:3001/api//v1/media-assets',
    'https://api.example.test/api/v1/media-assets//',
    'https://public.example.test',
    'http://localhost:3001/api/v1/media-assets/a',
  ])('rejects malformed/unintended base safely (%#)', (base) => {
    expect(mediaGatewayBase(base, 'development')).toBeNull();
    try {
      mediaSettings({
        ...storage(),
        NODE_ENV: 'development',
        MEDIA_PUBLIC_BASE_URL: base,
      });
      throw new Error('accepted bad config');
    } catch (error) {
      expect((error as Error).message).toContain('MEDIA_PUBLIC_BASE_URL');
      if (base) expect((error as Error).message).not.toContain(base);
      expect((error as Error).message).not.toContain('private');
    }
  });
  it('propagates dev mode through publication, catalogue and extensionless Learning while retaining approvals/MIME', () => {
    const base = 'http://localhost:3001/api/v1/media-assets';
    const env = validateEnvironment({
      ...storage(),
      NODE_ENV: 'development',
      MEDIA_PUBLIC_BASE_URL: base,
    });
    const publication = new PublicationService(
      new ConfigService<Environment, true>(env),
    );
    const topic = managedLearningTopic(base);
    const asset = topic.vocabulary[0].vocabularySense.imageMedia!;
    expect(publication.topicIssues(topic)).toEqual([]);
    expect(approvedMedia(asset, 'IMAGE', env)?.url).toBe(`${base}/${asset.id}`);
    expect(approvedMedia(asset, 'IMAGE')).toBeNull();
    expect(
      contentSnapshot(topic, publication, base, 'development').items,
    ).toHaveLength(5);
    expect(() =>
      contentSnapshot(topic, publication, base, 'production'),
    ).toThrow();
    expect(
      browserMediaUrl(
        `${base}/${asset.id}?signature=private`,
        'development',
        base,
      ),
    ).toBe(false);
    expect(mediaGatewayUrl(base, '../private', 'development')).toBeNull();
    expect(mediaGatewayUrl(base, '%2e%2e', 'development')).toBeNull();
    asset.mimeType = 'image/svg+xml';
    expect(() =>
      contentSnapshot(topic, publication, base, 'development'),
    ).toThrow();
    asset.status = 'DRAFT';
    expect(approvedMedia(asset, 'IMAGE', env)).toBeNull();
    expect(publication.topicIssues(topic).length).toBeGreaterThan(0);
  });
});
