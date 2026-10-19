# Prompt 21 - Real content and five-activity Learning E2E

Verification date: 2026-10-19 (Asia/Saigon). Repository: `E:\Project\VocaStep`, branch `main`.

**Full real-browser Learning journey: BLOCKED / NOT RUN.** Existing local API reads and regression checks passed. They do not establish authenticated frontend-to-database Learning or real media playback. No application code or test harness was changed for Prompt 21.

## Environment and prerequisites

The inspected environment is the existing authorized local development setup: web `http://localhost:3000`, API `http://localhost:3001/api/v1`. Existing listeners were web PID 28576, API PID 16680 and database port 3306/PID 27836. Listener presence alone does not identify the API's selected database or its ownership. No production endpoint, storage or database was used.

Database engine/version and selected schema: **NOT VERIFIED in this run**. No direct database connection, schema inspection, migration or DB test command was performed. Earlier reports identify XAMPP MariaDB 10.4.32 and separate dev/isolated schemas; those are historical results, not current target verification. Public catalogue reads through the running API succeeded, but no successful learner authentication or authenticated persistence round trip was attempted.

| Required gate | Current evidence | Outcome |
| --- | --- | --- |
| Explicit local/test target | Existing loopback web/API; no remote target selected | Local API preflight only; any later authenticated write must verify the effective DB/storage target first |
| Auth-enabled API and database | Health and catalogue 200; anonymous auth, Learning and Admin GETs 401. Current guard order checks auth settings before bearer validation; disabled auth would return 503 | Auth-enabled guard path observed; authenticated DB-backed learner session NOT VERIFIED |
| Existing authorized STUDENT account/session | No learner session or approved private learner test mechanism supplied for this run. Earlier authorization concerned an existing Admin, which must not impersonate STUDENT | BLOCKED |
| Published topic at known level | Fresh `GET /topics?level=<code>&page=1&limit=1`: HTTP 200, `meta.total=0`, empty data for all seven levels | BLOCKED; selected topic slug/CEFR: NONE |
| At least five distinct eligible same-level senses and approved accessible image/audio | No public candidate to inspect or fetch | BLOCKED; media approval counts, reachability, MIME and browser playback NOT VERIFIED |
| Author-maintained authorized answer manifest | No manifest supplied; repository filename search found smoke scripts/reports, no real-topic answer manifest | BLOCKED; no private answer extraction performed |
| Approved real storage/media origin and browser access | All eight storage-smoke process controls/config names absent; running API private storage configuration deliberately not inspected | Live R2 and browser storage CORS BLOCKED / NOT RUN |

The seven fresh public results were `PRE_A1: 0`, `A1: 0`, `A2: 0`, `B1: 0`, `B2: 0`, `C1: 0`, `C2: 0`. These are **API-visible totals**, not a direct SQL count of all PUBLISHED records. Future publication times or other visibility rules may affect them. Prompt 13's two DRAFT topics / zero approved assets were not re-queried and are not reused as current counts.

Process-only presence inventory also found `AUTH_ENABLED`, `JWT_ACCESS_SECRET`, `DATABASE_URL`, `WEB_ORIGIN` and `NEXT_PUBLIC_API_BASE_URL` absent from the agent process. That does **not** imply they are absent from the existing API process. The eight absent storage names are `MEDIA_STORAGE_REAL_SMOKE`, `MEDIA_STORAGE_SMOKE_PREFIX`, `MEDIA_STORAGE_PROVIDER`, `MEDIA_STORAGE_ENDPOINT`, `MEDIA_STORAGE_REGION`, `MEDIA_STORAGE_BUCKET`, `MEDIA_STORAGE_ACCESS_KEY_ID`, `MEDIA_STORAGE_SECRET_ACCESS_KEY`. No values or private environment files were read or printed.

## Checks actually executed

| Command/check | Observed result and limits |
| --- | --- |
| `git status --short`, `git diff --stat`, `git diff --numstat`, `git branch --show-current`, scoped `git diff`, `git diff --cached --name-only` | Branch main, four pre-existing Prompt 20 changed files, empty staged-file list. Existing work preserved |
| `Get-NetTCPConnection -State Listen` filtered to local application/test ports | Existing 3000/3001/3306 listeners; test ports 3100-3102 free before browser run |
| `Invoke-WebRequest -Uri http://localhost:3000 -Method Head -UseBasicParsing -TimeoutSec 5` | HTTP 200; availability probe, not authenticated browser evidence |
| `node apps/web/test/real-api-read-smoke.cjs` | PASS, exit 0: 13 assertions using the actual typed frontend API client, real local HTTP, no mocks/writes. Covers seven ordered levels, topic pagination/search, missing topic/preview 404, invalid level 400 and invalid bearer 401 |
| Inline Node `fetch` read-only probe, passed to `node -` | Exit 0; 12 GET responses observed: health/CEFR 200, anonymous `/auth/me`, `/learning/sessions/preflight-unavailable`, `/admin/media-assets` each 401 `UNAUTHORIZED`, and seven empty topic pages 200. No login/register/refresh or mutation |
| API response CORS headers with `Origin: http://localhost:3000` | The five health/CEFR/protected-route probes returned exact `Access-Control-Allow-Origin: http://localhost:3000` and `Access-Control-Allow-Credentials: true`. This is Node header inspection, not browser enforcement, storage CORS or proof of restricted-origin policy |
| PowerShell `[Environment]::GetEnvironmentVariable(name, 'Process')` presence-only inventory | Names/presence only, as listed above; no private `.env` inspection |
| `pnpm --filter @vocastep/web test:e2e` | PASS, exit 0: 69/69 Chromium regressions, including 375/768/1280 layouts. Admin/storage requests use mocks; Learning uses real Nest LearningService over HTTP with an in-memory repository. No real database or approved object provider |
| `pnpm validate` | PASS, exit 0: Prisma schema validation, all six offline migration artifacts/CHECKs, format, lint, strict typechecks, 163/163 API unit, 296/296 HTTP/safety, 29/29 web core tests and both production builds. Restores ordinary web build after browser-specific build |
| `git diff --check` | PASS after documentation update; no whitespace errors |

Final availability recheck: web 3000/PID 28576 and database 3306/PID 27836 still listened, but API 3001 no longer listened, PID 16680 was absent and the final health GET was unavailable. The agent issued no API stop/kill/restart command; the cause of disappearance was not established. Validation rebuilt generated/API artifacts, so its potential interaction with the existing dev process is unverified. Earlier successful API observations remain valid for their measurement time only. Restore the existing API through its owner-managed dev workflow and repeat readiness checks before a real journey; no claim is made that all user services remained available at completion.

Browser regression and validate were executed sequentially by a temporary Python child-process wrapper invoking the installed pnpm CLI. A secret-free temporary Node preload denied reads of private `.env`/`.env.*` files (examples excluded) before framework loaders ran. Only child `NODE_OPTIONS` changed; the preload was removed by temporary-directory cleanup. No persistent configuration mechanism was added. This is the same verification isolation documented in Prompt 20, not a modification to normal developer scripts.

All test assertions passed on this run; no application fix was needed. Expected exception-filter logs in HTTP negative tests exercise injected failures/disabled services and did not indicate a failed test. Browser output included the non-failing NO_COLOR/FORCE_COLOR warning. Some exploratory source-path guesses did not exist and were corrected using the actual source tree; no product failure was inferred from those reads.

## Real journey results

Prompt aliases MATCH_UP_1/2/3 map to the existing first three enums below; no alternate enum or API was introduced. The current Learning API requires an active STUDENT, trusted Origin on POST, server-provided session/attempt/question IDs, persisted response counters and server submit results. FILL_IN expects the complete word/phrase (`WHOLE_WORD`).

| Real-browser scenario | Result | Missing evidence |
| --- | --- | --- |
| Existing learner login, CEFR selection, real topic/detail/preview | BLOCKED / NOT RUN | Authorized private learner session, verified target and eligible published topic |
| `AUDIO_TO_WORD` - play audio, choose written word | BLOCKED / NOT RUN | Candidate, approved reachable audio and authorized manifest |
| `WORD_TO_IMAGE` - pointer/touch word-image selection | BLOCKED / NOT RUN | Candidate, approved reachable images and authorized manifest |
| `AUDIO_TO_IMAGE` - play audio, choose image without written answer | BLOCKED / NOT RUN | Candidate, approved audio/images and authorized manifest |
| `FILL_IN` - enter whole word/phrase from picture/context | BLOCKED / NOT RUN | Candidate, approved image and authorized manifest |
| `DICTATION` - play audio, enter whole word/phrase | BLOCKED / NOT RUN | Candidate, approved audio and authorized manifest |
| Correct and wrong answers; persisted answer receipts; submit/review/score agreement | BLOCKED / NOT RUN | Real disposable test journey and permitted answer cases |
| No protected correctness/answer mapping before submit | BLOCKED / NOT RUN against real data | Offline/core/browser assertions passed; no real pre-submit attempt was created |
| Server activity order, ownership, safe refresh/resume, distinct retries/history, frozen first-attempt total | BLOCKED / NOT RUN against real database/browser | Verified persisted learner journey. Regression coverage is not live persistence evidence |
| Completion/abandon follows server state | BLOCKED / NOT RUN | No real session created |
| Real R2 operations/privacy/exact-key deletion and browser CORS/playback | BLOCKED / NOT RUN | Approved non-production storage scope/configuration, accessible media and real-origin browser run |
| Oracle MySQL 8.4, production/deployment verification | NOT RUN | Outside the authorized local check; not established by MariaDB history or offline validation |

No focused real-learning command was run or invented: the repository has no dedicated real-learning Playwright project and the required gates failed before harness implementation. `pnpm media:smoke:r2` was not rerun with missing process configuration; Prompt 20's refusal result remains historical. `pnpm db:test:learning-test` and the write-capable `pnpm --filter @vocastep/api exec ts-node --project tsconfig.db.json test/real-api-smoke.ts` were not run: they create temporary users/synthetic fixtures and are not a substitute for the authorized existing learner plus real published content. No accounts, approved media or publications were created to force a pass.

## Static integration conflict to resolve before the next real run

Current source shows a concrete contract mismatch: `apps/api/src/admin/admin.service.ts` derives approved managed-media URLs as `${publicBaseUrl}/${media.id}`, and `apps/api/src/media/public-media.controller.ts` serves `/media-assets/:id`. These URLs have no filename extension. `safeGameUrl` in `apps/api/src/learning/learning.engine.ts` requires an opaque 16-64 hexadecimal/hyphen basename **with** an image/audio extension. The existing gateway IDs also use the project's CUID format rather than that filename contract.

Consequently, approval/publication of gateway-backed media alone does not establish Learning eligibility. This is a source-level integration conflict, **not an observed failing real session**: no candidate or authenticated session was available. No URL was renamed, validation weakened, media altered or backend logic changed. Before relying on managed R2 media for Learning, review and reconcile approved gateway identity with the documented anti-answer-leak policy, with focused authorization/secrecy tests. Do not add arbitrary extensions to stored URLs or bypass the gate in an E2E harness.

## Isolation, files and next prerequisites

Real learning sessions/attempts/answers, accounts, content and storage objects created by this task: **0**. Cleanup: **NOT_NEEDED**; exact-key cloud deletion was not tested. No before/after DB counts were taken and no direct SQL claim about unchanged row counts is made. Only read-only real API calls were sent; all mutation exercises ran in the isolated in-memory/mocked regressions. Test runner services on 3100-3102 shut down; user web/database listeners remained, while the API disappeared as noted above. No unrelated database/content mutation was performed.

Prompt 21 changes only:

- `docs/REAL_LEARNING_E2E.md` (new): this evidence, gate/coverage matrix and remaining prerequisites.
- `docs/IMPLEMENTATION_PLAN.md`: append dated Prompt 21 outcome and link to this report, retaining earlier entries.

Pre-existing Prompt 20 work remains in `apps/api/scripts/media-smoke-r2.ts`, `apps/api/src/media/r2-smoke-command.spec.ts` (untracked), `docs/MEDIA_STORAGE.md` and the earlier plan section. No file was deleted. No new real E2E harness was added because its prerequisites are unavailable; this is the explicit BLOCKED completion path allowed by Prompt 21.

To unblock: privately confirm the effective non-production API/database and storage target, supply an existing authorized STUDENT test session through the approved private mechanism, identify an editor-published topic/level with at least five distinct eligible published senses and approved licensed image/audio, and provide its author-maintained answer manifest. Resolve the managed-media URL conflict before selecting gateway-backed content. Then verify real browser image/audio delivery and relevant CORS, add/reuse a fail-closed opt-in real suite, and execute the full journey/score/resume/retry checks with exact owned-artifact retention/cleanup. Never send passwords/tokens in chat or publish content merely to make a test pass.

No application source, schema/migrations, dependency/lockfile, real environment file, credentials, account/content/media, bucket/CORS, CI/deployment, Git index/remotes/history was changed by Prompt 21. Ignored generated Prisma/build/test artifacts were refreshed by regression commands. No install, stage, commit or push occurred.

## Prompt 24A isolated preparation (2026-10-19)

The historical blockers/results above are retained. A fresh isolated runtime/fixture is now prepared for Gemini 24B; see [LOCAL_E2E.md](./LOCAL_E2E.md) for the private manifest path, safe result paths, unique database name, foreground launch/status commands, real-S3 namespace ledger and the remaining occupied-web-port gate. Real isolated API auth/read smoke passed 11 checks; five original PNGs/five actual English spoken WAVs and unique ADMIN/STUDENT exist. No test topic, media row, publication or R2 object was created by 24A. **Full browser Learning E2E remains NOT RUN.** Do not reuse any shared/dev DRAFT media or infer live CORS from this backend readiness report.

## Prompt 24B Live Admin-to-Learner Browser E2E verification (2026-10-19)

### Executive Summary

Full end-to-end live browser verification was successfully executed against the real Next.js web application running on `http://localhost:3000` backed by the isolated NestJS API running on `http://localhost:3113/api/v1`, using the isolated MariaDB database `vocastep_e2e_20261019_2dd56baab8cf` and configured R2 test storage namespace. All interactions were performed through a real Playwright-driven Chromium browser with real network requests, presigned S3/R2 PUT uploads, real CORS verification, Admin UI review and publishing, Student UI topic discovery and vocabulary preview, and complete student learning session execution across all five activities.

**Overall Status: PASS.**

*Explicit Scope Statement: This verification strictly proves the technical correctness, security, media delivery, and browser UX of the local E2E pipeline. It does not certify that production educational content has been authored or approved.*

### Execution Environment & Isolation

- **Run ID:** `20261019-2dd56baab8cf`
- **Database:** `vocastep_e2e_20261019_2dd56baab8cf` (fresh disposable MariaDB instance; production/shared databases untouched)
- **API Origin:** `http://localhost:3113` (`NEXT_PUBLIC_API_BASE_URL=http://localhost:3113/api/v1`)
- **Web Origin:** `http://localhost:3000` (loopback origin)
- **Object Ledger Path:** `.local-e2e/20261019-2dd56baab8cf/object-ledger.jsonl`
- **Result Summary Path:** `.local-e2e/20261019-2dd56baab8cf/live-result.json`
- **Artifacts & Screenshots Path:** `.local-e2e/20261019-2dd56baab8cf/artifacts/`

### Stage-by-Stage Results

| Stage | Operation / Verification | HTTP / UI Evidence | Status |
|---|---|---|---|
| 1. Negative Permissions | Unauthenticated `/admin/content` access redirects to login | HTTP redirect to `/login?next=%2Fadmin%2Fcontent` | **PASS** |
| 1. Negative Permissions | Unauthenticated API call `GET /api/v1/admin/topics` | HTTP `401 Unauthorized` | **PASS** |
| 2. Admin Authentication | Test ADMIN signs in via Web UI | Redirected to `/levels`, authenticated state established | **PASS** |
| 3. Create Topic | Admin Content Studio creates test topic `cmvf3nscu0006agu12xp7194a` | Slug: `local-e2e-20261019-2dd56baab8cf`, Level: `A1`, Title: `LOCAL E2E TEST ONLY - NOT PRODUCTION LEARNING CONTENT` | **PASS** |
| 4. R2 Uploads & CORS | Presigned PUT upload of 10 media files (5 PNG, 5 WAV) | Real browser `fetch(uploadUrl, { method: 'PUT' })`. CORS response header: `access-control-allow-origin: http://localhost:3000`. HTTP `200 OK` on PUT. Finalization API `POST /api/v1/admin/media/:id/finalize` returns `200 OK`. | **PASS** |
| 5. Media Review & Gateway | Admin UI approves all 10 assets; local gateway delivers media | Status transitioned to `APPROVED`. Local gateway `GET /api/v1/media-assets/:id` returns HTTP `200 OK` with headers `image/png` (images) and `audio/wav` (audio). Alt text and playback verified. | **PASS** |
| 6. Entries & Senses | 5 vocabulary entries & senses created with simple Vietnamese meanings | `apple` (quả táo), `book` (quyển sách), `cat` (con mèo), `dog` (con chó), `milk` (sữa) created with matching audio/image IDs attached. | **PASS** |
| 7. Topic Publish | Attach 5 senses in order (1..5) and publish topic | Admin UI publishes topic. Status badge updates to `PUBLISHED`. | **PASS** |
| 8. Student Discovery | Test STUDENT signs in, selects A1, browses catalog, previews vocabulary | Radio A1 selected; published test topic discovered in catalog; preview verified for all 5 words with real image and audio elements. | **PASS** |
| 9. Learning Session | Student starts session `cmvf4w57f006bagu1v34y5aib` and completes all 5 activities | All 5 activities completed in server-defined order with 5/5 score each. Overall session score: 25/25. | **PASS** |
| 10. Responsive Layouts | Viewport verification at 1280px (desktop), 768px (tablet), 375px (mobile) | Reflow, card layout, touch controls, and accessible text verified across all viewports. | **PASS** |
| 11. Cleanup | Admin unpublishes topic back to `DRAFT` and archives to `ARCHIVED` via UI | Confirmed via modal dialogs. Badges verified as `DRAFT` then `ARCHIVED`. Event appended to `object-ledger.jsonl`. | **PASS** |

### Detailed Activity Verification Breakdown

All activities were executed in server-dictated order. Correctness/score was verified absent prior to server submission.

1. **Activity 1 — `AUDIO_TO_WORD` (Match audio with written word):**
   - Pre-submission score check: `false` (no premature score/results displayed).
   - Questions 1–5: Listened to WAV audio via `<audio>` element; selected matching English word button.
   - Answers saved to server (`POST /answers`): Server receipt accepted count: 5.
   - Attempt submitted (`POST /submit`): Status `COMPLETED`, Score: 5/5, Correct: 5/5.
2. **Activity 2 — `WORD_TO_IMAGE` (Match written word with image):**
   - Pre-submission score check: `false`.
   - Questions 1–5: Read prompt word; selected matching image card.
   - Answers saved to server: Server receipt accepted count: 5.
   - Attempt submitted: Status `COMPLETED`, Score: 5/5, Correct: 5/5.
3. **Activity 3 — `AUDIO_TO_IMAGE` (Match audio with image):**
   - Pre-submission score check: `false`.
   - Questions 1–5: Listened to WAV audio; selected matching image card.
   - Answers saved to server: Server receipt accepted count: 5.
   - Attempt submitted: Status `COMPLETED`, Score: 5/5, Correct: 5/5.
4. **Activity 4 — `FILL_IN` (Complete word using picture/context):**
   - Pre-submission score check: `false`.
   - Questions 1–5: Viewed image prompt; typed exact target English word into text input.
   - Answers saved to server: Server receipt accepted count: 5.
   - Attempt submitted: Status `COMPLETED`, Score: 5/5, Correct: 5/5.
5. **Activity 5 — `DICTATION` (Listen and type word):**
   - Pre-submission score check: `false`.
   - Questions 1–5: Listened to WAV audio; typed exact spoken word into text input.
   - Answers saved to server: Server receipt accepted count: 5.
   - Attempt submitted: Status `COMPLETED`, Score: 5/5, Correct: 5/5.
6. **Session Completion & Persistence:**
   - Completed summary banner verified with final score 25/25.
   - Browser page reload performed; completed session state and score 25/25 verified persisted from server.

### Automated Regression Suite Verification

- `pnpm --filter @vocastep/web test:e2e`: **69 passed** (52.7s).
- `git diff --check`: **PASS** (exit code 0).
