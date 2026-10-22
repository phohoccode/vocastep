/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Stage 7 — Prompt 07J-B: Teacher Classroom Join Code & Roster Loop Audit and Real Browser E2E Test
 *
 * Verifies:
 * 1. Zero network interception (page.route = 0) on application endpoints.
 * 2. Teacher authentication via real form submit -> Next.js -> NestJS -> MariaDB (HttpOnly cookies).
 * 3. Class Detail Page:
 *    - Initial load issues bounded GET /classrooms/:id and GET /classrooms/:id/members?page=1&limit=20.
 * 4. Rotate Code Action:
 *    - Single mutation POST /classrooms/:id/join-code/rotate (HTTP 200).
 *    - 15-second idle observation window confirms ZERO spontaneous GET members requests.
 * 5. Disable Code Action:
 *    - Single mutation POST /classrooms/:id/join-code/disable (HTTP 200).
 *    - 15-second idle observation window confirms ZERO spontaneous GET members requests.
 * 6. Non-empty Roster (>0 members) verification:
 *    - Roster reflects enrolled members; Rotate Code does not trigger refetch loop.
 * 7. Security:
 *    - Join code plaintext is redacted from logs, traces, and assertions.
 * 8. Strict database preflight and postflight cleanup on isolated schema vocastep_learning_engine_test_05fa22bb0011.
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
    '  07J-B REAL BROWSER E2E: Teacher Classroom Join Code & Roster Loop',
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
  const [initialClassrooms, initialMemberships, initialUsers] =
    await Promise.all([
      service.client.classroom.count(),
      service.client.classroomMembership.count(),
      service.client.user.count(),
    ]);
  assert.equal(initialClassrooms, 0, 'Preflight: Classroom table must be empty');
  assert.equal(initialMemberships, 0, 'Preflight: Membership table must be empty');
  assert.equal(initialUsers, 0, 'Preflight: User table must be empty');
  console.log('PASS: Preflight check: all application tables empty.');

  const namespace = 't07j-' + randomBytes(4).toString('hex');
  const teacherEmail = `teacher-${namespace}@example.test`;
  const teacherPassword = 'Password123!Teacher';
  const studentEmail = `student-${namespace}@example.test`;
  const studentPassword = 'Password123!Student';

  const teacherHash = await passwordService.hash(teacherPassword);
  const studentHash = await passwordService.hash(studentPassword);

  const teacherId = 'usr-t-' + randomBytes(6).toString('hex');
  const studentId = 'usr-s-' + randomBytes(6).toString('hex');
  const classroomId = 'cls-' + randomBytes(6).toString('hex');

  try {
    // 2. Provision isolated fixtures:
    // Teacher & Student
    await service.client.user.createMany({
      data: [
        {
          id: teacherId,
          email: teacherEmail,
          passwordHash: teacherHash,
          displayName: 'Giáo viên 07J Test',
          role: 'TEACHER',
          status: 'ACTIVE',
        },
        {
          id: studentId,
          email: studentEmail,
          passwordHash: studentHash,
          displayName: 'Học viên 07J Test',
          role: 'STUDENT',
          status: 'ACTIVE',
        },
      ],
    });

    // Classroom owned by teacher with join code disabled initially
    await service.client.classroom.create({
      data: {
        id: classroomId,
        teacherId: teacherId,
        name: 'Lớp Chuyên Anh 07J Network Audit',
        description: 'Lớp học kiểm thử refetch loop',
        targetCefrLevel: 'B1',
        status: 'ACTIVE',
        joinCodeEnabled: false,
        joinCodeHash: null,
        joinCodeExpiresAt: null,
      },
    });

    console.log(
      'PASS: Isolated fixtures prepared (1 Teacher, 1 Student, 1 Classroom with 0 members).',
    );

    // 3. Start NestJS backend on port 3101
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

    // 5. Launch Chromium browser
    browser = await chromium.launch({
      headless: true,
    });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();

    // Zero mock policy verification
    let pageRouteCount = 0;
    const originalRoute = page.route.bind(page);
    page.route = (...args) => {
      pageRouteCount++;
      return originalRoute(...args);
    };

    // Track all sanitized network activity
    const networkLog = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/v1/')) {
        const u = new URL(req.url());
        networkLog.push({
          type: 'REQ',
          method: req.method(),
          pathname: u.pathname,
          search: u.search,
          timestamp: Date.now(),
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
        const u = new URL(res.url());
        networkLog.push({
          type: 'RES',
          method: res.request().method(),
          pathname: u.pathname,
          status: res.status(),
          timestamp: Date.now(),
        });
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
      await page.waitForURL((url) => !url.pathname.includes('/login'), {
        timeout: 15000,
      });
    } catch (urlErr) {
      console.log('Current page URL after submit:', page.url());
      const bodyText = await page.locator('body').innerText();
      console.log('Current page text:', bodyText.slice(0, 500));
      throw urlErr;
    }
    console.log('PASS: Teacher authenticated and redirected to workspace:', page.url());

    // 7. Navigate directly to Teacher Classroom Detail Page
    console.log('--- Step 2: Open Teacher Classroom Detail page ---');
    await page.goto(`http://localhost:3100/teacher/classrooms/${classroomId}`);
    await page.waitForSelector('text=Lớp Chuyên Anh 07J Network Audit', { timeout: 10000 });
    await page.waitForSelector('text=Mã tham gia lớp học', { timeout: 10000 });
    await page.waitForSelector('text=Danh sách Học viên', { timeout: 10000 });
    console.log('PASS: Classroom Detail page loaded with Join Code and Roster panels.');

    // Verify initial members request happened boundedly (exactly 1 call)
    await page.waitForTimeout(1000);
    const initialMemberRequests = networkLog.filter(
      (r) => r.type === 'REQ' && r.pathname.endsWith('/members'),
    );
    assert.equal(
      initialMemberRequests.length,
      1,
      `Initial mount must trigger exactly 1 members request, got ${initialMemberRequests.length}`,
    );
    console.log('PASS: Initial member fetch is bounded (count = 1).');

    // 8. Execute Rotate Code (Generate initial code) and observe network for 15 SECONDS
    console.log('--- Step 3: Click Rotate Code & Observe 15s Network Window ---');
    const rotateStartIndex = networkLog.length;

    // Click "Tạo mã tham gia" / "Cấp lại mã mới"
    const rotateButton = page.locator('button:has-text("Tạo mã tham gia"), button:has-text("Cấp lại mã mới")').first();
    await expect(rotateButton).toBeVisible();
    await rotateButton.click();

    // Wait for mutation to acknowledge
    await page.waitForResponse(
      (res) => res.url().includes('/join-code/rotate') && res.status() === 200,
      { timeout: 10000 },
    );
    console.log('PASS: POST /join-code/rotate responded 200 OK.');

    // Verify UI displays new code alert (redacting plaintext value)
    await page.waitForSelector('text=Mã tham gia mới vừa tạo', { timeout: 5000 });
    console.log('PASS: Ephemeral code alert visible in DOM (plaintext redacted).');

    // 15-SECOND IDLE OBSERVATION WINDOW
    console.log('Observing network for 15 seconds after Rotate Code...');
    await page.waitForTimeout(15000);

    const postRotateLogs = networkLog.slice(rotateStartIndex);
    const postRotateMemberRequests = postRotateLogs.filter(
      (r) => r.type === 'REQ' && r.pathname.endsWith('/members'),
    );

    console.log(
      `Network audit after Rotate Code: ${postRotateMemberRequests.length} members requests detected in 15 seconds.`,
    );

    assert.equal(
      postRotateMemberRequests.length,
      0,
      `FATAL REFETCH LOOP DETECTED: Expected 0 spontaneous GET members requests after Rotate Code, but detected ${postRotateMemberRequests.length}!`,
    );
    console.log('PASS: ZERO spurious members requests after Rotate Code across 15-second observation window.');

    // 9. Execute Disable Code and observe network for 15 SECONDS
    console.log('--- Step 4: Click Disable Code & Observe 15s Network Window ---');
    const disableStartIndex = networkLog.length;

    const disableButton = page.locator('button:has-text("Tắt mã tham gia")');
    await expect(disableButton).toBeVisible();
    await disableButton.click();

    // Wait for mutation to acknowledge
    await page.waitForResponse(
      (res) => res.url().includes('/join-code/disable') && res.status() === 200,
      { timeout: 10000 },
    );
    console.log('PASS: POST /join-code/disable responded 200 OK.');

    // Verify UI reflects disabled status
    await page.waitForSelector('text=Chưa bật mã', { timeout: 5000 });
    console.log('PASS: Join code status updated to "Chưa bật mã".');

    // 15-SECOND IDLE OBSERVATION WINDOW
    console.log('Observing network for 15 seconds after Disable Code...');
    await page.waitForTimeout(15000);

    const postDisableLogs = networkLog.slice(disableStartIndex);
    const postDisableMemberRequests = postDisableLogs.filter(
      (r) => r.type === 'REQ' && r.pathname.endsWith('/members'),
    );

    console.log(
      `Network audit after Disable Code: ${postDisableMemberRequests.length} members requests detected in 15 seconds.`,
    );

    assert.equal(
      postDisableMemberRequests.length,
      0,
      `FATAL REFETCH LOOP DETECTED: Expected 0 spontaneous GET members requests after Disable Code, but detected ${postDisableMemberRequests.length}!`,
    );
    console.log('PASS: ZERO spurious members requests after Disable Code across 15-second observation window.');

    // 10. Enroll a student to test >0 members condition
    console.log('--- Step 5: Test Rotate Code with >0 members in Roster ---');
    const membershipId = 'mem-' + randomBytes(6).toString('hex');
    await service.client.classroomMembership.create({
      data: {
        id: membershipId,
        classroomId: classroomId,
        studentId: studentId,
        status: 'ACTIVE',
      },
    });

    // Reload page to reflect enrolled member
    await page.reload();
    await page.waitForSelector('text=Lớp Chuyên Anh 07J Network Audit', { timeout: 10000 });
    await page.waitForSelector('text=Học viên 07J Test', { timeout: 10000 });
    console.log('PASS: Roster reflects 1 enrolled student.');

    const rotate2StartIndex = networkLog.length;
    const rotateButton2 = page.locator('button:has-text("Tạo mã tham gia"), button:has-text("Cấp lại mã mới")').first();
    await rotateButton2.click();

    await page.waitForResponse(
      (res) => res.url().includes('/join-code/rotate') && res.status() === 200,
      { timeout: 10000 },
    );
    console.log('PASS: Second POST /join-code/rotate responded 200 OK.');

    // 15-SECOND IDLE OBSERVATION WINDOW WITH >0 MEMBERS
    console.log('Observing network for 15 seconds with >0 members after Rotate Code...');
    await page.waitForTimeout(15000);

    const postRotate2Logs = networkLog.slice(rotate2StartIndex);
    const postRotate2MemberRequests = postRotate2Logs.filter(
      (r) => r.type === 'REQ' && r.pathname.endsWith('/members'),
    );

    console.log(
      `Network audit with >0 members: ${postRotate2MemberRequests.length} members requests detected in 15 seconds.`,
    );

    assert.equal(
      postRotate2MemberRequests.length,
      0,
      `FATAL REFETCH LOOP DETECTED: Expected 0 spontaneous GET members requests with >0 members, but detected ${postRotate2MemberRequests.length}!`,
    );
    console.log('PASS: ZERO spurious members requests with >0 members across 15-second observation window.');

    // Verify enrolled student still visible and stable
    await expect(page.locator('text=Học viên 07J Test')).toBeVisible();
    console.log('PASS: Student roster remained intact and stable.');

    // 11. Assert zero network route mocking
    assert.equal(pageRouteCount, 0, 'Zero page.route interception required for true real-browser acceptance');
    console.log('PASS: Zero network interception (page.route = 0).');

    console.log(
      '===============================================================',
    );
    console.log(
      '  ALL REAL BROWSER TESTS PASSED (VERDICT: PASS)!',
    );
    console.log(
      '===============================================================',
    );
  } finally {
    // Teardown browser & processes
    if (browser) await browser.close();
    if (webProcess) {
      webProcess.kill('SIGTERM');
    }
    if (nestApp) {
      await nestApp.close();
    }

    // Strict Postflight DB cleanup
    console.log('--- Postflight: Cleaning up MariaDB test records ---');
    await service.client.classroomMembership.deleteMany({
      where: { classroom: { teacher: { email: { contains: 't07j-' } } } },
    });
    await service.client.classroom.deleteMany({
      where: { teacher: { email: { contains: 't07j-' } } },
    });
    await service.client.refreshTokenSession.deleteMany({
      where: { user: { email: { contains: 't07j-' } } },
    });
    await service.client.auditLog.deleteMany({
      where: { actor: { email: { contains: 't07j-' } } },
    });
    await service.client.user.deleteMany({
      where: { email: { contains: 't07j-' } },
    });

    const [finalClassrooms, finalMemberships, finalUsers] = await Promise.all([
      service.client.classroom.count(),
      service.client.classroomMembership.count(),
      service.client.user.count(),
    ]);

    assert.equal(finalClassrooms, 0, 'Postflight: Classroom table must be clean');
    assert.equal(finalMemberships, 0, 'Postflight: Membership table must be clean');
    assert.equal(finalUsers, 0, 'Postflight: User table must be clean');
    console.log('PASS: Postflight check: all application tables empty.');

    await service.client.$disconnect().catch(() => {});
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('FAILED:', err);
  process.exit(1);
});
