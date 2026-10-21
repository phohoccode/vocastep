# Stage 4 — Backend implementation report

Ngày 2026-10-21. Kết luận kỹ thuật: **IMPLEMENTED — OFFLINE TESTED**. Không chờ/tạo/chạy lại báo cáo 03E. Không suy ra Stage 3 release GO hoặc Stage 4 production ready.

## Snapshot và phạm vi

Preflight: branch `main`, HEAD `82f93b36d9e45c108bb14daa938d807eaf6978df`. Ban đầu chỉ `apps/web/src/features/admin/bulk-import/bulk-import-studio.tsx` có diff 6+/6-. Giữ nguyên. Trong lượt làm, Gemini bổ sung `admin-studio.tsx`, thư mục frontend enrichment, frontend contracts/API; những file đó thuộc Gemini và **không được sửa bởi backend**. Không stash/reset, không commit/push/deploy; không sửa manifest/lockfile/root config, Stage3 import core/tests, media/R2/TTS hoặc Learning engine.

Đã đọc instructions, README, UI design/resources, Stage 2 source/license policy và proposal, Stage3 reports sẵn có, schema/migrations, Admin publication/service/repository/guards/envelope, import conventions và local DB harness. Mapping semantic → entity được ghi trước implementation trong [contract](./STAGE4_BACKEND_API_CONTRACT.md). Không có enrichment/review/provider module trước thay đổi này. Không tạo workflow thay thế importer.

## IMPLEMENTED

- `apps/api/src/enrichment/`: Nest module/controller, strict DTO, service, Prisma repository/unit of work, settings fail closed, safe error codes, provider interface, normalized candidates, offline adapter, bounded runner và unit tests.
- Lookup durable reservation trước provider; provider ngoài SQL transaction; persisted proposal/candidate hoặc NO_MATCH/FAILED; review/read/comparison; accept/edit + apply atomic; reject chỉ đổi review; durable receipt replay; audit.
- Exact topic/entry/sense membership; current ACTIVE ADMIN ở DB trước reserve/persist/apply; owner scope cho proposal; không tin actor/role/license/status/level từ client.
- Revision và canonical SHA256 target/dependency snapshot ngăn stale overwrite, explicit overwriteFields cho field đã có; Serializable transaction/retry; double submit/lost-response replay không tạo domain records mới. Không tạo entry/sense trong enrichment.
- Per-field provenance có sourceRef/dataset/fetch time/rights/verification/evidence kind; accepted ledger giữ valueHash/reviewer/time. Manual edits có provenance riêng, không gắn nhầm source cho tất cả field. Không default VI/CEFR; CEFR chỉ nhận evidence đúng sense hoặc manual review có confirm, match mọi attached topic.
- Timeout <=1s/attempt, abort/caller disconnect, tối đa 3 attempts, 25/50ms exponential backoff cho retryable faults, không retry malformed/license failure; process concurrency 2, 20 lookup/minute, 100 attempts/UTC day, không queue. Adapter không chịu abort giữ slot đến khi settle. Chỉ offline, không tính đây là distributed commercial quota system.
- Feature OFF mặc định; local/test explicit enable và loopback isolated test schema bắt buộc. Không có đường bật production/live provider. Không nhận URL; không có HTTP dictionary transport; IPA là literal, audio URL không được dùng làm IPA.
- Entry nhận synthetic có marker `syntheticOnly`, PublicationService giữ các gate cũ và thêm blocker xuất bản marker này. Không auto publish/unpublish/approve/mở learning readiness. Năm hoạt động giữ nguyên.
- TTL review 7 ngày, hết hạn không apply; GET ẩn và lazy-prune candidates. Không có purge scheduler; receipts/provenance giữ audit. Đây là retention của nội dung fixture tự viết, không được suy sang quyền provider thật.

## Files backend thay đổi

| Nhóm | Files |
|---|---|
| Runtime mới | `src/enrichment/enrichment.{controller,dto,error,module,repository,service,settings,types}.ts`, `provider.runner.ts`, `synthetic.provider.ts` |
| Wiring/envelope | `src/app.module.ts`, `src/common/http/api-exception.filter.ts` (safe code của EnrichmentException) |
| Synthetic publication block | `src/admin/publication.service.ts`, fixture property trong `publication.service.spec.ts` và `test/support/learning-fixture.ts` |
| DB | `prisma/schema.prisma`, migration `20261021000000_enrichment/migration.sql`, `scripts/check-migration.cjs` |
| Tests/harness | `src/enrichment/*.spec.ts`, `test/enrichment.e2e-spec.ts`, `test/enrichment.db-spec.ts`, Admin route inventory trong `test/admin.e2e-spec.ts`, `test/run-db.ts`, `test/persistence.db-spec.ts`, `test/learning-db-tools.ts`, `test/support/{database-schema,admin-fixture,auth-app}.ts` |
| Config/docs | API `.env.example`, ba tài liệu Stage4 backend/source license |

Mọi đường dẫn tương đối ở bảng trên dưới `apps/api/` trừ docs. Prisma formatter căn lại các model có relation mới; không đổi field/domain semantics cũ. Prisma Client được generate theo script hiện tại trong thư mục ignored; không commit generated client.

## Migration và DB safety

Forward additive migration gồm `EnrichmentSuggestion`, `EnrichmentDecision`, 5 foreign keys RESTRICT, owner/request-key và suggestion/decision-key unique, index target/history/expiry; `VocabularyEntry.syntheticOnly BOOLEAN NOT NULL DEFAULT false`. Không sửa migration cũ, không backfill content thật, không seed provider data, không destructive SQL. MySQL schema diff offline đã so khớp cả 11 migrations và expression CHECKs cũ.

Đã tạo **mới** `vocastep_learning_engine_test_7d8a1f209e34` tại loopback `127.0.0.1:3306`; harness xác minh server MariaDB **10.4.32**, target name, schema chưa tồn tại trước create, không có app rows, migration checksums/history. Không chạy trên `vocastep_dev`, production hay DB có dữ liệu sẵn. Sau tests, harness xác minh mọi fixture row đã được cleanup và migrations còn nguyên. Database test rỗng vẫn được giữ, không drop/reset.

Rollback plan (chưa thực thi): tắt 2 flag, rollback application khi cần; schema additive có thể giữ nguyên an toàn. Nếu cần gỡ schema, backup/review ledger trước; trên target test disposable đã xác minh, gỡ FK/table Decision trước Suggestion, rồi marker column nếu đã chứng minh không còn synthetic content. Không đưa script DROP/reset tự chạy; không clear marker để đưa synthetic vào learner content. Không sửa migration đã applied; rollback DDL production cần kế hoạch riêng ngoài scope.

## Feature flags và cách tái lập

API `.env.example` có `ENRICHMENT_ENABLED=false`, `ENRICHMENT_SYNTHETIC_ENABLED=false`. Bật riêng local/test cần cả hai chuỗi `true`, NODE_ENV test/development, DATABASE_URL loopback tới schema `vocastep_learning_engine_test_<12 lowercase hex>`. Harness HTTP+DB override config của test app, không thay `.env` thật. Schema dùng cho test đã migrate ở trên, **không chạy create lại tên đã tồn tại**.

Các lệnh dưới đây chạy PowerShell từ repo root, với:

```powershell
$env:NODE_ENV='test'
$env:MEDIA_STORAGE_PROVIDER='disabled'
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_7d8a1f209e34'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
```

Không in DATABASE_URL/password/token, không dùng URL credential-bearing trong report. Khi tạo DB mới, chọn suffix chưa tồn tại và xác nhận đúng tên bằng harness; không sửa guard để dùng lại DB không rõ nguồn gốc.

## TESTED — command/exit evidence

| Command thực tế | Exit cuối | Kết quả |
|---|---|---|
| `pnpm --filter @vocastep/api prisma:validate` | 0 | schema valid |
| `pnpm --filter @vocastep/api prisma:check-migration` | 0 | cả 11 migration/CHECK match schema, offline |
| `pnpm --filter @vocastep/api db:learning-test:create` | 0 | target mới, verified local server, rỗng |
| `pnpm --filter @vocastep/api db:migrate:learning-test` | 0 | 11 migrations đã applied, không app rows |
| `pnpm --filter @vocastep/api db:test:learning-test` | 0 | **64 tests pass**, trong đó **11 Stage4 HTTP + real DB**; fixture cleanup/history intact |
| `pnpm --filter @vocastep/api lint` | 0 | ESLint max-warnings=0 |
| `pnpm --filter @vocastep/api typecheck` | 0 | Prisma generate + strict tsc |
| `pnpm --filter @vocastep/api test` | 0 | **30 suites / 353 tests pass**, Stage4 unit 36 tests |
| `pnpm --filter @vocastep/api test:e2e` | 0 | **19 suites / 606 tests pass**, full rerun tuần tự sau sửa Admin route inventory |
| `pnpm --filter @vocastep/api build` | 0 | Prisma generate + Nest production build, không deploy |
| `pnpm --filter @vocastep/api db:status:learning-test` | 0 | target verified, 11 migration checksums complete, mọi app table rỗng |
| `git diff --check` | 0 | không whitespace error |

Các lần FAIL trong quá trình làm đã được giữ minh bạch: typecheck exit2 ban đầu vì typed fixture thiếu marker mới, đã bổ sung fixture; lint exit1 do control-character regex/unbound-method/unnecessary cast, đã sửa; HTTP full suite exit1 vì Admin Swagger inventory 35 chưa có 5 route mới, đã bổ sung metadata/list và nhóm liên quan pass. Một lần chạy hai script generate Prisma đồng thời gây ENOTEMPTY, unit suite compile fail và test:e2e exit1; đây là lỗi orchestration, không dùng kết quả đó làm PASS. Đã regenerate và chạy lại tuần tự: unit full 353/353 và HTTP full 606/606 pass, build cuối exit0. Không chạy các script Prisma generate đồng thời nữa.

### Phạm vi chứng minh

Unit: one/multiple senses/POS, missing fields, 7 CEFR levels (PRE_A1 included), unmatched/missing evidence => unknown, heuristic label, false policy approval/denied display/store/redistribution, malformed/changed/oversized payload, IPA URL rejection, no-match, bounded 429/5xx/timeouts, upstream secret message redaction, caller cancel, ignored abort, concurrency/rate/daily budget, default OFF/production/remote/shared DB gates.

HTTP offline: real Nest guards/DTO/error/success envelopes, current identity vs claimed role, Origin/cross-site rejection, unknown keys/provider URLs/actor/status/null/nested array/duplicate selections; no DB or provider invoked while OFF. Đây là boundary test với memory auth double, không gọi provider thật.

HTTP + real Prisma/MariaDB: bật config test riêng → target/lookup multiple candidates → field-source comparison → edit và apply DRAFT → reload persisted core + review/provenance → replay cùng receipt; accept/reject, unknown CEFR/level mismatch, required sense/candidate/overwrite selection, owner404/current role/status, stale revision/core edits, concurrent submit, audit failure rollback, blocked published/shared dependencies, disabled feature + Stage3 still available, expired candidate prune, safe failed/no-match ledger, detached target history, interrupted lookup replay. Không giả lập enrichment HTTP response hoặc Prisma ở các test luồng thành công.

Stage3 regression chạy lại **11 database import tests** (CSV/JSON preview/stage/commit, source preservation, duplicate/sense mapping, partial failure/retry, interrupted recovery, idempotency/concurrent creates, audit rollback, owner/role/stale input). Source `src/content-import/` và `test/content-import*` không đổi. Full backend unit/HTTP còn bao phủ importer. Learning DB regression hoàn thành đầy đủ 5 hoạt động, không thay engine.

## MOCK ONLY / BLOCKED / NOT RUN

**MOCK ONLY**: dữ liệu lexical/evidence từ adapter `SYNTHETIC`, tự dựng trong repo; mọi candidate/apply có nhãn SYNTHETIC_TEST_ONLY. Đây không phải dictionary coverage, bản dịch đáng tin hoặc CEFR evidence thật. Backend HTTP+DB flow đã tích hợp thật trên local; không gọi đó là provider live.

**BLOCKED / DISABLED**: mọi provider thật Free Dictionary/Oxford/Merriam-Webster/Cambridge/EVP trả PROVIDER_NOT_APPROVED khi feature đang ON. Chưa có quyền use-case/keys/quota/budget/cấp phép kết nối riêng. [Source decisions](./STAGE4_SOURCE_LICENSE_DECISIONS.md) phân biệt APPROVED-local-test / UNVERIFIED / RESTRICTED / REJECTED. Không dùng public/free/code license làm data license. Không coi các việc thiếu này là blocker của offline implementation.

**NOT RUN**: external dictionary calls (OFF theo lệnh), production DB/deploy, media/TTS/image/R2, provider commercial integration, browser UI → backend → DB Stage4 integration, frontend lint/build/tests, audit 03E, scheduled purge/distributed quota. Browser integration cần Gemini nối adapter thật và kiểm thử riêng.

## Handoff và release boundaries

Năm routes thực tế và payload/errors/revisions nằm trong [API contract](./STAGE4_BACKEND_API_CONTRACT.md), phần **CONTRACT_DELTA** chỉ rõ thay adapter của Gemini: POST lookup cần topicId/key; candidate.values/provenance từng field; giữ persisted ID/revision/hash; quyết định qua `/:id/decide`; không có exampleTranslationVi trong Stage4 v1; UI flag không bật backend.

Frontend đang có fallback specialized API 404/503 → PATCH entry/sense, và reject success local; những nhánh đó bypass Stage4 provenance/revision/atomic review/synthetic marker nên **phải được Gemini bỏ trước integration/release**. Không thay frontend trong lượt backend. Feature OFF là disabled/unavailable, không được trình bày fallback fixture hoặc PATCH như persisted enrichment thành công.

Technical completion là offline backend có tests, không phải production release. Release cần xử lý contract integration và chứng minh browser thật, đánh giá release Stage3 riêng, phê duyệt license/provider/use-case thật, credentials/security/quota/retention đúng môi trường, loại dữ liệu synthetic khỏi learner publication. Không cần 03E để hoàn thành kỹ thuật Stage4 theo chỉ đạo hiện hành.
