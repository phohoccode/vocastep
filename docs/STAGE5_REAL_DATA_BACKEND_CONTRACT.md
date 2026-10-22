# Stage 5 / 05E-A — Backend real-data contract for Gemini

Codex owns this file. No frontend files are changed by Codex. Base `/api/v1`.

## Admin integration status (additive endpoint)

`GET /api/v1/admin/integrations/status` requires enabled auth, bearer token and
current ACTIVE ADMIN identity. Anonymous401; STUDENT/TEACHER403. No credentials,
env values, signed URLs or raw upstream errors are returned. Cache-Control private/no-store.
This endpoint performs **no external requests** and does not enable any service.

Standard success envelope: `{success:true,message,data}`; correlation is in the
`X-Request-ID` response header (errors also include requestId in the body). `data`:

```json
{
  "checkedAt": "2026-10-22T10:00:00.000Z",
  "checkKind": "CONFIGURATION_AND_RECENT_DICTIONARY_REQUESTS",
  "networkProbePerformed": false,
  "observationTtlSeconds": 60,
  "providers": [
    {
      "providerId": "OXFORD", "enabled": true, "configured": false,
      "usable": false, "state": "NOT_CONFIGURED", "code": "MISSING_CREDENTIALS",
      "message": "Required server configuration is missing or unreadable.",
      "action": "CONFIGURE_SERVER", "lookupAllowed": false,
      "applyAllowed": false, "observation": null
    }
  ]
}
```

Example only; no live provider success is asserted. Actual IDs are FREE_DICTIONARY,
OXFORD, CAMBRIDGE, WIKIMEDIA, GOOGLE_TTS, R2. No Openverse/OpenAI/Edge adapter is
implemented. R2 describes the existing S3-compatible storage configuration, not
verified Cloudflare account identity when another S3 endpoint is configured.

`state`: NOT_CONFIGURED / DISABLED / NOT_AUTHORIZED / LICENSE_RESTRICTED /
UNAVAILABLE / EMPTY / READY / UNKNOWN. `usable` is boolean, or null for UNKNOWN.
`enabled/configured` describe local configuration, never prove remote health.
For Google, configured also validates the referenced local JSON/RSA key without
returning it or obtaining a token. Disabled Google is not probed/read; configured=false
in that case means not validated, not proof that no credential file exists.

Dictionary observations come from actual adapter/runner lookup outcomes in this
process and expire after60s. Current configuration/rights gates override prior
success. AVAILABLE→READY; NO_MATCH→EMPTY; timeouts/5xx/malformed/rate limits→UNAVAILABLE;
access denial→NOT_AUTHORIZED; license/plan refusal→LICENSE_RESTRICTED. No fresh
observation→UNKNOWN if lookup is allowed. Observations do not guarantee the next
request, other datasets, persistence rights, or other replicas.

Wikimedia/Google/R2 return UNKNOWN when configured/enabled: this endpoint does not
probe their health, quotas, IAM, API activation, CORS or bucket availability.
Their actual operation response/error is authoritative for that operation. Do not
display a green connected/ready indicator from configured=true or legacy mode=live.
Startup still fails closed on invalid enabled-provider env syntax/required settings;
an unavailable server cannot return this endpoint. Show unknown/connectivity error.

## Existing routes and data outcomes

| UI area | Actual method/route | Data and handling |
| --- | --- | --- |
| Topics/entries/media library | GET `/admin/topics`, `/admin/vocabulary-entries`, `/admin/media-assets` | DB rows, including selected DRAFT; empty data[] + meta.total0, never filler |
| Entry/Sense | GET `/admin/vocabulary-entries/:id`; PATCH `/admin/vocabulary-entries/:id`, `/admin/vocabulary-senses/:id` | Persisted DB data; no standalone GET Sense route |
| Bulk Import | `/admin/content-imports` existing preview/create/get/rows/commit/retry | DB receipts/row counts, explicit uploaded input; preserve idempotency |
| Dictionary | GET `/admin/enrichments/capabilities`, `/target`; POST `/lookup`; GET `/:id`; POST `/:id/decide` | Existing lookup/decision contract and rights checks retained |
| Image/TTS | singular `/admin/media-enrichment` | See Stage5 API contract; no fixture fallback |
| Upload/review | `/admin/media-uploads/intents`, `.../:id/finalize`, `.../:id/preview`; `/admin/media-assets/:id/approve|reject` | Shared storage/verification, DRAFT and explicit review |
| Learner | Existing authenticated content/learning routes | Published/readiness-gated DB content and server-authoritative activities |

Dictionary capabilities now use DISABLED when off, LIVE_ENABLED when live lookups
are enabled, MANUAL_ONLY for independent manual authoring. SYNTHETIC_TEST_ONLY is
only possible in an explicit test harness; SYNTHETIC is absent from runtime provider
choices and cannot be enabled by `.env` flags, even with a test-looking DB name.
Manual authoring returns an empty editing template, not invented lexical values.
Existing DB content is preserved; never delete words merely because they match examples.

Dictionary lookup errors retain the existing HTTP200 result contract with
`data.status=FAILED`, `failureCode`, empty candidates. This is a handled operation,
**not successful enrichment**. NO_MATCH + candidates[] means genuine EMPTY.
Additive fields `data.lookupSucceeded` (boolean, null while FETCHING) and
`data.integrationState` explicitly distinguish READY / EMPTY / UNAVAILABLE /
NOT_AUTHORIZED / LICENSE_RESTRICTED / UNKNOWN for this lookup. They describe that
lookup's outcome, not current global health. Manual/test templates use UNKNOWN.
FAILED must never show a success toast, example definitions, local fixture lexicon
or fallback CEFR. GET suggestion preserves its durable state; replay never triggers
a new paid call. Lookup-only content can be transient/refreshRequiresLookup.

Media operations also may return HTTP200 with data.status FAILED/UNKNOWN/RUNNING:
only SUCCEEDED plus persisted media means successful generation/import. EMPTY image
search is HTTP200 with candidates[]. A third-party URL is not an imported R2 object.
Image import/generate success is HTTP200 (not201). A successful voices request
with voices[] is EMPTY, not proof that configuration is absent. Only explicit
server config/error evidence can establish NOT_CONFIGURED.

| HTTP + error code | Frontend state / response |
| --- | --- |
| 401 UNAUTHORIZED /403 FORBIDDEN | Application auth/role failure, not provider configuration |
| 404 NOT_FOUND | Route/entity absent; do not infer NOT_CONFIGURED or create data |
| 503 ENRICHMENT_DISABLED, LIVE_LOOKUP_DISABLED, MEDIA_ENRICHMENT_DISABLED | DISABLED |
| 503 MISSING_CREDENTIALS, NOT_CONFIGURED, GOOGLE_TTS_NOT_CONFIGURED, PROVIDER_NOT_CONFIGURED, STORAGE_NOT_CONFIGURED | NOT_CONFIGURED |
| 403 LICENSE_NOT_APPROVED, APPLY_NOT_ALLOWED, PROVIDER_PLAN_RESTRICTED;409 IMAGE_RIGHTS_BLOCKED | LICENSE_RESTRICTED; per-asset rights still need explicit review |
| 403 or503 PROVIDER_ACCESS_DENIED | NOT_AUTHORIZED; may be API/IAM/service activation, not necessarily missing key |
| 429 PROVIDER_RATE_LIMIT/QUOTA_EXCEEDED;503 PROVIDER_UNAVAILABLE/STORAGE_PROVIDER_FAILURE;503/504 PROVIDER_TIMEOUT;422/502 PROVIDER_MALFORMED | UNAVAILABLE, bounded retry where contract permits; never fallback |
| 409 idempotency/conflict/stale target;400 DTO validation | Resolve the specific request; no synthetic success |

Error envelope remains `{success:false,message,error:{code,details},requestId}`.
Do not rely on raw upstream strings. No endpoints have been renamed or aliased.
New status endpoint does not replace per-request validation/license/review gates.
Frontend must remove its own fixtures/fallbacks under Gemini05E-B; backend changes
cannot remove browser-local lexicons or fake asset IDs. See
[05E-A report](./STAGE5_REAL_DATA_BACKEND_AUDIT_FIX_REPORT.md) for verified results/limits.
