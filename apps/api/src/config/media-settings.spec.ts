import { randomBytes } from 'node:crypto';
import { mediaSettings } from './media-settings';
const valid = () => ({
  MEDIA_STORAGE_PROVIDER: 's3',
  MEDIA_STORAGE_ENDPOINT: 'https://storage.example.invalid',
  MEDIA_STORAGE_BUCKET: 'fixture-bucket',
  MEDIA_STORAGE_REGION: 'auto',
  MEDIA_STORAGE_ACCESS_KEY_ID: randomBytes(16).toString('hex'),
  MEDIA_STORAGE_SECRET_ACCESS_KEY: randomBytes(32).toString('hex'),
});
describe('optional storage configuration', () => {
  it('is disabled by default and accepts R2 auto region with explicit config', () => {
    expect(mediaSettings({})).toBeUndefined();
    expect(
      mediaSettings({ MEDIA_STORAGE_PROVIDER: 'disabled' }),
    ).toBeUndefined();
    expect(mediaSettings(valid())).toMatchObject({
      region: 'auto',
      uploadSeconds: 300,
      imageBytes: 5242880,
      audioBytes: 26214400,
    });
  });
  it.each([
    ['MEDIA_STORAGE_PROVIDER', 'r2'],
    ['MEDIA_STORAGE_ENDPOINT', 'http://storage.example.invalid'],
    ['MEDIA_STORAGE_ENDPOINT', 'https://user:private@storage.example.invalid'],
    [
      'MEDIA_STORAGE_ENDPOINT',
      'https://storage.example.invalid?credential=private',
    ],
    ['MEDIA_STORAGE_SECRET_ACCESS_KEY', ''],
    ['MEDIA_STORAGE_REGION', '../auto'],
    ['MEDIA_STORAGE_BUCKET', '../bucket'],
    ['MEDIA_PUBLIC_BASE_URL', 'https://media.example.invalid#private'],
    ['MEDIA_UPLOAD_TTL_SECONDS', '901'],
    ['MEDIA_MAX_IMAGE_BYTES', '10485761'],
    ['MEDIA_MAX_AUDIO_BYTES', '52428801'],
  ])('rejects invalid %s without echoing values', (name, value) => {
    try {
      mediaSettings({ ...valid(), [name]: value });
      throw new Error('Expected failure');
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain(name);
      expect((error as Error).message).not.toContain(
        value.length > 12 ? value : 'private',
      );
    }
  });
});
