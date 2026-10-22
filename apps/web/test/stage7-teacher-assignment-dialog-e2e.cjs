/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Stage 7 — Prompt 07I-B: Teacher Assignment Topic Picker & CEFR Derivation True Real-Browser E2E Test
 *
 * Verifies:
 * 1. Zero network interception (page.route = 0) on application endpoints.
 * 2. Teacher login via real UI form -> Next.js -> NestJS -> MariaDB (HttpOnly cookies).
 * 3. Opening "Tạo bài tập mới" dialog:
 *    - Topic catalogue is requested via GET /api/v1/topics?page=1&limit=50 without implicit A1 level filter.
 *    - Dropdown resolves to loaded options; NOT permanently stuck on "Đang tải danh sách chủ đề…".
 *    - CEFR block displays "Chọn chủ đề để xác định trình độ" before topic selection (NOT "Trình độ A1 (Theo chủ đề đã chọn)").
 *    - When a B1 topic is chosen, CEFR block updates to "Trình độ B1 (Theo chủ đề: ...)".
 *    - Assignment form submits with valid topicId and targetCefrLevel, saving durable draft in MariaDB.
 * 4. Strict database preflight and postflight cleanup on isolated schema vocastep_learning_engine_test_05fa22bb0011.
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
const { chromium, expect } = require('@playwright/test');

async function waitForHttp(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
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
    '  07I-B REAL BROWSER E2E: Teacher Assignment Topic Picker & CEFR',
  );
  console.log(
    '  Target Schema:',
    process.env.VOCASTEP_LEARNING_TEST_DATABASE,
  );
  console.log(
    '===============================================================',
  );

  const service = await verifiedTestDatabaseService();
  const passwordService = new PasswordService();

  let nestApp = null;
  let webProcess = null;
  let browser = null;

  // 1. Preflight check: verify database is clean
  const [initialTopics, initialEntries, initialUsers, initialAssignments] =
    await Promise.all([
      service.client.topic.count(),
      service.client.vocabularyEntry.count(),
      service.client.user.count(),
      service.client.assignment.count(),
    ]);
  assert.equal(initialTopics, 0, 'Preflight: Topic table must be empty');
  assert.equal(initialEntries, 0, 'Preflight: Entry table must be empty');
  assert.equal(initialUsers, 0, 'Preflight: User table must be empty');
  assert.equal(initialAssignments, 0, 'Preflight: Assignment table must be empty');
  console.log('PASS: Preflight check: all application tables empty.');

  const namespace = 't07i-' + randomBytes(4).toString('hex');
  const teacherEmail = `teacher-${namespace}@example.test`;
  const teacherPassword = 'Password123!Teacher';
  const studentEmail = `student-${namespace}@example.test`;
  const studentPassword = 'Password123!Student';

  const teacherHash = await passwordService.hash(teacherPassword);
  const studentHash = await passwordService.hash(studentPassword);

  const teacherId = 'usr-t-' + randomBytes(6).toString('hex');
  const studentId = 'usr-s-' + randomBytes(6).toString('hex');
  const classroomId = 'cls-' + randomBytes(6).toString('hex');
  const topicB1Id = 'top-b1-' + randomBytes(6).toString('hex');
  const topicA2Id = 'top-a2-' + randomBytes(6).toString('hex');

  try {
    // 2. Provision isolated fixtures:
    // Teacher & Student
    await service.client.user.createMany({
      data: [
        {
          id: teacherId,
          email: teacherEmail,
          passwordHash: teacherHash,
          displayName: 'Giáo viên 07I Test',
          role: 'TEACHER',
          status: 'ACTIVE',
        },
        {
          id: studentId,
          email: studentEmail,
          passwordHash: studentHash,
          displayName: 'Học viên 07I Test',
          role: 'STUDENT',
          status: 'ACTIVE',
        },
      ],
    });

    // Classroom
    await service.client.classroom.create({
      data: {
        id: classroomId,
        teacherId: teacherId,
        name: 'Lớp 11A Chuyên Anh',
        status: 'ACTIVE',
      },
    });

    // Membership
    await service.client.classroomMembership.create({
      data: {
        id: 'mem-' + randomBytes(6).toString('hex'),
        classroomId: classroomId,
        studentId: studentId,
        status: 'ACTIVE',
      },
    });

    // 2 Published Topics: 1 B1 and 1 A2 (neither is A1, explicitly testing that non-A1 topics load)
    await service.client.topic.createMany({
      data: [
        {
          id: topicB1Id,
          slug: `b1-travel-${namespace}`,
          title: 'Du lịch và Khám phá',
          description: 'Từ vựng B1 về phương tiện và chuyến đi',
          cefrLevel: 'B1',
          status: 'PUBLISHED',
          displayOrder: 1,
          publishedAt: new Date(),
        },
        {
          id: topicA2Id,
          slug: `a2-daily-${namespace}`,
          title: 'Đời sống Thường nhật',
          description: 'Từ vựng A2 về thói quen sinh hoạt',
          cefrLevel: 'A2',
          status: 'PUBLISHED',
          displayOrder: 2,
          publishedAt: new Date(),
        },
      ],
    });

    console.log(
      'PASS: Isolated fixtures prepared (1 Teacher, 1 Student, 1 Classroom, 1 Membership, 2 Non-A1 Topics).',
    );

    // 3. Start NestJS API on port 3101
    const testDbUrl = `mysql://root@127.0.0.1:3306/${process.env.VOCASTEP_LEARNING_TEST_DATABASE}`;
    const config = authEnvironment({
      WEB_ORIGIN: 'http://localhost:3100',
      PORT: '3101',
      SWAGGER_ENABLED: 'false',
      DATABASE_URL: testDbUrl,
    });
    nestApp = await authApp(config, undefined, service, {
      DATABASE_URL: testDbUrl,
    });
    await nestApp.listen(3101, '127.0.0.1');
    console.log('[API] NestJS listening at http://127.0.0.1:3101');

    // 4. Start Next.js web app on port 3100
    const webReady = await waitForHttp('http://localhost:3100', 3000);
    if (!webReady) {
      console.log('[WEB] Starting Next.js on port 3100...');
      webProcess = spawn('pnpm', ['start', '-p', '3100'], {
        cwd: path.resolve(__dirname, '..'),
        stdio: 'ignore',
        shell: true,
        env: {
          ...process.env,
          NEXT_PUBLIC_API_BASE_URL: 'http://localhost:3101/api/v1',
          PORT: '3100',
        },
      });
      const ready = await waitForHttp('http://localhost:3100', 30000);
      if (!ready) throw new Error('Failed to start Next.js on port 3100');
    }
    console.log('[WEB] Next.js ready at http://localhost:3100');

    // 5. Launch Chromium
    browser = await chromium.launch({
      headless: true,
    });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();

    const networkRequests = [];
    page.on('console', (msg) =>
      console.log('[BROWSER CONSOLE]', msg.type(), msg.text()),
    );
    page.on('requestfailed', (req) =>
      console.log('[REQ FAILED]', req.method(), req.url(), req.failure()),
    );
    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('/api/v1/')) {
        networkRequests.push({
          method: req.method(),
          url,
        });
      }
    });
    page.on('response', (res) => {
      if (res.status() >= 400) {
        console.log(
          '[HTTP ERROR]',
          res.status(),
          res.request().method(),
          res.url(),
        );
      }
      if (res.url().includes('/api/v1/')) {
        console.log(
          '[API RESPONSE]',
          res.status(),
          res.request().method(),
          res.url(),
        );
      }
    });

    // 6. Teacher Login via UI
    console.log('--- Step 1: Teacher login via real UI ---');
    await page.goto('http://localhost:3100/login');
    await page.waitForSelector('input[name="email"]');
    await page.fill('input[name="email"]', teacherEmail);
    await page.fill('input[name="password"]', teacherPassword);
    await page.click('button[type="submit"]');

    try {
      // Wait for redirect out of login
      await page.waitForURL((url) => !url.pathname.includes('/login'), {
        timeout: 15000,
      });
    } catch (urlErr) {
      console.log('Current page URL after submit:', page.url());
      const bodyText = await page.locator('body').innerText();
      console.log('Current page text:', bodyText.slice(0, 500));
      throw urlErr;
    }
    console.log(
      'PASS: Teacher authenticated and redirected to workspace:',
      page.url(),
    );

    // 7. Navigate to Teacher Assignments page
    console.log('--- Step 2: Open Teacher Assignments page ---');
    await page.goto('http://localhost:3100/teacher/assignments');
    await page.waitForSelector('text=Quản lý Bài tập', { timeout: 10000 });
    console.log('PASS: Teacher assignments page loaded.');

    // 8. Open Create Assignment Dialog
    console.log('--- Step 3: Open Create Assignment Dialog ---');
    const createBtn = page.locator('button:has-text("Tạo bài tập mới")');
    await createBtn.click();

    // Verify dialog header
    await page.waitForSelector('text=Tạo bài tập mới', { timeout: 10000 });
    console.log('PASS: Create Assignment Dialog opened.');

    // 9. Verify network requests for catalogue and classrooms
    await page.waitForTimeout(1000);
    const topicsRequest = networkRequests.find(
      (r) => r.url.includes('/api/v1/topics') && r.method === 'GET',
    );
    assert.ok(topicsRequest, 'Network: must request /api/v1/topics catalogue');
    assert.ok(
      !topicsRequest.url.includes('level='),
      'Network: catalogue request must omit level parameter to show all CEFR levels',
    );
    console.log('PASS: Network catalogue request verified:', topicsRequest.url);

    // 10. Verify Topic dropdown state: NOT stuck on "Đang tải danh sách chủ đề…"
    const topicSelect = page.locator('select#assignment-topic');
    await expect(topicSelect).toBeVisible();

    const optionsText = await topicSelect.innerText();
    console.log('Topic dropdown options text:', optionsText.replace(/\n/g, ' | '));

    assert.ok(
      !optionsText.includes('Đang tải danh sách chủ đề…'),
      'Dropdown must NOT be stuck on "Đang tải danh sách chủ đề…"',
    );
    assert.ok(
      optionsText.includes('Du lịch và Khám phá (B1)'),
      'Dropdown must contain published B1 topic',
    );
    assert.ok(
      optionsText.includes('Đời sống Thường nhật (A2)'),
      'Dropdown must contain published A2 topic',
    );
    console.log('PASS: Topic dropdown contains real published topics across levels.');

    // 10b. Verify Dialog width has been widened (sm:max-w-3xl)
    const dialogContent = page.locator('[data-slot="dialog-content"]');
    const dialogBox = await dialogContent.boundingBox();
    console.log('Dialog content bounding box width:', dialogBox.width);
    assert.ok(
      dialogBox.width >= 600,
      `Dialog width should be >= 600px for comfortable wide layout, got ${dialogBox.width}`,
    );
    console.log('PASS: Dialog width verified as wide layout (>= 600px).');

    // 11. Verify CEFR target display before topic selection
    const cefrContainer = page.locator('div.space-y-1\\.5:has(#assignment-cefr-display)');
    const initialCefrText = await cefrContainer.innerText();
    console.log('Initial CEFR container text:', initialCefrText.replace(/\n/g, ' '));

    assert.ok(
      !initialCefrText.includes('Trình độ A1 (Theo chủ đề đã chọn)'),
      'CEFR container must NOT claim A1 (Theo chủ đề đã chọn) before topic is chosen',
    );
    assert.ok(
      initialCefrText.includes('Chọn chủ đề để xác định trình độ'),
      'CEFR container must prompt user to select a topic',
    );
    console.log('PASS: Initial CEFR state correctly indicates no topic selected.');

    // 12. Select the B1 Topic and verify CEFR updates to B1
    console.log('--- Step 4: Select B1 Topic & verify CEFR derivation ---');
    await topicSelect.selectOption(topicB1Id);
    await page.waitForTimeout(300);

    const updatedCefrText = await cefrContainer.innerText();
    console.log('Updated CEFR container text:', updatedCefrText.replace(/\n/g, ' '));

    assert.ok(
      updatedCefrText.includes('Trình độ B1'),
      'CEFR container must update to Trình độ B1',
    );
    assert.ok(
      updatedCefrText.includes('Theo chủ đề: Du lịch và Khám phá'),
      'CEFR container must display selected topic title',
    );
    console.log('PASS: CEFR level dynamically derived from selected topic (B1).');

    // 13. Select the A2 Topic and verify CEFR updates to A2
    await topicSelect.selectOption(topicA2Id);
    await page.waitForTimeout(300);
    const updatedA2CefrText = await cefrContainer.innerText();
    assert.ok(
      updatedA2CefrText.includes('Trình độ A2'),
      'CEFR container must update to Trình độ A2 when A2 topic is chosen',
    );
    console.log('PASS: CEFR level dynamically updated when changing to A2 topic.');

    // Switch back to B1 for submission test
    await topicSelect.selectOption(topicB1Id);

    // 14. Fill in Title and select Classroom
    console.log('--- Step 5: Fill assignment form & submit ---');
    await page.fill('#assignment-title', 'Bài tập kiểm tra B1 - E2E 07I');

    // Toggle classroom button
    const classroomButton = page.locator(`button:has-text("Lớp 11A Chuyên Anh")`).first();
    await classroomButton.click();
    console.log('PASS: Classroom selected.');

    // Click submit
    const submitBtn = page.locator('button[type="submit"]:has-text("Tạo bài tập")');
    await submitBtn.click();

    // 15. Verify response and dialog closure
    await page.waitForTimeout(1500);

    // Verify network request for assignment creation
    const createReq = networkRequests.find(
      (r) => r.url.includes('/api/v1/teacher/assignments') && r.method === 'POST',
    );
    assert.ok(createReq, 'Network: must issue POST /api/v1/teacher/assignments');
    console.log('PASS: Assignment submission HTTP request dispatched:', createReq.url);

    // 16. Verify MariaDB Persistence
    console.log('--- Step 6: Verify persisted Assignment in MariaDB ---');
    const persistedAssignment = await service.client.assignment.findFirst({
      where: {
        teacherId: teacherId,
        topicId: topicB1Id,
      },
    });

    assert.ok(persistedAssignment, 'Database: assignment row must exist in MariaDB');
    assert.equal(
      persistedAssignment.title,
      'Bài tập kiểm tra B1 - E2E 07I',
      'Database: title must match',
    );
    assert.equal(
      persistedAssignment.targetCefrLevel,
      'B1',
      'Database: targetCefrLevel must be B1',
    );
    assert.equal(
      persistedAssignment.topicId,
      topicB1Id,
      'Database: topicId must match B1 topic',
    );
    assert.equal(
      persistedAssignment.status,
      'DRAFT',
      'Database: assignment initial status must be DRAFT',
    );

    console.log('PASS: MariaDB record verified successfully:');
    console.log({
      id: persistedAssignment.id,
      title: persistedAssignment.title,
      targetCefrLevel: persistedAssignment.targetCefrLevel,
      topicId: persistedAssignment.topicId,
      status: persistedAssignment.status,
    });

    console.log(
      '===============================================================',
    );
    console.log('  ALL REAL BROWSER TESTS PASSED (VERDICT: PASS)!');
    console.log(
      '===============================================================',
    );
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (webProcess) {
      webProcess.kill();
    }

    // Strict Postflight cleanup
    console.log('--- Postflight: Cleaning up MariaDB test records ---');
    try {
      await service.client.$transaction([
        service.client.assignmentClassroomTarget.deleteMany(),
        service.client.assignmentStudentTarget.deleteMany(),
        service.client.assignment.deleteMany(),
        service.client.classroomMembership.deleteMany(),
        service.client.classroom.deleteMany(),
        service.client.topicVocabulary.deleteMany(),
        service.client.vocabularySense.deleteMany(),
        service.client.vocabularyEntry.deleteMany(),
        service.client.topic.deleteMany(),
        service.client.mediaAsset.deleteMany(),
        service.client.refreshTokenSession.deleteMany(),
        service.client.auditLog.deleteMany(),
        service.client.user.deleteMany(),
      ]);
    } catch (cleanErr) {
      console.error('Warning during cleanup:', cleanErr);
    }

    const [postTopics, postEntries, postUsers, postAssignments] =
      await Promise.all([
        service.client.topic.count(),
        service.client.vocabularyEntry.count(),
        service.client.user.count(),
        service.client.assignment.count(),
      ]);
    assert.equal(postTopics, 0, 'Postflight: Topic table must be empty');
    assert.equal(postEntries, 0, 'Postflight: Entry table must be empty');
    assert.equal(postUsers, 0, 'Postflight: User table must be empty');
    assert.equal(postAssignments, 0, 'Postflight: Assignment table must be empty');
    console.log('PASS: Postflight check: all application tables empty.');

    if (nestApp) {
      await nestApp.close().catch(() => {});
    }
    await service.client.$disconnect().catch(() => {});
  }
}

main().catch((err) => {
  console.error('FAILED:', err);
  process.exit(1);
});
