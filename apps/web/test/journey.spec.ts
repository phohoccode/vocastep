import { expect } from '@playwright/test';
import { test } from './browser-test';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const levels = ['PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map(
  (code, sortOrder) => ({
    code,
    label: code === 'PRE_A1' ? 'Pre-A1' : code,
    sortOrder,
    description: `Description ${code}`,
  }),
);
const topic = {
  id: 'topic-b1',
  slug: 'daily-life',
  title: 'Daily life',
  description: 'Words for everyday routines.',
  level: levels[3],
  publishedAt: '2026-01-01T00:00:00.000Z',
  cover: null,
};
const preview = [
  {
    senseId: 'sense-1',
    headword: 'routine',
    meaningVi: 'thói quen',
    definitionEn: 'A usual way of doing things.',
    partOfSpeech: 'noun',
    exampleSentence: 'My morning routine is short.',
    exampleTranslationVi: 'Thói quen buổi sáng của tôi ngắn.',
    ipa: '/ruːˈtiːn/',
    topicLevel: levels[3],
    senseLevel: levels[3],
    displayOrder: 1,
    note: null,
    image: null,
    audio: null,
  },
];

async function catalogue(page: import('@playwright/test').Page) {
  await page.route('**/api/v1/cefr-levels', (route) =>
    route.fulfill({
      json: { success: true, message: 'Target levels retrieved', data: levels },
    }),
  );
  await page.route('**/api/v1/topics?*', (route) =>
    route.fulfill({
      json: {
        success: true,
        message: 'Topics retrieved',
        data: [topic],
        meta: { page: 1, limit: 12, total: 1, totalPages: 1 },
      },
    }),
  );
  await page.route('**/api/v1/topics/daily-life', (route) =>
    route.fulfill({
      json: {
        success: true,
        message: 'Topic retrieved',
        data: { ...topic, vocabularyCount: 1 },
      },
    }),
  );
  await page.route('**/api/v1/topics/daily-life/vocabulary-preview*', (route) =>
    route.fulfill({
      json: {
        success: true,
        message: 'Vocabulary preview retrieved',
        data: preview,
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      },
    }),
  );
}

async function signIn(page: import('@playwright/test').Page) {
  const email = `browser-${randomUUID()}@example.test`;
  await page.goto('/register');
  await page.getByLabel('Tên hiển thị').fill('Browser Learner');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill('correct horse battery');
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(page).toHaveURL(/\/login\?registered=1/);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill('correct horse battery');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).toHaveURL('/levels');
}

test.describe('learner journey at responsive widths', () => {
  for (const viewport of [
    { width: 375, height: 812 },
    { width: 768, height: 900 },
    { width: 1280, height: 900 },
  ]) {
    test(`register/login CEFR topic preview at ${viewport.width}px`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await catalogue(page);
      await signIn(page);
      await expect(page.getByRole('radio')).toHaveCount(7);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      mkdirSync(join(__dirname, '../test-results'), { recursive: true });
      await page.screenshot({
        path: join(__dirname, `../test-results/levels-${viewport.width}.png`),
        fullPage: true,
      });
      await expect(
        page.getByRole('button', { name: 'Khám phá chủ đề' }),
      ).toBeDisabled();
      await page.getByRole('radio', { name: /B1/ }).check();
      await page.getByRole('button', { name: 'Khám phá chủ đề' }).click();
      await expect(page).toHaveURL('/topics');
      await expect(
        page.getByRole('heading', { name: 'Daily life' }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: join(__dirname, `../test-results/topics-${viewport.width}.png`),
        fullPage: true,
      });
      await page.getByRole('link', { name: 'Xem từ vựng' }).click();
      await expect(page).toHaveURL('/topics/daily-life');
      await expect(
        page.getByRole('heading', { name: 'routine' }),
      ).toBeVisible();
      const cookies = await page.context().cookies();
      expect(
        cookies.find((cookie) => cookie.name === 'vocastep_refresh'),
      ).toMatchObject({
        httpOnly: true,
        sameSite: 'Lax',
        path: '/api/v1/auth',
      });
      await page.reload();
      await expect(
        page.getByRole('heading', { name: 'routine' }),
      ).toBeVisible();
      await expect(page.getByText('thói quen', { exact: true })).toBeVisible();
      await expect(
        page.getByText('Chưa có âm thanh', { exact: true }),
      ).toBeVisible();
      expect(await page.evaluate(() => document.cookie)).not.toContain(
        'vocastep_refresh',
      );
      const storage = await page.evaluate(() => ({
        local: { ...localStorage },
        session: { ...sessionStorage },
      }));
      expect(storage).toEqual({
        local: { 'vocastep.target-level': 'B1' },
        session: {},
      });
      mkdirSync(join(__dirname, '../test-results'), { recursive: true });
      await page.screenshot({
        path: join(__dirname, `../test-results/preview-${viewport.width}.png`),
        fullPage: true,
      });
      expect(
        await page.evaluate(() => ({
          local: localStorage.getItem('vocastep.accessToken'),
          session: sessionStorage.getItem('vocastep.accessToken'),
          body: document.body.scrollWidth <= window.innerWidth,
        })),
      ).toEqual({ local: null, session: null, body: true });
    });
  }
});

test('unauthenticated deep link preserves safe path; registration then login returns there', async ({
  page,
}) => {
  await catalogue(page);
  await page.goto('/topics/daily-life?page=2');
  await expect(page).toHaveURL(/\/login\?next=/);
  expect(new URL(page.url()).searchParams.get('next')).toBe(
    '/topics/daily-life?page=2',
  );
  await page.getByRole('link', { name: 'Đăng ký' }).click();
  const email = `deep-${randomUUID()}@example.test`;
  await page.getByLabel('Tên hiển thị').fill('Learner');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill('correct horse battery');
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
  await expect(
    page.getByText('Tạo tài khoản thành công. Hãy đăng nhập để tiếp tục.'),
  ).toBeVisible();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill('correct horse battery');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).toHaveURL('/topics/daily-life?page=2');
  await expect(page.getByRole('heading', { name: 'routine' })).toBeVisible();
  await page.goto('/login');
  await expect(page).toHaveURL('/levels');
});

test('invalid login stays anonymous, inline validation and password toggle work', async ({
  page,
}) => {
  await page.goto('/login?next=https%3A%2F%2Fexample.test');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(
    page.getByText('Nhập email hợp lệ (tối đa 254 ký tự).'),
  ).toBeVisible();
  await page.getByLabel('Email').fill(`absent-${randomUUID()}@example.test`);
  await page.getByLabel('Mật khẩu').fill('incorrect');
  await page.getByRole('button', { name: 'Hiện mật khẩu' }).click();
  await expect(page.getByLabel('Mật khẩu')).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(
    page.locator('[role="alert"]').filter({ hasText: 'Không thể đăng nhập' }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/levels');
  await expect(page).toHaveURL(/\/login\?next=/);
});

test('actual disabled-auth API returns configuration message and no refresh loop', async ({
  page,
  request,
}) => {
  let refreshes = 0;
  await page.route('**/api/v1/auth/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/refresh')) refreshes++;
    const response = await request.fetch(
      `http://localhost:3102${url.pathname}`,
      {
        method: route.request().method(),
        headers: route.request().headers(),
        data: route.request().postData() ?? undefined,
      },
    );
    // The standalone request fixture survives page navigation. Browser-scoped
    // route.fetch responses can be disposed while a redirect is in flight.
    await route.fulfill({
      status: response.status(),
      headers: response.headers(),
      body: await response.body(),
    });
  });
  await page.goto('/topics');
  await expect(
    page
      .locator('[role="alert"]')
      .filter({ hasText: 'Xác thực đang tắt hoặc chưa khả dụng' }),
  ).toBeVisible();
  await page.getByLabel('Email').fill('disabled@example.test');
  await page.getByLabel('Mật khẩu').fill('example input');
  const failedLogin = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/v1/auth/login',
  );
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  expect((await failedLogin).status()).toBe(503);
  await expect(
    page
      .locator('[role="alert"]')
      .filter({ hasText: 'Xác thực đang tắt hoặc chưa khả dụng' }),
  ).toBeVisible();
  expect(refreshes).toBe(1);
});

test('malformed CEFR preference recovers, levels retry, keyboard selection and no overflow', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem('vocastep.target-level', '{malformed}'),
  );
  await catalogue(page);
  let fail = true;
  await page.route('**/api/v1/cefr-levels', async (route) => {
    if (fail) await route.abort();
    else
      await route.fulfill({
        json: {
          success: true,
          message: 'Target levels retrieved',
          data: levels,
        },
      });
  });
  await signIn(page);
  await expect(
    page.locator('[role="alert"]').filter({ hasText: 'Không thể kết nối' }),
  ).toBeVisible();
  fail = false;
  await page.getByRole('button', { name: 'Thử lại' }).click();
  const radios = page.getByRole('radio');
  await expect(radios).toHaveCount(7);
  await expect(
    page.getByRole('button', { name: 'Khám phá chủ đề' }),
  ).toBeDisabled();
  await radios.first().focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await expect(radios.nth(1)).toBeChecked();
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const box = await page
      .getByRole('button', { name: 'Khám phá chủ đề' })
      .boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
});

test('topics require preference and exact selected query; empty response never substitutes another level', async ({
  page,
}) => {
  await catalogue(page);
  const requested: URL[] = [];
  await page.route('**/api/v1/topics?*', async (route) => {
    const url = new URL(route.request().url());
    requested.push(url);
    await route.fulfill({
      json: {
        success: true,
        message: 'Topics retrieved',
        data: [],
        meta: { page: 1, limit: 12, total: 0, totalPages: 0 },
      },
    });
  });
  await signIn(page);
  await page.goto('/topics');
  await expect(page).toHaveURL('/levels');
  await page.getByRole('radio', { name: /C2/ }).check();
  await page.getByRole('button', { name: 'Khám phá chủ đề' }).click();
  await expect(
    page.getByRole('heading', {
      name: 'Chưa có chủ đề được xuất bản ở trình độ này.',
    }),
  ).toBeVisible();
  expect(requested.length).toBeGreaterThan(0);
  expect(
    requested.every(
      (url) =>
        url.searchParams.get('level') === 'C2' &&
        url.searchParams.get('limit') === '12',
    ),
  ).toBe(true);
  await expect(page.getByText('Daily life', { exact: true })).toHaveCount(0);
});

test('preview 404 and network failure provide safe retry/back navigation; logout failure is truthful', async ({
  page,
}) => {
  await catalogue(page);
  await signIn(page);
  await page.route('**/api/v1/topics/daily-life', (route) =>
    route.fulfill({
      status: 404,
      json: {
        success: false,
        message: 'Resource not found',
        error: { code: 'NOT_FOUND', details: [] },
        requestId: 'topic-hidden',
      },
    }),
  );
  await page.goto('/topics/daily-life');
  await expect(
    page.getByRole('heading', { name: 'Chủ đề chưa khả dụng' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Trở về chủ đề' })).toBeVisible();
  await page.route('**/api/v1/topics/daily-life', (route) => route.abort());
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(
    page.locator('[role="alert"]').filter({ hasText: 'Không thể kết nối' }),
  ).toBeVisible();
  await page.route('**/api/v1/auth/logout', (route) => route.abort());
  await page.getByRole('button', { name: 'Tài khoản', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Đăng xuất', exact: true }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.getByRole('status')).toContainText(
    'Chưa xác nhận thu hồi phiên tại máy chủ',
  );
  await expect(
    page.getByRole('button', { name: 'Thử đăng xuất lại' }),
  ).toBeVisible();
});

test('topic pagination and search use bounded submitted values; preview handles missing and invalid media', async ({
  page,
}) => {
  await catalogue(page);
  let requests = 0;
  await page.route('**/api/v1/topics?*', async (route) => {
    requests++;
    const url = new URL(route.request().url());
    const current = Number(url.searchParams.get('page'));
    await route.fulfill({
      json: {
        success: true,
        message: 'Topics retrieved',
        data: [topic],
        meta: { page: current, limit: 12, total: 13, totalPages: 2 },
      },
    });
  });
  await signIn(page);
  await page.getByRole('radio', { name: /B1/ }).check();
  await page.getByRole('button', { name: 'Khám phá chủ đề' }).click();
  await expect(page.getByRole('heading', { name: 'Daily life' })).toBeVisible();
  await page.getByRole('button', { name: 'Trang sau' }).click();
  await expect(page.getByText('13 mục · Trang 2 / 2')).toBeVisible();
  const beforeTyping = requests;
  await page.getByLabel('Tìm chủ đề').fill(' travel ');
  expect(requests).toBe(beforeTyping);
  const searchRequest = page.waitForRequest((request) =>
    request.url().includes('search=travel'),
  );
  await page.getByRole('button', { name: 'Tìm kiếm' }).click();
  expect(new URL((await searchRequest).url()).searchParams.get('page')).toBe(
    '1',
  );
  const mediaFields = {
    mimeType: null,
    altText: null,
    locale: null,
    accent: null,
    source: null,
    attribution: null,
    license: null,
  };
  await page.route('**/api/v1/topics/daily-life/vocabulary-preview*', (route) =>
    route.fulfill({
      json: {
        success: true,
        message: 'Vocabulary preview retrieved',
        data: [
          {
            ...preview[0],
            image: {
              ...mediaFields,
              type: 'IMAGE',
              url: 'javascript:alert(1)',
              altText: 'unsafe',
            },
            audio: {
              ...mediaFields,
              type: 'AUDIO',
              url: 'http://insecure.example.test/file.mp3',
            },
          },
        ],
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      },
    }),
  );
  await page.getByRole('link', { name: 'Xem từ vựng' }).click();
  await expect(
    page.getByText('Chưa có âm thanh', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('audio, img')).toHaveCount(0);
});

test('approved media uses alt text/native named audio, failures fall back; preview paginates', async ({
  page,
}) => {
  await catalogue(page);
  const media = {
    mimeType: null,
    altText: null,
    locale: 'en-GB',
    accent: 'British',
    source: null,
    attribution: 'Test fixture',
    license: 'Test only',
  };
  await page.route('https://media.example.test/**', (route) =>
    route.fulfill({ status: 404, body: 'not found' }),
  );
  await page.route(
    '**/api/v1/topics/daily-life/vocabulary-preview*',
    async (route) => {
      const current = Number(
        new URL(route.request().url()).searchParams.get('page'),
      );
      await route.fulfill({
        json: {
          success: true,
          message: 'Vocabulary preview retrieved',
          data: [
            {
              ...preview[0],
              senseId: `sense-${current}`,
              headword: current === 1 ? 'routine' : 'habit',
              image: {
                ...media,
                type: 'IMAGE',
                url: 'https://media.example.test/image.png',
                altText: 'A daily routine',
              },
              audio: {
                ...media,
                type: 'AUDIO',
                url: 'https://media.example.test/audio.wav',
              },
            },
          ],
          meta: { page: current, limit: 20, total: 21, totalPages: 2 },
        },
      });
    },
  );
  await signIn(page);
  await page.goto('/topics/daily-life');
  await expect(page.getByRole('heading', { name: 'routine' })).toBeVisible();
  await expect(
    page.getByText('Chưa có hình ảnh', { exact: true }),
  ).toBeVisible();
  const audio = page.locator('audio');
  await expect(audio).toHaveAttribute('aria-label', 'Nghe phát âm routine');
  await expect(audio).toHaveAttribute('controls', '');
  await audio.focus();
  await expect(audio).toBeFocused();
  await audio.evaluate((element: HTMLAudioElement) => element.load());
  await expect(
    page.getByText('Không thể tải âm thanh.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Trang sau' }).click();
  await expect(page.getByRole('heading', { name: 'habit' })).toBeVisible();
  await expect(page.getByText('21 mục · Trang 2 / 2')).toBeVisible();
});
