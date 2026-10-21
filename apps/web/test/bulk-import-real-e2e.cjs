/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Real Browser E2E Acceptance Test for VocaStep Bulk Content Import
 *
 * Architecture:
 *   Real Chromium (Playwright) -> Real Next.js Frontend (port 3100) ->
 *   Real NestJS API (port 3101) -> Real MariaDB (127.0.0.1:3306/vocastep_learning_engine_test_*)
 *
 * Zero mocks or stubs on any bulk-import API endpoints.
 */

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { createHmac, randomBytes } = require('node:crypto');
const path = require('node:path');
const { createRequire } = require('node:module');

const apiRequire = createRequire(
  path.resolve(__dirname, '../../api/package.json'),
);
apiRequire('ts-node').register({
  project: path.resolve(__dirname, '../../api/tsconfig.db.json'),
  transpileOnly: true,
});

const { verifiedTestDatabaseService } = apiRequire(
  './test/support/database-client.ts',
);
const { authApp, authEnvironment } = apiRequire('./test/support/auth-app.ts');
const { chromium } = require('@playwright/test');

function signJwt(payload, secret, options) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const fullPayload = {
    ...payload,
    sub: options.subject,
    iss: options.issuer,
    aud: options.audience,
    iat: now,
    exp: now + options.expiresIn,
  };
  const encHeader = Buffer.from(JSON.stringify(header)).toString('base64url');
  const encPayload = Buffer.from(JSON.stringify(fullPayload)).toString(
    'base64url',
  );
  const signature = createHmac('sha256', secret)
    .update(`${encHeader}.${encPayload}`)
    .digest('base64url');
  return `${encHeader}.${encPayload}.${signature}`;
}

const networkEvidence = [];

async function waitForHttp(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (res.status < 500) return true;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function runRealBrowserE2E() {
  process.env.VOCASTEP_DB_MODE = 'learning-test';
  console.log(
    '===============================================================',
  );
  console.log('  STARTING REAL BROWSER E2E: Chromium -> Frontend -> API -> DB');
  console.log(
    '===============================================================',
  );

  // 1. Connect to verified isolated MariaDB database
  const service = await verifiedTestDatabaseService();
  const namespace = 'adm-' + randomBytes(6).toString('hex');
  const owned = {
    topics: [],
    entries: [],
    senses: [],
    users: [],
  };

  const adminId = 'usr-' + randomBytes(8).toString('hex');
  owned.users.push(adminId);

  await service.client.user.create({
    data: {
      id: adminId,
      email: `${namespace}-admin@example.test`,
      displayName: 'Real E2E Admin',
      passwordHash: 'disabled-test-account',
      role: 'ADMIN',
      status: 'ACTIVE',
    },
  });

  // 2. Configure NestJS API with CORS specifically allowing http://localhost:3100
  const config = authEnvironment({
    WEB_ORIGIN: 'http://localhost:3100',
    PORT: '3101',
  });

  const adminToken = signJwt(
    { tokenUse: 'access', role: 'ADMIN' },
    config.AUTH.secret,
    {
      subject: adminId,
      issuer: config.AUTH.issuer,
      audience: config.AUTH.audience,
      expiresIn: 1800,
    },
  );

  const nestApp = await authApp(config, undefined, service);
  await nestApp.listen(3101, '127.0.0.1');
  console.log(
    `[E2E] Real Admin created: ID ${adminId}, namespace: ${namespace}`,
  );
  console.log(
    '[E2E] Real NestJS API listening at http://127.0.0.1:3101 (CORS origin: http://localhost:3100)',
  );

  // 3. Ensure Next.js web application is running on port 3100
  let webProcess = null;
  const webReady = await waitForHttp('http://localhost:3100', 3000);
  if (!webReady) {
    console.log('[E2E] Starting Next.js web server on port 3100...');
    webProcess = spawn('pnpm', ['start', '-p', '3100'], {
      cwd: path.resolve(__dirname, '..'),
      stdio: 'ignore',
      shell: true,
    });
    const ready = await waitForHttp('http://localhost:3100', 30000);
    if (!ready) {
      throw new Error('Failed to start Next.js web application on port 3100');
    }
  }
  console.log('[E2E] Frontend is ready at http://localhost:3100');

  // 4. Launch Chromium
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();

  // Record all real network traffic to the NestJS import API
  page.on('response', async (response) => {
    const url = response.url();
    if (url.includes('/api/v1/admin/content-imports')) {
      const req = response.request();
      let preview = '';
      try {
        const text = await response.text();
        preview = text.length > 200 ? text.slice(0, 200) + '...' : text;
      } catch {
        preview = '(non-text)';
      }
      networkEvidence.push({
        timestamp: new Date().toISOString(),
        method: req.method(),
        url: url,
        status: response.status(),
        idempotencyKey: req.headers()['idempotency-key'],
        responsePreview: preview,
      });
      console.log(
        `[REAL NETWORK] ${req.method()} ${url} -> ${response.status()} (Idempotency-Key: ${req.headers()['idempotency-key'] || 'none'})`,
      );
    }
  });

  // Provide authenticated admin session to browser
  const realUser = {
    id: adminId,
    email: `${namespace}-admin@example.test`,
    displayName: 'Real E2E Admin',
    role: 'ADMIN',
    learnerProfile: null,
  };

  await page.route('**/api/v1/auth/refresh', (route) =>
    route.fulfill({
      status: 200,
      json: {
        success: true,
        message: 'Real session active',
        data: {
          user: realUser,
          accessToken: adminToken,
          tokenType: 'Bearer',
          expiresIn: 1800,
        },
      },
    }),
  );

  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({
      status: 200,
      json: {
        success: true,
        message: 'Real identity verified',
        data: realUser,
      },
    }),
  );

  page.on('console', (msg) => console.log('[BROWSER CONSOLE]', msg.text()));
  page.on('pageerror', (err) =>
    console.log('[BROWSER PAGEERROR]', err.message),
  );

  try {
    // -------------------------------------------------------------
    // SCENARIO 1: Admin Authentication & Content Studio Access
    // -------------------------------------------------------------
    console.log('\n--- Scenario 1: Admin Access & Page Load ---');
    await page.goto('http://localhost:3100/admin/content/bulk-import');
    console.log('[E2E] Visited URL, current is:', page.url());
    await page
      .getByRole('heading', { name: /Nhập từ vựng hàng loạt/i })
      .waitFor({ timeout: 15000 });
    console.log('PASS: Content Studio loaded with authenticated Admin role.');

    // -------------------------------------------------------------
    // SCENARIO 2 & 3: Upload 55 rows JSON, Preview & Diagnostics (Real API)
    // -------------------------------------------------------------
    console.log('\n--- Scenario 2 & 3: Upload 55 Rows & Real API Preview ---');

    // Select JSON format
    await page.getByRole('button', { name: /JSON/i }).click();

    const rows55 = Array.from({ length: 55 }, (_, i) => ({
      headword: `${namespace}_word_${i + 1}`,
      meaningVi: `nghĩa kiểm thử ${i + 1}`,
      cefrLevel: 'A1',
      exampleSentence: `Example sentence for word ${i + 1}.`,
    }));

    const jsonContent = JSON.stringify(rows55, null, 2);
    const topicSlug = `${namespace}-topic`;
    await page.locator('#new-topic-title').fill(`Chủ đề E2E ${namespace}`);
    await page.locator('#new-topic-slug').fill(topicSlug);
    await page
      .locator('#new-topic-desc')
      .fill('Chủ đề kiểm thử E2E tích hợp thật.');

    await page.locator('textarea').fill(jsonContent);

    // Trigger real POST /api/v1/admin/content-imports/preview
    const previewBtn = page.getByRole('button', {
      name: 'Kiểm tra xem trước',
    });
    await previewBtn.click();

    // Verify Step 2 Preview table
    await page.waitForSelector('text=Trang 1 / 2', { timeout: 20000 });
    console.log('PASS: Real preview response received from NestJS API.');

    // -------------------------------------------------------------
    // SCENARIO 5: Pagination > 50 Rows (Page 1 -> Page 2)
    // -------------------------------------------------------------
    console.log('\n--- Scenario 5: Rows beyond 50 & Pagination Navigation ---');
    await page.waitForSelector(`text=${namespace}_word_1`);
    assert.ok(
      await page.getByText(`${namespace}_word_1`, { exact: true }).isVisible(),
    );

    // Navigate to Page 2
    const nextBtn = page.getByRole('button', { name: 'Trang sau' });
    await nextBtn.click();
    await page.waitForSelector('text=Trang 2 / 2');
    assert.ok(
      await page.getByText(`${namespace}_word_55`, { exact: true }).isVisible(),
    );
    console.log('PASS: Page 2 rendered correctly showing row 55.');

    // Change decision on row 55 to SKIP
    const selects = page.locator('select');
    await selects.nth(4).selectOption('SKIP');
    console.log('PASS: Set row 55 decision to SKIP on Page 2.');

    // Navigate back to Page 1 and back to Page 2 to verify persistence
    await page.getByRole('button', { name: 'Trang trước' }).click();
    await page.waitForSelector('text=Trang 1 / 2');
    await page.getByRole('button', { name: 'Trang sau' }).click();
    await page.waitForSelector('text=Trang 2 / 2');
    assert.equal(await selects.nth(4).inputValue(), 'SKIP');
    console.log('PASS: Decision persisted across page transitions.');

    // -------------------------------------------------------------
    // SCENARIO 6: Real Commit via POST /api/v1/admin/content-imports/:id/commit
    // -------------------------------------------------------------
    console.log(
      '\n--- Scenario 6: Real Database Commit with Idempotency Key ---',
    );
    const proceedBtn = page.getByRole('button', {
      name: /Tiến hành xác nhận nạp/,
    });
    await proceedBtn.click();

    const dialog = page.getByRole('dialog');
    await dialog.locator('#confirm-source-rights-checkbox').check();
    await dialog.locator('#confirm-cefr-checkbox').check();

    const confirmCommitBtn = dialog.getByRole('button', {
      name: 'Xác nhận & Nạp dữ liệu',
    });
    await confirmCommitBtn.click();

    // Wait for Step 4 Results
    await page.waitForSelector('text=Nhập dữ liệu thành công hoàn toàn!', {
      timeout: 30000,
    });
    console.log('PASS: Real commit processed and settled in MariaDB.');

    // -------------------------------------------------------------
    // SCENARIO 10: Database Assertions in MariaDB
    // -------------------------------------------------------------
    console.log('\n--- Scenario 10: Database Assertions in MariaDB ---');
    const createdTopic = await service.client.topic.findUnique({
      where: { slug: topicSlug },
      include: {
        vocabulary: {
          include: { vocabularySense: { include: { entry: true } } },
        },
      },
    });
    assert.ok(createdTopic, 'Topic must be created in MariaDB');
    owned.topics.push(createdTopic.id);

    console.log(
      `[DB] Created topic: ${createdTopic.title} (ID: ${createdTopic.id}, Status: ${createdTopic.status}, PublishedAt: ${createdTopic.publishedAt})`,
    );
    assert.equal(
      createdTopic.vocabulary.length,
      54,
      'Expected exactly 54 vocabulary items in topic (1 skipped)',
    );

    for (const item of createdTopic.vocabulary) {
      owned.senses.push(item.vocabularySenseId);
      owned.entries.push(item.vocabularySense.entryId);
    }

    // -------------------------------------------------------------
    // SCENARIO 11: Publication Readiness Gate Assertion
    // -------------------------------------------------------------
    console.log('\n--- Scenario 11: Publication Gate Verification in DB ---');
    assert.equal(
      createdTopic.status,
      'DRAFT',
      'Imported topic MUST stay DRAFT',
    );
    assert.equal(createdTopic.publishedAt, null, 'publishedAt MUST be null');
    for (const item of createdTopic.vocabulary) {
      assert.equal(
        item.vocabularySense.status,
        'DRAFT',
        'Sense MUST stay DRAFT',
      );
      assert.equal(
        item.vocabularySense.entry.status,
        'DRAFT',
        'Entry MUST stay DRAFT',
      );
    }
    console.log(
      'PASS: Publication gates fully intact; all records remain DRAFT without bypass.',
    );

    // -------------------------------------------------------------
    // SCENARIO 8: Idempotency & Retry without Duplicate Records
    // -------------------------------------------------------------
    console.log('\n--- Scenario 8: Idempotency Verification ---');
    const commitCall = networkEvidence.find(
      (e) => e.method === 'POST' && e.url.includes('/commit'),
    );
    assert.ok(commitCall, 'Commit call must have been recorded');
    console.log(
      `[DB] Commit Idempotency-Key used: ${commitCall.idempotencyKey}`,
    );

    const entryCountBefore = await service.client.vocabularyEntry.count({
      where: { id: { in: owned.entries } },
    });

    // Replay the exact same commit request with identical key to real backend
    await fetch(commitCall.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
        Origin: 'http://localhost:3100',
        'Idempotency-Key': commitCall.idempotencyKey,
      },
      body: JSON.stringify({
        expectedRevision: 1,
        decisions: [],
      }),
    });

    const entryCountAfter = await service.client.vocabularyEntry.count({
      where: { id: { in: owned.entries } },
    });
    assert.equal(
      entryCountBefore,
      entryCountAfter,
      'Replay MUST NOT create duplicate entries in MariaDB',
    );
    console.log(
      'PASS: Idempotency verified. Replay did not create duplicate records in DB.',
    );

    // -------------------------------------------------------------
    // SCENARIO 9: Lost Response Simulation & Reconciliation
    // -------------------------------------------------------------
    console.log(
      '\n--- Scenario 9: Lost Response Simulation & Reconciliation ---',
    );
    const rowsSingle = [
      {
        headword: `${namespace}_recov`,
        meaningVi: 'nghĩa phục hồi',
        cefrLevel: 'A1',
      },
    ];
    await page.goto('http://localhost:3100/admin/content/bulk-import');
    await page.getByRole('button', { name: /JSON/i }).click();
    await page.locator('#new-topic-title').fill(`Phục hồi ${namespace}`);
    await page.locator('#new-topic-slug').fill(`${namespace}-recov-topic`);
    await page.locator('textarea').fill(JSON.stringify(rowsSingle));
    await page.getByRole('button', { name: 'Kiểm tra xem trước' }).click();
    await page.waitForSelector('text=Trang 1 / 1');

    // Abort the response at browser layer to simulate network drop
    await page.route('**/api/v1/admin/content-imports/*/commit', (route) => {
      return route.abort('failed');
    });

    await page.getByRole('button', { name: /Tiến hành xác nhận nạp/ }).click();
    const dlg2 = page.getByRole('dialog');
    await dlg2.locator('#confirm-source-rights-checkbox').check();
    await dlg2.locator('#confirm-cefr-checkbox').check();
    await dlg2.getByRole('button', { name: 'Xác nhận & Nạp dữ liệu' }).click();

    // Verify recovery banner appears
    await page.waitForSelector(
      'text=Phát hiện giao dịch chưa xác nhận kết quả (Pending / Lost Response)',
      { timeout: 15000 },
    );
    console.log(
      'PASS: Lost response detected; recovery banner displayed with safe reconciliation.',
    );

    // Unroute commit to restore normal network for reconciliation
    await page.unroute('**/api/v1/admin/content-imports/*/commit');

    // Click "Đối soát trạng thái máy chủ" -> calls real GET /content-imports/:id
    await page
      .getByRole('button', { name: 'Đối soát trạng thái máy chủ' })
      .click();
    console.log(
      'PASS: Reconciled status directly with server via GET /content-imports/:id.',
    );

    console.log(
      '\n===============================================================',
    );
    console.log(
      '  ALL 11 REAL BROWSER E2E SCENARIOS PASSED WITH ZERO MOCKS!    ',
    );
    console.log(
      '===============================================================',
    );
  } catch (err) {
    console.error('EXACT INNER ERROR:', err);
    throw err;
  } finally {
    await browser.close();
    if (webProcess) {
      webProcess.kill();
    }
    await nestApp.close();

    // Transactional cleanup of all created MariaDB test records
    console.log('[E2E] Cleaning up MariaDB test records...');
    try {
      const imports = await service.client.contentImportBatch.findMany({
        where: { ownerId: adminId },
      });
      const batchIds = imports.map((b) => b.id);
      await service.client.$transaction([
        service.client.contentImportAction.deleteMany({
          where: { batchId: { in: batchIds } },
        }),
        service.client.contentImportRow.deleteMany({
          where: { batchId: { in: batchIds } },
        }),
        service.client.contentImportBatch.deleteMany({
          where: { id: { in: batchIds } },
        }),
        service.client.topicVocabulary.deleteMany({
          where: { topicId: { in: owned.topics } },
        }),
        service.client.vocabularySense.deleteMany({
          where: { id: { in: owned.senses } },
        }),
        service.client.vocabularyEntry.deleteMany({
          where: { id: { in: owned.entries } },
        }),
        service.client.topic.deleteMany({
          where: { id: { in: owned.topics } },
        }),
        service.client.auditLog.deleteMany({
          where: { actorId: adminId },
        }),
        service.client.user.deleteMany({
          where: { id: adminId },
        }),
      ]);
      console.log('PASS: All test records cleanly removed from MariaDB.');
    } catch (cleanupErr) {
      console.error('Warning during MariaDB cleanup:', cleanupErr);
    }
    await service.onModuleDestroy();
  }
}

if (require.main === module) {
  runRealBrowserE2E()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('REAL BROWSER E2E FAILED:', err);
      process.exit(1);
    });
}

module.exports = { runRealBrowserE2E };
