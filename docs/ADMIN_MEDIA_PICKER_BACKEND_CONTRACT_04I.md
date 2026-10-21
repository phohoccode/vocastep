# Admin media picker — backend contract 04I

2026-10-21, source hiện tại trong `apps/api` (không suy ra từ báo cáo cũ). Codex sở hữu tài liệu này; Gemini dùng cho Entry Audio / Sense Image. **Không cần endpoint/DTO mới**. Base `/api/v1`, không version header.

## Auth và envelope

Mọi `/admin/**` cần AUTH_ENABLED, bearer access token và user ACTIVE/ADMIN kiểm tra từ DB mỗi request. JWT role/body userId không cấp quyền. Writes cần `Origin=WEB_ORIGIN`, từ chối `Sec-Fetch-Site: cross-site`. Media library và preview là shared ADMIN; **intent/finalize/cancel chỉ owner**. Public byte gateway bên dưới chỉ trả media đủ review.

Success `{success:true,message:"Request completed successfully",data,meta?}`; error `{success:false,message,error:{code,details:[{field,codes,messages}]},requestId}`; `X-Request-ID` header. Validation/unknown fields HTTP400. Không lồng thêm envelope. `204` không body.

## Tìm và chọn media

`GET /admin/media-assets?type=AUDIO&status=DRAFT&search=voice&page=1&limit=50`

`AdminMediaQueryDto` extends `PaginationDto`: `type` optional IMAGE/AUDIO; `status` optional DRAFT/APPROVED/ARCHIVED (không có PENDING); `search` optional string, trim max100, NFC. Từ04M, OR giữa **ID prefix** (gồm full ID) và literal substring trên **altText OR locale OR accent OR source OR license OR attribution**. Không tìm theo filename/key/URL; `%`, `_`, backslash là literal. Case/accent theo DB collation. Query rỗng/bỏ search không lọc text. Null/object/array sai kiểu bị400. Xem [04M contract](./MEDIA_STUDIO_04M_API_CONTRACT.md) cho mapping Media Studio; filter/order/envelope cũ không đổi.

Page1..100000, default1; limit1..50, default20. Stable sort cố định `createdAt DESC, id ASC`; không hỗ trợ cursor/sort/orderBy/nextCursor. Page vượt cuối trả200 data[]. `meta={page,limit,total,totalPages}`, totalPages0 khi không có kết quả. Đọc tất cả pages thay vì chỉ50 đầu. Offset pagination không cam kết snapshot xuyên nhiều HTTP requests khi media được thêm/xóa đồng thời; refresh/restart trang khi library thay đổi.

Ví dụ projection các field picker dùng (response còn có những field AdminMediaDto liệt kê bên dưới):

```json
{
  "success": true,
  "message": "Request completed successfully",
  "data": [
    {
      "id": "audio-fixture",
      "type": "AUDIO",
      "status": "DRAFT",
      "publicUrl": null,
      "mimeType": "audio/wav",
      "byteSize": 12,
      "altText": null,
      "locale": "en-GB",
      "accent": "British English",
      "source": "Self-authored voice recording",
      "attribution": "Recording author",
      "license": "Operator rights assertion",
      "createdAt": "2026-10-21T00:00:00.000Z",
      "reviewedAt": null
    }
  ],
  "meta": { "page": 1, "limit": 50, "total": 1, "totalPages": 1 }
}
```

Actual metadata: `id,type,status,publicUrl,storageKey,mimeType,storageProvider,storageScope,byteSize,sha256,altText,locale,accent,source,attribution,license,reviewedById,reviewedAt,rejectionReason,createdAt,updatedAt`. Nullable theo Prisma/Swagger. **Không có filename/title persisted**, không có MediaImage/MediaAudio model riêng: một `MediaAsset` + type. Dùng altText (ảnh), source/attribution + locale/accent (audio) làm nhãn; ID là selection value nội bộ. Existing ADMIN metadata có object `storageKey` và scope hash, không phải API key/secret và không cấp quyền bucket; UI không xây URL từ chúng. Không có storage access/secret key trong response.

Không có `GET /admin/media-assets/:id` hoặc standalone `GET /admin/vocabulary-senses/:id`. Lấy selection hiện tại bằng `GET /admin/vocabulary-entries/:entryId`: `pronunciationAudioId`, `pronunciationAudio`, `senses[].imageMediaId`, `senses[].imageMedia` đã include. Không phải tải cả library để resolve ID đang chọn. PATCH response là entry/sense scalar fields; refetch GET entry để có nested media sau thay đổi.

List dùng một findMany có skip/take <=50 và một count, không include quan hệ/per-media query. Index hiện có `(type,status)` phục vụ scope picker; search contains là residual substring scan trong scope, không phải full-text index. Tránh fetch tất cả rows/client filtering; không thêm migration/index khi chưa có bằng chứng hiệu năng. Cần đo lại khi dữ liệu lớn vượt phạm vi fixture100+; không cam kết latency production.

## Preview / nghe thử

- Managed `storageProvider=s3`: `GET /admin/media-uploads/:assetId/preview` →200 `{success:true,message,data:{url}}`, `Cache-Control:no-store`. Được dùng với IMAGE và AUDIO đã finalize; không giới hạn APPROVED ở admin preview. Backend kiểm asset tồn tại, managed pointer và storage scope. Không truyền intent ID.
- URL là signed GET **60 giây**, S3 response override inline/private/no-store; chỉ giữ trong memory, không persist/log. Nếu ảnh/audio request hết hạn hoặc lỗi, lấy preview URL mới qua endpoint rồi thử lại có giới hạn; storage HTTP403 không phải envelope của Nest. Không có refresh token cho preview, không có `expiresAt` field trong preview response.
- Approved managed media có `publicUrl` trỏ API gateway `/api/v1/media-assets/:assetId`. GET này trả **bytes**, MIME tương ứng, no-store/nosniff/no-referrer, không JSON/redirect/bucket URL. Chỉ APPROVED + reviewer/time và managed pointer hợp lệ, còn lại404. Không có Range/download filename API; dùng full GET theo flow hiện có.
- External/manual asset (`storageProvider=null`): preview endpoint404; dùng HTTPS `publicUrl` hiện hữu nếu có. Không rewrite thành R2 URL, không giả tạo URL khi missing.
- API CORS theo WEB_ORIGIN; browser signed PUT/GET còn phụ thuộc bucket CORS owner đã cấu hình. Gửi bytes/storage request chỉ với ticket headers, không bearer/cookie ứng dụng. Không sửa bucket policy trong task này.

## Upload có sẵn — cùng flow cho IMAGE/AUDIO

1. `GET /admin/media-uploads/limits` → `{imageBytes,audioBytes,imageTypes,audioTypes}`. Default5MiB/25MiB, cấu hình ceiling10MiB/50MiB. Image PNG/JPEG/WebP; audio MP3 (`audio/mpeg`), WAV (`audio/wav`), Ogg (`audio/ogg`). Không SVG/TTS/image generator.
2. `POST /admin/media-uploads/intents` (`UploadIntentDto`) →201 `{id,expiresAt,url,headers}`, no-store. `id` là **intent ID**, không phải MediaAsset.id. Required: requestId UUIDv4; type; filename max120 không slash/backslash/control; mimeType max120 phải đúng extension+allowlist; byteSize integer>0 trong limit; sha256 lowercase64hex của bytes; source max255, attribution max500, license max120 (nonblank sau trim). IMAGE cần altText max255 nonblank; AUDIO cần locale max20 và accent max60 nonblank. Không gửi storageKey/status/url/owner.
3. Browser PUT `ticket.url`, raw bytes + exact ticket.headers (`Content-Type`, `x-amz-meta-sha256` trong provider thật; browser tự gửi signed Content-Length). Ticket TTL configurable60..900s, default300. Không parse PUT response như API envelope. Retry create với cùng requestId và **cùng nội dung/metadata** sẽ dùng lại intent; thay nội dung cần UUID mới, mismatch409.
4. `POST /admin/media-uploads/intents/:intentId/finalize` body `{}` →200 **MediaAsset DRAFT**, `publicUrl=null`, reviewer/time null. Backend verifies HEAD/GET MIME+size+SHA256+signature, seal immutable key rồi transaction tạo asset+audit. Chỉ dùng **response.data.id** để chọn/gắn. Before successful finalize không có MediaAsset trong list; pending intent hoặc reserved assetId không link được404. Finalize retry trả cùng asset, không duplicate.
5. Hỏng upload/expired: `POST .../intents/:id/cancel` body `{}` →204; owner-scoped, persisted cancellation + exact pending/verified-key cleanup, retry được khi provider lỗi. `GET .../intents` trả own latest100 unfinalized `{id,expiresAt,cancelled}`, không phải library. Verification fail không tạo editorial media; intent giữ để retry/cancel. Crash/lost cleanup có thể để pending object; dùng cancel retry/retention policy hiện tại, không tuyên bố zero orphan. Finalized asset không cancel được409.

Audio payload minh họa cho fixture12 byte ASCII `RIFF0000WAVE` (header kiểm thử, không phải bản thu học tập có thể nghe). SHA256/size phải tính từ file thật, không copy fixture values để upload nội dung khác:

```json
{
  "requestId": "93d82e21-a242-4bb7-9982-41eaad48dfb0",
  "type": "AUDIO",
  "filename": "voice.wav",
  "mimeType": "audio/wav",
  "byteSize": 12,
  "sha256": "3bd4b526023a3158211405d1c6391501cea84cd62b7ad000a493740b03e14f81",
  "source": "Self-authored recording",
  "attribution": "Recording author",
  "license": "Operator rights assertion",
  "locale": "en-GB",
  "accent": "British English"
}
```

## Gắn / thay / bỏ liên kết

| Mục tiêu    | Route                                      | Body chỉ field cần đổi                         |
| ----------- | ------------------------------------------ | ---------------------------------------------- |
| Entry audio | PATCH `/admin/vocabulary-entries/:entryId` | `{"pronunciationAudioId":"selected-audio-id"}` |
| Sense image | PATCH `/admin/vocabulary-senses/:senseId`  | `{"imageMediaId":"selected-image-id"}`         |
| Unlink      | Cùng route                                 | Field tương ứng **null**                       |
| Preserve    | Cùng route                                 | Bỏ field khỏi body                             |
| Replace     | Cùng route                                 | Field tương ứng với ID khác                    |

HTTP200 trả scalar Entry/Sense trong envelope. `AdminEntryPatchDto` / `AdminSensePatchDto` cho ID string matching `^[A-Za-z0-9_-]{1,30}$` hoặc null; `""`, whitespace, number/object/array không hợp lệ. Không gửi MediaAsset object, type/status/role/entryId hoặc toàn bộ GET object. Server kiểm entity tồn tại, media tồn tại và **đúng type**. Media ID thay cho entity ID trên route vẫn404; đúng syntax không có nghĩa đúng model.

Policy hiện hữu trong `AdminService.mediaLink`: **DRAFT/APPROVED/ARCHIVED đều có thể gắn đúng loại để biên tập**, chỉ kiểm existence/type. ARCHIVED = rejected, không coi ready; không có PENDING. Không tự thêm restriction APPROVED-only từ helper text cũ. Publication gate mới yêu cầu APPROVED + reviewer/time + URL + source/license/attribution + altText hoặc locale/accent. Không đổi policy này trong04I. Default UI có thể lọc APPROVED, nhưng phải mô tả upload DRAFT cần duyệt, và không gắn nhãn approved khi vừa upload.

PATCH entry/sense giữ headword/IPA/meaning/CEFR khi không gửi các field đó, **status được đưa về DRAFT theo lifecycle hiện có** (kể cả standalone PUBLISHED/ARCHIVED). Đây là review reset đã có; không cam kết status luôn bất biến. Nếu entity là dependency của PUBLISHED topic thì409 `unpublishRequired`, mutation không xảy ra; UI không tự unpublish. Media status/review và topic status không đổi khi link/unlink; không tự approve/publish. Cùng ID PATCH lại200, một FK được thay thế, không duplicate record/audit body. Không có optimistic version/If-Match; conflicting concurrent edits có thể last-writer-wins khi không gặp transaction conflict. Refetch sau mutation/error; không cam kết stale-editor conflict detection mới.

## Error mapping chính xác

| Trường hợp                                                                       | HTTP / error.code / details                                                                                          |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Anonymous/expired token                                                          | 401 UNAUTHORIZED                                                                                                     |
| STUDENT/TEACHER hoặc origin sai/cross-site                                       | 403 FORBIDDEN; user inactive/missing identity hoặc invalid token401 UNAUTHORIZED                                     |
| Auth/storage tắt                                                                 | 503 SERVICE_UNAVAILABLE (auth) / STORAGE_NOT_CONFIGURED (storage)                                                    |
| page0/limit0/51, page nonnumeric, unknown cursor/sort, type/status sai (PENDING) | 400 VALIDATION_ERROR, field/code `page`/`limit`:min/max/isInt; type/status:isEnum; unknown:whitelistValidation       |
| Malformed media FK                                                               | 400 VALIDATION_ERROR trên pronunciationAudioId/imageMediaId; string/matches (matches được safe mapper trả `invalid`) |
| Wrong type                                                                       | 400 VALIDATION_ERROR, field **mediaId**, code **mediaTypeMismatch**                                                  |
| Missing/wrong entity, missing media, unmanaged preview, unapproved public bytes  | 404 NOT_FOUND, details[]                                                                                             |
| DRAFT/ARCHIVED chưa đủ publish                                                   | Link vẫn200 theo policy; publish400 VALIDATION_ERROR với reviewRequired/publicUrlRequired/...; public GET404         |
| Published dependency edit                                                        | 409 CONFLICT, field topics code unpublishRequired                                                                    |
| Unique/transaction conflict                                                      | 409 CONFLICT, duplicate/concurrentChange; không có version-conflict API riêng                                        |
| Missing/foreign/cancelled intent                                                 | 404 UPLOAD_INVALID_INTENT                                                                                            |
| Expired intent                                                                   | 410 UPLOAD_EXPIRED; signed URL expiry phía bucket là response bucket, không mã này                                   |
| Missing uploaded bytes                                                           | 409 UPLOAD_MISSING_OBJECT                                                                                            |
| Type/extension / size / hash/metadata/signature                                  | 415 UPLOAD_UNSUPPORTED_TYPE /413 UPLOAD_SIZE_EXCEEDED /400 UPLOAD_METADATA_MISMATCH                                  |
| Replay khác metadata / scope / finalized cancel                                  | 409 UPLOAD_CONFLICT                                                                                                  |
| Provider unavailable                                                             | 503 STORAGE_PROVIDER_FAILURE; không raw SDK details                                                                  |
| Quota / rate                                                                     | 429 UPLOAD_QUOTA_EXCEEDED / TOO_MANY_REQUESTS; create10/min/IP, other upload routes30/min/IP                         |

Source authorities: `admin.controller.ts`, `admin.dto.ts`, `admin.service.ts` (`mediaLink`, `patchEntry`, `patchSense`, `listMedia`), `admin.repository.ts` (`entry`, `listMedia`), `media.controller.ts`, `media.dto.ts`, `media.service.ts`, `media.repository.ts`, `storage.provider.ts`, `public-media.controller.ts`, `configure-app.ts`, `schema.prisma`. Kết quả execution và giới hạn trong [report04I](./ADMIN_MEDIA_PICKER_BACKEND_REPORT_04I.md).
