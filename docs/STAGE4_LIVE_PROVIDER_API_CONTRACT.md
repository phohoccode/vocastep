# Stage 4 live providers — API contract

## 05C-A: lookup without a Topic (additive)

Existing POST `/api/v1/admin/enrichments/lookup` and GET `/admin/enrichments/target`
accept target `entryId` + optional `senseId`, without `topicId`. POST `topicId:null`
also means no topic; empty/malformed strings remain400, valid-shaped missing ID404.
No raw headword field: the selected DB entry supplies authoritative spelling.
Published entry/sense may be looked up without unpublishing.

Topicless POST is transient/read-only: no suggestion/audit/domain writes,
`id:null,revision:null,expiresAt:null,lookupOnly:true,requiresTopicForApply:true,
applyAllowed:false,transient:true,refreshRequiresLookup:true`. Candidate shape,
provider gates, failure outcomes and response envelope remain the same. Comparison
has `topic:null`; GET target returns latestSuggestion:null. No durable key receipt
is created, so an explicit repeated transient request can call provider again;
do not treat it as a paid-call replay. A key already used by a durable lookup
cannot be repurposed without topic (409 IDEMPOTENCY_CONFLICT).

Non-null topic retains the existing durable/idempotent proposal and decide flow
below, including DRAFT/membership/CEFR/provenance/license/publication checks. To
apply, explicitly choose a valid linked topic and obtain a durable proposal through
the same POST; transient candidate/ID cannot be applied. No schema migration,
default topic, auto-link, auto-unpublish or parallel endpoint. Full contract/error
mapping and measured tests: [05C-A report](./ENRICHMENT_TOPIC_DECOUPLING_BACKEND_05C_A_REPORT.md).
The04C baseline sections below describe the retained topic-scoped branch.

Preflight 2026-10-21: `main`, HEAD `b7530893cd6860ac01d6d0d2b05e0da8439a73bc`, worktree clean. Mở rộng module enrichment 04A đã có; không đổi frontend/Stage3/Prisma schema, không chờ03E.

| Capability hiện tại | Mapping đã xác minh trước code | Thay đổi 04C-A |
|---|---|---|
| Capabilities | GET /api/v1/admin/enrichments/capabilities | trạng thái config/lookup/apply riêng cho từng provider |
| Lookup target | POST /api/v1/admin/enrichments/lookup, key UUID + target + provider | chấp nhận HTTP provider thật; không persist text khi lookup-only |
| Review | GET /api/v1/admin/enrichments/:id | ledger metadata; transient text không tồn tại sau refresh |
| Decide/apply | POST /api/v1/admin/enrichments/:id/decide | check license lại server-side; không dùng EDIT để lách lookup-only |
| Target/core | Topic/Entry/Sense qua TopicVocabulary, snapshot hash + revision | giữ nguyên membership/concurrency/DRAFT/publication checks |
| ENV | ConfigModule validateEnvironment → ConfigService | reuse ENRICHMENT_ENABLED/SYNTHETIC_ENABLED; thêm validated backend-only config |

Người dùng xác nhận trong lượt này: **chỉ test HTTP giả lập, chưa xác nhận quyền live**. Không thực hiện live smoke hoặc tự đặt approval thật. Adapter là HTTP thật; test thay `DictionaryFetch`, không thay mapping/service/review/Prisma.

## Auth, ENV và compatibility

Giữ guards04A: AuthEnabled + AccessToken (current ACTIVE DB identity) + Admin + AuthOrigin. Write cần Origin=WEB_ORIGIN, chặn cross-site. Proposal owner khác404. Envelope một lớp `{success:true,message:"Request completed successfully",data:...}`; lỗi `{success:false,message,error:{code,details:[]},requestId}`. DTO strict whitelist, không nhận URL/endpoint/approval/keys từ client. Target={topicId,entryId,senseId?}, headword lấy DB.

Reuse ENRICHMENT_ENABLED, không tạo alias VOCAB_ENRICHMENT_ENABLED. General operations chỉ development/test + MySQL loopback. Synthetic vẫn cần ENRICHMENT_SYNTHETIC_ENABLED + schema isolated04A. Live cần cờ riêng + credentials + operator approval, không fallback. Input provider nhận uppercase legacy hoặc lowercase; ledger/lookup provider normalize uppercase. MW/EVP chưa tích hợp vẫn PROVIDER_NOT_APPROVED. Manual là chế độ tự biên soạn, không gọi từ điển.

## GET /api/v1/admin/enrichments/capabilities

ADMIN read-only, kể cả OFF, không probe upstream. Data:

```ts
type ProviderCapability = {
  id:'synthetic'|'free_dictionary'|'oxford'|'cambridge'|'manual';
  legacyId:string; name:string; mode:'synthetic'|'live'|'manual';
  configured:boolean; lookupAllowed:boolean; applyAllowed:boolean;
  reasonCode:string; requiredEnvVarNames:string[]; // chỉ tên, không values
  licenseStatus:'SYNTHETIC_TEST_ONLY'|'INDEPENDENT_AUTHORING_REQUIRED'
    |'APPROVED_FOR_PERSISTENCE'|'LOOKUP_ONLY'|'UNKNOWN';
  approvalSource:'OPERATOR_ATTESTATION'|'NONE';
  lastObservation:null|{reasonCode:string;observedAt:string};
  approved:boolean; reason:string; // legacy: approved = lookupAllowed, không phải quyền apply
};
type Capabilities = {
  enabled:boolean; mode:'SYNTHETIC_TEST_ONLY'|'LIVE_ENABLED';
  defaultProvider:'free_dictionary'|'oxford'|'cambridge';
  fields:Field[]; providers:ProviderCapability[];
  limits:{candidates:8;concurrent:number;attemptsPerLookup:3;
    lookupsPerMinute:number;attemptsPerDay:number;timeoutMs:number;ttlDays:7};
};
```

AVAILABLE là eligibility cấu hình/quyền, không chứng minh key hoặc upstream khỏe; lastObservation là kết quả thử gần nhất. Free configured=true không key. Oxford cần cặp key; Cambridge cần key+code và code được xác minh qua GET /dictionaries trong lookup. Thiếu key→MISSING_CREDENTIALS; thiếu code→NOT_CONFIGURED; chưa bật live→LIVE_LOOKUP_DISABLED; chưa attestation→LICENSE_NOT_APPROVED. Khi tắt outbound, nội dung đã persist hợp lệ vẫn được apply nếu license/persistence scopes còn hiệu lực, không có call mới.

`limits` phản ánh cấu hình live. Synthetic giữ giới hạn04A: 2concurrent, 20lookup/minute, 100attempts/day, timeout1s/attempt; không dùng live timeout8s cho fixture.

## POST /api/v1/admin/enrichments/lookup

Giữ DTO04A (provider explicit, key UUIDv4). Ví dụ sanitized, thay bằng target thật và UUID mới:

```json
{"key":"ba72d110-c13b-4aa3-adf4-3c2b51590fda","target":{"topicId":"topic_demo","entryId":"entry_demo","senseId":"sense_demo"},"provider":"free_dictionary"}
```

HTTP200 SuggestionView giữ id/provider/target/targetHash/revision/status/expired/failureCode/candidates/expiresAt/decisions/comparison, thêm:

```ts
{
  providerId:string; // lowercase
  mode:'SYNTHETIC_TEST_ONLY'|'LIVE'|'MANUAL';
  licenseStatus:ProviderCapability['licenseStatus'];
  applyAllowed:boolean; transient:boolean; refreshRequiresLookup?:boolean;
}
```

Candidate giữ id, providerSenseId, values, provenance[field], unavailable[], review=NEEDS_REVIEW. Mỗi field provenance có provider/dataset/sourceRef entry+sense identifier/fetchedAt/kind/evidence; thêm mode live|synthetic|manual. Rights.verification mở rộng APPROVED (fixture/manual), APPROVED_FOR_LOOKUP, APPROVED_FOR_PERSISTENCE, UNKNOWN. Rights display/persist/redistribute/commercial boolean, attribution string; thêm reviewedBy/reviewedAt/evidenceUrl khi operator attestation. Không lấy approval từ provider response hoặc client.

Free map word, phonetic/phonetics.text, POS, definitions/example; Oxford lexicalEntries→entries→senses/subsenses và IPA notation. Cambridge API dictionaries→search tối đa3entries→getEntry; XML/HTML entryContent thành plain text từ các sense/def nhận diện được. Unsupported markup trả headword-only, không ép cả body thành definition. Không trả raw markup/scrape/audio fetch. Cả ba không suy VI/CEFR; absent=unavailable. Actual licensed Cambridge dataset cần xác minh riêng khi được cấp quyền/key.

### Lookup-only / transient

Lookup approved nhưng persistence chưa approved: POST trả candidate để xem tạm, transient=true, applyAllowed=false, LOOKUP_ONLY, Cache-Control no-store/private. Ledger chỉ lưu IDs/hash/provider/status/error/time/key, **candidates SQL NULL**. Không raw body/text/source snippets trong AuditLog/receipt. GET refresh trả candidates[], vẫn xem metadata/reject được. Replay cùng key trả cùng ID, không fetch lại và không dựng lại transient content; muốn fetch mới cần key mới. UI không ghi transient content vào browser persistence. Không cache server.

Provider failures trong runner: HTTP200/status FAILED/failureCode/candidates[]; no match→NO_MATCH. Gate/auth/DTO failures trước fetch trả HTTP error, không reserve/call. Tối đa3attempts, bounded backoff25/50ms, timeout theo config. Không retry auth/plan/shape/license. Concurrency/quotas process-local; transport tính mỗi request, kể cả Cambridge discovery/search/getEntry; không queue/distributed budget.

## GET target / GET /:id và review/apply

Giữ routes04A, no-store/private. GET không refetch; hết TTL7ngày hoặc mất quyền persist thì ẩn/lazy-prune text. Receipts/provenance là audit, không raw document. Association bị gỡ→comparison=null, không cho apply sang sense khác.

POST `/api/v1/admin/enrichments/:id/decide` giữ key UUIDv4, expectedRevision, expectedTargetHash, action ACCEPT|EDIT|REJECT, candidateId, senseId?, fields[], overwriteFields[], edits[{field,value,evidence}], confirmSourceRights, confirmCefr. **Thêm confirmIndependentAuthoring?:true** cho manual values ngoài synthetic.

- Live apply cần current backend applyAllowed và provenance từng field cho phép persist/redistribute. Thiếu quyền→403 APPLY_NOT_ALLOWED **kể cả EDIT tất cả field hoặc gửi confirmIndependentAuthoring**. Không dùng EDIT để rửa provenance.
- Persistence approval cần lookup approval + persist/distribution/commercial scopes + evidence/reviewer/time từ server config. Đây là operator attestation, không phải code cấp giấy phép; mặc định false, chưa có provider thật approved trong lượt này.
- Để tự biên soạn độc lập: lookup mới provider manual. Blank candidate id manual, values{}, mọi field unavailable, không outbound. Decide EDIT, mọi selected field phải có edit/evidence, confirmIndependentAuthoring=true và confirmSourceRights=true; CEFR cần confirmCefr và match mọi topic của sense. Không copy/biên dịch lại content thiếu quyền rồi gọi là độc lập.

```json
{
  "key":"74ea0cb2-50bf-4d1d-80e6-bcb206c02dda",
  "expectedRevision":2,"expectedTargetHash":"<64 lowercase hex từ proposal>",
  "action":"EDIT","candidateId":"manual","senseId":"sense_demo",
  "fields":["definitionEn"],"overwriteFields":[],
  "edits":[{"field":"definitionEn","value":"An independently authored explanation.","evidence":"Independently authored by the administrator"}],
  "confirmSourceRights":true,"confirmIndependentAuthoring":true
}
```

Manual provenance provider=MANUAL, dataset=admin-independent-authoring, kind=manual_review, không nhận là Oxford/Cambridge. Synthetic vẫn gắn syntheticOnly publication blocker; manual/live không xoá marker cũ. Không auto publish/unpublish/readiness/5activities.

DecisionResult giữ {suggestionId,status,revision,entryId,senseId,appliedFields,mode}; mode mở rộng LIVE/MANUAL. ACCEPTED/REJECTED là review status, core giữ DRAFT. Reject gửi fields[]/overwriteFields[], bỏ candidateId/edits. Ownership, snapshot hash/revision, explicit overwrite, Serializable atomic write+audit+receipt giữ nguyên04A. Same key/payload replay không write mới; key đổi payload409.

## Errors và CONTRACT_DELTA cho Gemini

| Semantics | Runtime code | HTTP gate / runner |
|---|---|---|
| FEATURE_DISABLED | ENRICHMENT_DISABLED | 503 |
| LIVE_LOOKUP_DISABLED | LIVE_LOOKUP_DISABLED | 503 |
| Key/dataset missing | MISSING_CREDENTIALS / NOT_CONFIGURED | 503 |
| Lookup rights unknown | LICENSE_NOT_APPROVED | 403 |
| Unsupported provider/URL | PROVIDER_NOT_APPROVED | 403 |
| ACCESS_DENIED/PLAN_RESTRICTED | PROVIDER_ACCESS_DENIED / PROVIDER_PLAN_RESTRICTED | FAILED trong lookup200 |
| RATE_LIMITED/budget | PROVIDER_RATE_LIMIT / QUOTA_EXCEEDED | FAILED trong lookup200 |
| UPSTREAM_UNAVAILABLE/timeout | PROVIDER_UNAVAILABLE / PROVIDER_TIMEOUT | FAILED trong lookup200 |
| INVALID_PROVIDER_RESPONSE | PROVIDER_MALFORMED | FAILED trong lookup200 |
| Apply blocked | APPLY_NOT_ALLOWED | 403 |
| No match | status NO_MATCH | 200 |
| Validation/concurrency | VALIDATION_ERROR /409codes04A | 400/409 |

Không secrets/env values/raw upstream message trong response/log. UI mở rộng verification enum/mode, dùng provider.id lowercase (legacyuppercase vẫn nhận), **đọc lookupAllowed/applyAllowed riêng**, không dùng approved legacy bật apply. Không fallback synthetic khi chọn real provider/serverOFF/404/503. Transient refresh/replay mất candidate là chủ ý. Manual authoring là proposal riêng, không edit row thiếu license. Gemini sở hữu frontend; backend không sửa frontend. Chưa kết luận browser LIVE E2E.
