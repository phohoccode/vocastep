# Topic Editor UX — 04F-A backend report

2026-10-21. **Backend hỗ trợ picker thật đã triển khai và kiểm chứng qua Nest HTTP + Prisma/MariaDB. R2 storage smoke thật PASS, cleanup PASS.** Tích hợp browser/UI do Gemini thực hiện; chưa tuyên bố toàn bộ UX/browser E2E DONE.

## 1. Snapshot, audit và nguyên nhân

Repository `E:\Project\VocaStep`, branch `main...origin/main`, HEAD `c40b54f8f93bd5498225d09609ce58f2e0d30f7f`. Preflight `git status --short --branch` sạch. Những thay đổi 04C/04D/04E trước đây đã có trong HEAD này. Trong lúc làm, xuất hiện file frontend của Gemini (media-upload/topic-cover-manager/topic-media-picker-modal/topic-sense-picker-modal); Codex giữ nguyên, không sửa/format frontend hoặc report Gemini.

Đã đọc AGENTS, README, design/resources, API/admin/media docs, schema Topic/Entry/Sense/TopicVocabulary/MediaAsset/MediaUploadIntent, DTO/controller/service/repository/guards, upload/finalize/storage/publication, tests/harness và kết quả import/enrichment hiện có. Không dùng tên endpoint đề xuất như thể đã triển khai.

Audit UI read-only lúc bắt đầu: `admin-studio.tsx` có trường “ID media ảnh bìa”, “ID nghĩa cần liên kết” và nút “Tìm / tạo từ và lấy ID nghĩa”. Đó là lựa chọn form frontend, không phải server bắt người dùng gõ ID: server chỉ cần khóa kỹ thuật của selection.

| Khía cạnh | Đã có trước04F | Phần thiếu / thay đổi |
|---|---|---|
| Cover | Signed intent → PUT → finalize trả MediaAsset.id; metadata/review/private preview; PATCH topic coverMediaId/null; shared ADMIN library | UI có thể tái sử dụng nguyên luồng. Chỉ thêm search metadata vào media list để picker tìm ảnh theo mô tả/nguồn |
| Chọn từ/nghĩa | Entry search phân trang, entry detail chứa senses; create Entry/Sense trả id; link/unlink/reorder có thật | Legacy list lọc status ở entry, không CEFR ở sense; sense summaries thiếu POS/example, nested results không phải một trang eligible senses. Thêm flat picker theo Topic để tránh client lọc sai hoặc GET detail theo từng entry |
| DRAFT | Cho phép link DRAFT/PUBLISHED sense/entry vào Topic DRAFT nếu cùng CEFR và không archived | Giữ nguyên; create/link không đồng nghĩa duyệt hoặc publish |
| Publication | Media approval/source/license/readiness và five activities có gate hiện tại | Giữ nguyên, không tự approve/publish/unpublish |

## 2. Contract/API bàn giao

Contract thực tế: [TOPIC_EDITOR_UX_BACKEND_CONTRACT.md](./TOPIC_EDITOR_UX_BACKEND_CONTRACT.md). Đã tạo sớm trong lượt để Gemini có thể tiếp tục song song; bản cuối đối chiếu với source và test. Canonical admin docs có link tới contract mới.

| API | Request / response chính | 04F |
|---|---|---|
| GET `/api/v1/admin/topics/:id` | Topic + coverMedia + ordered vocabulary/exact sense/entry/media | Reuse |
| PATCH topic | Changed fields, coverMediaId=id hoặc null; response Topic | Reuse |
| GET `/api/v1/admin/topics/:topicId/sense-options` | search?, status=DRAFT/PUBLISHED?, page/limit; flat sense rows + entry + standard pagination meta | **Additive mới** |
| GET `/api/v1/admin/vocabulary-entries` / GET `/:id` | Legacy entry search/detail | Không đổi |
| POST entry / POST `/:entryId/senses` | Tạo DRAFT, response có identity; chọn/liên kết trực tiếp bằng response ID | Không đổi |
| POST topic vocabulary / PATCH hoặc DELETE association | vocabularySenseId/displayOrder/note; associationId là sense ID trong composite topic+same sense | Không đổi |
| GET `/api/v1/admin/media-assets` | type/status/page/limit như cũ; thêm search? | **Additive query**, response cũ giữ nguyên |
| Media intent/finalize/preview/approve/reject | Luồng và owner/review gates đã có | Không đổi pipeline/config |

Routes dùng guards server hiện có: AuthEnabled, AccessToken (current ACTIVE identity), Admin, AuthOrigin cho writes. Media upload routes còn throttle. Không nới quyền, không tenant giả định. Thư viện editorial chung giữa các ADMIN; chỉ intent create/finalize/cancel/outstanding là owner-scoped.

Response/error/envelope và field limits đầy đủ ở contract. Không thêm mã lỗi giả: DTO/business validation là400 VALIDATION_ERROR, fields/codes như levelMismatch/mediaTypeMismatch/archivedContent/maximumSenses; xung đột409 CONFLICT + duplicate/concurrentChange/draftRequired/unpublishRequired/reviewRequired; record thiếu404 NOT_FOUND; auth401/403; storage giữ codes hiện tại. Không có top-level CEFR_MISMATCH hoặc UNAPPROVED_MEDIA.

## 3. Implementation và compatibility

Production backend chỉ thêm khoảng một picker và một media query, không package mới:

- `apps/api/src/admin/admin.controller.ts`: GET topic sense-options, giữ controllers thin và guards có sẵn; Swagger response dùng AdminSenseDto/pagination.
- `apps/api/src/admin/admin.dto.ts`: TopicSenseOptionsQueryDto strict search/status/page/limit; AdminMediaQueryDto thêm search optional.
- `apps/api/src/admin/admin.service.ts`: kiểm Topic tồn tại/DRAFT, derive CEFR từ DB, capacity100, lọc unlinked active sense+entry; search literal/NFC; media search altText/source/attribution.
- `apps/api/src/admin/admin.repository.ts`: flat findMany/count trong transaction hiện có, stable ordering entry.headword + sense.id, include entry theo batch, không GET từng entry/sense trong vòng lặp.

Picker lọc trước khi pagination, count cùng predicate và cùng transaction; không cắt 50 rồi lọc client. Page mặc định1/limit20, tối đa50/trang và có total/totalPages. CEFR client không được nhận ở endpoint này. Query `status=ARCHIVED` hoặc `level=...`400; topic không DRAFT409; missing topic404. Capacity đầy100 → empty options total0, UI đọc current count từ Topic detail. Đã linked thì không xuất hiện trong options nữa. Snapshot read không thay kiểm tra lúc attach; mọi mutation vẫn revalidate bằng transaction cũ.

Không Prisma migration vì đã có đầy đủ fields/relations; không sửa SQL/FK, .env/.env.example, R2 config, auth, storage runtime, bulk import hoặc enrichment. Thay đổi additive, endpoint/body/response cũ giữ tương thích.

Tests/harness:

- `apps/api/test/admin.e2e-spec.ts`: route inventory auth cho endpoint mới, query validation/transform và chặn CEFR query spoof.
- `apps/api/test/topic-editor.db-spec.ts`: 3 integration scenarios trên Nest/DB thật.
- `apps/api/test/run-db.ts`: đăng ký suite mới.
- `apps/api/test/support/auth-app.ts`, `admin-fixture.ts`: optional injected storage boundary/test settings, cleanup đúng upload intents/assets thuộc user fixture; không fake Prisma/business logic.
- Docs: contract mới, báo cáo riêng này, reference additive trong `docs/ADMIN_CONTENT_API.md`.

## 4. Những policy UI phải giữ

**Sense:** Topic phải DRAFT; sense và entry không ARCHIVED; CEFR sense bằng topic; max100 links, unique topic+sense và displayOrder. DRAFT/PUBLISHED đều có thể link; trạng thái gốc giữ nguyên. Một headword có nhiều nghĩa/CEFR, selection key phải sense.id. Create entry/sense trả DRAFT; không tự link/approve. Publication vẫn kiểm media/readiness/synthetic markers và đầy đủ các ràng buộc cũ.

**Cover:** policy hiện tại cho phép gắn một IMAGE record chưa APPROVED vào Topic DRAFT để biên tập. Backend không yêu cầu APPROVED ngay lúc gắn cover; không đổi rule vì picker. Record chưa finalize chưa có MediaAsset nên404; AUDIO400 mediaTypeMismatch; thiếu media404. Gắn cover không duyệt media và không làm Topic publish-ready. Publish yêu cầu APPROVED/reviewer/time/source/license/attribution/alt text/public gateway cùng tất cả gate khác. Cover=null là gỡ; omit là giữ; chuỗi rỗng invalid. Published/archived Topic không edit được.

**Upload:** reuse intent/signed PUT/finalize. Filename/type/size/hash và metadata kiểm server; bytes được HEAD/GET, kiểm signature/hash và seal immutable key trước tạo asset DRAFT. MediaAsset.id ở finalize khác intent.id. Foreign ADMIN không finalize/cancel intent; có thể chọn/preview shared finalized editorial asset theo policy thư viện. Metadata source/attribution/license/alt bắt buộc; UI không tự ghi APPROVED. Signed URL/headers chỉ trong bộ nhớ, không log/cache/persist hoặc gửi API token tới storage.

Không thêm upload base64, bucket public hoặc API ảnh/TTS/dictionary. Remote R2 smoke bên dưới chỉ dùng ảnh fixture nhỏ trên test prefix đã opt-in, không dữ liệu người dùng.

## 5. Test matrix và evidence

Tạo schema mới `vocastep_learning_engine_test_f04a38c912b7` bằng harness hiện hữu. Xác minh loopback3306/MariaDB10.4.32 và schema empty trước migrate; all11 migration checksums complete. Không dùng schema dev/production, không reset/drop/truncate. Cleanup theo IDs/user fixture, kể cả assetId từ intents; cuối run application tables empty và history/checksums còn nguyên.

```powershell
$env:NODE_ENV='test'
$env:MEDIA_STORAGE_PROVIDER='disabled'
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_f04a38c912b7'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
pnpm --filter @vocastep/api db:learning-test:create
pnpm --filter @vocastep/api db:migrate:learning-test
pnpm --filter @vocastep/api db:test:learning-test
pnpm --filter @vocastep/api db:status:learning-test
```

| Command / scope | Kết quả thật |
|---|---|
| `pnpm --filter @vocastep/api typecheck` | PASS exit0 |
| `pnpm --filter @vocastep/api lint` | PASS exit0, max-warnings0 |
| `pnpm --filter @vocastep/api test` | PASS exit0, **32 suites /395 tests**, 8.103s |
| `pnpm --filter @vocastep/api test:e2e` (NODE_ENV=test, MEDIA_STORAGE_PROVIDER=disabled) | PASS exit0, **19 suites /616 tests**, 22.08s |
| `db:learning-test:create` / `db:migrate:learning-test` | PASS exit0, verified fresh schema /11 migrations |
| `pnpm --filter @vocastep/api db:test:learning-test` | PASS exit0, **78 tests /15 suites**, 31.713s; all fixture rows removed, migration checksums/history intact |
| `pnpm --filter @vocastep/api db:status:learning-test` | PASS exit0, 11 migrations complete, app tables empty |
| `pnpm --filter @vocastep/api build` | PASS exit0 |
| Prettier check only changed backend TS/docs; `git diff --check` | PASS exit0 |
| `pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json scripts/media-diagnostics.ts` | PASS metadata-only: apiValid/mediaValid/smokeValid/gatewayPathValid=true, invalidFields{}, networkRequests0 |
| `pnpm --filter @vocastep/api media:smoke:r2` | **PASS exit0**, real R2 storage operations + exact-object cleanup; Browser CORS NOT RUN |

No overlapping Prisma-generating scripts. Commands media diagnostics/smoke chạy trong process riêng, không mang MEDIA_STORAGE_PROVIDER=disabled của DB command; dùng existing API private config qua loader sẵn có, không ghi/print values. Opt-in `MEDIA_STORAGE_REAL_SMOKE` và safe test prefix được harness xác minh trước network. Không đổi config hoặc xin key mới.

### Assertions mới và local/test smoke

| Case | Evidence / outcome |
|---|---|
| Anonymous/Student/Teacher picker | HTTP401/403/403; existing current-identity guard, kể cả forged role claim |
| Query validation | page2/limit50/search trim được chuyển đúng; unknown level/ARCHIVED/limit51/page0/search101chars400 |
| Search/pagination | **55 B1 senses** cùng headword qua2 pages50+5, total55, không trùng/bỏ row; deterministic IDs; đầy đủ meaningVi/POS/example/entry headword/status |
| Accent/literal/meaning/empty | `cafe` tìm `café` theo collation local; tìm Vietnamese meaning đúng sense; `%_` literal; no-match200 data[] |
| Eligibility | A1, archived sense, active sense dưới archived entry và đã linked đều bị loại; PUBLISHED sense link được vào DRAFT topic, giữ PUBLISHED |
| Create/link/unlink/reorder | Response IDs từ entry/sense dùng trực tiếp; link201, duplicate409, missing404, levelMismatch400, archivedContent400; reorder PATCH200 và thứ tự GET đúng; unlink204 giữ sense |
| Race/capacity | Hai concurrent attach cùng sense →201+409, DB đúng1 link; max100 options empty, attach thêm400 maximumSenses |
| DRAFT/readiness | Đổi Topic level khi đã linked khác level400; publish thiếu readiness400; Topic status DRAFT/publishedAt null |
| Upload/finalize/cover | Real Nest + DB intent/finalize; intent.id/assetId chưa finalize không gắn được404; foreign ADMIN finalize404; missing bytes409; finalized IMAGE DRAFT gắn cover200; chưa review publish400 reviewRequired |
| Preview/approval/media library | Preview no-store200; explicit approve200, search IMAGE/APPROVED/metadata đúng asset; no-result[]; search quá dài400; AUDIO cover400; null tháo cover200; Topic vẫn DRAFT |
| Regression | Full auth/content/media/learning/publication/import/enrichment suites chạy cùng harness; existing upload signature/type/size/ownership/immutability/approval và provider gates giữ PASS |

Integration mới dùng AppModule/routes/controller/guards/service/repository/Prisma/real MariaDB. **Chỉ StorageProvider được thay bằng FakeStorageProvider**; test mô phỏng PUT bằng bytes tại pending key, rồi real MediaService kiểm/finalize/seal/persist/approve. Không mock picker/resolver/HTTP responses ở Next. Media records và Topic/Sense là dữ liệu test thật trong schema isolated; cleanup đã xác nhận. Đây không phải browser R2 E2E.

### Real R2 evidence riêng

Sau khi metadata-only chứng minh existing explicit smoke opt-in/prefix hợp lệ, chạy script hiện có với ảnh PNG fixture nhỏ, random key trong test prefix, conditional write không đè object cũ và cleanup đúng object. Stdout thật:

```text
R2 storage operations: PASS; exact-object cleanup: PASS. Browser CORS: NOT RUN.
R2 completed operations: PUT, HEAD_METADATA, SIGNED_GET_BYTES, UNSIGNED_GET_DENIED_400_AUTHORIZATION, DELETE_EXACT_KEY, HEAD_404
```

Unsigned400 được harness xác minh là error Authorization cụ thể của R2, không coi generic400 là proof private. Có real PUT, HEAD MIME/hash metadata, signed GET bytes và exact delete/HEAD404. Script storage-only, không app auth/DB/editorial write. Không log signed URLs, keys hoặc bucket. **Không ghép hai kiểm thử riêng thành tuyên bố browser/full-stack R2 E2E PASS.**

| Phần chưa chạy | Trạng thái |
|---|---|
| Browser UI của Gemini, upload qua browser CORS, full Topic editor journey | NOT RUN bởi Codex; cần Gemini tích hợp/kiểm thử |
| Dictionary/TTS/image generation providers | NOT RUN, ngoài phạm vi |
| Production DB/config changes, commit/push/deploy, Stage5 | NOT RUN, ngoài phạm vi |

## 6. Handoff Gemini và readiness

Backend additive sẵn sàng theo [contract](./TOPIC_EDITOR_UX_BACKEND_CONTRACT.md); không có backend blocker còn lại trong scope này. Phần browser/front integration còn phải xác nhận, không gọi toàn bộ UX DONE chỉ từ backend report.

1. Cover upload dùng component/client media hiện có: limits → request intent → signed PUT file+headers → finalize → dùng MediaAsset.id cho PATCH topic. Không dùng intent.id và không tự approve. Hiển thị pending upload/missing metadata/needs review; gỡ cover gửi null.
2. Media picker dùng GET media-assets type=IMAGE, status theo tab/policy và search/page/limit. Label dùng altText/source/attribution; private preview managed DRAFT qua preview route, APPROVED publicUrl qua gateway. Không fetch token tới R2 hoặc lưu signed URL lâu dài.
3. Sense picker dùng GET topic/:topicId/sense-options search/status/page/limit. Render entry.headword + meaningVi + POS + CEFR/status/example, key sense.id. Backend đã derive topic CEFR, không gửi `level`. Linked list từ Topic detail; sau create/link/unlink refetch topic và options.
4. Inline create entry → create sense với level Topic → link bằng returned IDs. Duplicate canonical entry409 thì chọn entry hiện có, không tạo giả. DRAFT linkable có cảnh báo readiness, không đồng nghĩa approved/published.
5. displayOrder lấy free slot từ topic detail; collision/race409 refetch/recompute; không nhận toàn bộ thứ tự như đã lưu nếu một request swap thất bại. IDs vẫn nằm trong JSON payload nhưng không cần admin nhập/copy.
6. Dùng actual HTTP status/top-level code cùng error.details.codes. Empty/no-result200 khác403/404/409; không tự publish/unpublish hoặc nới CEFR để làm lỗi biến mất.

No migration, no env change, no breaking endpoint change. Live storage transport đã smoke thật; business integration đã kiểm trên Nest/DB thật với storage boundary giả lập; browser integration vẫn thuộc Gemini.
