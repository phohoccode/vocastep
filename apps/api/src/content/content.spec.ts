import { BadRequestException } from '@nestjs/common';
import { CEFR_LEVELS } from './cefr.catalog';
import { approvedMedia, requireMatchingLevel } from './content.service';
import type { MediaRecord } from './content.repository';

const image: MediaRecord = {
  id: 'a'.repeat(30),
  storageProvider: null,
  type: 'IMAGE',
  status: 'APPROVED',
  publicUrl: 'https://media.example.test/apple.png',
  mimeType: 'image/png',
  altText: 'An apple',
  locale: null,
  accent: null,
  source: null,
  attribution: null,
  license: null,
};
describe('content policies', () => {
  it('defines exactly seven ordered target bands and labels', () => {
    expect(CEFR_LEVELS.map(({ code }) => code)).toEqual([
      'PRE_A1',
      'A1',
      'A2',
      'B1',
      'B2',
      'C1',
      'C2',
    ]);
    expect(CEFR_LEVELS.map(({ label }) => label)).toEqual([
      'Pre-A1',
      'A1',
      'A2',
      'B1',
      'B2',
      'C1',
      'C2',
    ]);
    expect(CEFR_LEVELS.map(({ sortOrder }) => sortOrder)).toEqual([
      0, 1, 2, 3, 4, 5, 6,
    ]);
    expect(CEFR_LEVELS.every(({ description }) => description.length > 0)).toBe(
      true,
    );
  });
  it('requires exact topic/sense levels', () => {
    expect(() => requireMatchingLevel('A1', 'A1')).not.toThrow();
    expect(() => requireMatchingLevel('A1', 'B1')).toThrow(BadRequestException);
  });
  it.each([
    null,
    { ...image, status: 'DRAFT' as const },
    { ...image, status: 'ARCHIVED' as const },
    { ...image, altText: '' },
    { ...image, publicUrl: null },
    { ...image, type: 'AUDIO' as const },
    { ...image, publicUrl: 'http://example.test/a' },
    { ...image, publicUrl: 'https://user:secret@example.test/a' },
    { ...image, publicUrl: 'https://example.test/a?token=secret' },
    { ...image, publicUrl: 'javascript:alert(1)' },
  ])('hides absent/unreviewed/unsafe image metadata (%#)', (media) => {
    expect(approvedMedia(media, 'IMAGE')).toBeNull();
  });
  it('projects approved public media without internal fields', () => {
    const result = approvedMedia(image, 'IMAGE');
    expect(result?.url).toBe(image.publicUrl);
    expect(result).not.toHaveProperty('storageKey');
    expect(result).not.toHaveProperty('status');
  });
});
