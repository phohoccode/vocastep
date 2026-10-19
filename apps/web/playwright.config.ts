import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './test',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 2,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:3100',
    screenshot: 'off',
    trace: 'off',
    video: 'off',
  },
  projects: [
    { name: 'core', testMatch: /core\.spec\.ts/ },
    {
      name: 'browser',
      testMatch: /(?:journey|admin-workflows)\.spec\.ts/,
      use: { browserName: 'chromium' },
    },
  ],
  // Core tests run in Node and need neither a browser nor a server.
  ...(process.argv.some((arg) => arg === '--project=core')
    ? {}
    : {
        webServer: [
          {
            command: 'node test/api-harness.cjs',
            url: 'http://localhost:3101/api/v1/health',
            reuseExistingServer: false,
            timeout: 60000,
          },
          {
            command: 'pnpm start -p 3100',
            url: 'http://localhost:3100',
            reuseExistingServer: false,
            timeout: 60000,
          },
        ],
      }),
});
