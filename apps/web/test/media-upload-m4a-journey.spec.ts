import fs from 'node:fs';
import path from 'node:path';
import { expect } from '@playwright/test';
import { test } from './browser-test';
import { auth, envelope, mockAdmin } from './admin-fixtures';
import type { AdminMedia } from '../src/lib/admin-types';

const artifactDir =
  'C:/Users/Pho/.gemini/antigravity-ide/brain/45b9a439-0fae-41ce-ba70-9d7ba630d4f2';

const m4aPath = path.resolve(
  __dirname,
  '../../api/test/fixtures/media/tone-aac-lc.m4a',
);
const m4aBuffer = fs.existsSync(m4aPath)
  ? fs.readFileSync(m4aPath)
  : Buffer.alloc(1392);

test.describe('Admin Media Picker — M4A Audio Upload & PlayPhrase E2E Journey', () => {
  test('Full Journey: M4A Audio Upload Tab, PlayPhrase Notice, Preview, Codec Fallback, and DRAFT State', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });

    // Ensure artifact directory exists
    if (!fs.existsSync(artifactDir)) {
      fs.mkdirSync(artifactDir, { recursive: true });
    }

    await auth(page, 'ADMIN');
    const state = await mockAdmin(page);

    let creates = 0,
      puts = 0,
      finalizes = 0;
    let declared: Record<string, unknown> = {};

    const uploaded = (): AdminMedia => ({
      id: 'uploaded-m4a-1',
      type: 'AUDIO',
      status: 'DRAFT',
      publicUrl: null,
      storageKey: `vocastep-media/verified/${'a'.repeat(64)}`,
      mimeType: 'audio/mp4',
      altText: String(declared.altText ?? 'Phát âm chuẩn từ accommodation'),
      locale: String(declared.locale ?? 'en-US'),
      accent: String(declared.accent ?? 'American'),
      source: String(declared.source ?? 'Cambridge Dictionary'),
      attribution: String(declared.attribution ?? 'Cambridge University Press'),
      license: String(declared.license ?? 'Educational Fair Use'),
      reviewedById: null,
      reviewedAt: null,
      rejectionReason: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    await page.route('https://storage.example.invalid/**', (route) => {
      if (route.request().method() === 'PUT') {
        puts++;
        expect(route.request().headers().authorization).toBeUndefined();
        return route.fulfill({
          status: 200,
          headers: { 'Access-Control-Allow-Origin': '*' },
        });
      }
      return route.fulfill({
        status: 200,
        body: m4aBuffer,
        contentType: 'audio/mp4',
        headers: { 'Access-Control-Allow-Origin': '*' },
      });
    });

    await page.route('**/api/v1/admin/media-uploads/**', async (route) => {
      const urlPath = new URL(route.request().url()).pathname;
      if (urlPath.endsWith('/limits')) {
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
      }
      if (urlPath.endsWith('/preview')) {
        return route.fulfill({
          json: envelope({
            url: 'https://storage.example.invalid/private?signature=fixture-m4a',
          }),
        });
      }
      if (urlPath.endsWith('/finalize')) {
        finalizes++;
        const m = uploaded();
        state.media = [m, ...state.media];
        return route.fulfill({ json: envelope(m) });
      }
      if (urlPath.endsWith('/intents') && route.request().method() === 'POST') {
        creates++;
        declared = route.request().postDataJSON() as Record<string, unknown>;
        return route.fulfill({
          status: 201,
          json: envelope({
            id: 'intent-m4a-1',
            expiresAt: new Date(Date.now() + 300000).toISOString(),
            url: 'https://storage.example.invalid/pending?signature=fixture-m4a',
            headers: {
              'Content-Type': String(declared.mimeType),
              'x-amz-meta-sha256': String(declared.sha256),
            },
          }),
        });
      }
      return route.fulfill({ json: envelope([]) });
    });

    // Track any network calls to PlayPhrase to assert zero automated traffic
    let playphraseContacted = false;
    await page.route('https://www.playphrase.me/**', (route) => {
      playphraseContacted = true;
      return route.abort();
    });

    // 1. Navigate to Entry Studio with headword "accommodation"
    state.entry.headword = 'accommodation';
    await page.goto('/admin/content/entries/entry-1');

    // 2. Open Audio Picker Modal
    const openPickerBtn = page.getByRole('button', {
      name: 'Chọn audio từ thư viện',
    });
    await openPickerBtn.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // 3. Switch to "Tải tệp mới lên" Tab
    const uploadTabBtn = dialog.getByRole('button', {
      name: 'Tải tệp mới lên',
    });
    await uploadTabBtn.click();

    // Verify format text in dialog header
    await expect(
      dialog.getByText('Định dạng: MP3, WAV, OGG, M4A'),
    ).toBeVisible();

    // Verify PlayPhrase reference suggestion card
    const playphraseRegion = dialog.getByRole('region', {
      name: 'Gợi ý tìm audio PlayPhrase',
    });
    await expect(playphraseRegion).toBeVisible();
    await expect(playphraseRegion).toContainText('Gợi ý tìm audio:');
    await expect(playphraseRegion).toContainText('PlayPhrase');
    await expect(playphraseRegion).toContainText('accommodation');
    await expect(playphraseRegion).toContainText(
      'Chỉ tải lên audio mà bạn có quyền sử dụng và phân phối lại',
    );

    // Verify PlayPhrase link properties
    const playphraseLink = playphraseRegion.getByRole('link', {
      name: 'PlayPhrase',
    });
    await expect(playphraseLink).toBeVisible();
    await expect(playphraseLink).toHaveAttribute(
      'href',
      'https://www.playphrase.me/',
    );
    await expect(playphraseLink).toHaveAttribute('target', '_blank');
    await expect(playphraseLink).toHaveAttribute('rel', 'noopener noreferrer');

    // Assert zero automatic network calls to PlayPhrase
    expect(playphraseContacted).toBe(false);

    // Verify dynamic format limits banner
    await expect(
      dialog.getByText('MP3, WAV, OGG, M4A (tối đa 25.0 MiB)'),
    ).toBeVisible();

    // Verify audio-tailored labels
    await expect(dialog.getByLabel('Nguồn audio *')).toBeVisible();
    await expect(dialog.getByLabel('Tác giả / Ghi công *')).toBeVisible();
    await expect(dialog.getByLabel('Giấy phép / quyền sử dụng *')).toBeVisible();
    await expect(dialog.getByLabel('Mô tả audio (tùy chọn)')).toBeVisible();
    await expect(dialog.getByLabel('Ngôn ngữ audio (tùy chọn)')).toBeVisible();
    await expect(dialog.getByLabel('Giọng đọc audio (tùy chọn)')).toBeVisible();

    // Capture Screenshot 1: M4A Audio Upload Tab with PlayPhrase card
    await page.screenshot({
      path: path.join(artifactDir, 'm4a_picker_upload_tab.png'),
      fullPage: false,
    });

    // 4. Select Real M4A Audio File
    const fileInput = dialog.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'tone-aac-lc.m4a',
      mimeType: 'audio/mp4',
      buffer: m4aBuffer,
    });

    // Verify selection display
    await expect(dialog.getByText('tone-aac-lc.m4a')).toBeVisible();
    await expect(dialog.getByText('audio/mp4')).toBeVisible();

    // Verify Audio Controls element is rendered
    const audioControls = dialog.locator('audio[controls]');
    await expect(audioControls).toBeVisible();

    // Capture Screenshot 2: M4A File Selected with Audio Player Preview
    await page.screenshot({
      path: path.join(artifactDir, 'm4a_file_selected_preview.png'),
      fullPage: false,
    });

    // 5. Test Audio Decode Error Fallback Banner
    await audioControls.dispatchEvent('error');
    const decodeErrorBanner = dialog.getByText(
      'Trình duyệt không phát được định dạng/codec này.',
    );
    await expect(decodeErrorBanner).toBeVisible();
    await expect(
      dialog.getByText(/chuyển đổi file sang định dạng MP3 \/ WAV tiêu chuẩn/),
    ).toBeVisible();

    // Capture Screenshot 3: Codec Decode Fallback Warning
    await page.screenshot({
      path: path.join(artifactDir, 'm4a_codec_fallback_warning.png'),
      fullPage: false,
    });

    // 6. Fill metadata and submit upload
    await dialog.getByLabel('Nguồn audio *').fill('Cambridge Dictionary');
    await dialog
      .getByLabel('Tác giả / Ghi công *')
      .fill('Cambridge University Press');
    await dialog
      .getByLabel('Giấy phép / quyền sử dụng *')
      .fill('Educational Fair Use');
    await dialog
      .getByLabel('Mô tả audio (tùy chọn)')
      .fill('Phát âm chuẩn từ accommodation');
    await dialog.getByLabel('Ngôn ngữ audio (tùy chọn)').fill('en-US');
    await dialog.getByLabel('Giọng đọc audio (tùy chọn)').fill('American');

    const submitBtn = dialog.getByRole('button', {
      name: 'Tải lên & xác minh',
    });
    await submitBtn.click();

    // 7. Verify Upload Succeeded, auto-switches to Library tab, and remains DRAFT
    await expect(dialog.getByText('Đang chọn:')).toBeVisible();
    await expect(
      dialog.getByText('Phát âm chuẩn từ accommodation').first(),
    ).toBeVisible();
    await expect(
      dialog.getByText('DRAFT', { exact: true }).first(),
    ).toBeVisible();

    expect(creates).toBe(1);
    expect(puts).toBe(1);
    expect(finalizes).toBe(1);
    expect(declared).toMatchObject({
      type: 'AUDIO',
      mimeType: 'audio/mp4',
      filename: 'tone-aac-lc.m4a',
      source: 'Cambridge Dictionary',
      attribution: 'Cambridge University Press',
      license: 'Educational Fair Use',
      altText: 'Phát âm chuẩn từ accommodation',
      locale: 'en-US',
      accent: 'American',
    });

    // Capture Screenshot 4: Successful Upload in Library Tab in DRAFT state
    await page.screenshot({
      path: path.join(artifactDir, 'm4a_upload_draft_persisted.png'),
      fullPage: false,
    });

    // 8. Attach to entry and verify entry form shows DRAFT status
    await dialog.getByRole('button', { name: 'Gắn audio vào từ' }).click();
    await expect(dialog).not.toBeVisible();

    // Verify attached in entry form with DRAFT status badge
    await expect(
      page.locator('span').filter({ hasText: 'DRAFT / Chờ duyệt' }),
    ).toBeVisible();
  });
});
