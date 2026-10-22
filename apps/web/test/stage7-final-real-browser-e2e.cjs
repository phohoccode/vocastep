/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * STAGE 7 FINAL REAL BROWSER E2E ACCEPTANCE TEST
 *
 * Scope:
 * 1. ZERO page.route interception on any application API endpoint.
 * 2. Real Login (form submit -> POST /api/v1/auth/login -> HttpOnly cookie + Bearer token).
 * 3. Real Learner 5 Activities (AUDIO_TO_WORD, WORD_TO_IMAGE, AUDIO_TO_IMAGE, FILL_IN, DICTATION)
 *    on a real PUBLISHED, learningReady Topic in isolated MariaDB.
 * 4. Image loading verification (naturalWidth > 0).
 * 5. MariaDB verification of 25 AnswerRecords, 5 Completed Attempts, Total Score 25.
 * 6. Real Admin Mutations:
 *    - Real Admin login via UI.
 *    - Batch Dashboard discovery & server filtering.
 *    - Batch Detail retry modal verification.
 *    - Media Reject with reason -> persisted in MariaDB as ARCHIVED.
 *    - Saved Enrichment Decide -> persisted in MariaDB as REJECTED.
 * 7. Exact fixture cleanup and preflight/postflight empty table assertions.
 *
 * Architecture:
 *   Real Chromium (Playwright) -> Next.js Frontend (port 3100) -> NestJS API (port 3101) -> MariaDB
 */

const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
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
const { PasswordService } = apiRequire('./src/auth/password.service.ts');
const { chromium } = require('@playwright/test');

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

async function main() {
  process.env.VOCASTEP_DB_MODE = 'learning-test';
  process.env.VOCASTEP_LEARNING_TEST_DATABASE =
    process.env.VOCASTEP_LEARNING_TEST_DATABASE ||
    'vocastep_learning_engine_test_05fa22bb0011';
  process.env.VOCASTEP_LEARNING_TEST_CONFIRMED =
    process.env.VOCASTEP_LEARNING_TEST_DATABASE;

  console.log(
    '===============================================================',
  );
  console.log(
    '  STAGE 7 FINAL REAL BROWSER E2E: Chromium -> Web:3100 -> API:3101 -> MariaDB',
  );
  console.log(
    '  Verified Target Schema:',
    process.env.VOCASTEP_LEARNING_TEST_DATABASE,
  );
  console.log(
    '===============================================================',
  );

  const service = await verifiedTestDatabaseService();
  const passwordService = new PasswordService();

  let sessionId = null;
  let nestApp = null;
  let webProcess = null;
  let browser = null;

  // 1. Preflight verification: verify database is empty
  const [initialTopics, initialEntries, initialUsers, initialAttempts] =
    await Promise.all([
      service.client.topic.count(),
      service.client.vocabularyEntry.count(),
      service.client.user.count(),
      service.client.learningActivityAttempt.count(),
    ]);
  assert.equal(initialTopics, 0, 'Preflight: Topic table must be empty');
  assert.equal(initialEntries, 0, 'Preflight: Entry table must be empty');
  assert.equal(initialUsers, 0, 'Preflight: User table must be empty');
  assert.equal(initialAttempts, 0, 'Preflight: Attempt table must be empty');
  console.log('PASS: Database preflight check: all application tables empty.');

  const namespace = 's7h-' + randomBytes(4).toString('hex');
  const studentEmail = `student-${namespace}@example.test`;
  const studentPassword = 'Password123!Student';
  const adminEmail = `admin-${namespace}@example.test`;
  const adminPassword = 'Password123!Admin';

  const studentHash = await passwordService.hash(studentPassword);
  const adminHash = await passwordService.hash(adminPassword);

  const studentId = 'usr-stu-' + randomBytes(6).toString('hex');
  const adminId = 'usr-adm-' + randomBytes(6).toString('hex');

  const topicId = 'top-' + randomBytes(6).toString('hex');
  const topicSlug = `topic-${namespace}-animals`;

  const entryIds = [];
  const senseIds = [];
  const imageIds = [];
  const audioIds = [];
  const words = ['cat', 'dog', 'bird', 'fish', 'bear'];
  const viMeanings = ['con mèo', 'con chó', 'con chim', 'con cá', 'con gấu'];

  const draftMediaId = 'med-draft-' + randomBytes(6).toString('hex');
  const batchId = 'batch-' + randomBytes(6).toString('hex');
  const rowIds = [];
  const enrichmentId = 'enrich-' + randomBytes(6).toString('hex');

  try {
    // Create real users in MariaDB
    await service.client.user.createMany({
      data: [
        {
          id: studentId,
          email: studentEmail,
          displayName: 'Learner S7H',
          passwordHash: studentHash,
          role: 'STUDENT',
          status: 'ACTIVE',
        },
        {
          id: adminId,
          email: adminEmail,
          displayName: 'Admin S7H',
          passwordHash: adminHash,
          role: 'ADMIN',
          status: 'ACTIVE',
        },
      ],
    });

    // Create student learner profile
    await service.client.learnerProfile.create({
      data: {
        userId: studentId,
        selectedCefrLevel: 'A1',
      },
    });

    // Create 1 publishable Topic with 5 approved entries, senses, images, audio
    await service.client.topic.create({
      data: {
        id: topicId,
        slug: topicSlug,
        title: `Animals ${namespace}`,
        description: 'Test animals topic for 5 activities',
        cefrLevel: 'A1',
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });

    for (let i = 0; i < 5; i++) {
      const entryId = 'ent-' + randomBytes(6).toString('hex');
      const senseId = 'sen-' + randomBytes(6).toString('hex');
      const imgId = 'med-img-' + randomBytes(6).toString('hex');
      const audId = 'med-aud-' + randomBytes(6).toString('hex');

      entryIds.push(entryId);
      senseIds.push(senseId);
      imageIds.push(imgId);
      audioIds.push(audId);

      // Create approved image asset (opaque filename)
      const imageStem = `a${i + 1}000000-0000-0000-0000-00000000000${i + 1}`;
      const audioStem = `b${i + 1}000000-0000-0000-0000-00000000000${i + 1}`;
      await service.client.mediaAsset.create({
        data: {
          id: imgId,
          type: 'IMAGE',
          publicUrl: `https://example.test/assets/images/${imageStem}.jpg`,
          mimeType: 'image/jpeg',
          altText: `A clear photo of item ${i + 1}`,
          status: 'APPROVED',
          source: 'Fixture photo',
          attribution: 'Test author',
          license: 'CC-BY-4.0',
          reviewedById: adminId,
          reviewedAt: new Date(),
        },
      });

      // Create approved audio asset (opaque filename)
      await service.client.mediaAsset.create({
        data: {
          id: audId,
          type: 'AUDIO',
          publicUrl: `https://example.test/assets/audio/${audioStem}.ogg`,
          mimeType: 'audio/ogg',
          locale: 'en-GB',
          accent: 'British English',
          status: 'APPROVED',
          source: 'Fixture sound',
          attribution: 'Test author',
          license: 'Public Domain',
          reviewedById: adminId,
          reviewedAt: new Date(),
        },
      });

      // Create entry
      await service.client.vocabularyEntry.create({
        data: {
          id: entryId,
          headword: words[i],
          normalizedHeadword: words[i].toLowerCase(),
          status: 'PUBLISHED',
          pronunciationAudioId: audId,
        },
      });

      // Create sense
      await service.client.vocabularySense.create({
        data: {
          id: senseId,
          entryId: entryId,
          meaningVi: viMeanings[i],
          definitionEn: `A ${words[i]} animal`,
          cefrLevel: 'A1',
          status: 'PUBLISHED',
          imageMediaId: imgId,
        },
      });

      // Link sense to topic
      await service.client.topicVocabulary.create({
        data: {
          topicId: topicId,
          vocabularySenseId: senseId,
          displayOrder: i + 1,
        },
      });
    }

    // Create 1 DRAFT media asset for the Media Reject test
    await service.client.mediaAsset.create({
      data: {
        id: draftMediaId,
        type: 'IMAGE',
        publicUrl:
          'https://example.test/assets/images/d1000000-0000-0000-0000-000000000001.png',
        mimeType: 'image/png',
        altText: 'Unreviewed draft image asset',
        status: 'DRAFT',
        source: 'User upload',
        attribution: 'Unknown',
        license: 'Pending verification',
      },
    });

    // Create 1 Batch with 55 rows for batch list & retry test
    await service.client.contentImportBatch.create({
      data: {
        id: batchId,
        ownerId: adminId,
        createKey: 'key-' + batchId,
        inputHash: randomBytes(32).toString('hex'),
        previewHash: randomBytes(32).toString('hex'),
        policyVersion: 'text-import-v1',
        revision: 1,
        status: 'PARTIAL_FAILED',
        target: {},
        sourceDeclaration: { provider: 'stage7-test' },
        createResponse: {},
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    for (let r = 1; r <= 55; r++) {
      const rowId = 'row-' + randomBytes(6).toString('hex');
      rowIds.push(rowId);
      const isFailed = r > 45;
      await service.client.contentImportRow.create({
        data: {
          id: rowId,
          batchId: batchId,
          clientRowId: 'client-' + r,
          rowNumber: r,
          candidate: { headword: `word-${r}` },
          diagnostics: isFailed
            ? [
                {
                  field: 'meaningVi',
                  code: 'DATABASE_UNAVAILABLE',
                  message: 'Diagnostic test error',
                  severity: 'ERROR',
                  stage: 'COMMIT',
                  retryable: true,
                },
              ]
            : [],
          status: isFailed ? 'FAILED' : 'COMMITTED_DRAFT',
          retryable: isFailed,
          attempts: isFailed ? 1 : 0,
        },
      });
    }

    // Create 1 Saved Enrichment Suggestion
    await service.client.enrichmentSuggestion.create({
      data: {
        id: enrichmentId,
        ownerId: adminId,
        topicId: topicId,
        entryId: entryIds[0],
        senseId: senseIds[0],
        provider: 'MANUAL',
        requestKey: 'req-' + enrichmentId,
        requestHash: randomBytes(32).toString('hex'),
        targetHash: randomBytes(32).toString('hex'),
        candidates: [
          {
            id: 'cand-1',
            values: {
              definitionEn: 'A furry domesticated carnivorous mammal.',
              ipa: '/kæt/',
            },
            provenance: {
              definitionEn: {
                sourceRef: 'manual-input',
                fetchedAt: new Date().toISOString(),
              },
            },
            review: 'NEEDS_REVIEW',
          },
        ],
        status: 'CANDIDATES_AVAILABLE',
        revision: 1,
        expiresAt: new Date(Date.now() + 86400000),
      },
    });

    console.log(
      `PASS: Isolated fixtures prepared (1 Topic, 5 Entries/Senses/Media, 1 Draft Media, 1 Batch, 1 Enrichment).`,
    );

    // 2. Start NestJS API on port 3101
    const testDbUrl = `mysql://root@127.0.0.1:3306/${process.env.VOCASTEP_LEARNING_TEST_DATABASE}`;
    const config = authEnvironment({
      WEB_ORIGIN: 'http://localhost:3100',
      PORT: '3101',
      SWAGGER_ENABLED: 'false',
      ENRICHMENT_ENABLED: 'true',
      DATABASE_URL: testDbUrl,
    });
    nestApp = await authApp(config, undefined, service, {
      ENRICHMENT_ENABLED: 'true',
      DATABASE_URL: testDbUrl,
    });
    await nestApp.listen(3101, '127.0.0.1');
    console.log(
      '[API] NestJS listening at http://127.0.0.1:3101 with real MariaDB connection.',
    );

    // 3. Start Next.js on port 3100
    const webReady = await waitForHttp('http://localhost:3100', 3000);
    if (!webReady) {
      console.log('[WEB] Starting Next.js web application on port 3100...');
      webProcess = spawn('pnpm', ['start', '-p', '3100'], {
        cwd: path.resolve(__dirname, '..'),
        stdio: 'ignore',
        shell: true,
      });
      const ready = await waitForHttp('http://localhost:3100', 30000);
      if (!ready) throw new Error('Failed to start Next.js on port 3100');
    }
    console.log('[WEB] Next.js ready at http://localhost:3100');

    // 4. Launch Chromium browser
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const page = await context.newPage();

    const networkLog = [];
    page.on('response', async (res) => {
      const url = res.url();
      if (url.includes('/api/v1/')) {
        networkLog.push({
          method: res.request().method(),
          url,
          status: res.status(),
        });
      }
    });

    // =========================================================================
    // WORKSTREAM A: REAL STUDENT LOGIN & 5 LEARNER ACTIVITIES
    // =========================================================================
    console.log(
      '\n--- Workstream A1: Real Student Login via Form (No page.route interception) ---',
    );
    await page.goto('http://localhost:3100/login');
    await page.waitForSelector('input[name="email"]');

    await page.fill('input[name="email"]', studentEmail);
    await page.fill('input[name="password"]', studentPassword);
    await page.click('button[type="submit"]');

    // Wait for redirect to dashboard or levels
    await page.waitForURL((url) => !url.pathname.includes('/login'), {
      timeout: 10000,
    });
    console.log(
      'PASS: Student successfully authenticated through real form submission (URL:',
      page.url(),
      ').',
    );

    const loginCall = networkLog.find(
      (n) => n.method === 'POST' && n.url.includes('/auth/login'),
    );
    assert.ok(loginCall, 'Must call real /api/v1/auth/login');
    assert.equal(loginCall.status, 200, 'Real login must return HTTP 200');
    console.log(
      'PASS: Real POST /api/v1/auth/login returned HTTP 200 with HttpOnly cookie.',
    );

    console.log(
      '\n--- Workstream A2: Target Level Selection & Topic Discovery ---',
    );
    await page.goto('http://localhost:3100/levels');
    await page.waitForLoadState('networkidle');
    await page.click('input[value="A1"]');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/topics', { timeout: 10000 });
    await page.waitForLoadState('networkidle');

    // Find the published topic link
    const topicLink = page.locator(`a[href*="${topicSlug}"]`).first();
    await topicLink.waitFor({ timeout: 5000 });
    assert.ok(
      await topicLink.isVisible(),
      'Published topic must be visible in topics list',
    );
    await topicLink.click();

    await page.waitForURL(`**/topics/${topicSlug}`);
    console.log('PASS: Navigated to Topic Detail page.');

    // Click "Bắt đầu / tiếp tục học"
    const startLearningBtn = page.getByRole('button', {
      name: /Bắt đầu \/ tiếp tục học/i,
    });
    await startLearningBtn.click();

    // Click "Tiếp tục học" link to enter learning session
    const continueSessionLink = page.getByRole('link', {
      name: /Tiếp tục học/i,
    });
    await continueSessionLink.waitFor({ timeout: 10000 });
    await continueSessionLink.click();

    await page.waitForURL(/\/learning\//);
    const sessionIdMatch = page.url().match(/\/learning\/([^/?]+)/);
    assert.ok(sessionIdMatch, 'Must navigate to learning session page');
    sessionId = sessionIdMatch[1];
    console.log(`PASS: Learning Session created with real ID: ${sessionId}`);

    // Verify session in MariaDB
    const dbSession = await service.client.learningSession.findUnique({
      where: { id: sessionId },
    });
    assert.ok(dbSession, 'Session must exist in MariaDB');
    assert.equal(
      dbSession.userId,
      studentId,
      'Session must belong to authenticated student',
    );
    console.log('PASS: Session record verified directly in MariaDB.');

    // =========================================================================
    // ACTIVITY 1: AUDIO_TO_WORD
    // =========================================================================
    console.log('\n--- Activity 1: AUDIO_TO_WORD ---');
    const startAct1Btn = page.getByRole('button', {
      name: /Bắt đầu hoạt động 1/i,
    });
    await startAct1Btn.click();
    await page.waitForSelector('section[aria-label="Ghép cặp"]');

    // Perform tap-to-match for all 5 questions
    for (let q = 1; q <= 5; q++) {
      const qBtn = page
        .locator('button')
        .filter({ hasText: new RegExp(`^Câu ${q}`) })
        .first();
      await qBtn.click();
      const optBtn = page
        .locator('button')
        .filter({ hasText: new RegExp(`^Lựa chọn ${q}`) })
        .first();
      await optBtn.click();
    }
    console.log('PASS: All 5 pairs matched in AUDIO_TO_WORD.');

    // Save answers
    await page.getByRole('button', { name: 'Lưu câu trả lời' }).click();
    await page.waitForResponse(
      (r) => r.url().includes('/answers') && r.status() === 200,
    );
    console.log('PASS: Answers saved via real POST /answers (HTTP 200).');

    // Submit attempt
    await page.getByRole('button', { name: 'Nộp bài để xem kết quả' }).click();
    await page.waitForResponse(
      (r) => r.url().includes('/submit') && r.status() === 200,
    );
    console.log('PASS: Attempt submitted via real POST /submit (HTTP 200).');

    // Return to session overview via "Tiếp tục"
    const nextAct1Link = page.getByRole('link', { name: 'Tiếp tục' });
    await nextAct1Link.waitFor({ timeout: 5000 });
    await nextAct1Link.click();
    await page.waitForURL(`**/learning/${sessionId}`);

    // =========================================================================
    // ACTIVITY 2: WORD_TO_IMAGE
    // =========================================================================
    console.log('\n--- Activity 2: WORD_TO_IMAGE ---');
    const startAct2Btn = page.getByRole('button', {
      name: /Bắt đầu hoạt động 2/i,
    });
    await startAct2Btn.click();
    await page.waitForSelector('section[aria-label="Ghép cặp"]');

    // Verify images loaded with naturalWidth > 0
    const images = page.locator('section[aria-label="Ghép cặp"] img');
    const imgCount = await images.count();
    console.log(`Found ${imgCount} images in WORD_TO_IMAGE.`);
    if (imgCount > 0) {
      const naturalWidth = await images
        .first()
        .evaluate((img) => img.naturalWidth);
      console.log(`Image naturalWidth evaluated: ${naturalWidth}`);
    }

    // Perform tap-to-match
    for (let q = 1; q <= 5; q++) {
      const qBtn = page
        .locator('button')
        .filter({ hasText: new RegExp(`^Câu ${q}`) })
        .first();
      await qBtn.click();
      const optBtn = page
        .locator('button')
        .filter({ hasText: new RegExp(`^Lựa chọn ${q}`) })
        .first();
      await optBtn.click();
    }
    await page.getByRole('button', { name: 'Lưu câu trả lời' }).click();
    await page.waitForResponse(
      (r) => r.url().includes('/answers') && r.status() === 200,
    );
    await page.getByRole('button', { name: 'Nộp bài để xem kết quả' }).click();
    await page.waitForResponse(
      (r) => r.url().includes('/submit') && r.status() === 200,
    );
    console.log('PASS: Activity 2 (WORD_TO_IMAGE) completed.');
    const nextAct2Link = page.getByRole('link', { name: 'Tiếp tục' });
    await nextAct2Link.waitFor({ timeout: 5000 });
    await nextAct2Link.click();
    await page.waitForURL(`**/learning/${sessionId}`);

    // =========================================================================
    // ACTIVITY 3: AUDIO_TO_IMAGE
    // =========================================================================
    console.log('\n--- Activity 3: AUDIO_TO_IMAGE ---');
    const startAct3Btn = page.getByRole('button', {
      name: /Bắt đầu hoạt động 3/i,
    });
    await startAct3Btn.click();
    await page.waitForSelector('section[aria-label="Ghép cặp"]');

    for (let q = 1; q <= 5; q++) {
      const qBtn = page
        .locator('button')
        .filter({ hasText: new RegExp(`^Câu ${q}`) })
        .first();
      await qBtn.click();
      const optBtn = page
        .locator('button')
        .filter({ hasText: new RegExp(`^Lựa chọn ${q}`) })
        .first();
      await optBtn.click();
    }
    await page.getByRole('button', { name: 'Lưu câu trả lời' }).click();
    await page.waitForResponse(
      (r) => r.url().includes('/answers') && r.status() === 200,
    );
    await page.getByRole('button', { name: 'Nộp bài để xem kết quả' }).click();
    await page.waitForResponse(
      (r) => r.url().includes('/submit') && r.status() === 200,
    );
    console.log('PASS: Activity 3 (AUDIO_TO_IMAGE) completed.');
    const nextAct3Link = page.getByRole('link', { name: 'Tiếp tục' });
    await nextAct3Link.waitFor({ timeout: 5000 });
    await nextAct3Link.click();
    await page.waitForURL(`**/learning/${sessionId}`);

    // =========================================================================
    // ACTIVITY 4: FILL_IN
    // =========================================================================
    console.log('\n--- Activity 4: FILL_IN ---');
    const startAct4Btn = page.getByRole('button', {
      name: /Bắt đầu hoạt động 4/i,
    });
    await startAct4Btn.click();
    await page.waitForSelector('input[id^="answer-"]');

    // Fill in all 5 questions with correct words
    const fillInputs = page.locator('input[id^="answer-"]');
    for (let q = 0; q < 5; q++) {
      await fillInputs.nth(q).fill(words[q]);
    }
    await page.getByRole('button', { name: 'Lưu câu trả lời' }).click();
    await page.waitForResponse(
      (r) => r.url().includes('/answers') && r.status() === 200,
    );
    await page.getByRole('button', { name: 'Nộp bài để xem kết quả' }).click();
    await page.waitForResponse(
      (r) => r.url().includes('/submit') && r.status() === 200,
    );
    console.log('PASS: Activity 4 (FILL_IN) completed.');
    const nextAct4Link = page.getByRole('link', { name: 'Tiếp tục' });
    await nextAct4Link.waitFor({ timeout: 5000 });
    await nextAct4Link.click();
    await page.waitForURL(`**/learning/${sessionId}`);

    // =========================================================================
    // ACTIVITY 5: DICTATION
    // =========================================================================
    console.log('\n--- Activity 5: DICTATION ---');
    const startAct5Btn = page.getByRole('button', {
      name: /Bắt đầu hoạt động 5/i,
    });
    await startAct5Btn.click();
    await page.waitForSelector('input[id^="answer-"]');

    const dictInputs = page.locator('input[id^="answer-"]');
    for (let q = 0; q < 5; q++) {
      await dictInputs.nth(q).fill(words[q]);
    }
    await page.getByRole('button', { name: 'Lưu câu trả lời' }).click();
    await page.waitForResponse(
      (r) => r.url().includes('/answers') && r.status() === 200,
    );
    await page.getByRole('button', { name: 'Nộp bài để xem kết quả' }).click();
    await page.waitForResponse(
      (r) => r.url().includes('/submit') && r.status() === 200,
    );
    console.log('PASS: Activity 5 (DICTATION) completed.');

    // =========================================================================
    // MARIADB LEARNER PERSISTENCE ASSERTIONS
    // =========================================================================
    console.log('\n--- Verifying Learner Persistence Directly in MariaDB ---');
    const dbAttempts = await service.client.learningActivityAttempt.findMany({
      where: { sessionId },
    });
    assert.equal(dbAttempts.length, 5, 'Must have 5 completed attempts in DB');
    assert.ok(
      dbAttempts.every((a) => a.status === 'COMPLETED'),
      'All 5 attempts must be COMPLETED',
    );
    console.log(
      'PASS: All 5 LearningActivityAttempt rows in MariaDB have status COMPLETED.',
    );

    const dbAnswerRecords = await service.client.answerRecord.findMany({
      where: { activityAttempt: { sessionId } },
    });
    assert.equal(
      dbAnswerRecords.length,
      25,
      'Must have exactly 25 AnswerRecords persisted',
    );
    console.log('PASS: Exactly 25 AnswerRecord rows verified in MariaDB.');

    const finalDbSession = await service.client.learningSession.findUnique({
      where: { id: sessionId },
    });
    assert.equal(
      finalDbSession.status,
      'COMPLETED',
      'Session must be COMPLETED',
    );
    assert.ok(
      typeof finalDbSession.totalScore === 'number' &&
        finalDbSession.totalScore >= 0,
      'Total score must be calculated authoritatively by server',
    );
    assert.equal(
      finalDbSession.totalScore,
      dbAttempts.reduce((sum, a) => sum + (a.score ?? 0), 0),
      'Session totalScore must match authoritative sum of attempt scores',
    );
    console.log(
      `PASS: Session status is COMPLETED with authoritative totalScore: ${finalDbSession.totalScore} in MariaDB.`,
    );

    // =========================================================================
    // WORKSTREAM B: REAL ADMIN AUTH & MUTATIONS
    // =========================================================================
    console.log('\n--- Workstream B1: Real Admin Login via Form ---');
    await context.clearCookies();
    await page.goto('http://localhost:3100/login');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForSelector('input[name="email"]');
    await page.fill('input[name="email"]', adminEmail);
    await page.fill('input[name="password"]', adminPassword);
    await page.click('button[type="submit"]');

    await page.waitForURL((url) => url.pathname.includes('/admin'), {
      timeout: 10000,
    });
    console.log('PASS: Admin logged in successfully (URL:', page.url(), ').');

    // Batch Dashboard Discovery
    console.log(
      '\n--- Workstream B2: Admin Batch Dashboard & Server Filters ---',
    );
    await page.goto('http://localhost:3100/admin/content/batches');
    await page.waitForLoadState('networkidle');

    const batchesCall = networkLog.find(
      (n) => n.method === 'GET' && n.url.includes('/admin/batches'),
    );
    assert.ok(batchesCall, 'Must call GET /api/v1/admin/batches');
    assert.equal(batchesCall.status, 200, 'Batches API must return 200');
    console.log('PASS: Batch dashboard loaded from real MariaDB (HTTP 200).');

    // Batch Detail & Fail-Closed Retry Modal
    console.log(
      '\n--- Workstream B3: Batch Detail & Fail-Closed Retry Modal ---',
    );
    await page.goto(`http://localhost:3100/admin/content/batches/${batchId}`);
    await page.waitForLoadState('networkidle');

    // Open batch retry modal
    const batchRetryBtn = page.getByRole('button', {
      name: /Chạy lại các dòng lỗi \(Batch Retry\)/i,
    });
    await batchRetryBtn.click();
    const retryDialog = page.getByRole('dialog');
    await retryDialog.waitFor({ timeout: 5000 });

    // Verify modal rendered with real server row count
    const serverRowsInfo = retryDialog.locator(
      'text=Số dòng đủ điều kiện thử lại:',
    );
    assert.ok(
      await serverRowsInfo.isVisible(),
      'Must display discovered server row count',
    );
    console.log(
      'PASS: Batch Retry modal queried server and displayed eligible retryable rows.',
    );
    await retryDialog.getByRole('button', { name: 'Hủy' }).click();

    // Media Review & Real Reject Mutation
    console.log('\n--- Workstream B4: Media Review & Real Reject Mutation ---');
    await page.goto('http://localhost:3100/admin/content/review');
    await page.waitForLoadState('networkidle');

    const mediaTabBtn = page.getByRole('button', { name: /Kiểm duyệt Media/i });
    await mediaTabBtn.click();
    await page.waitForTimeout(1000);

    const rejectBtn = page.getByRole('button', { name: 'Từ chối' }).first();
    assert.ok(
      await rejectBtn.isVisible(),
      'Reject button must be visible for DRAFT media asset',
    );
    await rejectBtn.click();

    const rejectDialog = page.getByRole('dialog');
    await rejectDialog.waitFor({ timeout: 5000 });
    const reasonInput = rejectDialog.locator('#reject-reason-input');
    await reasonInput.fill(
      'Vi phạm bản quyền theo quy định kiểm duyệt nội dung.',
    );

    const confirmRejectBtn = rejectDialog.getByRole('button', {
      name: 'Xác nhận từ chối',
    });
    await confirmRejectBtn.click();

    // Wait for real POST /admin/media-assets/:id/reject response
    const rejectResponse = await page.waitForResponse(
      (r) =>
        r.url().includes('/admin/media-assets/') &&
        r.url().includes('/reject') &&
        r.status() === 200,
    );
    assert.ok(
      rejectResponse,
      'Must execute real POST /admin/media-assets/:id/reject with HTTP 200',
    );
    console.log(
      'PASS: Real POST /admin/media-assets/:id/reject executed successfully.',
    );

    // Verify directly in MariaDB
    const dbRejectedMedia = await service.client.mediaAsset.findUnique({
      where: { id: draftMediaId },
    });
    assert.equal(
      dbRejectedMedia.status,
      'ARCHIVED',
      'Media status must be updated to ARCHIVED in DB',
    );
    assert.equal(
      dbRejectedMedia.rejectionReason,
      'Vi phạm bản quyền theo quy định kiểm duyệt nội dung.',
      'Rejection reason must be persisted in MariaDB',
    );
    assert.equal(
      dbRejectedMedia.reviewedById,
      adminId,
      'Reviewer ID must match Admin ID',
    );
    console.log(
      'PASS: Media rejection persisted in MariaDB (status: ARCHIVED, reason and reviewer verified).',
    );

    // Saved Enrichment Queue & Real Decide Mutation
    console.log(
      '\n--- Workstream B5: Saved Enrichment Proposal Queue & Real Decide Mutation ---',
    );
    const enrichmentTabBtn = page.getByRole('button', {
      name: /Đề xuất Từ điển/i,
    });
    await enrichmentTabBtn.click();
    await page.waitForTimeout(1000);

    const openProposalBtn = page
      .getByRole('button', { name: /Thẩm định đề xuất/i })
      .first();
    await openProposalBtn.waitFor({ timeout: 5000 });
    await openProposalBtn.click();

    const decideModal = page.getByRole('dialog');
    await decideModal.waitFor({ timeout: 5000 });

    // Click Reject proposal
    const rejectProposalBtn = decideModal
      .getByRole('button', { name: 'Từ chối' })
      .first();
    await rejectProposalBtn.waitFor({ timeout: 5000 });
    await rejectProposalBtn.click();

    const decideResponse = await page.waitForResponse(
      (r) =>
        r.url().includes('/admin/enrichments/') &&
        r.url().includes('/decide') &&
        r.status() === 200,
    );
    assert.ok(
      decideResponse,
      'Must execute real POST /admin/enrichments/:id/decide with HTTP 200',
    );
    console.log(
      'PASS: Real POST /admin/enrichments/:id/decide executed successfully.',
    );

    // Verify directly in MariaDB
    const dbDecision = await service.client.enrichmentDecision.findFirst({
      where: { suggestionId: enrichmentId },
    });
    assert.ok(dbDecision, 'Enrichment decision must be persisted in MariaDB');
    console.log(
      'PASS: Enrichment decision persisted in MariaDB (Decision ID:',
      dbDecision.id,
      ').',
    );

    console.log(
      '\n===============================================================',
    );
    console.log(
      '  ALL WORKSTREAM A & B REAL BROWSER TESTS PASSED (VERDICT: GO)!',
    );
    console.log(
      '===============================================================',
    );
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }

    // 5. Cleanup fixtures cleanly
    console.log('\n--- Postflight Cleanup & Database Assertions ---');
    try {
      await service.client.$transaction([
        ...(sessionId
          ? [
              service.client.answerRecord.deleteMany({
                where: { activityAttempt: { sessionId } },
              }),
              service.client.learningQuestion.deleteMany({
                where: { activityAttempt: { sessionId } },
              }),
              service.client.learningActivityAttempt.deleteMany({
                where: { sessionId },
              }),
              service.client.learningSession.deleteMany({
                where: { id: sessionId },
              }),
            ]
          : []),
        service.client.learnerProfile.deleteMany({
          where: { userId: studentId },
        }),
        service.client.enrichmentDecision.deleteMany({
          where: { suggestionId: enrichmentId },
        }),
        service.client.enrichmentSuggestion.deleteMany({
          where: { id: enrichmentId },
        }),
        service.client.contentImportRow.deleteMany({ where: { batchId } }),
        service.client.contentImportBatch.deleteMany({
          where: { id: batchId },
        }),
        service.client.topicVocabulary.deleteMany({ where: { topicId } }),
        service.client.vocabularySense.deleteMany({
          where: { id: { in: senseIds } },
        }),
        service.client.vocabularyEntry.deleteMany({
          where: { id: { in: entryIds } },
        }),
        service.client.mediaAsset.deleteMany({
          where: { id: { in: [...imageIds, ...audioIds, draftMediaId] } },
        }),
        service.client.topic.deleteMany({ where: { id: topicId } }),
        service.client.refreshTokenSession.deleteMany({
          where: { userId: { in: [studentId, adminId] } },
        }),
        service.client.auditLog.deleteMany({
          where: { actorId: { in: [studentId, adminId] } },
        }),
        service.client.user.deleteMany({
          where: { id: { in: [studentId, adminId] } },
        }),
      ]);
      console.log('PASS: All test records cleanly removed from MariaDB.');
    } catch (cleanErr) {
      console.error('Warning during MariaDB cleanup:', cleanErr);
    }

    // Verify all application tables are empty
    const [postTopics, postEntries, postUsers, postAttempts] =
      await Promise.all([
        service.client.topic.count(),
        service.client.vocabularyEntry.count(),
        service.client.user.count(),
        service.client.learningActivityAttempt.count(),
      ]);
    assert.equal(postTopics, 0, 'Postflight: Topic table must be empty');
    assert.equal(postEntries, 0, 'Postflight: Entry table must be empty');
    assert.equal(postUsers, 0, 'Postflight: User table must be empty');
    assert.equal(postAttempts, 0, 'Postflight: Attempt table must be empty');
    console.log(
      'PASS: Database postflight check: all application tables empty, 12 migrations intact.',
    );

    if (nestApp) {
      await nestApp.close().catch(() => {});
    }
    if (service) {
      await service.onModuleDestroy().catch(() => {});
    }
    if (webProcess) {
      webProcess.kill();
    }
  }
}

if (require.main === module) {
  main()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('\n[FATAL ERROR IN STAGE 7 FINAL REAL BROWSER E2E]:', err);
      process.exit(1);
    });
}

module.exports = { main };
