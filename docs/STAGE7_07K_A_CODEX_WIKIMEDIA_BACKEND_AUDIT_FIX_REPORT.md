# Stage 7 — 07K-A Wikimedia backend audit, fixes and verification

Date:2026-10-23. **Wikimedia backend verdict: CONDITIONAL.** Confirmed technical
normalization defects are fixed and locally verified. Preview is independent of
import rights. Backend checks do not establish browser rendering/CSP acceptance
or legally clear any real Commons file for production import. No Stage7-wide GO.

## 1. Snapshot and changes

- Repository `E:\Project\VocaStep`, branch `main`, HEAD
  `8a715c8811d958dec70ec2c8b9768613d6c457e4`; initial working tree clean.
- Read root/nested AGENTS, README, design/resource rules, API package/scripts,
  Stage5 media contract/reports, current controller/DTO/provider/transport/rights,
  service/repository, media ingestion/publication and guarded DB/R2 harnesses.
- Changed backend runtime: `wikimedia.provider.ts`, `provider-http.ts`,
  `media-enrichment.service.ts`. Added unit files `wikimedia.provider.spec.ts`,
  `provider-http.spec.ts`; extended `test/media-enrichment.db-spec.ts`.
  Updated `docs/STAGE5_MEDIA_ENRICHMENT_API_CONTRACT.md` and this report.
- Gemini concurrently changed web image-discovery/TTS panels, API mapper,
  contracts and media fixtures/tests. Those files were read for handoff only and
  not edited/reformatted by Codex. No schema/migration/package/env changes,
  runtime synthetic fallback, credentials output, commit/push/deploy or dev-data
  mutations. Public Commons metadata is used only for limited live observations;
  fake provider/storage fixtures stay in tests.

## 2. Confirmed independent root causes

**A — missing previews.** Before the fix, `assetUrl` accepted only
upload.wikimedia.org for both original and thumbnail. A real search for
`accommodation` returned5 imageinfo records whose thumburl host was
**thumb.wikimedia.org**; all5 were incorrectly mapped to thumbnailUrl=null.
The upstream metadata was present. Wikimedia announced this thumbnail domain
transition in its [September2026 bulletin](https://diff.wikimedia.org/2026/09/16/wikimedia-foundation-bulletin-2026-issue-17/).
Originals remain on upload.wikimedia.org. The parser now accepts the two exact
HTTPS thumbnail hosts; no wildcard host or redirect allowance was introduced.

**B — false LICENSE_BLOCKED.** Actual metadata used a CC BY-SA3.0 URL without a
trailing slash, and a CC0 HTTP URL ending deed.en. Previous regex required exact
HTTPS/trailing-slash canonical forms, making already supported identities look
unsupported. Only those known URL spellings are canonicalized; the license family
allowlist is unchanged. Creative Commons publishes the corresponding canonical
identities for [BY-SA3.0](https://creativecommons.org/licenses/by-sa/3.0/) and
[CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en).

**C — insufficient mismatch checks.** Previous comparison matched license family
but not version: a CC BY4.0 label and BY3.0 URL could pass. Matching now requires
family and version. Negative test proves the mismatched pair remains BLOCKED.

**D — incomplete retry identity.** A failed image retry fingerprint covered only
SHA1/original URL/license ID/license URL. Changing creator/attribution while bytes
and license stayed the same did not invalidate the old attestation. A real DB
regression failed before the service fix and passes afterward: source metadata
change returns409 SOURCE_VERSION_CHANGED before a second download. Fingerprints
now bind MIME, title, creator, source page, attribution, normalized restrictions,
plain provider restrictions, rights status and verification status as well.

The original10 normalization regressions all failed on the previous mapper and
pass after the fix. These are actual red/green tests, not a claimed production
outage trace. The selected numeric candidate IDs below are public Commons IDs;
no private sense/user IDs or credentials are needed to show the mismatch.

## 3. Public metadata → normalized fields → usable preview

The first live query used the actual MediaProviderTransport, imageinfo url/mime/
sha1/extmetadata, width320, five search results. HTTP200,9835 JSON bytes. The raw
public response was retained temporarily outside the repository, not seeded into
runtime. Metadata-to-payload comparisons used the current mapper. A separate real
Nest HTTP request with a valid isolated sense is described in section6.

| Commons page ID / file                           | Source fields observed                                                            | Before                                             | After                                                                                      |
| ------------------------------------------------ | --------------------------------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 20943639, Accommodation myopie.png               | thumburl on thumb.wikimedia.org; PNG; CC BY-SA3.0, license URL ends `/3.0`        | thumbnail null; LICENSE_BLOCKED                    | actual thumb URL; canonical `/3.0/`; REVIEW_REQUIRED, SA + source/personal review remain   |
| 20943640, Accommodation hypermétropie.png        | same new thumbnail host and no-slash BY-SA3.0 URL                                 | same two technical failures                        | safe preview URL + REVIEW_REQUIRED; no automatic approval                                  |
| 27477539, Ljungris July2013.jpg                  | new thumbnail host; JPEG; BY-SA3.0                                                | null/false license block                           | preview URL + REVIEW_REQUIRED; byte reachability of this JPEG was not separately requested |
| 46792897, Accommodation (PSF) PT.png             | PNG; CC0; `http://creativecommons.org/publicdomain/zero/1.0/deed.en`              | thumbnail null, licenseUrl null/BLOCKED            | preview URL; canonical HTTPS CC0 identity; REVIEW_REQUIRED                                 |
| 83307615, Accommodation-far-point-near-point.svg | SVG original; provider raster thumb ending `.svg.png`; BY-SA4.0 URL without slash | no thumbnail; license + unsupported-original block | PNG preview present; original import still BLOCKED/UNSUPPORTED_IMAGE                       |

Actual bounded byte checks, with no redirect following and no import/storage:

| ID       | Request                        | Result                                               |
| -------- | ------------------------------ | ---------------------------------------------------- |
| 20943639 | provider PNG thumbnail GET     | 200,image/png,19818 bytes                            |
| 83307615 | provider SVG→PNG thumbnail GET | 200,image/png,16287 bytes                            |
| 20943639 | original GET                   | 200,image/png,24362 bytes                            |
| 83307615 | original GET                   | 200,image/svg+xml,21605 bytes; not rendered/ingested |

This establishes real preview bytes for two representative files, not universal
future URL health. Width320 is a request, not a fabricated URL or guaranteed
320-pixel response; current API can advertise330px thumbnails. This is consistent
with [MediaWiki Imageinfo](https://www.mediawiki.org/wiki/API:Imageinfo).

Field mapping:

| Raw field                      | Normalized field / policy                                                                                   |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| imageinfo.thumburl + thumbmime | thumbnailUrl and additive previewUrl/previewMime; exact safe hosts and raster type                          |
| imageinfo.url + mime           | originalAssetUrl + mime; independent of preview; SVG cannot be imported                                     |
| imageinfo.descriptionurl       | safe Commons sourcePageUrl; fallback is documented numeric curid permalink, not guessed title concatenation |
| extmetadata.Artist             | bounded plain creator; HTML stripped; empty stays empty/CREATOR_MISSING                                     |
| LicenseShortName + LicenseUrl  | uppercase label + canonical supported URL; pair must match family/version                                   |
| Restrictions                   | plain providerRestrictions plus ADDITIONAL_RIGHTS_REVIEW code; immutable provenance                         |
| pageid/sha1                    | numeric selection ID and original content fingerprint inputs; not user-supplied download URLs               |

The page-ID fallback follows [MediaWiki's documented curid contract](https://www.mediawiki.org/wiki/Help:Page_ID).
sourcePageUrl is an HTML description page, never an image byte endpoint.

## 4. Rights policy retained and decisions not made

- Existing supported families: BY/BY-SA2.0/2.5/3.0/4.0; CC0/PDM1.0 with matching
  label and URL. Exact creativecommons.org HTTP metadata can normalize to HTTPS;
  no HTTP resource is fetched. Optional slash/deed/deed.language variants are
  identity normalization, not new license authorization.
- NC, ND, unknown/absent/mismatched license, unsafe/missing originals, unsupported
  original MIME and missing creator remain BLOCKED. LICENSE_METADATA_MISSING is
  additive; LICENSE_BLOCKED and LICENSE_METADATA_MISMATCH are retained.
- Provider metadata is always PROVIDER_METADATA_UNVERIFIED. Successful mapping
  yields REVIEW_REQUIRED, never automatically ALLOWED. An unconfirmed request is
  rejected by DTO/service; an active ADMIN must explicitly attest rights, provide
  evidence/alt text and accept ShareAlike when applicable. rightsVerified in
  provenance records this attestation, not an independent legal guarantee.
- SHARE_ALIKE, SOURCE_AND_PERSONAL_RIGHTS_REVIEW and ADDITIONAL_RIGHTS_REVIEW are
  independent review obligations; they do not by themselves hide a preview.
  A missing creator cannot be repaired by a UI “anonymous” label. Public creator
  names were present on the five sampled records; this does not prove authorship
  for any other candidate.
- Preview is not download permission, approval or publication. SVG preview uses
  only a provided raster thumb; raw SVG import/rasterization into R2 was not added.
- POLICY_DECISION_REQUIRED for adding unsupported license/jurisdiction families,
  allowing SVG originals/rasterized import, weakening operator/SA/personal-rights
  obligations, or declaring a particular real image legally cleared. None of
  these decisions was silently made.

## 5. API contract and exact Gemini handoff

Base `/api/v1/admin/media-enrichment`. All endpoints retain active DB ADMIN,
Bearer authentication, trusted Origin on POST, safe envelopes/request IDs and
private,no-store headers. There is no new preview proxy endpoint.

GET `/images/search`: required senseId (ASCII ID,max30), optional query1–160,
page1–20/default1, provider=WIKIMEDIA. Returns data with provider,mode,query,page,
limit5,candidates,senseContext,hasMoreUnknown:true. Search is read-only for domain
data/operations; actor rate counters remain process-local. Errors are not empty
successes. A sensible default combines current headword with English definition,
falling back to meaningVi; explicit query overrides are supported. Discovery
relevance remains unverified: no confidence score or blanket semantic filtering
was invented. The lodging-context live search returned map icons/tax artifacts;
the admin still needs to inspect/refine context.

Additive candidate fields: previewUrl:string|null, previewMime:string|null,
previewStatus:THUMBNAIL|ORIGINAL|UNAVAILABLE, previewReasons:string[],
providerRestrictions:string. Optional for old provenance; mapper supplies them.
previewStatus describes metadata URL/type availability, not network reachability.
Reasons: THUMBNAIL_MISSING,UNSAFE_THUMBNAIL_URL,UNSUPPORTED_THUMBNAIL_TYPE,
ORIGINAL_PREVIEW_UNSUPPORTED,ORIGINAL_URL_UNAVAILABLE. Existing thumbnailUrl,
originalAssetUrl,sourcePageUrl,mime,license/rights/restrictions fields stay intact.

Actual normalized projection of the first public record (tracking query retained,
retrievedAt omitted here because it changes per request):

```json
{
  "id": "20943639",
  "provider": "WIKIMEDIA",
  "title": "File:Accommodation myopie.png",
  "thumbnailUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c2/Accommodation_myopie.png/330px-Accommodation_myopie.png?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "previewUrl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c2/Accommodation_myopie.png/330px-Accommodation_myopie.png?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "previewMime": "image/png",
  "previewStatus": "THUMBNAIL",
  "previewReasons": [],
  "sourcePageUrl": "https://commons.wikimedia.org/wiki/File:Accommodation_myopie.png",
  "originalAssetUrl": "https://upload.wikimedia.org/wikipedia/commons/c/c2/Accommodation_myopie.png?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original",
  "creator": "Hervé Darce",
  "licenseId": "CC BY-SA 3.0",
  "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/",
  "rightsStatus": "REVIEW_REQUIRED",
  "verificationStatus": "PROVIDER_METADATA_UNVERIFIED",
  "restrictions": ["SHARE_ALIKE", "SOURCE_AND_PERSONAL_RIGHTS_REVIEW"],
  "providerRestrictions": "",
  "mime": "image/png"
}
```

Use an image element/error state for previewUrl; thumbnailUrl remains compatible.
Do not inject SVG/HTML, show sourcePageUrl as bytes, hide all BLOCKED previews or
equate thumbnail success to import eligibility. Frontend CSP/Next image policy
must allow exact thumb.wikimedia.org if applicable. Codex did not change browser
policies or execute the07K-B browser acceptance. Gemini's current mapper was
observed still doing its own thumbnail/original fallback; full additive-field
consumption and reason translation need its final contract check.

POST `/images/import` remains UUIDv4 Idempotency-Key plus
`{senseId,candidateId,provider:"WIKIMEDIA",confirmRights:true,verificationEvidence,
altText,acceptShareAlike?}`. Candidate is numeric page ID1–12 digits; evidence10–1000,
alt text1–255 nonblank; booleans must be true. Browser URL/source/author/license
overrides are rejected400. Service re-resolves source and rights before reserving
an operation/downloading. BLOCKED→409 IMAGE_RIGHTS_BLOCKED; missing SA acceptance
→409 SHARE_ALIKE_CONFIRMATION_REQUIRED. Saved metadata changes on retry→409
SOURCE_VERSION_CHANGED; no second download. Earlier failed legacy-fingerprint
operations fail closed and require fresh review/new request; completed replay is
unchanged. Existing error codes include provider404/429/timeout504/unavailable503,
malformed502, unsafe URL400, size413, target404/stale409, auth401/403 and conflict409.

Full query/body/field delta is in
[STAGE5_MEDIA_ENRICHMENT_API_CONTRACT.md](./STAGE5_MEDIA_ENRICHMENT_API_CONTRACT.md).

## 6. HTTP, DB and real-storage evidence

Real HTTP+Wikimedia probe: guarded isolated fixture created a real entry/sense,
used POST/PATCH through existing admin APIs, then GET images/search with that
sense and query `accommodation lodging hotel`. HTTP200,WIKIMEDIA/live, five
candidates, context matched exact sense, media count0/operation count0. IDs were
8823866,32154003,32154014,32154020,94707236. First had missing license metadata and
stayed BLOCKED despite a preview; others stayed REVIEW_REQUIRED. Cleanup and
schema postflight passed. There were two public search requests and four bounded
asset GET checks, no bulk crawling, paid provider call or real-image import.

DB target verified before writes: **127.0.0.1:3306/
vocastep_learning_engine_test_05fa22bb0011**, actual10.4.32-MariaDB. Existing harness
checks exact endpoint/schema identity,12 migration names/checksums/history and
empty application tables. Fixtures register owned IDs and clean finally by exact
IDs, including operations/intents/media/audit. DB writers ran sequentially; no
matching test/browser writer was observed before those phases. Process checks are
not a cross-team exclusive lock. No dev/prod seed/reset/drop/migration or live
student data was used. Final postflights confirmed empty tables/history intact.

Existing real R2 opt-in/test-prefix configuration was validated privately before
use; nothing was enabled or invented in .env. The smoke runner maps every object
to its authorized run namespace and deletes only exact ledger keys, checking
HEAD404. Real Nest/Prisma/R2 image/audio DRAFT staging, provenance/replay, signed
GET bytes and signed PUT/finalize passed; DB cleanup/postflight passed. The
upstream Wikimedia/Google in that smoke is **fake**, not a real Commons rights
attestation or billable synthesis. The live Commons preview byte tests are
separate WIKIMEDIA_LIVE evidence. No signed URL or storage credential was printed.

DB_REAL_LOCAL tests with fake provider/storage additionally prove canonical
BY-SA rights+explicit confirmation→DRAFT, public GET404 until review, source/title/
creator/license/restrictions/attribution persisted, source fingerprint retained
in operation.input and linked by provenance.operationId, wrong sense/wrong entry
audio links400, intended sense link200, approval only by explicit admin200, public
GET200 only after approval, publication still blocked for incomplete content.
Existing media rejection tests use ARCHIVED (not a fictional REJECTED enum), clear
public URLs and deny public bytes. DRAFT metadata can be linked for editing under
existing policy; linking is not publishing. These review/link checks use fake
object storage, not the real R2 smoke's DRAFT-only assertions.

| Executed command / observation                                                       | Result                                                                                            | Evidence type                                                               |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| New10 mapper regressions before fix                                                  | exit1;10 failed                                                                                   | UNIT_MOCK red baseline                                                      |
| New fingerprint DB case before service fix                                           | exit1;1 failed, fixture cleaned                                                                   | DB_REAL_LOCAL red baseline                                                  |
| pnpm test                                                                            | exit0;520 tests,38 suites                                                                         | UNIT_MOCK                                                                   |
| pnpm test:e2e                                                                        | exit0;868 tests,22 suites                                                                         | HTTP_INTEGRATION with offline doubles                                       |
| pnpm db:status:learning-test                                                         | exit0; exact empty schema,12 migrations intact                                                    | DB_REAL_LOCAL pre/postflight                                                |
| pnpm db:test:learning-test                                                           | exit0;119 tests,24 suites,0 skipped;73.192s; cleanup PASS                                         | DB_REAL_LOCAL, real Nest/auth/Prisma, upstream/storage fake where injected  |
| Native guarded node --test --test-name-pattern=07K: test/media-enrichment.db-spec.ts | exit0;3 tests; final stronger provenance/download-counter assertions rerun; postflight PASS       | DB_REAL_LOCAL focused                                                       |
| Two public Commons searches + four asset GETs                                        | real200 metadata and PNG/SVG byte responses as listed                                             | WIKIMEDIA_LIVE                                                              |
| pnpm media:enrichment:smoke:r2                                                       | exit0; DRAFT staging/byte verification/replay/exact delete+HEAD404                                | R2_REAL_TEST; providers fake                                                |
| pnpm lint                                                                            | exit0 after fixing Jest matcher typing                                                            | Static API check                                                            |
| pnpm typecheck; tsc --project tsconfig.db.json --noEmit                              | exit0 each                                                                                        | API and DB harness types                                                    |
| pnpm build                                                                           | exit0                                                                                             | Nest/Prisma build                                                           |
| Scoped Prettier; scoped git diff --check                                             | exit0                                                                                             | Own changed API files/report; docs ignore explicitly bypassed for report    |
| Whole-worktree git diff --check                                                      | one observed foreign blank-line-at-EOF warning in web/lib/admin-media-enrichment-contracts.ts:300 | Concurrent Gemini file, preserved; not an API failure or a clean-root claim |
| Real browser CSP/Next/rendering and final07K-B acceptance                            | NOT_RUN by Codex                                                                                  | Frontend gate                                                               |
| Real Commons image import requiring per-asset rights attestation                     | NOT_RUN                                                                                           | No invented operator verification of a real file                            |

The first lint attempt found5 unsafe assignments from Jest's any-returning
asymmetric matchers in new tests; they were replaced with typed separate assertions.
The test command was rerun. No failing attempt is counted as green. R2 preflight
was initially checked with storage disabled in the test process, so it reported
false; a fresh process correctly validated the existing opt-in before smoke.

Process controls used for offline suites only:

```powershell
$env:MEDIA_STORAGE_PROVIDER='disabled'
$env:MEDIA_ENRICHMENT_ENABLED='false'
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_05fa22bb0011'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
pnpm db:status:learning-test
pnpm db:test:learning-test
```

R2 smoke separately honors existing file/process opt-in before disabling unscoped
runtime storage and injecting its run-scoped test adapter. No broad bucket cleanup.

## 7. Acceptance and remaining limits

Preview URLs/bytes now exist when Commons supplies usable raster thumbnails;
supported canonical license identity is recognized without removing rights gates;
changed source metadata cannot reuse an older attestation on retry. Import still
re-resolves safe originals, bounds MIME/size/checksum/signature/storage finalization,
requires explicit rights evidence, creates DRAFT and enforces review/target linking.
No runtime synthetic fallback, unconditional BY-SA grant or automatic publication.

**CONDITIONAL for Wikimedia backend integration.** Technical backend gates pass;
real R2 staging is demonstrated with fixture providers. Final browser rendering,
error-state/CSP acceptance and legitimate per-asset operator review remain separate.
No policy decision was made to admit currently unsupported files/rights, and no
claim of production readiness or overall Stage7 GO follows from this report.
