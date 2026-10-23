# 07O-A — Playable snapshot 422 audit and diagnostics

Date: 2026-10-23, Asia/Saigon. **CONDITIONAL — root cause verified; diagnostic
remediation verified on isolated fixtures. The real topic remains ineligible.**
No selection-policy defect was found for the reported five-word dataset. Do not
describe its learning failure as resolved or bypass its guard.

## Finding

The incident Sense `cmvfgooux004chgu1eciqtqcj` identifies the actual topic
**`describing-materialss`** (two trailing `s` characters), ID
`cmve07kbz0004ssu1vtpx2t9p`. This differs from the historical `describing-materials`
slug investigated in 07L. A bounded read-only Prisma probe against verified
loopback:3306 / `vocastep_dev`, MariaDB **10.4.32-MariaDB**, reproduced the current
engine's `NOT_ENOUGH_PLAYABLE_VOCABULARY` without a session write.

At the initial observation the topic was PUBLISHED, B1, with effective
`publishedAt=2026-10-23T03:35:49.182Z` and `updatedAt=03:35:49.183Z`.
`PublicationService.topicIssues` returned **[]**. All five Entry/Sense records
were PUBLISHED, with nonblank Vietnamese meanings, B1 levels and example sentences.
They are **five different Entries and five different normalized headwords**.
Every Entry references **the same pronunciationAudioId**. Three Senses also share
one imageMediaId. This is a real FK assignment/candidate-uniqueness deficiency,
not five senses of one word, absent thumbnails, wrong joins or missing media.

```text
linked=5 → eligible_status=5 → publication_media_approved=5
unique_entries=5; unique_headwords=5; unique_image_urls=3; unique_audio_urls=1
greedy_selected_candidates=1 → minimum_required=5 → no final snapshot/session
```

Only `departure` is selected. Every subsequent candidate first fails shared audio
against that accepted item. The purple image used by the second candidate never
enters the selected-image set because that candidate is already rejected. Thus a
post-filter array print cannot reveal the full three-image/one-audio funnel.
The supplied `Selected content snapshot items` log statement is not present in
the audited current backend source; its array alone was not used as causal proof.

**Freshness:** a second read, completed at 04:14:49 UTC (11:14:49 +07), found the
same topic DRAFT, `publishedAt=null`, `updatedAt=2026-10-23T04:10:15.463Z`; the
five shared-media assignments were unchanged. An external operation changed its
publication state during this audit. This agent made no dev-data writes and did
not restore/re-publish it. Current direct domain evaluation therefore returns
`TOPIC_NOT_PUBLISHED`; learner lookup would hide it with 404. Initial and later
observations must not be combined into one fictional transaction or a claim
about the currently running listener's exact DB/build.

## Record evidence and remediation targets

`TopicVocabulary` has no independent ID: its PK is `(topicId,vocabularySenseId)`.
In this table every link has the topic ID above; sequence is `displayOrder`.
Content/media are common editorial records guarded by ADMIN, without per-editor
ownership fields. Reviewer presence was checked as a boolean; user IDs/names were
not emitted. Full URLs, object keys, scope hashes and provider payloads are omitted.

| Sequence | Sense ID | Entry ID | Normalized headword | imageMediaId | pronunciationAudioId | First selection result |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | cmvfgooux004chgu1eciqtqcj | cmvfgoouo004ahgu1db5c0jxa | departure | ac8a1ed7b665bee6a49aef8703eb7f | 0272e8d42b7534842d0c5ade95d32d | Accepted |
| 2 | cmvfgooth0042hgu1e21vki49 | cmvfgoot80040hgu12z64k0uc | destination | 2ab42e65cc7921a1bea12e26bd847f | same audio above | sharedAudio; rejected |
| 3 | cmvfgoovo004hhgu1av04hbmd | cmvfgoovf004fhgu1sz32e2rc | journey | same image as sequence 2 | same audio above | sharedAudio; rejected |
| 4 | cmvfgoowe004mhgu19ihz6d6z | cmvfgoow5004khgu1q8wvorhe | hostel | 9e89a0648a1b3f9b7814f25000bcff | same audio above | sharedAudio; rejected |
| 5 | cmvfgoora003nhgu19cpegg04 | cmvfgoor0003lhgu1yh6fkh1x | accommodation | same image as sequence 2 | same audio above | sharedAudio; rejected |

Shared observations for **every** row:

- Entry/Sense status PUBLISHED; Sense and Topic B1; nonblank meaning and sentence.
  Sentences/definitions/part-of-speech are not required for this engine's generated
  questions; meaning/headword and CEFR are checked. Topic status changed as above.
- Both linked media relations exist, match their FK and expected IMAGE/AUDIO
  type, are APPROVED, and have reviewer/time present. MediaStatus has
  DRAFT/APPROVED/ARCHIVED, not a REJECTED enum; rejection is represented by ARCHIVED.
- Three image assets have `image/png`, source metadata referring to pink/purple/
  yellow starter colour assets, license `CC0-1.0`, and managed `s3` verified-key
  shape. This metadata raises a semantic review question for travel vocabulary;
  no visual inspection of the actual image bytes was performed.
- The shared audio is `audio/mpeg`, locale `zz`, source `zzzz`, license `zzz`.
  These existing strings pass current nonblank metadata/locale syntax rules.
  They are **not evidence of meaningful pronunciation or independently verified
  rights**. All four assets have null `enrichmentProvenance`; provider-specific
  immutable target/text/rights constraints therefore do not apply to them.
- Media URLs exist and are managed gateway identities rather than external
  provider previews. The verified object-key format was checked; R2 HEAD/GET,
  actual speech, correct MIME bytes, playback and CORS were **not checked**.
  Later game URL/pairing checks are not reached because the minimum already fails.

The exact incident Sense also belongs to DRAFT topic
`starter-v1-b1-travel-accommodation` (`cmvfgooqs003jhgu1t3z1kjgn`), which has eight
links and additional DRAFT/missing-media content. This second context explains
shared Entry use; it is not the five-link incident topic and is not asserted ready.
Changes to these shared Entries affect all contexts and must remain explicit
editorial actions.

Admin remediation checklist (not performed):

1. Verify pronunciation and licensing of the shared audio; assign an independently
   reviewed, correct audio asset to **each intended Entry**. Five different words
   must have five distinct usable audio URLs; do not duplicate IDs just to pass.
2. Review each exact Sense image for meaning, including the colour-asset provenance.
   Replace ambiguous/misassigned illustrations. In particular, destination,
   journey and accommodation cannot all use the same purple-image identity in
   this matching set. Five distinct correct reviewed images are required.
3. Retain real source/license/attribution/locale evidence and explicit approvals;
   inspect media bytes separately. No generated placeholders or auto approvals.
4. Recheck both affected topics/dependencies. Use existing Admin readiness; publish
   explicitly only when appropriate, then verify learner readiness and start.
   Unpublishing/re-publishing alone cannot fix shared-media assignments.

## Source path and unchanged policy

Source references are relative to `apps/api/`, using the audited worktree:

| Stage | Evidence |
| --- | --- |
| HTTP/auth/DTO | `src/learning/learning.controller.ts:35`, `:55`; guards AuthEnabled→AccessToken→Learner→AuthOrigin for writes; active DB STUDENT identity, validated slug/targetLevel, unknown fields rejected |
| Transaction/lookup | `src/learning/learning.repository.ts:41`, `:103`; exact slug, PUBLISHED and effective timestamp; Serializable transaction/retry; no learner-controlled ownership |
| Full relation graph | `src/admin/publication.service.ts:16`; TopicVocabulary order displayOrder then Sense ID, include Sense.imageMedia and Entry.pronunciationAudio; no child where/distinct/take/pagination |
| Editorial eligibility | `publication.service.ts:69`, `:139`; at least 5 linked senses; CEFR, nonblank text, synthetic/archive/ordering constraints, media type/review/URL/metadata/rights/target checks |
| Provider constraints | `src/media-enrichment/media-rights.ts:6`; provenance-bound storage, license/rights/attribution, Sense/Entry target and TTS text when present; unchanged |
| Snapshot selection | `src/learning/learning.engine.ts:166`, `:212`, `:249`; every linked Entry/Sense must be PUBLISHED before selection; skip duplicate normalized headword OR image URL OR audio URL; first 20 **accepted** items |
| Normalization | engine `:27` trims outer whitespace and lowercases; preserves punctuation/internal whitespace. Admin `canonicalHeadword` also NFC-normalizes stored lookup keys; DB Entry.normalizedHeadword is unique. No normalization/scoring policy changed |
| Game safeguards | engine `:301` onward and `safeGameUrl :101`; opaque/independent IDs, no lexical answer leaks, common parent directories, distinct stems/prefixes, managed asset metadata checks |
| Fresh content | `src/learning/learning.service.ts:48`, `:59`, `:202`, `:220`; live validation for preflight/create/resume/activity operations; valid changed snapshots 409; invalid content 422; no persistent readiness cache or content revision field involved |
| Catalogue distinction | `src/content/content.repository.ts:130`; preview/count is published same-level senses with Entry not ARCHIVED, not distinct playable media. The incident Entries were all PUBLISHED, so this weaker preview predicate did not cause the drop |
| Error projection | `src/common/http/api-exception.filter.ts:57`, `:103`; only explicit domain exception maps to LEARNING_TOPIC_NOT_READY; projects safe details, retains requestId |
| Persistence | `prisma/schema.prisma:328`, `:351`, `:366`, `:390`, `:403`; no Entry-unique media FK and no link-level readiness column; join PK prevents repeated exact Sense links within one topic |

All five activities use the **same** 5..20-item snapshot: AUDIO_TO_WORD needs
audio and distinct word options; WORD_TO_IMAGE needs word/image options;
AUDIO_TO_IMAGE needs audio/image options; FILL_IN uses image plus whole-word
mask/input; DICTATION uses audio plus typed word. Vietnamese meanings are retained
for results. Images/audio must also obey existing answer-secrecy restrictions.
No HTTP download was added to per-request readiness. No wrong SQL join, OR/AND
status defect, stale cache, N+1 query or limit-before-filter cause was reproduced.

## Narrow diagnostic change

Only backend source/tests and this report are changed by 07O:

- `src/learning/learning.engine.ts:216–300`: preserve the exact selected set/order,
  collect bounded rejection codes against previously **accepted** items, count
  full-candidate uniqueness independently on failed minimum selection, and attach
  internal diagnostics. One bounded debug event contains counts/reason enums,
  without headwords, IDs, URLs, reviewers or provider payloads. No per-item log.
- `src/learning/learning-readiness.error.ts:23–78`: internal optional selection
  diagnostics, never automatically projected. Keep NOT_ENOUGH_PLAYABLE_VOCABULARY;
  add the already-existing ACTIVITY_MEDIA_NOT_READY reason when at least five
  words are present but too few distinct images/audio. Its safe message identifies
  shared image, shared audio or both. No new learner enum/schema/status/route.
- `src/admin/admin.service.ts:224–254`: existing ADMIN readiness learningIssues
  gains `playableSelectionCount` and ordinal-specific `duplicateHeadword`,
  `sharedImage`, `sharedAudio` issues. Existing `learningAssetsInvalid` is retained.
  Existing 50-issue cap/truncation indicator and role guards remain.
- New `src/learning/playable-selection.spec.ts`: independent regression scenarios
  for exact incident pattern, each media kind, repeated words/Entry, case/NFC
  forms, 4/5/6 boundaries, valid later candidates, 20-item limit after filtering,
  determinism, identity preservation, log secrecy and bounded diagnostics.
- `test/learning.db-spec.ts:107–344`: two new 07O native DB tests for actual
  Nest/auth/Prisma response, Admin reasons, no failed-session writes, shared Entry,
  corrected owned fixtures, concurrent create/resume and the entire five-activity
  submit flow. Earlier tests are preserved.

Status/review/publication guards, rights policy, safe URLs, minimum5, maximum20,
selection greediness, score authority, activity order and permissions are unchanged.
No frontend/shared contract file, dependency, schema, migration, env file or seed
is edited. No new configuration requires `.env.example` changes. SQL and query
count are unchanged; failed-minimum diagnosis adds O(n) in-memory counting over
the already loaded topic, with at most 50 sampled rejected rows. No performance
benchmark or production latency claim is made.

## Backend → frontend contract: 07O shared-media refinement of 07L

Existing 07L enum/shape is retained. Before, the supplied incident HTTP422 had
only this detail, also consistent with the initial read-only domain reproduction
(no independent live-user HTTP retry):

```json
{"field":"topic","codes":["NOT_ENOUGH_PLAYABLE_VOCABULARY"],"messages":["This topic does not yet have enough distinct playable words."]}
```

After, actual Nest/Prisma HTTP evidence for the equivalent isolated fixture:

```json
{
  "success": false,
  "message": "This topic is not ready for practice. Please choose another topic or try again later.",
  "error": {
    "code": "LEARNING_TOPIC_NOT_READY",
    "details": [
      {"field":"topic","codes":["NOT_ENOUGH_PLAYABLE_VOCABULARY"],"messages":["This topic does not yet have enough distinct playable words."]},
      {"field":"topic","codes":["ACTIVITY_MEDIA_NOT_READY"],"messages":["Some words share the same practice images and pronunciation audio."]}
    ]
  },
  "requestId": "illustrative-request-id"
}
```

The shown requestId is illustrative; the test asserts the real nonempty ID and
does not manufacture it. No direct live-user POST was attempted. Learner
preflight returns 200/learningReady:false with the same ordered reasonCodes.
Ready POST remains 200 with unchanged session DTO and ordered activity types.
No internal counts/ordinals/selection object are added to learner responses.

Frontend handoff: map the existing ACTIVITY_MEDIA_NOT_READY code to e.g.
“Ảnh hoặc âm thanh cần được chuẩn bị lại cho các hoạt động”; render all relevant
safe reasons with NOT_ENOUGH_PLAYABLE_VOCABULARY. English messages can now be
more specific; do not use exact message text as a machine key or assume missing
approval. Admin consumers may localize the new issue codes: `sharedAudio` →
“Âm thanh đang trùng với từ đã chọn trước đó”, `sharedImage` → “Ảnh đang trùng”,
`duplicateHeadword` → “Từ đang trùng”, `playableSelectionCount` → selection summary.
Issue indexes are zero-based positions in the ordered linked graph, not IDs;
refetch after edits. This is a backend handoff, not a claim about UI rendering.

## Verification and provenance

Baseline HEAD: `8a715c8811d958dec70ec2c8b9768613d6c457e4`, branch main;
Node **22.13.1**, pnpm **10.34.5**, actual generated Prisma **7.10.1**, installed
NestJS core **11.2.7**, API package **0.0.1**, TypeScript **5.9.3**.
Read root AGENTS/README/design/resource rules, API manifests/README, Prisma models,
backend/learning/local-DB contracts, Stage6 readiness and Stage7 07E, 07K, 07L,
07M source reports. **No 07N report exists in the inspected docs inventory**;
current media-rights/enrichment source is the actual restriction authority.
Historical reports' PASS counts are not inherited as fresh verification.

The initial worktree already had modifications in API exception/learning/media
enrichment modules, their tests, web learning/media UI/client/test files, Stage5
contract and untracked 07K/07L/07M reports plus readiness/provider tests. These
were preserved. In particular, 07L engine/error/DB test edits predate 07O; the
whole Git diff must not be attributed to this task. Concurrent web changes also
appeared during execution, including learning-contracts.ts; none were edited.

DB tests used a newly reserved schema **127.0.0.1:3306/
vocastep_learning_engine_test_07a023c0de01**, not the shared Gemini schema or dev.
Existing guarded create refused pre-existing targets, verified MariaDB identity,
then deployed exactly the existing 12 checksum-verified migrations to this new
empty test schema. Native tests used exact owned fixture cleanup. Final guarded
status proved all application tables empty and migration history intact. The
empty schema/history are retained; no drop/reset/truncate. Dev queries used only
identity SELECT and bounded findMany over the exact supplied Sense relationship.
A temporary backend-only probe was removed after the read-only audit; it never
called mutation methods. No shared listener was stopped, restarted or written.

Commands were run from repo root unless indicated. For the four DB commands,
the process set VOCASTEP_LEARNING_TEST_DATABASE and
VOCASTEP_LEARNING_TEST_CONFIRMED to the exact isolated name above. No credential
or full connection URL was printed.

| Exact command/check | Exit/result | Classification |
| --- | --- | --- |
| Temporary API-cwd `pnpm exec ts-node --project tsconfig.db.json scripts/playable-audit-local.ts cmvfgooux004chgu1eciqtqcj` | 0 on successful initial/later reads; real FK/status evidence above | DB_REAL_LOCAL, read only; no live-user HTTP |
| API-cwd `pnpm exec jest --runInBand learning/playable-selection.spec.ts learning/learning-readiness.spec.ts learning/learning.engine.spec.ts` | 0; initially 53 tests/3 suites before final extra Unicode case | UNIT_MOCK |
| `pnpm db:learning-test:create` | 0; new empty target, identity verified | DB_REAL_LOCAL preflight |
| `pnpm db:migrate:learning-test` | 0; 12 migrations, empty app tables | DB_REAL_LOCAL test schema only |
| `pnpm db:test:learning-test` | 0; **123/123 tests, 24 suites, 0 skipped**, 77.530s; includes both new 07O tests | HTTP_INTEGRATION + DB_REAL_LOCAL; fixture media metadata, no real storage downloads |
| `pnpm db:status:learning-test` | 0 after suite; complete checksums/history, no application rows | DB_REAL_LOCAL postflight |
| `pnpm --filter @vocastep/api test` | 0; **547/547**, 40 suites, final 10.145s | UNIT_MOCK |
| `pnpm --filter @vocastep/api test:e2e` | 0 with process-only offline config below; **876/876**, 22 suites, 25.155s | HTTP_INTEGRATION with offline persistence/provider doubles |
| `pnpm --filter @vocastep/api typecheck` | 0 initial and final, after serialized Prisma regeneration | TypeScript / Prisma |
| API-cwd `pnpm exec tsc --project tsconfig.db.json --noEmit` | 0 | Backend DB harness type check |
| `pnpm --filter @vocastep/api lint` | 0, including final runtime/test edits | API ESLint |
| `pnpm --filter @vocastep/api build` | 0 after final runtime edits, serialized Prisma generation/Nest compilation | Nest build |
| Scoped Prettier and `git diff --check -- <07O-owned paths>` | 0 | Formatting |
| Real R2 / real provider / browser | NOT_RUN | No R2_REAL_TEST or BROWSER_REAL claim |

Mandatory scenario coverage in the fresh runs:

| Scenario | Evidence and result |
| --- | --- |
| Exactly five eligible distinct words, correct reviewed FK media | New 07O DB test restores only owned fixtures: snapshot exactly5 in link order, media identities unchanged, session200, all five activities/submit COMPLETED |
| Five senses of one Entry/headword | New 07O DB test: canonical not-enough reason, zero session; unit case/outer-whitespace variants also collapse |
| Missing/unapproved/wrong-kind media, rights/target problems | Existing 07L DB mutation matrix and readiness unit cases passed in these runs; preserves specific media/status/rights/level reasons, preflight agrees, no learning writes |
| Actual 5→1 incident and limit/join hypothesis | New unit and actual HTTP/DB shared-audio/image cases reproduce deficiency; valid restored5 succeeds. Unit25-candidate case proves limit after accepted-item filtering. No wrong-join/cache regression was invented |
| DRAFT/not published/readiness changed | Existing 07L real HTTP/DB private404 and post-preflight revoked-media422 tests passed; later valid-but-changed content remains409 |
| Multiple senses/repeated links/normalization/4–6 boundary | New unit cases cover 4/5/6, repeated Entry/word, mixed case/NFC and deterministic later candidates; existing content DB duplicate-pair P2002 and Admin duplicate/order tests passed. Engine does not newly equate decomposed Unicode or internal whitespace |
| Authenticated STUDENT/ownership/idempotent create/resume | New concurrent create/resume returns one ID; existing real Learning/assignment suites cover unauthorized roles, foreign ownership, authoritative identity/scores, sequence/retry and grant revocation |
| Asset identity, draft secrecy, no accidental writes | New HTTP/DB assertions exclude internal IDs/selection/storage fields from error, preserve exact success media URLs, and prove zero sessions/attempts/questions/answers on rejection. Existing draft/review guards passed. Byte/browser availability remains NOT_RUN |

Execution issues are disclosed: the temporary probe initially failed TypeScript
ConfigService generic typing and then attempted JSON serialization of a BigInt
server port; corrected before its successful read, no writes. Two concurrently
invoked package commands both regenerate Prisma and collided: HTTP generation
failed ENOTEMPTY and build saw incomplete generated types. Regeneration and
subsequent execution were serialized. An unconfigured offline HTTP invocation
then failed 817/876 tests at app bootstrap because Jest's NODE_ENV=test rejects
the preserved `.env` development HTTP media gateway; this is not evidence of 817
business regressions. Final offline HTTP execution used **process-only**
MEDIA_STORAGE_PROVIDER=disabled and MEDIA_ENRICHMENT_ENABLED/GOOGLE_ENABLED/
WIKIMEDIA_ENABLED=false, with test-specific services/config still injected by
the existing harness. No shared config/runner or `.env` was changed.

Global `git diff --check` also found concurrent web EOF blank-line issues in
admin-media-enrichment-contracts.ts and learning-contracts.ts. They are outside
this task. Only scoped backend formatting is accepted; workspace-wide format /
web build are not claimed green.

## Verified scope and remaining work

The backend correctly refuses the actual shared-media combination and now
explains its selection loss to Admin, with stable safe learner reasons. Corrected
**isolated** five-word fixtures start/resume and complete all activities without
weakening any editorial/game gate. The real topic was not corrected or started;
at last read it is also DRAFT. Browser/media-bytes/provider/production behavior
remains unverified. **CONDITIONAL** applies to this audited backend diagnostic
change; **NO-GO** for claiming the affected real topic or full system is ready
until the explicit editorial prerequisites and real playback checks are met.
No commit, push, deployment, production access or real-data mutation occurred.
