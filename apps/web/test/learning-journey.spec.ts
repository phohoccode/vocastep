import { expect, type Page } from '@playwright/test';
import { test } from './browser-test';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { attemptFixture, sessionFixture } from './learning-fixtures';
import { LEARNING_ACTIVITY_ORDER } from '../src/lib/types';

const success = (data: unknown) => ({
  success: true,
  message: 'Test fixture',
  data,
});
const levels = ['PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map(
  (code, sortOrder) => ({
    code,
    label: code,
    sortOrder,
    description: 'Synthetic target level',
  }),
);
const topic = {
  id: 'topic',
  slug: 'sample-topic',
  title: 'Synthetic topic',
  description: 'Isolated browser fixture only.',
  level: levels[1],
  publishedAt: '2026-01-01T00:00:00.000Z',
  cover: null,
  vocabularyCount: 5,
};

async function catalogue(page: Page) {
  await page.route('**/api/v1/cefr-levels', (route) =>
    route.fulfill({ json: success(levels) }),
  );
  await page.route('**/api/v1/topics?*', (route) =>
    route.fulfill({
      json: {
        ...success([topic]),
        meta: { page: 1, limit: 12, total: 1, totalPages: 1 },
      },
    }),
  );
  await page.route('**/api/v1/topics/sample-topic', (route) =>
    route.fulfill({ json: success(topic) }),
  );
  await page.route(
    '**/api/v1/topics/sample-topic/vocabulary-preview*',
    (route) =>
      route.fulfill({
        json: {
          ...success([]),
          meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
        },
      }),
  );
  // Test-only neutral images. No licence/production media is claimed or fetched.
  await page.route('https://media.example.test/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="100"><rect width="180" height="100" fill="#eff6ff"/><circle cx="90" cy="50" r="32" fill="#fbbf24"/></svg>',
    }),
  );
}

// A short PCM tone is test media, not a pronunciation or a production asset.
function audioFixture() {
  const samples = 8000;
  const body = Buffer.alloc(44 + samples * 2);
  body.write('RIFF', 0);
  body.writeUInt32LE(body.length - 8, 4);
  body.write('WAVEfmt ', 8);
  body.writeUInt32LE(16, 16);
  body.writeUInt16LE(1, 20);
  body.writeUInt16LE(1, 22);
  body.writeUInt32LE(8000, 24);
  body.writeUInt32LE(16000, 28);
  body.writeUInt16LE(2, 32);
  body.writeUInt16LE(16, 34);
  body.write('data', 36);
  body.writeUInt32LE(samples * 2, 40);
  for (let n = 0; n < samples; n++)
    body.writeInt16LE(
      Math.round(Math.sin((n * Math.PI * 880) / 8000) * 1000),
      44 + n * 2,
    );
  return body;
}

async function signIn(page: Page) {
  const email = `learning-${randomUUID()}@example.test`;
  await page.goto('/register');
  await page.getByLabel('Tên hiển thị').fill('Isolated Learning Learner');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill('browser fixture phrase');
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page).toHaveURL(/\/login\?registered=1/);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill('browser fixture phrase');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL('/levels');
}

async function openSession(page: Page) {
  await page.goto('/topics/sample-topic');
  await page.getByRole('button', { name: 'Bắt đầu / tiếp tục học' }).click();
  await page.getByRole('link', { name: 'Tiếp tục học' }).click();
  await expect(
    page.getByRole('button', { name: 'Bắt đầu hoạt động 1', exact: true }),
  ).toBeVisible();
  return new URL(page.url()).pathname.split('/').at(-1)!;
}

async function matchAll(page: Page, keyboard = false) {
  for (let i = 1; i <= 5; i++) {
    const question = page.getByRole('button', {
      name: new RegExp(`^Câu ${i}(?: |$)`),
    });
    const option = page.getByRole('button', {
      name: new RegExp(`^Lựa chọn ${i}(?: |$)`),
    });
    if (keyboard) {
      await question.focus();
      await page.keyboard.press('Enter');
      await option.focus();
      await page.keyboard.press('Space');
    } else {
      await question.click();
      await option.click();
    }
  }
}

async function noPrematureResult(page: Page) {
  await expect(
    page.getByRole('region', { name: 'Kết quả hoạt động' }),
  ).toHaveCount(0);
  await expect(
    page.getByText('Điểm lần trả lời đầu:', { exact: false }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Xem lại câu trả lời' }),
  ).toHaveCount(0);
}

test.describe('real LearningService with in-memory persistence; no MariaDB', () => {
  for (const width of [375, 768, 1280])
    test(`five activities, receipt, reload, retry and summary at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await catalogue(page);
      await signIn(page);
      await page.locator('input[type=radio][value=A1]').check();
      await page.getByRole('button', { name: 'Khám phá chủ đề' }).click();
      const id = await openSession(page);
      for (let i = 0; i < 5; i++) {
        await page
          .getByRole('button', {
            name: `Bắt đầu hoạt động ${i + 1}`,
            exact: true,
          })
          .click();
        await expect(
          page.getByRole('region', { name: 'Bài luyện tập' }),
        ).toBeVisible();
        await noPrematureResult(page);
        if (i < 3) {
          await expect(
            page.getByRole('region', { name: 'Ghép cặp' }),
          ).toBeVisible();
          if (i === 2) {
            for (const word of [
              'zebra',
              'pencil',
              'orange',
              'window',
              'ice cream',
            ])
              expect(
                (await page.locator('main').innerText()).includes(word),
              ).toBe(false);
            await expect(page.locator('img')).toHaveCount(5);
          }
          await matchAll(page, width === 768);
        } else {
          await expect(
            page.getByLabel('Đáp án câu', { exact: false }),
          ).toHaveCount(5);
          await expect(page.locator('audio')).toHaveCount(i === 4 ? 5 : 0);
          if (i === 3)
            await expect(
              page.getByText(
                'Nhập cả từ hoặc cụm từ theo mẫu, không chỉ những chữ còn thiếu.',
              ),
            ).toHaveCount(5);
          else
            await expect(
              page.getByLabel('Mẫu từ:', { exact: false }),
            ).toHaveCount(0);
          if (i === 4)
            for (const word of [
              'zebra',
              'pencil',
              'orange',
              'window',
              'ice cream',
            ])
              expect(
                (await page.locator('main').innerText()).includes(word),
              ).toBe(false);
          for (let q = 1; q <= 5; q++)
            await page
              .getByLabel(`Đáp án câu ${q}`, { exact: true })
              .fill('Learner practice response');
        }
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        if (i === 2) {
          mkdirSync(join(__dirname, '../test-results'), { recursive: true });
          await page.screenshot({
            path: join(__dirname, `../test-results/learning-${width}.png`),
            fullPage: true,
          });
        }
        const receipt = page.waitForResponse(
          (r) =>
            r.url().endsWith('/answers') && r.request().method() === 'POST',
        );
        await page
          .getByRole('button', { name: 'Lưu câu trả lời', exact: true })
          .click();
        const saved = await receipt;
        expect(saved.status()).toBe(200);
        const body = await saved.json();
        expect(Object.keys(body.data).sort()).toEqual([
          'accepted',
          'attemptId',
        ]);
        expect(Object.keys(saved.request().postDataJSON())).toEqual([
          'answers',
        ]);
        expect(
          saved
            .request()
            .postDataJSON()
            .answers.every(
              (a: object) =>
                Object.keys(a).sort().join(',') ===
                'questionId,response,responseNumber',
            ),
        ).toBe(true);
        await expect(
          page.getByRole('button', { name: 'Nộp bài để xem kết quả' }),
        ).toBeEnabled();
        await noPrematureResult(page);
        if (i === 0) {
          const before = page.url();
          await page.reload();
          await expect(
            page.getByRole('button', { name: 'Nộp bài để xem kết quả' }),
          ).toBeEnabled();
          expect(page.url()).toBe(before);
          await noPrematureResult(page);
        }
        await page
          .getByRole('button', { name: 'Nộp bài để xem kết quả' })
          .click();
        await expect(
          page.getByRole('region', { name: 'Kết quả hoạt động' }),
        ).toBeVisible();
        await page.getByRole('link', { name: 'Tiếp tục', exact: true }).click();
      }
      await expect(
        page.getByRole('region', { name: 'Tổng kết phiên học' }),
      ).toBeVisible();
      const summary = await page
        .getByRole('region', { name: 'Tổng kết phiên học' })
        .innerText();
      await page
        .getByRole('button', { name: 'Luyện lại hoạt động 5', exact: true })
        .click();
      await expect(
        page.getByText('Hoạt động 5/5 · Lần 2', { exact: true }),
      ).toBeVisible();
      for (let q = 1; q <= 5; q++)
        await page
          .getByLabel(`Đáp án câu ${q}`, { exact: true })
          .fill('Another practice response');
      await page
        .getByRole('button', { name: 'Lưu câu trả lời', exact: true })
        .click();
      await page
        .getByRole('button', { name: 'Nộp bài để xem kết quả' })
        .click();
      await expect(
        page.getByRole('heading', { name: 'Kết quả lần 2' }),
      ).toBeVisible();
      await page.getByRole('link', { name: 'Tiếp tục', exact: true }).click();
      expect(
        await page
          .getByRole('region', { name: 'Tổng kết phiên học' })
          .innerText(),
      ).toBe(summary);
      await page
        .getByRole('list', { name: 'Lịch sử hoạt động 5' })
        .getByRole('link', { name: 'Xem kết quả' })
        .first()
        .click();
      await expect(
        page.getByRole('heading', { name: 'Kết quả lần 1' }),
      ).toBeVisible();
      await page.goto('/topics/sample-topic');
      await page
        .getByRole('button', { name: 'Bắt đầu / tiếp tục học' })
        .click();
      await page.getByRole('link', { name: 'Tiếp tục học' }).click();
      expect(new URL(page.url()).pathname).not.toBe('/learning/' + id); // completed run permits a new run
      await page
        .getByRole('button', { name: 'Kết thúc phiên / lần luyện đang mở' })
        .click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page
        .getByRole('button', { name: 'Tiếp tục học', exact: true })
        .click();
      await expect(page.getByRole('dialog')).not.toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Bắt đầu hoạt động 1', exact: true }),
      ).toBeEnabled();
      await page
        .getByRole('button', { name: 'Kết thúc phiên / lần luyện đang mở' })
        .click();
      await page.getByRole('button', { name: 'Xác nhận kết thúc' }).click();
      await expect(
        page.getByText('Phiên học đã kết thúc theo lựa chọn của bạn.', {
          exact: false,
        }),
      ).toBeVisible();
    });
});

test('start/resume shares the server session and pending requests cannot duplicate writes', async ({
  page,
}) => {
  await catalogue(page);
  await signIn(page);
  await page.locator('input[type=radio][value=A1]').check();
  await page.getByRole('button', { name: 'Khám phá chủ đề' }).click();
  const id = await openSession(page);
  await page.goto('/topics/sample-topic');
  await page.getByRole('button', { name: 'Bắt đầu / tiếp tục học' }).click();
  await page.getByRole('link', { name: 'Tiếp tục học' }).click();
  await expect(page).toHaveURL('/learning/' + id);
  await page
    .getByRole('button', { name: 'Bắt đầu hoạt động 1', exact: true })
    .click();
  await matchAll(page);
  let writes = 0;
  let release: (() => void) | undefined;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/learning/attempts/*/answers', async (route) => {
    writes++;
    await pending;
    await route.continue();
  });
  const save = page.getByRole('button', {
    name: 'Lưu câu trả lời',
    exact: true,
  });
  await save.click();
  await expect(page.getByRole('button', { name: 'Đang lưu…' })).toBeDisabled();
  await page
    .locator('button')
    .filter({ hasText: 'Đang lưu…' })
    .evaluate((b: HTMLButtonElement) => {
      b.click();
      b.click();
    });
  expect(writes).toBe(1);
  release!();
  await page.getByRole('button', { name: 'Nộp bài để xem kết quả' }).waitFor();
  let submits = 0;
  let releaseSubmit: (() => void) | undefined;
  const pendingSubmit = new Promise<void>((resolve) => {
    releaseSubmit = resolve;
  });
  await page.route('**/api/v1/learning/attempts/*/submit', async (route) => {
    submits++;
    await pendingSubmit;
    await route.continue();
  });
  await page.getByRole('button', { name: 'Nộp bài để xem kết quả' }).click();
  await expect(page.getByRole('button', { name: 'Đang lưu…' })).toBeDisabled();
  await page
    .getByRole('button', { name: 'Đang lưu…' })
    .evaluate((b: HTMLButtonElement) => {
      b.click();
      b.click();
    });
  expect(submits).toBe(1);
  releaseSubmit!();
  await expect(
    page.getByRole('region', { name: 'Kết quả hoạt động' }),
  ).toBeVisible();
});

test('safe status errors, empty attempt and offline recovery use API state', async ({
  page,
}) => {
  await catalogue(page);
  await signIn(page);
  const state = sessionFixture();
  let failure = 403;
  await page.route('**/api/v1/learning/sessions/learning-session', (route) =>
    route.fulfill({
      status: failure,
      json: {
        success: false,
        message: 'Safe test error',
        error: { code: 'TEST_ERROR', details: [] },
      },
    }),
  );
  await page.goto('/learning/learning-session');
  for (const [status, message] of [
    [403, 'Bạn không có quyền truy cập bài học này.'],
    [404, 'Không tìm thấy bài học hoặc bài học không thuộc tài khoản của bạn.'],
    [409, 'Trạng thái bài học đã thay đổi'],
    [422, 'Hiện chưa thể bắt đầu học chủ đề này'],
    [400, 'Câu trả lời hoặc trình độ chưa phù hợp'],
    [500, 'Dịch vụ học tập chưa khả dụng'],
    [503, 'Dịch vụ học tập chưa khả dụng'],
  ] as const) {
    failure = status;
    await page.getByRole('button', { name: 'Tải lại trạng thái' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: message }),
    ).toBeVisible();
  }
  await page.route('**/api/v1/learning/sessions/learning-session', (route) =>
    route.abort(),
  );
  await page.getByRole('button', { name: 'Tải lại trạng thái' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Mất kết nối' }),
  ).toBeVisible();
  const empty = attemptFixture();
  empty.questions = [];
  state.activities[0].attempts = [
    {
      id: empty.id,
      attemptNumber: 1,
      status: 'IN_PROGRESS',
      score: null,
      maxScore: null,
      correctCount: null,
      questionCount: null,
    },
  ];
  state.activities[0].inProgressAttemptId = empty.id;
  await page.route('**/api/v1/learning/sessions/learning-session', (route) =>
    route.fulfill({ json: success(state) }),
  );
  await page.route('**/api/v1/learning/attempts/learning-attempt', (route) =>
    route.fulfill({ json: success(empty) }),
  );
  await page.goto('/learning/learning-session?attempt=learning-attempt');
  await expect(
    page.getByRole('heading', { name: 'Chưa có câu hỏi' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Lưu câu trả lời', exact: true }),
  ).toHaveCount(0);
});

test('expired Learning auth follows existing refresh flow and anonymous deep links stay safe', async ({
  page,
}) => {
  await page.goto('/learning/private-session');
  await expect(page).toHaveURL(/\/login\?next=/);
  expect(new URL(page.url()).searchParams.get('next')).toBe(
    '/learning/private-session',
  );
  await catalogue(page);
  await signIn(page);
  let requests = 0,
    refreshes = 0;
  page.on('request', (req) => {
    if (req.url().endsWith('/auth/refresh')) refreshes++;
  });
  await page.route('**/api/v1/learning/sessions/expired-session', (route) => {
    requests++;
    return route.fulfill({
      status: 401,
      json: {
        success: false,
        message: 'Expired',
        error: { code: 'UNAUTHORIZED', details: [] },
      },
    });
  });
  await page.goto('/learning/expired-session');
  await expect(page).toHaveURL(/\/login\?next=/);
  expect(requests).toBe(2);
  expect(refreshes).toBe(2); // reload bootstrap + one authenticated retry
});

test.describe('touch and media recovery', () => {
  test.use({ hasTouch: true });

  test('matching supports native touch selection without drag and drop', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 900 });
    await catalogue(page);
    await signIn(page);
    await page.locator('input[type=radio][value=A1]').check();
    await page.getByRole('button', { name: 'Khám phá chủ đề' }).tap();
    await openSession(page);
    await page
      .getByRole('button', { name: 'Bắt đầu hoạt động 1', exact: true })
      .tap();
    for (let i = 1; i <= 5; i++) {
      await page
        .getByRole('button', { name: new RegExp(`^Câu ${i}(?: |$)`) })
        .tap();
      await page
        .getByRole('button', { name: new RegExp(`^Lựa chọn ${i}(?: |$)`) })
        .tap();
    }
    await page
      .getByRole('button', { name: 'Lưu câu trả lời', exact: true })
      .tap();
    await page.getByRole('button', { name: 'Nộp bài để xem kết quả' }).tap();
    await expect(
      page.getByRole('region', { name: 'Kết quả hoạt động' }),
    ).toBeVisible();
  });
});

test('missing learning media stays usable and reports audio/image fallback', async ({
  page,
}) => {
  await catalogue(page);
  await signIn(page);
  const state = sessionFixture();
  const attempt = attemptFixture('AUDIO_TO_IMAGE');
  state.activities.forEach((activity, index) => {
    activity.completed = index < 2;
    activity.available = index === 2;
  });
  state.activities[2].inProgressAttemptId = attempt.id;
  state.activities[2].attempts = [
    {
      id: attempt.id,
      attemptNumber: 1,
      status: 'IN_PROGRESS',
      score: null,
      maxScore: null,
      correctCount: null,
      questionCount: null,
    },
  ];
  await page.route('**/api/v1/learning/sessions/learning-session', (route) =>
    route.fulfill({ json: success(state) }),
  );
  await page.route('**/api/v1/learning/attempts/learning-attempt', (route) =>
    route.fulfill({ json: success(attempt) }),
  );
  await page.route('https://media.example.test/**', (route) =>
    route.abort('failed'),
  );
  await page.goto('/learning/learning-session?attempt=learning-attempt');
  await expect(
    page.getByRole('region', { name: 'Bài luyện tập' }),
  ).toBeVisible();
  await page.getByRole('button', { name: /^Câu 1(?: |$)/ }).click();
  await page.getByRole('button', { name: 'Nghe câu 1' }).click();
  await expect(
    page.getByText('Không thể phát âm thanh.', { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText('Không thể tải hình.', { exact: false }),
  ).toHaveCount(5);
  await expect(page.locator('img')).toHaveCount(0);
  await page.route('https://media.example.test/*.mp3', (route) =>
    route.fulfill({ contentType: 'audio/wav', body: audioFixture() }),
  );
  await page.getByRole('button', { name: 'Nghe câu 1', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Nghe lại câu 1', exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByText('Không thể phát âm thanh.', { exact: false }),
  ).toHaveCount(0);
});

test('a failed answer write locks safely, then reload permits a confirmed retry', async ({
  page,
}) => {
  await catalogue(page);
  await signIn(page);
  await page.locator('input[type=radio][value=A1]').check();
  await page.getByRole('button', { name: 'Khám phá chủ đề' }).click();
  await openSession(page);
  await page
    .getByRole('button', { name: 'Bắt đầu hoạt động 1', exact: true })
    .click();
  await matchAll(page);
  let failed = true;
  await page.route('**/api/v1/learning/attempts/*/answers', (route) => {
    if (failed) {
      failed = false;
      return route.fulfill({
        status: 503,
        json: {
          success: false,
          message: 'Unavailable',
          error: { code: 'SERVICE_UNAVAILABLE', details: [] },
        },
      });
    }
    return route.continue();
  });
  await page
    .getByRole('button', { name: 'Lưu câu trả lời', exact: true })
    .click();
  await expect(
    page
      .getByRole('alert')
      .filter({ hasText: 'Dịch vụ học tập chưa khả dụng' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Tải lại trạng thái' }).click();
  await expect(
    page.getByRole('button', { name: 'Lưu câu trả lời', exact: true }),
  ).toBeEnabled();
  await page
    .getByRole('button', { name: 'Lưu câu trả lời', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Nộp bài để xem kết quả' }),
  ).toBeEnabled();
});

test('a lost save receipt reloads persisted answers without writing them twice', async ({
  page,
}) => {
  await catalogue(page);
  await signIn(page);
  await page.locator('input[type=radio][value=A1]').check();
  await page.getByRole('button', { name: 'Khám phá chủ đề' }).click();
  await openSession(page);
  await page
    .getByRole('button', { name: 'Bắt đầu hoạt động 1', exact: true })
    .click();
  await matchAll(page);
  let writes = 0;
  await page.route('**/api/v1/learning/attempts/*/answers', async (route) => {
    writes++;
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    await route.abort('failed');
  });
  await page
    .getByRole('button', { name: 'Lưu câu trả lời', exact: true })
    .click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Mất kết nối' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Lưu câu trả lời', exact: true }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Tải lại trạng thái' }).click();
  await expect(
    page.getByRole('button', { name: 'Nộp bài để xem kết quả' }),
  ).toBeEnabled();
  await noPrematureResult(page);
  await page.getByRole('button', { name: 'Nộp bài để xem kết quả' }).click();
  await expect(
    page.getByRole('region', { name: 'Kết quả hoạt động' }),
  ).toBeVisible();
  expect(writes).toBe(1);
});

test('desktop drag, keyboard focus and explicit audio replay work with reduced motion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await catalogue(page);
  await signIn(page);
  await page.locator('input[type=radio][value=A1]').check();
  await page.getByRole('button', { name: 'Khám phá chủ đề' }).click();
  await openSession(page);
  await page
    .getByRole('button', { name: 'Bắt đầu hoạt động 1', exact: true })
    .click();
  const question = page.getByRole('button', { name: /^Câu 1(?: |$)/ });
  const option = page.getByRole('button', { name: /^Lựa chọn 1(?: |$)/ });
  await question.focus();
  await page.keyboard.press('Enter');
  expect(
    await question.evaluate(
      (element) => getComputedStyle(element).outlineStyle,
    ),
  ).toBe('solid');
  expect(
    await question.evaluate((element) =>
      parseFloat(getComputedStyle(element).outlineWidth),
    ),
  ).toBeGreaterThanOrEqual(2);
  const audio = page.getByLabel('Âm thanh câu 1', { exact: true });
  expect(
    await audio.evaluate((element: HTMLAudioElement) => element.autoplay),
  ).toBe(false);
  expect(
    await audio.evaluate((element: HTMLAudioElement) => element.played.length),
  ).toBe(0);
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('https://media.example.test/*.mp3', async (route) => {
    await gate;
    await route.fulfill({ contentType: 'audio/wav', body: audioFixture() });
  });
  await page.getByRole('button', { name: 'Nghe câu 1', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Nghe câu 1', exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole('status').filter({ hasText: 'Đang tải âm thanh…' }),
  ).toBeVisible();
  release!();
  await expect(
    page.getByRole('button', { name: 'Nghe lại câu 1', exact: true }),
  ).toBeEnabled();
  await page
    .getByRole('button', { name: 'Nghe lại câu 1', exact: true })
    .click();
  await expect
    .poll(() =>
      audio.evaluate((element: HTMLAudioElement) => element.played.length),
    )
    .toBeGreaterThan(0);
  await question.dragTo(option);
  await expect(question).toContainText('Đã ghép');
  await noPrematureResult(page);
  expect(
    await question.evaluate(
      (element) => element.getBoundingClientRect().height,
    ),
  ).toBeGreaterThanOrEqual(44);
});

test('topic learning requires matching CEFR and retries safe session creation failures', async ({
  page,
}) => {
  await catalogue(page);
  await signIn(page);
  await page.goto('/topics/sample-topic');
  await expect(
    page.getByRole('link', { name: 'Chọn trình độ để học' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Chọn trình độ để học' }).click();
  await page.locator('input[type=radio][value=B1]').check();
  await page.getByRole('button', { name: 'Khám phá chủ đề' }).click();
  await expect(
    page.getByText('Chủ đề ở trình độ A1;', { exact: false }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Chọn A1 làm mục tiêu' }).click();
  let failure = true;
  await page.route('**/api/v1/learning/sessions', (route) => {
    if (failure)
      return route.fulfill({
        status: 422,
        json: {
          success: false,
          message: 'Unavailable',
          error: { code: 'UNPROCESSABLE_ENTITY', details: [] },
        },
      });
    return route.continue();
  });
  await page.getByRole('button', { name: 'Bắt đầu / tiếp tục học' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Hiện chưa thể bắt đầu học chủ đề này' }),
  ).toBeVisible();
  failure = false;
  await page.getByRole('button', { name: 'Bắt đầu / tiếp tục học' }).click();
  await expect(page.getByRole('link', { name: 'Tiếp tục học' })).toBeVisible();
});

test('07O incident: 422 NOT_ENOUGH_PLAYABLE_VOCABULARY renders distinct playable vocabulary alert and requestId', async ({
  page,
}) => {
  await catalogue(page);
  await signIn(page);
  await page.goto('/topics/sample-topic');
  await page.getByRole('link', { name: 'Chọn trình độ để học' }).click();
  await page.locator('input[type=radio][value=A1]').check();
  await page.getByRole('button', { name: 'Khám phá chủ đề' }).click();

  await page.route('**/api/v1/learning/sessions', (route) => {
    return route.fulfill({
      status: 422,
      json: {
        success: false,
        message:
          'This topic is not ready for practice. Please choose another topic or try again later.',
        error: {
          code: 'LEARNING_TOPIC_NOT_READY',
          details: [
            {
              field: 'topic',
              codes: ['NOT_ENOUGH_PLAYABLE_VOCABULARY'],
              messages: [
                'This topic does not yet have enough distinct playable words.',
              ],
            },
          ],
        },
        requestId: 'b4054af4-99c8-4cb6-99ee-404cb0180c2d',
      },
    });
  });

  await page.getByRole('button', { name: 'Bắt đầu / tiếp tục học' }).click();

  const alert = page.getByRole('alert');
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('Chưa đủ từ vựng phân biệt để luyện tập');
  await expect(alert).toContainText(
    'Chủ đề hiện chưa đủ số từ khác nhau đáp ứng điều kiện để bắt đầu học.',
  );
  await expect(alert).toContainText('b4054af4-99c8-4cb6-99ee-404cb0180c2d');
  await expect(alert).not.toContainText('thiếu ảnh');
  await expect(alert).not.toContainText('thiếu audio');
  await expect(
    alert.getByRole('link', { name: 'Khám phá chủ đề khác' }),
  ).toBeVisible();
});

for (const type of LEARNING_ACTIVITY_ORDER)
  test(`mocked ${type} happy path renders only the server result after submit`, async ({
    page,
  }) => {
    await catalogue(page);
    await signIn(page);
    const attempt = attemptFixture(type);
    const state = sessionFixture();
    const activity = state.activities[attempt.sequenceOrder - 1];
    activity.inProgressAttemptId = attempt.id;
    activity.attempts = [
      {
        id: attempt.id,
        attemptNumber: 1,
        status: 'IN_PROGRESS',
        score: null,
        maxScore: null,
        correctCount: null,
        questionCount: null,
      },
    ];
    await page.route('**/api/v1/learning/sessions/learning-session', (route) =>
      route.fulfill({ json: success(state) }),
    );
    await page.route('**/api/v1/learning/attempts/learning-attempt', (route) =>
      route.fulfill({ json: success(attempt) }),
    );
    await page.route(
      '**/api/v1/learning/attempts/learning-attempt/answers',
      async (route) => {
        const { answers } = route.request().postDataJSON() as {
          answers: {
            questionId: string;
            response: string;
            responseNumber: number;
          }[];
        };
        expect(answers).toHaveLength(5);
        for (const question of attempt.questions) {
          const answer = answers.find(
            (input) => input.questionId === question.id,
          )!;
          expect(answer.responseNumber).toBe(1);
          expect(Object.keys(answer).sort()).toEqual([
            'questionId',
            'response',
            'responseNumber',
          ]);
          question.responses = [
            {
              response: answer.response,
              responseNumber: 1,
              submittedAt: attempt.startedAt,
            },
          ];
        }
        await route.fulfill({
          json: success({
            attemptId: attempt.id,
            accepted: answers.map(({ questionId, responseNumber }) => ({
              questionId,
              responseNumber,
            })),
          }),
        });
      },
    );
    await page.route(
      '**/api/v1/learning/attempts/learning-attempt/submit',
      async (route) => {
        expect(route.request().postDataJSON()).toEqual({});
        attempt.review = attempt.questions.map((question, index) => ({
          questionId: question.id,
          headword: `Server review ${index}`,
          meaningVi: 'Synthetic meaning',
          firstTryCorrect: index < 2,
          finalCorrect: index < 2,
          responses: question.responses.map((response) => ({
            ...response,
            isCorrect: index < 2,
          })),
        }));
        attempt.questions = [];
        Object.assign(attempt, {
          status: 'COMPLETED',
          score: 2,
          maxScore: 5,
          questionCount: 5,
          correctCount: 2,
          durationMs: 1000,
          completedAt: '2026-01-01T00:00:01.000Z',
        });
        activity.completed = true;
        activity.inProgressAttemptId = null;
        activity.attempts[0] = {
          id: attempt.id,
          attemptNumber: 1,
          status: 'COMPLETED',
          score: 2,
          maxScore: 5,
          correctCount: 2,
          questionCount: 5,
        };
        await route.fulfill({ json: success(attempt) });
      },
    );
    await page.goto('/learning/learning-session?attempt=learning-attempt');
    await expect(
      page.getByRole('region', { name: 'Bài luyện tập' }),
    ).toBeVisible();
    await noPrematureResult(page);
    await expect(page.getByText('Server review', { exact: false })).toHaveCount(
      0,
    );
    const save = page.getByRole('button', {
      name: 'Lưu câu trả lời',
      exact: true,
    });
    await expect(save).toBeDisabled();
    if (attempt.sequenceOrder <= 3) await matchAll(page);
    else
      for (let i = 1; i <= 5; i++)
        await page
          .getByLabel(`Đáp án câu ${i}`, { exact: true })
          .fill('Unscored learner input');
    await save.click();
    await expect(
      page.getByRole('button', { name: 'Nộp bài để xem kết quả' }),
    ).toBeEnabled();
    await noPrematureResult(page);
    await page.getByRole('button', { name: 'Nộp bài để xem kết quả' }).click();
    await expect(
      page.getByRole('region', { name: 'Kết quả hoạt động' }),
    ).toBeVisible();
    await expect(page.getByText('Điểm lần trả lời đầu: 2 / 5')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Server review', exact: false }),
    ).toHaveCount(5);
  });

test('stale attempt keeps the session visible for explicit abandon recovery', async ({
  page,
}) => {
  await catalogue(page);
  await signIn(page);
  await page.locator('input[type=radio][value=A1]').check();
  await page.getByRole('button', { name: 'Khám phá chủ đề' }).click();
  const id = await openSession(page);
  await page
    .getByRole('button', { name: 'Bắt đầu hoạt động 1', exact: true })
    .click();
  await expect(
    page.getByRole('region', { name: 'Bài luyện tập' }),
  ).toBeVisible();
  const attemptId = new URL(page.url()).searchParams.get('attempt');
  expect(attemptId).toBeTruthy();
  await page.route(`**/api/v1/learning/attempts/${attemptId}`, (route) =>
    route.fulfill({
      status: 409,
      json: {
        success: false,
        message: 'Conflict',
        error: { code: 'CONFLICT', details: [] },
      },
    }),
  );
  await page.reload();
  await expect(
    page
      .getByRole('alert')
      .filter({ hasText: 'Trạng thái bài học đã thay đổi' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Synthetic topic', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Kết thúc phiên / lần luyện đang mở' })
    .click();
  await page.getByRole('button', { name: 'Xác nhận kết thúc' }).click();
  await expect(page).toHaveURL(`/learning/${id}`);
  await expect(
    page.getByText('Phiên học đã kết thúc theo lựa chọn của bạn.', {
      exact: false,
    }),
  ).toBeVisible();
});
