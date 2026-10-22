# Enrichment Topic decoupling —05C-A backend

2026-10-22 Asia/Saigon. Initial Git main/d64dd9d, single worktree E:/Project/VocaStep. Existing frontend admin-studio.tsx modified and04O-B report untracked are outside Codex ownership; preserved. No frontend/media/dependency/config/production changes.

## Decision and early contract for Gemini

**PARTIALLY DECOUPLED:** topicless lookup and comparison are safe read-only operations; persisted proposal review/apply stays on the existing topic-scoped workflow. Core Entry/Sense need no Topic to exist. Current proposal ledger has non-null topicId FK, saved target hash binds topic+entry+memberships, and decide requires DRAFT topic/entry/sense + all attached-topic CEFR/publication checks. No migration or invented/default topic just to browse a dictionary.

| Step                         | Need Topic?                      | Verified basis / consequence                                                                                                       |
| ---------------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Provider lookup              | No                               | ProviderRunner/DictionaryProvider.lookup receives only DB entry.headword+signal; no topic dependency                               |
| Compare current entry/senses | No                               | Entry owns senses independently; optional senseId must belong to entry; all dependencies can be read without selecting a topic     |
| Transient candidate review   | No                               | Return normalized candidate/provenance in memory, no suggestion/audit/domain write; cannot call GET/decide with null ID            |
| Durable proposal/apply       | Yes in retained current workflow | EnrichmentSuggestion topic FK, membership hash, DRAFT+CEFR gates; not relaxed or silently rebound                                  |
| Link sense to topic          | Yes                              | Existing Admin topic vocabulary route, separate explicit membership/CEFR/order/publication validation; lookup never creates a link |
| Publication/readiness        | Existing explicit gates          | Published content may be looked up; apply still requires DRAFT and no published dependencies; no automatic unpublish/publish       |

Implemented additive contract on existing routes: POST `/api/v1/admin/enrichments/lookup` accepts target `{entryId,senseId?,topicId?:string|null}`. Omitted/null topic yields **transient read-only** response with `id:null,revision:null,expiresAt:null,lookupOnly:true,applyAllowed:false,requiresTopicForApply:true,transient:true,refreshRequiresLookup:true`, actual provider/mode/license/status/failureCode/candidates and comparison `{topic:null,entry,senseIds,targetHash}`. Existing UUID key/provider/body envelope remain. Nonempty valid topic follows existing durable/idempotent proposal behavior unchanged. Empty/malformed ID is400; valid-shaped missing/foreign relation404; raw headword is not a new input: DB entry.headword remains authoritative. No new endpoint.

GET `/api/v1/admin/enrichments/target` similarly accepts absent topic for read-only comparison and latestSuggestion:null. For later apply, explicitly choose a real topic and run the existing topic-scoped lookup to get a durable suggestion ID; don't send transient candidates to decide. This keeps provider license/durable replay/ownership/publication invariants. A topicless lookup is not a paid-call idempotency receipt: repeated explicit lookup can call provider again under existing quotas; do not auto-retry it as a durable action. Existing topic-scoped action key/body replay remains unchanged.

Why Topic used to be mandatory: EnrichmentTargetDto required it; EnrichmentUnitOfWork.target loaded topic and filtered entry.senses by TopicVocabulary, rejecting zero membership; lookup reused this resolver while reserving a mandatory-topic suggestion ledger. The upstream dictionary itself never uses topicId. Published warning is an apply guard, not a read-only lookup precondition.

## Audit evidence / call chain

Inspected AGENTS.md, README, UI_DESIGN_SYSTEM/UI_RESOURCES, root/API manifests, schema, Stage4 backend/live contracts/license-decision/04E target audit; actual enrichment controller/DTO/repository/service/settings, provider registry/runner/adapters/synthetic provider, Admin linking/publication and existing HTTP/DB tests. Frontend API/contracts/modal only read to locate coupling and handoff. Implementation takes precedence over historical reports; no historical PASS counted as a current test.

Before: controller POST lookup → EnrichmentLookupDto.target:EnrichmentTargetDto (topicId required) → settings/provider/license gate → active ADMIN + durable-key reservation transaction → unit.target loads Topic and Entry, requires linked sense membership → mandatory-topic EnrichmentSuggestion row + AuditLog → provider(headword) outside transaction → save/prune candidate text according to rights → get comparison → decide. Missing Topic failed DTO; existing but unrelated topic failed404 before provider. Published did not block provider lookup in backend, but did block decide; frontend's selected-topic/published UI conditions must not be treated as backend read prerequisites.

After: same route/guard/DTO envelope. Absent/null topic → active ADMIN + existing-key conflict check + unit.lookupTarget(entry/sense) SELECTs → same registered adapter/ProviderRunner/normalization/quota/cancellation path → active ADMIN and provider policy recheck after outbound → transient response. No unit.create/update/audit/decision/link call on this branch, including NO_MATCH/FAILED. Runtime counters/lastObservation are process-local provider observations, not persisted candidates/domain mutations. GET comparison also reads without selected topic. Supplied Topic continues original reservation/hash/membership/apply path; no default/first topic selected.

Source references: `enrichment.dto.ts:EnrichmentEntryTargetDto/EnrichmentLookupTargetDto`, `enrichment.controller.ts:target/lookup`, `enrichment.repository.ts:entryForLookup/lookupTarget/target`, `enrichment.service.ts:target/lookup/lookupReadOnly/fetchCandidates/decide`. `ProviderRunner.run` still receives authoritative DB spelling only, not client-submitted headword, topic CEFR or arbitrary URL. Existing request signals abort provider on disconnect; timeout/retry budgets remain existing implementation.

Schema evidence: VocabularyEntry/Sense are independent of TopicVocabulary, so read-only word/sense lookup does not need membership. Existing EnrichmentSuggestion has non-null Topic FK + owner/request-key uniqueness, EnrichmentDecision binds persisted suggestion and provenance/receipt. Keeping this durable workflow avoids fabricating a proposal ID, laundering transient provider candidates into writes, dropping membership/hash checks or migrating the ledger for a browsing-only UX fix. **This is not a claim that all core metadata edits inherently need Topic**: ordinary Admin metadata CRUD is separate, while this retained enrichment apply is topic-scoped. Unlinked DRAFT can be looked up/compared; it cannot be applied through a nonexistent topicless suggestion in05C-A.

## Contract for Gemini — implemented endpoints and exact branches

Auth: enabled enrichment + current ACTIVE ADMIN; writes require trusted `Origin=WEB_ORIGIN` and reject cross-site Fetch Metadata. Access bearer/role cannot be supplied in target; proposal GET/decide remains owner-only. Existing no-store/private + Pragma no-cache on lookup and no-store target/get retained. Same success envelope `{success:true,message:"Request completed successfully",data}`; correlation in X-Request-ID. Errors `{success:false,message,error:{code,details:[{field,codes,messages}]},requestId}`.

| Endpoint                                 | Required / optional                                                                        | Result / Topic rule                                                                                                                                                                      |
| ---------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/admin/enrichments/capabilities`    | No target                                                                                  | Existing provider configured/lookupAllowed/applyAllowed/license/reason/limits; eligibility, not a live connection proof                                                                  |
| GET `/admin/enrichments/target`          | entryId required; senseId optional; topicId optional                                       | No topic: `{topic:null,entry,senseIds,targetHash,latestSuggestion:null}`. With real topic: existing membership-filtered comparison/history. No implicit link                             |
| POST `/admin/enrichments/lookup`         | key UUIDv4, provider explicit, target.entryId; optional senseId; topicId optional/null     | No topic: transient result below; real topic: original persisted SuggestionView/key replay. Returns200 for successful request, including NO_MATCH/FAILED result                          |
| GET `/admin/enrichments/:id`             | Actual persisted ID                                                                        | Existing owner-only review/refresh; does not refetch upstream, may prune expired/unlicensed stored text. Transient id:null has no GET resource                                           |
| POST `/admin/enrichments/:id/decide`     | Existing EnrichmentDecisionDto/key/revision/hash/action/field selections/rights assertions | Same persisted proposal only. ACCEPT/EDIT DRAFT/membership/CEFR/all published dependencies/license/provenance/overwrite checks retained; REJECT terminates proposal without domain edits |
| POST `/admin/topics/:topicId/vocabulary` | vocabularySenseId, displayOrder, optional note per existing DTO                            | Separate explicit Admin linking; validates topic/sense/level/state/order. Lookup/decide don't create this link                                                                           |

Entry/sense IDs use existing `[A-Za-z0-9_-]{1,30}`; optional sense must be a real sense of this entry. No sense is needed for an entry with zero senses to look up its headword. `topicId` omitted/undefined or JSON null → topicless; `""`, whitespace, number/object/array/invalid ID characters →400; valid-shaped ID that does not exist or has no matching membership →404. Explicit invalid topic is never silently ignored. `senseId:null` and `entryId:null` remain400. GET query `topicId=null` is the literal ID string, not JSON null; omit that query parameter. Provider uppercase/lowercase normalization unchanged. Invalid provider syntax400; recognized unsupported provider403.

New request, synthetic example (IDs/UUID illustrative, not copied from accounts):

```json
{
  "key": "af0c601f-1c6c-4ef2-98b1-b649f1a26d29",
  "target": { "entryId": "entry_demo", "senseId": "sense_demo" },
  "provider": "SYNTHETIC"
}
```

Data shape for topicless lookup (candidate/comparison structures shown by type rather than invented live dictionary text):

```ts
{
  id: null,
  provider: 'SYNTHETIC' | 'FREE_DICTIONARY' | 'OXFORD' | 'CAMBRIDGE' | 'MANUAL',
  providerId: string, // lowercase
  mode: 'SYNTHETIC_TEST_ONLY' | 'LIVE' | 'MANUAL',
  licenseStatus: string, // actual selected provider policy
  lookupOnly: true,
  requiresTopicForApply: true,
  applyAllowed: false, // this response is never a durable proposal
  transient: true,
  refreshRequiresLookup: true,
  target: { topicId: null, entryId: string, senseId: string | null },
  targetHash: string, // 64 lower hex snapshot, not an apply receipt
  revision: null,
  status: 'CANDIDATES_AVAILABLE' | 'NO_MATCH' | 'FAILED',
  expired: false,
  failureCode: string | null,
  candidates: Candidate[], // unchanged normalized values/provenance/unavailable/review
  expiresAt: null,
  decisions: [],
  comparison: { topic: null, entry: EntryWithSensesAndTopicDependencies, senseIds: string[], targetHash: string }
}
```

The existing Candidate fields/rights are unmodified. Topicless results are transient **even if provider policy permits persistence**; this avoids turning browsing into a write. View/compare without Topic or unpublishing. An arbitrary supplied `headword`/status/license approval/endpoint remains unknown-field400, not a way to look up a different word than the selected entry. No new raw-headword API is implemented.

**Mapping to synchronize:** distinguish transient id/revision/expiresAt null from durable id/revision. Do not fabricate IDs, call `/null/decide`, persist transient text, auto-pick Topic or enable Apply solely from provider capabilities. To use current apply workflow, explicitly select a linked valid topic and request its durable proposal through the same POST; this is a new explicit provider lookup and may incur a call, so do not trigger it automatically for paid providers. Keep original topic/body/key unchanged when recovering a durable pending lookup/decision. Topicless key is validated but has no saved receipt/cache; an explicit repeat may call upstream again under quotas. A pre-existing durable key reused after removing topic now409 IDEMPOTENCY_CONFLICT, preserving cross-branch safety.

Legacy clients always supplying a valid topic retain response fields/hash inputs/membership/lookup audit/candidate persistence policy/idempotent receipt behavior. No proposal model/schema/enum, provider data mapping, CEFR ownership or frontend source is changed by Codex. New response union applies only to newly valid topicless requests. Concurrent Gemini edits to frontend API/contracts were observed; Codex did not author or validate them. Initial frontend lookup client had its own Topic precondition; Gemini must remove it for browsing and keep write guard distinctions. Browser UX is not proved by API results.

## Error semantics and safety

| Condition                                                                                     | Actual transport/body                                                               |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Missing/invalid required entry/key/target/provider or invalid optional topic/sense            | 400 VALIDATION_ERROR + field details, requestId; no provider call or ledger         |
| Valid-shaped missing entry/sense, wrong entry↔sense relation, supplied missing/unlinked topic | 404 NOT_FOUND, details[]; distinct from source-word no match                        |
| Source word absent in dictionary                                                              | 200 data.status=NO_MATCH, failureCode:null, candidates[]                            |
| Adapter network failure, timeout, provider malformed/plan/rate failure after fetch starts     | 200 data.status=FAILED, safe failureCode, candidates[]; no provider raw body        |
| Feature/general/local gate OFF                                                                | 503 ENRICHMENT_DISABLED                                                             |
| Live flag OFF / missing credentials                                                           | 503 LIVE_LOOKUP_DISABLED / MISSING_CREDENTIALS                                      |
| No lookup license / unsupported registered selection                                          | 403 LICENSE_NOT_APPROVED / PROVIDER_NOT_APPROVED before outbound                    |
| Anonymous / non-ADMIN / untrusted write Origin                                                | 401 UNAUTHORIZED /403 FORBIDDEN                                                     |
| Apply to published content/dependency                                                         | 409 DRAFT_REQUIRED; no implicit unpublish                                           |
| Apply unlicensed persisted proposal                                                           | 403 APPLY_NOT_ALLOWED/rights checks retained, including EDIT                        |
| Changed key/body/target/revision                                                              | 409 IDEMPOTENCY_CONFLICT/TARGET_CHANGED/REVISION_CONFLICT; original receipt remains |
| CEFR edit mismatches attached topic(s)                                                        | 400 VALIDATION_ERROR details field cefrLevel/codes[levelMismatch]; no writes        |

Example malformed-topic error shape, fields/codes observed from the real pipe (message generic, no submitted data echoed):

```json
{
  "success": false,
  "message": "Request validation failed",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": [
      {
        "field": "target.topicId",
        "codes": ["invalid"],
        "messages": ["Invalid value."]
      }
    ]
  },
  "requestId": "05c-db"
}
```

Provider codes are EnrichmentException's top-level error.code; target404 has no fabricated row/field details. Actual provider NO_MATCH is not a route404. Published warnings belong to apply, not read-only source access. Existing GET persisted proposal can lazy-prune text under TTL/license rules; don't confuse that existing lifecycle with new topicless comparison, which has no ledger to prune.

Flags unchanged: ENRICHMENT_ENABLED; ENRICHMENT_SYNTHETIC_ENABLED only allowed isolated test scope; VOCAB_DICTIONARY_LIVE_ENABLED; provider credential/dataset and operator LOOKUP_APPROVED/PERSISTENCE_APPROVED/REDISTRIBUTION_APPROVED/COMMERCIAL_APPROVED/license evidence settings. Existing development/test + loopback gate stays; production remains fail-closed. No credentials/terms/policy flags were changed or assumed approved. Tests use fictional approval fixtures and intercepted DictionaryFetch; **mode LIVE in such a test is not real live dictionary evidence**. No production or authorized real provider smoke was run, and no R2/media path was modified.

## Files changed and implementation limits

| File                                                                         | Why                                                                                                                                                                                |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| apps/api/src/enrichment/enrichment.dto.ts                                    | Split entry/sense identity from mandatory durable Topic target; lookup target permits omitted/null topic with explicit Swagger semantics                                           |
| apps/api/src/enrichment/enrichment.controller.ts                             | GET target accepts lookup/compare DTO; existing routes/status/cache/guards unchanged                                                                                               |
| apps/api/src/enrichment/enrichment.repository.ts                             | Reuse same entry/dependency SELECT; independent entry/sense resolver; old membership target/hash unchanged                                                                         |
| apps/api/src/enrichment/enrichment.service.ts                                | Route topicless target/lookup into no-write branch; shared candidate fetch path retains provider policy/quota/timeout; recheck admin/policy after fetch; protect durable-key reuse |
| apps/api/test/enrichment-topicless.db-spec.ts                                | Six real Nest/Prisma regression scenarios, synthetic/intercepted adapter only                                                                                                      |
| apps/api/test/enrichment-target.db-spec.ts                                   | Observer target typing follows widened public lookup DTO; no any/cast weakening, existing runtime assertions unchanged                                                             |
| apps/api/test/run-db.ts                                                      | Register new DB regression suite in existing guarded runner                                                                                                                        |
| docs/STAGE4_BACKEND_API_CONTRACT.md and STAGE4_LIVE_PROVIDER_API_CONTRACT.md | Current additive optional-topic branch, retaining documented legacy proposal branch                                                                                                |
| This report                                                                  | Decision matrix, exact Gemini mapping, evidence and limits                                                                                                                         |

Only provider-independent reading was decoupled. Standalone persistence/apply without a Topic is not newly implemented: existing non-null proposal FK, target hashing, membership and DRAFT-topic gates remain. This preserves current contract/invariants without making a dummy Topic or schema migration. No new admin publication behavior or sixth learning activity. No dependencies/config/.env.example needed because no settings changed.

## Verification evidence from this task

All commands use current source; earlier Stage4/04O test counts were not reused as results. DB runner revalidated local127.0.0.1:3306 isolated schema, serverMariaDB10.4.32,11migration checksums and empty application tables before writing fixtures. No reset/drop/seed/migrate or normal dev DB writes. Existing harness cleans only exact synthetic fixture IDs and verifies all app tables empty afterward.

```powershell
$env:NODE_ENV='test'
$env:MEDIA_STORAGE_PROVIDER='disabled'
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_f04a38c912b7'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
pnpm db:status:learning-test
pnpm db:test:learning-test
```

| Check / actual command                                                                                                                           | Result                                                         | Scope/limits                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Targeted new DB file: `pnpm --filter @vocastep/api exec node --test --require ts-node/register test/enrichment-topicless.db-spec.ts`             | PASS6tests/0fail/skip/cancel,13.947s, exit0                    | Additional process env VOCASTEP_DB_MODE=learning-test and TS_NODE_PROJECT=tsconfig.db.json; real Nest/Prisma, fake upstream transport only |
| Existing HTTP boundary: `pnpm --filter @vocastep/api exec jest --config ./test/jest-e2e.json --runInBand --testPathPatterns=enrichment.e2e-spec` | PASS22tests,2.461s, exit0                                      | Guards/DTO/filter, no live provider                                                                                                        |
| Full API unit: `pnpm --filter @vocastep/api exec jest --runInBand`                                                                               | PASS33suites/416tests,6.378s, exit0                            | Engine/providers/settings/security regressions                                                                                             |
| Full API HTTP: `pnpm --filter @vocastep/api exec jest --config ./test/jest-e2e.json --runInBand`                                                 | PASS19suites/726tests,21.215s, exit0                           | Existing APIs/guards/DTOs/error envelopes                                                                                                  |
| `pnpm db:status:learning-test`                                                                                                                   | PASS exit0,11checksums/app tables empty                        | Safety gate verified before test writes                                                                                                    |
| `pnpm db:test:learning-test`                                                                                                                     | PASS91tests,0fail/skip/cancel,45.200s, exit0                   | Full real DB regression; fixture cleanup and migration history intact; includes new6 scenarios                                             |
| `pnpm --filter @vocastep/api lint`                                                                                                               | PASS exit0, max-warnings0                                      | Full backend                                                                                                                               |
| `pnpm --filter @vocastep/api exec tsc --noEmit`                                                                                                  | PASS exit0                                                     | Strict compilation incl backend DB test typings                                                                                            |
| `pnpm --filter @vocastep/api build`                                                                                                              | PASS exit0, Prisma7.10.1 generate + Nest build                 | No schema migration                                                                                                                        |
| Source/report formatting, git diff --check                                                                                                       | PASS exit0: scoped source/report Prettier and git diff --check | Scoped owned files only; concurrent frontend preserved                                                                                     |
| Actual licensed provider/network                                                                                                                 | NOT RUN                                                        | No new real-provider authorization/configuration verified; no fake live PASS                                                               |
| Browser departure dialog / Gemini UI acceptance                                                                                                  | NOT RUN by Codex                                               | Frontend-owned work; backend result not claimed as UI completion                                                                           |
| Production / Oracle MySQL8.4                                                                                                                     | NOT RUN                                                        | No production connection; local evidence is MariaDB10.4.32                                                                                 |

The initial typecheck identified one existing instrumentation test whose observed target was typed as the older mandatory-topic DTO; changed its observation type to Parameters<EnrichmentService.lookup>[1].target. Strict typecheck then passed; no unsafe any introduced. Expected503 logs in deliberate disabled/missing-credential negative tests are safe envelopes, not failing suites. First full DB91 and final full DB91 both passed; final adds durable-key-cross-branch assertion. Repetition was due to that new guard/test, not old historical logs.

### Required regression matrix

| Required case                           | Actual evidence                                                                                                                                                                                                                                           |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin departure no Topic                | New DB test1 uses real entry.headword=departure, entry-only/exact-sense/null-topic/empty-sense targets, synthetic + intercepted FreeDictionary adapter;200/CANDIDATES_AVAILABLE                                                                           |
| Read-only guarantees                    | Snapshot comparison of Topic/Entry/Sense/TopicVocabulary/Suggestion/Decision/AuditLog before/after every no-topic outcome; zero changes including updatedAt/ledger/audit; no implicit topic or link                                                       |
| Published lookup / guarded apply        | New test2 sets fixture entry/sense PUBLISHED: topicless lookup200 no mutations; legacy scoped lookup still works, decide409 DRAFT_REQUIRED with unchanged post-lookup snapshot                                                                            |
| Invalid identities/auth/provider/DTO    | New test3: malformed/null IDs400 + field details; unknown/foreign relations404; anonymous401/student+teacher403; invalid provider400; unsupported EVP403; invented headword/status400; no upstream call                                                   |
| No result/provider failures             | New test4: source404 →200NO_MATCH;503 →200FAILED/PROVIDER_UNAVAILABLE; malformed body →200FAILED/PROVIDER_MALFORMED; candidate[] and unchanged DB, no raw error leak                                                                                      |
| Policy/credential gates                 | New test5: disabled, live OFF, license not approved, missing Oxford credentials preserve503/403 codes before outbound/ledger; fake test approvals only                                                                                                    |
| Old draft apply/CEFR/provenance/replay  | New test6: real linked DRAFT topic proposal; CEFR A2 mismatch rejected400/levelMismatch transaction unchanged, valid A1 explicit review applied to exact sense; provenance receipt/replay identical; same key changed body409, no duplicate receipt/links |
| Durable key safety while dropping topic | Test6 reuses saved scoped lookup key with topicless target →409IDEMPOTENCY_CONFLICT, no provider-triggered writes or receipt mutation                                                                                                                     |
| Existing apply integrity                | Retained enrichment DB suites cover overwrite confirmations, candidate/target staleness, owner isolation, expiry, rollback on audit failure, concurrent decisions and publisher protection; full suite91PASS                                              |
| Response compatibility                  | Legacy inputs/target hashes/IDs remain valid; both branches use same envelope/cache headers; requestId correlates tested errors and responses. New id/revision null only for newly supported read-only branch                                             |

## Completion / remaining integration work

Backend is ready for the defined **PARTIALLY DECOUPLED** integration: departure can be looked up from its existing entry without Topic/unpublish and without persisting dictionary data. Domain write/link/publication gates stay explicit and unchanged. This is more than changing an error message: topicless requests now reach the real registered provider pipeline under existing policy and return actual normalized candidates in verified fixtures.

Gemini must permit browsing/compare for a valid entry/sense with Topic absent and allow PUBLISHED read-only, handle nullable transient IDs and apply=false, preserve no-store/transient state, show distinct provider/identity errors, and defer Topic selection to the retained apply/link workflow. No unpublished/default-topic mutation should be used to unblock lookup. Concurrent frontend changes are not authored/reverted/formatted by Codex; final browser acceptance/report remains05C-B. Real provider approval/connectivity and actual UI E2E remain NOT RUN, not blockers fabricated as PASS.

Global workspace whitespace check also observed a new blank line at EOF in concurrent frontend test apps/web/test/enrichment-journey.spec.ts. Owned backend/docs scoped check passes; Codex preserved that frontend file and does not claim frontend formatting/browser acceptance.
