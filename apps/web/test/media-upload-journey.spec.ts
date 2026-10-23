import fs from 'node:fs';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';
import { test } from './browser-test';
import { auth, envelope, mediaFixture, mockAdmin } from './admin-fixtures';
import type { AdminMedia } from '../src/lib/admin-types';

const m4aPath = path.resolve(
  __dirname,
  '../../api/test/fixtures/media/tone-aac-lc.m4a',
);
const m4aBuffer = fs.existsSync(m4aPath)
  ? fs.readFileSync(m4aPath)
  : Buffer.alloc(1392);

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=',
  'base64',
);
const wav = Buffer.alloc(1644);
wav.write('RIFF');
wav.writeUInt32LE(1636, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24);
wav.writeUInt32LE(16000, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(1600, 40);
async function setup(
  page: Page,
  options: {
    failFinalize?: boolean;
    expired?: boolean;
    failPut?: boolean;
    replayStatus?: 'APPROVED' | 'ARCHIVED';
    finalizeGate?: Promise<void>;
  } = {},
) {
  await auth(page, 'ADMIN');
  const state = await mockAdmin(page);
  let creates = 0,
    puts = 0,
    finalizes = 0,
    cancels = 0;
  let declared: Record<string, unknown> = {};
  const uploaded = (): AdminMedia => ({
    ...mediaFixture(declared.type === 'AUDIO' ? 'AUDIO' : 'IMAGE'),
    id: 'uploaded-1',
    storageProvider: 's3',
    storageKey: `vocastep-media/verified/${'a'.repeat(64)}`,
    publicUrl: null,
    status: options.replayStatus ?? 'DRAFT',
    mimeType: String(declared.mimeType),
    altText: 'Synthetic upload preview',
  });
  await page.route('https://storage.example.invalid/**', (route) => {
    if (route.request().method() === 'PUT') {
      puts++;
      expect(route.request().headers().authorization).toBeUndefined();
      expect(route.request().headers().cookie).toBeUndefined();
      return route.fulfill({
        status: options.failPut && puts === 1 ? 503 : 200,
        headers: { 'Access-Control-Allow-Origin': '*' },
      });
    }
    return route.fulfill({
      status: 200,
      body:
        declared.type === 'AUDIO'
          ? String(declared.mimeType) === 'audio/mp4'
            ? m4aBuffer
            : wav
          : png,
      contentType:
        declared.type === 'AUDIO' ? String(declared.mimeType) : 'image/png',
      headers: { 'Access-Control-Allow-Origin': '*' },
    });
  });
  await page.route('**/api/v1/admin/media-uploads/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/limits'))
      return route.fulfill({
        json: envelope({
          imageBytes: 5242880,
          audioBytes: 26214400,
          imageTypes: ['image/png', 'image/jpeg', 'image/webp'],
          audioTypes: [
            'audio/mpeg',
            'audio/wav',
            'audio/ogg',
            'audio/mp4',
            'audio/x-m4a',
          ],
        }),
      });
    if (path.endsWith('/preview'))
      return route.fulfill({
        json: envelope({
          url: 'https://storage.example.invalid/private?signature=fixture',
        }),
      });
    if (path.endsWith('/cancel')) {
      cancels++;
      return route.fulfill({ status: 204 });
    }
    if (path.endsWith('/finalize')) {
      finalizes++;
      await options.finalizeGate;
      if (options.failFinalize && finalizes === 1)
        return route.fulfill({
          status: 503,
          json: {
            success: false,
            message: 'Media storage is temporarily unavailable.',
            error: { code: 'STORAGE_PROVIDER_FAILURE', details: [] },
          },
        });
      const m = uploaded();
      state.media = [m];
      return route.fulfill({ json: envelope(m) });
    }
    if (path.endsWith('/intents') && route.request().method() === 'POST') {
      creates++;
      declared = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({
        status: 201,
        json: envelope({
          id: 'intent-1',
          expiresAt: new Date(
            Date.now() + (options.expired ? -60000 : 300000),
          ).toISOString(),
          url: 'https://storage.example.invalid/pending?signature=fixture',
          headers: {
            'Content-Type': String(declared.mimeType),
            'x-amz-meta-sha256': String(declared.sha256),
          },
        }),
      });
    }
    return route.fulfill({ json: envelope([]) });
  });
  await page.goto('/admin/content/media');
  await page.getByRole('button', { name: 'Mở tải tệp' }).click();
  return {
    state,
    counts: () => ({ creates, puts, finalizes, cancels }),
    declared: () => declared,
  };
}
async function select(page: Page, type: 'IMAGE' | 'AUDIO' = 'IMAGE') {
  const form = page.getByRole('form', { name: 'Upload media', exact: true });
  await form.getByLabel('Tệp ảnh hoặc âm thanh').setInputFiles({
    name: type === 'IMAGE' ? 'fixture.png' : 'fixture.mp3',
    mimeType: type === 'IMAGE' ? 'image/png' : 'audio/mpeg',
    buffer: type === 'IMAGE' ? png : Buffer.from('ID3test-only-audio'),
  });
  await form
    .getByLabel('Nguồn', { exact: false })
    .fill('Synthetic test source');
  await form.getByLabel('Ghi công', { exact: false }).fill('Test author');
  await form
    .getByLabel('Giấy phép / quyền sử dụng', { exact: false })
    .fill('Test-only assertion');
  if (type === 'IMAGE')
    await form.getByLabel('Mô tả ảnh').fill('Synthetic upload preview');
  else {
    await form.getByLabel('Ngôn ngữ audio').fill('en-GB');
    await form.getByLabel('Giọng đọc audio').fill('Test voice');
  }
  return form;
}
for (const width of [375, 768, 1280])
  test(`image upload/private preview stays DRAFT at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const c = await setup(page);
    const form = await select(page);
    await form.getByRole('button', { name: 'Tải lên & xác minh' }).click();
    await expect(page.getByText(/Đã tải lên · DRAFT/)).toBeVisible();
    expect(c.counts()).toMatchObject({ creates: 1, puts: 1, finalizes: 1 });
    expect(c.declared().sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(c.declared()).not.toHaveProperty('storageKey');
    expect(c.declared()).not.toHaveProperty('status');
    const card = page
      .locator('article')
      .filter({ hasText: 'IMAGE · uploaded-1' });
    await expect(
      card.getByText('DRAFT · Bản nháp / chờ duyệt', { exact: true }),
    ).toBeVisible();
    await card
      .getByRole('button', { name: 'Tải bản xem trước riêng tư' })
      .click();
    await expect(card.getByRole('img')).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await expect(card.getByLabel('URL HTTPS công khai')).toHaveCount(0);
    expect(c.state.calls.some((call) => call.path.endsWith('/approve'))).toBe(
      false,
    );
    if (width === 1280) {
      let release = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(
        '**/api/v1/admin/media-assets/uploaded-1/approve',
        async (route) => {
          await gate;
          await route.fallback();
        },
      );
      const trigger = card.getByRole('button', {
        name: 'Duyệt media uploaded-1',
        exact: true,
      });
      await trigger.focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: 'Xác nhận' }).click();
      await expect(
        dialog.getByRole('button', { name: 'Đang xác nhận…' }),
      ).toBeDisabled();
      await expect(
        card.getByRole('button', {
          name: 'Duyệt media uploaded-1',
          exact: true,
          includeHidden: true,
        }),
      ).toBeDisabled();
      await expect(
        card.getByText('DRAFT · Bản nháp / chờ duyệt', { exact: true }),
      ).toBeVisible();
      await expect(
        card.getByText('APPROVED · Đã duyệt', { exact: true }),
      ).toHaveCount(0);
      release();
      await expect(
        card.getByText('APPROVED · Đã duyệt', { exact: true }),
      ).toBeVisible();
    }
  });
test('audio upload uses metadata and private playback', async ({ page }) => {
  const c = await setup(page);
  const form = await select(page, 'AUDIO');
  await form.getByRole('button', { name: 'Tải lên & xác minh' }).click();
  await expect(page.getByText(/Đã tải lên · DRAFT/)).toBeVisible();
  await page
    .getByRole('button', { name: 'Tải bản xem trước riêng tư' })
    .click();
  await expect(page.locator('audio')).toHaveAttribute(
    'src',
    /signature=fixture/,
  );
  await expect(page.locator('audio')).toHaveAttribute('controls', '');
  expect(c.declared()).toMatchObject({
    type: 'AUDIO',
    locale: 'en-GB',
    accent: 'Test voice',
  });
});
test('finalize retry reuses uploaded object and intent without duplicate PUT', async ({
  page,
}) => {
  const c = await setup(page, { failFinalize: true });
  const form = await select(page);
  await form.getByRole('button', { name: 'Tải lên & xác minh' }).click();
  await expect(
    page.getByText('Mã lỗi: STORAGE_PROVIDER_FAILURE'),
  ).toBeVisible();
  await expect(form.getByLabel('Nguồn', { exact: false })).toHaveValue(
    'Synthetic test source',
  );
  await expect(form.getByLabel('Tệp ảnh hoặc âm thanh')).toBeDisabled();
  await form.getByRole('button', { name: 'Thử lại an toàn' }).click();
  await expect(page.getByText(/Đã tải lên · DRAFT/)).toBeVisible();
  expect(c.counts()).toMatchObject({ creates: 1, puts: 1, finalizes: 2 });
});

test('upload waits for finalization with visible progress and disabled controls', async ({
  page,
}) => {
  let release = () => {};
  const finalizeGate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await setup(page, { finalizeGate });
  const form = await select(page);
  await form.getByRole('button', { name: 'Tải lên & xác minh' }).click();
  await expect(page.getByText('Đang xác minh tệp trên máy chủ…')).toBeVisible();
  await expect(
    page.getByRole('progressbar', { name: 'Tiến độ upload' }),
  ).toBeVisible();
  await expect(
    form.getByRole('button', { name: 'Tải lên & xác minh' }),
  ).toBeDisabled();
  await expect(
    form.getByRole('button', { name: 'Hủy phiên / chọn lại' }),
  ).toBeDisabled();
  await expect(page.getByText(/Đã tải lên · DRAFT/)).toHaveCount(0);
  release();
  await expect(page.getByText(/Đã tải lên · DRAFT/)).toBeVisible();
});

for (const replayStatus of ['APPROVED', 'ARCHIVED'] as const)
  test(`finalize replay displays server ${replayStatus} instead of claiming DRAFT`, async ({
    page,
  }) => {
    await setup(page, { replayStatus });
    const form = await select(page);
    await form.getByRole('button', { name: 'Tải lên & xác minh' }).click();
    await expect(
      page.getByText(
        `Đã khôi phục kết quả upload · ${replayStatus}. Trạng thái từ máy chủ; hãy kiểm tra thẻ media.`,
      ),
    ).toBeVisible();
    await expect(page.getByText(/Đã tải lên · DRAFT/)).toHaveCount(0);
  });
test('storage PUT failure can retry with identical signed headers', async ({
  page,
}) => {
  const c = await setup(page, { failPut: true });
  const form = await select(page);
  await form.getByRole('button', { name: 'Tải lên & xác minh' }).click();
  await expect(page.getByText('Mã lỗi: STORAGE_UPLOAD_FAILED')).toBeVisible();
  await form.getByRole('button', { name: 'Thử lại an toàn' }).click();
  await expect(page.getByText(/Đã tải lên · DRAFT/)).toBeVisible();
  expect(c.counts()).toMatchObject({ creates: 1, puts: 2, finalizes: 1 });
});
test('expired intent cannot PUT; cancellation enables selecting a new file', async ({
  page,
}) => {
  const c = await setup(page, { expired: true });
  const form = await select(page);
  await form.getByRole('button', { name: 'Tải lên & xác minh' }).click();
  await expect(
    page.getByText('Phiên upload đã hết hạn. Hủy phiên này rồi chọn lại tệp.'),
  ).toBeVisible();
  expect(c.counts()).toMatchObject({ puts: 0, finalizes: 0 });
  await form.getByRole('button', { name: 'Hủy phiên / chọn lại' }).click();
  await expect(form.getByLabel('Tệp ảnh hoặc âm thanh')).toBeEnabled();
  expect(c.counts().cancels).toBe(1);
});
test('invalid type, empty and oversized files are rejected before create', async ({
  page,
}) => {
  const c = await setup(page);
  const form = page.getByRole('form', { name: 'Upload media', exact: true });
  for (const file of [
    {
      name: 'fixture.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from('<svg/>'),
    },
    { name: 'empty.png', mimeType: 'image/png', buffer: Buffer.alloc(0) },
    { name: 'large.png', mimeType: 'image/png', buffer: Buffer.alloc(5242881) },
  ]) {
    await form.getByLabel('Tệp ảnh hoặc âm thanh').setInputFiles(file);
    await expect(
      page.getByText(
        'Tệp rỗng, không đúng loại hoặc vượt dung lượng cho phép.',
      ),
    ).toBeVisible();
    await expect(
      form.getByRole('button', { name: 'Tải lên & xác minh' }),
    ).toBeDisabled();
  }
  expect(c.counts().creates).toBe(0);
});

test('m4a audio upload creates signed PUT with audio/mp4, renders preview, and stays DRAFT', async ({
  page,
}) => {
  const c = await setup(page);
  const form = page.getByRole('form', { name: 'Upload media', exact: true });

  // Upload M4A audio file
  await form.getByLabel('Tệp ảnh hoặc âm thanh').setInputFiles({
    name: 'pronunciation.m4a',
    mimeType: 'audio/mp4',
    buffer: m4aBuffer,
  });

  // Verify file info row with M4A details
  await expect(page.getByText('pronunciation.m4a')).toBeVisible();

  // Verify in-browser audio preview is rendered with controls
  const audioPreview = form.locator('audio');
  await expect(audioPreview).toBeVisible();
  await expect(audioPreview).toHaveAttribute('controls', '');

  // Verify PlayPhrase recommendation appears when audio file is chosen
  const playphraseLink = page.getByRole('link', { name: 'PlayPhrase' });
  await expect(playphraseLink).toBeVisible();
  await expect(playphraseLink).toHaveAttribute(
    'href',
    'https://www.playphrase.me/',
  );
  await expect(playphraseLink).toHaveAttribute('target', '_blank');
  await expect(playphraseLink).toHaveAttribute('rel', 'noopener noreferrer');

  // Fill audio-specific metadata
  await form.getByLabel('Nguồn', { exact: false }).fill('Cambridge Dictionary');
  await form
    .getByLabel('Ghi công', { exact: false })
    .fill('Cambridge Voice Actor');
  await form
    .getByLabel('Giấy phép / quyền sử dụng', { exact: false })
    .fill('Educational Fair Use');

  // Submit upload
  await form.getByRole('button', { name: 'Tải lên & xác minh' }).click();
  await expect(page.getByText(/Đã tải lên · DRAFT/)).toBeVisible();

  // Assert API calls
  expect(c.counts()).toMatchObject({ creates: 1, puts: 1, finalizes: 1 });
  expect(c.declared()).toMatchObject({
    type: 'AUDIO',
    mimeType: 'audio/mp4',
    filename: 'pronunciation.m4a',
    source: 'Cambridge Dictionary',
    attribution: 'Cambridge Voice Actor',
    license: 'Educational Fair Use',
  });

  // Verify card on page remains DRAFT (not auto approved)
  const card = page
    .locator('article')
    .filter({ hasText: 'AUDIO · uploaded-1' });
  await expect(
    card.getByText('DRAFT · Bản nháp / chờ duyệt', { exact: true }),
  ).toBeVisible();
});

test('audio preview decode error shows fallback banner and recommends MP3/WAV', async ({
  page,
}) => {
  await setup(page);
  const form = page.getByRole('form', { name: 'Upload media', exact: true });

  await form.getByLabel('Tệp ảnh hoặc âm thanh').setInputFiles({
    name: 'corrupted-codec.m4a',
    mimeType: 'audio/mp4',
    buffer: Buffer.from('ftypM4A invalid-stream-bytes'),
  });

  // Dispatch error event on audio preview element to simulate decode failure
  await form.locator('audio').dispatchEvent('error');

  // Verify friendly banner appears without claiming upload failure or fake success
  await expect(
    page.getByText('Trình duyệt không phát được định dạng/codec này.'),
  ).toBeVisible();
  await expect(
    page.getByText(/chuyển đổi file sang định dạng MP3 \/ WAV/),
  ).toBeVisible();
});

test('playphrase guidance displays safe external link and does not make unauthorized network calls', async ({
  page,
}) => {
  let playphraseRequested = false;
  await page.route('https://www.playphrase.me/**', (route) => {
    playphraseRequested = true;
    return route.abort();
  });

  await setup(page);
  const form = page.getByRole('form', { name: 'Upload media', exact: true });

  await form.getByLabel('Tệp ảnh hoặc âm thanh').setInputFiles({
    name: 'tone.m4a',
    mimeType: 'audio/mp4',
    buffer: m4aBuffer,
  });

  const playphraseLink = page.getByRole('link', { name: 'PlayPhrase' });
  await expect(playphraseLink).toBeVisible();
  await expect(playphraseLink).toHaveAttribute(
    'href',
    'https://www.playphrase.me/',
  );

  // Assert NO network request is made to PlayPhrase simply by rendering the UI
  expect(playphraseRequested).toBe(false);
});
