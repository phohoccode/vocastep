# 07P-A — M4A upload, review and Entry audio

2026-10-23, Asia/Saigon. **CONDITIONAL**: backend AAC-LC M4A support and isolated
Nest/Prisma/R2 lifecycle are verified. Actual browser playback/CORS remains a
07P-B handoff; this is not a universal-codec, browser or production GO.

## Snapshot and root cause

Initial `git status --short` was empty. HEAD:
`4a94143d79b54840ba6fdf40eb779b4d37d6e595`, branch main, unchanged through verification. Node22.13.1, pnpm10.34.5,
Prisma7.10.1, installed Nest core11.2.7, TypeScript5.9.3. Read current root
AGENTS/README, UI design/resource rules, API README/manifests, backend/storage/
04L audio contracts, current upload/provider/repository/review/learning code,
Prisma relations and guarded DB/R2 harnesses. No additional API-scoped AGENTS
file exists; web-only rules do not authorize web edits.

**Backend really did reject M4A.** At this HEAD `media.service.ts` allowed only
audio/mpeg, audio/wav, audio/ogg, mapped only mp3/wav/ogg extensions, and its byte
matcher had no ISO-BMFF/M4A branch. A valid audio/mp4 intent therefore failed415
before signing. Merely adding a client accept attribute could not fix this.
There was a second downstream gap: learning's trusted managed MIME list also
contained only those three audio types, although external opaque `.m4a` game URLs
were already recognized. No R2 format-specific rejection or schema defect was
found: the existing provider transports the MIME and bytes supplied by the intent.

No backend container-parser package or configured runtime decoder was already installed.
The change uses a narrow, bounded in-repo parser for one supported M4A profile,
rather than permitting every ftyp container. No dependency/lockfile/runtime binary
or architecture change was needed. The existing local FFmpeg8.0 tool was used
explicitly to create and independently decode **test fixtures only**.

## Actual route and format decisions

Paths below are under `apps/api/`; line references refer to this worktree.

| Boundary | Source/function and authoritative behavior |
| --- | --- |
| API/auth | `src/media/media.controller.ts:82`, create `:95`, finalize `:104`; existing ADMIN/active DB identity, trusted Origin, throttler, DTO/empty-action validation; no route added |
| Input | `src/media/media.dto.ts:16` UploadIntentDto: safe bounded filename without path separators, media enum, MIME string, integer byte count, lowercase SHA256, source/attribution/license and kind-specific metadata |
| MIME/extensions/limit | `src/media/media.service.ts:15–25`, `create :117`; canonical MIME and matching extension; separate image/audio ceilings, no new size allowance |
| Canonical alias | new `src/media/audio-formats.ts:1–12`; only M4A audio/mp4 and audio/x-m4a are canonicalized to audio/mp4; old MIME semantics unchanged |
| Capabilities | `MediaService.limits :93` → existing GET `/admin/media-uploads/limits`; same shape, audioTypes now includes audio/mp4 and audio/x-m4a |
| Signed PUT | `src/media/storage.provider.ts:101`, S3StorageProvider.upload; binds Content-Type, Content-Length and x-amz-meta-sha256. Browser receives ticket.url/headers; original filename does not become an object key |
| Storage inspection/finalize | provider inspect/read/seal; `MediaService.verified :205`, `finalize :222`; bounded HEAD/GET, exact canonical MIME, length and actual SHA256, then content parser; immutable conditional seal; check sealed bytes again; transaction creates one DRAFT asset/audit |
| New container boundary | new `src/media/m4a-audio.ts:26`; bounded ISO-BMFF box/track/ESDS/AudioSpecificConfig/sample-table validation; `assertContent` in media.service `:63` maps only checked content failures |
| Server ingest | `MediaService.ingest :271`; same integrity/content validator, canonical create/stage/finalize path. Existing provider/TTS generation formats and billing/provenance contracts are unchanged |
| Private preview | existing GET `/admin/media-uploads/:id/preview`, `MediaService.preview`; ADMIN-only, signed private GET60s; no public DRAFT URL |
| Explicit review | AdminService.approve calls MediaService.assertReviewable, which rechecks real managed object MIME/size/hash/container before the short editorial transaction; existing rights/metadata/reviewer/audit rules remain |
| Public bytes | `src/media/public-media.controller.ts:18`, `MediaService.publicDownload`; only APPROVED + reviewer/time + correct scope; no-store/nosniff, Content-Type from canonical asset MIME, actual bytes; no storage URL redirect |
| Linking | `src/admin/admin.service.ts:113`, `:503` mediaLink/patchEntry; AUDIO type and provenance/target checks; FK VocabularyEntry.pronunciationAudioId. Sense.imageMediaId rejects an AUDIO asset |
| Publication/learning | PublicationService.topicIssues/mediaIssues preserve review/rights checks; learning.engine.ts `:12`, `:136` reuses canonical audio types, including audio/mp4, without weakening managed URL/key/review/secrecy checks |

The backend does not see the browser's actual file bytes at intent creation.
Extension/MIME authorizes a **pending** transfer; finalize is the authoritative
byte/container boundary. R2 HEAD metadata alone is not trusted as proof of type.

## Before/after contract

| Aspect | Before | After |
| --- | --- | --- |
| Audio intent MIME/extension | audio/mpeg→mp3, audio/wav→wav, audio/ogg→ogg | Same, plus audio/mp4→m4a; audio/x-m4a alias→audio/mp4→m4a |
| MP4 distinction | M4A rejected | `.mp4` filename, video/mp4, application/octet-stream and MIME parameters remain rejected; accepted `.m4a` still must pass track/codec/sample validation |
| Codec | No M4A branch | Single self-contained, non-fragmented unencrypted AAC-LC/mp4a.40.2, mono/stereo, v0 sound entry, consistent declared sample rate |
| SHA, signed headers and R2 metadata | Exact intent/type/hash/length | Same; canonical audio/mp4 is signed, persisted, sealed and served even if intent input used alias |
| Audio ceiling | Default26,214,400 bytes (25MiB), MEDIA_MAX_AUDIO_BYTES configurable1024..52,428,800 | Unchanged; actual audioBytes from limits is authoritative |
| Image ceiling | Default5,242,880, configured1024..10,485,760 | Unchanged |
| Upload state | DRAFT/publicUrl=null, explicit review | Unchanged; no auto APPROVED/PUBLISHED |
| Retry | Owner/requestId equivalence, idempotent finalized replay | Same; canonical/alias equivalence also works before finalize, without mutating caller input |
| Delivery | Private Admin preview; approved gateway bytes | Same; Content-Type audio/mp4, byte equality verified with actual R2 |

Supported subset validation examines declared tracks, not just a substring or
ftyp brand: all top-level boxes are bounded, exactly one trak must be a sound
track, sample description must be unencrypted mp4a, ESDS must describe MPEG-4
audio, ASC must identify AAC-LC mono/stereo. It rejects video/extra tracks,
external dref URLs, fragmented/unknown top-level containers, encrypted entries/
auxiliary tables, unsupported ASC/sound-entry versions, ALAC and explicitly
signaled HE-AAC/SBR/PS. Timing, sample counts, chunk mapping and nonoverlapping
sample ranges must agree and fit actual mdat bytes. Bounds:20,000 visited boxes,
1,024-byte ftyp payload,1,000,000 indexed samples; loops/ranges are bounded and no
remote URL is fetched. Unknown representations fail closed.

**Limit:** this is container/codec-configuration validation, not a full AAC payload
decoder, antivirus or playback guarantee. Corruption confined to encoded payload
can still require a decoder to detect; hashing only proves uploaded-byte identity.
Implicit codec extensions inside encoded frames are not independently decoded.
AAC-LC configurations outside the supported subset, QuickTime v1/v2 sound
entries, multiple audio tracks and fragmented M4A require an intentional future
extension or user-controlled re-export. There is no hidden FFmpeg invocation or
automatic transcoding. Browser/OS decoder availability and seeking remain separate.

## Stable errors and Gemini 07P-B handoff

Base `/api/v1`, existing upload routes/bodies/statuses. New safe domain errors:

| HTTP/code | Meaning / suggested Vietnamese mapping |
| --- | --- |
| 400 UPLOAD_INVALID_AUDIO_CONTENT | M4A structure/sample data incomplete/inconsistent: “Tệp M4A không hợp lệ hoặc chưa đầy đủ.” |
| 415 UPLOAD_AUDIO_ONLY_REQUIRED | Video/extra/non-audio track: “Chọn tệp M4A chỉ có một track âm thanh.” |
| 415 UPLOAD_UNSUPPORTED_AUDIO_CODEC | Unsupported codec/config/encryption: “Chọn M4A AAC-LC mono/stereo, hoặc xuất lại sang định dạng được hỗ trợ.” |
| Existing400 UPLOAD_METADATA_MISMATCH | Stored MIME/length/SHA/signature disagreement; do not claim successful upload |
| Existing415 UPLOAD_UNSUPPORTED_TYPE | Forbidden filename/MIME combination |
| Existing413 /410 /409 /404 | Size / expired intent / missing object or state conflict / unavailable foreign/cancelled intent; preserve exact existing code |
| Existing401 /403 /503 | Authentication/role/origin/provider/config; do not relabel as codec success/error |

Actual HTTP/Nest/Prisma negative tests assert this envelope, preserved requestId
and empty safe details (example requestId below is illustrative):

```json
{
  "success": false,
  "message": "Choose an unencrypted M4A file encoded as AAC-LC mono or stereo.",
  "error": {"code":"UPLOAD_UNSUPPORTED_AUDIO_CODEC","details":[]},
  "requestId": "m4a-support-request"
}
```

Gemini contract checklist:

1. Add `.m4a`, audio/mp4 and audio/x-m4a to selection/labels while honoring server
   limits. File.type can be empty/alias; frontend may infer audio/mp4 from .m4a,
   but that does not replace server validation. Backend accepts raw audio/x-m4a,
   not raw audio/m4a; normalize the latter client-side if encountered.
2. Hash actual selected bytes; create AUDIO intent with unchanged source,
   attribution, license, locale and accent. Send raw bytes with **returned
   ticket.headers**, especially canonical Content-Type. Do not send File.type's
   alias, multipart form, app bearer/cookies to R2, or a scripted Content-Length.
3. Only successful PUT + successful finalize yields a DRAFT media result. Keep
   signed capability values in memory, handle cancel/expiry/non2xx honestly and
   retain requestId. No alias-MIME success fallback on403/400.
4. Preview finalized DRAFT via existing private Admin route; never treat public404
   before approval as successful publication or invent a placeholder. Explicit
   approval/rejection remains separate. Existing policy allows a DRAFT pointer
   during editing; publication still requires reviewed media.
5. Link audio to Entry.pronunciationAudioId. An AUDIO ID used as Sense.imageMediaId
   gets400; do not assign an audio asset to the image field.
6. Map the three new safe codes; preserve other statuses and unknown-code fallback.
   Verify browser selection, canonical request headers, playable private preview,
   approval/public playback and byte-range/seek behavior on target browsers.
   canPlayType/Node/ffprobe/metadata are not substitutes for real playback.

PlayPhrase has no special trust path. A homepage/source URL is not a license or
redistribution authorization. Source/attribution/license assertions and provider
immutable provenance/rights checks are preserved; no scraper, download workaround,
DRM/anti-bot bypass or provider request was added.

## Changed artifacts and preserved state

- `src/media/audio-formats.ts` (new): shared canonical MIME/alias policy.
- `src/media/m4a-audio.ts` (new): bounded supported-profile parser.
- `src/media/media.service.ts`: extension map, normalization, shared content
  verification for finalize/review/ingest; original storage lifecycle retained.
- `src/media/media-error.ts`, `media.controller.ts`, `media.dto.ts`: safe error
  codes and Swagger MIME/header/error descriptions, same public shapes/routes.
- `src/learning/learning.engine.ts`: reuse canonical audio MIME list; no changes
  to five activities, thresholds, scoring, statuses or ownership.
- `src/media/m4a-audio.spec.ts` (new), `media.service.spec.ts`,
  `storage.provider.spec.ts`, `src/learning/learning.engine.spec.ts`: relevant
  parser/lifecycle/legacy/signing/game regressions.
- `test/media.db-spec.ts`: two new actual HTTP/Prisma cases; prior media case intact.
- `test/support/audio-fixtures.ts`, `binary-response.ts`, `m4a-lifecycle.ts` (new):
  genuine audio fixtures, typed binary HTTP reading, shared integration assertions.
- `test/m4a-r2-smoke.ts` (new): explicit existing-opt-in-only R2 verification,
  random scoped object namespace/ledger and guarded schema pre/postflight.
- `test/fixtures/media/`: seven small generated tone/video fixtures plus CC0
  source/generation README. No user/provider recording. Positive files are AAC-LC
  44100Hz mono/1392bytes and48000Hz stereo/1935bytes; real ALAC2937bytes and muxed
  MPEG4-video+AAC2048bytes are negative fixtures; MP3/WAV/Vorbis legacy fixtures
  retain genuine encoded data. All seven independently decode with local FFmpeg.
- `docs/MEDIA_STORAGE.md`: current MIME/subset/cap/header/error/review contract,
  primary references, smoke command and browser limits. This report is new.

No apps/web file was edited by Codex. Gemini concurrently changed Admin upload,
picker/studio/error/control UI and web tests; those changes were preserved and
are not claimed as this backend's work or browser evidence. No package/lockfile,
Prisma/schema/migration, seed, DB runner config, secret or .env.example change:
there is no new runtime configuration. No dev/production content or media row was
mutated, and no shared listener was stopped/rebuilt/restarted. No commit/push/deploy.

## Verification: real and fake evidence separated

DB target was newly created via the existing guard:
**127.0.0.1:3306/vocastep_learning_engine_test_07a024c0de01**, actual
**10.4.32-MariaDB**. Exact name confirmation was supplied in process environment;
the existing private local credentials were reused without output. Guard checked
server identity, fresh/empty target and all12 known migration checksums. Only
existing migrations were deployed to this new test schema, never dev/prod. No
Gemini writer shares this fresh schema. Native suite, focused repeat and R2 smoke
were sequential DB writers. Exact owned fixture cleanup and final empty-table/
history checks passed. Empty schema/history retained; no drop/reset/truncate.

R2 smoke honored **existing** MEDIA_STORAGE_REAL_SMOKE=true and the existing
validated vocastep-smoke prefix; no opt-in or credentials were invented/changed.
The existing LocalE2eStorage test adapter maps every application key into a fresh
random run under that authorized prefix, records exact reservations before PUT,
then deletes only ledger keys and verifies HEAD404. No bucket listing, public
bucket/CORS/settings change or unscoped production-key write. Private signed URLs,
credentials, DB URLs, object names and provider bodies never enter this report.

Commands below run from repo root unless “API cwd” is specified. DB commands set
VOCASTEP_LEARNING_TEST_DATABASE and VOCASTEP_LEARNING_TEST_CONFIRMED to the exact
test name above. Offline HTTP uses process-only MEDIA_STORAGE_PROVIDER=disabled,
MEDIA_ENRICHMENT_ENABLED=false and Google/Wikimedia flags=false to isolate the
preserved development env; fixture-specific config is injected by existing tests.
Smoke loads its explicit opt-in before disabling unscoped AppModule storage.

| Exact command | Exit / evidence | Classification |
| --- | --- | --- |
| `pnpm db:learning-test:create` | 0; fresh target/identity/empty verified | DB_REAL_LOCAL preflight |
| `pnpm db:migrate:learning-test` | 0; existing12 migrations/checksums, empty app tables | DB_REAL_LOCAL, test schema only |
| `pnpm db:test:learning-test` | 0; **125/125**,24 suites,0 skipped,70.021s; cleanup/history PASS | DB_REAL_LOCAL + HTTP_INTEGRATION; storage fake |
| `pnpm db:test:learning-test --media-only` after final parser hardening | 0; **3/3**,1 suite,0 skipped,1.472s; cleanup/history PASS | DB_REAL_LOCAL + HTTP_INTEGRATION; storage fake |
| `pnpm db:status:learning-test` after final R2 verification | 0; all12 migration checksums complete and application tables empty | DB_REAL_LOCAL final postflight |
| `pnpm --filter @vocastep/api test` final | 0; **577/577**,41 suites,11.215s | UNIT_MOCK (including real fixture bytes; no real storage) |
| `pnpm --filter @vocastep/api test:e2e` | 0; **876/876**,22 suites,42.030s | HTTP_INTEGRATION; offline persistence/provider doubles |
| API cwd `pnpm exec ts-node --project tsconfig.db.json test/m4a-r2-smoke.ts` | 0 on initial and final runs; canonical+alias lifecycle PASS, altered signed Content-Type denied403 with no pending object, cleanup/HEAD404 and DB postflight PASS | R2_REAL + DB_REAL_LOCAL + HTTP_INTEGRATION, Node/Supertest, no browser |
| API cwd `pnpm exec tsc --project tsconfig.db.json --noEmit` | 0 after typed response-parser correction; final smoke also compiles its complete harness | DB harness type check |
| `pnpm --filter @vocastep/api typecheck` | 0 | Strict TypeScript/Prisma |
| `pnpm --filter @vocastep/api lint` | 0 | API ESLint |
| `pnpm --filter @vocastep/api build` | 0; final Prisma generation/Nest compilation | Nest build |
| API cwd `pnpm exec prettier --check src/media/audio-formats.ts src/media/m4a-audio.ts src/media/m4a-audio.spec.ts src/media/media-error.ts src/media/media.controller.ts src/media/media.dto.ts src/media/media.service.ts src/media/media.service.spec.ts src/media/storage.provider.spec.ts src/learning/learning.engine.ts src/learning/learning.engine.spec.ts test/media.db-spec.ts test/support/audio-fixtures.ts test/support/binary-response.ts test/support/m4a-lifecycle.ts test/m4a-r2-smoke.ts`; root `git diff --check -- apps/api docs/MEDIA_STORAGE.md` | 0 | Backend formatting |
| `ffprobe ... -show_entries stream=codec_name,codec_type,profile,sample_rate,channels -of json <fixture>` and `ffmpeg -hide_banner -loglevel error -i <fixture> -f null -` | 0 for all7 self-generated assets; positive M4A AAC/LC, negative ALAC/video, legacy genuine formats | Actual local tool metadata/decoding; **not** browser playback |
| Browser selection/PUT/CORS/private/public audio playback | NOT_RUN by Codex; handed to07P-B | No BROWSER_REAL claim |

The full suite was followed by final parser checks rejecting nested zero-size
boxes and encryption auxiliary/group metadata. The final unit run, focused
HTTP/DB media subset and final R2 run exercise that final validation policy.
The first DB-harness typecheck found a test binary-parser parameter typed as
IncomingMessage instead of Supertest.Response; corrected before successful
verification. No product test failure was hidden or changed into a skip. One
combined early shell invocation ended0 because lint ran after that type error;
its aggregate exit is not treated as a passed typecheck. Separate tsc then passed.

| Required scenario | Proven scope |
| --- | --- |
| Tiny valid AAC-LC M4A + canonical/alias intent, canonical signed PUT, finalize and DRAFT | Unit + real HTTP/Prisma; real R2 transfer/HEAD/private GET/seal/public bytes; independent local AAC decode |
| MP3/WAV/OGG regression | Genuine encoded fixtures through unit create/finalize; existing full unit/HTTP/DB suites and signer tests pass; not a fresh real-R2 playback claim for all old codecs |
| Fake/malformed/truncated M4A | Real MP3 renamed .m4a rejected, every truncated prefix of real M4A rejected, hostile box/descriptor/count/offset/timing mutations fail; no media or verified object created |
| Video, extra/unsupported track, ALAC, encryption/unsupported ASC | Genuine muxed video+AAC and ALAC fixtures rejected; handler/encrypted-entry/auxiliary/group and ASC mutations rejected. Unknown codecs/configs fail closed |
| MIME/checksum/size/expiry/cancel/foreign owner/missing PUT | Unit and actual HTTP/Prisma assert safe exact codes and zero asset; size cap unchanged; owned cancel removes exact pending objects. Actual signed-header mismatch is in final R2 verification |
| Double finalize and review | Same stored asset, one row; review still explicit; replay never promotes state; public404 before approval and after reject |
| Correct Entry FK / wrong Sense image FK | Actual HTTP/DB and R2 test assert Entry pronunciationAudioId; AUDIO used as Sense.imageMediaId gets400 and leaves null; Entry remains DRAFT, no publication |
| Playback / provider rights | Local fixture decoder only; browser NOT_RUN. Source/license/provenance gates unchanged, no external audio downloaded or provider called |

## Acceptance

The backend now supports the documented M4A AAC-LC subset through intent, canonical
signed PUT, immutable object validation, DRAFT review, approved byte delivery and
Entry audio linking, while preserving legacy formats and all authorization,
integrity, rights and publication gates. **CONDITIONAL** is appropriate until
07P-B proves actual target-browser playback/CORS. Unsupported/unknown M4A codecs
are intentionally truthful errors, not successful uploads with unusable media.
No production deployment or universal M4A support is asserted.
