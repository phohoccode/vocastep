# 06D-A — Stage 6 backend remediation

2026-10-22, Asia/Saigon. **Verdict: BACKEND FIXED** cho I-01 và I-03 của06C-A. Đây không phải nghiệm thu UI/browser hoặc kết luận Stage6 GO.

## 1. Snapshot và phạm vi

- Trước/sau: branch `main`, HEAD `ee8ffd8bd912530d69cbe7916fd554a5d2794dc4`; không tạo commit, push, merge hoặc deploy.
- Đọc prompt06D-A, AGENTS.md, README, UI_DESIGN_SYSTEM, UI_RESOURCES, báo cáo06C-A/06C-B, contract Stage6/import, DTO/controller/parser/filter, scripts/fixtures DB và LOCAL_E2E/Next rewrite. Source đang có là căn cứ thực thi.
- Ban đầu backend không có tracked diff. Đã có thay đổi frontend của Gemini ở batch-dashboard, batch-detail, review-queue, admin-api, admin-import-api, admin-types, batch-workflows-core và browser script; cùng các báo cáo06C-A/06C-B/06D-B chưa track. Giữ nguyên các file này; không dùng PASS của chúng làm bằng chứng backend.
- Chỉ sửa năm file sau. Không đổi schema/migration, `.env`, `.env.example`, secret JSON, provider policy hoặc frontend.

| File                                                    | Thay đổi                                                                                                       |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `apps/api/src/config/configure-app.ts`                  | Dùng cùng importBodyParser cho legacy namespace và strict `/api/v1/admin/batches/IMPORT`                       |
| `apps/api/test/batches.e2e-spec.ts`                     | Thêm5 HTTP regressions: Unicode/encoded ID, oversize/malformed và content-type/UTF8/encoding trên commit/retry |
| `apps/api/test/stage6-batches.db-spec.ts`               | Thêm1 case HTTP → ImportService → Prisma/MariaDB, rejection no-effects, guards, DRAFT và receipt replay        |
| `docs/STAGE6_BATCH_API_CONTRACT.md`                     | Sửa hai enum làm vỡ bảng Markdown; ghi chính sách transport/error hiện hữu                                     |
| `docs/STAGE6_06D_A_CODEX_BACKEND_REMEDIATION_REPORT.md` | Báo cáo và hướng dẫn bàn giao này                                                                              |

## 2. Root cause và bản sửa

Trước sửa, configureApp chỉ mount importBodyParser ở `/api/v1/admin/content-imports`. Nest sau đó đăng ký default Express JSON parser khoảng100KiB. Strict commit/retry nằm trong namespace khác nên body107688 bytes bị default parser từ chối trước service. PayloadTooLargeError của body-parser không phải Nest HttpException; ApiExceptionFilter xử lý nó thành generic500 an toàn. Đây là lệch transport giữa hai đường dẫn dùng chung business service.

Bản sửa thêm strict IMPORT prefix vào cùng một lần `app.use([...], importBodyParser)`. Thứ tự giữ nguyên: requestId → CORS → scoped import parser → Nest default parser/guards/DTO/controller. Parser đã có limit4MiB, strict UTF8, inflate=false và chuyển lỗi sang PayloadTooLargeException/UnsupportedMediaTypeException/BadRequestException. ApiExceptionFilter đã map các typed exceptions thành413/415/400, nên không cần sửa filter toàn cục hoặc tạo parser khác. GET không bị parser xử lý; namespace media và các batch type khác không được nới limit.

| Thuộc tính                         | Legacy content-imports                                          | Strict batches/IMPORT                                     |
| ---------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------- |
| POST commit/retry parser sau sửa   | Chung importBodyParser, 4194304 bytes                           | Chung importBodyParser, 4194304 bytes                     |
| Content                            | JSON, UTF8, không compression                                   | Như legacy                                                |
| Oversize / malformed / unsupported | 413 / 400 / 415 typed                                           | 413 / 400 / 415 typed, regression mới                     |
| Commit/retry DTO                   | CommitImportDto/RetryImportDto,1..100                           | Cùng DTO, không tăng cap                                  |
| Quyền và state                     | ACTIVE ADMIN, trusted Origin, owner404, revision/hash, UUID key | Giữ nguyên                                                |
| Service/receipt                    | ImportService, durable receipt/lease/fencing/row transactions   | Cùng instance/service và receipt                          |
| Persisted outcome                  | HTTP200 có thể chứa FAILED/PARTIAL_FAILED                       | SUCCEEDED200; FAILED/PARTIAL_FAILED409 BATCH_ITEMS_FAILED |
| Replay                             | Original key/body trả receipt cũ                                | Cùng receipt; failed receipt vẫn409                       |
| Publication/readiness              | Chỉ tạo DRAFT; readiness read-only                              | Không đổi; full DB suite pass                             |

Body limit là transport policy, khác source validation2MiB/1000rows. Quyền, quyền nguồn/CEFR, confirmations, decisions1..100, retry attempts<3 và pagination limit<=50 đều giữ nguyên. Parser errors có thể xảy ra trước guards; request parseable vẫn chịu toàn bộ guards và DTO validation.

## 3. Regression và bằng chứng DB

Baseline trước sửa: targeted `batches.e2e-spec.ts`, `content-import.e2e-spec.ts`, `admin.e2e-spec.ts`: **3 suites /383 tests PASS**, exit0. Sau khi thêm5 tests06D nhưng trước sửa runtime: **5 FAIL**, exit1 (valid large body500 thay vì200, oversize500 thay vì413, unsupported type400 thay vì415). Sau sửa runtime cùng lệnh lọc06D: **5 PASS /35 skipped**, exit0. Đây là red/green thực chạy, không lấy count của06C làm kết quả mới.

Payload synthetic tái hiện HTTP: expectedRevision1, previewHash64hex,100decisions với rowId24ký tự, quyết định đầu CREATE có đủ confirmedFields/headword/meaningVi/cefrLevel và hai confirm=true;99 SKIP, mỗi reason là `String.fromCodePoint(0x1f600).repeat(255)`. `Buffer.byteLength(JSON.stringify(body))` = **107688 bytes**; reason có255 Unicode codepoints. Không dùng dữ liệu học sinh hoặc nội dung provider. HTTP test gửi `application/json; charset=utf-8`, UUID Idempotency-Key, trusted Origin, X-Request-ID và encoded ID `%66ixture`; expect200 và ImportService mock nhận đúng body/decoded ID. Đây là HTTP_INTEGRATION, chưa phải DB proof.

DB test mới tự tạo batch100rows self-authored qua HTTP201 và dùng **server row IDs/hash/revision thật**. Assert body lớn hơn100KiB và nhỏ hơn110KiB, rồi:

1. Cả strict commit/retry: valid JSON cộng4MiB whitespace →413 PAYLOAD_TOO_LARGE, requestId/header giữ nguyên. Malformed JSON →400. Sau mỗi nhóm request: action receipts0, topicId null, revision không đổi, rows deep-equal trước đó.
2. Cùng valid large body: anonymous401, STUDENT/TEACHER403, missing batch404. Kiểm tra DB no-effects lần nữa.
3. Strict commit200 SUCCEEDED, COMMITTED_DRAFT1, SKIPPED99. Cùng key/body replay200 với response y hệt; chỉ1 receipt, attempts `[1, ...99 zeros]`, đúng1 entry mới và topic DRAFT. Không auto-publish.

Oversize HTTP tests kiểm tra safe envelope/details[], CORS/X-Request-ID và không echo marker synthetic; malformed tests cũng không echo marker. Commit/retry đều có non-JSON415, invalid UTF8 bytes400 và Content-Encoding gzip415 trước service. Không tuyên bố có DTO retry tự nhiên107KiB: retry có tối đa100 bounded IDs; proof lớn hợp lệ dùng commit, proof parser rejection dùng cả hai routes. Existing tests tiếp tục kiểm tra retry body/key/revision, strict partial409 và legacy behavior.

Target DB duy nhất: **127.0.0.1:3306/vocastep_learning_engine_test_05fa22bb0011**, actual10.4.32-MariaDB. Trước writer, process inventory không thấy runner DB/browser test khác. API3001/Web3000 đang có listeners, được giữ nguyên; không dùng chúng cho DB fixture. Preflight xác minh đúng server/database,12 migration checksums/history và application tables empty. Test runner chỉ một writer trên schema này; sau suite cleanup tất cả fixture rows, postflight history/checksums nguyên và application tables empty. Không create/migrate/seed/reset/drop; không query/write `vocastep_dev`.

## 4. Lệnh và kết quả thực chạy

Windows PowerShell; Node22.13.1, pnpm10.34.5, TypeScript5.9.2, Prisma7.10.1. Unit/HTTP/quality chạy với process-only `MEDIA_STORAGE_PROVIDER=disabled`, `MEDIA_ENRICHMENT_ENABLED=false`; không sửa env file.

| Lệnh                                                                                                                                                                      | Kết quả / exit                                                                           | Phân hạng                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| API `pnpm exec jest --config ./test/jest-e2e.json --runInBand --runTestsByPath test/batches.e2e-spec.ts test/content-import.e2e-spec.ts test/admin.e2e-spec.ts` trước sửa | PASS383,3suites;0                                                                        | HTTP_INTEGRATION baseline                             |
| API `pnpm exec jest --config ./test/jest-e2e.json --runInBand --runTestsByPath test/batches.e2e-spec.ts --testNamePattern 06D` trước/sau runtime fix                      | FAIL5;1 → PASS5,35skipped;0                                                              | HTTP_INTEGRATION red/green                            |
| API `pnpm test`                                                                                                                                                           | PASS469,36suites;0                                                                       | CODE_ONLY: unit với dependencies cô lập               |
| API `pnpm test:e2e`                                                                                                                                                       | PASS851,22suites;0                                                                       | HTTP_INTEGRATION: có mocks, không browser             |
| Root `pnpm db:status:learning-test`                                                                                                                                       | PASS target/history/checksums/empty;0                                                    | DB_REAL_LOCAL preflight                               |
| Root `pnpm db:test:learning-test`                                                                                                                                         | PASS108,0fail,0skip;0; postflight PASS                                                   | DB_REAL_LOCAL, upstream/storage có fixture boundaries |
| API `pnpm lint`, `pnpm typecheck`, `pnpm build`                                                                                                                           | PASS từng lệnh;0                                                                         | CODE_ONLY                                             |
| API `pnpm exec tsc --noEmit --project tsconfig.db.json`                                                                                                                   | PASS;0                                                                                   | CODE_ONLY, gồm DB tests                               |
| Scoped Prettier check5files và scoped `git diff --check`                                                                                                                  | PASS;0                                                                                   | CODE_ONLY                                             |
| Whole-worktree `git diff --check`                                                                                                                                         | FAIL: blank line at EOF trong Gemini-owned `apps/web/src/lib/admin-types.ts`; giữ nguyên | Ngoài phạm vi backend                                 |
| BROWSER_REAL / API3001+Web3000 fixture startup                                                                                                                            | NOT_RUN trong lượt này; xem quy trình dưới                                               | Chờ Gemini chạy browser trên schema riêng             |
| PROVIDER_REAL / R2_REAL                                                                                                                                                   | NOT_RUN                                                                                  | Không bật/call upstream thật hoặc R2                  |

Đoạn TypeScript launcher tại mục6 được trích trực tiếp từ report và typecheck như virtual source bằng compiler/tsconfig.db.json: PASS, exit0; không ghi file, không mở listener. Đây là CODE_ONLY, không phải startup/browser proof.

Một số negative tests hiện hữu cố ý tạo500 và in safe diagnostic fingerprint/call-site; suite vẫn pass. PowerShell chuyển stderr thông báo Prisma config thành NativeCommandError khi redirect log; exit code thực của scripts vẫn0. Không lấy riêng chữ “error” trong stderr để thay thế exit/assertion.

Các lệnh DB thực dùng process env sau, không in DATABASE_URL:

```powershell
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_05fa22bb0011'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
$env:MEDIA_STORAGE_PROVIDER='disabled'
$env:MEDIA_ENRICHMENT_ENABLED='false'
pnpm db:status:learning-test
pnpm db:test:learning-test
```

## 5. Handoff contract cho Gemini

Canonical contract: `docs/STAGE6_BATCH_API_CONTRACT.md`; đối chiếu lại controllers hiện có, không thêm aliases để hợp thức UI cũ.

| Method/path dưới `/api/v1`                             | DTO/result và cách dùng                                                                                                                                              |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/admin/batches`                                   | BatchQueryDto; `data: BatchSummary[]`, `meta:{page,limit,total,totalPages}`, limit1..50; đọc `id/type/counts`, không suy đoán batchId hoặc totalCount                |
| GET `/admin/batches/:type/:id`                         | BatchParamDto, type IMPORT/ENRICHMENT/MEDIA; một BatchSummary; ledger missing/foreign404                                                                             |
| POST `/admin/batches/IMPORT/:id/commit`                | CommitImportDto `{expectedRevision,previewHash,decisions:[...]}`,1..100 unique row IDs; UUID Idempotency-Key, trusted Origin                                         |
| POST `/admin/batches/IMPORT/:id/retry`                 | RetryImportDto `{expectedRevision,rowIds:[...]}`,1..100; UUID key; chỉ FAILED/retryable/attempts<3                                                                   |
| GET `/admin/content-imports/:id/rows`                  | ImportRowsQueryDto page/limit/status/retryable; stable rowNumber/id, meta.total là số đã filter                                                                      |
| GET `/admin/topics/:id/readiness`                      | AdminIdDto; `{topicId,status,published,publishedAt,canPublish,publicationIssues,learningReady,learningIssues,issuesTruncated,activityTypes,checkedAt}`; không writes |
| GET `/admin/media-assets?status=DRAFT&page=1&limit=50` | Global editorial queue, type/search được hỗ trợ; đọc media metadata trước review                                                                                     |
| POST `/admin/media-assets/:id/approve`, `/reject`      | Approve `{}`, reject `{reason}`; explicit review, policy/reference gates; không tự link/publish                                                                      |

Empty list hợp lệ là `data:[]`, `meta:{page:1,limit:20,total:0,totalPages:0}`. BatchSummary có `id`, `type`, `ownerId`, source/status/timestamps, target IDs nullable, revision nullable, `counts`, detailPath/itemsPath/commands và policyCheckRequired. Đọc đầy đủ shape trong contract; không biến rejected request thành empty list.

`counts.warnings` đếm rows có WARNING và **overlap** counters khác; không cộng warnings vào total/processed. Import processed=succeeded+failed+skipped; succeeded=COMMITTED_DRAFT+REUSED. Các trang rows filter theo status/retryable có filtered meta.total, còn BatchSummary counts là toàn batch. Published khác learningReady; read/reload không approve/publish/call provider.

Strict409 BATCH_ITEMS_FAILED có thể đã commit những rows thành công. Re-fetch summary/rows, rồi retry chỉ eligible failed IDs với revision hiện tại và key mới. Nếu mất response/kết quả không chắc chắn, dùng lại **original key và original body** để replay receipt trước, không tự tạo operation khác. Never retry successful/reused/skipped rows. Legacy commit200 có thể chứa PARTIAL_FAILED/FAILED; UI phải đọc outcome. Transport413 không có receipt và không được hiện success toast.

Error envelope: `{success:false,message,error:{code,details:[]},requestId}`; validation details có field/codes/messages. Giữ401/403/404/409/413/415/429/503 phân biệt. Hai lỗi bảng I-03 (CREATE/REUSE/SKIP và ACCEPT/EDIT/REJECT) đã chuyển thành enum prose trong một cell; không đổi semantics.

## 6. Chuẩn bị API3001 + Web3000 cho browser thật

Đây là hướng dẫn reproducible, **chưa thực thi startup/browser** trong lượt06D-A. Các port hiện đang có tiến trình dùng; chủ tiến trình cần dừng chúng trước phiên nghiệm thu, không kill tiến trình không xác định. Không chạy browser writer hoặc DB suite đồng thời trên cùng schema. Gemini cần một schema session riêng, không dùng schema regression của Codex hoặc DB phát triển.

Inventory đã đọc:

- Normal Nest scripts: `pnpm --filter @vocastep/api dev`/`start:dev` (watch) và `start:prod` sau build. Chúng đọc config thực; **không dùng trực tiếp** cho session test nếu chưa có DB/auth isolation.
- Root `db:learning-test:create`, `db:migrate:learning-test`, `db:status:learning-test`, `db:test:learning-test`: target allowlist và exact confirmation tại `test/support/learning-test-database.ts`; server phải10.4.32-MariaDB/loopback3306. Credentials đọc riêng rồi đổi schema trong bộ nhớ **trước connect**. `database-schema.ts` kiểm history/checksums/empty tables. Không có fallback kết nối dev khi guard fail.
- `adminFixture` → `authApp` tạo full AppModule/configureApp, **real Prisma override kết nối verified DB**, random JWT secret và ba users synthetic ADMIN/STUDENT/TEACHER; mặc định passwordHash disabled, token fixtures ngắn hạn. `PasswordService.hash` có thể đặt password chỉ cho đúng fixture user để browser login qua auth thật. `finally` cleanup exact owned IDs, imports/receipts/generated DRAFT targets, sessions/users và đóng app/client.
- Root `e2e:local:*`/`docs/LOCAL_E2E.md` là workflow R2 có opt-in/manifest/object-ledger riêng, API mặc định3113. Không dùng nguyên workflow này làm bằng chứng no-R2/port3001.
- `apps/web/next.config.ts` rewrite `/api/v1/:path*` sang backend origin/base path từ NEXT_PUBLIC_API_BASE_URL, mặc định `http://localhost:3001/api/v1`. Browser có thể gọi same-origin `/api/v1`, giữ cookies/Origin; không intercept fetch để giả HTTP success.

### Session mới, không chỉnh `.env`

PowerShell ở root; chọn suffix mới để tránh schema của runner/Gemini khác. Các create/migrate sau là workflow sẵn có cho **schema mới**, chưa chạy trong lượt này; nếu target đã có tables thì create phải refuse, không reset/drop.

```powershell
if (Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
    Where-Object { $_.LocalPort -in 3000,3001 }) {
  throw 'Ports 3000/3001 are in use; arrange the existing owners first.'
}
$suffix = node -e "process.stdout.write(require('node:crypto').randomBytes(6).toString('hex'))"
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_'+$suffix
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
$env:VOCASTEP_DB_MODE='learning-test'
$env:MEDIA_STORAGE_PROVIDER='disabled'
$env:MEDIA_ENRICHMENT_ENABLED='false'
$env:ENRICHMENT_ENABLED='false'
$env:VOCAB_DICTIONARY_LIVE_ENABLED='false'
pnpm db:learning-test:create
if ($LASTEXITCODE -ne 0) { throw 'Create refused; do not reset an existing schema.' }
pnpm db:migrate:learning-test
if ($LASTEXITCODE -ne 0) { throw 'Migration failed; inspect safely before proceeding.' }
pnpm db:status:learning-test
if ($LASTEXITCODE -ne 0) { throw 'Preflight failed.' }
```

Ghi lại **tên schema không chứa credentials** để postflight. Trong cùng shell đặt password test ngẫu nhiên ở process env, giữ riêng để nhập form; không ghi vào report/source hoặc dump env. Ví dụ dùng Read-Host -AsSecureString và System.Net.NetworkCredential để chuyển vào `VOCASTEP_BROWSER_PASSWORD`, bỏ biến khỏi process sau startup/cleanup. Password phải12..128 ký tự.

```powershell
$sessionPassword = Read-Host 'Private synthetic session password (12..128 characters)' -AsSecureString
$env:VOCASTEP_BROWSER_PASSWORD=[System.Net.NetworkCredential]::new('', $sessionPassword).Password
Remove-Variable sessionPassword
```

Tạo file launcher tạm `apps/api/test/.stage6-browser-session.ts` từ đoạn dưới (không commit). Dùng existing fixtures, không sửa production bootstrap. Chỉ dùng browser để import self-authored content/đọc batch/rows/readiness trong session này; fixture cleanup tự tìm imports của actor và DRAFT targets/entries đã tạo. Không tạo thủ công domain entities ngoài fixture ledger; nếu cần workflow khác, thêm exact owned IDs qua fixture helpers trước và chứng minh cleanup.

```ts
import { adminFixture } from './support/admin-fixture';
import { verifiedTestDatabaseService } from './support/database-client';
import { inspectDatabase } from './support/database-schema';
import { PasswordService } from '../src/auth/password.service';
import { createInterface } from 'node:readline/promises';

async function gate() {
  const db = await verifiedTestDatabaseService();
  try {
    await inspectDatabase(db, 'test', false);
  } finally {
    await db.onModuleDestroy();
  }
}

async function main() {
  if (process.env.VOCASTEP_DB_MODE !== 'learning-test')
    throw new Error('Explicit isolated DB mode required.');
  const password = process.env.VOCASTEP_BROWSER_PASSWORD;
  if (!password || password.length < 12 || password.length > 128)
    throw new Error('Private test password required.');
  delete process.env.VOCASTEP_BROWSER_PASSWORD;
  await gate();
  try {
    await adminFixture(async (f) => {
      const user = await f.service.client.user.update({
        where: { id: f.owned.users[0] },
        data: { passwordHash: await f.app.get(PasswordService).hash(password) },
        select: { email: true },
      });
      const topic = await f.createTopic('readiness');
      await f.app.listen(3001, '127.0.0.1');
      // Synthetic identity/IDs only; never print password, token or config.
      console.log({ email: user.email, readinessTopicId: topic.id });
      const input = createInterface({
        input: process.stdin,
        output: process.stdout,
      });
      try {
        await input.question(
          'API ready. Stop browser writes, then press Enter for cleanup. ',
        );
      } finally {
        input.close();
      }
    });
  } finally {
    await gate();
  }
}

void main().catch(() => {
  console.error(
    'Browser fixture failed; details suppressed. Check identity/cleanup before reuse.',
  );
  process.exitCode = 1;
});
```

Chạy foreground, chờ “API ready”, sau đó mở shell Web riêng:

```powershell
# API shell, from root; inherit the session variables above
pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json test/.stage6-browser-session.ts
# On normal exit, verify the same target, then remove only this temporary launcher.
Remove-Item Env:VOCASTEP_BROWSER_PASSWORD -ErrorAction SilentlyContinue
pnpm db:status:learning-test
if ($LASTEXITCODE -ne 0) { throw 'Cleanup incomplete; do not reset/drop or reuse.' }
Remove-Item -LiteralPath apps/api/test/.stage6-browser-session.ts
```

```powershell
# Web shell, from root; API must already report ready
$env:NEXT_PUBLIC_API_BASE_URL='http://127.0.0.1:3001/api/v1'
pnpm --filter @vocastep/web dev --port 3000
```

Mở `http://localhost:3000`, dùng synthetic email của launcher và password riêng để login qua UI/API thật. Nest trusted Origin mặc định là `http://localhost:3000`; giữ hostname browser này nhất quán. Nếu startup/auth fail thì kiểm tra config an toàn, không fallback sang dev schema. Không force-kill API trước cleanup; kết thúc Web/browser writes trước, Enter ở API shell cho `finally`, rồi postflight. Nếu process bị kill ngoài dự kiến, giữ schema riêng để điều tra/cleanup exact IDs, không coi là PASS hoặc xóa cả schema cho nhanh.

Scope browser session: auth/import/list/detail/rows/readiness dùng backend HTTP và DB thật. Providers/storage đang disabled, nên capability/error states được trả thật; successful paid TTS/upload/recovery không có trong session này. Muốn fixture upstream thành công phải khai báo rõ fake transport/storage boundary tại Nest test DI (helpers đã có), vẫn dùng HTTP/DB thật nhưng **không** gắn PROVIDER_REAL/R2_REAL. Nếu browser network bị intercept thì không gắn BROWSER_REAL cho flow đó. Gemini cần ghi network/status/row states/replay evidence của chính phiên chạy, không lấy các backend test counts làm browser acceptance.

## 7. Còn lại và verdict

I-01 đã có red/green HTTP và full local DB proof; I-03 đã sửa đúng bảng được audit chỉ ra. Không phát hiện blocker backend mới trong phạm vi này. Browser startup snippet là hướng dẫn chưa chạy; API3001/Web3000 listeners hiện hữu chưa được chứng minh là dùng source mới hoặc schema test. Whole-worktree whitespace warning thuộc file frontend cần Gemini xử lý.

**BACKEND FIXED.** Gemini tiếp tục frontend/API integration và browser thật trên schema riêng với source backend mới. BROWSER_REAL/PROVIDER_REAL/R2_REAL vẫn NOT_RUN ở06D-A; những phần đó và Stage6 acceptance không được suy ra từ kết quả backend. Không bắt đầu Stage7.
