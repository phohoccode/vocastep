# Frontend Standards

## 1. Core choices

- Next.js App Router, React and TypeScript.
- Tailwind CSS for styling.
- Follow [UI_RESOURCES.md](./UI_RESOURCES.md) for the canonical approved-resource list and dependency governance. Tailwind handles styling; project-owned shadcn/ui source in `src/components/ui/` supplies reusable controls, Radix primitives provide accessible interaction behavior, and Lucide React supplies functional icons.
- React Hook Form + Zod are selected options for future non-trivial forms; the current forms use native FormData and typed validation.
- A typed API client around `fetch`. Add TanStack Query for client-side server-state caching and mutations when it materially simplifies the screen.
- dnd-kit remains an option for future matching interactions that need it; current activities use native dragging with touch, keyboard and click alternatives (see section 10).

The adopted shared component imports are `@/components/ui/*`; `@/lib/utils` exports `cn`. Use `Button`, `Input`, `Textarea`, `Label`, `NativeSelect`, `Card`, `Badge`, `Alert`, `Progress`, `Skeleton`, `Dialog`, `Sheet`, `DropdownMenu`, `Tooltip` and `Separator` before creating a common primitive. Use individual `lucide-react` icons with visible text for actions; icon-only controls need an accessible name and focus state. The source is generated/owned by the project through the Radix preset and is intentionally limited to components used by the current routes.

Component workflow: inspect the existing source, then add only a needed component with `pnpm dlx shadcn@latest add <component> -c apps/web`. Review the generated source and dependencies before use; preserve the explicit Radix preset, Tailwind 4 CSS approach, `@/*` alias, tokens and standardized control sizes (`sm`: 36px, `default`: 44px, `lg`: 48px, with intentional textarea multiline exception) defined in `UI_DESIGN_SYSTEM.md`. Do not rerun init over working components. NativeSelect keeps HTML FormData/option behavior, while confirmations and dirty-link navigation use Radix Dialog. Browser unload/reload retains the platform `beforeunload` guard. Existing inline Alerts/status messages remain the notification system; there is no second toast library. Tabs/comboboxes/breadcrumb components were evaluated but not added: routes, back links and native filters already express the existing information hierarchy.

## 2. Visual design requirements

- Follow [`UI_DESIGN_SYSTEM.md`](./UI_DESIGN_SYSTEM.md) as the source of truth for VocaStep visual direction, color tokens, typography, spacing, cards, learner/teacher layout differences, responsive breakpoints and component states.
- Product direction: Friendly EdTech + Modern SaaS Dashboard + Card-based Learning UI. Keep learner pages friendly and visual; keep teacher/admin pages more restrained and data-oriented.
- Define reusable design tokens centrally and use them consistently across Tailwind/shadcn components. Avoid scattered arbitrary colors, radii and shadows.
- Every page must have clear content hierarchy, an obvious primary action, and appropriate loading, empty, error, success and disabled states.

## 3. Suggested folder structure

```text
apps/web/src/
├─ app/
│  ├─ (public)/
│  ├─ (auth)/
│  ├─ (learner)/
│  ├─ teacher/
│  └─ admin/
├─ components/
│  ├─ ui/
│  ├─ layout/
│  ├─ vocabulary/
│  ├─ activities/
│  └─ reports/
├─ features/
│  ├─ auth/
│  ├─ levels/
│  ├─ topics/
│  ├─ learning/
│  ├─ assignments/
│  └─ attendance/
├─ lib/
│  ├─ api-client.ts
│  ├─ auth.ts
│  ├─ validators/
│  └─ utils.ts
└─ types/
```

Group code by feature once it grows. Avoid putting all page logic into one component.

## 4. Rendering and state

- Prefer Server Components for read-oriented screens that do not require browser APIs.
- Use Client Components for drag/drop, audio playback, interactive forms and local activity state.
- Keep transient state (current selection, drag state, typed answer) local to the activity.
- Persist durable progress through the API. Do not rely on browser state alone to record a completed attempt.
- Display clear loading, empty, error, disabled and success states.
- Prevent double submission while an answer is being saved.

## 5. Activity interaction requirements

### Matching activities

- Make drag/drop work with mouse, touch and keyboard where supported.
- Offer a click-to-select then click-to-match alternative so the exercise is not impossible without dragging.
- Do not reveal the written word in `AUDIO_TO_IMAGE` before the answer is submitted.
- Use stable item IDs; do not use array indexes as long-lived identity.
- Randomize choices when generating a new attempt, but retain the generated question set for that attempt.

### Fill in

- Clearly mark missing characters and provide an accessible text input.
- On mobile, use the standard keyboard and avoid tiny individual input fields unless testing shows they work well.

### Dictation

- Play audio using a visible, keyboard-accessible control.
- Provide replay count only if the product's scoring policy needs it; do not block necessary replay for accessibility.
- Submit the typed response to the backend for scoring.
- Avoid sending the correct word to the browser before submission if the aim is an assessment.

## 6. Accessibility and responsive design

- Use semantic buttons and labels, visible focus states and sufficient color contrast.
- Never communicate correctness by color alone; include text/icon feedback.
- Design for small touch screens first for the activity canvas, while keeping teacher tables usable on desktop.
- Include image alternative text. Decorative images should have empty alt text.
- Respect reduced-motion preferences and do not make animation necessary for understanding an answer.

## 7. API and error handling

- Read API base URL from a public environment variable.
- Keep response types central and typed; do not scatter `as any` or repeated response casting throughout components.
- Handle 401, 403, 404, 409, 422 and 500 separately where the user needs different next actions.
- Never trust a role or score stored only in client state.

## 8. Implemented learner journey (Prompt 08)

The implemented URLs are `/login`, `/register`, `/levels`, `/topics`, and `/topics/[slug]`, grouped under `(auth)` and `(learner)` layouts. This prompt uses top-level learner URLs; the earlier `/app/...` outline is a future suggestion, not a second route tree. Activities, results, teacher/admin screens and profile-preference writes remain outside this slice.

UI text is Vietnamese, using the existing Geist Vietnamese subset, design tokens, native controls and shared helpers in `src/components`. These forms use native FormData and typed validation; React Hook Form/Zod, a query cache and a component library were not added for this slice. Nest DTO validation remains authoritative.

`src/lib/types.ts` mirrors the current public auth/catalogue DTOs. `contracts.ts` checks unknown response payloads before they enter typed state. `api-client.ts` unwraps the single success envelope, retains pagination, handles 204, applies a 15-second timeout and no-store fetching, and returns typed errors with safe validation details and request IDs. Public catalogue calls omit bearer tokens; `/auth/me` requires one. All calls include cookie credentials to the configured explicit API origin.

The only public setting is `NEXT_PUBLIC_API_BASE_URL`, with the existing localhost development default. It is baked into the browser bundle by Next; restart development or rebuild after changing it. Never put private API/JWT/database settings into public variables.

`AuthProvider` owns one `AuthSession`. Access tokens stay in memory. Bootstrap performs one coordinated refresh, then `/auth/me` without recursive refresh. Authenticated 401s get at most one coordinated refresh/retry; failures clear identity. Cookie operations are serialized within the session; supported browsers additionally coordinate tabs with Web Locks. Revision checks stop late responses restoring a logged-out identity. Authenticated login/register visitors return to the learner journey. Same-origin relative `next` paths are validated, rejecting protocol-relative, backslash and control-character paths. Frontend checks are navigation UX only; backend guards remain necessary.

Registration creates an account only, then redirects to login with a success message. Logout clears client identity even if the server cannot be reached; the UI explicitly says server revocation is unconfirmed and offers retry. Authentication defaults off: the UI reports disabled/unavailable auth and points developers to private API configuration instead of bypassing it.

`vocastep.target-level` is the only browser-storage key written by this implementation. It contains a plain CEFR code, never a credential or identity. Malformed values are ignored. Levels and topics load and validate the real seven-code catalogue before continuing; translated helper text is a separate keyed display map. The preference is device-local, is not synced to `learnerProfile.selectedCefrLevel`, and falls back to in-memory use if storage is unavailable.

Topics require a selected level and always submit that exact code. Search is explicitly submitted, trimmed and bounded to 100 characters; page size is 12 (preview: 20), with real page metadata. There is no cross-level fallback or invented vocabulary count on list cards. Detail displays the API's count and exact linked sense meanings, preserving API order and sense IDs. Safe HTTPS media URLs render with returned metadata; development additionally permits exact configured loopback API gateway URLs (see the media policy below); native named audio controls, image alt text and load-error fallbacks are provided. Empty catalogues and hidden/unpublished 404s stay truthful. `useResource` ignores old responses after retry, query changes or unmount.

## 9. Frontend verification

- `pnpm --filter @vocastep/web test`: Playwright's Node runner executes core API/session/redirect/storage tests; no browser/server/database needed. Root `pnpm test` and `pnpm validate` include this group.
- Once per machine: `pnpm --filter @vocastep/web exec playwright install chromium`.
- `pnpm --filter @vocastep/web test:e2e`: builds production web with a child-process-only public test API URL, starts web on 3100 and test-only Nest auth servers on 3101/3102, runs Chromium tests and stops those processes. Ports must be free. The API's existing memory repository replaces persistence, so no DB or production credentials are involved. Catalogue responses are explicit browser fixtures matching Swagger and an API HTTP-test fixture; no production content is seeded.
- The browser build temporarily targets the test API. Run `pnpm build` (or `pnpm validate`) afterward before manually starting the ordinary application. Neither command edits an env file.
- Tests cover register/login, safe deep links, reload via HttpOnly refresh, disabled auth, anonymous/failed requests, local preferences, seven keyboard-selectable radios, exact-level empty topics, submitted search/pagination, preview/404/media failure and honest logout failure. The main journey is checked at 375, 768 and 1280px; screenshots contain only test catalogue content, with trace/video disabled.

This browser evidence validates the HTTP/controller/cookie contract with isolated in-memory persistence, not production deployment or a new DB-backed frontend verification. Real local API auth still requires private enablement/configuration, and real published content/media requires editorial preparation.

## 10. Learning frontend (Prompt 11, completed by Prompt 12)

The existing `/topics/[slug]` preview now includes a STUDENT learning entry. A missing target links to `/levels` with a safe return to that topic; a mismatched target requires an explicit switch. The entry calls the idempotent create/resume endpoint with only `topicSlug` and `targetLevel`, then offers Continue once the server returns a session. There is no active-session listing endpoint; opening a topic and choosing start/resume recovers its active run.

`/learning/[sessionId]` is the single learning route, with optional `?attempt=<server ID>` for the current or historical attempt. The page reads the session and verifies that a requested attempt belongs to its returned history, then reads that attempt. Server availability determines start/retry controls and the five ordered steps. In-progress history offers Continue; completed history offers results. Reload fetches server state; no session, answer, score or progress is stored in browser storage. Explicit native-dialog confirmation is required to abandon an active run or cancel a retry. A stale attempt error retains the readable session and its recovery action.

The learning feature reuses `AuthSession.authenticated`, the shared API base URL/envelope/error/timeout handling, existing tokens and shared button/input/card styles. Seven typed methods in `api-client.ts` mirror [LEARNING_API.md](./LEARNING_API.md). `learning-contracts.ts` validates unknown responses and rejects hidden fields, wrong activity order, pre-submit metrics/review/correctness and malformed prompt shapes. The backend contract was unchanged; server guards remain the authorization boundary.

### Activity interactions and media

- `AUDIO_TO_WORD`, `WORD_TO_IMAGE` and `AUDIO_TO_IMAGE` share a question-selector/option canvas. Select a numbered question, then select a returned option; desktop also supports dragging the numbered question onto an option. Tab plus Enter/Space and native touch selection provide the complete alternative. Matched/selected/saved/unavailable states include text and pressed/disabled semantics. Unsaved pairs can be cleared; persisted first responses are locked.
- The existing workspace has no drag library installed. Native HTML dragging satisfies this slice without adding dnd-kit or another dependency. The documented dnd-kit direction remains an option if future interactions need it.
- `FILL_IN` renders only the supplied image/mask and explicitly asks for the **whole word/phrase**, matching `answerMode: WHOLE_WORD`. It does not invent partial-letter scoring or hints. `DICTATION` renders audio and a labelled text input, without a transcript or mask. Text is sent unchanged, limited to 255 characters; empty/whitespace answers cannot enable save. Comparison/normalization stays on the server.
- Audio uses explicit named play/replay buttons, no autoplay, pending/error feedback and no client transcript. Approved images passing the media URL policy reserve aspect-ratio space and show loading/failure placeholders. Failed or unsafe media cannot expose a broken image or inject arbitrary markup. Game image labels come from the API and remain neutral to avoid revealing the hidden audio/image mapping; editorial metadata stays in the public preview.

### Saving, submission and recovery

The primary action first saves one batch containing only unanswered server question IDs with `response`, `responseNumber: 1`. The receipt confirms persistence only. The page then reads saved state, locks those first answers and offers a separate Submit action. Only a completed attempt read from the API renders score/review. Ref locks and disabled controls prevent duplicate saves, submits, starts and concurrent abandon actions.

Any uncertain write failure locks further answers until server state is read again. In-page drafts survive that read in React memory; persisted responses take precedence over local drafts. A lost answer receipt therefore resumes the saved questions without sending them twice. Browser reload/navigation restores only persisted data. A rejected write that saved nothing can be retried after reconciliation, using the retained draft. API/network errors use safe messages, never raw server text, learner answers or traces.

Completed reviews show server-provided headwords/meanings, first/final correctness and text-response history; matching responses are labelled as submitted choices rather than displaying opaque IDs. Retry starts a distinct numbered server attempt. The session summary displays the server's frozen initial total and completed activity count; it computes no mastery, percentage, assessed proficiency or replacement retry total. Confirmed completion is required before showing results or advancing.

### Verification boundary and evidence

`pnpm --filter @vocastep/web test:e2e` now runs **29 Chromium browser tests**: 11 existing journeys and 18 Learning tests. Five activity happy paths are separately mocked; responsive full journeys exercise actual Nest controllers/guards/LearningService over HTTP with memory repositories, while catalogue and media are browser fixtures. Error/empty states also use intercepted responses. These are frontend browser tests with mocks/in-memory persistence, **not API-plus-database E2E**. Test-only registration, content, images and a generated PCM tone never enter a product database or production bundle. The harness throws on any Prisma client access.

Coverage includes all five activities and exact answer DTOs, receipt/submit secrecy, duplicate-write prevention, reload/resume, retry and history navigation, initial-score preservation, missing/mismatched CEFR, creation errors, 400/401/403/404/409/422/500/503/offline states, stale attempt recovery, failed writes and lost receipts. Keyboard matching at 768px, native touch at 375px, desktop dragging/audio replay/focus-visible/reduced-motion at 1280px and no horizontal overflow in every activity are checked. Screenshots `test-results/learning-{375,768,1280}.png` were visually inspected; they contain only fixtures and are ignored by Git. This is a basic accessibility check, not a screen-reader certification or exhaustive assistive-technology audit.

Final Prompt 12 verification: **29/29 browser tests**, **27/27 web core tests** (16 existing + 11 Learning), full `pnpm validate` and web/API production builds PASS. After browser tests, validation restores the ordinary production bundle without the process-only test API URL. No install, dependency change, backend contract change, real auth enablement, DB workflow or deployment was required. Real published content/media and production-domain cookie/CORS behavior still need a separately authorized integration check; MySQL 8.4 remains unverified as documented in Prompt 10.


## Admin Content Studio (Prompt 15)

The route group `/admin/content` is a client-interactive Content Studio built on the existing `AuthSession` and typed `fetch` client. It is available in navigation only for an API-verified `ADMIN`; anonymous visitors are redirected to `/login?next=...`, and STUDENT/TEACHER users see a 403 state. This is UX protection only; NestJS `AdminGuard` and the existing trusted-Origin rules remain authoritative.

The Studio uses the documented Admin API contract for topic list/create/edit/publish/unpublish/archive, exact sense association/order/detach, entry/sense editing/archive and media metadata/review. Its media panel supports image/audio selection, configured type/size hints, SHA-256 checksum, direct signed PUT progress, recoverable storage/finalize failures, exact-intent cancellation and safe finalize retry. Managed previews use a short-lived private signed GET; public bytes are available only through the approved API gateway. Upload creates DRAFT and never approves or publishes; source/attribution/license metadata remains visible for human review. Manual external HTTPS metadata remains available where legitimate. Preview accepts HTTPS URLs, plus the exact configured loopback API media gateway only in development, without credentials/query/fragment, shows image/audio fallback states, and approval/rejection always requires an explicit human dialog. Mutations refetch server state; publication readiness, dependency conflicts and validation details remain server-authoritative.

Forms retain drafts after failed writes, warn before dirty navigation, expose field-level errors and preserve keyboard focus through Radix-backed dialogs (adopted in Prompt 16). Browser coverage verifies 375px, 768px and 1280px layouts, keyboard/dialog behavior, loading/empty/network/401/403/404/409/503 states, no automatic media approval, and all supported client routes. Admin tests use synthetic browser responses; they do not verify the current database contents or create database rows.

## Media URL modes (Prompt 23)

The shared `src/lib/media-url.ts` helper keeps external media HTTPS-only. Only development admits HTTP at the exact loopback origin/port and `/api/v1/media-assets/<30-hex-id>` path derived from `NEXT_PUBLIC_API_BASE_URL`; remote HTTP, wrong gateways, credentials, queries and fragments are rejected. Manual external-media authoring still requires HTTPS; signed private upload/preview URLs retain their separate HTTPS policy. Next.js inlines public configuration and `NODE_ENV`: use the existing `pnpm dev:web` for local HTTP gateway media. Production builds remain HTTPS-only even on localhost. No UI tokens/components or upload/review lifecycle were changed.

## 11. Teacher & Classroom UI (Prompt 26B)

The Teacher and Classroom experience implements the frontend interface for the backend foundations introduced in Prompt 26A ([`CLASSROOM_API.md`](./CLASSROOM_API.md)), adhering strictly to the **Friendly EdTech + Modern SaaS Dashboard + Card-based Learning UI** design direction.

### Route Architecture & Shells

- `/teacher` → Redirects authenticated TEACHER to `/teacher/classrooms`.
- `/teacher/classrooms` → Teacher workspace classroom management list (active vs archived tabs, search filter, member counts, CEFR target badges, create classroom dialog).
- `/teacher/classrooms/[id]` → Teacher classroom detail page (classroom hero metadata, join-code management panel, student roster with removal dialog, edit classroom dialog, archive/unarchive dialogs).
- Wrapped inside `TeacherShell`, which enforces client-side `TEACHER` role checks and displays an accessible 403 Forbidden card if accessed by non-teachers (`STUDENT` or unassigned).
- `/classrooms` → Student "My Classrooms" list with active class memberships, teacher info, CEFR shortcuts, and join-by-code dialog.
- `/classrooms/[id]` → Student classroom detail view with learning shortcuts, archived status notices, and teacher metadata.

### Join-Code Security & Lifecycle

- **Ephemeral In-Memory Plaintext Display**: The 32-character hexadecimal plaintext join code (`data.code`) is rendered exclusively from the rotation mutation response in ephemeral React component memory (`newCode` state). It is **NEVER** persisted in `localStorage`, `sessionStorage`, cookies, URL query strings, analytics, or logs.
- **Truthful Server Status Explanation**: Because the server only stores a cryptographic SHA-256 hash, the UI honestly explains that old codes cannot be retrieved on reload or navigation, and provides an accessible "Cấp lại mã mới (Rotate Code)" flow to generate a fresh 7-day code.
- **Clipboard Feedback**: Copy-to-clipboard uses the native Clipboard API with immediate visual confirmation ("Đã sao chép!"), falling back to accessible instructions if clipboard permissions are denied.
- **Join Code Disable**: Teachers can explicitly deactivate join codes, clearing the active hash on the server and updating the status badge to "Chưa bật mã".

### Roster Management & Lifecycle Safety

- **Non-Destructive Reassurance**: Removal of student memberships clearly communicates via dialog that the student is removed from the classroom roster only; their personal learning history, attempt records, and vocabulary proficiency on VocaStep are fully preserved.
- **Archive / Unarchive Workflow**: Archiving deactivates the classroom and revokes its join code while retaining all memberships. Unarchiving restores active status while keeping the join code disabled until explicit rotation. Both actions require confirmation through Radix-backed dialogs.

### Verification Record

- **59/59 Core Unit Tests** (`pnpm --filter @vocastep/web test`) PASS in ~2.2s.
- **101/101 Browser E2E Tests** (`pnpm --filter @vocastep/web test:e2e`) PASS in ~57s, including 13 dedicated mocked browser tests in `classroom-journey.spec.ts`.
- **Zero Lint or Typecheck Errors**: `pnpm --filter @vocastep/web lint` and `pnpm --filter @vocastep/web typecheck` pass with zero warnings/errors.
- **Production Build**: `pnpm --filter @vocastep/web build` succeeds without issues.

## 12. Teacher & Learner Assignment UI (Prompt 28B)

The assignment interface establishes teacher-directed vocabulary learning and learner assigned work flows, integrated strictly against [`docs/ASSIGNMENTS_API.md`](./ASSIGNMENTS_API.md) and [`docs/decisions/0002-assignment-lifecycle-retries-and-results.md`](./decisions/0002-assignment-lifecycle-retries-and-results.md).

### Route Architecture & Shells

- **Teacher Assignment List** (`/teacher/assignments`):
  - Filterable by status (`Tất cả`, `Bản nháp`, `Đã giao`, `Đã lưu trữ`) with accessible `role="tablist"` and `role="tab"`.
  - Secondary classroom filter populated from active teacher classrooms.
  - Debounced search filtering by assignment title.
  - Responsive card grid displaying CEFR badge, topic title, due date, target count, rules summary (`maxRuns`, `passPercent`), and status badges (`DRAFT` amber, `PUBLISHED` emerald, `ARCHIVED` muted, plus red `Hết hạn` tag when overdue).
  - Accessible "Tạo bài tập mới" dialog for draft creation with real topic and classroom roster dependencies.
- **Teacher Assignment Detail & Results** (`/teacher/assignments/[id]`):
  - Configuration cards detailing topic, target CEFR level, future deadline, passing rules, target classrooms, and direct student recipients.
  - Edit draft dialog (`EditAssignmentDialog`) allowing draft refinement before publication.
  - Confirmation modals for lifecycle transitions: "Giao bài tập" (`POST /publish`) explaining immutability consequences, and "Lưu trữ" (`POST /archive`).
  - Student results roster fetching `GET /teacher/assignments/:id/results` with progress state indicators (`AVAILABLE`, `IN_PROGRESS`, `COMPLETED`), runs used, best score percentage, pass/fail status (`ĐẠT` / `CHƯA ĐẠT`), and completion timestamps. Desktop table and mobile card alternative views.
- **Learner Assigned Work List** (`/assignments`):
  - Dedicated student entry point in navigation (`ClipboardList` icon).
  - Status tabs: "Tất cả", "Cần làm" (`AVAILABLE` / `IN_PROGRESS`), and "Đã hoàn thành" (`COMPLETED`).
  - Cards tracking attempt runs (`runsStarted / maxRuns`), score percentage, pass status, and deadline.
  - Direct action buttons: "Bắt đầu làm bài", "Tiếp tục bài làm", "Làm lại bài (Còn lượt)", or "Xem chi tiết kết quả".
- **Learner Assignment Detail** (`/assignments/[id]`):
  - Overview of assignment instructions, target topic, deadline, pass requirement, and personal attempt history.
  - Start/Retry primary CTA invoking `api.startAssignment`.

### Learning Session Runner Integration

- Starting or continuing work calls `POST /api/v1/learner/assignments/:id/start` (with optional `{ retry: true }`).
- Upon success, receives the canonical `LearningSession` view and navigates immediately to `/learning/${session.id}`.
- Reuses the existing 5-activity sequence runner (`AUDIO_TO_WORD` → `WORD_TO_IMAGE` → `AUDIO_TO_IMAGE` → `FILL_IN` → `DICTATION`) without creating unlinked free-study sessions.

### Security, Storage & Quality Guarantees

- **No Unauthorized Client State**: Never fabricates scores, attempt metrics, or publication states client-side. The backend remains the sole authority.
- **Zero Browser Storage Usage**: Strictly complies with repo security rules; no token or sensitive assignment data in browser storage (`localStorage`, `sessionStorage`, `document.cookie`, `indexedDB`).
- **Role-Aware Path Enforcement**: `/assignments` is restricted to `STUDENT`; `/teacher/assignments` is restricted to `TEACHER`. `ADMIN` accounts retain Content Studio and cannot access student/teacher assignment workspaces.
- **Verification Suite**:
  - **70/70 Core Unit Tests** (`assignment-core.spec.ts`) validating contract type guards, API client serialization, and role-based destination resolution.
  - **5/5 Browser Journey Tests** (`assignment-journey.spec.ts`) validating teacher list, draft creation dialog, publish/archive lifecycle, learner assigned work list, and start assignment redirect.
  - **Zero Lint / Typecheck Warnings**: Both `eslint --max-warnings=0` and `tsc --noEmit` pass cleanly.
  - **Production Build**: Turbopack Next.js build succeeds with all 19 app routes rendered.

## 13. Classroom Attendance UI (Prompt 29B)

The Classroom Attendance interface implements the frontend experience for classroom meetings and manual presence marking introduced in Prompt 29A ([`docs/ATTENDANCE_API.md`](./ATTENDANCE_API.md) and [`docs/decisions/0003-manual-classroom-attendance.md`](./decisions/0003-manual-classroom-attendance.md)), adhering strictly to the **Friendly EdTech + Modern SaaS Dashboard + Card-based Learning UI** design direction.

### Route Architecture & Shells

- **Teacher Classroom Detail Attendance Panel** (`/teacher/classrooms/[id]`):
  - Integrates `AttendanceSessionsPanel` directly within the classroom detail workspace.
  - Lists existing classroom sessions with meeting time (`startsAt` formatted in user's local timezone), title, status badge (`OPEN` / `CLOSED`), and contextual action ("Vào điểm danh" or "Xem chi tiết").
  - "Tạo buổi điểm danh" modal dialog (`CreateAttendanceDialog`) validating non-empty trimmed titles (1–160 chars) and strict ISO UTC date-times.
  - Honors backend rule: creation is disabled when classroom is archived.
- **Teacher Attendance Overview Dashboard** (`/teacher/attendance`):
  - Top-level teacher navigation link ("Điểm danh" with `CalendarCheck` icon).
  - Paginated list of all attendance sessions owned by the signed-in teacher across all classrooms.
  - Status filter tabs: "Tất cả", "Đang mở", "Đã đóng" with accessible `role="tablist"` / `role="tab"`.
  - Search filter by title or classroom name.
  - Clean responsive cards linking to the session detail page.
- **Teacher Attendance Taking & Session Console** (`/teacher/attendance/[id]`):
  - Real-time summary statistics cards: `Tổng học viên`, `Chưa điểm danh`, `Có mặt`, `Đi muộn`, `Có phép`, `Vắng mặt`.
  - **Truthful Unmarked State**: Explicitly distinguishes `UNMARKED` (`record === null`) from `ABSENT` (`record.status === 'ABSENT'`). Unmarked learners are never displayed or counted as absent.
  - Interactive status controls: `PRESENT` (emerald), `LATE` (amber), `EXCUSED` (sky), `ABSENT` (rose).
  - In-flight progress indicators and row-level busy locking to prevent duplicate submissions.
  - Expandable/collapsible optional note editor (max 500 characters) saving notes atomically with the status.
  - Read-only enforcement for `CLOSED` sessions: status badges are non-interactive, note is view-only, and unmistakable alert explains the closed state.
  - "Đóng buổi điểm danh" confirmation modal (`CloseAttendanceDialog`) honestly explaining that closure is permanent (read-only) and that unmarked students remain unmarked without implicit absence.
- **Student Attendance History** (`/attendance`):
  - Dedicated student navigation entry ("Điểm danh").
  - Displays paginated records of meetings where attendance was recorded for the authenticated student.
  - Displays classroom name, meeting title, local start time, status badge, teacher's optional note, and record timestamp.
  - Clear empty state when no attendance records have been registered.

### Security, Routing & Verification

- **Role Routing Enforcement**: `/attendance` is restricted to `STUDENT`; `/teacher/attendance` and `/teacher/attendance/*` are restricted to `TEACHER`. Non-permitted roles receive clear 403 Forbidden views.
- **Zero Browser Storage Leakage**: No attendance data or tokens are stored in `localStorage`, `sessionStorage`, cookies, or `indexedDB`.
- **Verification Suite**:
  - **84/84 Web Core Unit Tests** (`attendance-core.spec.ts`) validating contract type guards (`isAttendanceSessionStatus`, `isAttendanceStatus`, `isAttendanceRosterItem`, `isAttendanceSummary`, `isAttendanceDetailView`, etc.), query serialization, and role-based permissions.
  - **12/12 Mocked Browser Journey Tests** (`attendance-journey.spec.ts`) validating teacher creation, attendance marking, close lifecycle, student history view, 403 rejection, and responsive non-overflow layouts at 375px, 768px, and 1280px.
  - **Zero Lint / Typecheck Warnings**: Both `eslint --max-warnings=0` and `tsc --noEmit` pass with 0 errors.
  - **Production Build**: Turbopack Next.js build succeeds with all 22 application routes compiled.

## 14. Teacher Reports UI (Prompt 31B)

The Teacher Reports interface implements read-only analytics and progress tracking across classrooms, assignments, attendance, and learning activity, integrated strictly against [`docs/TEACHER_REPORTS_API.md`](./TEACHER_REPORTS_API.md) and adhering to the **Friendly EdTech + Modern SaaS Dashboard + Card-based Learning UI** design direction.

### Route Architecture & Navigation

- **Reports Workspace** (`/teacher/reports`):
  - Discoverable via primary teacher navigation bar ("Báo cáo" with `BarChart3` icon).
  - URL query parameters preserve view state: `classroomId`, `from`, `to`, `tab`.
  - Accessible directly from classroom detail (`/teacher/classrooms/[id]`) via the "Xem báo cáo" action button.
- **Scope Selector**:
  - Lets teachers choose "Tất cả lớp học (Tổng quan chung)" or select any owned active classroom.
  - When a classroom is selected, tabs appear for granular inspection: "Tổng quan lớp", "Học viên", "Bài tập", "Điểm danh", "Hoạt động học tập".
  - Empty state handles teachers with zero selectable classrooms gracefully.

### Components & Reporting Rules

- **Period Filter** (`PeriodFilter`):
  - Presets for quick selection: "7 ngày qua", "30 ngày qua (mặc định)", "90 ngày qua", "Tùy chỉnh".
  - Custom date inputs (`from` and `to`) with client-side validation ensuring `YYYY-MM-DD` formatting, `from <= to`, and window length `<= 366 days`.
  - Active filter badge and reset action to restore default 30-day window.
  - Clear helper text explaining UTC cohort window semantics and `asOf` query snapshot rules.
- **Summary Cards** (`ReportSummaryCards`):
  - Card-based dashboard displaying metrics directly from `ReportSummaryDto`:
    - **Học viên & Quy mô**: `learnerCount` (active distinct members) and `classroomCount`.
    - **Bài tập được giao**: `recipients`, `completed`, `completionPercent`, `overdue` (current overdue count without qualifying run), and `averageBestPercent`.
    - **Chuyên cần & Điểm danh**: `sessions`, `opportunities`, `attendancePercent`, and breakdown badges: `present` (Có mặt), `late` (Muộn), `absent` (Vắng), `excused` (Có phép), and `unmarked` (Chưa đánh dấu).
    - **Hoạt động luyện tập**: `startedRuns`, `completedRuns`, `scoredRuns`, `totalScore`, `maxScore`, and `accuracyPercent`.
    - **Chế độ tự học (Self-Study)**: Explicitly surfaces `UNAVAILABLE` (`SELF_STUDY_NOT_CLASS_ATTRIBUTABLE`) status and explanatory note rather than fabricating zero values.
- **Learner Progress Table & Detail Dialog** (`StudentReportsTable`, `StudentReportDetailDialog`):
  - Paginated student roster displaying completion, attendance, and vocabulary accuracy per student.
  - Responsive desktop table and mobile card view.
  - "Xem" / "Chi tiết" opens a drill-down modal consuming `GET /classrooms/:classroomId/reports/students/:studentId`.
  - Strict privacy: only student ID and displayName are displayed; no answer keys, emails, auth metadata, or media storage keys are exposed.
- **Assignment Reports Table** (`AssignmentReportsTable`):
  - Displays assignments published in the period with publication date, due date, status (`PUBLISHED` / `ARCHIVED`), completion rate, overdue count, and average best score.
- **Attendance Reports Table** (`AttendanceReportsTable`):
  - Displays classroom meetings with status (`OPEN` / `CLOSED`), start time, attendance percentage, and distinct unmarked counts.
- **Learning Breakdown Table** (`LearningReportsTable`):
  - Displays attempts grouped by topic, target CEFR level, and activity type (`AUDIO_TO_WORD`, `WORD_TO_IMAGE`, `AUDIO_TO_IMAGE`, `FILL_IN`, `DICTATION`).
  - Filterable by CEFR level (`PRE_A1` through `C2`).
- **Export & Contract Boundaries**:
  - Transparent notification badge indicating server-side CSV export is not yet supported in the API contract (no fake export button).
  - Ordering is preserved from the server without unsupported client-side sorting.

### Verification & Quality Suite

- **98/98 Web Core Tests** (`pnpm --filter @vocastep/web test`) PASS, including 15 contract validation, query serialization, and role routing tests in `reports-core.spec.ts`.
- **4/4 Mocked Browser Journey Tests** (`reports-journey.spec.ts`) PASS in ~9s, verifying:
  - Teacher overview metrics, tab navigation, student detail modal drilldown, and period preset changes.
  - Navigation from classroom detail page with query parameters.
  - 403 Forbidden messaging explaining permissions without mentioning `WEB_ORIGIN`.
  - Responsive layouts and zero horizontal page overflow across 375px, 768px, and 1280px viewports.
- **Zero Lint or Typecheck Errors**: `eslint --max-warnings=0` and `next typegen && tsc --noEmit` pass with 0 errors.
- **Production Build**: `pnpm --filter @vocastep/web build` succeeds with 23 routes compiled.

## 15. Admin Content Studio UX Usability & Smart Forms (Prompt 34)

The Admin Content Studio interface provides an editorial environment for topic, vocabulary, and media curation that does not require internal system knowledge:

### Architecture & Error Translation
- **Typed Error Translator** (`apps/web/src/features/admin/admin-errors.ts`):
  - Converts raw NestJS validation envelopes (`minimumFiveSenses`, `mediaRequired`, `unpublishRequired`, etc.) into natural Vietnamese explanations with the 5-level UX hierarchy.
  - Resolves vocabulary headwords and meaning translations for affected indices (e.g., `Từ vựng "Apple" (quả táo) chưa có hình ảnh minh họa đã được duyệt (APPROVED)`).
  - Keeps machine error codes, field paths, and support request IDs accessible in a secondary debug area without polluting user copy.
  - Correctly categorizes 401, 403, 404, 409, 503, and network failures without misleading CORS/WEB_ORIGIN diagnostics.

### Smart Forms & Pre-Submission Validation
- **Topic Publication Readiness Checklist** (`TopicPublicationChecklist` in `admin-studio.tsx`):
  - Displays live quality gates directly on topic pages before publication attempts:
    - Basic topic information (title, slug, description, CEFR).
    - Minimum 5 vocabulary senses count.
    - CEFR alignment across all associated senses.
    - 100% approved image assets on linked senses.
    - 100% approved pronunciation audio assets on parent entries.
- **Smart Slug Automation**:
  - Automatically derives clean lowercase ASCII slugs from Vietnamese titles via `generateSlug()`.
  - Preserves user custom slug edits; provides a dedicated `Tự động tạo slug` button to re-sync when desired.
- **Accessible Focus Management**:
  - Client and server validation errors mark invalid controls with `aria-invalid="true"` and `aria-describedby`.
  - Submitting invalid inputs moves keyboard focus and smoothly scrolls to the first invalid field.
  - Form drafts are never wiped after failed operations.

### Verification Suite
- **105/105 Core Unit Tests** (`admin-ux-core.spec.ts`) verifying slug generation, publication readiness checklist computation, and actionable error translations.
- **44/44 Playwright Browser Tests** covering:
  - `admin-ux-journey.spec.ts` (7/7): Live checklist, slug automation, actionable error translation, focus management, 375px/768px/1280px responsive reflow.
  - `admin-workflows.spec.ts` (18/18): Topic/entry/media lifecycles, association reordering, 401/403/404 error recovery.
  - `admin-journey.spec.ts` (8/8): Catalogue overview, filters, CRUD routes.
  - `media-upload-journey.spec.ts` (11/11): Direct S3 uploads, preview, finalize, and review.
