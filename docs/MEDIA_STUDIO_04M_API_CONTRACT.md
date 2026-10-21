# Media Studio API contract — 04M

2026-10-21. Backend handoff for Gemini; base `/api/v1`. Verified implementation and current-task results: [audit report](./MEDIA_STUDIO_04M_CODEX_AUDIT_FIX_REPORT.md).

## Search mapping to integrate

Reuse `GET /admin/media-assets?search=en-GB&type=AUDIO&status=DRAFT&page=1&limit=20`.

`search` is optional, trimmed string, max100, NFC normalized; empty/whitespace means no text filter. OR across `id` (prefix, including full ID), `altText`, `locale`, `accent`, `source`, `license`, `attribution` (literal substring for those six metadata fields). Type/status combine with this OR using AND. `%`, `_`, backslash are literal; case/accent sensitivity follows existing database collation. Internal spaces remain significant.

Use `accent` for voice/giọng đọc; there is no `voice`, `description`, `filename` or separate license-label field in MediaAsset. Image description maps to `altText`; source/license/credit map to `source`/`license`/`attribution`. Do not send invented filters. Storage keys and URLs are not search fields.

`type`: optional IMAGE/AUDIO. `status`: optional DRAFT/APPROVED/ARCHIVED; no PENDING or REJECTED enum. Default omits both filters. Page1..100000 default1; limit1..50 default20. Fixed `createdAt DESC,id ASC`. Response shape unchanged: `{success:true,message:"Request completed successfully",data:[...media],meta:{page,limit,total,totalPages}}`; no cursor/hasNext; compute next page from `page < totalPages`. Empty results200/data[]/total0/totalPages0; beyond last page200/data[]. Offset pages are not a snapshot across concurrent writes.

Existing authoritative details: [04I contract](./ADMIN_MEDIA_PICKER_BACKEND_CONTRACT_04I.md), [media storage](./MEDIA_STORAGE.md). No frontend files are owned by Codex.

## Authorization and errors

All admin endpoints require enabled authentication, bearer token and current ACTIVE ADMIN identity from DB. Shared admin library is not restricted to asset uploader; upload intents/finalize/cancel are owner-scoped. POST/PATCH also require trusted `Origin=WEB_ORIGIN` and reject cross-site Fetch Metadata. No token, role or userId in metadata body grants access.

Error envelope: `{success:false,message,error:{code,details:[{field,codes,messages}]},requestId}`; X-Request-ID header on all responses. Validation400 `VALIDATION_ERROR`; anonymous401; other roles/inactive/cross-site403; missing404; approved edit/published dependency/state conflict409; disabled auth/storage configuration/provider unavailable503. Unknown query/body fields, null instead of string and repeated-query arrays are rejected400. Bracket query names are sanitized to `[unknown]` in details. Do not branch on internal Prisma/provider error text.

## Existing dialog metadata create/edit

| Operation                  | Request                                          | Success                                                   |
| -------------------------- | ------------------------------------------------ | --------------------------------------------------------- |
| Register external metadata | POST `/admin/media-assets`                       | 201 standard envelope, full MediaAsset in data, DRAFT     |
| Edit metadata              | PATCH `/admin/media-assets/:id`                  | 200 same envelope, updated MediaAsset, DRAFT/review reset |
| Explicit approve           | POST `/admin/media-assets/:id/approve` `{}`      | 200 same envelope, APPROVED and reviewer/time             |
| Reject/revoke              | POST `/admin/media-assets/:id/reject` `{reason}` | 200 same envelope, ARCHIVED and reviewer/time/reason      |

Create requires `type` IMAGE/AUDIO; type cannot be changed by PATCH. All other authoring fields below are optional strings, **not nullable in request DTOs**. Omit fields to preserve them on PATCH. Empty trimmed strings can represent incomplete draft metadata; these do not satisfy approval. Empty publicUrl is invalid. No new backend requirement to enter storage keys after upload.

| Field       | Max length | Actual validation/meaning                                                                                      |
| ----------- | ---------- | -------------------------------------------------------------------------------------------------------------- |
| publicUrl   | 2048       | HTTPS URL; no credentials, query or fragment; metadata registration does not fetch remote bytes                |
| storageKey  | 512        | Trimmed legacy/manual pointer; reserved managed namespace rejected; insufficient for public delivery by itself |
| mimeType    | 120        | Trimmed string on draft; image/audio MIME category checked at approval                                         |
| altText     | 255        | Trimmed image description; meaningful text required for IMAGE approval                                         |
| locale      | 20         | Trimmed; AUDIO approval requires locale like en-US/en-GB (`^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$`)                |
| accent      | 60         | Trimmed voice/accent description, meaningful text required for AUDIO approval                                  |
| source      | 255        | Trimmed, meaningful text required at approval                                                                  |
| attribution | 500        | Trimmed, meaningful text required at approval                                                                  |
| license     | 120        | Trimmed, meaningful text required at approval                                                                  |

`reason` is trimmed1..500 characters. Create allows incomplete DRAFT for compatibility; IMAGE/AUDIO requirements are enforced by explicit approval, not by inventing stricter create rules. Both types need usable public URL, correct MIME category, source/attribution/license. Metadata is the operator's rights assertion, not automatic licensing verification. No `status`, reviewer, storageProvider, storageScope, sha256 or byteSize accepted by these authoring DTOs. Managed media PATCH rejects `storageKey`, `mimeType`, `publicUrl`; use replacement upload for byte/pointer changes. Metadata PATCH clears prior reviewer/time/rejection reason and leaves managed publicUrl null. APPROVED must first be rejected; published dependents must be unpublished before editing/revoking.

Synthetic external create example (not a real record or media host):

```http
POST /api/v1/admin/media-assets
Content-Type: application/json

{"type":"AUDIO","publicUrl":"https://media.example.invalid/recording.ogg","mimeType":"audio/ogg","locale":"en-GB","accent":"British English","source":"Synthetic author","attribution":"Synthetic credit","license":"Operator rights assertion"}
```

Response shape (synthetic example):

```json
{
  "success": true,
  "message": "Request completed successfully",
  "data": {
    "id": "media-example",
    "type": "AUDIO",
    "status": "DRAFT",
    "publicUrl": "https://media.example.invalid/recording.ogg",
    "storageKey": null,
    "mimeType": "audio/ogg",
    "storageProvider": null,
    "storageScope": null,
    "byteSize": null,
    "sha256": null,
    "altText": null,
    "locale": "en-GB",
    "accent": "British English",
    "source": "Synthetic author",
    "attribution": "Synthetic credit",
    "license": "Operator rights assertion",
    "reviewedById": null,
    "reviewedAt": null,
    "rejectionReason": null,
    "createdAt": "2026-10-21T00:00:00.000Z",
    "updatedAt": "2026-10-21T00:00:00.000Z"
  }
}
```

List data[] contains this same field set plus meta above. Schema has scalar nullable metadata, not JSON search fields. Admin-only storageKey/scope/hash are existing technical metadata; UI should keep these out of primary card labels and never build a URL from them. Storage credentials and presigned PUT/GET URLs are absent from list response. No standalone GET `/admin/media-assets/:id` exists: create/PATCH/finalize return the full record; retain it for immediate selection/edit and refetch list using actual filters as needed. Do not POST another metadata record for finalized uploaded media.

## Upload, preview and result handoff

1. GET `/admin/media-uploads/limits` returns `{imageBytes,audioBytes,imageTypes,audioTypes}` in standard envelope. Defaults5MiB/25MiB, config ceilings10MiB/50MiB.
2. POST `/admin/media-uploads/intents`: UUIDv4 requestId, type, filename max120 (no slash/backslash/control), allowlisted MIME matching extension, positive integer byteSize within limit, lowercase64hex sha256, nonblank source/attribution/license (limits above), plus IMAGE altText or AUDIO locale/accent. MIME PNG/JPEG/WebP, audio/mpeg/audio/wav/audio/ogg. Metadata fields use the same maxima above. Returns201 `{success:true,message,data:{id,expiresAt,url,headers}}`, no-store. This id is an intent ID, **not** asset ID.
3. PUT raw File to ticket.url, only exact ticket.headers (`Content-Type`, `x-amz-meta-sha256`), no application bearer/cookie. Browser supplies Content-Length/Host. Signed TTL60..900s/default300. UI computes progress from storage upload events; no server progress endpoint.
4. Only after PUT2xx: POST `/admin/media-uploads/intents/:id/finalize` `{}`. Returns200 full MediaAsset AUDIO/IMAGE, DRAFT. Backend checks ownership/scope/expiry, HEAD/GET size/MIME/hash/format header, seals verified bytes, transactionally creates record+audit. Same successful finalize replays same asset; use data.id for selection/edit. Do not ask for storageKey/publicUrl or create a second record. APPROVED-only list intentionally excludes the new DRAFT.
5. Preview managed media: GET `/admin/media-uploads/:assetId/preview` returns200 `{success:true,message,data:{url}}`, no-store, signed GET60s. Keep only in memory; request fresh URL after expiry. External metadata uses existing safe HTTPS publicUrl; managed preview endpoint404 for external. Public GET `/media-assets/:assetId` returns bytes only for explicitly reviewed APPROVED managed media, not a signed redirect. DRAFT/ARCHIVED media are not public.
6. Cancel owned unfinished intent: POST `/admin/media-uploads/intents/:id/cancel` `{}` returns204/no body, persisted cancel and exact cleanup. GET `/admin/media-uploads/intents` returns own latest100 unfinished `{id,expiresAt,cancelled}`. Missing object409, mismatch400, expired410, canceled/wrong owner404; failed uploads cannot become available assets through finalize. Same requestId reuses only identical outstanding metadata; after changed/canceled/expired flow create a fresh requestId, not an unrelated metadata record.

No R2/CORS/signature change in04M. API and browser bucket CORS are separate; do not cache/log presigned URLs or include them in search/list payloads. Admin timestamps stored UTC and returned ISO; frontend chooses timezone. Binding to entry/topic/sense remains existing PATCH by finalized asset ID and does not approve media.

## Query cost and compatibility

Repository still issues one bounded findMany (take<=50) and one count inside existing transaction, without relation includes/per-item reads or external storage requests. Prisma parameterizes values; LIKE metacharacters are escaped. Existing `(type,status)` index/primary ID remain; arbitrary contains OR requires residual substring work and can scan the eligible scope (or library without filters). No new migration/index/full-text promise: B-tree indexes on every contains field do not solve this query. No production-scale latency claim; measure real cardinality/query plan before changing search semantics or indexing. Total can require scanning matches even though returned page is bounded.

Old consumers retain identical filters, enums, pagination/order/envelopes and gates. Text search expands additively; a previously empty locale/license/ID search can now return matches. Gemini should use `search`, reset page1 when changing search/type/status, use server meta for paging, and map giọng đọc to `accent`. Dialog/responsive/browser acceptance belongs to04M-B and is not proven by backend tests.
