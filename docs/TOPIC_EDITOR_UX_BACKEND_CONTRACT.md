# Topic Editor UX — backend integration contract (04F-A)

2026-10-21. Source: Nest AdminController/AdminService, MediaController/MediaService, Prisma and PublicationService. Backend base local `http://localhost:3001/api/v1`; web may use its existing same-origin proxy. All routes below exist in source; 04F additions passed real Nest/isolated DB checks; live R2 storage smoke also passed (browser integration is separate). No frontend changes are owned by Codex.

All `/admin/**` routes require enabled auth, bearer token with current ACTIVE ADMIN identity. Writes need Origin=WEB_ORIGIN and reject cross-site Fetch Metadata. Content/media library is shared among ADMINs; upload intents are owner-scoped. IDs are technical keys hidden by the picker, not user-entered labels. Standard success `{success:true,message,data,meta?}`; failure `{success:false,message,error:{code,details:[{field,codes,messages}]},requestId}`. A 204 has no body. Page queries: `page=1`, `limit=20`, max limit50, max page100000; `meta={page,limit,total,totalPages}`. Follow pages beyond50; no cursor.

## Topic and sense picker

| Action | Actual route / request | Result |
|---|---|---|
| Topic detail | GET `/admin/topics/:id` | Topic fields, coverMedia, ordered `vocabulary[]`; each link has vocabularySenseId, displayOrder, note, vocabularySense with entry/media |
| Save topic/cover | PATCH `/admin/topics/:id` with changed fields `slug,title,description,cefrLevel,displayOrder,coverMediaId` | Topic stays DRAFT. Set coverMediaId to finalized MediaAsset.id; null removes; omit preserves. Empty string is invalid |
| Eligible sense picker **04F additive** | GET `/admin/topics/:topicId/sense-options?search=...&status=DRAFT&page=1&limit=20` | Flat paginated sense rows, with `id,entryId,meaningVi,partOfSpeech,definitionEn,exampleSentence,exampleTranslationVi,cefrLevel,status,entry` (entry contains id/headword/status/ipa etc.) |
| Legacy entry search | GET `/admin/vocabulary-entries?search=...&status=DRAFT&page=1&limit=20` | Paginated entries with sense summaries. Status filters entry, not sense; no CEFR query. Use the topic picker for authoritative eligible senses |
| Entry detail | GET `/admin/vocabulary-entries/:id` | Entry plus senses (including POS/examples) and editorial media |
| Create word | POST `/admin/vocabulary-entries` `{headword,ipa?}` | 201 DRAFT entry with id; normalizedHeadword computed server-side |
| Create meaning | POST `/admin/vocabulary-entries/:entryId/senses` `{meaningVi,cefrLevel,definitionEn?,partOfSpeech?,exampleSentence?,exampleTranslationVi?}` | 201 DRAFT sense with id/entryId. Attach an image later with PATCH /admin/vocabulary-senses/:id (imageMediaId). No automatic approval/link |
| Link selection | POST `/admin/topics/:topicId/vocabulary` `{vocabularySenseId:<selected sense.id>,displayOrder:<free integer>,note?}` | 201 association. Revalidates current topic/sense/entry/level/capacity/duplicate in a Serializable transaction |
| Reorder/note | PATCH `/admin/topics/:topicId/vocabulary/:associationId` `{displayOrder?,note?}` | associationId is sense ID within topic composite key. Unique order0..100000; choose an unused slot |
| Unlink | DELETE same association path | 204; removes link, preserves entry/sense |

Picker query `search` trimmed max100, literal substring of headword OR Vietnamese meaning; NFC normalized. Case/accent matching follows current MySQL collation, no transliteration/fuzzy search promise. `%`, `_`, backslash are literal, not wildcards. `status` optional DRAFT/PUBLISHED filters sense; level is derived from Topic, never trusted from query. Unknown params (including `level`) rejected400. Stable selection key = sense.id, not headword; one word can have multiple senses/levels.

Picker returns only unlinked senses of topic CEFR, sense+entry DRAFT/PUBLISHED. Topic must be DRAFT, otherwise409 draftRequired. Missing topic404. Capacity100 gives empty options (total0); Topic detail tells UI current count. Linked senses remain in Topic detail, not in options. Picker eligibility is a read snapshot; attachment always rechecks. A published sense/entry may be linked to a DRAFT topic without changing its publication status. ARCHIVED excluded. New entry/sense can be created inline then selected using response IDs; refetch picker after link/create.

Display order is explicit in the existing API. UI can compute `max(existing displayOrder)+1` from Topic detail if within100000. Collisions/concurrent changes409 require refetch/recompute, not silent overwrite. Swap needs unused temporary slot via existing PATCH operations; there is no atomic full-list reorder endpoint or optimistic version field. Each operation is atomic and audited; a multi-request swap can partially succeed, so refetch after failure. No idempotency key for these legacy editorial operations: duplicate link409, duplicate canonical headword409. Reuse existing matching entry after duplicate response; don't invent a successful result.

## Cover upload / media library

Reuse existing intent → signed PUT → finalize; no new upload pipeline.

| Action | Actual route / request | Result |
|---|---|---|
| Limits | GET `/admin/media-uploads/limits` | imageBytes/audioBytes and MIME allowlists;503 STORAGE_NOT_CONFIGURED if disabled |
| Intent | POST `/admin/media-uploads/intents` `{requestId:UUIDv4,type:"IMAGE",filename,mimeType,byteSize,sha256,source,attribution,license,altText}` | 201 `{id,expiresAt,url,headers}`; id is intent ID, not media ID. SHA256 lowercase64hex of actual bytes |
| Upload file | PUT ticket.url with exact returned headers and raw file bytes | Storage response; no bearer token or app JSON envelope. Hold URL only in memory; do not log/persist |
| Finalize | POST `/admin/media-uploads/intents/:id/finalize` `{}` | 200 MediaAsset DRAFT, `id` is cover selection key. Replays return same asset; checks owner/expiry/scope/HEAD+GET byte count/MIME/hash/signature/seal |
| Existing image picker **search additive04F** | GET `/admin/media-assets?type=IMAGE&status=APPROVED&search=...&page=1&limit=20` | Paged MediaAsset metadata. search literal/NFC max100 over altText/source/attribution. Optional status; old queries unchanged |
| Private preview | GET `/admin/media-uploads/:assetId/preview` | `{url}` signed GET60s + no-store, managed s3 asset only; shared ADMIN library, not intent-owner-only |
| Edit metadata | PATCH `/admin/media-assets/:id` `{altText?,source?,attribution?,license?,...}` | DRAFT/reset review; immutable managed pointers cannot be replaced. Approved media must be explicitly rejected before editing; published dependencies block changes |
| Approve | POST `/admin/media-assets/:id/approve` `{}` | Explicit moderation + metadata/bytes/scope checks; APPROVED and derived gateway publicUrl |
| Reject | POST `/admin/media-assets/:id/reject` `{reason}` | Explicit review action, preserves audit; published dependency protection applies |
| Cancel pending | POST `/admin/media-uploads/intents/:id/cancel` `{}` | 204, own intent, exact-key cleanup |
| Outstanding | GET `/admin/media-uploads/intents` | Own outstanding intent summaries; no object bytes |

Image PNG/JPEG/WebP only; SVG/HTML rejected. Default max image5MiB, configured ceiling<=10MiB. Filename extension must match MIME; server verifies actual bytes on finalize. Source/attribution/license/altText required for images. Bounds: filename120, mimeType120, source255, attribution500, license120, altText255 characters; byteSize positive integer within configured imageBytes. Metadata is an operator assertion, not automatically validated legal rights. No filename column persists on MediaAsset: UI label uses altText/source; technical ID as hidden fallback. List includes mimeType/byteSize/status/license/attribution/review metadata/publicUrl. For managed DRAFT, publicUrl=null: request private preview; APPROVED publicUrl is API gateway, not public bucket. External manually authored media uses safe HTTPS publicUrl; private preview route404 for unmanaged assets.

**Current cover policy is preserved:** DRAFT topic may associate any existing IMAGE editorial record, including DRAFT/unapproved records for editing; attaching doesn't approve media. Backend currently checks existence/type, not APPROVED at association time. Don't label unapproved as publish-ready. Upload not finalized has no MediaAsset and can't be linked. AUDIO rejected400 mediaTypeMismatch. Any ADMIN can choose shared finalized assets; foreign intent finalize is404 UPLOAD_INVALID_INTENT. Topic publication requires APPROVED media/reviewer/time/valid public URL/source/license/attribution/alt text and all other gates. Approved media alone does not publish a topic. Null removes cover while DRAFT remains DRAFT. Media management ownership differs from intent ownership; do not add a browser-only permission rule.

## Exact errors / UI state mapping

| State | Actual code / details | UI handling |
|---|---|---|
| Auth | 401 UNAUTHORIZED /403 FORBIDDEN | session or permission state |
| Missing topic/sense/media/link | 404 NOT_FOUND, details[] | refetch current record; no fake selection |
| Invalid DTO/CEFR/type/archived/limit | 400 VALIDATION_ERROR with details.codes levelMismatch/mediaTypeMismatch/archivedContent/maximumSenses (or DTO validator codes) | field/action guidance. No CEFR_MISMATCH or UNAPPROVED_MEDIA top-level code exists |
| Duplicate/order/race/edit locks | 409 CONFLICT with details.codes duplicate/concurrentChange/draftRequired/unpublishRequired/reviewRequired | refetch and explain; don't auto publish/unpublish/overwrite |
| Publication not ready | 400 VALIDATION_ERROR, e.g. reviewRequired/publicUrlRequired/metadataRequired plus other field issues | show readiness issues, keep DRAFT |
| Storage disabled/provider unavailable | 503 STORAGE_NOT_CONFIGURED / STORAGE_PROVIDER_FAILURE | unavailable upload state; existing catalog can still be read |
| Intent wrong owner/missing/expired | 404 UPLOAD_INVALID_INTENT /410 UPLOAD_EXPIRED | restart owned upload as appropriate |
| Bad/missing bytes | 400 UPLOAD_METADATA_MISMATCH /409 UPLOAD_MISSING_OBJECT /413 UPLOAD_SIZE_EXCEEDED /415 UPLOAD_UNSUPPORTED_TYPE | actionable upload errors; don't attach intent ID |
| Limits/rate/replay | 429 UPLOAD_QUOTA_EXCEEDED or TOO_MANY_REQUESTS;409 UPLOAD_CONFLICT | backoff/reload/retry using correct intent semantics |

Empty picker =200 data[] with real totals; loading/error/retry are UI responsibilities. No live Dictionary/TTS/image generation involved. Bulk Import and Enrichment routes/contracts unchanged; selection uses the same persisted Topic/Entry/Sense/MediaAsset models and publication rules.
