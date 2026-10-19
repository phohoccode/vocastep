import { expect, type Page } from '@playwright/test';
import { test } from './browser-test';
import { auth, envelope, failure, mockAdmin } from './admin-fixtures';

async function inspectLayout(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('main svg.lucide:visible').first()).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  for (const button of await page.getByRole('button').all()) {
    if (await button.isVisible())
      await expect(button).toHaveAccessibleName(/.+/);
  }
}

for (const width of [375, 768, 1280]) {
  test(`UI system public/auth/navigation/Admin route coverage at ${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      // Chromium reports the deliberate anonymous 401 and not-found 404 as resource errors.
      if (
        ['error', 'warning'].includes(message.type()) &&
        !/^Failed to load resource: the server responded with a status of (401|404)/.test(
          message.text(),
        )
      )
        errors.push(message.text());
    });
    await page.route('**/api/v1/auth/refresh', (route) =>
      route.fulfill({ status: 401, json: failure(401) }),
    );
    for (const route of ['/', '/login', '/register', '/missing-ui-route']) {
      await page.goto(route);
      await inspectLayout(page);
      await page.screenshot({
        path: info.outputPath(
          `${route.replaceAll('/', '') || 'home'}-${width}.png`,
        ),
        fullPage: true,
      });
    }
    await page.goto('/login');
    const toggle = page.getByRole('button', { name: 'Hiện mật khẩu' });
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Mật khẩu', { exact: true })).toHaveAttribute(
      'type',
      'text',
    );
    expect(
      await page
        .getByRole('button', { name: 'Ẩn mật khẩu' })
        .evaluate((node) => getComputedStyle(node).outlineStyle),
    ).toBe('solid');

    await auth(page, 'ADMIN');
    const admin = await mockAdmin(page);
    await page.route('**/api/v1/cefr-levels', (route) =>
      route.fulfill({
        json: envelope(
          ['PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map(
            (code, sortOrder) => ({
              code,
              label: code === 'PRE_A1' ? 'Pre-A1' : code,
              description: code,
              sortOrder,
            }),
          ),
        ),
      }),
    );
    const routes = [
      '/levels',
      '/admin/content',
      '/admin/content/topics/new',
      '/admin/content/topics/topic-1',
      '/admin/content/entries',
      '/admin/content/entries/entry-1',
      '/admin/content/media',
      '/admin/content/unknown',
    ];
    for (const route of routes) {
      await page.goto(route);
      await expect(page.getByText('Đang tải…', { exact: true })).toHaveCount(0);
      // Admin invalid-path fallback inherits functional icons in its navigation shell.
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const icons = page.locator('svg.lucide');
      expect(await icons.count()).toBeGreaterThan(1);
    }
    await page.goto('/admin/content');
    if (width < 1024) {
      const menu = page.getByRole('button', { name: 'Mở điều hướng' });
      await menu.focus();
      await page.keyboard.press('Enter');
      const sheet = page.getByRole('dialog');
      await expect(sheet).toBeVisible();
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press(i % 2 ? 'Shift+Tab' : 'Tab');
        expect(
          await sheet.evaluate((node) => node.contains(document.activeElement)),
        ).toBe(true);
      }
      await page.keyboard.press('Escape');
      await expect(menu).toBeFocused();
      await menu.click();
      await sheet.getByRole('link', { name: 'Từ & nghĩa' }).click();
      await expect(page).toHaveURL('/admin/content/entries');
      await expect(sheet).toHaveCount(0);
    } else {
      const account = page.getByRole('button', { name: 'Tài khoản' });
      await account.focus();
      await page.keyboard.press('Enter');
      await expect(
        page.getByRole('menuitem', { name: 'Đăng xuất' }),
      ).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(account).toBeFocused();
    }
    expect(admin.calls).toEqual([]);
    expect(admin.unexpected).toEqual([]);
    expect(errors).toEqual([]);
  });
}
