# Stage 4 — Backend API contract

05C-A update: Topic is optional for transient read-only lookup/comparison on the
existing endpoints. Durable proposal/decide retains the topic-scoped schema below.
See [current live contract](./STAGE4_LIVE_PROVIDER_API_CONTRACT.md) and
[05C-A handoff](./ENRICHMENT_TOPIC_DECOUPLING_BACKEND_05C_A_REPORT.md) for the nullable
ID/Topic response branch, published lookup and unchanged write gates.

Update04C-A: HTTP providers, ENV validation, lookup-only và manual authoring được mở rộng tại [live provider contract](./STAGE4_LIVE_PROVIDER_API_CONTRACT.md). Các nhận định04A bên dưới về external providers disabled/shape capabilities chỉ là baseline; dùng contract04C-A cho integration hiện tại. Production vẫn OFF, không provider thật được gọi trong lượt04C-A.

Ngày 2026-10-21. Preflight tại `main`, HEAD `82f93b3`; chỉ có thay đổi chưa commit của frontend ở `bulk-import-studio.tsx` (giữ nguyên). Không chờ/tạo/chạy lại 03E theo chỉ đạo mới. Các báo cáo 03C/03D chỉ là lịch sử, không suy ra release GO.

## Mapping đã xác minh trước khi code

| Semantic field/capability | Source thực tế |
|---|---|
| Target topic/entry/sense | `Topic.id`, `VocabularyEntry.id`, `VocabularySense.id`; membership qua `TopicVocabulary.vocabularySenseId` |
| Lemma, IPA | Entry `headword`/`normalizedHeadword` (255), `ipa` (120); canonicalHeadword của Admin |
| POS, gloss, VI, example | Sense `partOfSpeech` (60), `definitionEn` (500), `meaningVi` bắt buộc (255), `exampleSentence` (500) |
| CEFR | Sense.cefrLevel enum PRE_A1/A1/A2/B1/B2/C1/C2; unknown chỉ trong proposal, không đổi core mặc định |
| Revision | Core `updatedAt`, chưa có revision integer; dùng hash snapshot target/dependencies |
| Publication | Topic/Entry/Sense status và PublicationService; chặn cập nhật nội dung published/shared |
| Provenance text, review proposals | MISSING; thêm ledger riêng, không thay Stage 3 import |
| Auth/audit/errors | AuthEnabled/AccessToken/Admin/AuthOrigin guards, AuditLog, SuccessInterceptor/ApiExceptionFilter |
| Provider integration | MISSING; thêm interface + adapter synthetic offline, không kết nối provider thật |

## API IMPLEMENTED

Prefix `/api/v1`. Tất cả route ADMIN: AuthEnabledGuard → AccessTokenGuard (current ACTIVE DB identity) → AdminGuard → AuthOriginGuard. Write cần `Origin: WEB_ORIGIN`, cross-site Fetch Metadata bị chặn. Access JWT qua `Authorization: Bearer …`. Proposal chỉ owner được xem/quyết định; owner khác 404. Target dùng quyền Admin editorial hiện tại, không nhận owner/user/role từ client.

| Capability | Method/path | Input | Output data / HTTP |
|---|---|---|---|
| Khả năng hiện tại | GET `/admin/enrichments/capabilities` | none | enabled, mode, fields, providers (approved/reason), limits / 200, kể cả flag OFF |
| Target/comparison | GET `/admin/enrichments/target` | query topicId, entryId, senseId? | topic, entry (senses + topic dependencies), senseIds, targetHash, latestSuggestion / 200 |
| Lookup | POST `/admin/enrichments/lookup` | EnrichmentLookupDto bên dưới | persisted SuggestionView / 200, không phải 201 |
| Review/status/refresh | GET `/admin/enrichments/:id` | suggestion ID | SuggestionView + live comparison + decisions / 200 |
| Accept/edit/reject + apply draft | POST `/admin/enrichments/:id/decide` | EnrichmentDecisionDto | DecisionResult / 200; accept/edit apply atomically, reject không đổi domain |

Không có endpoint apply riêng, không có public dictionary endpoint, không có new entry/sense creation trong Stage 4. Tạo target bằng Admin CRUD/Import hiện tại rồi chọn sense.

```ts
type Field = 'headword' | 'ipa' | 'partOfSpeech' | 'definitionEn'
  | 'meaningVi' | 'exampleSentence' | 'cefrLevel';
type Target = { topicId: string; entryId: string; senseId?: string };
type EnrichmentLookupDto = {
  key: string; // UUID v4, trong JSON body
  target: Target;
  provider: 'SYNTHETIC' | 'FREE_DICTIONARY' | 'OXFORD' | 'MERRIAM_WEBSTER' | 'CAMBRIDGE' | 'EVP';
};
type EnrichmentDecisionDto = {
  key: string; // UUID v4 mới cho decision, giữ nguyên khi retry
  expectedRevision: number; // integer >= 1, lấy từ suggestion
  expectedTargetHash: string; // 64 lowercase hex, lấy từ suggestion
  action: 'ACCEPT' | 'EDIT' | 'REJECT';
  candidateId?: string; // required cho ACCEPT/EDIT, không tự chọn candidate đầu tiên
  senseId?: string; // required khi lookup không pin sense, phải thuộc topic/entry
  fields: Field[]; // required, [] cho reject
  overwriteFields: Field[]; // required, [] nếu không overwrite
  edits?: { field: Field; value: string; evidence: string }[];
  confirmSourceRights?: true; // required accept/edit
  confirmCefr?: true; // required nếu chọn CEFR
};
```

IDs theo repo: `[A-Za-z0-9_-]{1,30}`; candidateId tối đa 60. Strict whitelist, không nhận null, unknown property, nested arrays thay object, field ngoài whitelist, URL, keys, approval/status/actor. Không có options chuyển endpoint. Edits tối đa 7, không trùng, phải trong fields; ACCEPT không có edits, EDIT cần edits, REJECT không có fields/edits/candidateId/overwriteFields. Mỗi evidence manual cần nonempty tối đa 500. Không nhận null để xoá core content. Giới hạn field theo mapping; IPA là text literal, không audio URL.

### Payload đã kiểm thử (IDs/UUID minh họa, thay bằng giá trị thật)

```json
{
  "key": "145f2fe4-e943-4f4a-8a11-d7b0cd19c8c1",
  "target": {"topicId":"topic_demo","entryId":"entry_demo","senseId":"sense_demo"},
  "provider": "SYNTHETIC"
}
```

Success envelope một lớp: `{ "success": true, "message": "Request completed successfully", "data": ... }`. SuggestionView data:

```json
{
  "id":"proposal_demo", "provider":"SYNTHETIC", "mode":"SYNTHETIC_TEST_ONLY",
  "target":{"topicId":"topic_demo","entryId":"entry_demo","senseId":"sense_demo"},
  "targetHash":"<64 lowercase hex từ server>", "revision":2,
  "status":"CANDIDATES_AVAILABLE", "expired":false, "failureCode":null,
  "candidates":[{
    "id":"sense-1", "providerSenseId":"sense-1", "review":"NEEDS_REVIEW",
    "values":{"headword":"fixture-multiple","partOfSpeech":"noun","definitionEn":"Synthetic noun sense sense-1 for exercising review.","exampleSentence":"The test record contains fixture-multiple."},
    "unavailable":["ipa","meaningVi","cefrLevel"],
    "provenance":{"definitionEn":{
      "provider":"SYNTHETIC","dataset":"vocastep-authored-fixtures-v1",
      "sourceRef":"fixture:sense-1:definitionEn","fetchedAt":"2026-10-21T00:00:00.000Z",
      "rights":{"verification":"APPROVED","display":true,"persist":true,"redistribute":true,"commercial":false,"attribution":"SYNTHETIC_TEST_ONLY"},
      "kind":"provider_evidence","evidence":"SYNTHETIC_TEST_ONLY: authored fixture; not real dictionary/CEFR evidence"
    }}
  }],
  "expiresAt":"2026-10-28T00:00:00.000Z", "decisions":[],
  "comparison":{"topic":{},"entry":{},"senseIds":["sense_demo"],"targetHash":"<current hash>"}
}
```

Ví dụ provenance rút gọn còn definitionEn để dễ đọc; runtime có provenance riêng cho **mọi field có value**. Không có value => có trong unavailable, không có provenance. Unknown CEFR không phải core enum mới; UI render `UNKNOWN` khi values.cefrLevel absent. kind là lowercase `provider_evidence | manual_review | heuristic_unverified`. Fixture CEFR luôn ghi rõ synthetic; không phải bằng chứng CEFR thật. Heuristic không được ACCEPT; muốn áp dụng cần EDIT mức + manual evidence + confirmCefr. Level phải match tất cả topic gắn với sense; không sửa topic để ép khớp.

```json
{
  "key":"a983b22a-cf49-4bdd-b936-f93e2b455726",
  "expectedRevision":2,"expectedTargetHash":"<hash từ lookup>",
  "action":"EDIT","candidateId":"sense-2","senseId":"sense_demo",
  "fields":["definitionEn","ipa"],"overwriteFields":[],
  "edits":[{"field":"ipa","value":"/test/","evidence":"Admin-authored synthetic pronunciation literal"}],
  "confirmSourceRights":true
}
```

DecisionResult: `{suggestionId,status:"ACCEPTED"|"REJECTED",revision,entryId,senseId:string|null,appliedFields:Field[],mode:"SYNTHETIC_TEST_ONLY"}`. Đây là review status, không phải Entry/Sense status. Domain giữ DRAFT, publishedAt không đổi. Reject gửi action REJECT, fields [], overwriteFields [], bỏ candidateId/edits. Decision ledger giữ per-field source/evidence/rights + valueHash + reviewerId/reviewedAt; value thật nằm trong core, không duplicate toàn bộ entry.

### Concurrency, idempotency, trạng thái và lỗi

Lookup key unique theo owner; canonical request hash bỏ ảnh hưởng thứ tự object keys. Replay cùng payload trả cùng proposal, không fetch lần nữa. Key khác payload → 409 IDEMPOTENCY_CONFLICT. FETCHING dưới 30s → 409 ACTION_RUNNING; interrupted reservation quá 30s được đánh FAILED khi replay, không tự gọi lại. Tạo lookup mới bằng key mới nếu muốn retry upstream. Provider chạy ngoài transaction; actor ACTIVE ADMIN được kiểm lại trước persist.

Mỗi suggestion có revision integer. Apply so expectedRevision và snapshot SHA256 của topic/entry/toàn bộ senses/associations/dependent topics (có updatedAt), rồi kiểm lại trong Serializable transaction. Mọi field đang có giá trị và thực sự thay đổi cần được liệt kê trong overwriteFields. Snapshot stale → TARGET_CHANGED, không dùng confirm overwrite để vượt snapshot. Decision receipt unique suggestion/key, replay kiểm trước terminal/revision/hash và trả result cũ; payload đổi cùng key → conflict. Hai key tranh nhau: một apply, key còn lại conflict. Audit lỗi rollback cả core + marker synthetic + review + receipt.

Lifecycle persisted: FETCHING → CANDIDATES_AVAILABLE / NO_MATCH / FAILED → ACCEPTED / REJECTED. review_pending và needs_correction là trạng thái hiển thị: CANDIDATES_AVAILABLE luôn NEEDS_REVIEW; lỗi validation giữ proposal để sửa, không tạo enum chỉ cho UI. not_requested = target.latestSuggestion null. Không auto chọn/merge sense.

Error envelope `{success:false,message,error:{code,details:[{field,codes,messages}]},requestId}`. Guard errors: 401 UNAUTHORIZED, 403 FORBIDDEN; owner/target invalid 404 NOT_FOUND; strict DTO/business field errors 400 VALIDATION_ERROR. Domain safe codes:

| HTTP | Codes |
|---|---|
| 503 | ENRICHMENT_DISABLED; provider failure codes trong persisted FAILED gồm PROVIDER_TIMEOUT, PROVIDER_UNAVAILABLE |
| 403 | PROVIDER_NOT_APPROVED (trước reserve/call, không persist payload) |
| 409 | ACTION_RUNNING, TARGET_CHANGED, REVISION_CONFLICT, IDEMPOTENCY_CONFLICT, OVERWRITE_CONFIRMATION_REQUIRED, DRAFT_REQUIRED, SUGGESTION_EXPIRED, SUGGESTION_TERMINAL |
| 422 | RIGHTS_UNVERIFIED, PROVIDER_MALFORMED (lookup lưu failureCode, không lưu text) |
| 429 | PROVIDER_RATE_LIMIT, QUOTA_EXCEEDED (lookup lưu FAILED, failureCode; HTTP lookup 200 với status FAILED) |

Lỗi xảy ra **trong provider runner** trả proposal HTTP 200/status FAILED/failureCode, candidates []; lỗi gate/auth/DTO/decision trả HTTP error. Không chỉ kiểm HTTP200 để hiển thị success. Không lộ raw upstream messages/credentials.

## Feature flags, local DB và fixture cases

Backend `ENRICHMENT_ENABLED=false`, `ENRICHMENT_SYNTHETIC_ENABLED=false` mặc định; cả hai phải chính xác chuỗi `true`, NODE_ENV test/development, DATABASE_URL loopback và pathname `vocastep_learning_engine_test_<12 lowercase hex>`. Mode production luôn OFF. Không có real-provider enable flag. Local shared `vocastep_dev` bị chặn. Không thay .env thật; chạy isolated DB workflow trong báo cáo.

Fixture lookup headword lấy từ DB (không nhận headword tự do từ client): `fixture-multiple` → 3 senses/2 POS; `fixture-no-match` → NO_MATCH; `fixture-down`, `fixture-rate-limit`, `fixture-malformed`, `fixture-timeout` → FAILED có mã an toàn. `fixture-pre_a1`/`fixture-a1`/.../`fixture-c2` → evidence synthetic khớp sense. Headword khác → một candidate tự dựng, VI/IPA/CEFR unavailable. Không định nghĩa từ điển thật. Không external network transport trong adapter.

Runner: 2 concurrent, không queue, 20 lookups/minute và 100 attempts/UTC day **mỗi process**, tối đa 3 attempts, timeout <=1s/attempt, backoff 25/50ms. Cancellation khi HTTP disconnect hoặc deadline; adapter bỏ qua abort giữ slot cho đến khi settle, không nhân các call bị bỏ rơi. Không Redis/quota phân tán vì mode chỉ offline không chi phí. TTL review 7 ngày; GET quá hạn ẩn và lazy-prune candidates, không có scheduled purge worker. Review receipts/provenance retained để audit. Quyền fixture tự viết không có expiry; không áp retention này cho provider thật chưa duyệt.

Entry nhận bất kỳ synthetic apply có `syntheticOnly=true`, DTO thường không cho reset. PublicationService thêm blocker `syntheticContent`; không sửa thứ tự/cách tính năm hoạt động hay các gate hiện có. Lookup/reject không đặt marker. Không tự publish/unpublish/approve/readiness. Muốn thử UI dùng database test disposable, không dùng content thật.

## CONTRACT_DELTA — handoff cho Gemini

Đã đọc frontend đang viết song song ở `admin-enrichment-api.ts` / `admin-enrichment-contracts.ts` ngày 2026-10-21; **không sửa chúng**. Các path `/admin/vocabulary/enrichment/*` và shape flat candidate trong adapter đó không phải API backend đã implement.

| Frontend hiện tại | Backend thật / chuyển adapter |
|---|---|
| GET lookup với headword, entryId? và thiếu topicId | POST `/admin/enrichments/lookup`, target.topicId + entryId bắt buộc, body.key UUID; headword lấy server |
| candidate.candidateId + flat nullable fields | candidate.id; field ở candidate.values; thiếu field render unavailable/null ở view model |
| provenance chung, uppercase evidence/confidence | provenance theo field, lowercase kind; không có confidence số/enum do server không đoán confidence |
| result chỉ candidates, không persisted ID/revision/hash | giữ suggestion.id/revision/targetHash để GET/review/decide; reload từ server |
| POST apply selectedFields booleans/appliedValues | POST `/:id/decide`, fields là array; sửa field thành edits có evidence; overwriteFields + confirmSourceRights/confirmCefr |
| apply/reject riêng, Idempotency-Key header tùy chọn | một decide accept/edit/reject + atomic apply; key UUID v4 trong JSON body bắt buộc |
| exampleTranslationVi được chọn | ngoài scope Stage4 v1; loại khỏi selection, không gửi để tránh400 |
| API lỗi 404/503 → fixture/PATCH fallback, reject success local | **phải bỏ fallback ghi PATCH và success giả**. Khi backend OFF/unavailable, hiển thị unavailable; chỉ mock mode tách biệt không ghi DB. PATCH bypass không có Stage4 ledger/provenance/concurrency/synthetic marker, không được coi là integration |
| NEXT_PUBLIC_ENABLE_STAGE4_ENRICHMENT | chỉ bật UI; backend còn cần 2 flag + isolated DB. UI flag không cấp quyền provider/bypass backend |

Frontend real integration/browser E2E chưa được kiểm thử trong phần backend này. HTTP + DB tests thật của backend không phải browser integration. Gemini cần ghép adapter/decoders/form revision/evidence/overwrite controls trước khi có thể xác nhận UI → backend → DB. Không có yêu cầu chờ 03E.

Nếu association target bị gỡ sau lookup, GET proposal vẫn trả history và `comparison:null`; không được dùng proposal đó để apply vào sense khác. Khi core/association thay đổi, cần lookup mới từ target hợp lệ.
