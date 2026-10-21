# Stage 4 — 04E-A: Target NOT_FOUND root cause (Codex)

Ngày 2026-10-21. **ROOT CAUSE CONFIRMED: request thực tế gửi `topicId: topic-1`, nhưng record đó không tồn tại. Entry/sense có thật và liên kết với topic khác.** Backend giữ đúng membership contract; không có bằng chứng lỗi resolver hoặc thiếu dữ liệu Stage 3. **BACKEND READY theo contract hiện tại; UI chưa FIXED trong phạm vi Codex.** Không gọi live providers, không sửa frontend hoặc dữ liệu người dùng.

## 1. Snapshot và triệu chứng

Repository `E:\Project\VocaStep`, `main...origin/main`, HEAD `b7530893cd6860ac01d6d0d2b05e0da8439a73bc`. `git status --short --branch` trước khi sửa đã có nhiều thay đổi chưa commit của 04C/04D: backend config/enrichment/tests, frontend Next config/admin studio/enrichment/API/contracts và docs. Giữ nguyên toàn bộ. Không tạo checkout riêng vì cần kiểm tra chính local process/source hiện tại; Codex chỉ sửa test backend và báo cáo riêng, không thao tác file Gemini.

Đã đọc AGENTS, README, design/resources, contract/backend docs, module/controller/DTO/guards/config, resolver/Prisma schema, provider path, import engine và các báo cáo 04D-A/04D-B có thật. Báo cáo 04D-A là snapshot lúc Next chưa proxy; **không dùng kết luận routing cũ thay cho smoke mới**.

Triệu chứng do file yêu cầu mô tả: UI chọn accommodation, provider Free Dictionary, trả JSON404 `NOT_FOUND`, details[], thông báo mục tiêu không tìm thấy. Không có ảnh mới trực tiếp để kiểm tra pixel; không dùng diễn giải UI làm bằng chứng DB. Trong lượt này người dùng đã cung cấp **Request Payload thật**, không kèm requestId lịch sử:

```json
{
  "key": "99fc8884-f0c9-49d5-9535-0fe3ebfad442",
  "target": {
    "topicId": "topic-1",
    "entryId": "cmvfgoor0003lhgu1yh6fkh1x",
    "senseId": "cmvfgoora003nhgu19cpegg04"
  },
  "provider": "FREE_DICTIONARY"
}
```

## 2. DB fact theo IDs thật, không chỉ theo từ hiển thị

Chỉ chạy SELECT/read-only Prisma queries trên local DB sau kiểm tra URL private: mysql loopback3306, schema đúng `vocastep_dev`, không NODE_ENV production, không query/fragment. Sau kết nối xác minh `VERSION()=10.4.32-MariaDB`, `DATABASE()=vocastep_dev`, `@@port=3306`. Không in credentials/URL private, không truy vấn user/profile/cookies, không update/reset/drop/truncate/migrate schema này.

Ban đầu tìm accommodation có giới hạn3 entries/12 senses/12 links để định vị candidate, ghi rõ chưa phải request thật. Sau khi user gửi payload, các IDs trùng candidate và được đối chiếu lại bằng resolver thật. Kết quả:

| Record/relation | Sự thật đọc được |
|---|---|
| Topic `topic-1` | `findUnique` trả null |
| VocabularyEntry `cmvfgoor0003lhgu1yh6fkh1x` | Có thật, DRAFT |
| VocabularySense `cmvfgoora003nhgu19cpegg04` | Có thật, DRAFT; entryId đúng entry trên |
| TopicVocabulary của sense | Liên kết topic `cmvfgooqs003jhgu1t3z1kjgn`, topic DRAFT |
| ContentImportRow result matching entryId | Bounded read trả []; không suy ra lịch sử tạo record nếu không có mapping hiện tại |

Chạy **chính `EnrichmentUnitOfWork.target()` hiện tại**, trong read-only transaction, với IDs của payload thật; không gọi service lookup để tránh tạo ledger hoặc gửi provider request:

```text
target.topicId=topic-1
→ NotFoundException, HTTP status404
→ enrichment.repository.ts:58:33
→ providerInvoked=false, domainWrites=0

cùng entryId/senseId, target.topicId=cmvfgooqs003jhgu1t3z1kjgn
→ RESOLVED, topicStatus=DRAFT, entryStatus=DRAFT, senseIncluded=true
→ providerInvoked=false, domainWrites=0
```

Đây là replay **resolver đọc DB**, không phải authenticated API replay bằng phiên người dùng. Không tạo token/mạo danh user hoặc ghi suggestion lên schema đang dùng. Positive HTTP end-to-end ở phần test dùng schema riêng đã xác minh.

## 3. Request pipeline và exact exception origin

```text
Admin studio ?topicId context (optional)
→ EnrichmentModal → adminEnrichmentApi.lookup
→ params.topicId || 'topic-1'
→ browser POST /api/v1/admin/enrichments/lookup
→ Next rewrite :3000 → Nest :3001
→ global prefix api/v1 → EnrichmentController.lookup (:62)
→ AuthEnabled/AccessToken/current ACTIVE identity/Admin/Origin → DTO
→ EnrichmentService.lookup → policy approval → transaction/admin
→ unit.target(dto.target) [service.ts:111]
→ Topic.findUnique(topic-1)=null → NotFoundException [repository.ts:58:33]
→ ApiExceptionFilter: 404 → NOT_FOUND / Resource not found / details[]
```

`EnrichmentModule` hiện được import trong AppModule; controller/providers được đăng ký. Prefix đặt một lần trong configureApp. Controller không làm mất IDs: test spy forward vào implementation thật chứng minh service nhận đúng target và provider lowercase được normalize uppercase. Lỗi xảy ra **trước** tạo suggestion/audit lookup và trước chọn/invoke adapter. Không thể chữa lỗi này bằng API key hoặc thay từ accommodation.

Source frontend read-only tại thời điểm audit:

- `apps/web/src/lib/admin-enrichment-api.ts:59`: vẫn có `const targetTopicId = params.topicId || 'topic-1'`.
- `apps/web/src/features/admin/admin-studio.tsx:842`: topic context từ optional URL query `topicId`, truyền qua props tới modal. Khi không có context, fallback vẫn phát payload sai đã được user cung cấp.
- `apps/web/next.config.ts` hiện có rewrite `/api/v1/:path*` tới backend origin/basepath. Đây là thay đổi 04D-B đã có trong worktree; Codex không sửa.

### Trace real Nest HTTP + isolated DB

Test mới quan sát exception filter **trước khi Nest bind handler lúc init** và forward vào filter thật; service spy cũng forward vào implementation thật. Không mock controller/router/resolver/Prisma. Log chỉ có method/path/requestId/class/callsite, không token hoặc raw response. Ví dụ stdout thật:

```text
TRACE target404 {"requestId":"04e-missing-topic","label":"missing-topic","method":"POST","path":"/api/v1/admin/enrichments/lookup","type":"NotFoundException","origin":"enrichment.repository.ts:58:33","providerInvoked":false}
TRACE target404 {"requestId":"04e-entry-id-as-sense","label":"entry-id-as-sense","method":"POST","path":"/api/v1/admin/enrichments/lookup","type":"NotFoundException","origin":"enrichment.repository.ts:66:13","providerInvoked":false}
```

Test đối chiếu requestId trên request, response header và JSON; assert DTO nhận tại service; upstream call counter=0 và ledger=0 cho invalid target. Filter runtime chỉ log status>=500; vì vậy không có sẵn log404 từ terminal operator để đọc. Không tuyên bố đã correlate requestId lịch sử chưa được cung cấp. Trace có correlation ở trên thuộc test thật; DB replay dùng IDs thật xác nhận cùng nhánh lỗi.

| Case | HTTP status + code/status | Exception origin | DB fact | Provider invoked? | Root cause / owner |
|---|---|---|---|---|---|
| Payload thật `topic-1` | Resolver404 NotFoundException; HTTP fixture404 NOT_FOUND | repository.ts:58:33 → filter.ts:16 | Topic null, entry/sense DRAFT tồn tại | NO | Frontend fallback topic sai / Gemini |
| ID đúng dạng nhưng entry ID dùng làm topic hoặc sense ID dùng làm entry | HTTP404 NOT_FOUND | repository.ts:58:33 | Không có record đúng model | NO | Sai loại ID từ client; reject đúng |
| Entry ID dùng làm sense; topic khác không liên kết | HTTP404 NOT_FOUND | repository.ts:66:13 | Có record nhưng không thuộc tập senses linked | NO | Sai relation; không bỏ constraint |
| Modal giữ target sau khi detach | HTTP404 NOT_FOUND | repository.ts:66:13 | Association đã gỡ, entry/sense vẫn tồn tại | Không có call mới | Stale context; UI cần chọn lại |
| Valid IDs từ Stage3 commit DRAFT | HTTP200 CANDIDATES_AVAILABLE | Không exception | Topic/entry/sense/link đều tồn tại, DRAFT | Synthetic YES, network NO; Free adapter YES, upstream intercept | PASS; import/resolver tương thích |
| Valid target + upstream entry404 | HTTP200 NO_MATCH, failureCode null | dictionary-http.ts:66 → live-adapters.ts:54 → service.ts:183 | Target hợp lệ | YES, 1 intercepted call | Từ không có trong fixture; không nhầm target404 |
| Timeout / throttling429 / 5xx | HTTP200 FAILED, failureCode riêng | DictionaryHttp / ProviderRunner, service persist safe failure | Target hợp lệ | YES, bounded | Không bị đổi generic404 |
| General/live disabled; thiếu key/code/license | 503 ENRICHMENT_DISABLED/LIVE_LOOKUP_DISABLED/MISSING_CREDENTIALS/NOT_CONFIGURED hoặc403 LICENSE_NOT_APPROVED | EnrichmentSettings.approve trước resolver/provider | Không reserve ledger | NO | Config/policy riêng, không phải lỗi payload thật |
| Anonymous / Student / Teacher / inactive Admin | 401 /403 /403 /401 | AccessToken/Admin guards trước controller | Current identity/role kiểm server | NO | Auth reject đúng; không leak dữ liệu |
| Proposal owner khác dù current role ADMIN | HTTP404 NOT_FOUND | repository.suggestion owner check | Proposal có nhưng không thuộc actor | Không refetch | Ownership gate đúng |
| Sai Nest route/prefix | HTTP404 NOT_FOUND | Nest router → filter, không repository | Không query target | NO | Khác domain404; regression04D còn PASS |

Core models không có `deletedAt`/soft-delete hoặc tenant/workspace/user-owner filter. `ARCHIVED` là status, không phải record bị xóa. Lookup/target là ADMIN read path, hiện không lọc DRAFT/PUBLISHED/ARCHIVED khi resolve; apply có DRAFT/publication gate riêng. Không bịa test soft-deleted hoặc bỏ auth/tenant constraint không tồn tại. Inaccessible được kiểm bằng inactive identity, role và proposal owner ở API thật.

## 4. Proxy/direct smoke hiện tại

Node fetch local với timeout4s, POST JSON `{}`, trusted Origin local, không token:

| URL / method | Response thật |
|---|---|
| GET3000 `/api/v1/health` | 200 JSON healthy, Express, requestId `1e66c568-8e88-4e6a-bcca-1b11bc03a335` |
| POST3000 `/api/v1/admin/enrichments/lookup` | 401 UNAUTHORIZED JSON, Express, requestId `691b709d-36b3-4356-bb52-5af9d4ffc7ff` |
| GET3001 `/api/v1/health` | 200 JSON healthy, Express, requestId `4916ef6d-014d-4e63-a7b5-e40415b825e9` |
| POST3001 `/api/v1/admin/enrichments/lookup` | 401 UNAUTHORIZED JSON, Express, requestId `c5e30e3f-80e4-4278-a45d-c40251c8ec8e` |

Proxy tới Nest hoạt động tại thời điểm kiểm tra; không còn tái hiện HTML404 của 04D. Không cần sửa routing backend. Không claim browser full-stack authenticated PASS từ smoke anonymous này. Browser connector chỉ có about:blank, không có Network history của phiên người dùng; dùng payload user cung cấp và HTTP/DB evidence thay vì tạo lại phiên hoặc nhấn live lookup.

## 5. Backend changes và bằng chứng trước/sau

**Không sửa production backend để chấp nhận `topic-1` hoặc tự tìm topic bằng headword.** Đây sẽ che lỗi client, làm mơ hồ nhiều topic và phá membership/snapshot contract. Không tự tạo topic, không sửa entry/sense/link người dùng. Chỉ bổ sung regression có ý nghĩa:

- `apps/api/test/enrichment-target.db-spec.ts` (mới): 2 test qua real AppModule/Nest/Prisma, Stage3 preview→create→commit→GET target→synthetic/live/no-match lookup; trace/correlation negative IDs, auth, owner và stale relation.
- `apps/api/test/run-db.ts`: đăng ký suite mới vào harness hiện có.
- Báo cáo riêng này. Không sửa file Gemini, report04D, .env, migrations hoặc dependencies.

Before/after behavior backend không đổi: invalid target vẫn404 NOT_FOUND; target hợp lệ đã hoạt động và hiện được regression từ Stage3 chứng minh200 CANDIDATES_AVAILABLE; upstream404 vẫn200 NO_MATCH. Thay đổi là evidence/coverage, **không tuyên bố đã sửa UI chỉ vì thông báo lỗi rõ hơn**.

## 6. Test matrix và commands thật

Schema test mới `vocastep_learning_engine_test_e04a719b2d60`; credentials local chỉ tái sử dụng trong bộ nhớ. Harness từ chối schema chưa xác minh, kiểm MariaDB10.4.32/3306, checksums/history và application tables empty trước/sau; cleanup chỉ fixture-owned IDs, kể cả IDs được import commit. Không reset/drop/truncate. Full run cũng chạy 11 Stage3 DB tests và existing auth/publication/review/learning regression.

```powershell
$env:NODE_ENV='test'
$env:MEDIA_STORAGE_PROVIDER='disabled'
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_e04a719b2d60'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
pnpm --filter @vocastep/api db:learning-test:create
pnpm --filter @vocastep/api db:migrate:learning-test
pnpm --filter @vocastep/api db:test:learning-test
pnpm --filter @vocastep/api db:status:learning-test
```

| Command | Kết quả cuối |
|---|---|
| `pnpm --filter @vocastep/api test` | PASS exit0, 32 suites /395 tests, 8.242s |
| `pnpm --filter @vocastep/api test:e2e` với NODE_ENV=test, MEDIA_STORAGE_PROVIDER=disabled | PASS exit0, 19 suites /612 tests, 25.473s |
| `pnpm --filter @vocastep/api db:learning-test:create` | PASS exit0, target local mới/empty được verify |
| `pnpm --filter @vocastep/api db:migrate:learning-test` | PASS exit0, 11 migration checksums complete, app tables empty |
| `pnpm --filter @vocastep/api db:test:learning-test` | PASS exit0, 75 tests /14 suites, 39.529s, cleanup/history intact |
| `pnpm --filter @vocastep/api db:status:learning-test` | PASS exit0, 11 migration checksums complete, app tables empty |
| `pnpm --filter @vocastep/api typecheck` | PASS exit0 |
| `pnpm --filter @vocastep/api lint` | PASS exit0, max-warnings=0 |
| `pnpm --filter @vocastep/api build` | PASS exit0 |
| `pnpm --filter @vocastep/api exec prettier --check test/enrichment-target.db-spec.ts test/run-db.ts` | PASS exit0 |
| `git diff --check` | PASS exit0 |

Output cuối DB:

```text
# tests 75
# suites 14
# pass 75
# fail 0
# cancelled 0
# skipped 0
PASS: all fixture rows removed; migration checksums/history intact.
```

Positive mới chứng minh Stage3 preview/create không ghi core; commit tạo đúng1 topic/entry/sense/link DRAFT. GET target và ba lookup sau đó không đổi bất kỳ core row nào, kể cả timestamps; không duplicate, không create decision/learning session, không publish hoặc đặt syntheticOnly chỉ vì lookup. Existing suites kiểm apply gate riêng, chống EDIT bypass, atomic receipt/revision/hash, publication blocker, disabled/missing credentials/license, no-match, timeout/429/5xx.

Boundary mock duy nhất với provider là `DictionaryFetch` (HTTP upstream), dùng response tự biên soạn và fake test approvals. Synthetic là provider fixture runtime đã có. Adapter, mapping/normalization, service, target resolver, Prisma queries/transactions và routes/guards/filter thật; không dùng Next response stub. Không suy fake approvals hoặc synthetic CEFR thành live rights/evidence.

Các FAIL trong lúc triển khai test đã xử lý trước kết quả cuối: typecheck lần đầu có 3 implicit-any params của observer, sửa typed Parameters; lint unbound method/type assertion của test observer, sửa Reflect.get typed và giữ đúng receiver; DB lần đầu74/75 do observer filter được cài sau Nest init nên không bắt được bound handler, chuyển observer trước app init rồi full75/75 PASS. Không có lỗi business backend được phát hiện trong các lần này. Thay đổi type arguments cuối là type-only; runtime test đã PASS, typecheck/lint/build kiểm lại bản cuối.

| Chưa chạy / không áp dụng | Trạng thái và lý do |
|---|---|
| Live Free/Oxford/Cambridge | BLOCKED: user đã chọn chỉ test giả lập; không coi env flags là authorization |
| Authenticated lookup/apply ghi vào schema dev người dùng | NOT RUN: không dùng token phiên user hoặc thay dữ liệu; exact target chỉ replay resolver đọc |
| Browser authenticated/proxy positive sau Gemini sửa context | NOT RUN; bàn giao Gemini, không kết luận UI FIXED |
| Soft-deleted/tenant-target case | N/A: schema hiện không có deletedAt/tenant filter; auth/owner tests đã chạy |
| Production DB, commit/push/deploy, Stage5 | NOT RUN, ngoài phạm vi |

## 7. Contract/handoff chính xác cho Gemini

Không breaking API change; **không cần đổi backend contract**. Cần đồng bộ cách tạo payload ở frontend với contract hiện có; không chờ thêm endpoint chấp nhận missing topic.

- Canonical `POST http://localhost:3001/api/v1/admin/enrichments/lookup`; same-origin3000 hiện rewrite tới cùng backend. Prefix `/api/v1` một lần. Required bearer current ACTIVE ADMIN; POST Origin=WEB_ORIGIN, không cross-site metadata.
- DTO `{key:UUIDv4,target:{topicId,entryId,senseId?},provider}`. Topic ID là `Topic.id`, entry ID là `VocabularyEntry.id`, sense ID là `VocabularySense.id`. Topic và entry bắt buộc; sense tùy chọn nhưng nếu có phải thuộc entry và linked topic. IDs regex `/^[A-Za-z0-9_-]{1,30}$/`. Không có targetType/query/version/revision trong lookup DTO; revision/hash phục vụ decide, không phải target resolve.
- Không hỗ trợ free query: headword lấy từ entry DB, không nhận `word/headword` ngoài DTO. Provider normalize uppercase từ lower/uppercase; supported free_dictionary/oxford/cambridge/synthetic/manual. Capability id lowercase, lookup ledger provider uppercase; MW/EVP bị policy block.
- Success envelope `{success:true,message,data}`; invalid target404 `{success:false,message:"Resource not found",error:{code:"NOT_FOUND",details:[]},requestId}`. Upstream entry404 **khác**: HTTP200 data.status NO_MATCH/candidates[]/failureCode null. Runner failure200 có data.status FAILED/failureCode, không coi là no-match. Gate/auth/DTO errors có HTTP error riêng. Không mask live errors bằng synthetic.
- Lookup-only no-store/private/transient; applyAllowed riêng với lookupAllowed. Review/apply cần owner/revision/hash/source rights/persistence/DRAFT/publication gate. Không suy nghĩa tiếng Anh thành VI/CEFR, không auto apply/publish.

Target đúng cho record của payload thật, dựa trên DB local vừa đọc:

```json
{
  "topicId": "cmvfgooqs003jhgu1t3z1kjgn",
  "entryId": "cmvfgoor0003lhgu1yh6fkh1x",
  "senseId": "cmvfgoora003nhgu19cpegg04"
}
```

Gemini cần bỏ `params.topicId || 'topic-1'`; lấy context từ topic đang mở hoặc yêu cầu chọn một association thật khi mở màn entry toàn cục. Với Stage3, dùng `commitResult.topicId` và `row.result.entryId/senseId` (result cũng có topicId/creation flags, chỉ pick DTO fields); `TopicVocabulary` gắn sense, không phải entry. Không chọn arbitrary topic đầu tiên khi có nhiều context. Entry detail hiện không trả topics; dùng topic detail/context có thật hoặc flow chọn topic phù hợp, rồi GET `/api/v1/admin/enrichments/target?topicId=...&entryId=...&senseId=...` để xác minh lại. Nếu association bị gỡ/stale, yêu cầu chọn lại; không tự tạo liên kết để che lỗi.

Khi sửa target dùng key UUID mới theo quy tắc idempotency. Không cần gửi live để kiểm routing; synthetic chỉ trên test schema đã opt-in. Live chỉ khi đủ quyền/config và user cho phép. Acceptance frontend: không có payload `topic-1` fallback; target context hiện hành; positive lookup qua Nest test thật; target stale404 không gọi provider; upstream no-match phân biệt. Sau Gemini thay đổi cần browser integration riêng. **Không gọi toàn bộ lỗi đã FIXED chỉ từ report backend này.**
