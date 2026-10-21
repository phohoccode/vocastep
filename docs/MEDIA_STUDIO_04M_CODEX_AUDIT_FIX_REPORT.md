# Media Studio 04M — Codex backend audit and fix

2026-10-21, Asia/Saigon. Initial snapshot: `main`, HEAD `167ab0d`, clean status, one worktree `E:/Project/VocaStep`. Backend/API/tests/docs scope; Gemini owns frontend. No commit/push/deploy, production/cloud writes or Stage5 work.

## Verified capabilities and gaps before edits

| Capability                | Existing evidence                                                                                                               | Gap / implementation decision                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Shared media library      | AdminMediaQueryDto/AdminService.listMedia/AdminRepository.listMedia; filter type/status; bounded stable server pagination/count | Keep endpoint/envelope/pagination/authorization                                 |
| General search            | Literal NFC substring OR on altText/source/attribution                                                                          | Add ID prefix and locale/accent/license; schema has these scalar fields         |
| Voice/description mapping | MediaAsset has accent/altText; no voice/description/filename                                                                    | Document actual fields; no schema invention                                     |
| External metadata dialog  | Existing POST/PATCH media-assets with DTO field limits and DRAFT editing                                                        | No new endpoint; incomplete DRAFT allowed, approval validates required metadata |
| Uploaded metadata         | Existing intent/signed PUT/finalize returns same DRAFT MediaAsset on replay                                                     | Keep flow and managed pointer immutability                                      |
| Review/publication        | Explicit approve/reject, active ADMIN guard, publication references and readiness                                               | Preserve server gates; no automatic approval                                    |
| Responsive UI             | Frontend-owned layout/card/dialog                                                                                               | Gemini verification, no backend layout changes                                  |

## Source/schema audit and implementation

Read current AGENTS.md, README, UI_DESIGN_SYSTEM/UI_RESOURCES, BACKEND/API_CONVENTIONS, LOCAL_DATABASE, ADMIN_CONTENT_API, MEDIA_STORAGE, 04I contract, 04J audit and 04L report as context. Historical PASS results were not reused as current evidence. Inspected root/API manifests, Prisma schema/migrations, admin controller/DTO/service/repository/guard/Swagger/publication service, upload controller/DTO/service/repository/provider/public delivery and relevant HTTP/DB/unit tests. Frontend read-only: MediaStudio/MediaCard, adminApi, upload API/client and picker contracts. Existing stack: Node22.13.1, pnpm10.34.5, Nest11 manifest, strict TypeScript, Prisma7.10.1 with MySQL provider; current verified local test server MariaDB10.4.32.

`MediaAsset` scalar fields: id VarChar30; type IMAGE/AUDIO; status DRAFT/APPROVED/ARCHIVED; nullable publicUrl2048, storageKey512, mimeType120, storageProvider20, storageScope64, byteSize Int, sha25664, altText255, locale20, accent60, source255, attribution500, license120, reviewer/review/rejection fields, UTC createdAt/updatedAt. No filename/description/voice/licenseLabel/JSON media metadata. Upload intents separately store operational JSON metadata and ownership/state, not the media search source. Existing media indexes: primary id, `(type,status)`, `(reviewedById,reviewedAt)`.

Verified defect: `AdminService.listMedia` built text OR over only altText/source/attribution, so locale/accent/license and ID could not match even though those scalar fields exist. Previous04I test explicitly expected license-only query total0; this is corrected to210 for its synthetic fixture. Minimal runtime fix adds four predicates: ID startsWith, locale/accent/license contains. Reuses current NFC normalization, literal LIKE escaping and Prisma parameterization. No raw SQL/user query concatenation, endpoint/repository rewrite or dependency.

Before/after example: `GET /api/v1/admin/media-assets?type=AUDIO&status=DRAFT&search=en-GB` previously ignored locale and could return an empty library; now matches locale together with existing AND filters, counted and paged server-side. A search matching source/altText/attribution retains those meanings; expanded OR may also return additional records via the newly supported fields.

## Exact API and integration mapping

Full handoff: [MEDIA_STUDIO_04M_API_CONTRACT.md](./MEDIA_STUDIO_04M_API_CONTRACT.md). Existing04I contract and ADMIN_CONTENT_API updated to point to consistent expanded search.

| UI intent                 | Actual backend mapping                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| ID lookup                 | `search`: full ID or literal prefix; no arbitrary ID substring                                                                             |
| Image description         | `altText` literal substring; no invented description field                                                                                 |
| Audio locale / voice      | `locale` / `accent` literal substring; no voice parameter                                                                                  |
| Source / license / credit | `source` / `license` / `attribution` literal substring                                                                                     |
| Combined search/filter    | GET `/admin/media-assets`; seven-field OR, AND optional type/status                                                                        |
| Paging                    | page1..100000/default1, limit1..50/default20; `createdAt DESC,id ASC`; meta page/limit/total/totalPages                                    |
| Create external draft     | POST `/admin/media-assets`; type required, authoring strings optional with DTO limits; returns201 data=full record                         |
| Edit draft/rejected       | PATCH `/admin/media-assets/:id`; existing field limits, immutable managed pointers/type; returns200 data=full record/DRAFT/review reset    |
| Review / reject           | POST `/admin/media-assets/:id/approve` `{}` / `/reject` `{reason}`; explicit review; rejected state ARCHIVED                               |
| Upload result / preview   | Existing POST intent→raw signed PUT→POST finalize200 full DRAFT record; GET `/admin/media-uploads/:assetId/preview`60s signed GET/no-store |

Trimmed search max100, NFC and local case-insensitive comparison verified (repository migrations declare `utf8mb4_unicode_ci`) using uppercase/decomposed Vietnamese and lowercase locale/license queries. Do not promise identical accent sensitivity on an independently configured deployment; Prisma/MySQL uses its existing collation. `%`, `_`, backslash and quotes remain literal; internal spaces are preserved. Empty/omitted/whitespace search applies no text filter. Nullable metadata safely fails only that OR predicate; empty result200 with total0. Page beyond end200/data[].

Success envelope `{success:true,message:"Request completed successfully",data,meta?}`; errors `{success:false,message,error:{code,details:[{field,codes,messages}]},requestId}`. All admin reads/writes enforce enabled auth and current ACTIVE ADMIN identity; writes also trusted Origin/cross-site checks. Existing latest owner-scoped intent recovery is preserved. ADMIN library is shared, not owner-only. Validation400; anonymous401; role/Origin403; missing404; lifecycle/published dependency409; unavailable503. ID/URL/status parameters are not silently inferred. Unknown fields and arrays/repeated query values fail validation, not500.

Authoring metadata intentionally allows incomplete DRAFT. IMAGE approval requires meaningful altText, image MIME, source/attribution/license and usable public URL; AUDIO needs audio MIME, valid locale and meaningful accent plus same provenance/URL. No stricter create validation was added that would break existing partial drafts. External URL must be HTTPS without credentials/query/fragment; metadata registration does not fetch it or verify rights. Managed DRAFT publicUrl remains null and its bytes/MIME/pointers cannot be reassigned by metadata PATCH. POST/PATCH/finalize responses already provide the result ID/record, so Gemini does not need a new detail endpoint, storage-key re-entry or another metadata POST after upload.

List remains ordinary admin metadata without presigned URL/ticket headers/access credentials. Existing storageKey/scope/hash are restricted technical metadata, not permission to access bucket objects. Preview is separate signed GET/no-store; external media uses validated HTTPS URL; public managed byte gateway requires actual APPROVED reviewer/time. Private bucket URLs should never be built from list storageKey. No new URL/logging/cache surface.

## Query cost and backwards compatibility

One bounded findMany/take<=50 + one count in the existing repository transaction; no relation includes, N+1 or provider calls. Existing type/status index can scope candidates, but contains OR/count still require residual substring work and potentially library scans when filters are absent. New B-tree indexes on contains fields would not justify a migration; no production cardinality/query-plan evidence was supplied. No migration/full-text/index or total/pagination rewrite. Large-dataset latency and optimizer behavior require real workload measurement; no production-scale performance claim. UI should debounce/submit bounded search and request server pages rather than load/filter all rows.

No change to picker type/status defaults, enum values, upload/review/readiness, Topic editor, Entry/Sense linking or publication policy. Search result expansion is intentional and additive; previous locale/license/ID queries with zero matches may now return matches. No real .env, package/lockfile, schema, migration, backend storage configuration or frontend edit by Codex. Existing parallel frontend work must integrate against the written contract; no waiting on another agent was needed.

## Changed files

| File                                            | Why                                                                                                                                                                 |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| apps/api/src/admin/admin.service.ts             | Four missing search predicates on existing list                                                                                                                     |
| apps/api/src/admin/admin.dto.ts                 | Accurate Swagger description of bounded search semantics                                                                                                            |
| apps/api/src/admin/admin.controller.ts          | Updated operation summary; same route/handler                                                                                                                       |
| apps/api/test/admin-media-picker.db-spec.ts     | Expand real HTTP/Prisma assertions for new fields, Unicode/literals/nullable fields, filters, pagination and safe projection; update old license expectation        |
| apps/api/test/admin.e2e-spec.ts                 | 32 additional cases: malformed search/filter query values, external dialog POST/PATCH accepted mappings/trim, limits/null/unsafe protocol/mass-assignment rejection |
| docs/ADMIN_MEDIA_PICKER_BACKEND_CONTRACT_04I.md | Remove outdated three-field-only search claim                                                                                                                       |
| docs/ADMIN_CONTENT_API.md                       | Link expanded contract without duplicating endpoint                                                                                                                 |
| docs/MEDIA_STUDIO_04M_API_CONTRACT.md           | Exact dialog/query/upload/review/response handoff                                                                                                                   |
| docs/MEDIA_STUDIO_04M_CODEX_AUDIT_FIX_REPORT.md | Current audit, decisions and measured verification                                                                                                                  |

## Current-task tests and evidence

Unit/HTTP commands used `NODE_ENV=test`, `MEDIA_STORAGE_PROVIDER=disabled`; no real provider bytes or credentials were used. DB runner checks exact loopback identity, empty application tables and migration checksums before fixtures; only synthetic fixture rows are created/deleted. It never resets/drops normal development data.

```powershell
$env:NODE_ENV='test'
$env:MEDIA_STORAGE_PROVIDER='disabled'
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_f04a38c912b7'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
pnpm db:status:learning-test
pnpm db:test:learning-test
```

| Check                                            | Actual command                                                                    | Result                                                                                             |
| ------------------------------------------------ | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Unit incl publication/upload/signature contracts | `pnpm --filter @vocastep/api exec jest --runInBand`                               | **PASS**32 suites/413 tests,10.405s, exit0                                                         |
| HTTP incl admin auth/DTO/dialog                  | `pnpm --filter @vocastep/api exec jest --config ./test/jest-e2e.json --runInBand` | **PASS**19 suites/710 tests,22.473s, exit0                                                         |
| Safe local DB status                             | `pnpm db:status:learning-test`                                                    | **PASS** local127.0.0.1:3306/MariaDB10.4.32; eleven migration checksums complete; app tables empty |
| Real Nest/Prisma search + full DB regressions    | `pnpm db:test:learning-test`                                                      | **PASS**83 tests,0fail/skip/cancel,41.904s; all fixture rows removed; history/checksums intact     |
| Lint                                             | `pnpm --filter @vocastep/api lint`                                                | **PASS** exit0, max-warnings0                                                                      |
| TypeScript                                       | `pnpm --filter @vocastep/api exec tsc --noEmit`                                   | **PASS** exit0                                                                                     |
| Build                                            | `pnpm --filter @vocastep/api build`                                               | **PASS** Prisma7.10.1 generation + Nest build, exit0                                               |
| Source/report formatting and whitespace          | Scoped Prettier checks and `git diff --check`                                     | **PASS** exit0; source and new contract/report formatting clean                                    |
| Real R2/cloud/provider/CORS                      | No external storage requests in04M                                                | **NOT RUN**; storage runtime unchanged; do not reuse04L evidence as current UI acceptance          |
| Real dialog/search/responsive browser E2E        | Gemini-owned04M-B                                                                 | **NOT RUN by Codex**; no browser trace supplied at handoff                                         |
| Oracle MySQL / production scale                  | No authorized environment/workload for this run                                   | **NOT RUN**; actual DB evidence is MariaDB10.4.32                                                  |

Expanded DB assertions exercise210 synthetic records,103 DRAFT per type across three pages and same timestamps/ID tie-break; ID full/prefix and suffix nonmatch; each supported metadata field; AND type/status; locale case/whitespace; decomposed uppercase Vietnamese; quote/backslash/percent/underscore; SQL-looking literal0matches;0/1/50/51/103 totals, empty/beyond-last pages, nullable metadata and no ticket/credential fields. Existing authorization tests verify anonymous401/student+teacher403. HTTP cases cover excessive length, bad pagination/enums, duplicate values and bracket names, accepted IMAGE/AUDIO dialog fields and max lengths/null/HTTP URL/invented voice/APPROVED assignment rejection before service.

Initial targeted HTTP run failed only because the new bracket-key test expected raw `search[term]` instead of the existing safe `[unknown]` validation field; corrected assertion, no validation runtime change. Initial lint caught unnecessary quote escaping in a synthetic template literal; removed that escape without changing fixture value. Both are resolved in final passing checks. Expected500/503 logs from deliberately failing negative integration paths are not unresolved suite failures.

## Upload → metadata → review verification and handoff

Current full suite retains existing IMAGE/AUDIO real Nest/Prisma lifecycle with **fake object storage only**: no asset before finalize; failed/mismatched bytes rejected; same successful finalize yields one DRAFT asset; library reflects DRAFT; link uses finalized asset ID; private preview separate; public delivery404 before explicit approval then200 reviewed bytes; review/reject/published-dependency guards remain. Current unit tests retain canceled/expired/mismatched audio safety and idempotency. Existing admin DB tests preserve external HTTPS create→incomplete DRAFT→approval failure→metadata patch→explicit approval→approved edit409, with audit and published references. This is measured backend regression, not browser PUT proof.

Gemini mapping to synchronize: `search` query on existing adminApi.media; `accent` for giọng đọc; `altText` for image description; actual statuses DRAFT/APPROVED/ARCHIVED; page1 after changing filters; use meta/totalPages for next page; use response data from create/PATCH/finalize and do not duplicate records; APPROVED filter excludes newly uploaded DRAFT. Keep explicit review/reject/edit path in the dialog/card workflow. Browser verify debounce/submission, mobile overflow, dialog focus/keyboard/loading/errors, selection/refetch and refresh persistence. Codex did not change or certify those UI behaviors.

**Backend READY for04M integration.** Backend search/metadata contract and regressions are verified. Whole Media Studio/UI acceptance remains **CONDITIONAL** until Gemini measures the real UI/browser workflow and responsive layouts. No backend blocker requires cloud configuration or a new endpoint for the requested dialog. Production-size performance and actual browser/R2 upload remain unverified; no claim of full end-to-end completion.
