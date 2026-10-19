import { expect, test as base } from '@playwright/test';

// Each journey deliberately exercises HTTP/network failures. Ignore Chromium's
// resource-error messages for those; application exceptions and warnings must fail.
export const test = base.extend<{ browserDiagnostics: void }>({
  browserDiagnostics: [
    async ({ page }, use) => {
      const diagnostics: string[] = [];
      page.on('pageerror', (error) => diagnostics.push(error.message));
      page.on('console', (message) => {
        if (
          ['error', 'warning'].includes(message.type()) &&
          !message.text().startsWith('Failed to load resource:')
        )
          diagnostics.push(message.text());
      });
      await use();
      expect(
        diagnostics,
        'Unexpected browser exceptions/console diagnostics',
      ).toEqual([]);
    },
    { auto: true },
  ],
});
