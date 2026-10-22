# STAGE 7 — PROMPT 07I-B: TEACHER ASSIGNMENT TOPIC PICKER & CEFR UI REPORT

**Agent:** Gemini (Frontend / UI / Playwright / Browser UX & Accessibility)  
**Target Dialog:** "Tạo bài tập mới" (Teacher Create Assignment Dialog)  
**Verdict:** **FRONTEND_FIX_VERDICT = PASS**

---

## 1. Executive Summary & Problems Identified

### 1.1 "Đang tải danh sách chủ đề…" Stalling
- **Root Cause:** In [create-assignment-dialog.tsx](file:///e:/Project/VocaStep/apps/web/src/features/teacher/assignments/create-assignment-dialog.tsx), initial state was hardcoded with `targetCefrLevel = 'A1'`. The component issued `api.topics('A1', 1, 50)`. When the database contained topics for other CEFR levels (e.g. A2, B1) but had no published A1 topics, the result returned `[]`. The NativeSelect component fallback checked `topics.length === 0 ? <option>Đang tải danh sách chủ đề…</option> : ...`, causing the dropdown to remain permanently stuck on "Đang tải danh sách chủ đề…".
- **Fix:** Switched catalogue fetching to `api.allTopics()` without an implicit level filter (`GET /api/v1/topics?page=1&limit=50`). The dropdown reliably populates all published topics across all CEFR levels. When empty, it cleanly renders "Chưa có chủ đề nào được xuất bản" rather than an infinite loading state.

### 1.2 "Trình độ A1 (Theo chủ đề đã chọn)" False Initial State
- **Root Cause:** Initial `targetCefrLevel` state was defaulted to `'A1'`, and the UI unconditionally rendered `Trình độ A1 (Theo chủ đề đã chọn)` even before the teacher selected any topic.
- **Fix:** Initialized `targetCefrLevel` to `null`. Before a topic is selected, the CEFR container displays a dashed indicator: *"Chọn chủ đề để xác định trình độ"*. Upon selecting a topic, `targetCefrLevel` is dynamically and authoritatively extracted from `selectedTopic.level.code`, cleanly updating the badge and displaying `Trình độ {level} (Theo chủ đề: {title})`.

### 1.3 Asymmetric & Cramped Dialog Layout ("Cái ngắn cái dài" & Narrow Width)
- **Problem 1 (Height Imbalance):** The topic column stacked an input field on top of the select dropdown, while the CEFR column had only a single box. This created an awkward height mismatch ("cái ngắn cái dài").
- **Problem 2 (Cramped Width):** `DialogContent` had a base class of `sm:max-w-lg` (512px). Passing `max-w-2xl` without `sm:` prefix was overridden at `>=640px` by Tailwind's media query specificity, resulting in cramped multi-column rows.
- **Fix:**
  - Standardized both Topic and CEFR columns to identical 3-tier heights:
    - **Header:** `flex h-5 items-center justify-between` (Labels + count / sync indicator).
    - **Control:** `h-11 min-h-11 w-full` (NativeSelect on left, CEFR badge container on right).
    - **Helper Text:** `text-[11px] text-text-muted truncate` underneath both.
  - Increased dialog container max-width to `sm:max-w-3xl` (768px) across both [create-assignment-dialog.tsx](file:///e:/Project/VocaStep/apps/web/src/features/teacher/assignments/create-assignment-dialog.tsx) and [edit-assignment-dialog.tsx](file:///e:/Project/VocaStep/apps/web/src/features/teacher/assignments/edit-assignment-dialog.tsx), providing generous width for 2-column and 3-column rows.

---

## 2. Source Code Changes

1. **[apps/web/src/lib/api-client.ts](file:///e:/Project/VocaStep/apps/web/src/lib/api-client.ts):**
   - Made `level?: string` optional in `api.topics(level?, page, limit, search)`.
   - Clamped limit to `Math.min(Math.max(limit, 1), 50)` to prevent backend `@Max(50)` validation errors.
   - Added `api.allTopics(options)` auto-paginator for catalogs up to 500 items.
   - Added `.trim()` to `NEXT_PUBLIC_API_BASE_URL` to prevent Windows cmd trailing space bugs.

2. **[apps/web/src/features/teacher/assignments/create-assignment-dialog.tsx](file:///e:/Project/VocaStep/apps/web/src/features/teacher/assignments/create-assignment-dialog.tsx):**
   - Removed stacked topic search input and balanced topic and CEFR columns symmetrically.
   - Expanded Dialog container to `sm:max-w-3xl max-h-[90vh] overflow-y-auto`.
   - Authoritative dynamic CEFR derivation with reactive badge and topic linkage caption.

3. **[apps/web/src/features/teacher/assignments/edit-assignment-dialog.tsx](file:///e:/Project/VocaStep/apps/web/src/features/teacher/assignments/edit-assignment-dialog.tsx):**
   - Expanded Dialog container to `sm:max-w-3xl max-h-[90vh] overflow-y-auto` for consistent teacher workspace UX.

4. **[apps/web/test/teacher-assignment-topic-picker-core.spec.ts](file:///e:/Project/VocaStep/apps/web/test/teacher-assignment-topic-picker-core.spec.ts):**
   - 9 unit/contract tests covering catalogue parameters, pagination, limit clamping, error propagation, and authoritative CEFR derivation.

5. **[apps/web/test/stage7-teacher-assignment-dialog-e2e.cjs](file:///e:/Project/VocaStep/apps/web/test/stage7-teacher-assignment-dialog-e2e.cjs):**
   - Real browser E2E test verifying real UI authentication, network requests, dropdown options, wide dialog layout (>=600px, measured 768px), dynamic CEFR switching, assignment creation (`201 POST /api/v1/teacher/assignments`), MariaDB draft persistence, and clean postflight teardown.

---

## 3. Test Verification & Results

| Test Suite | Command | Result |
| :--- | :--- | :--- |
| **Unit & Contract Tests** | `pnpm --filter @vocastep/web test` | **216 / 216 PASSED** (3.5s) |
| **Typecheck** | `pnpm --filter @vocastep/web typecheck` | **0 errors** |
| **ESLint** | `pnpm --filter @vocastep/web lint` | **0 errors, 0 warnings** (`--max-warnings=0`) |
| **Next.js Production Build** | `pnpm --filter @vocastep/web build` | **Compiled successfully (Turbopack)** |
| **Real Browser E2E** | `node apps/web/test/stage7-teacher-assignment-dialog-e2e.cjs` | **ALL REAL BROWSER TESTS PASSED (PASS)** |

### Real Browser E2E Run Summary:
- **Preflight check:** 0 rows in all tables (`vocastep_learning_engine_test_05fa22bb0011`).
- **UI Teacher Login:** Authenticated via `POST /api/v1/auth/login` (200 OK).
- **Catalogue Request:** `GET /api/v1/topics?page=1&limit=50` (no `level=` filter).
- **Dialog Width:** Bounding box measured `768px` (expanded layout verified).
- **Topic Options:** Loaded `Du lịch và Khám phá (B1)` and `Đời sống Thường nhật (A2)`.
- **Initial CEFR:** "Chọn chủ đề để xác định trình độ" (no false A1 claim).
- **Dynamic Derivation:** Selected B1 topic -> CEFR updated to B1; changed to A2 -> CEFR updated to A2.
- **Form Submission:** `POST /api/v1/teacher/assignments` returned 201 Created.
- **Database Persistence:** Assignment draft persisted with `targetCefrLevel: 'B1'`, `status: 'DRAFT'`.
- **Postflight Cleanup:** 0 rows remaining in database.
