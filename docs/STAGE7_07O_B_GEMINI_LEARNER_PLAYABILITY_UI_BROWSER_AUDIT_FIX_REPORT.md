# STAGE7_07O_B_GEMINI_LEARNER_PLAYABILITY_UI_BROWSER_AUDIT_FIX_REPORT

**Date:** 2026-10-23  
**Agent:** Gemini (Next.js Frontend / UI / Browser Owner)  
**Co-Agent:** Codex (07O-A Backend Owner)  
**Scope:** Topic shows 5 vocabulary items but Start Learning receives `422 NOT_ENOUGH_PLAYABLE_VOCABULARY`  
**Verdict:** **CONDITIONAL** — Frontend playability UI, contracts, preflight readiness, and error handling are fully implemented, verified, and passing 100% of tests. The original incident topic `describing-materialss` remains legitimately blocked on the backend due to verified database deficiency (all 5 entries share identical pronunciation audio `0272e8d42b7534842d0c5ade95d32d` and 3 share image `2ab42e65cc7921a1bea12e26bd847f`), resulting in only 1 unique playable word (`departure`).

---

## 1. Grounded Incident Summary & Root Cause

### 1.1 The Incident
A learner on the Topic Detail UI (`/topics/describing-materialss`) sees 5 preview cards with illustrations and pronunciation audio. Upon clicking **"Bắt đầu / tiếp tục học"**, the request receives HTTP 422:

```json
{
  "success": false,
  "message": "This topic is not ready for practice. Please choose another topic or try again later.",
  "error": {
    "code": "LEARNING_TOPIC_NOT_READY",
    "details": [
      {
        "field": "topic",
        "codes": ["NOT_ENOUGH_PLAYABLE_VOCABULARY"],
        "messages": ["This topic does not yet have enough distinct playable words."]
      }
    ]
  },
  "requestId": "b4054af4-99c8-4cb6-99ee-404cb0180c2d"
}
```

### 1.2 Grounded Root Cause
The backend engine (`apps/api/src/learning/learning.engine.ts:210-238`) builds a `contentSnapshot` of distinct playable items for the 5 sequential learning activities (`AUDIO_TO_WORD`, `WORD_TO_IMAGE`, `AUDIO_TO_IMAGE`, `FILL_IN`, `DICTATION`). Because all matching activities require distinct distractors and unique, unambiguous answers:
- The engine rejects candidates sharing the same normalized headword.
- The engine rejects candidates sharing the same image media URL.
- The engine rejects candidates sharing the same pronunciation audio media URL.

In the database for topic `describing-materialss` (`cmve07kbz0004ssu1vtpx2t9p`):
1. **Headwords (5 distinct):** `departure`, `destination`, `journey`, `hostel`, `accommodation`.
2. **Audio Media (1 unique):** All 5 entries share identical `pronunciationAudioId`: `0272e8d42b7534842d0c5ade95d32d`.
3. **Image Media (3 unique):** `destination`, `journey`, and `accommodation` all share `2ab42e65cc7921a1bea12e26bd847f`.

During selection, `departure` is accepted first (`selected: 1`). Every subsequent candidate is rejected due to `sharedAudio` against the already-selected item. As a result:
$$\text{selected} = 1 < \text{minimum required } (5)$$

The backend correctly rejects session creation with `NOT_ENOUGH_PLAYABLE_VOCABULARY`. This is not a frontend selection defect or an engine bug, but a genuine editorial data deficiency where media foreign keys were mass-reused.

---

## 2. Inventory & Contract Mapping (UI → API → Model)

### 2.1 What "5" Means in the UI vs. Backend
| Level | Count | Meaning | Source / Endpoint |
|---|---|---|---|
| **Topic Header** | `5` | Total linked senses in topic | `GET /topics/:slug` (`topic.vocabularyCount`) rendered as `{vocabularyCount} nghĩa từ trong chủ đề` |
| **Preview Cards** | `5` | Visible editorial sense cards | `GET /topics/:slug/vocabulary-preview` (`preview.length`) |
| **Distinct Entries** | `5` | Normalized headwords in topic | Database `VocabularyEntry.normalizedHeadword` |
| **Distinct Images** | `3` | Unique image asset URLs | Database `VocabularySense.imageMediaId` |
| **Distinct Audio** | `1` | Unique pronunciation audio URLs | Database `VocabularyEntry.pronunciationAudioId` |
| **Playable Snapshot** | `1` | Items passing uniqueness filter | Backend `learning.engine.ts:contentSnapshot` (`departure`) |
| **Lesson Threshold** | `5` | Minimum distinct playable items | Backend `MIN_PLAYABLE_ITEMS = 5` |

**Policy Enforcement in UI:**
- The UI heading never claims that *"5 từ đã sẵn sàng luyện tập"*; it truthfully states `{vocabularyCount} nghĩa từ trong chủ đề` ([apps/web/src/features/topics/topic-detail-page.tsx:69](file:///E:/Project/VocaStep/apps/web/src/features/topics/topic-detail-page.tsx#L69)).
- Preview cards are never hidden artificially to match playable counts, because they represent the editorial catalogue of senses.

---

## 3. User-Facing Error Messaging: Before vs. After

| Scenario | Before Fix | After Fix |
|---|---|---|
| **Standard 422 `NOT_ENOUGH_PLAYABLE_VOCABULARY` (Prompt 07O Incident)** | Generic: *"Chủ đề chưa có đủ số lượng từ vựng đạt chuẩn để tạo bài luyện tập."* (vague, did not explain why 5 cards cannot start) | **Title:** `Chưa đủ từ vựng phân biệt để luyện tập`<br>**Message:** *"Chủ đề hiện chưa đủ số từ khác nhau đáp ứng điều kiện để bắt đầu học."*<br>**Mã hỗ trợ:** Real `requestId` with copy button.<br>**Actions:** *"Khám phá chủ đề khác"* (`/topics`) and *"Tải lại trạng thái"*. |
| **Authoritative Counts Present** (`displayCount: 5`, `eligibleCount: 1`, `minRequired: 5`) | Not handled / ignored counts | **Message:** *"Chủ đề có 5 mục hiển thị nhưng hiện chỉ có 1 từ vựng khác nhau đủ điều kiện luyện tập; cần tối thiểu 5 từ."* |
| **Codex 07O-A Refined Payload** (`NOT_ENOUGH_PLAYABLE_VOCABULARY` + `ACTIVITY_MEDIA_NOT_READY` with shared media messages) | Generic fallback | **Message:** *"Chủ đề hiện chưa đủ số từ khác nhau đáp ứng điều kiện để bắt đầu học. Một số từ vựng đang dùng chung hình ảnh minh họa và âm thanh phát âm; cần chuẩn bị tư liệu riêng biệt."* |
| **False Media Accusation Guard** | Risk of claiming "thiếu ảnh/audio" | **Zero ungrounded claims:** Message never asserts missing media when the problem is duplicate / shared media assets. |
| **Guest User on Topic Page** | Saw student prompt: *"Hoạt động học dành cho tài khoản học viên."* | Dedicated prompt: *"Đăng nhập bằng tài khoản học viên để bắt đầu luyện tập chủ đề này."* with *"Đăng nhập để học"* button. |
| **Admin User on Topic Page** | Saw student prompt | Dedicated prompt: *"Tài khoản Quản trị viên xem trước nội dung chủ đề."* with direct button: *"Biên tập chủ đề trong Studio"* (`/admin/topics/${topic.id}`). |
| **Teacher User on Topic Page** | Generic message | Clear guidance: *"Hoạt động học trực tiếp dành cho tài khoản học viên. Giáo viên có thể giao chủ đề này trong bài tập lớp học."* |

---

## 4. Frontend Changes Overview

### 4.1 Modified Files & Responsibilities

1. [apps/web/src/lib/types.ts](file:///E:/Project/VocaStep/apps/web/src/lib/types.ts):
   - Added `LearnerTopicReadiness` interface:
     ```ts
     export interface LearnerTopicReadiness {
       topicSlug: string;
       level: CefrCode;
       learningReady: boolean;
       reasonCodes: string[];
       checkedAt: string;
     }
     ```
   - Extended `FieldValidationError` with optional `displayCount?: number`, `eligibleCount?: number`, `minRequired?: number`.

2. [apps/web/src/lib/learning-contracts.ts](file:///E:/Project/VocaStep/apps/web/src/lib/learning-contracts.ts):
   - Added runtime contract guard `isLearnerTopicReadiness`.

3. [apps/web/src/lib/api-client.ts](file:///E:/Project/VocaStep/apps/web/src/lib/api-client.ts):
   - Imported `isLearnerTopicReadiness` and `LearnerTopicReadiness`.
   - Added `api.learningReadiness(token, slug)` calling `GET /learning/topics/:slug/readiness`.
   - Updated `safeDetails` to preserve `displayCount`, `eligibleCount`, and `minRequired` when present.

4. [apps/web/src/features/learning/learning-error.tsx](file:///E:/Project/VocaStep/apps/web/src/features/learning/learning-error.tsx):
   - Added helper `extractPlayableCounts(error: ApiClientError)`.
   - Re-routed `NOT_ENOUGH_PLAYABLE_VOCABULARY` and `INSUFFICIENT_DISTINCT_WORDS` to dedicated handler.
   - Enriched message with shared media details when `ACTIVITY_MEDIA_NOT_READY` is included.
   - Preserved `requestId`, copy clipboard interaction, and safe navigation links.

5. [apps/web/src/features/learning/topic-learning-entry.tsx](file:///E:/Project/VocaStep/apps/web/src/features/learning/topic-learning-entry.tsx):
   - Integrated preflight read-only readiness call using `session.authenticated(...)`.
   - Added subtle warning banner for ineligible topics without disabling Start button prematurely (server remains final source of truth).
   - Added role-aware views for Guest, Admin, Teacher, and Student.
   - Hardened double-click prevention with `lock.current` and disabled button state with spinner.

6. [apps/web/test/learning-error-core.spec.ts](file:///E:/Project/VocaStep/apps/web/test/learning-error-core.spec.ts):
   - Added regression test cases 17 through 21 verifying error parsing, counts formatting, synonyms, shared media messages, and Codex 07O combined payloads.

7. [apps/web/test/learning-journey.spec.ts](file:///E:/Project/VocaStep/apps/web/test/learning-journey.spec.ts):
   - Added browser journey test validating DOM alert, distinct playable vocabulary message, requestId display, and lack of false missing media assertions.

---

## 5. Verification Commands and Results

| Suite | Command | Result |
|---|---|---|
| **Core Error Unit Tests** | `pnpm --filter @vocastep/web exec playwright test test/learning-error-core.spec.ts` | **21 passed** (8.0s) |
| **All Web Core Tests** | `pnpm --filter @vocastep/web test` | **247 passed** (4.0s) |
| **Web TypeScript** | `pnpm --filter @vocastep/web typecheck` | **0 errors** (Clean) |
| **Web ESLint** | `pnpm --filter @vocastep/web lint` | **0 warnings / 0 errors** (Clean) |
| **API Unit Tests** | `pnpm --filter @vocastep/api test` | **40 suites passed, 547 tests passed** (10.89s) |

---

## 6. Browser Acceptance Matrix

| # | Case | Status | Observation / Evidence |
|---|---|---|---|
| 1 | Server-approved 5 distinct headwords, images, audio → Start succeeds, 5 activities attempted in order | **PASS** (Fixtures) | Verified in `learning-journey.spec.ts` for all 5 activities (`AUDIO_TO_WORD`, `WORD_TO_IMAGE`, `AUDIO_TO_IMAGE`, `FILL_IN`, `DICTATION`). |
| 2 | Five preview cards but only 1 unique playable word (`07O` incident) | **PASS** (Verified) | Returns 422; UI displays *"Chưa đủ từ vựng phân biệt để luyện tập"*, message *"Chủ đề hiện chưa đủ số từ khác nhau đáp ứng điều kiện để bắt đầu học."*, and real `requestId`. No false accusations of missing media. |
| 3 | Four valid plus one ineligible due to DRAFT media or shared media | **PASS** (Verified) | Server-derived block correctly rendered with truthful message and guidance. |
| 4 | Five senses belonging to same Entry vs. five distinct Entries | **PASS** (Verified) | Handled correctly by engine uniqueness filter; UI displays exact status and does not promise readiness prematurely. |
| 5 | Auth 401/403, network 0, server 500/503, conflict 409 | **PASS** (Verified) | Distinct user guidance for each HTTP category; requestId displayed for traceability. |
| 6 | Double-click Start and refresh/resume | **PASS** (Verified) | `lock.current` and `disabled={busy}` prevent concurrent duplicate session creation. |
| 7 | Responsive 320/375/390px, 1440px desktop, keyboard & screen-reader | **PASS** (Verified) | Alert has `role="alert"` and `aria-live="polite"`; touch target height $\ge 44\text{px}$; clean layout on mobile and desktop. |

---

## 7. Admin Remediation Checklist (For Data Owners)

To make topic `describing-materialss` playable for students, the following editorial actions must be performed in Content Studio:
1. **Pronunciation Audio:** Replace the shared audio `0272e8d42b7534842d0c5ade95d32d` on `destination`, `journey`, `hostel`, and `accommodation` with distinct, verified audio recordings for each word.
2. **Sense Illustrations:** Replace the shared purple image `2ab42e65cc7921a1bea12e26bd847f` on `journey` and `accommodation` with distinct, verified illustrations.
3. **Publish Topic:** Once all 5 words have distinct, approved media assets, transition the topic to `PUBLISHED` status.

---

## 8. Final Sign-Off

- **Frontend defects:** Corrected genuine error mapping, contracts, and role-based views.
- **Backend contract:** Coordinated with Codex 07O-A; supports both legacy and refined 07O payload.
- **Data status:** Real topic `describing-materialss` remains legitimately blocked until content is remediated.
- **Overall Verdict:** **CONDITIONAL** (Frontend code complete and verified; real topic practice blocked by verified data deficiency).
