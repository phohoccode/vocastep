# Prompt 02B — Bulk Import API Contract Proposal

Implementation note (Prompt 03A): [BULK_IMPORT_API.md](./BULK_IMPORT_API.md)
defines the implemented text MVP and differences from this unapproved proposal:
synchronous durable actions, decisions at commit and self-authored sources only.
Workers/media jobs and remaining routes below are still proposed.

Ngày: **2026-10-20**. Baseline: `main`, HEAD `235127a`.
**Toàn bộ route, DTO, job state và model mới trong tài liệu là PROPOSED; chưa có
runtime implementation.** Source hiện hữu vẫn là chuẩn cho Admin/media/Learning.
Đọc cùng [source/license policy](./CONTENT_IMPORT_SOURCE_AND_LICENSE_POLICY.md),
[audit 1B](./BACKEND_CONTENT_IMPORT_AUDIT.md),
[Admin API](./ADMIN_CONTENT_API.md) và [media storage](./MEDIA_STORAGE.md).

## 1. Hiện trạng và quyết định thiết kế

Backend NestJS/Prisma/MySQL có `/api/v1`, strict DTO validation, Admin CRUD,
publication rules và upload intent → signed PUT → verify/seal/finalize DRAFT.
Chưa thấy importer, provider enrichment/TTS, durable job, queue hoặc progress API.
Không có căn cứ coi seed local là importer hoặc media SDK là integration R2 đã
nghiệm thu. Không thay đổi stack/dependencies trong giai đoạn thiết kế.

Đề xuất refine ý tưởng trong audit 1B: giữ resource `/admin/content-imports`, thêm
preview sync không lưu và tách riêng `/admin/media-generation/jobs`. Các tên
`/admin/bulk-import/parse` trước đó chỉ là ý tưởng. Quyết định response/status dưới
đây là proposal mới để review, không sửa contract endpoint đã tồn tại.

| Vấn đề                          | Lựa chọn PROPOSED                                                                                                        | Lý do / giới hạn                                                                             |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Client-only preview hay staging | Client có thể parse để phản hồi nhanh; server validate là authoritative. Persist batch/rows/revision khi Admin lưu batch | Client-only mất tiến trình sau refresh, không đủ retry/audit/cost control                    |
| Sync hay job                    | Preview nhỏ sync, không provider; validate lại persisted batch và commit bằng durable DB-backed worker; polling          | Không giả định Redis/queue/SSE/WebSocket đã có. Worker process/lease/outbox là công việc mới |
| Thứ tự                          | Text validate/preview → quyết định row → commit DRAFT → media job riêng → review/attach → publish/readiness              | Media có phí không chạy do upload file, preview hay retry text                               |
| Duplicate                       | REVIEW mặc định; explicit REUSE hoặc SKIP; không overwrite                                                               | Published/shared records, edited draft và homograph cần bảo vệ                               |
| Quyền                           | ADMIN current DB identity; job owner scope MVP                                                                           | TEACHER chưa có bulk scope an toàn được yêu cầu                                              |
| Consistency                     | Short transaction theo row, persisted stage/result mapping; provider ngoài transaction                                   | Tránh giữ SQL locks khi network chậm; partial failure có thể tiếp tục                        |
| Approval                        | Records mới DRAFT, không auto approve/publish                                                                            | Import SUCCEEDED không chứng minh media/learning-ready                                       |

## 2. Quy ước chung, giới hạn và DTO PROPOSED

### 2.1. Auth và envelope

Mọi route mới có prefix `/api/v1`, role **ADMIN**, `AuthEnabledGuard` +
`AccessTokenGuard` + `AdminGuard` + `AuthOriginGuard`. Write cần Origin bằng
WEB_ORIGIN và không có cross-site Fetch Metadata. Không nhận actorId, role,
reviewer, approved/status/publishedAt, storage key hoặc score từ client.
Job thuộc người khác trả 404; không mặc định mọi Admin được takeover. Target
record vẫn kiểm tra status/ownership domain rules trong service. Worker kiểm tra
current ACTIVE ADMIN trước stage ghi/có phí, dừng nếu bị thu hồi quyền.

Kế thừa source `configureApp`, `SuccessResponse`, `ResponsePayload`,
`ApiExceptionFilter`: success `{success:true,message,data,meta?}`; errors
`{success:false,message,error:{code,details:[{field,codes,messages}]},requestId}`.
Controller tương lai trả domain data để interceptor wrap một lần. Không thêm
rowNumber vào `error.details` hiện hữu; rich diagnostics nằm trong `data.rows`.
PROPOSED domain error code cần mapping/filter/Swagger tests mới, không mặc định
exception hiện tại đã xuất được mọi code đề xuất.

### 2.2. Limits PROPOSED, chưa benchmark

| Boundary           | Đề xuất                                                                                                         | Cơ sở / yêu cầu triển khai                                                                                                                                |
| ------------------ | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Raw UTF-8 CSV/JSON | Tối đa 2 MiB, 1.000 data rows, 24 columns; không archive/XLSX/XML                                               | Bounded parsing/staging; không suy 1.000 rows đều được attach vào một topic                                                                               |
| HTTP JSON          | Tối đa 4 MiB serialized body; raw source vẫn ≤2 MiB                                                             | Có JSON escaping overhead; vượt một trong hai trả 413. `main.ts` chưa custom parser limit; phải cấu hình **route scoped**, không tăng global vô điều kiện |
| Preview sync       | Cùng cap, timeout mục tiêu ≤5 giây trong benchmark                                                              | Nếu không đạt thì hạ cap hoặc chuyển preview async qua ADR trước release                                                                                  |
| Field              | Headword/meaningVi ≤255; IPA ≤120; POS ≤60; definition/examples ≤500; topic slug/title/description ≤120/160/500 | Theo schema/Admin DTO hiện tại; trim/NFC cho lookup không được cắt dữ liệu để vừa cột                                                                     |
| Staging metadata   | URL ≤2.048; creator/attribution ≤2.000; ≤8 provenance records/row                                               | Giới hạn mới cần schema review; không silently truncate attribution về MediaAsset.attribution(500)                                                        |
| Topic              | Một batch nhắm một topic; selected final associations cộng existing ≤100                                        | Giữ `AdminService.attach` cap. CSV >100 vẫn có thể preview, chỉ commit subset hợp lệ; quá cap chặn commit                                                 |
| Pagination         | page 1-based, default 1; limit default 20, max 50                                                               | Reuse `PaginationDto` conventions; không trả 1.000 rows trong status response                                                                             |
| Scheduling         | 2 active text batches và 1 active media job/actor; worker concurrency ban đầu 2 toàn deployment                 | Đề xuất hard cap bền vững, không phải giới hạn đang hoạt động                                                                                             |
| API rate           | Preview/create/commit/retry 5/phút/actor; polling 30/phút/actor, backoff 2→10 giây                              | Cần shared enforcement đa process; provider limiter riêng; benchmark trước production                                                                     |

CSV UTF-8 BOM được chấp nhận; header allowlist, quote/newline chuẩn, duplicate
headers/invalid encoding/oversized cell/depth đều lỗi. `rowNumber` là **1-based data
record**, không tính header; quoted multiline không làm tăng rowNumber. `sourceLine`
optional là physical line để hỗ trợ UI. JSON rows dùng array index+1. `clientRowId`
1–64 ký tự `[A-Za-z0-9_-]`, unique/batch; CSV thiếu thì server cấp theo ordinal.
Row ID là opaque server ID, không dùng ordinal làm khóa idempotency xuyên revision.
Không chạy formula/macro; export lỗi sau này phải chống CSV formula injection.

### 2.3. Dữ liệu đầu vào PROPOSED

`ImportInputV1` dùng đúng **một** dạng, reject unknown properties:

```ts
// PROPOSED documentation types; không phải runtime DTO.
type ImportInputV1 =
  { format: 'CSV'; csv: string } | { format: 'JSON'; rows: ImportRowV1[] };

type ImportRowV1 = {
  clientRowId?: string;
  headword: string;
  meaningVi?: string;
  cefrLevel?: 'PRE_A1' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
  ipa?: string;
  partOfSpeech?: string;
  definitionEn?: string;
  exampleSentence?: string;
  exampleTranslationVi?: string;
  provenance?: ProvenanceClaimV1[];
};

type ProvenanceClaimV1 = {
  fields: string[]; // allowlist field paths, max 8
  provider: string;
  externalId?: string;
  sourceUrl?: string;
  creator?: string;
  licenseId?: string;
  licenseVersion?: string;
  licenseUrl?: string;
  attribution?: string;
  retrievedAt?: string; // ISO UTC
  evidenceRef?: string; // server-known authorized evidence ID
};

type ImportTargetV1 =
  | { topicId: string }
  | {
      newTopic: {
        slug: string;
        title: string;
        description: string;
        cefrLevel: NonNullable<ImportRowV1['cefrLevel']>;
      };
    };
```

`newTopic.cefrLevel` bắt buộc và non-null khi validate DTO thực thi. CSV chỉ chứa
tám trường nội dung từ headword đến exampleTranslationVi và optional clientRowId;
provenance mặc định của file dùng `sourceDeclaration` ngoài CSV. Không cho JSON
nhúng trong CSV cells. Row provenance JSON override phải explicit theo field,
không được tự nâng trạng thái VERIFIED. Không nhận binary/media URL để fetch qua
text input. License/CEFR thiếu được staging NEEDS_REVIEW, không tạo core placeholder.

`sourceDeclaration` bắt buộc khi tạo batch: `{kind:'SELF_AUTHORED'|'LICENSED',
provider, evidenceRef?, attribution?}`. SELF_AUTHORED là assertion của Admin cần
review, không thể biến dữ liệu copy từ provider thành self-owned. LICENSED cần
evidenceRef được server xác minh trước khi lưu copyrighted payload; nếu chưa rõ
quyền staging, reject trước persistence. Kiểm tra preview transient cũng phải có
quyền sử dụng nội dung; preview không gọi provider hoặc log raw text.

`RowDecisionV1`: `{action:'CREATE'|'REUSE'|'SKIP', entryId?,senseId?,reason?}`.
REUSE phải có senseId/entryId cùng entry, đúng CEFR/meaning được Admin xác nhận.
CREATE cho phép entryId đã tồn tại để thêm sense, nhưng không nhận senseId hoặc ID
của record mới; trường hợp entry mới bỏ entryId. SKIP có reason ≤255. Không có
UPDATE/OVERWRITE. Decision CREATE/REUSE có `confirmedFields` (allowlist field paths)
và `confirmSourceRights:true`, `confirmCefr:true`; đây là human assertions được
ghi reviewer/time từ current identity server-side, không nhận reviewerId. Sửa
field/source/CEFR liên quan sẽ hủy confirmation đó và yêu cầu xác nhận lại.
Các ID opaque tuân validator ID hiện hành khi triển khai, không nhận đường dẫn.

## 3. Route catalogue PROPOSED

Tất cả dưới `/api/v1`, ADMIN và limits mục 2; các action có side effect yêu cầu
`Idempotency-Key` UUID và expectedRevision khi áp dụng. Replay cùng key/hash trả
cùng resource/status HTTP gốc; không enqueue lại. Key khác payload trả 409.
Preview transient không cần Idempotency-Key, không lưu key/result hoặc audit raw
payload; vẫn áp auth/origin/rate limit và request correlation.

| Method/path **PROPOSED**                            | Request DTO                                                                                     | Response data / HTTP                                                                                                                                              | Lỗi riêng dự kiến                                                                         |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| POST `/admin/content-imports/preview`               | `PreviewImportDto`: schemaVersion=1, input, target, sourceDeclaration, duplicatePolicy='REVIEW' | 200 `PreviewV1`: inputHash, policyVersion, counts, rows ≤50 đầu, truncated, warnings; không persist/job/provider. Có row invalid vẫn 200; malformed transport 400 | 400/413/415/429, rights staging chưa rõ 422                                               |
| POST `/admin/content-imports`                       | `CreateImportDto`: cùng preview, không nhận preview làm nguồn tin cậy                           | 202 `{batchId,status:'VALIDATING',revision:1,phase:'VALIDATE',statusUrl}`; persist input hợp lệ về quyền, schedule validation không provider                      | 409 key/payload mismatch hoặc duplicate active action, 413/422/429/503                    |
| GET `/admin/content-imports/:batchId`               | ID                                                                                              | 200 `BatchViewV1` mục 5; không raw source hoặc full rows                                                                                                          | 404 foreign/missing, 401/403/503                                                          |
| GET `/admin/content-imports/:batchId/rows`          | page/limit, status?, stage?, severity?                                                          | 200 `data:RowViewV1[]`, `meta:{page,limit,total,totalPages}`                                                                                                      | 400 query, 404                                                                            |
| PATCH `/admin/content-imports/:batchId/rows/:rowId` | `PatchImportRowDto`: expectedRevision, changes allowlisted nội dung/provenance, decision?       | 202 `{batchId,revision,status:'VALIDATING'}`; cập nhật staging, revalidate, invalidate preview hash; không ghi core                                               | 409 stale/running/frozen, 404, 400/422                                                    |
| POST `/admin/content-imports/:batchId/validate`     | `{expectedRevision}`                                                                            | 202 `{batchId,revision,status:'VALIDATING'}`; revalidate DB/policy, không provider; invalidate hash cũ                                                            | 409 active/stale/frozen, 404                                                              |
| POST `/admin/content-imports/:batchId/commit`       | `CommitImportDto`: expectedRevision, previewHash, selectedRowIds (1–100 unique)                 | 202 `{batchId,revision,status:'QUEUED',phase:'COMMIT'}`; freeze selection, unselected → SKIPPED, schedule text-only                                               | 409 PREVIEW_STALE/ROW_CONFLICT/TOPIC_NOT_DRAFT, 422 ROW_NOT_READY/TOPIC_CAPACITY_EXCEEDED |
| POST `/admin/content-imports/:batchId/retry`        | `{expectedRevision, rowIds}` ≤100 unique                                                        | 202 `{batchId,status:'QUEUED',scheduledRowIds,skippedCompletedRowIds}`; chỉ retry FAILED retryable của commit, immutable input/selection                          | 409 INVALID_JOB_STATE, 422 ROW_NOT_RETRYABLE/RETRY_EXHAUSTED                              |
| POST `/admin/content-imports/:batchId/cancel`       | `{expectedRevision}`                                                                            | 202 `{batchId,status:'CANCEL_REQUESTED'}`; cooperative cancel; terminal cancelled replay dùng cùng key                                                            | 409 terminal không cancellable, 404                                                       |
| POST `/admin/media-generation/jobs`                 | `CreateMediaJobDto` mục 6                                                                       | 202 `{jobId,status:'QUEUED',revision:1,statusUrl}`; độc lập text batch                                                                                            | 409 terms/quote stale, 422 invalid target/provider/budget, 429/503                        |
| GET `/admin/media-generation/jobs/:jobId`           | ID                                                                                              | 200 `MediaJobViewV1`: status/phase/revision/counters/usage/errors summary/allowedActions                                                                          | 404 foreign/missing                                                                       |
| GET `/admin/media-generation/jobs/:jobId/items`     | page/limit, status?, kind?                                                                      | 200 `data:MediaItemViewV1[]` + pagination; audio/image candidates và provenance mục 6                                                                             | 400/404                                                                                   |
| POST `/admin/media-generation/jobs/:jobId/retry`    | expectedRevision, itemIds ≤100                                                                  | 202 scheduledItemIds/skippedCompletedItemIds/status; chỉ transient failed, còn budget                                                                             | 409 stale, 422 RIGHTS_UNVERIFIED/OUTCOME_UNKNOWN/BUDGET_EXCEEDED/RETRY_EXHAUSTED          |
| POST `/admin/media-generation/jobs/:jobId/cancel`   | expectedRevision                                                                                | 202 CANCEL_REQUESTED; giữ successful/finalized results                                                                                                            | 409/404                                                                                   |
| GET `/admin/topics/:id/import-readiness`            | ID                                                                                              | 200 `{publication:{ready,issues},learning:{ready,issues},checkedAt,contentRevision}`; non-mutating shared-rule evaluation                                         | 404/409 inconsistent snapshot                                                             |

Readiness route cuối **chưa tồn tại**. Với draft, learning.ready=false và có
TOPIC_NOT_PUBLISHED; có thể trả additional projectedIssues nhưng không gọi nó là
actual ready. Không tạo session/attempt để đo readiness. Sau publish phải evaluate
lại `contentSnapshot` với configuration hiện tại. Không thay gate bằng checklist
chỉ kiểm đủ năm ảnh/audio.

Expected common errors: 400 malformed/unknown field, 401 unauthenticated,
403 wrong current role/origin, 404 hidden foreign resource, 409 revision/conflict,
413 body/raw/row boundary, 415 transport, 422 semantic/policy/budget, 429 quota,
503 unavailable. Create được persisted rồi không trả một lỗi có thể khiến client
tạo duplicate; outbox/replay phải trả lại batch ID khi admission đã thành công.

## 4. Preview, duplicate, commit và retry

### 4.1. Duplicate policy

Server lookup dùng `canonicalHeadword`: trim + NFC + lowercase, giữ spelling hiển
thị. MySQL unique collation `utf8mb4_unicode_ci` có thể va chạm dấu/case; không
dùng JS equality thay DB uniqueness. Recheck lúc commit và xử lý unique conflict.

| Trường hợp                                            | Mặc định REVIEW / quyết định hợp lệ                                                                   |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Headword chưa có, meaning/level/rights đủ             | READY; CREATE tạo entry/sense mới DRAFT                                                               |
| Entry tồn tại, nghĩa mới                              | NEEDS_REVIEW; explicit chọn entry và CREATE sense mới, không sửa IPA/audio/status entry               |
| Sense tuple hiện có                                   | NEEDS_REVIEW; REUSE sense sau kiểm tra meaning/level/entry, hoặc SKIP; không nhân đôi                 |
| Homograph/POS/IPA khác nhưng normalizedHeadword trùng | AMBIGUOUS_SENSE; không tự merge/fuzzy match; owner xử lý ngoài import nếu schema không biểu diễn được |
| Duplicate trong file                                  | DUPLICATE_IN_FILE, chỉ một row đại diện được CREATE; row khác explicit SKIP/REUSE sau revalidation    |
| Topic slug có sẵn                                     | Không biến newTopic thành update; chọn topicId DRAFT rõ ràng hoặc đổi slug                            |
| Association đã có                                     | REUSED/ALREADY_ATTACHED no-op sau xác nhận; không đổi displayOrder/note                               |
| Published/archived/shared record cần sửa              | Không sửa, không tự unpublish/restore; dùng editorial flow riêng                                      |

Commit selected rows phải READY, source/CEFR đã được biên tập viên xác nhận tại
staging, target DRAFT và capacity phù hợp. Auto match chỉ là candidate. Preview
hash bao gồm canonical input, decisions, policyVersion, target/reference versions;
không giữ lock sau preview. Nếu DB thay đổi, chặn 409 hoặc row conflict, không
silent merge. Commit là quyết định nhập bản nháp, không quyết định xuất bản.

Duplicate-in-file xét tuple canonical entry + CEFR + meaning, không chỉ headword.
Nhiều nghĩa hợp lệ của cùng headword có thể chung một entry mới qua batch-local
mapping được khóa/unique tại commit. IPA/POS mâu thuẫn vẫn cần review; không tạo
hai entry hoặc âm thầm chọn một pronunciation. Sense source identity chưa có
trong schema, vì vậy tuple match chỉ gợi ý, không khẳng định đồng nghĩa.

### 4.2. Durability và transaction

Persist batch/revision/rows, stable IDs, source references, decisions, result IDs,
stage ledger và audit. Worker claim bằng lease/heartbeat/fencing version; outbox
ghi cùng transaction enqueue. At-least-once delivery; DB effects được chống lặp
bằng unique `(batchId,rowId,revision,stage,variant)` và kết quả persisted.
Không cam kết provider exactly-once khi họ không hỗ trợ.

`revision` dùng optimistic concurrency cho staging/actions; khi commit, worker
đóng băng `executionRevision` của selection. Retry và status/lease updates giữ
executionRevision này trong stage key, không lấy revision mới để tạo effect mới.
Media tương tự: mỗi item có immutable input/profile hash và executionRevision;
selection mới có execution riêng nhưng không chạy lại stage đã thành công của
item khác dù job revision tăng. Unique result mappings vẫn là lớp bảo vệ cuối.

Target newTopic được tạo DRAFT một lần trong job transaction riêng, lưu topicId
trước row processing. Nếu không row nào thành công, topic trống vẫn DRAFT và báo
rõ; không tự xóa. Mỗi row transaction gồm conflict recheck, entry/sense/membership,
mapping kết quả và audit. Display order cấp dưới concurrency với unique constraint
và retry contention hữu hạn; tổng association không vượt cap. Tái sử dụng rules
qua service/UoW seam, không gọi nhiều AdminService methods có transaction riêng rồi
coi cả row atomic. Không gọi network trong SQL transaction.

Idempotency action key scope `(actorId,operation,resourceId,key)` + request hash;
giữ tối thiểu cùng retention của batch, không xóa key trước kết quả tương ứng.
Input hash là cảnh báo trùng file, không globally unique chặn intentional import.
Mỗi stage có mapping core IDs/intent requestId trước external side effect.
Crash sau commit hoặc mất response → replay result; không tạo entry/topic/asset mới.

Retry chỉ rows/items FAILED retryable; thành công, reused, skipped không chạy lại.
Sửa input sau freeze cần **batch mới**, không biến retry thành update published
data. Auto retry transient 429/5xx/network tối đa 3 attempts tổng/stage, exponential
backoff+jitter, tôn trọng Retry-After và deadline đề xuất 15 phút/job. Hết deadline
hoặc attempts thì cần action có budget/attempt allowance mới được review; retry
endpoint không tự reset attempts. Validation/license/CEFR ambiguity không auto retry.
Timeout TTS không rõ đã tính phí → OUTCOME_UNKNOWN, pause item chờ đối soát;
không gọi trả phí lần nữa trừ khi có bằng chứng an toàn hoặc quyết định chi phí mới.

Cancel ngăn stage mới; đang transaction thì hoàn tất atomic và giữ kết quả.
Không rollback content đã commit, refund phí hay delete finalized/shared media.
Exact unfinalized intent cleanup dùng ownership/scope hiện có; orphan retention
và finalized deletion là policy riêng. Không blanket prefix delete.

## 5. Trạng thái và response PROPOSED

Batch: RECEIVED → VALIDATING → NEEDS_REVIEW hoặc PREVIEW_READY → QUEUED → RUNNING
→ SUCCEEDED / PARTIAL_FAILED / FAILED. Editable ở NEEDS_REVIEW/PREVIEW_READY;
patch tăng revision → VALIDATING; validate lại cùng input vẫn thay preview token.
CANCEL_REQUESTED → CANCELLED từ trạng thái chưa terminal; crash recovery dùng lease,
không tự đổi failed thành succeeded. Retry PARTIAL_FAILED/FAILED → QUEUED nếu đủ điều kiện.
Các trạng thái này không phải TopicStatus/ContentStatus/MediaStatus.

Rows: PENDING_VALIDATION / INVALID / NEEDS_REVIEW / READY / SKIPPED / QUEUED /
RUNNING / RETRY_WAIT / COMMITTED_DRAFT / REUSED / FAILED / CANCELLED. Mỗi row đúng
một status; counts cộng bằng totalRows. Phase/stage riêng VALIDATE/COMMIT; media
không trộn vào text counters. SUCCEEDED khi mọi selected row COMMITTED_DRAFT/REUSED;
PARTIAL_FAILED khi có success và failure; FAILED khi selected không có success và
có failure. Unselected SKIPPED không giả thành committed; cancelled giữ counts
success trước đó. Chưa chọn row thì không được SUCCEEDED.

Ví dụ **PROPOSED** GET batch sau partial commit (ID giả, không dữ liệu người dùng):

```json
{
  "success": true,
  "message": "Đã đọc trạng thái import",
  "data": {
    "batchId": "example-batch-id",
    "status": "PARTIAL_FAILED",
    "phase": "COMMIT",
    "revision": 3,
    "previewHash": "example-preview-hash",
    "policyVersion": "import-v1",
    "counts": {
      "totalRows": 3,
      "COMMITTED_DRAFT": 1,
      "FAILED": 1,
      "SKIPPED": 1
    },
    "progress": { "selectedRows": 2, "settledRows": 2 },
    "topicId": "example-topic-id",
    "mediaStatus": "NOT_REQUESTED",
    "allowedActions": ["RETRY"],
    "updatedAt": "2026-10-20T00:00:00.000Z"
  }
}
```

`BatchViewV1` luôn có ID/status/phase/revision/policyVersion/counts/progress/
allowedActions/createdAt/updatedAt; previewHash và topicId nullable trước sẵn sàng.
Counts không nêu trong ví dụ được hiểu là 0. `settledRows` là selected rows đã
success/fail/cancel, không phải phần trăm thành công; không tăng % giả khi retry.

`RowViewV1`: `{id,clientRowId,rowNumber,sourceLine?,revision,status,candidate,
decision,diagnostics,result?}`. Candidate chỉ allowlisted fields, provenance và
duplicate candidates được scope; result `{entryId,senseId,topicId,associationCreated}`.
`DiagnosticV1`: `{field,code,message,severity:'ERROR'|'WARNING',stage,retryable,
requestId?}`; row identity ở RowView. Không trả raw provider body, SQL hay signed URL.

```json
{
  "id": "example-row-id",
  "clientRowId": "row_2",
  "rowNumber": 2,
  "revision": 3,
  "status": "NEEDS_REVIEW",
  "candidate": {
    "headword": "example",
    "meaningVi": "nghĩa do biên tập viên xác nhận"
  },
  "decision": null,
  "diagnostics": [
    {
      "field": "cefrLevel",
      "code": "CEFR_UNCERTAIN",
      "message": "Hãy xác nhận cấp độ của nghĩa này trước khi nhập.",
      "severity": "ERROR",
      "stage": "VALIDATE",
      "retryable": false
    }
  ]
}
```

Stable codes PROPOSED: DUPLICATE_IN_FILE, AMBIGUOUS_SENSE, CEFR_UNCERTAIN,
RIGHTS_UNVERIFIED, PREVIEW_STALE, ROW_CONFLICT, TOPIC_CAPACITY_EXCEEDED,
PROVIDER_RATE_LIMITED, PROVIDER_UNAVAILABLE, MEDIA_VERIFY_FAILED, BUDGET_EXCEEDED,
OUTCOME_UNKNOWN, RETRY_EXHAUSTED. Message cho người dùng có thể bản địa hóa;
client điều khiển theo code/allowedActions, không parse message. Field path dùng
`rows.1.cefrLevel` ở transport validation (0-based array path), rowNumber vẫn 2.

Ví dụ transport validation theo envelope hiện hữu, HTTP 400:

```json
{
  "success": false,
  "message": "Request validation failed",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": [
      {
        "field": "rows.1.cefrLevel",
        "codes": ["isEnum"],
        "messages": ["Chọn một cấp độ CEFR được hỗ trợ."]
      }
    ]
  },
  "requestId": "example-request-id"
}
```

## 6. Media job riêng và provenance/license response PROPOSED

`CreateMediaJobDto`:

```json
{
  "schemaVersion": 1,
  "sourceBatchId": "example-batch-id",
  "rowIds": ["example-committed-row-id"],
  "mode": "AUDIO_TTS",
  "provider": "GOOGLE_CLOUD_TTS",
  "termsReviewId": "example-approved-terms-review-id",
  "voiceProfileId": "example-approved-server-profile-id",
  "maxBillableCharacters": 1000,
  "maxCostMicros": 1000000,
  "currency": "USD"
}
```

PROPOSED union: AUDIO_TTS cần server-approved voiceProfileId (locale/accent/model/
voice/rate/encoding, không raw SSML từ client); IMAGE_SEARCH dùng provider
WIKIMEDIA_COMMONS/OPENVERSE và `maxProviderRequests` thay maxBillableCharacters;
AUDIO_REFERENCE chỉ bật khi license contract của dictionary đã xác nhận và
dùng provider reference ID. Không mặc định provider nào được bật. Số cost trong
ví dụ là **budget do Admin đặt**, không báo giá hay allowance đã xác minh.
`rowIds` 1–100, chỉ successful/reused row cùng owned batch; dữ liệu entry/sense
được resolve/revalidate server-side, không lấy headword/audio input tùy ý từ UI.
IMAGE_SEARCH trả metadata suggestions, không tải/rehost ngay.

Admission xác minh terms, rights, profile, remaining budget và reserve worst-case
usage theo bảng giá versioned server-side; nếu không thể bounded quote, trả 422
ESTIMATE_UNAVAILABLE. `MediaJobViewV1` gồm estimate/reserved/actual/unknownOutcome
theo calls/characters/bytes/cost/currency/pricingVersion; counters theo items, không
đếm một suggestion là asset APPROVED. Không tin client maxCostMicros như giá thực.

Media job QUEUED → RUNNING → SUCCEEDED/PARTIAL_FAILED/FAILED; cancel/retry như mục 4. Item stage: SEARCH hoặc SYNTHESIZE → VERIFY → STORE → REVIEW_PENDING;
IMAGE_SEARCH kết thúc SUGGESTIONS_READY sau SEARCH, **không** đi STORE tự động.
Terminal item statuses: SUGGESTIONS_READY / DRAFT_READY / FAILED / CANCELLED;
transient thêm QUEUED/RUNNING/RETRY_WAIT, unknown outcome FAILED với retryable=false.
SUCCEEDED nghĩa requested work hoàn tất, không phải editorial approval.

`MediaItemViewV1` trả `{itemId,rowId,kind,status,stage,attempts,usage,
diagnostics,assetId?,suggestions:MediaSuggestionV1[]}`; max 5 suggestions/item,
không raw provider result. Ví dụ suggestion **PROPOSED**:

```json
{
  "suggestionId": "example-suggestion-id",
  "kind": "IMAGE",
  "provider": "WIKIMEDIA_COMMONS",
  "providerAssetId": "example-provider-file-id",
  "sourceUrl": "https://example.org/source-page",
  "creator": "Tác giả cần được xác minh",
  "license": { "id": "UNKNOWN", "version": null, "url": null },
  "attribution": null,
  "retrievedAt": "2026-10-20T00:00:00.000Z",
  "rightsReview": "NEEDS_REVIEW",
  "allowedActions": ["REJECT"]
}
```

URL/ID/creator trong ví dụ là placeholder schema, không asset thực có license.
Audio suggestion thêm locale/accent, voiceProfile/version, generatedAt, inputHash,
assetId khi DRAFT_READY và rights/contract evidence; không trả storage credentials,
pending key, provider token hay signed URL bền vững. DRAFT audio preview lấy qua
existing private preview route sau finalize.

Để chọn ảnh candidate hoặc licensed reference, bổ sung hai route **PROPOSED**:

| Method/path                                                        | DTO / kết quả / giới hạn                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| POST `/admin/media-generation/jobs/:jobId/items/:itemId/selection` | ADMIN owner, Idempotency-Key; `{expectedRevision,suggestionId,rightsEvidenceRef,attribution,altText?}`. 202 `{itemId,status:'QUEUED',stage:'VERIFY'}`; selection là quyết định rehost riêng, terms/bytes/budget/rights được recheck. Chỉ từ SUGGESTIONS_READY, không auto replace media hiện hữu; 404/409/422/429. |
| GET `/admin/media-generation/jobs/:jobId/items/:itemId`            | ADMIN owner; 200 MediaItemViewV1 cập nhật; 404 foreign. Selection tăng job revision, job trở lại QUEUED/RUNNING; chỉ selected item chạy, không search/TTS lại.                                                                                                                                                     |

TTS bytes và selected source bytes đi qua cùng MediaService lifecycle: persist
requestId/intent trước PUT, bounded download/verification, signed PUT headers,
conditional seal, finalize idempotent thành DRAFT. Worker cần orchestration seam
server-side mới để reuse ownership/audit; không lưu access token Admin hay gọi
guarded endpoint bằng secret giả. Không tự ghi storageKey/provider để bypass verify.
Nếu finalize mất response, replay cùng intent lấy cùng asset, không synthesize lại.
Không tự attach/replace pronunciationAudio của entry shared.

### Reuse route hiện hữu, không phải PROPOSED

| Existing route (đều thêm `/api/v1`)                                         | Vai trò trong flow                                                                                              |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| GET `/admin/media-uploads/limits`; POST `/admin/media-uploads/intents`      | Lấy configured limits, manual upload ticket; requestId UUID, MIME/size/hash và metadata theo Media DTO hiện hữu |
| POST `/admin/media-uploads/intents/:id/finalize` / `cancel`                 | Finalize 200 DRAFT idempotent; cancel 204 chỉ owned unfinalized intent                                          |
| GET `/admin/media-uploads/:id/preview`                                      | ADMIN preview signed GET 60 giây, no-store; không giữ URL trong provenance/log                                  |
| POST `/admin/media-assets/:id/approve` / `reject`                           | Explicit human review; approve body `{}`, reject có reason; không importer tự gọi                               |
| PATCH `/admin/vocabulary-entries/:id`, PATCH `/admin/vocabulary-senses/:id` | Attach audio/image qua rules hiện tại; không sửa phụ thuộc published mà chưa unpublish                          |
| POST `/admin/topics/:id/publish` / `unpublish`                              | PublicationService gate; publish riêng sau human review, không commit import tự gọi                             |

MediaStatus thật chỉ DRAFT/APPROVED/ARCHIVED; reject dùng ARCHIVED+reason. Không dùng
PENDING/REJECTED giả làm enum Prisma. Approval là assertion của Admin về metadata/
quyền, không tự chứng minh copyright. Approved managed asset có thể public trước
topic publish; muốn khác phải có thay đổi sản phẩm/security riêng.

## 7. Ma trận năm activity và learning readiness thực tế

Nguồn: `learning.engine.ts:ContentItem,contentSnapshot,generateQuestions,
readPrompt,normalizeAnswer`; `LearningService`; `PublicationService.topicIssues`.

| Activity theo thứ tự cố định | Prompt bắt buộc hiện tại                          | Không cần trong prompt / optional import fields                      | Private answer do server sinh                            |
| ---------------------------- | ------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------- |
| AUDIO_TO_WORD                | audio.url, options[{id,word}]                     | Không image/context/IPA; definition/examples/POS optional            | Opaque option ID thuộc attempt, matching one-to-one      |
| WORD_TO_IMAGE                | word, options[{id,image:{url,altText}}]           | Không audio/example; IPA/definition optional                         | Opaque image option ID, không nhận correct flag          |
| AUDIO_TO_IMAGE               | audio.url, options[{id,image:{url,altText}}]      | Không headword/meaning/example trong prompt                          | Opaque option ID, không lộ audio-image pairing trong URL |
| FILL_IN                      | image{url,altText}, mask, answerMode='WHOLE_WORD' | Không example/context sentence/audio/options; chưa phải sentence-gap | Cả headword/phrase; trim+lowercase                       |
| DICTATION                    | audio.url                                         | Không word/image/options/example                                     | Cả headword/phrase; trim+lowercase                       |

Import required để tạo core: headword, meaningVi, CEFR của sense, target đúng
level; provenance/human confirmation là gate importer mới đề xuất. IPA, definition,
POS, exampleSentence/exampleTranslationVi không bắt buộc bởi Learning hiện tại.
Không có acceptedAlternatives; không tự bỏ punctuation, gộp internal spaces hoặc
NFC trong scoring. Mask FILL_IN che toàn bộ chữ/số, giữ khoảng trắng/dấu câu;
không tạo context exercise mới từ example.

Learning gate chung cho **cả năm activity**:

1. Topic PUBLISHED, publishedAt hợp lệ không ở tương lai; publication issues rỗng;
   entry và sense PUBLISHED. Publication min 5 distinct senses, cùng CEFR,
   metadata đầy đủ, đúng loại image/audio được APPROVED với reviewer/time;
   source/attribution/license, image alt và audio locale/accent bắt buộc.
2. Theo order, chọn tối đa 20 distinct normalized headwords, image URLs, audio
   URLs; sau dedupe còn ít nhất 5. Thiếu một image/audio có thể chặn tạo toàn bộ
   session dù activity hiện tại chỉ cần một loại. Không placeholder/skip activity.
3. URL qua `safeGameUrl`: managed asset đúng configured gateway/verified scope/key/
   hash/bytes/MIME; URL ngoài phải opaque, không answer material. Filename stems
   và 8-character prefixes độc lập; cùng parent theo media kind, không per-answer
   directory làm lộ pairing. Publication gate không chạy hết các kiểm tra này.
4. Game alt labels trung tính để không lộ đáp án; alt editorial vẫn cần ý nghĩa và
   review. Chỉ đưa expected answer/key vào server persistence, không question payload.

Vì vậy phải báo riêng **text committed**, **media reviewed**, **publish-ready**,
**learning-ready**; không gộp thành một cờ success. Readiness chỉ là snapshot lúc
kiểm tra, không cam kết URL/provider sẽ luôn available về sau.

## 8. Security, abuse và cost checklist triển khai

- DTO whitelist, UTF-8/row/depth/field/body limits trước parse sâu và trước provider
  call; không file path traversal, ZIP bomb, HTML thô hoặc CSV executable export.
- ADMIN/current identity/origin + owner checks trên mỗi route/action; revoked user
  làm worker dừng. Audit batch/row/action/revision/result IDs/counts; không raw file,
  full student data, token, cookie, key, signed URL hoặc raw provider error.
- Provider allowlist/approved terms và HTTPS source; SSRF defenses kiểm DNS và
  redirect từng hop, chặn private/link-local/metadata; enforce bytes/time, MIME/magic/
  decoder/dimension/duration. Signed URL là capability tạm thời, không share/log.
- Giới hạn hiện có: media upload mặc định 5 MiB ảnh/25 MiB audio; ceiling cấu hình
  10/50 MiB; PNG/JPEG/WebP/MP3/WAV/Ogg; signed PUT mặc định 300 giây (60–900);
  10 outstanding intent/actor, create 10/phút/IP, media khác 30/phút/IP. Đây là
  source defaults, **không đọc .env để khẳng định live config**. Job limiter phải
  bổ sung quota dùng chung và không bypass MediaService bằng worker.
- Reserve calls/characters/bytes/cost trước scheduling; provider retry và SDK retry
  đều tính vào cap. Reuse artifact chỉ khi hash+parameters+source rights tương
  thích; không dedupe global làm mất attribution/quyền riêng của nguồn khác.
- Pending orphan exact-key cleanup, finalized/shared asset retention và license
  takedown như policy kèm theo. Không delete existing assets để retry import.
- UI sau này reuse component/tokens theo UI_RESOURCES/UI_DESIGN_SYSTEM; hiển thị
  preview/row errors/empty/loading/retry states, costs và human review rõ ràng.
  Không cần thiết kế lại UI hoặc thêm package cho proposal này.

## 9. Backlog Giai đoạn 3 và dependencies

Mỗi task nhỏ phải có review riêng. Đây là acceptance/tests **chưa chạy**, không
phải mô tả việc đã triển khai.

| ID / ưu tiên | Phạm vi / phụ thuộc                                                                                | Acceptance criteria và tests đề xuất                                                                                                                                                                 |
| ------------ | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0-1         | Chốt policy/API ADR và owner decisions trong source/license policy                                 | Duyệt source declaration/retention/duplicate/scope/limits; chưa có quyền provider thì feature flag tắt. Review cross-check hợp đồng và DTO matrix                                                    |
| P0-2         | Provenance + staging/job/idempotency schema; sau P0-1                                              | Prisma migration MySQL reviewed, legacy UNKNOWN, unique/FK/index/result mapping; migration checks + isolated DB constraints/rollback tests, không db push                                            |
| P0-3         | Parser + server validation/preview; sau P0-1, persistence sau P0-2                                 | CSV/JSON malformed/BOM/quoted newline/duplicate headers/oversize/unknown fields; row numbering stable, caps benchmark; HTTP 400/413/415 envelope; không provider calls                               |
| P0-4         | Duplicate/revision preview, ADMIN/origin/owner API; sau P0-2/3                                     | Tests collation collision, homograph, published protection, foreign job404, teacher403, revoked Admin, stale preview409; không auto overwrite                                                        |
| P0-5         | Durable text worker/outbox/commit/retry/cancel; sau P0-4                                           | Per-row atomic audit/mapping; concurrent double commit, restart/lease expiry/fencing, lost response, capacity/order collision; retry chỉ failed; new records DRAFT; zero media/provider side effects |
| P0-6         | Text-only Admin integration và readiness reporting; sau P0-5                                       | Refresh giữ trạng thái; row decision/errors accessible; distinguish imported/publish/learning; reuse unit/HTTP coverage và test DB riêng đã cho phép. Không dùng fake để tuyên bố live DB/R2         |
| P1-1         | Provider policy registry + usage reservation/ledger/SSRF adapter; sau P0-2/5 và owner terms/budget | Quota shared đa worker, hard budget under concurrency, sanitize errors, 429/backoff/deadline, hostile URL/redirect/DNS tests; defaults disabled                                                      |
| P1-2         | Google TTS media job; sau P1-1 + voice/terms approval                                              | Audio đúng locale/voice, uncertain paid timeout không blind retry, artifact reuse không mất rights; bounded verify/finalize DRAFT, không auto approve/attach; mocked tests phân biệt live evidence   |
| P1-3         | Commons/Openverse suggestions + explicit selection; sau P1-1 + attribution policy                  | Metadata/provenance/HTML sanitization, missing/conflicting license block; selection reserve budget, fetch allowlist; DRAFT only, proper credits; không scrape catalog                                |
| P1-4         | Authorized real provider/R2/browser verification, scope riêng; sau P1-2/3                          | Chỉ fixture không nhạy cảm, budget có giới hạn; real upload/private preview/public gate/cancel/idempotency; ghi request origin/status, không log signed secrets; live learning nếu có yêu cầu riêng  |
| P2-1         | Licensed dictionary enrichment/audio; sau contract có quyền staging/cache/rehost                   | Per-field/sense provenance, matching ambiguity/manual review, contract expiry/takedown, provider payload contract tests; không nhập đại trà free-plan                                                |
| P2-2         | Pronunciation variants, licensed CEFR evidence, accepted answers nếu product yêu cầu               | ADR/schema/API riêng, không phá existing five-activity/scoring; migration và regression tests cho homograph/phrase/history                                                                           |
| P2-3         | Retention cleanup, approved cross-job reuse, observability; sau dữ liệu usage thực                 | Dry-run inventory/dependency audit, không xóa shared/finalized sai; budget reconciliation, retry/orphan metrics; cân nhắc queue/SSE chỉ khi benchmark chứng minh cần                                 |

Bước triển khai được khuyến nghị tiếp theo: **P0-1 → P0-2/3 → P0-4/5**, text-only
trước. Không bắt đầu provider integration, migration hay runtime từ Prompt 02B.

## 10. Evidence map và kiểm chứng lượt thiết kế

| Hạng mục                      | File/symbol/test cụ thể (apps/api trừ khi ghi docs)                                                                                                                                            | Mức bằng chứng                                                                                            |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Version/validation/envelope   | `src/config/configure-app.ts:configureApp`; `src/main.ts:bootstrap`; `src/common/http/api-response.ts`, `api-exception.filter.ts`                                                              | **Verified — source**. JSON limit importer chưa triển khai                                                |
| ADMIN/origin/current identity | `src/auth/auth.guards.ts`; `src/auth/auth.service.ts:authenticate`; `src/admin/admin.guard.ts`; `test/admin.e2e-spec.ts`                                                                       | **Verified — source/test definitions**, chưa thử phiên thật                                               |
| CRUD/duplicate/publication    | `src/admin/admin.controller.ts`, `admin.dto.ts`, `AdminService.canonicalHeadword/attach/publish/approve`, `AdminRepository/AdminUnitOfWork`, `PublicationService.topicIssues/mediaIssues`      | **Verified — source**; atomic importer chưa có                                                            |
| Database                      | `prisma/schema.prisma`; content foundation/editorial/media migrations trong audit 1B                                                                                                           | **Verified — schema/SQL**; applied migrations/real DB **Unknown**                                         |
| Upload/R2 adapter             | `src/media/media.controller.ts`, `media.dto.ts`, `MediaService`, `storage.provider.ts`; `media.service.spec.ts`, `storage.provider.spec.ts`, `test/media.e2e-spec.ts`, `test/media.db-spec.ts` | **Verified — code/test definitions**. Fake provider/offline tests không chứng minh R2/IAM/CORS live       |
| Activity/readiness            | `src/learning/learning.engine.ts:contentSnapshot,generateQuestions,safeGameUrl,normalizeAnswer`; `learning.service.ts`; `learning.engine.spec.ts`, `publication.service.spec.ts`               | **Verified — source**, PUBLISHED khác learning-ready                                                      |
| Bulk/job/provider runtime     | Backend file inventory, schema, app module/manifest; audit 1B                                                                                                                                  | **Not found**. Mọi route/DTO mới ở đây **PROPOSED**                                                       |
| Provider rights/quota         | Official URLs và dates ở source/license policy                                                                                                                                                 | **Verified docs** hoặc **Partially verified** cho Cambridge; license từng asset/account terms **Unknown** |
| 108 tests/5 suites PASS       | `docs/BACKEND_CONTENT_IMPORT_AUDIT.md` mục 11                                                                                                                                                  | **Historical** từ 1B, không chạy lại Prompt 02B                                                           |

Phạm vi kiểm chứng Prompt 02B: đọc attachment UTF-8, git status/diff/index,
source/schema/docs/manifests bằng PowerShell/rg, tra tài liệu web chính thức;
chỉ kiểm formatting/link/whitespace/scope của hai file mới. Không chạy unit/E2E,
lint/build/`pnpm validate`, DB/R2/browser test hoặc provider data API.

Lệnh kiểm tra tài liệu (kết quả được xác nhận trong completion report):

```powershell
pnpm exec prettier --ignore-path NUL --write docs/CONTENT_IMPORT_SOURCE_AND_LICENSE_POLICY.md docs/BULK_IMPORT_API_CONTRACT_PROPOSAL.md
pnpm exec prettier --ignore-path NUL --check docs/CONTENT_IMPORT_SOURCE_AND_LICENSE_POLICY.md docs/BULK_IMPORT_API_CONTRACT_PROPOSAL.md
git diff --check
git diff --cached --stat
git status --short --branch
```

Kết quả đã chạy trong Prompt 02B: Prettier write/check hai file **PASS (exit 0)**;
`git diff --check` **PASS**, index diff rỗng. Kiểm tra PowerShell riêng hai file
untracked: không trailing whitespace/BOM, kết thúc một newline, code fences cân
bằng và mọi local link đều tồn tại. Audit 1B giữ nguyên SHA-256 dưới đây; Git chỉ
có ba file docs untracked (một file audit có từ trước, hai file proposal mới).
Không có thay đổi tracked/index. Không có build/test/lint result mới để báo PASS.

`docs/` bị `.prettierignore` bỏ qua nên chỉ override cho hai đường dẫn này.
File mới untracked không nằm trong `git diff --check`; cần kiểm whitespace riêng
và kiểm local links, không stage để tạo diff. Bảo toàn audit 1B untracked đã có
(SHA-256 `7CCAD2A74105B963FB318E94529241805F2863AE7AB86FD7CEF5851AE8EC128F`).
Không thay code/schema/migration/dependencies/env/CI/deployment; không commit/push.
