# Admin media picker — backend report 04I-A

2026-10-21 (Asia/Saigon). Codex chỉ backend/tests/tài liệu riêng; không sửa frontend. Contract bàn giao: [ADMIN_MEDIA_PICKER_BACKEND_CONTRACT_04I.md](./ADMIN_MEDIA_PICKER_BACKEND_CONTRACT_04I.md).

## Git state và audit trước code

Branch `main`; trước task chỉ có hai file modified, không có untracked:

```text
 M apps/web/src/features/admin/admin-controls.tsx
 M apps/web/src/features/admin/admin-studio.tsx
```

`git diff --stat`:2 files,6 insertions(+),6 deletions(-). Các thay đổi bố cục form (colSpan) này được giữ nguyên, không sửa/stage/commit/reset. Các thay đổi04F/04H trước đây đã nằm trong current source; lịch sử report chỉ giúp tìm file, không dùng làm bằng chứng test04I.

Trước khi triển khai test, đối chiếu source thực tế:

| UX need                            | Endpoint/DTO đang có                                                                | Thiếu gì / quyết định                                                                                              |
| ---------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| List image/audio + status/text     | GET admin/media-assets; AdminMediaQueryDto/PaginationDto, service/repository search | Có type/status/search/server paging; tái sử dụng, thêm regression >100 records                                     |
| Nhãn/card trực quan                | MediaAsset metadata + createdAt, altText/source/attribution/locale/accent           | Không filename/title persisted; dùng metadata thật, không thêm column giả                                          |
| Preview ảnh/nghe audio riêng       | GET admin/media-uploads/:assetId/preview + StorageProvider.download60s              | Đã có cho cả2 type; cần test/contract expiry và đúng asset ID                                                      |
| Approved bytes                     | GET media-assets/:id                                                                | Reuse guarded gateway, không proxy storage URL mới                                                                 |
| Read current selection sau refresh | GET admin/vocabulary-entries/:id include pronunciationAudio + senses.imageMedia     | Không thiếu detail API cho flow này, không thêm GET media riêng                                                    |
| Link/replace/unlink Entry Audio    | PATCH vocabulary-entries/:id, pronunciationAudioId string/null                      | Đã validate existence/type; test persistence và không đổi headword/CEFR                                            |
| Link/replace/unlink Sense Image    | PATCH vocabulary-senses/:id, imageMediaId string/null                               | Đã có; không đổi fields/CEFR ngoài body                                                                            |
| Upload image/audio                 | limits → intent → signed PUT → finalize                                             | Flow hiện hữu đủ; mock duy nhất storage boundary, test trước/sau finalize                                          |
| Permission/status/review           | ACTIVE ADMIN guards, Origin, mediaLink, noPublished, PublicationService             | Giữ policy: link không review/approve/publish; không thêm APPROVED-only gate                                       |
| Pagination/performance             | skip/take<=50, fixed sort createdAt desc/id asc; index(type,status), findMany+count | Không N+1 trong list; substring search có residual scan. Không evidence cần migration/index mới; không thay schema |

**Root cause UI hiện tại**: `apps/web/src/features/admin/admin-studio.tsx` có EditorForm `kind:'id'` cho pronunciationAudioId (placeholder media-audio-1) và imageMediaId (media-image-1). Đây là form configuration/UI integration gap, không phải thiếu backend picker/upload API. Helper text hiện nói APPROVED-only nhưng service.mediaLink chỉ kiểm existence/type, không status; contract ghi rõ để Gemini không nhầm. Không tự sửa Next.js.

**Lifecycle cần giữ**: existing patchEntry/patchSense luôn reset status DRAFT, bảo vệ published dependencies409. Yêu cầu không vô ý đổi trạng thái được thực hiện bằng sparse body và giữ intentional review reset hiện hữu; không tự thay lifecycle/khôi phục PUBLISHED sau link. DRAFT đang sửa giữ DRAFT, media/topic status không đổi. Không có optimistic locking; không tuyên bố phát hiện mọi stale update.

## Source files đã đọc

- Instructions/conventions: AGENTS.md, README.md, package.json/API package.json, docs/UI_DESIGN_SYSTEM.md, UI_RESOURCES.md, BACKEND.md, API_CONVENTIONS.md, ADMIN_CONTENT_API.md, MEDIA_STORAGE.md, LOCAL_DATABASE.md, TESTING_DEPLOYMENT.md; các contract/report Topic Editor04F, note04H, Stage4 được đối chiếu lại source.
- Schema/HTTP: apps/api/prisma/schema.prisma; src/config/configure-app.ts, media-settings.ts; src/admin/admin.controller.ts, admin.dto.ts, admin.service.ts, admin.repository.ts, admin.swagger.ts, publication.service.ts, content-errors.ts; src/content/content.dto.ts; common validation/envelope/error pipeline.
- Media: src/media/media.controller.ts, media.dto.ts, media.service.ts, media.repository.ts, storage.provider.ts, public-media.controller.ts, media-error.ts.
- Harness/regression: test/admin.e2e-spec.ts, admin.db-spec.ts, media.e2e-spec.ts, media.db-spec.ts, topic-editor.db-spec.ts, run-db.ts, support/admin-fixture.ts, memory-media.ts, database-client.ts, learning-test-database.ts; src/media/media.service.spec.ts, storage.provider.spec.ts. Frontend admin-studio/admin-controls/API builder và diff chỉ đọc.

## Quyết định và phạm vi thay đổi

**NO RUNTIME BACKEND CHANGE NEEDED**: dùng API hiện hữu, không endpoint/DTO/storage pipeline thứ hai, không Prisma/migration/index/dependency/config thay đổi. Chỉ bổ sung backend regression, import runner và hai tài liệu04I.

## Verification

Đã chạy lại `pnpm db:status:learning-test` với exact confirmation cho isolated `127.0.0.1:3306/vocastep_learning_engine_test_f04a38c912b7`: exit0; verified MariaDB10.4.32,11 migration checksums complete, application tables empty. Không dùng DB dev/production, không migrate/reset/drop. Kiểm tra lại sau full83 DB tests và sau targeted04I tests đều xác nhận fixture rows đã dọn sạch, history/checksums giữ nguyên. Backend DB/HTTP thật; chỉ boundary object storage là FakeStorageProvider, signed PUT được mô phỏng bằng bytes ở pending key theo harness hiện hữu.

### File thay đổi của task này

- `apps/api/test/admin.e2e-spec.ts`: thêm listMedia stub và **32 regression cases** (type/status/search/paging DTO forwarding, invalid query/ID và mass assignment, sparse ID/null unlink). Giữ toàn bộ test04F/04H đã có.
- `apps/api/test/admin-media-picker.db-spec.ts`: mới,3 native Node test scenarios qua Nest/AppModule/guards/service/Prisma thật, >100 rows mỗi type, link lifecycle và upload/preview/delivery.
- `apps/api/test/run-db.ts`: thêm một import suite04I vào runner chính.
- Hai tài liệu riêng04I contract/report này.
- Hai file frontend modified từ trước được giữ nguyên; không có runtime backend source, Prisma, migration, env hoặc dependency thay đổi. Migration/transaction-change tests: **NOT APPLICABLE**.

Lần kiểm tra Git cuối thấy frontend đang được sửa song song ngoài thao tác của Codex: `admin-controls.tsx` có thêm media field integration, `topic-media-picker-modal.tsx` modified, và các file mới `admin-audio-player.tsx`, `admin-media-field.tsx`, `admin-media-picker-modal.tsx`. Không ghi đè/restore/reformat các file này và không tính chúng vào thay đổi04I-A hoặc kết quả backend test. Snapshot ban đầu phía trên giữ nguyên để phân biệt thời điểm audit với công việc đang diễn ra của Gemini.

### API payload / response đã xác minh

Contract đi kèm liệt kê đầy đủ routes, DTO fields/bounds, error codes, upload/preview TTL và status policy. Các ví dụ sparse body dùng trực tiếp trong regression:

```http
GET /api/v1/admin/media-assets?type=AUDIO&status=DRAFT&page=1&limit=50
PATCH /api/v1/admin/vocabulary-entries/:entryId
{"pronunciationAudioId":"selected-audio-id"}
PATCH /api/v1/admin/vocabulary-senses/:senseId
{"imageMediaId":"selected-image-id"}
```

Response list200 envelope `data:MediaAsset[]`, meta.page/limit/total/totalPages; case103 rows trả50+50+3, total103/totalPages3. PATCH200 scalar entry/sense chứa FK đã chọn; GET entry mới đọc lại nested pronunciationAudio/imageMedia đúng. Unlink dùng field null và đọc lại null. Wrong type400 `VALIDATION_ERROR` field `mediaId`, code `mediaTypeMismatch`; missing/wrong entity404 `NOT_FOUND`; malformed ID/query400 field đúng; published dependency409 `CONFLICT`+`unpublishRequired`. Không thêm MEDIA_TYPE_MISMATCH top-level hoặc PENDING status giả.

### Matrix / evidence

| Yêu cầu                                                                                    | Bằng chứng execution                                                                                                                                                                                                                              | Kết quả                                                         |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| IMAGE/AUDIO server search/filter/paging                                                    | Fixture210 media:103 DRAFT+1 APPROVED+1 ARCHIVED mỗi type. Cả2 type trả counts0/1/50/51/103 theo query; 3 pages50+50+3 đúng sorted IDs, không duplicate/bỏ row; page4 empty; default20; type/status giữ đúng                                      | PASS real DB                                                    |
| Stable sort                                                                                | Cùng createdAt kiểm id ASC, repeat page1 y hệt; insert newest timestamp rồi limit1 trả newest first (createdAt DESC), total104                                                                                                                    | PASS real DB                                                    |
| Search metadata / empty / literal                                                          | source+altText+attribution tìm đúng; `%_` literal; query rỗng/whitespace không filter; license-only text không match vì ngoài searchable fields                                                                                                   | PASS real DB                                                    |
| Malformed pagination/filter                                                                | page0, limit0/51/100, page nonnumeric/>100000, VIDEO/PENDING, search101chars, cursor/sort unknown →400 field/code đúng trước service                                                                                                              | PASS HTTP + DB                                                  |
| Admin authorization                                                                        | New04I list/link401/403/403; full admin/media HTTP suites kiểm mọi list/upload/preview/link route, current DB role kể cả forgedJWT, Origin/cross-site/auth disabled                                                                               | PASS                                                            |
| Entry audio / Sense image                                                                  | attachDRAFT, replaceAPPROVED, same-ID retry, null unlink; GET refresh và direct Prisma đọc FK đúng; unrelated headword/IPA/meaning/CEFR/statusDRAFT không đổi                                                                                     | PASS real DB                                                    |
| Wrong type / missing / wrong entity                                                        | 400 mediaId/mediaTypeMismatch,404 NOT_FOUND; invalid FK and mass assignment400 trước service; no alternative linking path                                                                                                                         | PASS                                                            |
| Status policy/readiness                                                                    | DRAFT/ARCHIVED link200 cho editing theo source, media review state không đổi; publish400 reviewRequired; chưaAPPROVED public bytes404; published dependency409 không mutation                                                                     | PASS real DB                                                    |
| Upload trước/sau finalize                                                                  | CảIMAGE/AUDIO: intent201; intent ID/reserved asset ID link404; list0 trước finalize; missing bytes409 UPLOAD_MISSING_OBJECT; corrupt bytes400 UPLOAD_METADATA_MISMATCH/list0; correct PUT→finalize200 DRAFT/list1; replay cùng ID/không duplicate | PASS real HTTP+DB, fake storage boundary                        |
| Private preview / public bytes                                                             | Preview200 data chỉ `{url}`, no-store; after explicit approve200, gateway byte GET200 đúng MIME/nosniff/no-store/bytes, không redirect; cancel finalized409                                                                                       | PASS                                                            |
| Signed GET expiry / no secrets                                                             | Existing storage.provider.spec thực thi signer offline, GET signature60s; existing media.e2e/storage unit kiểm redaction, safe headers, immutable key, unapproved access                                                                          | PASS unit/HTTP                                                  |
| Ownership/expiry/type/size/orphan handling                                                 | Existing04F/media DB và media.service unit/HTTP kiểm foreign ADMIN finalize404, expiry410, signature/MIME/size mismatch, safe key, rollback/retry/cancel exact objects và cancellation race                                                       | PASS regression; không khẳng định zero orphan khi process crash |
| Không auto approve/publish                                                                 | UploadDRAFT/no reviewer/publicUrl; link không đổi media state, topicDRAFT, entry/senseDRAFT. Chỉ test explicit approve/publish mới đổi status                                                                                                     | PASS                                                            |
| Regression                                                                                 | Full unit395, HTTP678, DB83; Learning/Auth/Admin/Media/Import/Enrichment cũ vẫn chạy                                                                                                                                                              | PASS                                                            |
| Browser picker, playable audio/actual image display, signed URL expiry UX/CORS qua R2 thật | Thuộc Gemini + môi trường browser/storage riêng; header fixtures không chứng minh codec/render                                                                                                                                                    | NOT RUN                                                         |
| Production, Dictionary/TTS/Image provider thật, live R2 smoke, migration/deploy            | Không gọi trong task; mock storage và intercepted dictionary trong regression hiện hữu                                                                                                                                                            | NOT RUN / NOT APPLICABLE                                        |

### Lệnh đã chạy và output thực tế

Offline test processes dùng `NODE_ENV=test`, `MEDIA_STORAGE_PROVIDER=disabled` để không lấy development HTTP gateway từ `.env`; từng fixture storage dùng private ConfigService fake riêng. Không thay `.env`. Prisma generated một lần trước full HTTP; unit/HTTP rerun bằng exec Jest không regenerate đồng thời.

```powershell
$env:NODE_ENV='test'
$env:MEDIA_STORAGE_PROVIDER='disabled'
pnpm --filter @vocastep/api test:e2e
pnpm --filter @vocastep/api exec jest --runInBand
pnpm --filter @vocastep/api exec jest --config ./test/jest-e2e.json --runInBand --testPathPatterns=admin.e2e-spec
pnpm --filter @vocastep/api typecheck
pnpm --filter @vocastep/api lint
```

DB processes thêm exact confirmation, không có một DB test job thứ hai chạy đồng thời:

```powershell
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_f04a38c912b7'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
pnpm db:status:learning-test
pnpm db:test:learning-test
# Sau bổ sung assertion createdAt DESC, chạy lại đúng suite04I giữa pre/post status guards:
pnpm db:status:learning-test
$env:VOCASTEP_DB_MODE='learning-test'
pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json test/admin-media-picker.db-spec.ts
pnpm db:status:learning-test
```

| Lệnh                                           | Output / kết quả                                                                                                                                                    |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full `test:e2e`                                | exit0: **19 suites /678 tests passed**,28.497s                                                                                                                      |
| Unit `exec jest --runInBand`                   | exit0: **32 suites /395 tests passed**,6.61s                                                                                                                        |
| Targeted admin HTTP sau sửa typed assertion    | exit0: **1 suite /216 tests passed**,5.627s                                                                                                                         |
| Full `db:test:learning-test`                   | exit0: **83 tests /17 suites /83 pass /0 fail**,39995.5242ms; `PASS: all fixture rows removed; migration checksums/history intact.`                                 |
| Targeted DB04I sau added createdAt assertion   | exit0: **3 tests /1 suite /3 pass /0 fail**,2789.499ms; pre/post status PASS all11 checksums/application tables empty                                               |
| `exec tsc --noEmit`, sau đó script `typecheck` | exit0 cả2; script generate Prisma7.10.1 + strict tsc                                                                                                                |
| `lint`                                         | exit0, max-warnings0 sau chỉnh test matcher typing                                                                                                                  |
| Formatting / diff check                        | PASS exit0;3 TS test files đúng Prettier;2 tài liệu riêng format/check với --ignore-path .gitignore (docs thường được ignore);git diff --check không lỗi whitespace |
| Build / browser / live storage                 | NOT RUN; runtime code không đổi, scope xác minh backend được chứng minh bằng unit/HTTP/Prisma; không gán kết quả backend cho browser                                |

Lượt lint đầu FAIL2 `no-unsafe-assignment` vì nested asymmetric Jest matchers trả any theo typings; đã thay bằng error shape typed + find/contain và chạy lại focusedHTTP/typecheck/lint PASS. Không thêm any, không disable lint. Safe error logs500/503 trong full regression là các negative test chủ động, suite kết thúc exit0.

## Kết luận nghiệm thu backend

**PASS — backend hỗ trợ đủ media picker trực quan**, không cần thay API runtime. List/search/filter/paging >50, safe preview, owner upload, đúng-type link/unlink/replace, persisted refresh và publication guards đã có execution evidence. Không có blocker backend hoặc yêu cầu migration mới. Khác biệt helper text APPROVED-only, filename/title không persisted, existing DRAFT reset và last-writer-wins được nêu rõ cho frontend; không tự thay contract để che chúng.

## Integration đang chờ Gemini

Gemini thay hai ID inputs bằng picker AUDIO/IMAGE, giữ selected media.id nội bộ, dùng search/paging thật, preview signed60s trong memory, sparse PATCH/null unlink và refetch entry sau save. Thể hiện DRAFT/rejected chưa ready, không tự approve/publish/unpublish. Reuse upload flow; không dùng intent ID làm media ID. Kiểm tra browser PUT/GET CORS, URL expiry/retry, loading/empty/error sau tích hợp frontend. Codex chưa chạy browser E2E và không đổi bucket config.
