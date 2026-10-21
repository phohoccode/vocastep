# Stage 4 — 04D-A: Dictionary lookup 404 audit (Codex)

Ngày kiểm tra: 2026-10-21, local Asia/Saigon. **BACKEND READY cho contract hiện tại; tích hợp UI PARTIAL.** Route Nest tồn tại, các lỗi provider đã được phân loại đúng. Cần Gemini sửa đường gọi frontend và truyền target có quan hệ thật. Không có live-provider E2E trong lượt này; người dùng chỉ cho phép upstream giả lập.

## 1. Snapshot và phạm vi thay đổi

- Repository `E:\Project\VocaStep`, branch `main...origin/main`, HEAD `b7530893cd6860ac01d6d0d2b05e0da8439a73bc`.
- Preflight đã có thay đổi chưa commit của 04C-A và frontend Gemini: `.env.example`, config/enrichment backend, test/harness, frontend enrichment/API/contracts và docs 04C. Các file mới như `live-adapters.ts`, `dictionary-http.ts`, `enrichment-live.db-spec.ts` chưa được track. Đây không phải worktree sạch hoặc toàn bộ diff thuộc 04D-A.
- Đã đọc AGENTS/README/design/resources/backend/API conventions; đối chiếu source 04A/04C, báo cáo frontend 04B/04C và contract/setup/license docs hiện có. Tài liệu 04A chỉ có synthetic là snapshot lịch sử; code 04C hiện có real HTTP adapters. Không suy báo cáo frontend cũ thành bằng chứng browser PASS của lượt này.
- **04D-A chỉ sửa hai file test backend**: `apps/api/test/enrichment.e2e-spec.ts` (+6 cases) và file đang untracked `apps/api/test/enrichment-live.db-spec.ts` (+4 cases). Tạo báo cáo này. Không thay production backend, frontend, Next config, Prisma/schema/migrations hoặc các báo cáo chung.
- Yêu cầu đồng bộ env cũng đã được kiểm tra: mọi key đang khai báo trong `.env.example` đều có trong `.env`, không cần thêm key trong lần kiểm tra này; `validateEnvironment` PASS, giữ nguyên mọi giá trị hiện hữu. `.env` là file private ignored. Không tự bật quyền/live bằng việc đồng bộ defaults.

## 2. Kết quả RCA và bằng chứng phân tầng

```text
EnrichmentModal → adminEnrichmentApi.lookup → request(API_BASE_URL + path)
  → [đúng base: localhost:3001/api/v1; localhost:3000 hiện là Next, không proxy]
  → Nest /api/v1 + admin/enrichments + POST lookup
  → guards → DTO → policy gate → transaction/admin/target membership
  → ProviderRegistry → ProviderRunner → adapter → DictionaryHttp → DictionaryFetch
```

| Triệu chứng / request | Server/lớp trả lời | Kết luận có bằng chứng | Owner |
|---|---|---|---|
| POST `http://localhost:3000/api/v1/admin/enrichments/lookup`, JSON `{}` không token | Next.js: HTTP404, `text/html`, `X-Powered-By: Next.js`, không `X-Request-ID` | Exact URL báo lỗi tái hiện một **frontend route404** trên môi trường hiện tại; request không tới guards Nest | Gemini |
| GET cùng host3000 `/api/v1/health` | Next.js HTML404 | Không có proxy API hiệu lực ở đường dẫn đã thử | Gemini |
| GET `http://localhost:3001/api/v1/health` | Nest/Express JSON200 | API đang nghe cổng3001, prefix đúng `/api/v1` | Codex, PASS |
| POST3001 đúng lookup, không token | Nest JSON401/UNAUTHORIZED + request ID | Controller được đăng ký và guards chạy; không phải thiếu route/module | Codex, PASS |
| Frontend modal không gửi `topicId`; API client dùng `params.topicId || 'topic-1'` | Service → `EnrichmentUnitOfWork.target()` | Một lỗi tích hợp độc lập: target không tồn tại hoặc sense chưa gắn topic gây generic404 **trước upstream**. Test real Nest + DB tái hiện `topic-1`, entry thiếu, topic chưa liên kết và sense của entry khác; 0 provider calls/0 ledger/0 lookup audit | Gemini sửa context; backend membership đúng |
| Target thật, mock upstream404 | Adapter → service | HTTP200, `status: NO_MATCH`, `failureCode: null`, candidates rỗng, 1 intercepted request. Không trả Resource not found | Codex, PASS |
| Disabled/config/license/timeout/429/5xx | Policy hoặc runner | Có code riêng theo bảng dưới; không bị nuốt thành404 | Codex, PASS |

Các bằng chứng source:

- `apps/web/next.config.ts` hiện không khai báo `rewrites`; inventory source không tìm thấy Next route handler cho đường API này.
- `apps/web/src/lib/api-client.ts`: default `NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001/api/v1'`, nối path một lần. Vì thế **source default không tự giải thích vì sao bundle/request đã quan sát dùng3000**. Gemini cần kiểm tra public env lúc chạy/build và bundle cũ; không kết luận một giá trị private env chưa nhìn thấy.
- `apps/web/src/features/admin/enrichment/enrichment-modal.tsx`: gọi lookup với headword/entryId/senseId/provider, bỏ topicId. `apps/web/src/lib/admin-enrichment-api.ts`: fallback `topic-1`.
- `apps/api/src/app.module.ts` import `EnrichmentModule`; module đăng ký controller và providers. `configure-app.ts` set prefix `api/v1`; `main.ts` listen `PORT`; private config hiện xác minh port3001, WEB_ORIGIN localhost3000.
- `enrichment.repository.ts`: topic và entry phải tồn tại; ít nhất một sense thuộc entry phải gắn target topic; senseId chỉ định phải thuộc tập đó. Generic NOT_FOUND ở đây là bảo vệ domain, không nên bỏ check để chữa UI.
- `dictionary-http.ts`: entry404 trả null; Free/Oxford adapters trả []; service chuyển NO_MATCH. Policy gate xảy ra trước reservation và trước HTTP.

**Giới hạn kết luận:** chưa có HAR/body/request ID của lần lỗi ban đầu. HTML404 của Next hiện tại và JSON `Resource not found` của Nest domain là hai trường hợp khác nhau; thông báo UI trong prompt không đủ gán duy nhất lịch sử request cho một trong hai. Cả lỗi URL hiện tại và lỗi context source đã có bằng chứng riêng. Không chứng minh provider bên ngoài từng được gọi.

## 3. Actual HTTP contract cho Gemini

Base local đã smoke: `http://localhost:3001`; prefix `/api/v1`, không lặp prefix. JSON, envelope một lớp. Đường canonical:

| Method | Full path | Hành vi |
|---|---|---|
| GET | `/api/v1/admin/enrichments/capabilities` | ADMIN xem trạng thái kể cả feature OFF; không probe upstream |
| GET | `/api/v1/admin/enrichments/target?topicId=…&entryId=…&senseId=…` | Đọc target/membership/snapshot, không lookup upstream |
| POST | `/api/v1/admin/enrichments/lookup` | HTTP200 proposal/NO_MATCH/FAILED sau lookup |
| GET | `/api/v1/admin/enrichments/:id` | Owner đọc proposal, không tự refetch |
| POST | `/api/v1/admin/enrichments/:id/decide` | Review/apply/reject; không auto publish |

Lookup body ví dụ cấu trúc (IDs minh họa cần thay bằng dữ liệu thật):

```json
{
  "key": "ba72d110-c13b-4aa3-adf4-3c2b51590fda",
  "target": {"topicId":"topic_real","entryId":"entry_real","senseId":"sense_real"},
  "provider": "free_dictionary"
}
```

`key` UUIDv4; provider bắt buộc. Target IDs khớp `/^[A-Za-z0-9_-]{1,30}$/`; senseId tùy chọn, không nhận null. DTO whitelist strict; `headword`, `word`, URL, credentials, approvals và role không được nhận. **Từ tra cứu lấy từ entry trong DB**, không từ textbox headword do client gửi. Payload có headword rỗng/word hay target.entryId rỗng trả400; không có API tra chuỗi tự do trong contract này.

Provider nhận lowercase hoặc legacy uppercase, normalize uppercase trong lookup/ledger: `free_dictionary`, `oxford`, `cambridge`, `synthetic`, `manual`. MW/EVP là legacy DTO values nhưng bị gate `PROVIDER_NOT_APPROVED`, không có adapter. Capability id lowercase; `legacyId` uppercase. Capability mode lowercase `live/synthetic/manual`; proposal mode `LIVE/SYNTHETIC_TEST_ONLY/MANUAL`.

Auth: bearer access token, AUTH enabled, current ACTIVE DB identity ADMIN; không tin role claim đơn thuần. POST cần `Origin` bằng WEB_ORIGIN (local `http://localhost:3000`), không cross-site Fetch Metadata. Guard chạy trước DTO/service. Người khác đọc proposal404. Không gửi dictionary keys qua browser.

Success envelope giữ `{success:true,message:"Request completed successfully",data:...}`. Lookup data gồm id/provider/providerId/target/targetHash/revision/status/failureCode/candidates/expiresAt/decisions/comparison/mode/licenseStatus/applyAllowed/transient và các fields trong [04C contract](./STAGE4_LIVE_PROVIDER_API_CONTRACT.md). Không hardcode số revision hoặc response IDs.

```json
{"success":false,"message":"Resource not found","error":{"code":"NOT_FOUND","details":[]},"requestId":"<X-Request-ID>"}
```

| Tình huống | HTTP / dữ liệu |
|---|---|
| Chưa đăng nhập / không ADMIN / sai Origin | 401 UNAUTHORIZED / 403 FORBIDDEN |
| DTO sai, empty ID, unknown headword/word | 400 VALIDATION_ERROR |
| Sai path Nest hoặc target không tồn tại/không có association | 404 NOT_FOUND; phải phân biệt bằng path/context, không suy upstream404 |
| General feature OFF hoặc không local development/test | 503 ENRICHMENT_DISABLED |
| Live OFF | 503 LIVE_LOOKUP_DISABLED |
| Thiếu credential / thiếu Cambridge dictionary code | 503 MISSING_CREDENTIALS / NOT_CONFIGURED |
| Thiếu lookup approval / unsupported provider | 403 LICENSE_NOT_APPROVED / PROVIDER_NOT_APPROVED |
| Upstream entry404 hoặc không có sense | 200, data.status NO_MATCH, candidates[], failureCode null |
| Upstream timeout / 429 / 5xx | 200, data.status FAILED, candidates[], failureCode PROVIDER_TIMEOUT / PROVIDER_RATE_LIMIT / PROVIDER_UNAVAILABLE |
| Upstream401/403, Oxford plan restriction, malformed | 200 FAILED với PROVIDER_ACCESS_DENIED / PROVIDER_PLAN_RESTRICTED / PROVIDER_MALFORMED |
| Apply thiếu quyền persist | 403 APPLY_NOT_ALLOWED, kể cả cố EDIT để bypass |

Lookup response `Cache-Control: no-store, private`, `Pragma: no-cache`. Lookup-only trả transient text nhưng SQL candidates NULL; refresh/replay không có text và không fetch lại. Capabilities tách configured/lookupAllowed/applyAllowed, AVAILABLE chỉ là eligibility. Ba adapter không tạo nghĩa VI hoặc CEFR; synthetic không phải bằng chứng CEFR thật. Review vẫn explicit, owner/revision/hash/DRAFT/publication guards giữ nguyên.

Cấu hình lấy từ backend validateEnvironment → ConfigService → EnrichmentSettings. Reuse `ENRICHMENT_ENABLED`, `ENRICHMENT_SYNTHETIC_ENABLED`; live cần `VOCAB_DICTIONARY_LIVE_ENABLED`, config và attestation riêng theo provider. Free không cần key; Oxford cặp APP_ID/APP_KEY; Cambridge ACCESS_KEY + DICTIONARY_CODE. Xem danh sách tên và validation trong [setup04C](./STAGE4_LIVE_PROVIDER_SETUP.md) / `.env.example`. Không sửa `prisma.config.ts` offline placeholder để chữa dictionary. Quyền trong env là attestation operator, không chứng minh quyền chỉ bằng việc đổi true.

## 4. Local smoke thực tế

Hai process đang listen3000/3001; không stop/restart hoặc dùng token phiên người dùng. Node fetch với timeout4s, JSON `{}` cho POST, Origin local, **không Authorization**:

| Request | Status / body / headers |
|---|---|
| GET3000 `/api/v1/health` | 404, HTML, powered-by Next.js, request ID null |
| POST3000 `/api/v1/admin/enrichments/lookup` | 404, HTML bắt đầu `<!DOCTYPE html>`, powered-by Next.js, request ID null |
| GET3001 `/api/v1/health` | 200, `{success:true,message:"API is healthy",data:{status:"ok"}}`, request ID `dee7b976-5ca2-463e-a975-1235b8c7c5ad` |
| POST3001 `/api/v1/admin/enrichments/lookup` | 401, `{success:false,message:"Authentication is required",error:{code:"UNAUTHORIZED",details:[]},requestId:"9c8ffcb2-de24-472f-9e65-31e5b6a3a254"}`, cùng X-Request-ID, JSON, Express |

Repro read-only không token bằng lệnh tương đương:

```powershell
curl.exe -i http://localhost:3001/api/v1/health
curl.exe -i -X POST -H "Origin: http://localhost:3000" -H "Content-Type: application/json" --data "{}" http://localhost:3001/api/v1/admin/enrichments/lookup
curl.exe -i -X POST -H "Content-Type: application/json" --data "{}" http://localhost:3000/api/v1/admin/enrichments/lookup
```

Authenticated target/mapping/error smoke chạy **real Nest HTTP + real Prisma + isolated MariaDB**, upstream duy nhất bị override ở `DictionaryFetch` bằng `ScriptedDictionaryFetch`; không mock controller, service, adapters, mapper hoặc transaction. Fake credentials/approval trong test là fixtures, không phải operator authorization. Apple/bank/nonexistent dùng word thật trong entry fixture và response tự biên soạn, không sao chép dữ liệu mạng; assertion kiểm URL upstream và số lần gọi.

Không attach stdout của API3001 đang do operator chạy. Backend log của test app có `event: api.request.failed`, requestId/statusCode/EnrichmentException/hashed fingerprint và locations settings→service→controller cho lỗi config503; không có secret/raw upstream text. Ví dụ gate ENRICHMENT_DISABLED: request ID `9157eff1-e1cd-4b8f-99c5-d87233d0c871`, status503, locations `enrichment.settings.ts:62:30`, `enrichment.service.ts:81:19`, `enrichment.controller.ts:62:33`. Filter chỉ log exception status>=500 nên không trông chờ log404. Đăng ký route được chứng minh bằng source module/decorators và requests qua AppModule thật, không tuyên bố đã thu startup log process operator.

## 5. Test matrix, command và output

Commands từ repository root, PowerShell. Không chạy đồng thời các script generate Prisma. DB target mới chỉ dùng fixture, không reset/drop; credentials local đọc riêng trong bộ nhớ bởi harness:

```powershell
$env:NODE_ENV='test'
$env:MEDIA_STORAGE_PROVIDER='disabled'
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_d04a90f6b213'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
pnpm --filter @vocastep/api db:learning-test:create
pnpm --filter @vocastep/api db:migrate:learning-test
pnpm --filter @vocastep/api db:test:learning-test
pnpm --filter @vocastep/api db:status:learning-test
```

| Command | Kết quả cuối |
|---|---|
| `pnpm --filter @vocastep/api test` | PASS exit0: 32 suites, 395 tests |
| `pnpm --filter @vocastep/api test:e2e` với NODE_ENV=test, MEDIA_STORAGE_PROVIDER=disabled | PASS exit0: 19 suites, 612 tests, 25.173s |
| `pnpm --filter @vocastep/api db:learning-test:create` | PASS exit0: loopback3306, MariaDB10.4.32, schema mới và application tables empty |
| `pnpm --filter @vocastep/api db:migrate:learning-test` | PASS exit0: all eleven migration checksums complete, application tables empty |
| `pnpm --filter @vocastep/api db:test:learning-test` | PASS exit0: 73 tests, 13 suites, 35.602s; all fixture rows removed; migration checksums/history intact |
| `pnpm --filter @vocastep/api db:status:learning-test` | PASS exit0: 11 migrations complete, application tables empty |
| `pnpm --filter @vocastep/api typecheck` | PASS exit0 |
| `pnpm --filter @vocastep/api lint` | PASS exit0, --max-warnings=0 |
| `pnpm --filter @vocastep/api build` | PASS exit0 |
| `pnpm --filter @vocastep/api exec prettier --check test/enrichment.e2e-spec.ts test/enrichment-live.db-spec.ts` | PASS exit0: All matched files use Prettier code style |
| `git diff --check` | PASS exit0 |

DB stdout cuối:

```text
# tests 73
# suites 13
# pass 73
# fail 0
# cancelled 0
# skipped 0
PASS: all fixture rows removed; migration checksums/history intact.
```

Coverage mới: 3 sai route/prefix POST404 và 3 invalid/empty/untrusted word DTO400; target404 trước upstream/ledger/audit rồi valid target200; apple/bank map nhiều senses và nonexistent NO_MATCH; timeout/429/5xx FAILED; feature/live/config/license gates. Existing suites tiếp tục kiểm 401/403/Origin, provider mapping/normalization, bounded retries/timeout, transient/no-persist, blocked EDIT, manual authoring, licensed fixture apply/revocation, review receipts và 11 synthetic tests. Full DB run cũng có 11 Stage3 import regression tests và các learning/publication tests; không đổi đường chung hoặc five activities.

Các lần FAIL trong quá trình kiểm tra, không dùng làm evidence PASS:

1. Lần chạy e2e không override media env: 15 suites failed, 553 tests failed/59 passed, do MEDIA_PUBLIC_BASE_URL private không phù hợp NODE_ENV=test tại ConfigModule startup. Không sửa private config hoặc shared module. Chạy lại với `NODE_ENV=test; MEDIA_STORAGE_PROVIDER=disabled` theo harness local/test → 612/612 PASS.
2. Lần DB đầu: 72/73 PASS, test mới ép mọi timeout phải retry đúng3 lần. Runner cố ý giữ slot và không retry khi công việc abort chưa settle, nên yêu cầu đó sai. Sửa assertion timeout trong khoảng1..3, còn429/5xx vẫn đúng3; giữ nguyên implementation. Chạy lại full73/73, cleanup/migration checks PASS. Không reset DB giữa hai lần; harness kiểm schema sạch trước/sau.

| Chưa thực hiện | Trạng thái |
|---|---|
| Live Free/Oxford/Cambridge data request, key/plan/licensed payload verification | **BLOCKED** theo lựa chọn chỉ test giả lập của user; không suy env flags thành permission |
| Authenticated lookup trên schema dev đang phục vụ người dùng | **NOT RUN**; authenticated smoke chỉ trên isolated schema đã xác minh |
| Browser/full-stack UI E2E sau Gemini sửa | **NOT RUN**, chưa kết luận UI PASS |
| Production DB/deploy, commit/push, Stage5 | **NOT RUN**, ngoài phạm vi |

## 6. Handoff cụ thể cho Gemini / tiêu chí đóng lỗi

1. Sửa browser API base thực tế thành `http://localhost:3001/api/v1` cho cách gọi direct hiện có; giữ WEB_ORIGIN localhost3000 và credentialed requests. Restart/rebuild Next để public env có hiệu lực. Nếu chọn same-origin `/api/v1`, Gemini phải triển khai proxy/rewrite giữ đúng path/method/body/headers/auth/cookie; hiện không có proxy đó. Codex không thêm alias backend để né URL sai.
2. Bỏ fallback `topic-1`. Truyền topicId thật từ context chủ đề và senseId thuộc entry, có TopicVocabulary association. Màn entry toàn cục cần chọn context thật hoặc báo thiếu association trước lookup. API entry detail hiện trả senses/imageMedia, **không trả topics để tự suy ra**; có thể dùng context đang mở hoặc GET `/api/v1/admin/topics` và GET `/api/v1/admin/topics/:id` (vocabulary associations) khi người dùng chọn topic. GET enrichment/target kiểm tra lựa chọn trước lookup; không gọi để tự đoán topic.
3. UI phải thể hiện headword của entry đã lưu là từ backend tra cứu. Chỉnh textbox không thay server query; không gửi field headword/word ngoài DTO hoặc âm thầm sửa dữ liệu core chỉ để tra một chuỗi khác.
4. Với JSON404, giữ requestId cho debug và kiểm target/association. Với HTML404 từ Next, kiểm API base/proxy. Không fallback synthetic khi chọn live, khi server lỗi hoặc thiếu context. Không coi việc synthetic fallback hiển thị thành công là bằng chứng đã gọi Nest.
5. HTTP200 cần đọc `status/failureCode`: FAILED không phải NO_MATCH. Dùng configured/lookupAllowed/applyAllowed riêng; lookup-only transient không được apply/cache. Không tạo VI/CEFR để che no-match.
6. Acceptance: browser đúng backend/proxy → anonymous401/current nonadmin403; valid ADMIN+target+eligible provider → actual request theo policy; fixture upstream404 →200 NO_MATCH; target thiếu →404 trước upstream; config không đủ →explicit gate. Browser real-provider smoke chỉ sau quyền/config hợp lệ và user cho phép; không cần bật live để xác minh routing bằng tests hiện có.

Không có breaking API change trong04D-A. **Backend sẵn sàng theo contract đã kiểm chứng, UI còn PARTIAL do URL/context; live-provider verification BLOCKED.** File env backend đã đủ key và validate được; reload/restart process cần thiết nếu operator vừa sửa env, Codex không tự restart hai process đang chạy.
