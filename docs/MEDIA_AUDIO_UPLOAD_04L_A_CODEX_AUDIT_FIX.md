# Audio upload R2 — 04L-A Codex audit / handoff

2026-10-21 (Asia/Saigon). Branch `main`, HEAD `ef16acf`; worktree duy nhất `E:/Project/VocaStep`, Git sạch trước task. Codex sở hữu backend/tests/report, frontend chỉ đọc. Không commit/push/deploy hoặc sửa cloud CORS. Không có bằng chứng backend runtime defect để sửa validator/signature một cách suy đoán.

## Handoff sớm cho Gemini

**Current SignedPutUploadContract không đổi:** `POST /api/v1/admin/media-uploads/intents` trả201 envelope data `{id,expiresAt,url,headers}`; PUT raw **File**, headers JavaScript chỉ `Content-Type` và `x-amz-meta-sha256` từ ticket. Actual SDK signing set: `content-length;content-type;host;x-amz-meta-sha256`; browser/transport tự tạo length=file.size và host, **không** thêm Content-Length bằng JavaScript hoặc đổi sang FormData. Sau PUT2xx mới POST `/api/v1/admin/media-uploads/intents/:id/finalize` `{}`. Finalize200 MediaAsset AUDIO/DRAFT, không auto-link/approve. APPROVED-only library không hiển thị DRAFT; cần refetch đúng status/highlight response asset.

Live observations trong task này, không dùng report cũ làm proof:

- `media-diagnostics`: apiValid/mediaValid/smokeValid/gatewayPathValid=true, invalidFields{}, networkRequests0; configuration hiện tại có explicit smoke opt-in+test prefix hợp lệ. Không in values.
- `pnpm --filter @vocastep/api media:smoke:r2`: **PASS**, exact-object cleanup PASS; PUT/HEAD/signed GET/unsigned denial/delete-exact/HEAD404. Đây là existing isolated-prefix **image storage smoke**, chưa chứng minh audio picker/browser.
- Read-only exact-origin preflight probe: **OPTIONS204**, origin `http://localhost:3000` khớp, PUT allowed, cả `content-type` và `x-amz-meta-sha256` allowed. Clock difference theo response Date khoảng1 giây. Không tạo object trong probe này.
- `GetBucketCors` với credentials hiện có: **403 AccessDenied**. Đã thấy effective response cho request cụ thể, **chưa đọc được toàn policy**; không sửa policy/permission. Không thêm wildcard origins/headers.
- Exact current signer probe: Content-Type matches=true, metadata header present=true, expiry300s, host/bucket path matches configured=true; chỉ in booleans/header names, không URL/key/hash/signature.
- Audio transport probe hiện tại: cả `audio/mpeg`, `audio/wav`, `audio/ogg` đều PUT200, HEAD khớp MIME/length/hash metadata; sai MIME, metadata hash, byteSize và URL hết hạn đều403; exact-object DELETE + HEAD404 PASS cho cả3. Đây là Node HTTP transport trên prefix smoke đã opt-in, không phải browser hoặc API finalize thật. Probe thêm signed `If-None-Match: *` để bảo vệ collision; không thay contract upload của app. Synthetic format headers không chứng minh playback.
- Chỉ có quyền/opt-in được kiểm tra cho prefix smoke hiện có; không chứng minh bucket là dedicated dev/test bằng inventory/tên bucket. Không ghi ngoài prefix smoke, không thử trực tiếp pending/verified của app và không đổi cấu hình cloud. Không suy ra quyền chạy production E2E từ smoke opt-in.

**Ưu tiên kiểm chứng phía frontend:** MediaUpload form `onSubmit` chỉ preventDefault; EditorForm ancestor cũng có onSubmit. Dialog là React portal nhưng event vẫn bubble theo React tree. Có thể submit upload kích hoạt save parent→PATCH entry/sense→refresh/remount→cleanup `abort.current?.abort()` làm XHR canceled. Đây là **giả thuyết có source evidence, chưa gọi root cause đã tái hiện**; Gemini cần trace submit target/currentTarget, parent PATCH/remount và AbortSignal trước/đúng lúc hủy, trong đường picker thật. Không cần suy ra Content-Length sai hoặc bỏ signed checks để xử lý triệu chứng canceled.

Source đọc: `apps/web/src/features/admin/media-upload.tsx` (form submit + cleanup + putFile/finalize order), `admin-controls.tsx:EditorForm` submit, `admin-media-field.tsx` (picker dưới field/form), `admin-media-picker-modal.tsx` (portal upload tab), `apps/web/src/lib/media-upload.ts` (raw xhr.send(file), required headers, abort listener). [React portal docs](https://react.dev/reference/react-dom/createPortal) xác nhận event propagation theo React tree. Source inspection không thay cho trace của request screenshot.

## Audit backend / contract thực tế

Authoritative existing contract: [MEDIA_STORAGE.md](./MEDIA_STORAGE.md), [ADMIN_MEDIA_PICKER_BACKEND_CONTRACT_04I.md](./ADMIN_MEDIA_PICKER_BACKEND_CONTRACT_04I.md). Không tạo contract file hoặc upload API mới. Instructions/conventions: AGENTS.md, README, UI docs/resources, API manifest; source: `apps/api/src/media/{media.controller,media.dto,media.service,media.repository,storage.provider,public-media.controller,media-error}.ts`, media config, admin guard/service/media relations và tests hiện hữu được đối chiếu.

| Giai đoạn         | Request/response thực tế                                                                                                                                        | Validation / semantics                                                                                                                                                                       |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Intent            | POST `/api/v1/admin/media-uploads/intents`;201 `{success,message,data:{id,expiresAt,url,headers}}`, no-store                                                    | Current ACTIVE ADMIN + trusted Origin; UploadIntentDto; id là intent ID, không media ID                                                                                                      |
| Audio fields      | requestId UUIDv4; type AUDIO; filename; mimeType; byteSize; sha256; source; attribution; license; locale; accent                                                | MP3 `audio/mpeg`, WAV `audio/wav`, OGG `audio/ogg`; extension case-insensitive; metadata nonblank; lowercase64hex hash; default25MiB audio/config max50MiB                                   |
| Signing           | SDK PutObject, configured HTTPS R2 endpoint/auto region/path-style bucket, owned random pending key, expiry remainder of intent                                 | ContentType=mimeType, ContentLength=byteSize, metadata.sha256=declared hash. UNSIGNED-PAYLOAD không bỏ integrity: finalize recompute SHA256 từ bytes                                         |
| Browser PUT       | `PUT ticket.url`, raw File + exact ticket.headers, credentials false                                                                                            | JS không set forbidden Content-Length/Host; XHR sets120s timeout. Không đọc ETag, không cần ExposeHeaders ETag cho flow hiện tại                                                             |
| Finalize          | POST `/api/v1/admin/media-uploads/intents/:id/finalize`, body `{}`,200 MediaAsset                                                                               | Owner/scope/expiry/cancel checks; HEAD size/MIME + bounded GET byte length/hash/header signature; immutable verified key; DB asset+audit transaction; failed verification không create media |
| Replay/session    | Same requestId + identical metadata reuses outstanding intent; changed input/finalized state409; successful finalize replay same media                          | Không sinh key/session mới khi state cũ còn chưa rõ; after cancel/expiry có thể cần new UUID theo active checks; canceled intent không finalize kể cả late PUT                               |
| Library           | GET `/api/v1/admin/media-assets?type=AUDIO&status=DRAFT&page=1&limit=50`                                                                                        | Uploaded media DRAFT; APPROVED query empty không chứng minh upload failed. Pagination/metadata/admin guard giữ nguyên                                                                        |
| Preview           | GET `/api/v1/admin/media-uploads/:assetId/preview` →200 `{url}`, no-store                                                                                       | Signed GET60s cho finalized managed media; không dùng intent ID; URL chỉ giữ memory                                                                                                          |
| Attach            | PATCH `/api/v1/admin/vocabulary-entries/:id` `{pronunciationAudioId:assetId}`; null unlink                                                                      | Existing media phải AUDIO; DRAFT gắn editing được nhưng chưa publish-ready; protected published dependencies409                                                                              |
| Approval/delivery | Explicit POST `/admin/media-assets/:id/approve`; public GET `/api/v1/media-assets/:id` chỉ reviewed APPROVED bytes                                              | Upload không tự duyệt/publish; giữ provenance/license/attribution, reviewer/time, readiness và audit                                                                                         |
| Recovery/cancel   | GET `/admin/media-uploads/intents`; POST `/.../intents/:id/cancel` `{}` →204                                                                                    | Own latest100 unfinished; cancellation persists + exact-key cleanup; finalized cancel409, retry cleanup được; không bucket wipe                                                              |
| Finalize errors   | missing object409 `UPLOAD_MISSING_OBJECT`; mismatch400 `UPLOAD_METADATA_MISMATCH`; expired410 `UPLOAD_EXPIRED`; canceled/other owner404 `UPLOAD_INVALID_INTENT` | Error envelope theo API filter; không tạo asset khi các check này thất bại; storage unconfigured/provider failure503                                                                         |

Không ghi actual bucket/endpoint/account/key/token/hash/signature/file bytes vào report. Các values trong table là field names/semantics, không copy network credentials.

## Phân định nguyên nhân / layer

| Layer / giả thuyết              | Evidence hiện tại                                                                                                      | Kết luận                                                                                                                   |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Backend intent / auth/config    | 201 trong report người dùng; safe diagnostics PASS; current controller/guards đúng                                     | Chưa có defect request intent được chứng minh                                                                              |
| Signature header mismatch       | SDK đúng4 signed headers,2 JS-required headers; actual preflight accepts2 header names; same signer storage smoke PASS | Không bỏ Content-Length signing chỉ vì JS không được đặt header. Cần actual network header/body trace để kết luận mismatch |
| CORS missing PUT/custom headers | Live OPTIONS204 exact-origin returns required permits; full policy read403                                             | Request probe hoạt động hiện tại; không kết luận policy toàn bộ/other origins/browser request thực tế PASS                 |
| Clock/expiry                    | Current signed TTL300s, server Date skew~1s                                                                            | Không tái hiện current expiry; screenshot/session cũ chưa có timestamps/trace                                              |
| Frontend abort/unmount          | Screenshot canceled0B; current cleanup abort và portal submit source path                                              | Hypothesis ưu tiên Gemini tái hiện; không tự sửa frontend                                                                  |
| Failed PUT→fake success         | MediaService verifies stored object, failed/cancelled sessions create no asset in regressions                          | Backend không tin client-only uploaded flag                                                                                |
| Empty APPROVED library          | Finalize creates DRAFT; picker default APPROVED                                                                        | Có thể là filter semantics; không đủ bằng chứng PUT failed/succeeded                                                       |

Không có HAR/console/net trace gốc đính kèm để phân biệt xhr.abort, net::ERR_*,403 signature hoặc preflight trong screenshot. **Screenshot không đủ để chốt root cause.**

## Backend changes / regression

Runtime/API/Prisma/config không đổi. Chỉ thêm18 tests vào:

- `apps/api/src/media/storage.provider.spec.ts`:3 MIME audio; exact signed set, exact required header values/names, UNSIGNED-PAYLOAD/TTL; không đưa Content-Length vào JS header map và không snapshot signed URL.
- `apps/api/src/media/media.service.spec.ts`:MP3/WAV/OGG, uppercase allowed extensions, failed PUT absent object, success DRAFT/idempotent finalize; stored MIME/size/hash mismatch bị400 trước seal/create; cancel/expired intent không finalize kể cả late bytes; public delivery/approved projection vẫn bị chặn.

Audio byte fixtures là synthetic format-header fixtures trong tests, không phải file người dùng/không chứng minh decoder/playback. Không in bytes vào report hoặc snapshot.

Targeted command đã chạy:

```powershell
$env:NODE_ENV='test'
$env:MEDIA_STORAGE_PROVIDER='disabled'
pnpm --filter @vocastep/api test --testPathPatterns='(media.service|storage.provider).spec'
```

Output:2 suites/53 tests PASS,2.73s, exit0. Kết quả đầy đủ trong task này:

| Check                                            | Command / evidence                                                                                                                                | Result                                                                                               |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Backend unit                                     | `pnpm --filter @vocastep/api exec jest --runInBand`                                                                                               | **PASS** 32 suites /413 tests,10.732s, exit0                                                         |
| Backend HTTP integration                         | `pnpm --filter @vocastep/api exec jest --config ./test/jest-e2e.json --runInBand`                                                                 | **PASS** 19 suites /678 tests,31.243s, exit0                                                         |
| Guarded local DB status                          | `pnpm db:status:learning-test`                                                                                                                    | **PASS** isolated local MariaDB,11 migrations/checksums, empty app tables before suite               |
| Real Prisma/HTTP persistence                     | `pnpm db:test:learning-test`                                                                                                                      | **PASS** 83 tests,0fail/skip/cancel,41.49s; fixture rows removed; migration history/checksums intact |
| Lint                                             | `pnpm --filter @vocastep/api lint`                                                                                                                | **PASS** exit0, no warnings                                                                          |
| TypeScript                                       | `pnpm --filter @vocastep/api exec tsc --noEmit`                                                                                                   | **PASS** exit0                                                                                       |
| Build + Prisma generate                          | `pnpm --filter @vocastep/api build`                                                                                                               | **PASS** exit0                                                                                       |
| Safe diagnostics                                 | `pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json scripts/media-diagnostics.ts`                                                | **PASS** validation booleans; networkRequests0                                                       |
| Real R2 image storage                            | `pnpm --filter @vocastep/api media:smoke:r2`                                                                                                      | **PASS** storage operations and exact-object cleanup; browser CORS NOT RUN by this script            |
| Real R2 audio transport                          | Temporary `.local-e2e/04l-audio-verify.ts`, command below; script removed after execution                                                         | **PASS** three MIME cases, PUT200, HEAD matches, four negative403 cases each, cleanup PASS, exit0    |
| Exact-origin HTTP preflight                      | Temporary read-only probe: OPTIONS with `Origin: http://localhost:3000`, requested method PUT, requested headers `content-type,x-amz-meta-sha256` | **PASS**204 with matching allow-origin/method/headers; not an actual browser capture                 |
| Full bucket CORS policy read                     | Read-only SDK GetBucketCors                                                                                                                       | **BLOCKED**403 AccessDenied; effective exact preflight response verified above                       |
| Browser audio picker to R2/finalize/link/refresh | Gemini interactive acceptance                                                                                                                     | **NOT RUN by Codex**; no measured successful browser journey supplied at handoff                     |

Unit/HTTP used `NODE_ENV=test`, `MEDIA_STORAGE_PROVIDER=disabled`. DB commands also used existing guarded target with both explicit confirmation variables; no normal development database reset:

```powershell
$env:NODE_ENV='test'
$env:MEDIA_STORAGE_PROVIDER='disabled'
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_f04a38c912b7'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
pnpm db:status:learning-test
pnpm db:test:learning-test
```

Live R2 commands ran separately using existing `.env` smoke opt-in/prefix (no override of provider to disabled). Audio probe command:

```powershell
pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json .local-e2e/04l-audio-verify.ts
```

Temporary probe used current SDK/client, same MIME/length/sha metadata signing rules, fresh cryptographic keys only under guarded smoke prefix, 60s URL TTL, an already-expired signing time for the negative case, bounded requests and exact-key cleanup/HEAD404. No bucket listing or cloud configuration writes. An earlier temporary audio attempt's terminal output was unavailable after context rollover, so it is not counted as PASS; the explicit verification above is the observed result. Temporary scripts are removed, not committed. Expected HTTP error-path logs occurred in the passing integration suite; no raw storage errors/signatures are retained.

Concurrent worktree observation: frontend files and its browser test changed during backend checks. Codex did not author, format, revert or validate those edits; the abort hypothesis above describes the audited starting code. No Gemini final report or browser trace was present in `docs/*04L*` at handoff. Backend evidence must not be presented as validation of those concurrent frontend changes.

## Cloud-side CORS handoff — không tự áp dụng

Current exact-origin preflight đã thành công, **chưa có bằng chứng cần đổi policy**. Nếu Gemini đo request thật từ designated test bucket bị missing permissions, owner đối chiếu minimal policy ví dụ sau (không thêm wildcard; chỉ thêm origins thực tế được duyệt):

```json
[
  {
    "AllowedOrigins": ["http://localhost:3000"],
    "AllowedMethods": ["PUT", "GET"],
    "AllowedHeaders": ["Content-Type", "x-amz-meta-sha256"],
    "MaxAgeSeconds": 300
  }
]
```

Không cần ETag expose vì current uploader không đọc nó. Không đặt Content-Length/Host bằng JS hoặc thêm chúng vào allowed headers để chữa preflight sai. Test browser ở port/origin khác cần whitelist origin chính xác riêng, không `*`. Giữ các rule cần cho consumer khác; đây không phải lệnh replace policy hiện hữu.

Official references (đã đọc hiện tại): [Cloudflare CORS](https://developers.cloudflare.com/r2/buckets/cors/), [SDK v3 configuration](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/), [presigned URL MIME/signature](https://developers.cloudflare.com/r2/api/s3/presigned-urls/), [R2 troubleshooting](https://developers.cloudflare.com/r2/platform/troubleshooting/), [MDN forbidden headers](https://developer.mozilla.org/en-US/docs/Glossary/Forbidden_request_header), [React portals](https://react.dev/reference/react-dom/createPortal). Các tài liệu giải thích protocol, không thay evidence app path.

## Acceptance / remaining blockers

**CONDITIONAL — chưa GO.** Backend protocol, storage smoke và exact OPTIONS probe có evidence; full user journey chưa được chứng minh. Gemini phải trace request thật (giữ signed URL/token/key/bytes riêng tư), xác nhận browser PUT2xx→finalize200→AUDIO/DRAFT discoverable→attach đúng field/policy→refresh còn media và không có unexpected parent save/abort. Không coi Node smoke hoặc mocked PUT là browser E2E. Không đổi cloud policy hoặc mở bucket/headers rộng để né abort.
