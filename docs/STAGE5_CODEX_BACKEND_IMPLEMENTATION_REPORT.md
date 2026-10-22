# Stage5 — báo cáo triển khai backend Codex

**BACKEND READY trong phạm vi API/DB/R2 đã kiểm chứng; upstream Google/Wikimedia dùng fake khi test.**
Hai adapter production đã implement; Google/Wikimedia live smoke và browser
tích hợp chưa chạy. R2 thật đã PASS bằng scope smoke được cho phép từ trước,
gồm API/Prisma và signed PUT/finalize/GET; upstream trong lượt R2 vẫn fake.
Không kết luận production/browser E2E ready từ các test này.
Baseline main/507e811, một worktree; HEAD vẫn507e811 khi bàn giao. Node22.13.1,
pnpm10.34.5, Prisma7.10.1. Giữ nguyên sửa đổi04N đã có và các file Gemini đang làm.
Không sửa frontend, env thật, credentials, CORS/IAM/bucket thật; không commit/push/deploy.

## Audit trước triển khai — bảng trạng thái ban đầu

| Capability | Finding | Action |
| --- | --- | --- |
| Entry/sense/MediaAsset and typed links | EXISTS | REUSE existing editorial entities and link routes |
| Signed intent/PUT/finalize/HEAD/hash/signature/GET | EXISTS | EXTEND with server-byte staging through same storage and finalizer |
| Explicit approve/reject and publication/readiness | EXISTS | REUSE; new assets remain DRAFT |
| Image provider/search/import | MISSING | Implement Wikimedia Commons imageinfo adapter with bounded search and source re-resolution |
| Google TTS/voice/estimate | MISSING | Implement REST adapter and injectable offline transport |
| Durable provenance and generation replay/cost reservation | MISSING | Minimal additive Prisma migration; no modification of old rows |
| Live Google / R2 scope | BLOCKED Google; R2 chưa kiểm tra tại audit ban đầu | Kiểm tra gate hiện có; không suy ra production rights; kết quả R2 thực tế bên dưới |
| Openverse adapter | Optional, not selected | API reference returned403; Commons narrows download host allowlist |

Planned owned files: new `apps/api/src/media-enrichment/` module, DTOs, provider
transport/adapters, service/repository and tests; config/environment and API env
template; additive Prisma migration/schema and offline migration checker; shared
media server ingestion; DB/HTTP fixtures and test runner; this report and API contract.

Read: AGENTS.md, README, UI_DESIGN_SYSTEM, UI_RESOURCES, BACKEND,
API_CONVENTIONS, MEDIA_STORAGE, current media pipeline/config, Prisma entities,
admin review/link/publication services and guarded DB test infrastructure.
The04L signed Content-Length behavior is intentional: browser supplies it; server
staging must not alter browser signed PUT headers or bucket CORS.

Primary references checked2026-10-22: [Wikimedia imageinfo](https://www.mediawiki.org/wiki/API:Imageinfo),
[Commons reuse](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia),
[Openverse license caution](https://docs.openverse.org/api/reference/made_with_ov.html),
[Google synthesis](https://docs.cloud.google.com/text-to-speech/docs/create-audio),
[Google voices](https://docs.cloud.google.com/text-to-speech/docs/reference/rest/v1/voices/list),
[Google quotas/output usage](https://docs.cloud.google.com/text-to-speech/quotas),
[Google pricing](https://cloud.google.com/text-to-speech/pricing),
[service account OAuth](https://developers.google.com/identity/protocols/oauth2/service-account).
Metadata does not prove copyright clearance. Commons downloads require fresh
metadata and explicit admin verification evidence. NC/ND/unknown licenses fail closed;
SA requires explicit acceptance. TTS rights require operator-reviewed terms and
explicit action. No free-tier or exact invoice promise will be made.

## Kết quả đã implement

Đã đăng ký module thật trong AppModule; không có endpoint/provider placeholder.
Wikimedia dùng query/imageinfo/extmetadata, tối đa5 kết quả/trang, context từ sense
và entry thật. Candidate được resolve lại trước import; chỉ tải từ host được phép,
HTTPS, DNS public IPv4 được pin cho kết nối/TLS, không redirect, giới hạn timeout,
MIME/kích thước. SHA-1 của nguồn được so với bytes tải về; SHA-256, signature,
HEAD/GET và immutable seal vẫn chạy qua pipeline media đang có.

Giấy phép/creator/nguồn/attribution/retrievedAt/restrictions được chuẩn hóa. NC,
ND, unknown/mismatch bị chặn; BY-SA cần xác nhận riêng; mọi candidate phù hợp vẫn
REVIEW_REQUIRED. Admin phải cung cấp bằng chứng đã kiểm tra source và các quyền
liên quan. Provenance phân biệt metadata chưa được xác minh với attestation của
admin, không tự coi index/API là bằng chứng pháp lý tuyệt đối.

Google adapter thực hiện service-account OAuth RS256 qua HTTPS và voices.list /
text:synthesize thật; không thêm dependency. Credentials chỉ là file reference
backend, token cache ngắn trong RAM. Provider fake nằm riêng trong test, không được
đăng ký trong runtime. Voice phải nằm trong danh sách Standard en-US/en-GB hiện
provider trả; MP3 và rate0.75..1.25. Text chỉ đọc từ entry.headword, NFC/trim có
kiểm soát, không đọc nghĩa tiếng Việt hay text/SSML do browser gửi. Estimate hiển
thị đúng text, số ký tự và giá tiền UNKNOWN, không đưa giá giả hoặc hứa free tier.

Operation được reserve trước synthesis, có owner/key/input hash, trạng thái bền
vững, deadline và upload UUID riêng. DB Serializable kiểm tra giới hạn request và
ký tự/ngày UTC, per-admin requests/phút, concurrency; tính bảo thủ tối đa2 lần
synthesis. Replay giữ cùng input/key, không tạo media/provider call mới. Key mới
với cùng input bị chặn; key cũ/body khác bị conflict. Bounded retry cho safe reads;
TTS chỉ retry explicit429 một lần. Timeout/network loss/5xx không tự synthesize lại;
circuit3 lỗi/30s. UNKNOWN không có bytes phải đối soát, không suy đoán đã/chưa tính phí.

Retry trước hết reconcile cùng bytes/asset, kể cả asset đã finalize nhưng mất
receipt. Image FAILED đã xác định có thể retry cùng operation tối đa3 lần, kiểm
tra lại context/source/rights và hủy intent cũ trước khi tạo upload UUID mới; tránh
late PUT/finalize tạo asset thứ hai. Không bổ sung batch dashboard hay queue nền.

Media mới luôn DRAFT, publicUrl/reviewedAt null; không tự link/approve/publish.
Metadata editor không sửa được provenance. Link kiểm tra loại, intended target,
rights và managed storage scope. Approval/publication kiểm tra quyền, attribution,
license và scope; thay attribution/license không giữ được quyền duyệt. TTS phải
khớp headword hiện tại; khi đổi headword phải unlink audio cũ. Năm activity và
learning engine không thay đổi; provenance không được thêm vào public projections.

## File thuộc Codex

| Nhóm | File/thay đổi |
| --- | --- |
| Module/provider/HTTP/DTO | Toàn bộ `apps/api/src/media-enrichment/`: controller, module, DTO, service, repository, error, provider-http, wikimedia.provider, google-tts.provider, media-rights và media-providers.spec |
| Cấu hình | `src/config/media-enrichment-settings.ts`, `src/config/environment.ts`, `apps/api/.env.example`; default OFF, không sửa env thật |
| Media pipeline dùng lại | `src/media/media.service.ts`, `media.repository.ts`, `storage.provider.ts`: server staging, provenance finalize, lookup/recover/cancel theo request; không đổi browser signed PUT headers |
| Review/link/publication | `src/admin/admin.service.ts`, `publication.service.ts`; thêm kiểm tra quyền/scope/target/headword cho provider assets, giữ legacy contract |
| Đăng ký/lỗi | `src/app.module.ts`, `src/common/http/api-exception.filter.ts`; reuse envelope, static codes, không raw upstream errors |
| Schema/migration | `prisma/schema.prisma`, migration `20261022000000_media_enrichment/migration.sql`, `scripts/check-migration.cjs` |
| Tests | New `test/media-enrichment.e2e-spec.ts`, `test/media-enrichment.db-spec.ts`, `test/media-enrichment-r2-smoke.ts`, `test/support/fake-media-provider.ts`; mở rộng media service/storage unit tests và admin route manifest/auth tests |
| Test infrastructure | `test/support/{auth-app,admin-fixture,memory-media,learning-fixture,local-e2e-storage,database-schema}.ts`, `test/{learning-db-tools,persistence.db-spec,run-db}.ts`, publication unit fixture: hỗ trợ provenance/adapter mới và exact cleanup |
| Tài liệu | Hai report/contract Stage5 này và mục Stage5 trong `docs/DATABASE.md` |

Chỉ thêm script `media:enrichment:smoke:r2` vào root/API package manifests;
không thêm dependency/lockfile, không sửa file frontend/Gemini hay báo cáo Gemini.
Git còn có thay đổi frontend song song và báo cáo04N từ trước; không đưa chúng vào
claim file authored của Stage5. Không tạo/merge branch hoặc worktree mới trên repo
đang dùng chung; giới hạn file theo ownership đã nêu.

## Migration, cấu hình và rollback

Migration additive: nullable MediaAsset.enrichmentProvenance và một bảng
MediaEnrichmentOperation với FK owner/media, unique owner/request key và owner/input
hash, unique upload UUID/media ID, indexes budget/concurrency. Không rewrite migration
cũ, không seed/chuyển đổi nội dung đang có. Offline checker so khớp đủ12 migration;
real MariaDB kiểm tra12 lịch sử và44 FK cùng unique indexes mới.

CLI từ chối lệnh diff from-schema theo policy repository; không nới guard. SQL
additive được kiểm tra bằng from-empty schema diff offline trong checker đang có.
Chỉ deploy bằng `db:migrate:learning-test` sau preflight verified loopback/schema
trống, không dùng reset/drop/db push hay shared vocastep_dev. Oracle MySQL8.4
chưa có môi trường chạy; SQL khớp Prisma MySQL schema và chạy trên MariaDB10.4.32.
Rollback ứng dụng: tắt flags, giữ nguyên bảng/cột/provenance/audit; không xóa dữ liệu.

Env thực sự dùng (template có đủ, không có giá trị secret):

| Biến | Ý nghĩa |
| --- | --- |
| MEDIA_ENRICHMENT_ENABLED / MEDIA_ENRICHMENT_WIKIMEDIA_ENABLED / MEDIA_ENRICHMENT_GOOGLE_ENABLED | Ba flags opt-in, default false |
| MEDIA_ENRICHMENT_GOOGLE_CREDENTIALS_FILE | Đường dẫn file service-account JSON được mount riêng; không trả ra browser |
| MEDIA_ENRICHMENT_GOOGLE_PROJECT | Project billing/quota server-side |
| MEDIA_ENRICHMENT_GOOGLE_TERMS_REFERENCE / MEDIA_ENRICHMENT_GOOGLE_TERMS_REVIEWED_AT | Link terms chính thức + ngày review; bắt buộc trước khi bật Google |
| MEDIA_ENRICHMENT_TIMEOUT_MS | Default10000, tối đa20000 |
| MEDIA_ENRICHMENT_DAILY_REQUESTS / MEDIA_ENRICHMENT_DAILY_CHARACTERS | Default100 operation reservations/ngày và10000 ký tự reserve/ngày; không phải USD invoice cap |
| MEDIA_ENRICHMENT_RATE_PER_MINUTE / MEDIA_ENRICHMENT_MAX_CONCURRENCY / MEDIA_ENRICHMENT_MAX_TEXT_CHARACTERS | Default10/2/100; kiểm tra bounded ranges |

Vẫn cần cấu hình MEDIA_STORAGE_* hiện có và API gateway đúng scope để import/generate.
Không sửa pipeline browser: signed headers vẫn content-length/content-type/host/
x-amz-meta-sha256; JS không tự đặt Content-Length. Server staging dùng cùng provider,
MIME, ContentLength, sha metadata và conditional create; không cần chỉnh bucket CORS.

## Bằng chứng kiểm thử

Mọi dữ liệu do test tự tạo, không PII thật. Provider/Google OAuth/charges đều fake;
object storage fake trong default suites, R2 thật trong smoke opt-in riêng bên dưới.
Nest guards, DTO, adapter mapping, dịch vụ, Prisma và MariaDB trong DB suite là thật.
Synthetic RSA credentials tạo trong temp
riêng rồi xóa đúng file/thư mục; không ghi private key/token/signed URL vào báo cáo.

```powershell
$env:NODE_ENV='test'
$env:MEDIA_STORAGE_PROVIDER='disabled'
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_f04a38c912b7'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
pnpm db:migrate:learning-test
pnpm db:test:learning-test
```

Preflight/postflight xác nhận127.0.0.1:3306/schema test trên MariaDB10.4.32, empty
application tables và checksum migration. Sau suite tất cả fixture đã được xóa,
history/checksum còn nguyên. Default DB suite không có real binary/provider call;
opt-in real R2 được tách rõ bên dưới.

| Check | Lệnh/kết quả quan sát | Trạng thái |
| --- | --- | --- |
| Schema | `pnpm prisma:validate` | PASS |
| Migration SQL offline | `pnpm prisma:check-migration`: đủ12 migration khớp schema | PASS |
| Guarded migration | `pnpm db:migrate:learning-test`: đúng schema,12 checksum, empty tables | PASS |
| Full unit | `pnpm --filter @vocastep/api exec jest --runInBand`:34 suites/449 tests,7.122s | PASS |
| Full HTTP | `pnpm --filter @vocastep/api exec jest --config ./test/jest-e2e.json --runInBand`:20 suites/764 tests,21.734s | PASS |
| Full DB | `pnpm db:test:learning-test`:99 tests,0 fail/skip/cancel,50.542s; exact cleanup/history intact | PASS |
| Focused adapters/media verification | Jest testPathPatterns media-providers/media.service/storage.provider:3 suites/86 tests | PASS |
| Lint | `pnpm --filter @vocastep/api lint`:0 warning | PASS |
| Strict TS | `pnpm --filter @vocastep/api exec tsc --noEmit` | PASS |
| Build | `pnpm --filter @vocastep/api build`: Prisma generate + Nest | PASS |
| Formatting/whitespace | API scoped Prettier check và `git diff --check`; cả root/API manifests và opt-in smoke file cũng được check | PASS |
| Real Google synthesis/billing/voice availability | Không có cấu hình/quyền test live dành cho Stage5 | BLOCKED / NOT RUN |
| Real Wikimedia search/download | Adapter thật đã implement, nhưng không bật live provider bằng suy đoán quyền; test bằng intercepted fixtures | NOT RUN live |
| R2 scope/config metadata | `scripts/media-diagnostics.ts`: apiValid/mediaValid/smokeValid/gatewayPathValid=true; networkRequests0; không in values | PASS |
| Real R2 storage-only | `pnpm --filter @vocastep/api media:smoke:r2`: PUT/HEAD/SIGNED_GET_BYTES/unsigned denial/exact delete/HEAD404 | PASS mới của lượt này |
| Real Nest + Prisma + R2 | `pnpm media:enrichment:smoke:r2`: server image/audio ingest/finalize/DRAFT/provenance/replay, signed GET bytes, browser-contract intent/Node PUT/finalize; exact delete/HEAD404 và DB fixture cleanup | PASS; upstream fake |
| Browser CORS/playback | R2 test dùng Node transport, không browser/player | NOT RUN |
| Oracle MySQL8.4 / browser / Next proxy / frontend E2E | Ngoài môi trường backend test đã chạy; Gemini cần smoke riêng | NOT RUN |

Đã sửa các lỗi kiểm thử trong quá trình triển khai: fixture tạo hai sense cùng
entry/meaning bị unique constraint đúng policy; đổi fixture sang entry khác.
Lần full HTTP đầu fail1/740 vì manifest Swagger vẫn41 routes thay vì49; bổ sung
đủ8 route vào auth/Origin matrix và AdminErrors, không giảm assertion. Lần DB đầu
fail1/97 vì expected history/FK cũ; bổ sung migration12, FK44 và kiểm tra indexes/FK
mới. Không nới policy nghiệp vụ để làm test xanh. Lint/typing lỗi trong code mới
đã được sửa và rerun; không bỏ rule hay dùng any. Các lần PASS cuối ở bảng trên.

Các log500/503 trong test là lỗi giả có chủ đích (provider unavailable, mất receipt,
auth disabled). Correlation `stage5-http`/`stage5-db`, code và safe call-site được giữ;
không lưu raw error body, token, signed URL hoặc nội dung credential.

### Phạm vi real R2 smoke đã xác minh

Readonly diagnostics xác nhận cấu hình smoke opt-in/prefix được cấp từ trước vẫn
hợp lệ. Không cần quyền mới theo từng lượt, không sửa env thật hay CORS/IAM.
Script opt-in chỉ cho NODE_ENV không phải production và prefix theo smoke guard;
sau snapshot settings mới bật test defaults trong process riêng để AppModule
không dùng storage không có prefix. App test dùng LocalE2eStorage namespace shim,
AWS SDK/R2 thật, isolated DB thật và Google/Wikimedia transport fake. Không gọi
production API/DB; không suy ra bucket là dedicated dev/test bằng inventory.

Object keys đều map vào đúng prefix smoke được cho phép + run ngẫu nhiên; không
list/wipe bucket, không dùng namespace pending/verified ngoài run. Ledger riêng
chỉ ghi exact owned keys; cuối lượt xóa từng object và HEAD404, rồi xóa ledger.
Default DB preflight/postflight vẫn kiểm tra checksum/history và empty tables.
Fixtures chỉ chứa format headers/synthetic bytes: PASS transport/verification
không chứng minh ảnh giải mã đầy đủ hoặc MP3 phát được. Browser CORS/player là
kiểm thử riêng. Không lấy kết quả04L lịch sử làm PASS thay cho lượt smoke này.

Lệnh chạy thực trong terminal mới, không kế thừa NODE_ENV/MEDIA_STORAGE_PROVIDER
overrides của block DB bên trên. Không đặt MEDIA_STORAGE_PROVIDER=disabled trước
command smoke: explicit process opt-out/production gate phải được giữ; script chỉ
đặt test defaults sau khi guard xác nhận scope hiện có, không sửa `.env`:

```powershell
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_f04a38c912b7'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
pnpm media:enrichment:smoke:r2
```

## Ma trận yêu cầu và assertion đã kiểm chứng

| Yêu cầu | Bằng chứng authoritative |
| --- | --- |
| Image mapping/license/creator/SA/NC/ND/unknown/unsafe host | media-providers.spec + DB restricted source/missing source/SA cases |
| SSRF/bounded input/MIME/size/checksum | Transport pin/allowlist code; unsafe/private-IP unit matrix; shared verifier unit/HTTP suites; source SHA-1 mismatch unit |
| Source version/context/alt/provenance | DB persisted intended sense/entry, metadata and DRAFT; source-change retry409; no domain writes during search |
| Google mapping/headword/voice/rate/price unknown | Real adapter with fake OAuth/Google responses; exact JSON text/MP3 assertion; estimate/unsupported voice/locale HTTP cases |
| Timeout/429/5xx/circuit | Unit:429 one retry, ambiguous5xx/timeout one synthesis invocation, circuit opens after3 failures |
| Request/key/input identity + concurrency | DB same-key concurrent synthesis returns one fake invocation/one asset; changed body/new-key duplicate blocked; competing distinct entries cannot exceed daily reservation cap |
| Image retry | DB concurrent same-operation retry produces one asset, same ledger; source fingerprint mismatch blocked; max3 retry enforced |
| Lost response/storage receipt | DB deliberately loses receipt after finalized asset; replay + retry reconcile without another fake synthesis |
| ADMIN/Origin/owner/DTO | Full HTTP admin manifest49 routes, forged roles denied; DB another current ADMIN gets404 for foreign operation/read/retry; malformed/unknown fields rejected |
| Review/link/scope/right type/headword | DB wrong target/type/scope rejected; exact target can attach DRAFT; rename with outdated TTS blocked until unlink; invalid license/attribution cannot approve |
| Publication/readiness | DB public DRAFT404, explicit review required, incomplete topic publish blocked; all existing publication/learning suites retained |
| Existing R2 protocol | Existing signing tests plus new mocked PutObject stage check exact MIME/length/sha/conditional pending write; no CORS/header policy changes |

## Giới hạn và bàn giao Gemini

**BACKEND READY để tích hợp và cấu hình smoke có kiểm soát; chưa phải production GO.**
Không có lỗi data loss, rights bypass, security hay readiness trong phạm vi test đã
chạy. Live Google/Wikimedia, MySQL8.4 và UI/browser acceptance còn BLOCKED/NOT RUN
như bảng; real R2/Prisma/API smoke đã PASS đúng test namespace, không được gọi đó
là browser E2E hay cấp quyền production rộng hơn.

Gemini lấy [contract thực tế](./STAGE5_MEDIA_ENRICHMENT_API_CONTRACT.md): prefix
singular `/api/v1/admin/media-enrichment`, image search/import, TTS voices/estimate/
generate, operation status/retry; bearer ADMIN và trusted Origin cho POST. Body có
server entry/sense IDs, numeric candidate ID, evidence/alt/SA; TTS không nhận text.
Kết quả là operation.data.media, không phải shape fixture giả; safe error codes
phân biệt disabled/unavailable/rights/rate/timeout với DTO VALIDATION_ERROR.
Khi kiểm tra cuối, client Gemini vẫn dùng plural `/admin/media-enrichments` và
`tts/options`; cần map lại, lấy Standard voices từ backend và không dùng provider
fixture/Neural2/OpenAI/Unsplash làm capability thật. Không chờ hoặc sửa UI của Gemini.

Giá tiền là UNKNOWN; character cap không thay thế cloud billing controls. UNKNOWN
TTS không có bytes cần đối soát trước khi tạo yêu cầu mới. In-process read limiter/
circuit không phải distributed limiter. Storage/SQL không có distributed transaction;
operator xóa object sau finalize/review vẫn có thể làm asset unavailable. API fail
closed, không fallback nội dung/private URL. Những hạn chế này được giữ minh bạch,
không tự cấu hình production/bucket/IAM để che môi trường chưa được kiểm chứng.
