# VocaStep media storage

VocaStep stores uploaded image and audio bytes in a private S3-compatible bucket. Cloudflare R2 is the preferred deployment target, but no bucket, account, endpoint, credentials, public domain, or CORS policy is created by this repository.

An authenticated `ADMIN` creates an upload intent at `POST /api/v1/admin/media-uploads/intents`. The server validates the media kind, MIME allowlist, declared byte count, SHA-256, editorial source/attribution/license metadata and the configured ceiling. It creates a random key under `vocastep-media/pending/`, signs a short lived PUT, and records an owner-scoped, expiring intent. The browser sends only the signed headers and file to storage; it never receives storage credentials.

`POST /api/v1/admin/media-uploads/intents/:id/finalize` checks ownership and expiry, performs a bounded HEAD/GET, verifies byte count, MIME and SHA-256, and checks PNG/JPEG/WebP/WAV/Ogg/MP3 signatures. The verified bytes are sealed to a new immutable `vocastep-media/verified/` key. Only then is a `MediaAsset` created as `DRAFT`. Repeated finalize requests return that same asset. Pending and rejected objects remain private.

Admin preview uses `GET /api/v1/admin/media-uploads/:id/preview`, which returns a 60 second signed GET with `Cache-Control: no-store`. It is held only in browser memory; treat it as a temporary credential. Approved managed media is delivered through `GET /api/v1/media-assets/:id`; the gateway checks `APPROVED`, reviewer and review time and returns bounded bytes with `no-store` and `nosniff`. It does not redirect or expose the private storage origin to public clients. `publicUrl` is null for DRAFT/ARCHIVED managed media and derived during explicit approval. Configure `MEDIA_PUBLIC_BASE_URL` as the externally reachable **API gateway base including `/api/v1/media-assets`**, not a public bucket domain. It must route to this API. Without it, approval fails the existing HTTPS publication gate; private uploading and preview still work.

The SDK binds MIME, content length and signed `x-amz-meta-sha256` metadata. SHA-256 is always recomputed over the actual downloaded bytes during finalization; a metadata assertion alone proves nothing. This uses the R2-compatible metadata path rather than assuming single-part `x-amz-checksum-sha256` support. See the [R2 S3 compatibility matrix](https://developers.cloudflare.com/r2/api/s3/api/) and [presigned URL guide](https://developers.cloudflare.com/r2/api/s3/presigned-urls/). Conditional `If-None-Match: *` writes prevent a still-valid pending PUT from overwriting the verified object. A race that already sealed the same key is verified again before database finalization. Storage identity is a SHA-256 fingerprint of endpoint/region/bucket, not a credential. Changing any of these requires a separate data migration plan; changing access keys alone does not.

Set these variables in the private API environment only:

| Variable | Meaning |
| --- | --- |
| `MEDIA_STORAGE_PROVIDER` | `s3`; omit or use `disabled` to disable storage |
| `MEDIA_STORAGE_ENDPOINT` | Credential-free HTTPS S3/R2 endpoint |
| `MEDIA_STORAGE_REGION` | S3 region; R2 normally uses `auto` |
| `MEDIA_STORAGE_BUCKET` | Existing bucket name |
| `MEDIA_STORAGE_ACCESS_KEY_ID` / `MEDIA_STORAGE_SECRET_ACCESS_KEY` | Server-only key pair |
| `MEDIA_PUBLIC_BASE_URL` | Optional HTTPS API gateway base URL |
| `MEDIA_UPLOAD_TTL_SECONDS` | 60–900 seconds, default 300 |
| `MEDIA_MAX_IMAGE_BYTES` / `MEDIA_MAX_AUDIO_BYTES` | Defaults 5 MiB / 25 MiB; hard ceilings 10 MiB / 50 MiB |

Allowed types are PNG, JPEG, WebP and MP3 (`audio/mpeg`), WAV (`audio/wav`), Ogg (`audio/ogg`). SVG, HTML and arbitrary binaries are rejected. Empty files and a mismatch in size/type/hash/signature are rejected before a media row is created. Signature checks identify a format header; they are not a decoder, malware scanner, transcoder, content moderation system, or copyright check. The administrator must still review source, attribution, licence, alt text, and audio locale/accent.

For browser PUTs, configure bucket CORS for the exact deployed web origin and the actual local `WEB_ORIGIN` (default `http://localhost:3000`). Allow `PUT` and `GET`, with request headers `Content-Type` and `x-amz-meta-sha256`; the browser supplies signed Content-Length automatically. The application reads no storage response headers, so `ExposeHeaders` may be empty. Native private image/audio preview needs GET; the public gateway is served by the existing API CORS policy. Bucket CORS does not grant object access. Browser storage requests send no application bearer token or cookies.

The account owner must create a **private** bucket, a bucket-scoped least privilege object read/write/delete key, endpoint, CORS rule, and reachable HTTPS API gateway. Keep R2 public access and `r2.dev` disabled for this bucket. Store keys in the API's private `.env` locally or deployment secret manager; never use `NEXT_PUBLIC_` variables. Restart the API when rotating configuration. Rotate access keys by provisioning the replacement, switching/restarting the server, allowing existing signed URLs to expire, and then revoking the old key. Do not move endpoints/buckets while intents or assets still reference their scope.

`GET /api/v1/admin/media-uploads/intents` lists the current administrator's latest 100 unfinalized intents (including cancelled ones, for cleanup retries). The Media Studio can cancel each exact ID with `POST .../intents/:id/cancel`, including expired/failed verification requests. Cancellation persists first and deletes only that intent's pending/verified keys; repeated calls retry partial cleanup. It cannot delete a finalized asset. A concurrent finalizer that loses to cancellation removes its sealed key after the failed commit. Crashes/provider failures can leave an object for a later exact-ID cleanup. A valid pending PUT can finish after cancellation: run cleanup again after expiry. For older intents, an operator can retrieve the exact owned IDs through a controlled database read and use the same authenticated per-ID endpoint; there is no broad bucket-list/delete endpoint.

Configure a lifecycle retention rule **only for `vocastep-media/pending/`**, longer than the maximum 900-second intent TTL (for example one day), to remove staged objects including successful uploads' staging copies. Do not set a deletion rule on `verified/`: those keys back content and history. ARCHIVED editorial media remains private and retained for references/audit/re-review; the cancellation path covers rejected or abandoned *unfinalized* uploads. A general referenced-asset purge and automatic database intent pruning are not implemented. Future retention jobs must select explicit IDs, verify scope/state, and delete only exact generated keys. Never run a bucket wipe.

Intent creation is 10 requests per minute per IP, with a serializable database quota of 10 live outstanding intents per administrator. Other upload operations use the existing Nest throttler with a 30/minute default. These in-process rate limits require trusted proxy configuration and an appropriate shared store/edge limiter for multiple API replicas. No new limiting framework was added. Database transactions stay short and contain no provider network calls. Finalization uses a unique reserved asset ID plus compare-and-set and audit in one serializable transaction; races/deadlocks retry up to three times. A finalized replay returns the existing asset, including after review/rejection; it never changes editorial state.

The approved gateway currently buffers at most the configured file ceiling and returns the full file; it does not implement byte ranges, CDN caching or transcoding. Size ceilings, SDK timeouts and the object allowlist bound provider access. Scale testing and native audio seeking on real storage remain deployment checks. The opt-in standalone smoke below cannot bypass application key validation or editorial review. No real bucket, credential, CORS or deployment configuration was changed.

Live R2 upload verification is **BLOCKED / NOT RUN** until an explicitly configured non-production bucket and test prefix are supplied. Fake-provider unit/HTTP tests and mocked browser journeys cover the provider-independent lifecycle without cloud credentials.

## Prompt 19 lifecycle verification

Intent authorization now also requires an extension matching the declared MIME: `.png`, `.jpg`/`.jpeg`, `.webp`, `.mp3`, `.wav`, `.ogg` (case insensitive). Extensionless files, mismatches and executable suffixes are rejected before reserving keys. This supplements, rather than replaces, the existing independent byte signature/hash checks.

Explicit managed-media approval now repeats bounded HEAD/GET, size/MIME/SHA-256/signature verification through the existing provider **before** opening the short editorial transaction. Missing objects fail with `UPLOAD_MISSING_OBJECT`; provider failures fail closed. The transaction still rechecks DRAFT state, storage scope, publication metadata and audit. Managed pointers remain immutable through the API. Storage and SQL do not form a distributed transaction: an operator deleting bytes after this check can still break an approved asset. Public delivery fails instead of serving a private fallback. External manual HTTPS metadata retains its original contract: it is not fetched by the backend.

Finalize remains idempotent after review; UI recovery now reports the actual returned APPROVED/ARCHIVED state instead of always claiming DRAFT. Approval never publishes a topic. Existing auth/Origin/ADMIN guards, private preview, public gateway, approved-only content projections, immutable keys and exact-ID cancellation were retained.

## Opt-in real R2 storage smoke

Run `pnpm media:smoke:r2` from the root only after the account owner has supplied the existing `MEDIA_STORAGE_*` keys privately and selected an explicitly permitted test scope. Two command-only controls are added:

| Name | Rule |
| --- | --- |
| `MEDIA_STORAGE_REAL_SMOKE` | Must be exactly `true` in the command process; loading it only from `.env` cannot enable the command. Production mode is refused. |
| `MEDIA_STORAGE_SMOKE_PREFIX` | Explicit `vocastep-smoke/` or `vocastep-smoke/<lowercase-test-label>/`; label is 1–40 letters/digits/hyphens. Never inferred from application configuration. |

Use a dedicated private test bucket whenever available; an explicitly authorized separate smoke prefix in an existing private bucket is also supported. Confirm the bucket and scope with its owner before enabling. Do not aim this workflow at production. This command validates the existing configuration parser, `auto` region, and an account-shaped HTTPS R2 S3 endpoint (including `eu`/`fedramp` variants); credential-bearing URLs, redirects and alternative providers are refused. It uses the same SDK client settings as the existing provider without expanding the application's owned-key allowlist.

Safe setup procedure:

1. Owner provisions private storage, bucket-scoped least-privilege credentials and an authorized test scope outside this task. Keep `r2.dev` and public domains disabled. Supply values through a private environment/secret manager, never chat, command arguments or source control.
2. Supply `MEDIA_STORAGE_SMOKE_PREFIX` explicitly; use the existing endpoint/region/bucket/access-key/secret names above. The command reads the API's existing private `.env` only after a process-level opt-in; it never writes that file or prints its values.
3. Set `MEDIA_STORAGE_REAL_SMOKE=true` in the command process and run `pnpm media:smoke:r2`. Remove the process flag afterward. Missing/invalid config exits nonzero with **BLOCKED — missing explicit configuration or invalid R2 test target**, before network access.
4. A configured run creates one tiny synthetic PNG under the chosen prefix plus a random 256-bit run namespace. It uses signed conditional PUT with MIME/length/SHA metadata, HEAD metadata verification, unsigned GET denial, a 60-second signed GET and bounded byte comparison. It keeps the exact key in memory before PUT and deletes that key in `finally`, then confirms HEAD 404. No listing, bulk deletion, DB access, migration, account creation, media registration, approval or publication occurs. A conditional PUT collision is never deleted.
5. The command reports only operation PASS/FAIL and cleanup PASS/FAIL/NOT_NEEDED. Raw provider errors and signed URLs are suppressed. Cleanup FAIL is an overall FAIL and requires an owner-controlled exact-key investigation; interruption/crash can bypass `finally`, so a test-prefix retention policy is still recommended. The command does not list keys or repair bucket configuration.

A storage PASS proves only these S3 operations and unsigned access denial at the S3 endpoint for this fixture; it cannot detect every separately configured public alias. It **does not prove browser CORS**, editorial API integration or a production deployment. Real-origin browser PUT/private preview requires a separate authorized check with correct CORS. Offline SDK/fetch smoke safety tests are explicitly doubles, never live-R2 evidence.

Local deterministic checks: `pnpm --filter @vocastep/api test -- --testPathPatterns=media`, `pnpm --filter @vocastep/api test:e2e -- --testPathPatterns=media`, and `pnpm --filter @vocastep/web test:e2e`. The guarded isolated DB workflow accepts `pnpm db:test:learning-test --media-only`, preserving its identity/history/empty-table checks and postflight cleanup. This subset uses disposable STUDENT service principals, real Prisma/MariaDB, and fake object storage; it creates no Admin account and does not exercise HTTP role guards. Those guards are checked separately in offline HTTP tests.
