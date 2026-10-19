import { expect, test } from '@playwright/test';
import { browserMediaUrl } from '../src/lib/media-url';

for (const host of ['localhost', '127.0.0.1', '[::1]']) {
  test(`HTTP media requires dev and the configured ${host} API gateway`, () => {
    const api = `http://${host}:3001/api/v1`;
    const url = `${api}/media-assets/${'a'.repeat(30)}`;
    expect(browserMediaUrl(url, 'development', api)).toBe(url);
    expect(browserMediaUrl(url, 'production', api)).toBeNull();
    expect(browserMediaUrl(url, 'test', api)).toBeNull();
    expect(
      browserMediaUrl(url, 'development', 'http://localhost:4001/api/v1'),
    ).toBeNull();
  });
}
test('remote/custom HTTPS media stays allowed while remote HTTP and malformed gateway paths fail', () => {
  expect(
    browserMediaUrl('https://custom.example.test/opaque.png', 'production'),
  ).toBeTruthy();
  const api = 'http://localhost:3001/api/v1';
  for (const suffix of ['?', '#']) {
    expect(
      browserMediaUrl(`https://custom.example.test/opaque.png${suffix}`),
    ).toBeNull();
    expect(
      browserMediaUrl(
        `${api}/media-assets/${'a'.repeat(30)}`,
        'development',
        `${api}${suffix}`,
      ),
    ).toBeNull();
  }
  for (const url of [
    `http://evil.example.test/api/v1/media-assets/${'a'.repeat(30)}`,
    `${api}/media-assets/${'a'.repeat(30)}?secret=private`,
    `${api}/media-assets/${'a'.repeat(30)}#private`,
    `${api}/media-assets/%61${'a'.repeat(29)}`,
    `${api}/media-assets/../media-assets/${'a'.repeat(30)}`,
    `http://user:private@localhost:3001/api/v1/media-assets/${'a'.repeat(30)}`,
  ])
    expect(browserMediaUrl(url, 'development', api)).toBeNull();
});
