# Nghiệm thu Stage 3 — Bulk Vocabulary Import (Prompt 03C)

Ngày kiểm tra: **2026-10-21**, Asia/Saigon. Phạm vi: đối chiếu source 03A/03B,
chạy kiểm thử thật, sửa backend tối thiểu; **không bắt đầu Giai đoạn 4**.

**Kết luận: NO-GO cho nghiệm thu tích hợp đầy đủ.** Backend và các suite hiện có
đạt các kiểm tra ghi bên dưới; frontend còn thiếu phân trang/chọn dòng sau dòng
50 và cơ chế phục hồi action sau mất response. Browser suite có chạy thật nhưng
mock import API, không chứng minh browser → backend → DB thật.

## 1. Repository snapshot và phạm vi đã đọc

- Repository: `E:\Project\VocaStep`, branch `main...origin/main`.
- HEAD đầu lượt: `ed92eec16036351c4e1748f01efb849f21f21dc4`.
- Runtime xác minh: Node v22.13.1, pnpm 10.34.5.
- `git status --short --branch`: worktree/index sạch lúc bắt đầu. Không có thay
  đổi chưa commit cần ghi đè; cuối lượt chỉ có các file ghi ở mục 6 và báo cáo này.
- Không dựa vào kết quả 03A lịch sử để đánh dấu PASS hiện tại.

Các nguồn đã kiểm tra:

| Nhóm                 | File/source                                                                                                                                                                                                                         |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quy ước              | AGENTS.md, README.md, root/API/web package.json; web AGENTS.md; docs/UI_DESIGN_SYSTEM.md, UI_RESOURCES.md, LOCAL_DATABASE.md                                                                                                        |
| Contract/lịch sử     | docs/BULK_IMPORT_API.md, BULK_IMPORT_IMPLEMENTATION_REPORT.md, BULK_IMPORT_API_CONTRACT_PROPOSAL.md, CONTENT_IMPORT_SOURCE_AND_LICENSE_POLICY.md, BACKEND_CONTENT_IMPORT_AUDIT.md                                                   |
| Backend import       | apps/api/src/content-import/: controller, DTO, service, repository, engine, parser, types, body parser, module và hai unit spec                                                                                                     |
| HTTP/security        | app.module.ts, config/configure-app.ts, auth/auth.guards.ts, auth.service.ts, admin/admin.guard.ts, common/http/api-exception.filter.ts và envelope                                                                                 |
| Domain/DB            | prisma/schema.prisma, 20261020000000_content_import/migration.sql; admin/publication.service.ts, learning/learning.engine.ts                                                                                                        |
| DB harness           | test/learning-db-tools.ts, support/learning-test-database.ts, database-schema.ts, database-client.ts, admin-fixture.ts; test/run-db.ts                                                                                              |
| Frontend runtime     | src/lib/admin-import-api.ts, admin-import-contracts.ts, api-client.ts; features/admin/bulk-import/bulk-import-studio.tsx, types.ts, mock-data.ts; admin-errors.ts                                                                   |
| Test/browser harness | API content-import.e2e-spec.ts, content-import.db-spec.ts, admin.e2e-spec.ts; web bulk-import-core.spec.ts, bulk-import-journey.spec.ts, admin-fixtures.ts, browser-test.ts, api-harness.cjs, run-browser.mjs, playwright.config.ts |

03B hiện có API client/runtime guards và UI gọi API thật trong source. Không có
căn cứ gọi toàn bộ UI là mock như ghi chú lịch sử trong tài liệu 03A; **mock nằm
ở browser test fixtures**, không thay thế implementation frontend.

## 2. API contract thực tế và UI mapping

Base `/api/v1/admin/content-imports`. Mọi route dùng enabled auth, bearer token,
current ACTIVE ADMIN; POST cần trusted Origin. Batch đọc/ghi theo owner; foreign
Admin nhận 404. Route được đăng ký qua ImportModule trong AppModule.

| Endpoint/method    | Contract từ backend                                                                                       | Frontend mapping và kết quả                                                                                                                   |
| ------------------ | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| POST `/preview`    | schemaVersion=1, input, target, sourceDeclaration, duplicatePolicy=REVIEW; HTTP 200, không persist        | adminImportApi.preview dùng đúng POST/body/decoder; UI handleRunPreview hiển thị summary/diagnostics                                          |
| POST base          | Cùng input; UUID Idempotency-Key; HTTP 201, batchId/revision=1/previewHash, **tối đa 50 rows**, truncated | adminImportApi.create đúng method/header; UI tạo batch trước commit                                                                           |
| GET `/:id`         | Batch view: status/phase/revision/hash/counts/progress/topicId/allowedActions/timestamps                  | adminImportApi.get đúng; UI refresh chỉ cập nhật batchView, chưa refresh kết quả dòng                                                         |
| GET `/:id/rows`    | page/limit, mặc định 1/20, tối đa 50; data array + meta                                                   | API client có rows và pagination decoder, **UI không gọi phương thức này**                                                                    |
| POST `/:id/commit` | expectedRevision, previewHash, 1–100 unique decisions; UUID key; HTTP 200 kể cả partial failure           | Client đúng schema/header; UI map server row IDs, confirmations và optional entryId/senseId, nhưng chỉ iterate batch.rows của response create |
| POST `/:id/retry`  | expectedRevision, 1–100 unique rowIds; UUID key; HTTP 200 action result                                   | Client đúng schema/header; UI retry theo dòng, nhưng mỗi click sinh key mới và không giữ pending action                                       |

Success envelope: `{success:true,message,data,meta?}`; frontend request() unwrap
data/meta một lần. Error envelope có `{success:false,message,error:{code,details},
requestId}`. Malformed/DTO 400; source/body cap 413; unsupported transport 415;
state/hash/key/revision conflicts 409. Domain subcodes như PREVIEW_STALE nằm trong
`error.details[].codes`; top-level vẫn CONFLICT. Row diagnostics là **data**, có
field/code/message/severity/stage/retryable. Không phát minh endpoint/field mới.

Input CSV/JSON rõ format, 2 MiB source/1.000 rows/9 CSV columns; HTTP JSON 4 MiB.
JSON nhận rows array, không encoded JSON string; UI parse file JSON rồi gửi array.
Một target: DRAFT topicId hoặc newTopic. Sense CEFR theo enum 7 mức và bằng target.
Chỉ SELF_AUTHORED với provider/attribution; LICENSED/evidence không được hỗ trợ.

UI có loading preview/commit/retry, dialog confirmations, success/partial/error
banners và error display. 7 browser import tests đã thực thi được các trạng thái
cơ bản với mocks; các giới hạn/recovery dưới mục 7 chưa được các test đó bao phủ.
Runtime guard frontend đã được dùng trực tiếp để kiểm tra **response thật** trong
API DB tests: preview, create, batch, rows, commit đều nhận qua HTTP; partial/retry
result được kiểm từ service/Prisma thật. Đây là kiểm tra decoder/HTTP/Prisma,
không phải live browser integration.

## 3. Test matrix và phạm vi bằng chứng

PASS = đã chạy và đúng trong phạm vi ghi rõ; FAIL = có bằng chứng sai; BLOCKED =
thiếu prerequisite đã xác minh, không giả lập PASS; NOT RUN = chưa thực thi hoặc
ngoài phạm vi. Không suy rộng kết quả mocked sang persistence/browser thật.

| Hạng mục                                                               | Trạng thái                   | Bằng chứng và giới hạn                                                                                          |
| ---------------------------------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------- |
| CSV UTF-8/BOM/tiếng Việt, quoted comma/quote/newline                   | PASS                         | parser unit; CSV qua HTTP/auth/Prisma trong DB suite                                                            |
| JSON hợp lệ, malformed JSON, non-object row                            | PASS                         | parser unit/HTTP boundary; JSON commit với DB thật                                                              |
| Empty/header-only/missing/duplicate/unknown header; cell count/quoting | PASS                         | import.parser.spec.ts                                                                                           |
| 2 MiB source, 4 MiB HTTP, 1.001 rows, cell/field caps                  | PASS                         | parser và HTTP tests; không phải load benchmark                                                                 |
| Thiếu field/sai kiểu/CEFR/unknown properties; row/field errors         | PASS                         | parser/engine/DTO HTTP tests                                                                                    |
| Malformed decisions items                                              | PASS sau sửa                 | 6 HTTP regression cases; trước sửa `decisions:[[]]` lọt qua boundary                                            |
| Browser đọc 400/413 envelope qua CORS                                  | PASS ở HTTP boundary sau sửa | Có ACAO đúng Origin, credentials và requestId; chưa phải browser malformed/oversize test                        |
| Preview và staging không tạo topic/entry/sense/link                    | PASS                         | DB test đếm cả bốn bảng trước/sau; preview không tạo staging                                                    |
| Duplicate trong file/DB; entry khác sense                              | PASS                         | parser/engine và DB CREATE/REUSE/no-overwrite tests                                                             |
| Commit DRAFT, quan hệ, order, partial failure/counts                   | PASS                         | DB thật; transient P1001 được fault-inject, không tắt server DB                                                 |
| Idempotency/retry/concurrent batches                                   | PASS                         | Durable receipts, replay/hash mismatch, attempts, real concurrent transactions; không duplicate                 |
| Interrupted completion/lease recovery                                  | PASS backend                 | Fault-inject completion failure và đặt expiry của **test action**; không phải kill-process/browser timeout test |
| Batch lifecycle và đọc owner-scoped rows/results                       | PASS                         | DB lifecycle/HTTP + cross-app frontend decoders                                                                 |
| Pagination >50/source metadata                                         | PASS backend                 | New 60-row DB test: create 50, pages 50+10, commit đủ 60, source assertions giữ nguyên                          |
| Authorization anonymous/STUDENT/TEACHER/current role/Origin            | PASS backend                 | admin.e2e-spec routes + DB foreign Admin 404, inactive actor denial                                             |
| Không auto publish/approve, không bypass Learning                      | PASS                         | DB DRAFT/publishedAt null, publish bị 400/public 404; publication và Learning suites PASS                       |
| Frontend core contracts                                                | PASS                         | 116 Node/core tests, không cần browser                                                                          |
| Browser suite hiện có                                                  | PASS có giới hạn             | 143/143 Chromium tests; 7 Bulk Import cases, import API bị route mock                                           |
| UI chọn/commit dòng 51–100                                             | FAIL source audit            | UI chỉ dùng create.rows ≤50, không gọi rows pagination; chưa có browser regression cho case này                 |
| UI phục hồi create/commit/retry sau mất response                       | FAIL source audit            | Keys/body không được giữ để replay; chưa có browser regression cho case này                                     |
| Browser → backend → DB thật cho import                                 | NOT RUN                      | Harness browser hiện chủ động chặn Prisma; phải bổ sung môi trường/scenario riêng ở bước Gemini                 |
| File picker CSV/JSON/BOM/byte boundaries trong browser                 | NOT RUN đầy đủ               | Test tên “file constraints” chỉ click preview rỗng, không setInputFiles hoặc upload oversized file              |
| Bulk route TEACHER denial riêng trong browser                          | NOT RUN riêng                | Test có tên student/teacher thực tế chỉ dùng STUDENT; backend đã kiểm cả hai role                               |
| Root lint/typecheck/build                                              | PASS                         | Chạy scripts thật, cả hai apps                                                                                  |
| Root format check                                                      | FAIL baseline                | 7 frontend files, giữ nguyên theo yêu cầu không sửa frontend                                                    |
| Oracle MySQL 8.4 / live R2/providers / production                      | NOT RUN                      | DB đã xác minh là MariaDB 10.4.32; cloud/production ngoài phạm vi, không gọi                                    |

Không có kết quả giả lập nào được ghi như live DB/provider PASS. Không dùng nhãn
BLOCKED thay cho một kiểm tra chưa thử hoặc chưa có trong test suite.

## 4. Database integrity, duplicate và retry

Target mới của lượt này: `127.0.0.1:3306/vocastep_learning_engine_test_03c021c6a917`.
Runner từ chối target đã tồn tại, xác minh server MariaDB 10.4.32/port/database,
history/checksums và dữ liệu rỗng trước khi ghi. Chỉ private local credential source
được runner tái sử dụng; không in credential/URL, không kết nối schema vocastep_dev.
Không reset/drop schema và không chạy production migration.

Đã apply đủ 10 migration trên schema mới; schema test kiểm enum/index/37 FKs và
CHECK enforcement. ContentImportBatch/Row/Action có unique receipts/ordinal và
RESTRICT FKs. Không thay đổi schema/migration trong 03C.

- New 60-row test xác nhận topic/entry/sense/link counts không đổi sau preview và
  staging. Create trả 50 rows/truncated; GET rows trả pages 50+10; commit explicit
  60 IDs tạo đúng 60 COMMITTED_DRAFT, không mất dòng và frontend decoder chấp nhận.
- SourceDeclaration provider/attribution được đối chiếu đúng JSON trong DB cả trước
  và sau commit. Đây là self-authored assertion, không chứng nhận license; không
  backfill hay gán license cho core/media. Không lưu raw CSV.
- Existing sense chỉ REUSE rõ entryId/senseId; duplicate CREATE thất bại mà không
  đổi nghĩa cũ. Association có sẵn không đổi order; entry mới nhiều sense dùng chung.
- Transaction từng row gồm content/link/result/audit. Fault-injected row audit fail
  rollback cả entry/sense/link; topic rỗng DRAFT có thể còn theo contract.
- Partial failure cho đúng committed/failed counts; failed row không có orphan entry.
  Retry thành công giữ successful row attempts=1, failed row attempts=2, xóa COMMIT
  error cũ. Completed/skipped rows không chạy lại.
- Replay cùng key trả snapshot cũ; payload thay đổi bị conflict. Concurrent create
  cùng key trả cùng batch; concurrent batches cùng headword chỉ một effect thành công.
- Recovery test lưu xong row nhưng completion transaction fail; replay khi lease
  active bị conflict, sau expiry tiếp tục không lặp row. Retry budget ba persisted
  attempts được đọc từ source; test hiện không ép exhaustion đủ ba lần.

Kết quả cuối **53/53 DB tests**, gồm **11 import tests**. Runner xác nhận mọi fixture
row đã dọn đúng IDs, application tables rỗng, migration checksums/history nguyên vẹn.
Schema test được giữ lại cùng lịch sử migration; không xóa database.

## 5. Authorization, publication và source/license

AccessTokenGuard authenticate current DB identity, AdminGuard không tin JWT/body
role. Mỗi transaction ghi importer kiểm lại ACTIVE ADMIN; batch query có ownerId.
HTTP integration kiểm anonymous 401, STUDENT/TEACHER 403 và trusted Origin; DB test
promote một foreign test user thành ADMIN rồi xác nhận batch/rows vẫn 404. Inactive
actor không tạo topic. DTO whitelist/forbidNonWhitelisted ngăn status/actor/role
mass assignment, confirmations sai kiểu và unknown fields.

Import không gọi publish/approve/unpublish hoặc Learning lifecycle. Entry/sense/topic
mới DRAFT, publishedAt null, không có image/audio được tự tạo. Imported topic bị
publication gate từ chối và không lọt public catalogue. Learning contentSnapshot
vẫn đòi PUBLISHED, publication validity, ít nhất 5 bộ headword/image/audio distinct
và safe game URLs. Không diễn giải import SUCCEEDED thành learning-ready.

Source policy hiện chỉ SELF_AUTHORED; LICENSED/evidence/row provenance bị 400.
Provider/attribution giữ trong ledger, được test mới đối chiếu. Không có fetch URL,
dictionary/TTS/image integration, không provider key ở browser. Logs dùng safe
envelope/fingerprint, không raw CSV/cookie/token/SQL. Các ERROR log do suite cố ý
fault-inject không đồng nghĩa test thất bại; kết quả Jest/TAP cuối là bằng chứng.

## 6. Lỗi backend đã sửa, file thay đổi và regressions

| ID / mức độ                                 | Bằng chứng trước sửa                                                                                                                      | Sửa tối thiểu / kết quả                                                                                                                                 |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BE-01 / P2 — decision không phải object     | Regression `decisions:[[]]` được HTTP boundary chấp nhận 200 khi service stub; request sai cấu trúc có thể vào business logic thay vì 400 | CommitImportDto thêm `@IsObject({each:true})`; 6 cases null/boolean/number/string/array/empty object đều 400 VALIDATION_ERROR, không gọi commit service |
| BE-02 / P2 — CORS bị bỏ qua ở parser errors | Response 413 có error envelope nhưng `access-control-allow-origin` undefined; browser cross-origin không đọc được response                | Đăng ký scoped importBodyParser sau enableCors; tests 413 và malformed JSON 400 có ACAO đúng Origin, 413 có allow-credentials=true                      |

BE-01 không phải bằng chứng bypass authorization hoặc domain corruption; lỗi nằm
ở DTO boundary. BE-02 được tái hiện ở HTTP headers; browser-specific malformed body
regression chưa được thêm vì không sửa frontend/tests frontend trong task này.

File thay đổi:

1. apps/api/src/content-import/import.dto.ts — một decorator.
2. apps/api/src/config/configure-app.ts — đổi thứ tự CORS/parser, thêm comment.
3. apps/api/test/content-import.e2e-spec.ts — malformed decisions và CORS regressions.
4. apps/api/test/content-import.db-spec.ts — dùng decoder frontend thật trên actual
   HTTP/DB results, thêm 60-row pagination/no-domain-write/source metadata test.
5. docs/BULK_IMPORT_STAGE3_ACCEPTANCE_REPORT.md — báo cáo này.

Không sửa apps/web, package/lockfile, schema/migration, .env/secrets/deployment config.
Không thêm endpoint, queue/provider hoặc redesign.

## 7. Blockers frontend cho Gemini

Các finding dưới đây dựa vào source hiện tại và contract/behavior backend đã test;
**chưa có browser regression tái hiện các trường hợp lỗi này**. Browser suite xanh
không phủ chúng vì fixtures chỉ có ba rows và không mô phỏng mất action receipt.

### FE-01 / P1 — không chọn/commit được các dòng sau 50

`bulk-import-studio.tsx:432` chỉ iterate `batch.rows`, trong khi backend create
truncate 50 (`import.service.ts:168`). API client có rows() nhưng UI không gọi.
Badge ở `bulk-import-studio.tsx:1113` chỉ báo hiển thị 50, không có pagination.
Với 60 rows, backend có đủ dữ liệu (test mới pages 50+10/commit 60 PASS), nhưng UI
chỉ tạo decisions cho 50 đầu; các dòng sau bị SKIPPED theo contract. Đây là thiếu
khả năng chọn/review, không phải backend làm mất dữ liệu hoặc âm thầm ghi đè.

Gemini cần tải persisted pages, giữ quyết định bằng server IDs, cho review/chọn
tối đa 100 explicit decisions hoặc thiết kế batch/subset rõ giới hạn trước commit.
Không đổi contract/backend chỉ để che lỗi này.

### FE-02 / P1 — mất key/body khi action outcome chưa rõ

`bulk-import-studio.tsx:421,472,501` tạo key mới mỗi click trong local function;
không lưu pending create/commit/retry request. request() timeout mặc định 15 giây
(`api-client.ts:200`), backend action có lease 60 giây và yêu cầu replay cùng key/body.
UI chỉ vào results sau commit response (`:483–486`). Nếu response bị mất sau khi
server đã tạo topic/commit, bấm lại tạo batch/key mới; newTopic slug có thể trả 409,
và original action không được resume. Existing topic còn có thể sinh staging batch
thừa. Retry mất response cũng không có đường replay receipt cũ.

Gemini cần giữ pending operation/batchId/key/body cho đến khi outcome xác nhận,
poll status/rows và replay đúng receipt sau timeout; không lưu access/refresh token
vào browser storage. Sửa quyền backend hoặc sinh key mới không giải quyết recovery.

### FE-03 / P2 — refresh summary không refresh row results

`handleRefreshBatch` ở `:524` chỉ setBatchView; table dùng `actionResult.rows` ở
`:1604` (xem source hiện tại). Khi server đã settle action qua replay/tab khác,
summary có thể mới nhưng failed rows/retry buttons còn cũ. Gemini cần refresh rows
và giữ snapshot đồng nhất với revision, có trạng thái RUNNING riêng thay vì banner
FAILED mặc định cho mọi trạng thái ngoài SUCCEEDED/PARTIAL_FAILED (`:1460` trở đi).

### FE-04 / P2 — presentation và coverage chưa đủ

- Row diagnostics ở `:1228`/`:1669` chỉ render code/message, không field; các message
  chung như “This field is required” chưa chỉ rõ field cho editor. Results còn dùng
  destructive/XCircle cho cả WARNING, dễ gây hiểu nhầm sau commit thành công.
- Existing topics chỉ lấy 50 và catch load lỗi không hiển thị (`:165–175`), chưa
  có pagination/error recovery cho target list lớn.
- Root format check FAIL ở 7 frontend files: bulk-import-studio.tsx, mock-data.ts,
  types.ts; lib/admin-import-api.ts; test/admin-fixtures.ts, bulk-import-core.spec.ts,
  bulk-import-journey.spec.ts. Không tự format chúng trong nhiệm vụ cấm sửa frontend.

## 8. Commands đã chạy và bằng chứng output

Từ repo root. Test processes đặt NODE_ENV=test, MEDIA_STORAGE_PROVIDER=disabled;
chỉ process env, không chỉnh file env. Build/browser script chỉ build local code,
không deploy, test API harness không được kết nối database/provider. Không chạy
pnpm validate vì format gate đã FAIL; các bước riêng đã chạy để có đủ evidence.

| Command                                                                                                                            | Kết quả thực tế                                                                             |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `git status --short --branch`, `git branch --show-current`, `git rev-parse HEAD`, `git log -3 --oneline`                           | Snapshot mục 1, không fetch/push                                                            |
| Get-Content UTF8 / rg --files / rg -n trên các file mục 1                                                                          | Source/contract audit; không in file env                                                    |
| `pnpm test`                                                                                                                        | PASS baseline: 317 unit / 28 suites, 569 HTTP / 18 suites, 116 web core; exit 0             |
| `pnpm --filter @vocastep/api exec jest --config ./test/jest-e2e.json --runInBand --runTestsByPath test/content-import.e2e-spec.ts` | RED rồi GREEN cho BE-01 và BE-02; cuối 20/20 PASS                                           |
| `pnpm --filter @vocastep/api test:e2e` sau regressions                                                                             | PASS cuối sau CORS fix: 575/575 / 18 suites, 25.69 giây                                     |
| `pnpm lint`, `pnpm typecheck`                                                                                                      | PASS root/API/web; không auto-fix frontend                                                  |
| `pnpm build`                                                                                                                       | PASS root/API/web; build thường được chạy lại sau browser script để bỏ test API base 3101   |
| `pnpm --filter @vocastep/api lint`, `typecheck`, `build` sau sửa CORS                                                              | PASS cả ba lệnh cuối, exit 0                                                                |
| `pnpm format:check`                                                                                                                | FAIL baseline 7 frontend files, exit 1                                                      |
| `pnpm prisma:validate`, `pnpm prisma:check-migration`                                                                              | PASS schema / 10 reviewed migrations offline                                                |
| `pnpm db:learning-test:create`, `pnpm db:migrate:learning-test` với exact suffix của lượt này                                      | PASS, target mới/MariaDB identity/10 migrations verified                                    |
| `pnpm db:test:learning-test`                                                                                                       | Baseline 52/52, sau acceptance extension **53/53**, 11 importer cases; cleanup/history PASS |
| `pnpm db:status:learning-test`                                                                                                     | PASS cuối: 10 migration checksums, application tables empty                                 |
| `pnpm --filter @vocastep/web test:e2e`                                                                                             | **143 passed (1.2m)**; 7 import browser cases, API import route mocked                      |
| Changed-file Prettier / report Prettier / `git diff --check`                                                                       | PASS; frontend diff rỗng                                                                    |

DB command process configuration, không chứa credential:

```powershell
$env:NODE_ENV = 'test'
$env:MEDIA_STORAGE_PROVIDER = 'disabled'
$env:VOCASTEP_LEARNING_TEST_DATABASE = 'vocastep_learning_engine_test_03c021c6a917'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED = $env:VOCASTEP_LEARNING_TEST_DATABASE
# Create/migrate đã hoàn tất trên schema mới; không gọi create lại hoặc reset.
pnpm db:status:learning-test
pnpm db:test:learning-test
```

Các output terminal tiêu biểu:

```text
Test Suites: 28 passed, 28 total
Tests:       317 passed, 317 total
Test Suites: 18 passed, 18 total
Tests:       575 passed, 575 total
116 passed (2.8s)
143 passed (1.2m)
# tests 53
# pass 53
# fail 0
PASS: all fixture rows removed; migration checksums/history intact.
PASS: isolated migration status; all ten migration checksums complete, application tables empty.
```

## 9. Quyết định nghiệm thu và bước tiếp theo

**NO-GO cho Stage 3 integration acceptance đầy đủ.** Backend core đủ bằng chứng
PASS trên MariaDB local cùng HTTP/unit tests; hai lỗi backend tìm thấy đã được sửa
nhỏ và có regressions. P1 frontend recovery/pagination vẫn còn, root format gate
chưa xanh, và chưa có live browser → backend → DB import acceptance. Không dùng
143 mocked-browser PASS để miễn các hạng mục này.

Gemini cần sửa frontend trong lượt riêng và bổ sung browser E2E:

1. CSV/JSON qua file picker, BOM/quoted multiline/tiếng Việt; empty, invalid JSON,
   missing field, 2 MiB/1.000-row boundaries; kiểm field + row error và input giữ nguyên.
2. Batch 60/100 rows: paginate/select/review đầy đủ, subset ≤100 rõ ràng; rows ngoài
   selection chỉ SKIPPED khi editor đã biết; existing topic vượt capacity có kết quả đúng.
3. Existing entry/new sense, exact sense REUSE, in-file duplicate, differing optional
   fields và IPA conflict; không âm thầm chọn/ghi đè nội dung ngoài quyết định editor.
4. Drop response sau create/commit/retry, timeout >15 giây, refresh/tab recovery và
   server lease 60 giây: replay đúng key/body, không duplicate/staging thừa hoặc action kẹt.
5. Partial success/retry exhaustion, RUNNING/polling, refresh summary + rows cùng revision;
   tách WARNING khỏi ERROR, pending/loading khóa hành động thích hợp.
6. ADMIN, STUDENT, TEACHER, foreign Admin; 400/409/413/415 hiển thị đúng qua CORS;
   DRAFT/public 404/publication gate giữ nguyên sau success.
7. Thực hiện một lượt **không mock import API**, trỏ vào DB local/test đã guard và
   fixture tự soạn, đối chiếu persisted counts/results/source metadata và cleanup.

Sau khi P1 được xử lý và các gate còn lại có bằng chứng mới, nghiệm thu lại trước
khi quyết định Giai đoạn 4. Lượt này không commit/push/deploy, không production DB,
không cloud provider/R2 thật, không thay credentials hoặc chỉnh frontend.
