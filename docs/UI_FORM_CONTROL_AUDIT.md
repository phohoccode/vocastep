# UI Form-Control Consistency Audit and Fix Report

## 1. Executive Summary

This report documents the UI Form-Control Consistency Audit and Fix conducted across the VocaStep frontend (`apps/web`). The audit investigated dimensional mismatches, visual alignment, and state inconsistencies across all interactive form controls (`Input`, `Select`/`NativeSelect`, date/number fields, `Textarea`, action `Button`s, dialog footers, and filters).

The concrete anchor issue highlighted in the Create Assignment dialog—where single-line controls across the same row had discordant heights ranging from 36px to 50px—has been resolved. A single, shared sizing scale (`sm`: 36px, `default`: 44px, `lg`: 48px) has been codified in shared shadcn/ui primitives (`input.tsx`, `native-select.tsx`, `button.tsx`) and verified via real browser bounding-box measurements (`getBoundingClientRect()`).

---

## 2. Routes & Forms Audited

| Route / Area | Form / Dialog / View | Audited Controls | Size Scale Applied | Status |
|---|---|---|---|---|
| `/login` | Authentication Login Form | Email input, password input, show/hide password toggle, submit button | `default` (44px) | Audited & Verified |
| `/register` | Authentication Register Form | Full name input, email input, password input, role selector, submit button | `default` (44px) | Audited & Verified |
| `/levels` | CEFR Onboarding Selection | Target CEFR level cards (`PRE_A1`–`C2`), radio fieldset | Domain radio cards | Audited & Verified |
| `/topics` | Vocabulary Catalog & Filters | Search bar, level filter chips, topic card links | `default` (44px) / `sm` chips | Audited & Verified |
| `/topics/[slug]` | Vocabulary Preview | Back link, start learning action button | `default` (44px) | Audited & Verified |
| `/learning/[sessionId]` | 5 Activity Canvases | Dictation input, multiple-choice audio/word/image options, audio replay, submit & next buttons | `default` (44px) / activity canvas | Audited & Verified |
| `/classrooms` | Student Classrooms List & Join Dialog | Join Classroom modal: 32-character hex join code input, cancel button, submit button | `default` (44px) | Audited & Verified |
| `/assignments` & `/[id]` | Student Assignments List & Detail | Assignment status cards, start/retry assignment buttons | `default` (44px) | Audited & Verified |
| `/attendance` | Student Attendance View | Attendance session summary cards | Read-only | Audited & Verified |
| `/teacher/classrooms` | Teacher Classrooms & Create Dialog | Search bar (`sm`), Create Classroom dialog (name input, level select, desc textarea, cancel/submit buttons) | `sm` (36px) / `default` (44px) | Audited & Verified |
| `/teacher/classrooms/[id]` | Classroom Detail & Member Management | Join code toggle/rotate buttons, student roster actions | `sm` (36px) / `default` (44px) | Audited & Verified |
| `/teacher/assignments` | Teacher Assignments & Create Dialog | Search bar (`sm`), classroom filter (`sm`), Create Assignment dialog (title, topic, CEFR info, textarea, due date, max runs, pass percent, cancel/submit buttons) | `sm` (36px) / `default` (44px) | Audited & Verified |
| `/teacher/assignments/[id]` | Assignment Detail & Edit Dialog | Student search bar (`sm`), publish button, Edit Assignment dialog | `sm` (36px) / `default` (44px) | Audited & Verified |
| `/teacher/attendance` | Attendance Meetings List | Search bar (`sm`), meeting date links | `sm` (36px) | Audited & Verified |
| `/teacher/attendance/[id]` | Attendance Session Marking | Student note inputs (`sm`), status toggle buttons, save button | `sm` (36px) / `default` (44px) | Audited & Verified |
| `/teacher/reports` | Teacher Reports Dashboard | Scope selector (`sm`), period filter date inputs (`sm`), apply button (`sm`) | `sm` (36px) | Audited & Verified |
| `/admin/content/topics/new` | Admin Content Studio Topic Form | Title input, slug input, CEFR level select, description textarea, save draft button | `default` (44px) | Audited & Verified |
| `/admin/content/topics/[slug]` | Admin Topic Edit & Vocabulary Studio | Sense entries, definition inputs, example inputs, media metadata fields, archive/publish dialogs | `default` (44px) | Audited & Verified |

*Note on Inaccessible Routes:* There were no unvisited or inaccessible routes; all authenticated states (Student, Teacher, Admin) were mocked and verified using the established Playwright test harnesses.

---

## 3. Shared Components Inspected and Standardized

1. **`Input` (`apps/web/src/components/ui/input.tsx`)**:
   - Added standard `cva` variants (`size: 'default' | 'sm' | 'lg'`).
   - `default`: `h-11 min-h-11 px-3.5 py-2 text-sm leading-normal` (outer height: **44px**).
   - `sm`: `h-9 min-h-9 px-3 py-1 text-xs leading-normal rounded-[min(var(--radius-md),10px)]` (outer height: **36px**).
   - `lg`: `h-12 min-h-12 px-4 py-2.5 text-base leading-normal` (outer height: **48px**).
   - Maintained native radio pass-through for CEFR level fieldsets.

2. **`NativeSelect` (`apps/web/src/components/ui/native-select.tsx`)**:
   - Replaced fixed ad-hoc height with `cva` variants matching the `Input` height scale.
   - `default`: `h-11 min-h-11 px-3.5 py-2 text-sm leading-normal` (outer height: **44px**).
   - `sm`: `h-9 min-h-9 px-3 py-1 text-xs leading-normal rounded-[min(var(--radius-md),10px)]` (outer height: **36px**).
   - Forwarded `className` directly to the `<select>` element while `wrapperClassName` controls container wrapping.
   - Standardized Lucide `ChevronDown` icon sizing and placement (`right-2.5 size-4` for default; `right-2 size-3.5` for sm).

3. **`Button` (`apps/web/src/components/ui/button.tsx`)**:
   - Updated `buttonVariants` to strictly match the shared scale:
     - `default`: `h-11 min-h-11 px-5 py-2 text-sm leading-normal` (outer height: **44px**, previously computed to 46px).
     - `sm`: `h-9 min-h-9 px-3 py-1.5 text-xs` (outer height: **36px**, previously computed to 44px).
     - `lg`: `h-12 min-h-12 px-6 py-2.5 text-base font-semibold` (outer height: **48px**).
     - `icon`: `size-11 min-h-11 min-w-11` (square **44px**).
     - `icon-sm`: `size-9 min-h-9 min-w-9` (square **36px**, previously computed to 44px).
     - `icon-lg`: `size-12 min-h-12 min-w-12` (square **48px**).

4. **Dialogs & Pages Updated to Use Shared Primitives**:
   - `CreateAssignmentDialog` & `EditAssignmentDialog`:
     - Replaced raw unstyled `<select>` elements with `<NativeSelect>`.
     - Standardized the CEFR info widget from `h-9` (36px) to `h-11 min-h-11 rounded-control px-3.5` (44px) so that it precisely matches its sibling topic selector.
     - Cleaned up mismatched `text-xs` font size on due date input.
   - `TeacherAssignmentsPage`: Updated search input and classroom filter to `size="sm"` (36px).
   - `TeacherAttendanceOverviewPage`: Updated search input to `size="sm"` (36px).
   - `TeacherAttendanceSessionPage`: Updated note draft input to `size="sm"` (36px).
   - `TeacherAssignmentDetailPage`: Updated student search to `size="sm"` (36px).
   - `TeacherClassroomsPage`: Updated search input to `size="sm"` (36px).
   - `PeriodFilter`: Updated custom date inputs and apply button to `size="sm"` (36px).
   - `TeacherReportsPage`: Updated scope select to `NativeSelect size="sm"` (36px).

---

## 4. Measured Heights: Before vs. After

All measurements were taken in Chromium via Playwright's `getBoundingClientRect()` with standard DPI:

### Create Assignment Dialog (Target Problem Case)

| Field / Control | Type / Element | Height Before | Height After | Status / Variance |
|---|---|---|---|---|
| Assignment Title (`#assignment-title`) | `<Input>` | **50px** | **44px** | EXACT MATCH (44px) |
| Topic Selector (`#assignment-topic`) | `<NativeSelect>` | **38px** | **44px** | EXACT MATCH (44px) |
| CEFR Information Control | `<div>` (read-only widget) | **36px** | **44px** | EXACT MATCH (44px) |
| Assignment Due Date (`#assignment-due-at`) | `<Input type="datetime-local">` | **50px** | **44px** | EXACT MATCH (44px) |
| Max Runs Selector (`#assignment-max-runs`) | `<NativeSelect>` | **38px** | **44px** | EXACT MATCH (44px) |
| Pass Percent (`#assignment-pass-percent`) | `<Input type="number">` | **50px** | **44px** | EXACT MATCH (44px) |
| Dialog Footer Cancel Button | `<Button variant="outline">` | **46px** | **44px** | EXACT MATCH (44px) |
| Dialog Footer Submit Button | `<Button variant="default">` | **46px** | **44px** | EXACT MATCH (44px) |
| Assignment Instructions | `<Textarea>` | **66px** | **66px** | Intentional multiline exception (min-h-16) |

### Teacher Assignments Page Toolbar & Filter Row

| Field / Control | Type / Element | Height Before | Height After | Status / Variance |
|---|---|---|---|---|
| Search Input (`placeholder*="Tìm theo tiêu đề"`) | `<Input size="sm">` | **50px** | **36px** | EXACT MATCH (36px) |
| Classroom Filter Select | `<NativeSelect size="sm">` | **38px** | **36px** | EXACT MATCH (36px) |

### Auth Login Form

| Field / Control | Type / Element | Height Before | Height After | Status / Variance |
|---|---|---|---|---|
| Email Input (`#email`) | `<Input>` | **50px** | **44px** | EXACT MATCH (44px) |
| Password Input (`#password`) | `<Input type="password">` | **50px** | **44px** | EXACT MATCH (44px) |
| Submit Button (`button[type="submit"]`) | `<Button>` | **50px** | **44px** | EXACT MATCH (44px) |

### Create Classroom Dialog

| Field / Control | Type / Element | Height Before | Height After | Status / Variance |
|---|---|---|---|---|
| Classroom Name (`#classroom-name`) | `<Input>` | **50px** | **44px** | EXACT MATCH (44px) |
| Classroom Level (`#classroom-level`) | `<NativeSelect>` | **38px** | **44px** | EXACT MATCH (44px) |
| Cancel Button | `<Button variant="outline">` | **46px** | **44px** | EXACT MATCH (44px) |
| Submit Button | `<Button>` | **46px** | **44px** | EXACT MATCH (44px) |
| Classroom Description | `<Textarea>` | **66px** | **66px** | Intentional multiline exception |

### Student Join Classroom Dialog

| Field / Control | Type / Element | Height Before | Height After | Status / Variance |
|---|---|---|---|---|
| Join Code Input (`#join-code-input`) | `<Input>` | **50px** | **44px** | EXACT MATCH (44px) |
| Cancel Button | `<Button variant="outline">` | **46px** | **44px** | EXACT MATCH (44px) |
| Submit Button | `<Button>` | **46px** | **44px** | EXACT MATCH (44px) |

### Admin Content Studio Topic Form

| Field / Control | Type / Element | Height Before | Height After | Status / Variance |
|---|---|---|---|---|
| Topic Title (`input[name="title"]`) | `<Input>` | **50px** | **44px** | EXACT MATCH (44px) |
| Topic Slug (`input[name="slug"]`) | `<Input>` | **50px** | **44px** | EXACT MATCH (44px) |
| CEFR Level (`select[name="cefrLevel"]`) | `<NativeSelect>` | **38px** | **44px** | EXACT MATCH (44px) |
| Save Draft Button | `<Button>` | **46px** | **44px** | EXACT MATCH (44px) |
| Description Textarea | `<Textarea>` | **64px** | **64px** | Intentional multiline exception |

---

## 5. Intentional Exceptions and Rationale

1. **`Textarea` (Multiline Exception):**
   - **Rationale:** Textareas provide multiline guidance, notes, or descriptions. Constraining them to 44px would destroy usability and prevent multiline drafting. Textareas intentionally maintain `min-h-16` (60–80px) and vertical resizing.
2. **Icon-only Buttons:**
   - **Rationale:** Icon-only action buttons (such as dialog close buttons, password reveal toggles, or icon toolbars) use deliberate square targets (`size-11 min-h-11 min-w-11` for 44px; `size-9 min-h-9 min-w-9` for 36px) rather than rectangular text-button dimensions. Every icon-only button contains an accessible label (`aria-label` or `.sr-only`).
3. **CEFR Read-Only Informational Widget:**
   - **Rationale:** In the Create and Edit Assignment dialogs, the CEFR display is a read-only badge indicating the selected topic's target level. While visually distinct (subtle background, graduation-cap icon, non-interactive cursor), its container dimensions have been explicitly aligned to `h-11 min-h-11 rounded-control px-3.5` (44px) to guarantee seamless row alignment with the neighboring topic selector.
4. **Radios and Checkboxes:**
   - **Rationale:** Native radios within CEFR target level cards maintain standard platform touch and keyboard targets with transparent backgrounds.

---

## 6. Verification and Test Results

All tests were executed against the production build of `@vocastep/web`:

| Command | Target | Result | Notes |
|---|---|---|---|
| `pnpm --filter @vocastep/web lint` | ESLint | **PASS** | 0 errors, 0 warnings |
| `pnpm --filter @vocastep/web typecheck` | Next typegen & tsc | **PASS** | Clean compilation |
| `pnpm --filter @vocastep/web test` | Unit/core test suite | **PASS** | 98/98 tests passed |
| `pnpm --filter @vocastep/web exec playwright test test/form-control-measure-journey.spec.ts --project=browser` | Automated geometric & responsive checks | **PASS** | 7/7 tests passed (all 44px and 36px assertions verified; no horizontal overflow at 375px, 768px, 1280px) |
| `pnpm --filter @vocastep/web exec playwright test test/assignment-journey.spec.ts --project=browser` | Teacher & Student Assignment Journeys | **PASS** | 5/5 tests passed |
| `pnpm --filter @vocastep/web exec playwright test test/ui-system-journey.spec.ts --project=browser` | UI System Multi-viewport Journeys | **PASS** | 3/3 tests passed (375px, 768px, 1280px) |
| `pnpm format:check` | Prettier code style check | **PASS** | All matched files use Prettier style |
| `git diff --check` | Whitespace & EOF check | **PASS** | Clean diff |

---

## 7. Scope Boundary Compliance Confirmation

- **Backend / Database / API Contracts:** No files under `apps/api/`, Prisma schema, database migrations, or server routes were modified.
- **Environment & Deployment:** No `.env`, secrets, or deployment configurations were modified.
- **Dependencies:** No new packages or lockfile modifications were introduced.
- **Git Stage / Commit:** Working tree preserved without staging or committing.

---

## 8. Remaining Known Issues

None. All form controls across forms, dialogs, and toolbars conform strictly to the documented sizing and alignment contract.
