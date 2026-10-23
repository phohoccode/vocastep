# 07L-A learner readiness/error handoff

Base `/api/v1`. No frontend changes by Codex. Existing STUDENT-only Bearer/active
DB identity guards remain; mutations require trusted Origin. No Admin endpoint is
exposed to learners. A public topic's vocabulary count is not learning readiness.

## Create/resume

POST `/learning/sessions`, existing body `{topicSlug,targetLevel?}`, success200
unchanged. Optional targetLevel must equal the actual Topic CEFR or400. Published
topic lookup stays owner-safe404 for nonexistent, draft, archived, undated or
future-published topics; do not infer their existence from errors.

Only checked content/snapshot eligibility failures now return **422** with domain
code **LEARNING_TOPIC_NOT_READY**. Existing envelope/requestId remains:

```json
{
  "success": false,
  "message": "This topic is not ready for practice. Please choose another topic or try again later.",
  "error": {
    "code": "LEARNING_TOPIC_NOT_READY",
    "details": [
      {
        "field": "topic",
        "codes": ["MISSING_APPROVED_IMAGES"],
        "messages": ["Some words do not yet have an approved illustration."]
      }
    ]
  },
  "requestId": "learner-support-request"
}
```

Each details row has the existing `{field,codes,messages}` shape; field is always
`topic`, with one safe enum code and one safe English message. Multiple distinct
reasons can appear, in stable order. No sense/entry/media IDs, URLs, raw license or
provider/configuration diagnostics are included. Gemini can localize the reasons.

| Reason code                     | Verified condition / learner meaning                                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| NOT_ENOUGH_PLAYABLE_VOCABULARY  | Fewer than5 linked senses or fewer than5 distinct playable answers/images/audio after existing selection.               |
| MISSING_APPROVED_IMAGES         | PublicationService identifies missing/wrong-type/unreviewed illustration on linked vocabulary.                          |
| MISSING_APPROVED_AUDIO          | Same rule for pronunciation audio on Entry.                                                                             |
| CONTENT_REVIEW_PENDING          | A linked Sense or Entry is not PUBLISHED.                                                                               |
| CONTENT_LEVEL_MISMATCH          | PublicationService flags a Topic/Sense level inconsistency.                                                             |
| MEDIA_NOT_READY                 | Checked publication/media quality or URL validation fails. Does not necessarily mean the media is absent or unapproved. |
| CONTENT_QUALITY_REVIEW_REQUIRED | Other checked editorial quality issue; do not invent a more specific cause.                                             |
| ACTIVITY_MEDIA_NOT_READY        | Existing safe game-media/answer-mapping restrictions fail. Do not expose filename/hidden-answer diagnostics.            |

Internal validator can report TOPIC_NOT_PUBLISHED for Admin/domain callers; learner
routes filter those topics before evaluation and return404 instead. Clients must
not use this enum to probe private content. Raw unrelated422 still keeps generic
UNPROCESSABLE_ENTITY; no blanket status-based relabeling exists. Validation400,
auth401/403, lookup404, stale/concurrent/conflicting409, unavailable503 and internal
500 keep their current envelopes and request IDs. A database failure is never
turned into a readiness false/empty200 response.

## Read-only learner preflight

GET `/learning/topics/:slug/readiness`, no query/body fields. Same STUDENT guard
as learning sessions; no Origin requirement for GET. Slug validation reuses the
existing TopicSlugDto. Effective-published lookup only. Success200:

```json
{
  "success": true,
  "message": "Learning readiness checked",
  "data": {
    "topicSlug": "sample-topic",
    "level": "A1",
    "learningReady": false,
    "reasonCodes": ["MISSING_APPROVED_IMAGES"],
    "checkedAt": "2026-10-23T00:00:00.000Z"
  }
}
```

Ready topics return learningReady:true,reasonCodes:[]. This is a content preflight,
not a guarantee of a particular learner's active session/assignment entitlement,
deadline or future availability. It neither creates nor resumes a session and
does not mutate review/publication/media. POST independently revalidates inside
its transaction; changed content after preflight can still reject422/404, with no
learning writes. Existing stale-snapshot409 semantics remain. `Cache-Control:
no-store` and `X-Request-ID` apply. No internal ID, question, media, count of private
unpublished items or answer key is returned.

## Gemini integration

Handle both legacy generic422 and new domain422 during deployment. Prefer exact
error.code and safe detail codes for the new explanation; legacy422 gets a generic
“topic not ready” fallback without claiming missing media. Other statuses must
retain their own treatment. Preserve requestId for support; avoid logging auth or
full responses containing learning content. Preflight can disable start/show
reasons for this public topic, but must handle the authoritative POST rejection
after a race. Do not infer readiness from5 visible vocabulary items, publish state
alone, or an Admin-only API. Success session payload and the ordered five
activities are unchanged.
