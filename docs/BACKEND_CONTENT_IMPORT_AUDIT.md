# Giai đoạn 1B — Audit Backend/API/Database/Media và thiết kế bulk import

Ngày: 2026-10-20, múi giờ Asia/Saigon. Repository: `E:\Project\VocaStep`.
Baseline thực tế: `main...origin/main`, commit `235127a`, worktree và index sạch.
Phạm vi: khảo sát backend và thiết kế ở mức tài liệu; **không triển khai**.
Tệp yêu cầu được đọc từ attachment `64f30140-2156-4225-83e1-4ad28046bc45/pasted-text-1.txt`.

## 1. Tóm tắt điều hành

Backend đã có catalogue CEFR/topic, mô hình từ–nghĩa riêng, Admin CRUD nội dung,
review media, publication gate, upload S3-compatible, private preview và Learning
với năm hoạt động. Có thể tái sử dụng các quy tắc này cho bulk import; không cần
thay stack NestJS/Prisma/MySQL hay viết lại Learning engine.

Chưa tìm thấy bulk CSV/JSON importer, import job/row persistence, dictionary
connector, TTS, tìm ảnh, CEFR inference, worker/progress API hoặc provenance có
cấu trúc. Seed hiện tại chỉ là hai topic DRAFT minh họa, không phải importer.

Rủi ro cần xử lý trước triển khai:

- Gate xuất bản và gate tạo Learning khác nhau: năm sense có thể dùng chung
  headword/audio/image và vẫn qua `PublicationService.topicIssues`, nhưng
  `contentSnapshot` cần ít nhất năm bộ headword/image/audio khác nhau và URL an toàn.
- Audio và IPA ở cấp entry, không ở sense: homograph khác cách đọc chưa được biểu
  diễn đầy đủ. Unique headword và sense chịu collation case/accent-insensitive.
- Media source/license/attribution là thông tin Admin khai báo, không phải chứng
  nhận quyền sử dụng. Không có nguồn dictionary/TTS/image provider được tích hợp.
- Upload dùng kiểm tra header/signature, không decode đầy đủ, không quét malware;
  R2/SQL không có distributed transaction, cần cơ chế khôi phục và retention rõ.
- Không thể kết luận database, bucket, CORS, tài khoản Admin hay nội dung hiện tại
  hoạt động từ việc đọc source. Lượt này không đọc `.env`, không kết nối DB/R2,
  không gọi API thật hay browser.

**Bằng chứng mới:** 5 suite unit liên quan PASS, 108/108 test. Media dùng fake
storage/in-memory repository; SDK signing/mocking không tạo bằng chứng R2 thật.
Không chạy lại `pnpm validate`, build, HTTP suite, DB suite hay smoke/live E2E.
Các PASS/BLOCKED lịch sử trong tài liệu không được coi là kết quả lượt này.

Quy ước trạng thái trong báo cáo:

- **Verified:** xác minh bằng source/schema/migration hoặc test đã chạy; ghi rõ
  loại bằng chứng, không ngụ ý môi trường live.
- **Partially verified:** đã có một phần, hoặc contract có nhưng chưa đủ chứng cứ vận hành.
- **Not found:** không tìm thấy trong phạm vi source đã nêu.
- **Unknown:** cần môi trường, dữ liệu hoặc quyết định ngoài repository.

## 2. Bản đồ backend và nguồn bằng chứng

Các đường dẫn `src/`, `test/`, `prisma/`, `scripts/` dưới đây tương đối với
`apps/api/`, trừ khi ghi rõ. Những tệp trong bảng đã được đọc hoặc tra symbol.

| Phần            | File và symbol chính                                                                                                                                                                                                     | Vai trò / test                                                                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Khởi tạo        | `src/app.module.ts`, `src/config/configure-app.ts:configureApp`                                                                                                                                                          | Module thực, `/api/v1`, CORS và whitelist/forbid validation                                                                                                   |
| Auth/Admin      | `src/auth/auth.guards.ts:AuthEnabledGuard,AccessTokenGuard,AuthOriginGuard,CurrentUser`; `src/admin/admin.guard.ts:AdminGuard`                                                                                           | Identity từ server, ADMIN, Origin cho write; `test/admin.e2e-spec.ts`                                                                                         |
| CEFR/catalogue  | `src/content/cefr.catalog.ts:CEFR_LEVELS`; `content.controller.ts`, `content.dto.ts`, `content.service.ts`, `content.repository.ts`, `content.swagger.ts`                                                                | 7 level tĩnh, public projection; `content.spec.ts`, `test/content.e2e-spec.ts`, `test/content.db-spec.ts`                                                     |
| Editorial       | `src/admin/admin.controller.ts`, `admin.dto.ts`, `admin.service.ts:AdminService,canonicalHeadword`, `admin.repository.ts:AdminRepository,AdminUnitOfWork`, `admin.swagger.ts`, `content-errors.ts`                       | CRUD, unique conflicts, audit, transaction; `test/admin.db-spec.ts`                                                                                           |
| Publishing      | `src/admin/publication.service.ts:PublicationService.mediaIssues,topicIssues`                                                                                                                                            | Metadata gate; `publication.service.spec.ts`                                                                                                                  |
| Upload          | `src/media/media.controller.ts`, `media.dto.ts:UploadIntentDto`, `media.service.ts:MediaService`, `media.repository.ts:PrismaMediaRepository`                                                                            | Intent/finalize/cancel/preview/quota; `media.service.spec.ts`, `test/media.e2e-spec.ts`, `test/media.db-spec.ts`                                              |
| Storage/gateway | `src/media/storage.provider.ts:S3StorageProvider,ownedKey,mediaS3Client`; `public-media.controller.ts`                                                                                                                   | Signed PUT/GET, HEAD/GET/seal/delete; `storage.provider.spec.ts`                                                                                              |
| Config          | `src/config/media-settings.ts:mediaSettings`, `media-url.ts:mediaGatewayBase,mediaGatewayUrl,browserMediaUrl`, `environment.ts`                                                                                          | URL, provider, size/TTL boundaries; các `.spec.ts` tương ứng có trong source                                                                                  |
| R2 tooling      | `src/media/r2-smoke.ts:smokeSettings`; `r2-smoke-environment.ts`; `scripts/media-smoke-r2.ts`, `media-diagnostics.ts`                                                                                                    | Opt-in smoke/metadata diagnostic, không chạy ở audit này                                                                                                      |
| Learning        | `src/learning/learning.engine.ts:contentSnapshot,generateQuestions,readPrompt,safeGameUrl,normalizeAnswer`; `learning.service.ts:LearningService`; `learning.dto.ts`, `learning.controller.ts`, `learning.repository.ts` | Snapshot, prompts, scoring/persistence; `learning.engine.spec.ts`, `test/learning.e2e-spec.ts`, `test/learning.db-spec.ts`, `test/learning-schema.db-spec.ts` |
| Persistence     | `prisma/schema.prisma`; `prisma.config.ts`; `src/config/prisma-command-policy.ts`; `src/prisma/prisma.service.ts`                                                                                                        | MySQL provider, lazy client, UTC, CLI guard                                                                                                                   |
| Seed            | `src/content/content.seed.ts:seedContent`, `scripts/seed-content.ts`                                                                                                                                                     | Local illustrative DRAFT seed; test lặp seed trong `test/content.db-spec.ts`                                                                                  |
| Safe errors     | `src/common/http/api-exception.filter.ts:ApiExceptionFilter`, `validation.exception.ts`, `request-id.middleware.ts`, `src/media/media-error.ts`                                                                          | Envelope, bounded diagnostics, request ID, stable storage codes                                                                                               |

Migration liên quan đã đọc:

- `prisma/migrations/20261018020000_content_foundation/migration.sql`: Topic,
  VocabularyEntry, VocabularySense, TopicVocabulary, MediaAsset, FK/index/collation.
- `20261018030000_editorial_review/migration.sql`: entry status, reviewer/time/reason.
- `20261019000000_learning_engine/migration.sql`: session/attempt/question/answer,
  composite FK và CHECK activity-order/response-number.
- `20261019010000_media_storage/migration.sql`: provider/scope/bytes/hash và intent.

Inventory có chín migration tổng cộng: thêm auth foundation, refresh family,
classroom, assignments và attendance. Không kiểm tra trạng thái applied trong DB.
Không chạy generate, migrate, reset hay seed. CLI guard hiện yêu cầu verified local
runner cho migrate deploy/status; offline schema commands dùng datasource giả
không có credentials. Không suy ra MySQL 8.4 compatibility từ SQL hoặc báo cáo MariaDB.

Tài liệu đối chiếu: README, AGENTS, ARCHITECTURE, TECH_STACK, BACKEND, DATABASE,
ADMIN_CONTENT_API, MEDIA_STORAGE, LEARNING_API, IMPLEMENTATION_PLAN, UI_DESIGN_SYSTEM,
UI_RESOURCES và các phần liên quan của ADMIN_UX_AUDIT. Chúng cung cấp bối cảnh;
source/schema/test quyết định kết luận hiện trạng.

## 3. Bảng kiểm kê hiện trạng

| Hạng mục                                   | Bằng chứng (file, symbol, test)                                             | Trạng thái                                     | Có thể tái sử dụng không     | Khoảng trống/rủi ro                                                             |
| ------------------------------------------ | --------------------------------------------------------------------------- | ---------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------- |
| 7 CEFR target                              | `cefr.catalog.ts:CEFR_LEVELS`, `schema.prisma:CefrLevel`, `content.spec.ts` | Verified — code/unit PASS                      | Có                           | Không phải đánh giá năng lực hay nguồn phân loại sense                          |
| Entry/sense/topic                          | Schema và `AdminService`                                                    | Verified — source                              | Có                           | POS free text, một IPA/audio mỗi entry                                          |
| Catalogue public                           | `ContentController`, `ContentRepository`, `approvedMedia`                   | Verified — source/unit; HTTP chỉ đọc           | Có                           | Không kiểm tra catalogue live hoặc URL availability                             |
| Admin CRUD/auth                            | `AdminController`, `AdminGuard`, `admin.dto.ts`; HTTP specs                 | Verified — source; HTTP chưa chạy lượt này     | Có                           | Chưa kiểm chứng phiên Admin thật                                                |
| Review/publish                             | `PublicationService`, `AdminService.publish/approve/reject`                 | Verified — source/unit PASS                    | Có                           | Review là assertion; published chưa chắc playable                               |
| Unique/transaction/audit                   | Schema, `AdminRepository.transaction`, `AdminUnitOfWork.audit`              | Verified — source/SQL                          | Có                           | Chưa thực thi DB lượt này; không có import idempotency                          |
| Upload/finalize/cancel                     | `MediaService`, `PrismaMediaRepository`; unit lifecycle                     | Verified — code/fake-provider unit PASS        | Có                           | Retention và khôi phục sau crash chưa tự động                                   |
| Private preview/public gateway             | `preview`, `publicDownload`, hai media controllers                          | Verified — source/fake-provider unit PASS      | Có                           | Signed URL đã cấp còn hiệu lực đến expiry; live chưa xác minh                   |
| Adapter S3/R2                              | `S3StorageProvider`, `mediaS3Client`, `storage.provider.spec.ts`            | Partially verified — offline signing/mock PASS | Có                           | IAM, endpoint, actual CORS và conditional PUT live Unknown                      |
| License/provenance                         | `MediaAsset.source,attribution,license`                                     | Partially verified — schema                    | Một phần                     | Thiếu author/source URL riêng, retrievedAt, license evidence, provider asset ID |
| 5 activity                                 | `contentSnapshot`, `generateQuestions`, `readPrompt`                        | Verified — unit PASS                           | Có                           | Không có context-gap/external accepted-answer schema                            |
| Repeat seed                                | `seedContent` và test seed-twice                                            | Partially verified — source/test đọc           | Quy tắc skip/preserve        | Không phải CSV/JSON import; không chạy seed                                     |
| Bulk job/rows/progress                     | Tìm `src/`, `scripts/`, `test/`, schema và manifests                        | Not found                                      | Không có để gọi              | Chưa có parser/durable workflow/retry-row API                                   |
| Dictionary/TTS/image search/CEFR inference | Cùng phạm vi tìm kiếm trên                                                  | Not found                                      | Chỉ tái sử dụng media đầu ra | Chưa có provider/rights/budget được chọn                                        |
| Data/account/bucket thực tế                | Không truy cập trong lượt này                                               | Unknown                                        | Chưa kết luận                | Không biết counts, approvals, migrations applied hay connectivity               |

Tra cứu khả năng thiếu dùng `rg --files` và `rg -n -i` với bulk/importjob/importrow/
starter-v1/TTS/text-to-speech/dictionary/provenance/licenseurl/creator/duration.
Các match duration Learning và AttendanceCreator không phải media processing.
Không tìm thấy queue dependency trong root/API manifests. Kết luận này giới hạn
trong backend hiện tại, không khẳng định về dịch vụ nằm ngoài repository.

## 4. Content API và publishing lifecycle hiện có

### 4.1. Public catalogue

Tất cả endpoint có prefix `/api/v1`; nhóm sau không có auth guard:

| Method/path                            | Input và hành vi hiện có                                                                      |
| -------------------------------------- | --------------------------------------------------------------------------------------------- |
| GET `/cefr-levels`                     | 7 code/label/sortOrder/description tĩnh, không DB                                             |
| GET `/topics`                          | `TopicQueryDto`: level?, search?, page, limit; chỉ PUBLISHED và publishedAt không ở tương lai |
| GET `/topics/:slug`                    | `TopicSlugDto`; unknown/DRAFT/ARCHIVED trả 404                                                |
| GET `/topics/:slug/vocabulary-preview` | Pagination; exact-level PUBLISHED senses, entry không ARCHIVED; không phải payload assessment |

Pagination chung: page mặc định 1, 1–100000; limit mặc định 20, 1–50. Search trim,
tối đa 100 ký tự, escape `%`, `_`, backslash cho literal search. Public topic order:
displayOrder/title/id; preview: displayOrder/senseId. Preview trả senseId, headword,
meaningVi, definitionEn, POS, một example và bản dịch, IPA, level metadata, order/note,
image/audio public projection. Thiếu hoặc media không hợp lệ thành `null`; không bịa
fallback asset. `approvedMedia` kiểm type/status/URL và image alt; không tự fetch,
không tái xác minh license/reviewer như publication gate.

### 4.2. Admin Content Studio contract thực tế

Prefix bảng này: `/api/v1/admin`. Mọi route dùng AuthEnabledGuard → AccessTokenGuard
→ AdminGuard → AuthOriginGuard. Cần ACTIVE ADMIN theo DB identity; role gửi từ
client không có giá trị. Write yêu cầu đúng `WEB_ORIGIN`, từ chối cross-site Fetch
Metadata. Auth tắt: 503; không token: 401; sai role: 403. DTO reject unknown fields,
không cho gửi status/reviewer/actor bằng generic create/patch.

| Method/path                                         | DTO / dữ liệu                                              | Thành công và quy tắc                                |
| --------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------- |
| GET `/topics`                                       | `AdminTopicQueryDto`: status?, level?, search?, page/limit | 200; displayOrder/title/id, vocabularyCount          |
| POST `/topics`                                      | `AdminTopicCreateDto`                                      | 201 DRAFT                                            |
| GET `/topics/:id`                                   | `AdminIdDto`                                               | 200 topic và associations có sense/entry/media       |
| PATCH `/topics/:id`                                 | `AdminTopicPatchDto`                                       | 200, DRAFT; coverMediaId nullable                    |
| POST `/topics/:id/publish`                          | `EmptyActionDto`, `{}`                                     | 200, quality gate và audit atomic                    |
| POST `/topics/:id/unpublish`                        | `{}`                                                       | 200, PUBLISHED → DRAFT, publishedAt=null             |
| POST `/topics/:id/archive`                          | `{}`                                                       | 200, DRAFT → ARCHIVED                                |
| POST `/topics/:topicId/vocabulary`                  | `TopicVocabularyCreateDto`                                 | 201, exact sense cùng level; max 100 associations    |
| PATCH `/topics/:topicId/vocabulary/:associationId`  | `TopicVocabularyPatchDto`                                  | 200, order/note của association thuộc route topic    |
| DELETE `/topics/:topicId/vocabulary/:associationId` | `TopicAssociationParamsDto`                                | 204, chỉ unlink trong DRAFT                          |
| GET `/vocabulary-entries`                           | `AdminEntryQueryDto`: search?, status?, page/limit         | 200, headword/id, sense summaries                    |
| POST `/vocabulary-entries`                          | `AdminEntryCreateDto`                                      | 201 DRAFT; canonical lookup server-derived           |
| GET `/vocabulary-entries/:id`                       | `AdminIdDto`                                               | 200, senses/image/pronunciation                      |
| PATCH `/vocabulary-entries/:id`                     | `AdminEntryPatchDto`                                       | 200; unpublish mọi dependent topic trước             |
| POST `/vocabulary-entries/:id/archive`              | `{}`                                                       | 200; không xóa senses/history                        |
| POST `/vocabulary-entries/:entryId/senses`          | `AdminSenseCreateDto`                                      | 201 DRAFT, entry không ARCHIVED                      |
| PATCH `/vocabulary-senses/:id`                      | `AdminSensePatchDto`                                       | 200; giữ level mọi association, unpublish dependents |
| POST `/vocabulary-senses/:id/archive`               | `{}`                                                       | 200; không hard delete                               |
| GET `/media-assets`                                 | `AdminMediaQueryDto`: type?, status?, page/limit           | 200, createdAt desc/id asc                           |
| POST `/media-assets`                                | `AdminMediaCreateDto`                                      | 201 DRAFT metadata; không tải URL                    |
| PATCH `/media-assets/:id`                           | `AdminMediaPatchDto`                                       | 200, reset DRAFT/review; managed pointer immutable   |
| POST `/media-assets/:id/approve`                    | `{}`                                                       | 200, explicit Admin review                           |
| POST `/media-assets/:id/reject`                     | `MediaRejectDto`: reason 1–500                             | 200 ARCHIVED, block nếu published dependents         |

`associationId` chính là senseId trong composite key, không có surrogate ID.
Không có riêng GET sense, hard-delete content/media, bulk reorder, bulk import,
enrichment hoặc standalone publish entry/sense endpoint trong controller này.

DTO quan trọng (`src/admin/admin.dto.ts`):

- Topic create: slug 1–120, lowercase hyphen pattern; title 1–160; description
  1–500; cefrLevel enum; displayOrder tùy chọn 0–100000. Patch cùng giới hạn và
  optional coverMediaId. Slug trim/lowercase; các text trim trước validation.
- Entry: headword 1–255, IPA tùy chọn ≤120; patch thêm pronunciationAudioId.
  Canonical = trim + NFC + lowercase; không xóa dấu hay gộp internal spaces.
- Sense: meaningVi 1–255 + cefrLevel bắt buộc; definitionEn/exampleSentence/
  exampleTranslationVi ≤500, POS ≤60 optional; patch thêm imageMediaId.
- Association: senseId hợp lệ, displayOrder 0–100000, note ≤255 optional.
- Chỉ ba media attachment IDs cho phép null để disconnect. Optional text không
  nhận null. IDs regex `[A-Za-z0-9_-]{1,30}`.
- Manual media: IMAGE/AUDIO; URL HTTPS ≤2048 không credentials/query/fragment;
  storageKey ≤512, MIME ≤120, alt ≤255, locale ≤20, accent ≤60, source ≤255,
  attribution ≤500, license ≤120 optional lúc tạo DRAFT. Approval bổ sung gate.
  Không cho dùng namespace key managed hoặc thay URL/key/MIME managed qua PATCH.

### 4.3. Trạng thái và transaction

Enum thật trong schema: TopicStatus và ContentStatus = DRAFT/PUBLISHED/ARCHIVED;
MediaStatus = DRAFT/APPROVED/ARCHIVED. **Không có PENDING, REJECTED hoặc review job
enum** cho content. Media bị reject dùng ARCHIVED + rejectionReason.
Upload operational state dùng expiresAt/finalizedAt/cancelledAt, không MediaStatus.

`AdminService.publish`: trong một Serializable transaction, đọc topic và mọi link,
chạy `topicIssues`, promote linked entry/sense PUBLISHED, topic PUBLISHED + UTC
publishedAt và ghi audit. Gate yêu cầu metadata topic; ≥5 distinct same-level
senses; order không âm/không trùng; entry/sense không ARCHIVED; headword/meaning
không blank; mỗi sense có approved IMAGE và entry có approved AUDIO với reviewer/time,
source/attribution/license, MIME/URL; image alt; audio locale/accent hợp lệ. Cover
optional nhưng nếu có phải approved IMAGE. Example/definition/IPA/POS không bắt buộc.
Lỗi quality 400 VALIDATION_ERROR, tối đa 50 details.

Topic PUBLISHED phải unpublish trước sửa/archive; ARCHIVED topic không có restore
route. Entry/sense patch có thể đưa về DRAFT sau khi dependencies được unpublish;
không thay CEFR khi link còn mismatch. Unpublish chỉ đổi topic, **không tự hạ status
entry/sense hay revoke approved media**. Approved media gateway có thể public dù
chưa có topic xuất bản; approval là quyết định public riêng cần Admin hiểu rõ.

Media approve chỉ DRAFT; managed bytes được verify trước transaction. Reject phải
unpublish dependent topics rồi chuyển ARCHIVED; patch về DRAFT và xóa reviewer/time/
reason để duyệt lại. Preview signed URL đã cấp không được thu hồi tức thời qua
status change; hết hiệu lực sau TTL. Archive giữ bytes và history.

`AdminRepository.transaction`: Serializable, maxWait 5s, timeout 10s, tối đa 3 lần
khi P2034; P2002 thành 409 duplicate, hết contention budget thành 409 concurrentChange.
Mutation và AuditLog cùng transaction, audit failure rollback. Không giữ transaction
khi chờ browser/provider. Conflict dependency details tối đa 20 topic refs.

### 4.4. Schema và duplicate/deletion hiện có

| Model                    | Field/constraint/index liên quan                                                                                                                                                                                |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Topic                    | unique slug; cefrLevel; status/publishedAt; optional coverMediaId; indexes `(cefrLevel,status,displayOrder)`, `(status,title,id)`                                                                               |
| VocabularyEntry          | unique normalizedHeadword; headword/status/IPA; một pronunciationAudioId; không universal CEFR                                                                                                                  |
| VocabularySense          | entryId, meaningVi, definitionEn, partOfSpeech, exampleSentence, exampleTranslationVi, cefrLevel/status, imageMediaId; unique `(entryId,cefrLevel,meaningVi)`; indexes `(cefrLevel,status)`, `(entryId,status)` |
| TopicVocabulary          | PK `(topicId,vocabularySenseId)`, unique `(topicId,displayOrder)`, reverse index `(vocabularySenseId,displayOrder)`; note                                                                                       |
| MediaAsset               | type/status, publicUrl/storageKey, MIME/provider/scope/byteSize/SHA-256; metadata/reviewer/time/reason; indexes `(type,status)`, `(reviewedById,reviewedAt)`                                                    |
| MediaUploadIntent        | unique assetId/pendingKey/verifiedKey và `(createdById,requestId)`; owner/expiry index; metadata JSON; timestamps                                                                                               |
| Learning* / AnswerRecord | snapshot/prompt/private answerKey JSON, restricted sense refs; unique attempts/order/ordinal/response, composite question-attempt FK                                                                            |
| AuditLog                 | actor/action/targetType/targetId, allowlisted metadata, UTC; actor/time và target/time indexes                                                                                                                  |

Content migrations dùng utf8mb4_unicode_ci: unique lookup/meaning không chỉ so byte;
case/accent variants có thể collision. Sense uniqueness không có POS/source ID:
không tự merge hai nghĩa chỉ vì cùng bản dịch/level. App không có semantic duplicate
detector. MediaAsset SHA-256/storageKey không có unique dedupe index; intent unique
chỉ bảo vệ cùng request/keys. Không dùng checksum như bằng chứng license bằng nhau.

FK content/topic/entry/sense/history dùng RESTRICT; optional media links và reviewer
dùng SET NULL, update CASCADE. API ưu tiên archive; chỉ association DELETE tồn tại.
CEFR equality, media kind và publish readiness do service kiểm, không cross-table
DB CHECK. Timestamps DateTime(3), Prisma @updatedAt; runtime adapter timezone UTC.

Lưu ý đối chiếu tài liệu: ADMIN_CONTENT_API còn câu lịch sử "No binary
upload/storage provider was added" trong mục gate, trong khi MediaModule đã có
provider/upload thực trong source. LEARNING_API có diễn đạt gateway verify bytes;
source thực chỉ verify hash/signature ở finalize/review, còn gateway GET chỉ bounded
read. DATABASE có một số model định hướng như LearnerSenseProgress không tồn tại
trong schema hiện tại. Không dùng các câu này để suy ra tính năng/kiểm chứng; chưa
sửa các tài liệu lịch sử trong lượt audit này.

## 5. Media/R2 lifecycle: code, test và giới hạn live

### 5.1. Routes và luồng bytes

| Method/path dưới `/api/v1`                       | Quyền / kết quả                                                                  |
| ------------------------------------------------ | -------------------------------------------------------------------------------- |
| GET `/admin/media-uploads/limits`                | ADMIN; 200 configured limits/types                                               |
| POST `/admin/media-uploads/intents`              | ADMIN + Origin; 201 ticket `{id,expiresAt,url,headers}`, no-store                |
| GET `/admin/media-uploads/intents`               | ADMIN; 200 latest 100 own unfinalized intents, kể cả cancelled; không pagination |
| POST `/admin/media-uploads/intents/:id/finalize` | Creating ADMIN + Origin, `{}`; 200 cùng asset khi replay                         |
| POST `/admin/media-uploads/intents/:id/cancel`   | Creating ADMIN + Origin, `{}`; 204, exact-key cleanup; không cancel finalized    |
| GET `/admin/media-uploads/:id/preview`           | Bất kỳ current ADMIN; id ở đây là assetId; 200 signed GET 60s, no-store          |
| GET `/media-assets/:id`                          | Public; approved/reviewed managed bytes hoặc 404; no-store/nosniff/no-referrer   |

1. `UploadIntentDto`: UUIDv4 requestId, type, safe filename ≤120, exact MIME,
   positive byteSize, SHA-256 lowercase 64 hex; source/attribution/license bắt buộc.
   IMAGE thêm nonblank alt; AUDIO thêm locale/accent. Upload create kiểm nonblank
   locale; syntax locale được gate lại ở approval. Không nhận caller URL/key/owner/status.
2. `MediaService.create` kiểm extension/MIME/type/size và filename control chars;
   sinh independent random asset ID 30 hex và pending/verified keys 64 hex.
   Fingerprint storageScope = hash(endpoint,region,bucket). Không mang lexical
   answer vào key. Same actor/requestId + same compared metadata tái sử dụng intent;
   metadata thay đổi hoặc đã finalize trả 409. Filename chỉ là validation hint,
   không được persist/so trong replay equality.
3. Browser PUT bytes trực tiếp qua signed URL, exact returned headers, không gửi
   app bearer/cookie. Signed content-type/length và x-amz-meta-sha256 ràng buộc request;
   server vẫn tính lại checksum, không tin metadata.
4. Finalize kiểm owner/scope/expiry/cancel, HEAD + bounded GET và size/MIME/SHA-256/
   magic bytes. Seal sang verified key bằng conditional PUT `IfNoneMatch:*`, verify
   lại; sau đó transaction compare-and-set intent + create DRAFT MediaAsset + audit.
   SQL failure có thể retry cùng verified object. Replay finalized trả asset hiện có,
   không reset APPROVED/ARCHIVED thành DRAFT.
5. Private preview chỉ ký GET, không tự duyệt. Approval managed gọi assertReviewable
   kiểm bytes trước short editorial transaction, tạo gateway URL từ cấu hình.
6. Public gateway kiểm status/reviewer/time/provider/key/scope rồi bounded read;
   **không recompute SHA/signature mỗi lần GET**. Không redirect bucket; không Range,
   cache/CDN hoặc streaming response, toàn bộ file được buffer. Storage có thể mất
   sau approval: không có distributed transaction để đảm bảo availability mãi mãi.
7. Cancel persist state trước rồi delete hai exact owned keys. Cleanup retry an toàn
   cho unfinalized; race finalizer thua cancellation dọn sealed key. Pending PUT còn
   hiệu lực có thể đến sau cleanup: cần cleanup lại sau expiry. Pending copy còn sau
   successful finalize; cần retention policy. Không có general asset purge/prune job,
   không tự xóa verified prefix hay finalized media.

### 5.2. Config, CORS, retry và metadata

Không đọc file env thật trong audit. Các tên sau xác minh từ code, **giá trị và
trạng thái cấu hình runtime Unknown**:

| Tên biến                                              | Vai trò                                                                   |
| ----------------------------------------------------- | ------------------------------------------------------------------------- |
| MEDIA_STORAGE_PROVIDER                                | disabled hoặc s3; R2 dùng adapter s3, không provider enum riêng           |
| MEDIA_STORAGE_ENDPOINT / REGION / BUCKET              | Backend private S3 endpoint, region và bucket; endpoint luôn HTTPS        |
| MEDIA_STORAGE_ACCESS_KEY_ID / SECRET_ACCESS_KEY       | Server credentials, không browser/public config                           |
| MEDIA_PUBLIC_BASE_URL                                 | API gateway base kết thúc `/api/v1/media-assets`; không bucket public URL |
| MEDIA_UPLOAD_TTL_SECONDS                              | Default 300s, range 60–900s                                               |
| MEDIA_MAX_IMAGE_BYTES / MEDIA_MAX_AUDIO_BYTES         | Default 5 MiB/25 MiB; ceilings 10 MiB/50 MiB                              |
| WEB_ORIGIN                                            | Exact credentialed API CORS và write Origin                               |
| NEXT_PUBLIC_API_BASE_URL                              | Web gọi API; không storage credential/base                                |
| MEDIA_STORAGE_REAL_SMOKE / MEDIA_STORAGE_SMOKE_PREFIX | Opt-in standalone smoke guard, không import/job config                    |

Gateway production/test HTTPS; chỉ development cho HTTP literal loopback và đúng
gateway path. Không credentials/query/fragment; external manual URLs vẫn HTTPS.
MIME upload: image/png, image/jpeg, image/webp; audio/mpeg, audio/wav, audio/ogg,
với extensions png/jpg/jpeg/webp/mp3/wav/ogg tương ứng. Không SVG/HTML/arbitrary file.
Magic-byte recognition không chứng minh decode được, duration, nội dung đúng từ hay
quyền sử dụng. SDK maxAttempts=2, connect 3s/request 15s; provider errors thành safe 503. DB contention retry tối đa 3 executions; không background retry queue hiện hữu.

Media controller limit 30/min/IP, create intent 10/min/IP; DB quota 10 active intents
mỗi actor. In-memory limiter chưa bảo đảm multi-replica/proxy correctness. Admin CRUD
controller không gắn ThrottlerGuard như MediaController; bulk workload cần budget riêng.

API CORS không thiết lập bucket CORS. Browser R2 cần exact web origin, PUT/GET và
Content-Type/x-amz-meta-sha256; không app credentials. Đây là requirement từ
MEDIA_STORAGE.md và signed request code, **không phải xác minh CORS đang cấu hình**.
Không upload, delete hay sửa Cloudflare; không khẳng định live adapter compatibility.

| Metadata                  | Thực tế                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------- |
| Source URL                | Chỉ `source` free text ≤255, có thể chứa URL nhưng không field/URL validator riêng    |
| Author/creator            | Không field riêng; có thể ghi tự do trong attribution; reviewer không phải creator    |
| License/attribution       | Có string fields, không license URL/version/evidence/permissions flags                |
| Provider                  | storageProvider/scope có; không dictionary/image/TTS provider/remoteAssetId           |
| Checksum/size/format      | sha256/byteSize/mimeType có cho managed media; manual metadata có thể null            |
| Duration/dimensions/codec | Không field hoặc extraction pipeline                                                  |
| Processing status         | Upload timestamps và editorial status có; không transcoding/TTS/scan job state        |
| Retrieval/provenance      | Không retrievedAt, input hash, source version, model/voice revision, consent evidence |

### 5.3. Mức bằng chứng

`media.service.spec.ts`: fake storage + memory repository, PASS lượt này; bao phủ
wrong type/size/hash/signature/expiry/scope, retry finalize, concurrency/cancel,
owner/quota, preview và approved delivery. `storage.provider.spec.ts`: offline
signing/mocked SDK, PASS; không gửi R2 thật. `test/media.e2e-spec.ts` dùng fake storage,
`test/media.db-spec.ts` dùng real guarded MariaDB **nhưng fake object storage**;
hai tệp chỉ được đọc, không chạy. `r2-smoke*` có guard cho standalone live smoke,
nhưng không chạy. Báo cáo lịch sử có smoke PASS và browser BLOCKED ở thời điểm khác;
không chuyển chúng thành bằng chứng config/CORS hiện tại.

## 6. Ma trận dữ liệu cho năm hoạt động học

Nguồn authoritative: `learning.engine.ts:ContentItem,GamePrompt,generateQuestions,
contentSnapshot,readPrompt`; `learning.service.ts:attemptView,answers,submit`.
Mỗi question đang làm có `{id,ordinal,prompt,responses}`; không senseId/answerKey/
correctness. Bảng dưới mô tả `prompt`, không public vocabulary-preview.

| Thứ tự / activity | Field bắt buộc trong prompt                          | Optional/không cần                                                                   | Answer và validation                                                         |
| ----------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| 1 AUDIO_TO_WORD   | audio.url; options `[{id,word}]` (5–20)              | Không cần image trong prompt; không example/IPA                                      | response là opaque option ID trong attempt, ≤30; latest choices one-to-one   |
| 2 WORD_TO_IMAGE   | word; options `[{id,image:{url,altText}}]` (5–20)    | Không audio; không example                                                           | Option ID, ≤30, one-to-one; audioReplayCount bị từ chối                      |
| 3 AUDIO_TO_IMAGE  | audio.url; image options với neutral altText         | Không headword/meaning/example trong prompt                                          | Option ID, ≤30, one-to-one                                                   |
| 4 FILL_IN         | image `{url,altText}`, mask, answerMode=`WHOLE_WORD` | Không example/context sentence/audio/options; không phải điền khoảng trống trong câu | Complete headword/phrase ≤255; trim + lowercase; audioReplayCount bị từ chối |
| 5 DICTATION       | audio.url                                            | Không word/image/options/example                                                     | Complete headword/phrase ≤255; trim + lowercase                              |

Toàn bộ session dùng chung gate: topic PUBLISHED, publishedAt không ở tương lai,
PublicationService gate pass, entry/sense PUBLISHED. Theo persisted order, chọn tối
đa 20 distinct normalized headwords, image URLs và audio URLs; dedupe trước, còn
<5 thì 422. Vì cùng snapshot cho cả năm activity, **thiếu audio/image chặn tạo
session ngay cả khi activity hiện tại chỉ cần một loại**. Không skip activity,
không tạo placeholder. Ví dụ/IPA/definition/POS thiếu không chặn, không có trong
ContentItem. Headword/meaning blank bị gate; private expected answer được sinh từ
headword hoặc option mapping, không field answer nhập riêng.

Managed game URLs phải đúng configured gateway + independent 30-hex assetId, verified
key/scope/SHA/positive size/allowlisted MIME/approval metadata; external URL phải
opaque basename extension hợp lệ. Cùng parent theo media kind; filename stems và
prefix 8 ký tự độc lập; URL decode và kiểm lexical answer material. Publish không
chạy hết các kiểm tra này, nên import preview cần phân biệt **publish-ready** và
**learning-ready**; không tự thay gate hiện có trong audit.

Text normalization chỉ trim/lowercase, không fuzzy, không bỏ dấu câu/gộp khoảng
trắng trong câu, không normalize NFC tại scoring. Không có acceptedAlternatives.
FILL_IN mask toàn bộ chữ/số, giữ khoảng trắng/dấu câu; trả lời cả từ/cụm từ.
Image game alt labels trung tính để không lộ đáp án; accessibility chất lượng
nội dung vẫn cần review, không sao chép lexical alt vào prompt.

Answers batch 1–20 distinct question IDs, responseNumber next 1–5; DTO response ≤500
nhưng service áp ≤30/255 theo activity. Thiếu/blank/invalid option trả 400, foreign
question 404, stale/replay counter 409; không overwrite. Thiếu private key/prompt
shape persist thì read guard 409; thiếu response chưa submit được (409). Correctness
được lưu server-side nhưng receipt không lộ; sau submit mới review. First response
tính điểm, retries không nâng first-try score. Activity order cố định server-side.
Content thay đổi/unpublish làm unfinished operations không tiếp tục an toàn;
snapshot/history không được importer sửa ngầm để giữ session chạy.

## 7. Thiết kế đề xuất Bulk Content Import & Media Generation

**Toàn bộ mục 7–9 là thiết kế đề xuất; chưa có module/endpoint/model/migration.**
Không thêm provider, Redis, queue library hay dịch vụ trong giai đoạn audit.

### 7.1. Luồng đề xuất

1. Admin gửi CSV UTF-8 hoặc JSON versioned. Chọn mục tiêu draft topic hoặc new
   topic; một row biểu diễn một sense cùng entry reference, không một universal
   level cho headword. Parse có giới hạn file/row/column/field và validate trước
   mọi external operation. Đề xuất khởi đầu 2 MiB/1000 rows/job, concurrency 2/job
   và quota theo Admin; đây là budget cần chốt, không giới hạn API hiện tại.
2. Preview immutable revision: giữ original row ordinal/clientRowId, canonical
   values, diagnostics field/code/severity/retryable, planned create/reuse/skip/
   needs-decision. Dùng trim/NFC/lowercase đúng canonicalHeadword cho lookup;
   không đổi display spelling/dấu câu và không tự fuzzy merge.
3. Detect duplicate trong file và DB với real collation semantics. Entry reuse khi
   khớp chính xác policy; ambiguous homograph/POS/different meanings cần Admin chọn.
   Không sửa existing published/shared records. Preview có thể gợi ý attach existing
   sense; không tự unpublish hoặc thay content đã được biên tập.
4. Enrichment chỉ từ adapter/provider **sau khi** owner duyệt terms/license và
   budget. Mỗi field candidate gắn source/provider ID, URL đã làm sạch, retrievedAt,
   version/evidence; không tự scrape trang bất kỳ hay mặc định dữ liệu miễn phí.
   Source không có/không được phép: row NEEDS_REVIEW, không fabricate definition/IPA.
5. CEFR proposal ở sense, với evidence, method/version và uncertainty. Có thể thiếu
   cefrLevel trong staging candidate; không tạo core VocabularySense trước khi
   Admin xác nhận required meaning/level. Không ép uncertain sense thành A1 để pass.
6. Audio: Admin chọn licensed reference hoặc TTS được duyệt; chốt voice/locale/
   accent, pronunciation/homograph và quyền reuse. Lưu generation input/version/
   permission evidence. Không sinh lại khi retry nếu artifact đã verified.
7. Image: search metadata/candidate preview ở nguồn được phép; kiểm quyền download,
   transform, redistribute và attribution trước tải/rehost. Chưa đủ quyền thì dừng
   candidate ở NEEDS_REVIEW; không hotlink/đẩy R2 để né điều kiện license.
8. Media đủ quyền đi qua cùng intent/hash/MIME/size/verify/finalize DRAFT lifecycle.
   Manual Admin upload tái sử dụng API sẵn có. Worker cần service orchestration
   riêng để giữ identity/ownership/idempotency; không dùng cookie/JWT Admin lưu lâu,
   không gán storageProvider/key thủ công. Không thay đổi guard API sẵn có.
9. Sau preview/enrichment và row decisions, Admin commit selected valid rows.
   Revalidate policy/DB conflicts trong short transaction; tạo core entry/sense/
   association và attach media DRAFT với audit. Existing reused published records
   giữ nguyên status; mọi record mới DRAFT. Commit không approve hoặc publish.
10. Admin review media theo endpoint hiện có; approved media có thể public qua
    gateway. Admin publish topic riêng sau readiness checks. Job SUCCEEDED chỉ
    nghĩa các row đã xử lý thành draft/reuse/skip theo quyết định, không editorial
    APPROVED/PUBLISHED và không chứng nhận học được. UI lấy trạng thái thật server.

### 7.2. Trạng thái job/row và progress đề xuất

Job: RECEIVED → VALIDATING → PREVIEW_READY hoặc NEEDS_REVIEW → QUEUED → RUNNING
→ SUCCEEDED / PARTIAL_FAILED / FAILED; thêm CANCEL_REQUESTED → CANCELLED.
Job phase phân biệt PARSE/ENRICH/MEDIA/COMMIT. Preview có lỗi vẫn trả kết quả theo
dòng; chỉ rows được chọn và hợp lệ mới có thể commit. State transition phải có
version/CAS để worker cũ không ghi đè revision mới.

Row: INVALID / READY / NEEDS_REVIEW / SKIPPED / QUEUED / RUNNING / RETRY_WAIT /
COMMITTED_DRAFT / REUSED / FAILED / CANCELLED; stage riêng LOOKUP/CEFR/AUDIO/IMAGE/
UPLOAD/COMMIT. Không dùng MediaStatus để lưu job state. Derived counts phân nhóm
mutually exclusive, cộng đúng totalRows; progress theo stage/completedRows, không
fake tăng % khi provider chưa xong. Poll bounded GET là đủ bước đầu; SSE chưa cần.

Error dự kiến: `{rowId,rowNumber,field,code,severity,retryable,message,stage,
requestId}`. Ví dụ code đề xuất: DUPLICATE_IN_FILE, AMBIGUOUS_SENSE, CEFR_UNCERTAIN,
LICENSE_UNVERIFIED, PROVIDER_RATE_LIMITED, MEDIA_VERIFY_FAILED, SOURCE_UNAVAILABLE,
ROW_CONFLICT, PUBLICATION_DEPENDENCY. Không echo raw row, URL query, provider body
hoặc signed URL vào logs/errors. Bảng lỗi pagination/filter; CSV export lỗi sau
này phải chống spreadsheet formula injection.

### 7.3. Idempotency, retry và partial failure

- Job create: unique `(actorId,idempotencyKey)` + input/options/version hash. Same
  key/same hash trả same job; khác payload 409. File hash là advisory duplicate
  warning; không unique toàn hệ thống làm chặn intentional import hợp lệ.
- Row: unique `(jobId,clientRowId)`; row revision/input hash + persisted result
  entry/sense/association/asset IDs. Retry cùng revision không tạo mới core records;
  changed input cần preview revision mới. Cross-job dedupe dùng core natural keys
  và source external IDs sau review, không chỉ row ordinal/hash toàn file.
- Stage execution: unique `(rowId,revision,stage,artifactVariant)`; cache reusable
  allowed artifact theo checksum + source/rights + generation parameters, không
  global-dedupe quyền của hai nguồn khác nhau. Persist intent/requestId trước PUT;
  sau lost finalize response đọc/replay cùng intent thay vì sinh lại asset.
- DB uniqueness/collision phải recheck tại commit; preview không giữ lock. Dùng
  optimistic version với shared records. Conflict không tự overwrite/merge.
- Retry chỉ transient timeout/429/5xx, bounded backoff+jitter, tôn trọng Retry-After;
  đề xuất max 3 attempts/stage với thời hạn/budget hữu hạn. Validation/license/CEFR
  ambiguity không auto retry. Người dùng có thể retry chọn row đã sửa sau preview.
- TTS/provider timeout không rõ đã tính phí: dùng provider idempotency/status nếu
  được hỗ trợ và đã xác minh; nếu không, mark uncertain outcome để review, không
  retry sinh trả phí vô hạn. Chưa tuyên bố provider cụ thể hỗ trợ tính năng này.
- Partial failure giữ row thành công và mapping; lỗi row không rollback cả job hay
  xóa existing records. Retry không chạy lại row committed. Cancel chặn stage mới,
  không rollback content đã commit, không delete finalized/shared media tự động.
- Outbox và durable worker lease/heartbeat/CAS đề xuất giúp khôi phục sau crash.
  Bắt đầu bằng DB-backed jobs/worker trong kiến trúc modular monolith; chỉ chọn
  queue infrastructure khác qua ADR nếu throughput thực tế đòi hỏi.

### 7.4. Transaction, audit và cleanup

Staging/validation lưu trong transaction ngắn. Mọi dictionary/TTS/search/R2 call
ngoài SQL transaction. Mỗi core row commit gồm lookup/conflict recheck, required
entry/sense/association/media attachment, row result và AuditLog cùng transaction;
nếu topic nhiều rows có constraint order thì cấp order an toàn/retry giới hạn.
Không gọi nhiều public AdminService methods với các nested transaction rồi coi
toàn bộ row atomic; cần orchestration/UoW seam tái sử dụng rules sau review.

Worker claim bằng lease có expiry, version fencing, bounded concurrency; outbox
ghi cùng SQL state transition. External side effects theo saga: đã PUT nhưng DB
chưa commit thì giữ intent để retry; cancellation chỉ xóa exact unfinalized keys
đã xác nhận ownership/scope. Finalized/shared media retention cần policy riêng,
không tái dùng cancel để xóa finalized. Không có blanket prefix delete.

Audit metadata: actorId từ identity, job/row/stage/result IDs, counts, revision và
constant action; không input toàn file, credentials/signed URLs hoặc raw provider
response. Raw source evidence nếu được phép lưu ở kho riêng có retention/access
control, không AuditLog. Quota/budget phải được đặt trước scheduling provider và
theo dõi actual costs/retries; cancel không đảm bảo hoàn phí external call đã chạy.

## 8. API contract đề xuất cho Gemini/UI

**Các endpoint dưới đây CHƯA TỒN TẠI.** Tất cả dưới `/api/v1/admin/content-imports`,
ADMIN guard/current identity, Origin cho write, bounded quota/rate limit; không nhận
actorId/status/reviewer/publish hoặc storage key từ client. Chuẩn response vẫn
success/message/data/meta, error.code/details/requestId; additions cần Swagger.

| Method/path đề xuất         | DTO/hành vi đề xuất                                                                                                                                                                                                                                                                            |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST `/`                    | `CreateContentImportDto`: schemaVersion=1, format=CSV/JSON, raw CSV hoặc JSON rows (đúng một dạng), target draft topic/new-topic metadata, clientRowIds, duplicatePolicy=`REVIEW`, permitted enrichment options; header Idempotency-Key. 202 job; strict file/row/body limits cần contract mới |
| POST `/:jobId/validate`     | `{expectedRevision}`; 202 revalidate/preview, không viết core content hoặc gọi provider trả phí                                                                                                                                                                                                |
| GET `/:jobId`               | 200 status/phase/version/counts/cost estimate vs actual, allowedActions; không input binary/secrets                                                                                                                                                                                            |
| GET `/:jobId/rows`          | page/limit/status/stage; 200 preview/diagnostics/result IDs paginated, bounded như API conventions                                                                                                                                                                                             |
| PATCH `/:jobId/rows/:rowId` | `{expectedRevision,changes,decision}`; allowlisted candidate fields, explicit reuse IDs; invalidate affected preview/enrichment, không patch published core                                                                                                                                    |
| POST `/:jobId/enrich`       | `{expectedRevision,rowIds,stages,confirmedBudget}`; 202 chỉ approved provider/options/rights, không tự approve media                                                                                                                                                                           |
| POST `/:jobId/commit`       | `{expectedRevision,rowIds,previewHash}`; 202 selected valid rows → core DRAFT/reuse; stale preview 409                                                                                                                                                                                         |
| POST `/:jobId/retry`        | `{expectedRevision,rowIds,stages}`; 202 bounded retry eligible failures, không rerun successes                                                                                                                                                                                                 |
| POST `/:jobId/cancel`       | `{expectedRevision}`; 202 cancellation requested; không purge core/assets                                                                                                                                                                                                                      |

Đề xuất row candidate fields: `clientRowId`, entry `{headword,ipa?}` hoặc explicit
existingEntryId; sense `{meaningVi?,definitionEn?,partOfSpeech?,exampleSentence?,
exampleTranslationVi?,proposedCefrLevel?,confirmedCefrLevel?}`; topic reference/order;
audio/image candidate references và structured provenance. Staging cho phép thiếu
meaning/level với diagnostic; commit buộc required core fields đầy đủ, level bằng
topic, identity/dedupe resolved. Không gửi `answerKey` hay score để chuẩn bị activity.

Response row: rowId/ordinal/revision/status/stage, normalized candidate, proposed
actions, existing IDs, field diagnostics, uncertainty/rights flags, publishReady /
learningReady checks phân biệt, result IDs. Signed preview và upload tickets chỉ
lấy on demand qua media API hiện có, không persist trong row/progress response.
UI phải giữ input/error theo dòng và hiển thị partial results; thiết kế layout và
component do Gemini quyết định theo UI_DESIGN_SYSTEM/UI_RESOURCES.

HTTP codes đề xuất: 400 malformed/version/DTO, 413 body/row budget, 401/403 auth,
404 inaccessible job/row, 409 revision/idempotency/conflict, 429 quota/budget,
503 unavailable worker/provider scheduling. Row validation failure là data của
completed preview, không generic 500; provider outage không giả SUCCEEDED. Semantics
job access (owner-only hay editorial team) cần chốt; default đề xuất owner-only,
không làm thay đổi media preview any-ADMIN hiện có.

## 9. Schema/data gaps cần thiết kế trước migration

| Đề xuất, chưa tạo           | Lý do / ranh giới                                                                                                                                                                                  |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ContentImportJob            | actor, inputHash/schemaVersion/options, idempotencyKey, state/phase/revision/counters/budget/timestamps; unique actor+key, index actor+state+createdAt                                             |
| ContentImportRow            | job/clientRowId/ordinal, staging candidate + version, diagnostics, decision/result references; unique job+clientRowId, index job+state+ordinal; không field mọi thứ nhét vào core model            |
| ImportStageExecution/outbox | stage/revision/artifact identity, attempts/nextAttemptAt/lease/token/error code; unique stage key, due-state index; chống worker crash/duplicate effects                                           |
| ContentProvenance + links   | provenance cho sense/entry field và media; source/provider/externalId, retrievedAt/version, evidence hash/URL, rights/review; external identity uniqueness phải scoped theo provider/version       |
| Media provenance extension  | Creator riêng, license identifier/version/URL/evidence, permitted uses, provider asset/voice/model/revision, generatedAt, optional duration/dimensions/codec/scan state nếu pipeline thật tạo được |
| CEFR evidence/review        | Proposed level, method/source/version/uncertainty và confirmedBy/At; confirmed core cefrLevel vẫn enum; không confidence number vô căn cứ                                                          |
| Artifact mapping/dedupe     | Stage→intentId/assetId và checksum+rights/input variants; index tra cứu, không áp global unique SHA làm merge nhầm quyền                                                                           |
| Concurrency/revision        | Explicit version cho staging và candidate commit; xem có cần core revision để chống overwrite shared edit                                                                                          |

Cần quyết định trước khi đổi schema: entry identity/homograph, POS controlled list
hay free text, pronunciation/accent/IPA nhiều biến thể và vị trí ở entry/sense,
source sense identity, multiple examples/images, accepted answers policy. Không
đề xuất thêm accepted-answer field chỉ để importer pass; thay scoring là task riêng.
Không rewrite unique/collation hay migration đã applied. Nếu mở rộng, dùng migration
forward-only, SQL review và test real MySQL mục tiêu trước khi chạy trên dữ liệu có sẵn.

Thiếu provider source không được lấp bằng source='generated' rồi tự coi license
hợp lệ. Các field mới cần strategy giữ legacy null/Unknown, không backfill quyền
tác giả/CEFR giả. AuditLog không thay thế import history/provenance relational.

## 10. Rủi ro bản quyền, bảo mật và chi phí

| Rủi ro                      | Yêu cầu thiết kế/kiểm chứng                                                                                                                                                                                     |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dictionary/CEFR data rights | Chốt quyền truy xuất/lưu/reuse derivative/redistribute; CEFR theo sense có provenance và human review; không suy level chỉ từ tần suất/headword                                                                 |
| Ảnh/license                 | Metadata license không chứng minh quyền; kiểm điều kiện attribution/NC/ND/share-alike/expiry theo use case; không download trước khi đủ quyền                                                                   |
| TTS/voice                   | Xác minh commercial/storage/redistribution/voice-consent rights, pronunciation đúng sense; lưu version/options, không đưa dữ liệu học viên cho provider                                                         |
| Source fetch/SSRF           | Existing manual metadata không fetch URL. Proposed enrichment phải allowlist provider, chặn private/link-local/metadata addresses, redirects/DNS rebinding, timeout/size caps; không mở arbitrary URL fetch API |
| CSV/JSON untrusted          | Bounded parser, reject unknown columns/schema versions, malformed encoding/nesting, zip bombs; không thực thi formula/template hoặc chèn raw HTML                                                               |
| Auth/secrets                | Current ADMIN và write Origin, worker authorization lease; không lưu Admin bearer/cookie cho worker; secret manager/server-only provider keys, sanitized logs                                                   |
| Upload payload              | Byte/header/MIME checks hiện có chỉ một lớp; cần review decode/scan/duration nếu yêu cầu, giữ private DRAFT, không tự approve/publish                                                                           |
| Storage/public exposure     | Approval có thể public media trước topic publish; preview URL TTL không revoke ngay; retention không được phá lịch sử/reference                                                                                 |
| Cost/retry abuse            | Hạn mức per Admin/job/provider, token/character/image/byte/egress budget, bounded concurrency/backoff; uncertain paid call không tự regen                                                                       |
| Privacy/retention           | Không đưa student data/secrets vào source rows; giới hạn quyền tải input/evidence và thời gian giữ; không log toàn file/URL query                                                                               |

Không chọn nguồn dữ liệu hoặc vendor trong audit; mọi đề xuất license cần người
phụ trách kiểm chứng terms thực tế trước kích hoạt. Không có bảng giá/khả năng
provider được giả định từ việc có AWS SDK trong manifest.

## 11. Kiểm thử, vận hành và kết quả thực sự đã chạy

### 11.1. Lượt audit này

| Lệnh/kiểm tra thực sự chạy                                                                                                                                                                                                                     | Kết quả và giới hạn                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `git status --short --branch`, `git diff --stat`, `git rev-parse --short HEAD`                                                                                                                                                                 | Baseline sạch, main...origin/main, 235127a; không giả sử trạng thái lượt trước          |
| `Get-Content -Encoding UTF8`, `rg --files`, `rg -n` trên phạm vi nêu trên                                                                                                                                                                      | Đọc source/docs/schema/SQL/scripts/test definitions; không đọc env/token files          |
| `pnpm --filter @vocastep/api exec jest --runInBand --runTestsByPath src/content/content.spec.ts src/admin/publication.service.spec.ts src/media/media.service.spec.ts src/media/storage.provider.spec.ts src/learning/learning.engine.spec.ts` | **PASS 108 tests / 5 suites**, exit 0; fake/in-memory/offline signing, không live DB/R2 |

Không chạy HTTP/DB/browser suites, real-api-smoke, metadata diagnostic, R2 smoke,
Learning E2E, seed, migrate hoặc package install; không gọi network provider/API.
Không chạy full validate/build vì đây là audit tài liệu, không có code thay đổi.
Kiểm tra cuối cho tài liệu:

- `pnpm exec prettier --ignore-path NUL --write docs/BACKEND_CONTENT_IMPORT_AUDIT.md`
  và `--check` cùng đường dẫn: PASS; override chỉ để kiểm tra báo cáo mới vì docs/
  nằm trong prettierignore, không reformat tài liệu cũ.
- `git diff --check`: PASS, exit 0. File mới được kiểm thêm bằng
  `git diff --no-index --check -- NUL docs/BACKEND_CONTENT_IMPORT_AUDIT.md`: không
  whitespace diagnostics; exit 1 chỉ ra file mới khác NUL.
- Final scope: chỉ một file mới là báo cáo này, không tracked modifications,
  staged diff trống. Không package/config/schema/env/data thay đổi.

### 11.2. Tái sử dụng test hiện có và các bước kế tiếp

Unit hiện có đã chạy ở bảng trên. Những test sau **chỉ đọc/tìm definition**, không
claim PASS mới: content.e2e-spec (public filters/DTO/projection), admin.e2e-spec
(role/origin/DTO/Swagger), media.e2e-spec (fake storage/HTTP/rate limit), admin.db-spec
(audit rollback, duplicate, publish/revoke concurrency), content.db-spec
(collation/uniques/FK/seed repeat), media.db-spec (real persistence/fake storage).
Learning DB/HTTP test files được inventory, chưa chạy trong lượt này.

Lệnh thực có thể dùng khi được giao xác minh tiếp:

- `pnpm --filter @vocastep/api test` và `test:e2e`: toàn unit/HTTP; HTTP AppModule
  có thể đọc API cwd env khi import. Chạy isolated process config, không in env và
  xác minh fake dependencies trước; không dùng PASS của chúng thay live evidence.
- `pnpm prisma:validate`, `pnpm prisma:check-migration`: offline consistency,
  không chứng minh applied migration. Không cần chạy lại để tạo báo cáo hiện tại.
- `pnpm db:status:learning-test`, `pnpm db:test:learning-test`: chỉ sau xác minh
  exact disposable target và confirmations theo LOCAL_DATABASE; tests có writes/
  exact-fixture cleanup nên không chạy vào shared/dev/production tùy tiện.
- `pnpm media:smoke:r2`: có cloud writes/delete exact test object, chỉ task riêng
  với authorized test bucket/prefix; không được phép trong audit này.
- `test/real-api-smoke.ts`, local E2E harness có trong repo; đọc hướng dẫn riêng
  REAL_API_SMOKE_TEST/LOCAL_E2E trước dùng; không invent một root script chưa có.

Kế hoạch test cho implementation tương lai:

1. Unit parser/normalization: UTF-8/BOM/quotes/newlines/CSV escape, JSON version,
   row/byte/field limits, unknown fields, nulls, Unicode/NFC/collation candidates,
   duplicate file rows, entry homographs, same translation/different POS, CEFR mismatch.
2. Unit job FSM: all allowed/denied transitions, progress counters, stale revision,
   cancellation boundaries, retry budget/cost cap, lost response, ambiguous paid
   provider result, never auto-approve/publish. Provider clients fake ở unit.
3. HTTP security: anon/teacher/student denial, inactive/demoted Admin, wrong Origin,
   body mass assignment, foreign job/row, pagination/filter limits, signed URL
   absent from logs/progress, source URL SSRF and formula-safe export.
4. Real disposable DB: idempotent create/retry/concurrent workers, unique source
   mappings, real collation collisions, audit rollback, row transaction atomicity,
   lease expiry/fencing, worker crash before/after PUT/finalize/commit, duplicate
   outbox delivery, shared published record untouched, historical Learning retained.
5. Media tests: provider 429/timeout/missing object/expiry/wrong hash/format/size,
   same intent replay, cancellation race, post-cancel late PUT, retry exact-key
   cleanup, approved/finalized media không bị bulk cancellation xóa.
6. Learning-readiness regression: publication-pass nhưng duplicate headwords/assets,
   unsafe/lexical URL, <5 eligible items, missing example không block, cả năm prompt
   và answer secrecy/scoring/order giữ nguyên. Test mới phải chứng minh gap cảnh báo.
7. Environment riêng: MySQL đúng engine/version, authorized test R2 conditional
   write và exact cleanup, real browser signed PUT/private GET/CORS/cookies với
   legitimate Admin session, actual decoder/TTS pronunciation và license review.
   Không dùng mocked browser để kết luận CORS, không dùng MariaDB để chứng nhận 8.4.

## 12. Quyết định cần chốt với Gemini/người phụ trách sản phẩm

Không có quyết định nào chặn hoàn tất audit; các quyết định sau chặn **triển khai
phần tương ứng**, dùng default đề xuất nếu được duyệt:

1. **Nguồn và quyền:** dictionary/CEFR/TTS/image nào được cấp phép, ai chịu trách
   nhiệm xác minh terms/evidence, ngân sách và môi trường test nào? Chưa chọn vendor.
2. **Lexical identity/pronunciation:** giữ current entry/sense unique policy cho MVP
   hay phải hỗ trợ homograph/multiple pronunciations ngay? Cần quyết định trước schema.
3. **Import shape và duplicate:** một row/sense; create/reuse/skip/manual conflict
   là default, không overwrite. Chốt CSV columns/JSON version, same-topic scope,
   file/row limits và có cần multiple topics trong một job ngay hay không.
4. **Review và publication:** CEFR/source uncertainty luôn review, mới core DRAFT,
   approve/publish tách riêng. Gemini cần hiển thị publish-ready khác learning-ready;
   chốt cách người biên tập thấy ảnh/audio riêng biệt và xử lý shared entry.
5. **Job ownership và retention:** owner-only default hay Admin team collaboration;
   input/evidence/artifact retention và ai thực hiện exact-object recovery, không
   blanket deletion. Chốt worker deployment/budget/concurrency trước enrichment.

Không mở lại quyết định stack, 7 level, 5 activity order, server authorization hay
scoring đã được tài liệu quyết định. Không thiết kế UI/component thay Gemini.

## 13. Kết luận và thứ tự triển khai đề xuất

**Audit hoàn tất; bulk import chưa được triển khai và chưa có bằng chứng live
DB/R2/CORS hiện tại.** Tái sử dụng catalogue/Admin guard/DTO conventions, core
entry–sense model, publication policy, media verification và audit/transaction.

- **P0 — Chốt contract và dữ liệu:** lexical identity, source/rights/budget, CSV/JSON
  version/limits và owner scope; thống nhất Gemini về preview/errors/states và hai
  readiness gate. Viết ADR cho các thay đổi domain trước schema.
- **P0 — Preview/validation:** parser + normalization/duplicate diagnostics và draft
  commit design/tests; chưa bật enrichment/network. Định nghĩa durable idempotency,
  row mapping, transaction và protected existing-content invariants trước migration.
- **P1 — Durable job/commit:** reviewed forward schema/outbox/worker, row retry và
  partial failure, audit, quotas và progress API; test isolated DB và security.
- **P1 — Media/source integrations:** chỉ thêm adapter được duyệt sau rights/budget;
  reuse safe upload lifecycle, provenance, manual review, bounded retry và recovery;
  test authorized R2/browser riêng. Không auto-publish để làm demo.
- **P2 — Vận hành và mở rộng:** retention exact IDs, load/cost monitoring, multi-worker
  quotas, richer pronunciations/examples hoặc decoder/scan khi yêu cầu đã rõ;
  queue/SSE/new services chỉ khi có evidence cần thiết.

Thay đổi duy nhất của lượt này: `docs/BACKEND_CONTENT_IMPORT_AUDIT.md`.
Không sửa code sản phẩm/frontend/schema/migration/package/config/env, không tạo
data, không production DB/R2/API operations, deploy hoặc stage/commit/push. Không
đọc hoặc sao chép token trong IDE context. Không ghi đè lịch sử implementation plan
hoặc báo cáo cũ; báo cáo này độc lập để Gemini và người phụ trách sản phẩm review.
