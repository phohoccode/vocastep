# Local E2E environment - Codex 24A / Gemini 24B

**LOCAL E2E TEST ONLY - NOT PRODUCTION LEARNING CONTENT.** This prepares real
MariaDB/API identities and local assets. It does not create or publish content,
run a browser journey, or establish production/Oracle MySQL compatibility.

## Prepared run (2026-10-19, Asia/Saigon)

- Run ID: `20261019-2dd56baab8cf`.
- Database: `vocastep_e2e_20261019_2dd56baab8cf`, verified loopback port 3306,
  **MariaDB 10.4.32**, six successful checksum-matching migrations.
- API: `http://localhost:3113/api/v1` (bound to 127.0.0.1 only).
- Web: `http://localhost:3000` (the dedicated launcher must supply API port 3113).
- Private manifest: `.local-e2e/20261019-2dd56baab8cf/manifest.json`.
- Private README: `.local-e2e/20261019-2dd56baab8cf/README.md`.
- Safe result files alongside it: `preparation.json`, `last-smoke.json`,
  `asset-verification.json`. Do not dump the manifest or entire directory.
- Object ledger: `object-ledger.jsonl` alongside the manifest; initially empty.
  Credentials, JWTs, signed URLs and cookies are never recorded in this ledger.

The manifest contains unique test-only ADMIN/STUDENT emails/passwords, a per-run
JWT secret, the database name, origins, topic prefix, five word/meaning mappings,
local PNG/WAV paths and the ledger path. It contains no R2 credentials or database
connection string. It is Git-ignored; the Windows run directory has inheritance
removed and a current-user-only ACL. On non-Windows platforms file modes are
0600/directories 0700, but preparation currently requires Windows drawing/speech.
Use private local tooling to enter credentials into UI; never paste them into
chat, terminal reports, screenshots, traces or HAR files.

## Explicit startup and shutdown

Run from `E:\Project\VocaStep`. No install or environment-file edit is needed.
The existing development web on port 3000 belongs to the user and is **not this
isolated web**. Its owner must stop it in its own terminal before the web command
below. Do not kill a PID found by a port lookup. Port 3001 can remain untouched:
the isolated API intentionally uses the free equivalent loopback port 3113.

Terminal A (foreground API):

```powershell
pnpm e2e:local:up 20261019-2dd56baab8cf
```

Terminal B (foreground development web, only once its port is free):

```powershell
pnpm e2e:local:web 20261019-2dd56baab8cf
```

Terminal C (read-only status, then an optional auth/read smoke):

```powershell
pnpm e2e:local:status 20261019-2dd56baab8cf
pnpm e2e:local:smoke 20261019-2dd56baab8cf
```

The marker `GET http://localhost:3113/__local-e2e` returns only run/database
identity and `storage: real-r2-isolated-prefix`. Require that exact run before any
browser write. Status checks live DB identity, six migration checksums and the
two expected roles; it clearly reports a stopped/wrong API instead of silently
switching to shared development. Smoke first checks the marker, then uses real
HTTP auth, revokes only its own refresh families and records a safe summary.
The prepared run's smoke had 11 checks, including first-time registration and
rejection of public role assignment; later smoke has nine checks without those
two setup operations. Neither command creates topics/media or transfers R2 bytes.

Stop each foreground launcher with Ctrl+C in its own terminal. No daemon/service
or persistent background process was installed. Retain the isolated DB/assets
for Gemini; there is deliberately no reset/drop/bucket-wipe command.

To prepare a different independently named run:

```powershell
pnpm e2e:local:prepare
```

Each invocation generates a fresh name. Existing names are refused, never reset.
The command checks local source credentials, creates a new database with no
schema initially selected, applies `prisma migrate deploy` with a process-only
isolated `DATABASE_URL`, verifies empty application tables and all migration
checksums, creates one ADMIN using the existing Argon2id PasswordService, then
starts its own temporary API for real STUDENT registration/auth checks. That
owned temporary API is stopped before prepare exits. A failed run is retained
with its phase; inspect safely and prepare another unique run, never reuse a
partial one by editing its manifest. No fallback to `vocastep_dev` is possible.

## Configuration and real storage isolation

Ordinary API startup still uses `ConfigModule.forRoot` and cwd `.env` plus process
overrides; no loader bug was found. This launcher privately resolves
`apps/api/.env` with the existing smoke loader, preserving process precedence.
It reuses only validated loopback MySQL credentials and the existing explicit
R2 smoke opt-in/prefix. It rejects production, remote DB hosts, URL query/hash
overrides, port changes and any manifest/database/run mismatch. No connection is
ever made to the source database schema. R2 must retain its configured HTTPS
endpoint, `auto` region, bucket and authorized test prefix; a storage fingerprint
and prefix mismatch requires separate review. No bucket or account is guessed.

API child-only overrides enable auth, replace the database, use independently
generated JWT secret/issuer/audience, select development mode and port 3113,
set WEB_ORIGIN to localhost:3000, and derive MEDIA_PUBLIC_BASE_URL as the local
gateway `/api/v1/media-assets`. It is never an S3/public-bucket URL. HTTP gateway
is accepted only by the existing development loopback exception. Production
URL policy, auth guards, DTOs, review/MIME/signature/hash checks and public
gateway behavior remain unchanged.

The test launcher uses the real AppModule/controllers/services/Prisma repository
through Nest's existing testing-module builder to substitute configuration and
**one real S3 adapter**, not an in-memory/fake provider. The production provider
has fixed logical `vocastep-media/pending|verified/<random-key>` paths, so the
test-only adapter places each exact generated key under the authorized smoke
prefix plus run ID. This keeps app-domain keys compatible with Learning checks
while every actual SDK object remains in the unique R2 test namespace. Domain
keys remain in isolated SQL; actual object keys are recorded at the SDK boundary
in the ledger, never reconstructed from a browser URL. No production source,
global storage policy or shared asset pointer is changed by this adapter.

Ledger events distinguish signed PUT reservations/requests from confirmed
HEAD/seal/delete operations. A signed ticket alone is not evidence an upload
exists. The ledger contains exact application/object key mappings, operation
and UTC time; do not print its contents in shared reports. Future exact-object
cleanup needs the ledger, current ownership/state and a separately authorized
cleanup task. No list, bulk deletion, or deletion of prior DRAFT objects is allowed.

No live storage transfer was performed in 24A. Adapter signing/bytes, browser
preflight, native image/audio and gateway access must still be verified in 24B.
Earlier successful real R2/browser checks are historical evidence only. Keep
Cloudflare policy unchanged; report the first real-origin CORS error if blocked.

## Gemini 24B handoff

1. Ensure the owner has freed port 3000; start the dedicated API/web commands
   above. Use a fresh browser profile/context to avoid sharing the localhost
   refresh cookie with the existing API at port 3001 (cookies are not port-scoped).
   Confirm the safe marker and browser requests target port 3113. Do not use the
   old web server or `pnpm dev`, which targets the shared API.
2. Read the private manifest locally without emitting credentials. Sign in as
   its isolated ADMIN. Existing dev Admin accounts cannot authenticate to this DB.
3. Create a topic via the real Admin UI with its naming prefix and label
   **LOCAL E2E TEST ONLY - NOT PRODUCTION LEARNING CONTENT**, level A1.
4. Use the manifest's five original PNG illustrations and five System.Speech
   en-US WAV pronunciations for apple/book/cat/dog/milk. Images have a visible
   LOCAL E2E TEST ONLY label but no written answer; WAVs actually speak the word,
   not silence/tones. They are technical fixtures, not a pronunciation/curriculum
   quality certification. Every media upload needs source/attribution/license;
   images need alt text, audio needs locale/accent. Use synthetic-original test
   source metadata, and honestly identify Windows synthesized test speech.
5. Through the UI create entries and A1 senses with the exact manifest meanings;
   upload/private-preview/review each asset, attach audio to the entry and image
   to its specific sense, add all five senses to the A1 topic. Explicit human
   approval and publication are separate. Use [ADMIN_CONTENT_API.md](./ADMIN_CONTENT_API.md)
   for field/route contracts; do not seed content with SQL or backend shortcuts.
   Record asset IDs and returned logical storage keys in your private evidence;
   reconcile them with the automatic exact physical object ledger. Never expose
   signed queries, cookies or bearer tokens in network dumps/screenshots.
6. Publish only this isolated test topic after reviewing readiness. Switch to a
   separate browser context for the isolated STUDENT. Select A1 and perform
   AUDIO_TO_WORD, WORD_TO_IMAGE, AUDIO_TO_IMAGE, FILL_IN, DICTATION in order.
   The fixture word list is the authorized answer manifest; do not extract answer
   keys from private database/game responses. FILL_IN expects the whole word.
7. Verify real media playback/CORS, persisted receipts/results, refresh/resume,
   permission/ownership errors and responsive UI within 24B's instructions.
   Keep R2/API/storage evidence distinct; record exactly what ran and failed.
   Stop only owned foreground processes. Never edit the previous DRAFT media,
   shared DB, real env files, production or Cloudflare settings.

## Codex 24A actual verification

- Existing shared API health and CEFR read returned HTTP 200 initially; no
  authentication/write was sent to that shared API during preparation.
- `pnpm e2e:local:prepare`: PASS. Fresh MariaDB DB, six migrations, one ADMIN
  fixture and real API-registered STUDENT. Isolated auth/read smoke **11 checks**
  PASS. Public registration with `role: ADMIN` rejected 400.
- `pnpm e2e:local:status 20261019-2dd56baab8cf`: PASS for isolated DB/history/roles;
  API intentionally stopped after setup.
- Five PNGs: 480x320, distinct original illustrations, accepted image/png.
  Five WAVs: RIFF/WAVE, 22,050 Hz, 16-bit PCM, roughly 1.5-1.6 seconds of
  nonzero synthesized English speech each. Safe hashes/metadata are in the
  ignored asset verification file. No R2 object/topic/media was created.
- `git check-ignore`: PASS for manifest, image, audio and ledger. Windows ACL
  successfully restricted the run directory before any password/secret write.
- `pnpm --filter @vocastep/api exec tsc --noEmit --project tsconfig.db.json`:
  PASS; scoped ESLint PASS after explaining delayed CJS AppModule imports.
- Focused `pnpm --filter @vocastep/api test:e2e --testPathPatterns=local-e2e`:
  **8/8** isolation/refusal cases PASS; these are offline guard tests, not DB or
  R2 integration evidence.
- Final `pnpm validate`: PASS, exit 0; schema/six offline migration checks,
  formatting, lint, strict types, **212 API unit / 308 HTTP-safety / 33 web core**
  tests and both builds. No repeat was needed after documentation-only edits.
- Occupied-web-port refusal: PASS. With the matching isolated API temporarily
  running, the web launcher refused port 3000 without starting a web child;
  private logs stayed suppressed and the owned API was stopped afterward.
- Final listener inventory: existing user web 3000, API 3001 and MariaDB 3306
  remain listening; isolated API 3113 is stopped. No existing process was stopped.
- `node --check apps/api/scripts/local-e2e.cjs` and `git diff --check`: PASS.
- Task-start SHA-256 comparison covered 267 existing files, including the real
  API environment file: only `.gitignore`, `package.json`, the implementation
  plan and historical E2E report changed; no baseline file disappeared. New
  harness files were checked separately for trailing whitespace; none found.

The existing web on 3000 is the remaining launch gate: its owner must stop it
before `e2e:local:web`. Preparation, assets and API auth/read are ready. Browser
Learning E2E has **NOT RUN**; 24B owns that verification.
