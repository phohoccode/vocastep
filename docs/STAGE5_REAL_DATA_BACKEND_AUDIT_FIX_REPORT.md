# VocaStep — 05E-A: backend real data / no runtime fixtures

Ngày 22/10/2026, timezone Asia/Saigon. **CONDITIONAL** cho nghiệm thu backend
“no mock runtime”: các gate/contract và kiểm thử backend đã PASS; frontend phải
đọc đúng outcome/state theo contract, và health/provider live chưa được xác minh.
Đây không phải GO cho toàn bộ Stage5 hay production deployment.

## 1. Git snapshot, phạm vi và changed files

- Repository `E:\Project\VocaStep`, branch `main`, HEAD
  `5629733f07772e59b8156956315db0126366febb`; working tree clean lúc bắt đầu05E-A.
- Node22.13.1, pnpm10.34.5, Prisma7.10.1. Đã đọc root instructions/AGENTS,
  README/UI policies, manifests/scripts, AppModule/config/envelope/guards,
  Prisma schema/migrations và test harness; đối chiếu05A/05B/05D,04L/04M reports/contracts.
- Audit nguồn UI API: Admin topics/entries/senses, media/picker/storage/review,
  Bulk Import, dictionary/CEFR, image/TTS, learner content/activity/progress.
  Frontend chỉ đọc; thay đổi `apps/web/**` đồng thời là công việc Gemini.
- Làm trên working directory chung, kiểm tra status trước các vòng sửa và chỉ
  sửa file backend/docs/config mẫu thuộc Codex. Không checkout/reset/ghi đè frontend.
- Không đổi schema/migration, package/dependencies, `.env` thật, Google JSON,
  object-storage/cloud policy. Không tạo credentials thật, commit/push/deploy.

| Nhóm | File do Codex thay đổi/tạo |
| --- | --- |
| Wiring/runtime guard | `apps/api/src/app.module.ts`; `src/enrichment/enrichment.module.ts`, `enrichment.service.ts`, `enrichment.settings.ts`, `enrichment.types.ts`, `provider.registry.ts` |
| Fixture relocation | Xóa `apps/api/src/enrichment/synthetic.provider.ts`, giữ toàn bộ fixture behavior tại `apps/api/test/support/synthetic.provider.ts`; fictional synthetic rights cũng chuyển vào test support |
| Integration status | Mới `apps/api/src/integrations/integration-status.ts`, `integrations.service.ts`, `integrations.controller.ts`, `integrations.dto.ts`, `integrations.module.ts`, `integrations.service.spec.ts` |
| Google local configuration check | `apps/api/src/media-enrichment/google-tts.provider.ts`, `media-enrichment.module.ts`; dùng chung signingIdentity validation, không thêm external request |
| Unit/HTTP/tests wiring | `src/enrichment/enrichment.settings.spec.ts`, `provider.runner.spec.ts`; `test/integrations.e2e-spec.ts`, `admin.e2e-spec.ts`, `enrichment.e2e-spec.ts`, `enrichment.db-spec.ts`, `support/auth-app.ts` |
| DB assertions | Mới `test/real-data.db-spec.ts`, đăng ký trong `test/run-db.ts` |
| Safety regression | `apps/api/prisma.config.ts`: khôi phục lời gọi CLI preflight policy bị comment ở baseline; offline-only datasource placeholder giữ đúng mục đích |
| Configuration/docs | `apps/api/.env.example` chỉ đổi comment giới hạn synthetic; README; [backend contract](./STAGE5_REAL_DATA_BACKEND_CONTRACT.md); báo cáo này |

Path `src/` và `test/` trong các dòng ngắn ở bảng là tương đối với `apps/api/`.
Production build đã chạy lại, không còn synthetic.provider artifact hay import
test/support từ application module. Không chỉ đổi nhãn UI để che nguồn giả.

## 2. Inventory runtime synthetic / test-only / DB / provider

Phân loại theo execution path, không xóa theo từ khóa. Không đọc/lọc/xóa records
người dùng để suy đoán chúng có phải mẫu hay không.

| Nguồn/bằng chứng | Phân loại | Xử lý/kết luận |
| --- | --- | --- |
| Baseline EnrichmentModule đăng ký SyntheticProvider; EnrichmentService.lookup → selected SYNTHETIC → ProviderRunner → adapter | SYNTHETIC_RUNTIME có thể bật trước đây | Gate cũ cho development và DB tên test; adapter sinh definition/example cho bất kỳ headword. Đã chuyển adapter ra test support, application binding mặc định null |
| Baseline enrichment capabilities khi live flag off luôn ghi SYNTHETIC_TEST_ONLY | SYNTHETIC_RUNTIME metadata sai lệch | Đã trả DISABLED khi feature off, MANUAL_ONLY khi chỉ còn authoring, LIVE_ENABLED khi bật live; không đưa SYNTHETIC vào lựa chọn runtime |
| `test/support/synthetic.provider.ts`, ScriptedDictionaryFetch, FakeMediaProvider, FakeStorageProvider, MemoryAuthRepository | TEST_ONLY | Giữ fixtures. Synthetic chỉ qua explicit testing override, NODE_ENV=test, flags opt-in và isolated loopback test DB name; env flags không đủ |
| Baseline `apps/web/src/lib/admin-enrichment-api.ts:17,130,139` import/call getSyntheticLookupResult | SYNTHETIC_RUNTIME tại frontend | Đã truy graph bằng git show/git grep HEAD: adapter fallback/standalone lookup dẫn đến lexicon; Gemini sở hữu sửa frontend |
| Baseline `features/admin/enrichment/synthetic-fixtures.ts` export bank/apple/serendipity/ephemeral candidates | SYNTHETIC_RUNTIME qua client ở dòng trên; đồng thời TEST_ONLY khi test import | Không phải dữ liệu backend/DB thật. Không khẳng định file chết chỉ vì chưa thấy import ở working tree đang được Gemini sửa |
| Baseline enrichment-modal quick chips có nhãn Synthetic Lexicon, onClick setQuery/handleSearch | SYNTHETIC_RUNTIME UI samples | Nguồn hardcoded frontend, không phải backend vừa tìm được4 từ. Không tự xóa từ thật trong DB có cùng tên |
| Baseline frontend media enrichment broad catch tạo fake image/audio asset IDs và success messages | SYNTHETIC_RUNTIME tại frontend | Backend không tạo các fake IDs đó; Gemini phải bỏ fallback và dùng operation/media ID thật |
| AdminRepository/ContentRepository/learner repositories/ImportRepository | REAL_DB | Lists/counts/query/scores/receipts từ Prisma/SQL; DRAFT là DB data hợp lệ. Không thêm filler khi DB trống/lỗi |
| `content.seed.ts` | Explicit dev seed, rồi REAL_DB khi đã persist; không UI fallback | Chỉ scripts/seed-content.ts và tests gọi; ContentModule không bootstrap seed. Không xóa records cũ/không chạy seed trong task |
| FreeDictionaryProvider/OxfordProvider/CambridgeProvider → DictionaryHttp → DictionaryFetch.request | REAL_PROVIDER khi policy/config cho phép | Default transport là real fetch; không fallback synthetic khi404/timeout/error. Test thay network boundary riêng |
| WikimediaProvider/GoogleTtsProvider/production S3StorageProvider | REAL_PROVIDER / real storage abstraction | Actual adapters, no sample list/audio/file fallback. Không thêm Openverse/OpenAI/Edge provider tưởng tượng |
| `scripts/local-e2e.cjs` → test/local-e2e, opt-in R2 smoke fixtures | TEST_ONLY explicit command/harness | Không được AppModule đăng ký thành nguồn UI runtime; giữ guard/namespace/cleanup |
| CEFR seven-level catalog, five activity order, DTO enums | Product structure, không synthetic lexical data | Giữ PRE_A1..C2 và5 fixed activity types |
| LearnerService.emptyMetrics sau SQL không có row cho một level | REAL_DB empty aggregate normalization | Không catch network/DB error rồi giả tiến độ. Zero counts/null scores phản ánh không có activity |
| Manual candidate `{id:'manual', values:{}, provenance:{}}` | Explicit independent-authoring form template | Không definition/CEFR/word mẫu; không phải provider fallback. User phải nhập/review/confirm, giữ contract hiện có |
| Nguồn gốc records ngoài fixture trong DB người dùng | UNKNOWN nếu chưa có provenance | Không suy đoán từ “bank”, “apple”, tên source hoặc trạng thái DRAFT; không truy/xóa dữ liệu đó |

Định nghĩa backend synthetic cũ chỉ sinh chuỗi “Synthetic … for exercising review”
theo headword/fixture IDs; lexicon nghĩa cụ thể của4 từ nêu trên thuộc frontend.
Đây là hai nguồn khác nhau, không gộp thành một backend dictionary giả.

## 3. Mapping UI → API → controller/service → nguồn và các fix

Tất cả route dưới đây dùng base `/api/v1`; Admin routes giữ guards và identity
hiện hành từ auth repository/DB, không tin role/userId từ request.

| UI / client group | API/controller → service/repository | Loại data / thay đổi |
| --- | --- | --- |
| Admin Topics, admin-api | GET/PATCH `/admin/topics`, publish/unpublish/archive actions → AdminController/AdminService/AdminRepository | REAL_DB, counters lấy query; empty list/count0 |
| Entries/Senses, admin-api | GET/PATCH `/admin/vocabulary-entries/:id`, POST `.../:id/senses`, PATCH `/admin/vocabulary-senses/:id` | REAL_DB, no automatic dictionary values; Sense được đọc qua Entry.senses, không invent GET Sense |
| Media Studio/Picker, admin-media-api | GET `/admin/media-assets`, metadata create/patch/approve/reject → AdminService/PublicationService | REAL_DB, exact pagination/counts, required metadata và review giữ nguyên |
| Upload/preview | `/admin/media-uploads/intents`, `.../:id/finalize|cancel`, `/:id/preview` → MediaService/PrismaMediaRepository/StorageProvider | Shared pending/seal/finalize/DRAFT; external failure không tạo media giả |
| Bulk Import Studio | POST `/admin/content-imports/preview`, create/get/rows/commit/retry → ImportController/ImportService/ImportRepository | User input + REAL_DB row decisions/receipts/counts; no fake batch progress |
| Dictionary/CEFR, admin-enrichment-api | `/admin/enrichments/capabilities|target|lookup|:id|:id/decide` → EnrichmentService/ProviderRegistry/runner/adapters/Prisma | REAL_PROVIDER hoặc explicit manual editing; synthetic test injection only; failure/outcome rõ |
| Image discovery | GET `/admin/media-enrichment/images/search`, POST `/images/import` → WikimediaProvider/MediaEnrichmentService/MediaService | REAL_PROVIDER search; source/license/operator rights; DRAFT import, no fixture candidate fallback |
| TTS | GET `/admin/media-enrichment/tts/voices`, POST `/tts/estimate|generate` → GoogleTtsProvider + operation/ingest | Current DB Entry.headword; budget/idempotency/provenance/review; no fake MP3 |
| Admin integration status | GET `/admin/integrations/status` → IntegrationsService/settings/registry/local credential validation | Safe configuration state/recent dictionary evidence; no network/health invention |
| Learner topic browse | GET `/cefr-levels`, `/topics`, `/topics/:slug`, `/topics/:slug/vocabulary-preview` → ContentService/ContentRepository | Product catalog + published REAL_DB, không sample cards |
| Learner activities | `/learning/sessions`, attempts/answers/submit → LearningService/engine/repository | Persisted content snapshot, server-side answers/scoring/order; không nhận score client |
| Learner progress/review | GET `/learner/dashboard|sessions|progress|review-words` → LearnerService/SQL repository | Real activity aggregates; no-activity zero/null, no demo completion counts |

Fixes chính:

1. Null test-provider binding trong app, adapter/fictional rights ở test support;
   ProviderRegistry chỉ chọn3 live dictionaries. Backend không thể tự bật fixture
   bằng flags, development mode hoặc DB có tên giống test.
2. Explicit fixture guard được kiểm tra cả lookup, GET suggestion và decision trước
   receipt replay. Existing synthetic suggestion IDs trả PROVIDER_NOT_APPROVED
   ngoài test harness; không xóa row/candidates để làm cleanup. Những DB entry đã
   tồn tại không bị lọc/xóa chỉ vì giống một từ ví dụ; syntheticOnly/readiness vẫn giữ.
3. Capabilities không còn gọi disabled/manual runtime là synthetic. Lookup thêm
   `lookupSucceeded`/`integrationState`; FAILED vẫn giữ failureCode/candidates[].
4. Thêm authenticated status snapshot/DTO/OpenAPI, tách configured với remote health.
5. Khôi phục Prisma command guard đã bị comment. Đây là safety regression05D có
  3 HTTP tests fail trước đây; không cần/nới quyền datasource để làm tests PASS.

Không thay chữ giả bằng dummy mới. Không xóa test mocks, auth/rights/provenance,
DRAFT/approval/publication/readiness, budgets, idempotency hoặc durable retry state.

## 4. Provider/config state matrix và evidence hiện tại

Contract đầy đủ: [STAGE5_REAL_DATA_BACKEND_CONTRACT.md](./STAGE5_REAL_DATA_BACKEND_CONTRACT.md).
DTO thật ở `src/integrations/integrations.dto.ts`; enum/mapping ở integration-status.ts.

| State | Điều kiện/bằng chứng | HTTP/error/outcome để phân biệt |
| --- | --- | --- |
| NOT_CONFIGURED | Required keys/dataset thiếu; Google file không đọc/parse/validate RSA được; storage config absent | Snapshot state + safe code; request503 MISSING_CREDENTIALS/NOT_CONFIGURED/GOOGLE_TTS_NOT_CONFIGURED/STORAGE_NOT_CONFIGURED |
| DISABLED | Feature/live/provider/storage flag off hoặc local-only policy không cho chạy | Snapshot state;503 ENRICHMENT_DISABLED/LIVE_LOOKUP_DISABLED/MEDIA_ENRICHMENT_DISABLED; storage snapshot code MEDIA_STORAGE_DISABLED |
| NOT_AUTHORIZED | Provider access denial hoặc provider không được phép chọn | Snapshot/recent observation hoặc operation error PROVIDER_ACCESS_DENIED/PROVIDER_NOT_APPROVED; khác app403 FORBIDDEN |
| LICENSE_RESTRICTED | Lookup/persistence/plan/asset rights chưa cho phép | LICENSE_NOT_APPROVED/APPLY_NOT_ALLOWED/PROVIDER_PLAN_RESTRICTED/IMAGE_RIGHTS_BLOCKED; không outbound khi initial policy cấm |
| UNAVAILABLE | Timeout/error/rate limit/malformed upstream | Safe error hoặc lookup FAILED + failureCode, lookupSucceeded=false; không candidates mẫu |
| EMPTY | Valid provider response không có entries | Lookup NO_MATCH, candidates[], lookupSucceeded=true; DB lists data[]/meta.total0 không phải provider lỗi |
| READY | Recent actual dictionary runner lookup AVAILABLE, hoặc successful outcome của chính lookup | Snapshot observation có timestamp và TTL60s; không suy diễn từ env/credential presence |
| UNKNOWN | Config present nhưng không có remote evidence còn hạn | usable=null, HEALTH_NOT_CHECKED; không hiện “connected/ready” từ mode=live |

Dictionary snapshot rechecks current policy trước dùng observation. Fresh TTL60s,
process-local; lookup/persistence rights là hai quyền riêng. Không có cross-replica
health cache và không bảo đảm request tiếp theo. Wikimedia/Google/R2 status không
gửi external probes, nên configured/enabled vẫn UNKNOWN. Google local check đọc
bounded JSON/RSA dùng chung logic với token issuer, không OAuth/synthesize. Khi
Google disabled, configured=false nghĩa chưa validate trong snapshot, không khẳng
định operator không có file.

Config smoke với AppModule thật (application context, không gọi HTTP hay network),
**09:32:27 UTC /16:32:27 local**:

| ID | State | configured / usable |
| --- | --- | --- |
| FREE_DICTIONARY | UNKNOWN | true /null |
| OXFORD | UNKNOWN | true /null |
| CAMBRIDGE | NOT_CONFIGURED, MISSING_CREDENTIALS | false /false |
| WIKIMEDIA | UNKNOWN | true /null |
| GOOGLE_TTS | DISABLED | false /false; không đọc credential khi disabled |
| R2 | UNKNOWN | true /null |

Đây là snapshot tại thời điểm đo, không phải env values được chép vào report và
không tự thay flags hiện tại. `.env` có thể được owner đổi độc lập trong session.
Không dùng kết quả Google SERVICE_DISABLED từ05D để mô tả lại health hiện tại;
05E không gọi Google live. Không tạo credentials, bật API/IAM/billing hay đổi license.

Limits: invalid enabled-provider env syntax/required settings vẫn fail startup
closed theo validator cũ. Khi API không khởi động, UI phải báo connectivity/UNKNOWN,
không thể dùng status endpoint để biết nguyên nhân chính xác. Missing DB datasource
không biến topics/learning thành demo; DB exceptions tiếp tục đi qua safe error filter.

## 5. Endpoint changes, compatibility và handoff Gemini

- **Additive** GET `/api/v1/admin/integrations/status`, auth enabled + ACTIVE ADMIN,
  no-store; anonymous401, other roles403. Không đặt config endpoint ở learner/public.
  Return providerId/enabled/configured/usable/state/code/message/action và safe
  dictionary observation/rights booleans; không token/key/URL signed/env value/raw error.
- Dictionary capabilities mode sửa thành DISABLED/MANUAL_ONLY/LIVE_ENABLED đúng
  runtime; SYNTHETIC_TEST_ONLY chỉ trong explicit test harness. Provider list runtime
  không có SYNTHETIC. MANUAL là form authoring rỗng do admin chọn, không lexical result.
- Lookup/GET suggestion thêm `lookupSucceeded` boolean/null và `integrationState`.
  Existing HTTP200 FAILED suggestion contract được bảo toàn: envelope success=true
  nghĩa request được xử lý, **không có nghĩa enrichment thành công**. Frontend phải
  kiểm tra data.status/lookupSucceeded/failureCode và tuyệt đối không success toast
  hay sample candidates khi FAILED. NO_MATCH khác lỗi; GET suggestion/replay không
  tự fetch lại dịch vụ có thể tính phí.
- Media operations cũng giữ status RUNNING/FAILED/UNKNOWN/SUCCEEDED hiện có. Chỉ
  SUCCEEDED + persisted media là import/generate thành công; không tạo fake ID.
- Không đổi tên/alias route, DTO authoring, FK hoặc response envelope chung.
  Header Idempotency-Key UUIDv4 của image/TTS vẫn bắt buộc; search là GET/singular
  `/admin/media-enrichment`, voices không phải options.
- Legacy configured/mode=live fields không phải health guarantee; dùng canonical
  status snapshot và actual operation error/outcome. Status không tự cấp license
  hay hứa miễn phí/quota/billing.

Gemini sở hữu việc bỏ browser-local lexicon/media fallbacks, đưa fixtures về tests,
đọc field mới/state enum và hiển thị safe errors. Codex chỉ quan sát các thay đổi
frontend đồng thời, không author/format/revert và không tuyên bố UI/browser PASS.
Contract đã được tạo sớm để hai phía cùng đọc; file do Codex sở hữu.

Báo cáo [Gemini05E-B](./STAGE5_NO_MOCK_RUNTIME_UI_AUDIT_FIX_REPORT.md) xuất hiện cuối
task và đã được đọc, không sửa. Frontend test/build claims là evidence Gemini báo
cáo, không phải Codex chạy browser lại. Khi tổng hợp cần dùng server contract:
image import success là200, không201; voices[] sau valid request là EMPTY, không
tự kết luận NOT_CONFIGURED; dictionary capabilities không có imageEnabled.
Những điểm mô tả khác trong báo cáo frontend không thay thế DTO/route/output thật.

## 6. Test matrix và commands thực chạy

Không mock service/controller của endpoint rồi gọi đó là real API integration.
HTTP suite chạy Nest routes/guards/DTO/filter thật với auth persistence double;
DB suite chạy Nest + actual Prisma/MariaDB, chỉ network/storage upstream được fake
trong test harness. “Data provider success” trong tests là real adapter mapping
qua scripted transport, không phải live external provider hay bằng chứng license thật.

| Case | Evidence / kết quả |
| --- | --- |
| Flags+test-looking DB không bật fixture ở application module | integrations.e2e: SYNTHETIC lookup bank/apple/serendipity/ephemeral403, no upstream call; settings unit có development/test/production counterexamples |
| Explicit tests vẫn dùng fixture được | Existing enrichment DB suites PASS qua test-only override; synthetic providerRunner tests giữ nguyên logic |
| Disabled/no-config/license denial không synthetic rows | HTTP negative/role tests; status unit missing keys và disabled; new DB license403/upstream calls0/suggestions0/media0 |
| DB thật rỗng | New real-data DB test GET topics/entries/media data[]/total0/totalPages0; tạo bank qua actual API thì list chỉ có1 DB entry, không filler và không xóa theo từ khóa |
| Provider zero/error/success | Topicless real-adapter DB test: NO_MATCH/EMPTY/true/[];503 upstream→FAILED/UNAVAILABLE/false/[]; valid fixture→READY + source FREE_DICTIONARY + NEEDS_REVIEW + lookup-only rights |
| Không fake media/file khi lookup lỗi | DB counts MediaAsset/MediaEnrichmentOperation0; existing media/TTS/image disabled/error/timeout tests và mocked-storage failure tests PASS |
| Google credential/config chưa xác minh health | Valid temp JSON/RSA→configured true/UNKNOWN; malformed file→NOT_CONFIGURED; send/OAuth/synthesis calls0 |
| Status no secrets/auth | Real Nest status anonymous401/teacher-student403, admin200/no-store; serialization không có private key/token/DB URL/env values; status itself không network |
| Observation TTL/revocation | Unit READY/EMPTY/errors map đúng; >60s→UNKNOWN; revoked license/disabled flags override previous AVAILABLE |
| Bulk Import/retry/publication/learning | Full unit/HTTP/DB regression PASS; không sửa các engines/gates hoặc5 activity types |
| Production artifact | Actual Nest build excludes synthetic.provider and test/support imports from application module |

| Command | Exit / kết quả |
| --- | --- |
| `pnpm --filter @vocastep/api test` | 0;35 suites, **461 PASS**,11.654s |
| `pnpm --filter @vocastep/api exec jest --config ./test/jest-e2e.json --runInBand` | 0;21 suites, **774 PASS**,34.379s, gồm Prisma CLI refusal tests đã khôi phục |
| Targeted HTTP trước full suite `(integrations|enrichment|admin).e2e-spec` | 0;4 suites/318 PASS |
| `pnpm db:learning-test:create`, `pnpm db:migrate:learning-test` | 0/0; schema mới suffix riêng, identity loopback/MariaDB10.4.32 verified,12 migrations |
| `pnpm db:test:learning-test` | 0;20 suites/**100 PASS**,50.886s; full suite khi real-data group mới có1 case |
| `pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json test/real-data.db-spec.ts` | 0;**3 PASS**,1.084s sau thêm2 cases provider outcomes/license; gồm1 case empty đã chạy trước, không cộng trùng thành103 |
| `pnpm db:status:learning-test` sau focused DB run | 0;12 migration/checksums, application tables empty, fixture cleanup verified |
| Focused final unit `(integrations.service|enrichment.settings).spec` | 0;3 suites/39 PASS, gồm final Google state assertion |
| Focused final HTTP `(integrations|admin).e2e-spec` | 0;2 suites/282 PASS sau bổ sung DTO/OpenAPI |
| `pnpm --filter @vocastep/api lint` | 0, no warnings |
| `pnpm --filter @vocastep/api typecheck` | 0, Prisma generation + strict tsc |
| `pnpm --filter @vocastep/api build` | 0, production Nest output rebuilt |
| `pnpm prisma:validate`, `pnpm prisma:check-migration` | 0/0; valid schema,12 SQL migrations/CHECKs match offline |
| Focused final eslint + prettier check integration/new tests | 0/0; final unit-test file lint and new owned files formatting PASS |
| Node AppModule configuration smoke | 0; snapshot mục4, no external request |
| Node production artifact scan | 0; no synthetic.provider artifact or test-provider import |
| `git diff --check -- README.md apps/api` | 0 |

Intermediate checks bắt lỗi nullable provider migration/import và typed-test
assertions/config fixture assumptions; đã sửa. Không còn failure ở final checks.
Expected negative-path Nest logs trong passing suites không phải lỗi không xử lý.

Unit/HTTP process dùng MEDIA_STORAGE_PROVIDER=disabled, MEDIA_ENRICHMENT flags=false,
không sửa private env. DB test dùng NODE_ENV=test, target xác nhận suffix riêng
`vocastep_learning_engine_test_<05e12>`; không chia sẻ schema/prefix với Gemini:

```powershell
$env:NODE_ENV='test'
$env:MEDIA_STORAGE_PROVIDER='disabled'
$env:MEDIA_ENRICHMENT_ENABLED='false'
$env:MEDIA_ENRICHMENT_GOOGLE_ENABLED='false'
$env:MEDIA_ENRICHMENT_WIKIMEDIA_ENABLED='false'
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_'+([guid]::NewGuid().ToString('N').Substring(0,12))
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
pnpm db:learning-test:create
pnpm db:migrate:learning-test
pnpm db:test:learning-test
```

Cleanup chỉ IDs do fixtures tạo; schema audit/migration history được giữ, không
DROP/reset, không đụng records user/seed cũ. Oracle MySQL8.4 chưa kiểm chứng;
engine thực đã kiểm tra là MariaDB10.4.32.

## 7. Blockers và giới hạn

| Mục | Trạng thái / hành động còn lại |
| --- | --- |
| Frontend no-fallback và browser full journey | Gemini05E-B đang sửa files riêng; Codex NOT RUN browser. Không lấy backend PASS làm chứng nhận toàn UI |
| Live dictionary lookup/Google synthesis/Wikimedia import/R2 network trong05E | NOT RUN: không cần gọi external provider hoặc ghi storage để kiểm chứng thay đổi no-fallback/status; không sử dụng fictional test license cho live calls |
| Google hiện tại | Smoke config DISABLED; không tự bật flag/API/billing và không assert Google live credentials/voices hoạt động |
| Cambridge | NOT_CONFIGURED theo current snapshot; owner cấu hình credentials/dataset/license thực khi có quyền |
| Dictionary licenses/keys | Local config/approval hiện diện không chứng minh upstream account/quota còn hiệu lực; UNKNOWN cho đến actual response |
| Existing Wikimedia license parsing/version issues | Không sửa trong05E; các findings05D về canonical URL/version vẫn cần task rights/provider repair riêng trước live import acceptance. Không nới rights để ép READY |
| Storage/API activation/CORS | New status không network probe; UNKNOWN không phải READY. Prior05D real-R2 results là lịch sử, không claim rerun trong05E |
| Invalid env khiến startup fail | Giữ fail-closed validator; frontend báo unavailable/UNKNOWN, operator sửa server config; không fallback demo |
| Legacy HTTP200 FAILED | Có explicit false outcome/state; consumer bắt buộc đọc data.status/lookupSucceeded/failureCode theo contract, không chỉ envelope.success |

Không xóa dữ liệu DB vì tên trùng ví dụ, không tạo provider credentials, không in
keys/token/signed URLs/raw provider errors; không publish/approve media hay content
người dùng trong task. Tests chỉ tạo và cleanup fixture riêng.

## 8. Kết luận

**CONDITIONAL cho backend no-mock-runtime acceptance.** Backend application module
không đăng ký fixture implementation; flags không thể kích hoạt synthetic data;
test harness giữ fixture explicit. Nguồn dữ liệu thật/empty/error/config state được
phân biệt, zero list không có filler, provider errors không biến thành sample rows
hay fake media success, và production artifact/guards/regression checks có evidence.

Điều kiện tích hợp là frontend dùng contract/state/outcome thật, không tự fallback
và được kiểm chứng riêng trong05E-B. Full provider/live Stage5 acceptance vẫn chưa
GO; UNKNOWN/DISABLED/NOT_CONFIGURED là kết quả đúng khi chưa có bằng chứng, không
phải lý do tạo dữ liệu giả. Không tự chuyển sang giai đoạn mới hoặc deploy.
