# Báo cáo Prompt 03A — Bulk text import backend

Ngày: 2026-10-20. Baseline nhánh `main`, working tree sạch trước khi sửa.
Đã đọc prompt đính kèm, AGENTS.md, README, UI design/resources, backend/API/auth/DB
conventions, audit 1B, hai tài liệu 02B và prototype Bulk Content Studio hiện có.
Không tạo lại dự án; không sửa giao diện.

## 1. Tài liệu Giai đoạn 2 và contract

Đã dùng CONTENT_IMPORT_SOURCE_AND_LICENSE_POLICY.md và
BULK_IMPORT_API_CONTRACT_PROPOSAL.md. Cả hai còn ghi PROPOSED; không coi là đã duyệt.
[BULK_IMPORT_API.md](./BULK_IMPORT_API.md) chốt contract MVP thực tế, có request/
response, error codes, duplicate policy, state transitions và local smoke test.

Giữ ADMIN owner scope, REVIEW/no-overwrite, một topic/batch, giới hạn nguồn và
short row transactions. Thu hẹp proposal thành text đồng bộ: create 201,
preview/commit/retry 200, không worker/outbox/queue, không patch/cancel/validate
endpoint riêng. Quyết định CREATE/REUSE/SKIP gửi lúc commit; sửa input dùng batch
mới. Chỉ SELF_AUTHORED assertions, chưa nhận LICENSED/evidence/provenance vì chưa
có server evidence registry. Không giả tạo việc xác minh bản quyền.

## 2. API, DTO, service, schema và migration

Thêm module `apps/api/src/content-import/`: controller, nested validated DTOs,
parser/types, engine nghiệp vụ, orchestration service, repository/UoW và tests.
Controller mỏng, persistence qua Prisma repository; UoW kế thừa AdminUnitOfWork
để dùng cùng thao tác content/link/audit trong transaction của dòng.

Sáu route dưới `/api/v1/admin/content-imports`: POST preview, POST create,
GET batch, GET rows, POST commit, POST retry. Giữ envelope/request ID/errors và
auth guards hiện có. Swagger có request DTO, bearer/Origin/key, route descriptions.

Ba bảng mới: ContentImportBatch, ContentImportRow, ContentImportAction; hai enum
status riêng. Migration forward `20261020000000_content_import` tạo ba bảng,
unique/indexes và bốn FK; giữ nguyên migration lịch sử/core content fields.
Không cần seed/backfill. Đã mở rộng offline migration checker và allowlist/harness
DB test để kiểm tra đủ 10 migrations, 37 FKs và cleanup đúng fixture IDs.

Thêm direct dependency express@5.2.1 đúng bản Nest adapter đang dùng, cài offline,
không tải package mới/nâng cấp dependency graph. Parser JSON giới hạn 4 MiB chỉ
cho import routes; default limits các route khác được giữ. Không có biến cấu hình
mới nên không cần đổi .env.example. Không sửa .env/secrets/deployment config.

## 3. Parser, validation, duplicate và row errors

CSV/JSON explicit; source tối đa 2 MiB UTF-8, 1.000 data rows, CSV chín cột allowlist.
CSV hỗ trợ BOM, tiếng Việt, quoted commas, escaped quotes, quoted newlines. Kiểm
encoding, cấu trúc/header/cell count, empty input, field type/length, CEFR enum,
target DRAFT và level alignment. JSON rows phải là object, không ép kiểu/null hay
nhận media/provider fields. rowNumber 1-based data record, không tính CSV header.

Preview không ghi domain hoặc staging; create chỉ ghi staging/audit, chưa tạo
topic/entry/sense. Diagnostics có field/code/message/severity/stage/retryable;
errors chặn chọn dòng, warnings có thể được xác nhận. Summary total/valid/warnings/
invalid/duplicates, preview 50 dòng đầu và paginated persisted rows.

Phân biệt entry đã tồn tại và sense tuple đã tồn tại. File duplicates dùng tuple
headword/CEFR/meaning với conservative Unicode collision key; DB collation/unique
checks là quyết định cuối. Existing entry cần explicit entryId khi thêm sense;
existing sense cần explicit REUSE hoặc SKIP. Không overwrite IPA/spelling/content/
status đã có. Một headword mới có nhiều senses trong batch dùng chung một entry.
Display order append, tối đa 100 associations/topic; lỗi capacity theo dòng có
rollback. Confirm rights/CEFR/mọi field được kiểm tra lại trước ghi.

## 4. Idempotency, batch status và retry

Receipts/key/hash bền vững, unique owner/createKey và batch/operation/key. Gửi
lại cùng key/body trả snapshot cũ; body khác 409. Commit freeze input/selection,
reparse candidate và recheck DB trong mỗi row transaction. Domain writes, result
mapping và audit atomic; response loss không tạo lại effects.

Batch NEEDS_REVIEW/PREVIEW_READY → RUNNING → SUCCEEDED/PARTIAL_FAILED/FAILED.
Đếm đúng committed/reused/failed/skipped; HTTP 200 không đại diện mọi dòng thành công.
Lease 60 giây với fencing/renewal từng transaction: gián đoạn được resume bằng
đúng key/body sau lease expiry; không có worker tự chạy nền. Dòng hoàn tất không
chạy lại. Chỉ transient DB failures retry được, tối đa ba persisted attempts;
không sửa frozen input hay reset attempts. Row diagnostics cũ được xóa khi retry
thành công, giữ validation warnings. Retention MVP giữ nguyên ledger/rows/receipts,
chưa có automatic purge; production retention/quota cần thiết kế tiếp.

## 5. Security, authorization và publication gate

Tái sử dụng AuthEnabledGuard/AccessTokenGuard/AdminGuard/AuthOriginGuard, dựa trên
current ACTIVE identity từ DB; JWT/body role không được tin. Batch owner-only,
Admin khác nhận 404. Quyền ACTIVE ADMIN kiểm tra lại trong mỗi transaction ghi.
Strict DTO reject mass assignment và confirmations giả kiểu. UTF-8/byte caps áp
trước decoding; compressed/unsupported HTTP transport bị từ chối.

Records mới luôn DRAFT; REUSE không đổi records đã xuất bản. Không approve media,
publish/unpublish hoặc bypass publication/Learning gate. Test chứng minh imported
text thiếu media bị publication từ chối và public catalogue trả 404. Không log raw
file, SQL, secrets/signed URLs. Không gọi provider hay thao tác R2 thật.

## 6. Kiểm thử thực tế

Process test dùng NODE_ENV=test và MEDIA_STORAGE_PROVIDER=disabled, không chỉnh
.env. Lượt HTTP đầu thất bại vì MEDIA_PUBLIC_BASE_URL local hiện có không hợp lệ
cho test mode; đã chạy lại bằng process-only disabled storage. Lượt DB đầu 50/51
PASS: assertion cũ đếm 33 FKs thay vì 37; sau cập nhật schema expectation đã PASS.

| Lệnh                                    | Kết quả cuối                                                      |
| --------------------------------------- | ----------------------------------------------------------------- |
| `pnpm --filter @vocastep/api test`      | PASS 317 tests / 28 suites                                        |
| `pnpm --filter @vocastep/api test:e2e`  | PASS 569 tests / 18 suites, offline/fakes                         |
| `pnpm db:learning-test:create`          | PASS, target mới riêng, không reset                               |
| `pnpm db:migrate:learning-test`         | PASS, đủ 10 migration checksums, application tables empty         |
| `pnpm db:test:learning-test`            | PASS 52/52, gồm 10 importer DB tests và real local HTTP CSV smoke |
| `pnpm --filter @vocastep/api lint`      | PASS                                                              |
| `pnpm --filter @vocastep/api typecheck` | PASS                                                              |
| `pnpm prisma:validate`                  | PASS                                                              |
| `pnpm prisma:check-migration`           | PASS, offline schema/SQL consistency                              |
| `pnpm format:check`                     | FAIL do 5 file frontend baseline, ngoài phạm vi thay đổi          |
| `git diff --check`                      | PASS                                                              |

Năm file baseline format: apps/web/src/features/admin/bulk-import/
bulk-import-studio.tsx, mock-data.ts, types.ts; apps/web/test/bulk-import-core.spec.ts,
bulk-import-journey.spec.ts. Giữ nguyên chúng. Backend formatting được kiểm tra riêng.
`pnpm --filter @vocastep/api build` và backend changed-file Prettier check đã PASS.
Hai tài liệu mới được format/check riêng vì docs/ nằm trong prettierignore.

DB mới giữ lại: `127.0.0.1:3306/vocastep_learning_engine_test_c9d2a73e5b18`, MariaDB
10.4.32. Guard xác minh server/target/history, suite dọn exact fixture IDs và xác
minh application tables rỗng sau test. Không kết nối DB production/vocastep_dev;
chỉ tái sử dụng private local credential source của runner có sẵn, không in URL/key.

## 7. Giới hạn và rủi ro chưa xác minh

Chưa chứng nhận Oracle MySQL 8.4, chưa browser/live R2/provider integration hoặc
production load/latency benchmark. Source rights SELF_AUTHORED là assertion của
Admin; licensed data vẫn bị từ chối. Frontend studio còn mock. Chưa có job nền,
automatic recovery, cancel/edit/purge endpoints, global rate/admission quotas.
MVP đồng bộ cần giữ key/body pending để resume. Retention indefinite cần policy
riêng trước production; không xóa receipts độc lập với effects.

## 8. Local smoke test an toàn

Theo [BULK_IMPORT_API.md](./BULK_IMPORT_API.md) và LOCAL_DATABASE.md: process-only
NODE_ENV=test, MEDIA_STORAGE_PROVIDER=disabled; xác nhận exact isolated schema nêu
trên thuộc task rồi chạy db:status:learning-test và db:test:learning-test. Fresh
machine phải chọn suffix mới và theo create → migrate → status → test của runner.
Suite có actual HTTP/auth/Prisma CSV preview → create → commit → results, foreign
Admin 404 và cleanup. Không cần seed admin/default password hay dùng dữ liệu thật.

Không deploy, commit hoặc push. Không thay secrets, file env, production config,
không tích hợp enrichment/TTS/image discovery/generation. Working tree được giữ để
review toàn bộ thay đổi.
