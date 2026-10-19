# Admin UX Usability, Smart Forms & Actionable Validation Audit (Prompt 34)

## 1. Executive Summary

- **Scope:** Frontend-only overhaul of the VocaStep Content Studio Admin experience (`apps/web/src/features/admin/...`), shared controls, and end-to-end verification.
- **Visual Direction:** Preserved Friendly EdTech + Modern SaaS Dashboard + Card-based Learning UI (Tailwind CSS, shadcn/ui, Radix primitives, Lucide React).
- **Core Objective Achieved:** A content editor no longer needs internal system knowledge to create topics, associate vocabulary, manage media, or publish content. Error messages follow a 5-level actionable hierarchy in natural Vietnamese, publishing prerequisites are visible before submission via a live checklist, slugs and sort orders are safely automated, and form inputs are preserved across failed operations.
- **Boundaries Respected:** Zero modifications to NestJS backend, Prisma schema, migrations, seed scripts, `.env` files, credentials, or client-side authorization bypasses.

---

## 2. Routes and Forms Inspected

The following existing Admin routes and forms were audited in the active repository:

| Route | Form / Workspace | Inspection Findings & Purpose |
|---|---|---|
| `/admin/content` | Content Studio Overview & Topic Catalog | Root overview with filter bar (search, CEFR level, content status) and paginated topic table. Actions: Create topic, Edit topic, Quick status inspection. |
| `/admin/content/topics/new` | Topic Creation Form (`EditorForm`) | Topic information form: `title`, `slug`, `description`, `cefrLevel`, `displayOrder`. Required fields previously lacked inline guidance and slug generation was completely manual. |
| `/admin/content/topics/[id]` | Topic Editor & Vocabulary Workspace | Topic editor containing basic info form, publication actions, vocabulary association reordering table, and sense search/linking form. Previously gave raw validation errors on publish. |
| `/admin/content/entries` | Vocabulary Entries Catalog | Paginated directory of vocabulary headwords with CEFR and status filters. |
| `/admin/content/entries/new` | Entry Creation Form | Headword and pronunciation audio metadata form (`headword`, `ipa`, `pronunciationAudioId`). |
| `/admin/content/entries/[id]` | Entry Editor & Sense Manager | Headword editing plus child senses table and modal sense editor (`definitionEn`, `meaningVi`, `cefrLevel`, `partOfSpeech`, `imageMediaId`). |
| `/admin/content/media` | Media Asset Studio | Media asset directory, filter toolbar, direct upload dialog, and audio/image review action cards. |

*(Note: Classroom, assignment, attendance, and reporting interfaces are teacher/student workspaces governed under `/teacher/*` and were verified not to be mixed into Admin Content Studio).*

---

## 3. Issues Found & Severity Matrix

| Severity | Issue Description | User Impact | Resolution |
|---|---|---|---|
| **HIGH** | Machine error envelopes (`VALIDATION_ERROR`, raw field paths like `vocabulary.0.image`, codes like `minimumFiveSenses`) were exposed verbatim to editors. | Content editors could not tell which word lacked media or what specific criteria blocked publication. | Implemented typed translator `translateAdminError` in `admin-errors.ts` translating server envelopes into natural Vietnamese summaries, bulleted item lists, and numbered next steps. |
| **HIGH** | Publication rules were completely invisible until the user clicked "Xuất bản chủ đề" and received a server rejection. | Editors experienced frustrating trial-and-error publishing workflows. | Built `TopicPublicationChecklist` widget displaying 5 live quality gates with badges and current vs target metrics directly in `TopicEditor`. |
| **MEDIUM** | Manual slug entry was required for every topic, risking diacritic and formatting errors. | Editors had to manually transliterate Vietnamese titles into ASCII kebab-case. | Implemented `generateSlug(text)` with automatic diacritic stripping; pre-fills slug on title input while preserving manual overrides and providing a 1-click re-sync button. |
| **MEDIUM** | Missing field helper texts, required indicators, and placeholders across metadata fields. | Editors were unsure of field formats (e.g., license types, pronunciation audio locales like `en-US`, accent tags). | Enhanced `topicFields`, `entryFields`, `senseFields`, and `mediaFields` with clear Vietnamese helper text, required markers (`*`), and realistic placeholders. |
| **MEDIUM** | Form errors on submit did not manage focus or maintain keyboard accessibility. | Screen reader and keyboard users were not redirected to invalid fields upon submission failure. | Enhanced `EditorForm` to focus and smoothly scroll to the first invalid field, marking inputs accessibly with `aria-invalid` and `aria-describedby`. |
| **LOW** | Associating a new sense to a topic required manually guessing the next `displayOrder`. | Extra cognitive load and risk of duplicate sequence orders. | Auto-derived `nextOrder` in `TopicVocabulary` as `(maxOrder ?? 0) + 1`. |
| **LOW** | Inconsistent HTTP 403 / 401 messaging in Admin views. | Permission denials were at risk of being conflated with generic connection or CORS errors. | Explicitly distinguished 401 (session expired), 403 (unauthorized admin role), 404 (content missing), and network timeouts without showing misleading `WEB_ORIGIN` text. |

---

## 4. Key Improvements Implemented

### A. Actionable Error Hierarchy (5-Level Architecture)
`apps/web/src/features/admin/admin-errors.ts` defines `translateAdminError(error, context)` producing structured `FormattedAdminError`:
1. **Title:** Short, human summary (`Chủ đề chưa thể xuất bản`, `403 — Không có quyền thực hiện`, `Thông tin chưa hợp lệ`).
2. **Plain-Language Summary:** Explanation of current condition (`Bạn cần hoàn tất một vài mục trước khi xuất bản:`).
3. **Bulleted Reasons:** Specific affected items with resolved vocabulary words and senses when available in context (e.g., `Từ vựng "Apple" (quả táo) chưa có hình ảnh minh họa đã được duyệt (APPROVED).`).
4. **Numbered Next Actions:** Concrete steps the editor can take immediately (e.g., `1. Mở danh mục nghĩa bên dưới và liên kết thêm từ vựng cho đủ 5 mục.`, `2. Gắn tệp hình ảnh đã được duyệt vào từng nghĩa từ vựng.`).
5. **Technical & Support Reference:** Subdued copyable debug block with status code, machine error code, field paths, and sanitized `requestId` (preserving test assertions while keeping user copy clean).

### B. Pre-Submission Publication Readiness Checklist
`TopicPublicationChecklist` evaluates the topic state against the authoritative backend publishing policy:
- **Thông tin chủ đề cơ bản:** Validates non-empty title, lowercase kebab slug, description, and CEFR level.
- **Số lượng nghĩa từ vựng:** Tracks count of distinct associated senses (`X/5 nghĩa`).
- **Đồng nhất cấp độ CEFR:** Verifies that all associated senses match the topic's CEFR level, warning if senses deviate.
- **Hình ảnh minh họa đã duyệt:** Verifies that 100% of associated senses have approved (`status === 'APPROVED'`) image assets.
- **Âm thanh phát âm đã duyệt:** Verifies that 100% of parent entries have approved (`status === 'APPROVED'`) pronunciation audio assets.
- **Readiness Badge:** Clearly displays "Đủ điều kiện xuất bản" or "Chưa đủ điều kiện (X/5 mục đạt)".

### C. Smart Forms & Predictable Automation
- **Smart Slug Automation:** Typing a topic title generates a URL-safe ASCII slug automatically (`Gia đình & Mái ấm` → `gia-dinh-mai-am`). If the editor manually edits the slug, auto-sync pauses to respect their custom intent. A `Tự động tạo slug` button is provided to re-synchronize at any time.
- **Safe Next Sort Order:** Automatically calculates the next integer for topic-sense associations.
- **Context-Inherited CEFR:** Pre-populates the topic's target CEFR level when adding a new sense.
- **Draft Preservation:** On any validation or server error, form inputs are strictly preserved; forms are never cleared.
- **No Fabricated Data:** The frontend never auto-approves media assets, never auto-publishes topics, and never invents phonetic transcriptions or copyright licenses.

---

## 5. Error Code & Validation Path Mappings

| HTTP Status | Error Code / Path | Original Machine Detail | Translated Vietnamese User Experience | Source Contract |
|---|---|---|---|---|
| `400` / `422` | `minimumFiveSenses` / `vocabulary` | `Attach at least five distinct vocabulary senses before publishing.` | **Chủ đề chưa thể xuất bản**<br>Lý do: Thêm ít nhất 5 mục từ vựng có nghĩa riêng biệt. Hiện tại: X/5.<br>Hành động: Mở danh mục nghĩa bên dưới và liên kết thêm từ vựng cho đủ 5 mục. | `ADMIN_CONTENT_API.md` (TopicsController publish) |
| `400` / `422` | `mediaRequired` / `vocabulary.*.image` | `Attach a usable approved image asset.` | **Chủ đề chưa thể xuất bản**<br>Lý do: [Từ vựng "{word}" ({meaning})] chưa có hình ảnh minh họa đã được duyệt (APPROVED).<br>Hành động: Gắn tệp hình ảnh đã được duyệt vào từng nghĩa từ vựng. | `ADMIN_CONTENT_API.md` (Publish validation) |
| `400` / `422` | `mediaRequired` / `vocabulary.*.audio` | `Attach a usable approved audio asset.` | **Chủ đề chưa thể xuất bản**<br>Lý do: [Từ vựng "{word}"] chưa có âm thanh phát âm đã được duyệt (APPROVED).<br>Hành động: Gắn tệp âm thanh phát âm đã được duyệt vào từ vựng tương ứng. | `ADMIN_CONTENT_API.md` (Publish validation) |
| `409` | `unpublishRequired` / `topic` | `Must unpublish dependent topics before archiving/editing.` | **Xung đột trạng thái nội dung**<br>Lý do: Không thể sửa đổi vì nội dung đang được sử dụng trong các chủ đề đã xuất bản.<br>Hành động: Vào danh sách chủ đề, tìm các chủ đề liên quan và nhấn "Gỡ xuất bản" trước. | `ADMIN_CONTENT_API.md` (Topic/Entry mutations) |
| `400` / `422` | `matches` / `slug` | `Slug must contain only lowercase alphanumeric and dashes.` | **Thông tin chưa hợp lệ**<br>Inline error: Slug chỉ được chứa chữ thường (a-z), chữ số (0-9) và dấu gạch nối đơn (-). | `admin-controls.tsx` / backend regex |
| `409` | `TOPIC_CONFLICT` / `unique` / `slug` | `Topic slug already in use.` | **Thông tin chưa hợp lệ**<br>Inline error: Slug này đã được sử dụng bởi một chủ đề khác. Vui lòng chọn slug khác. | NestJS TopicsService |
| `401` | `UNAUTHORIZED` | `Unauthorized` | **Phiên đăng nhập đã hết hạn**<br>Phiên làm việc quản trị của bạn không còn hiệu lực. Đăng nhập lại để tiếp tục. | Auth guard |
| `403` | `FORBIDDEN` | `Forbidden resource` | **403 — Không có quyền thực hiện**<br>Tài khoản của bạn không có quyền thực hiện thao tác quản trị này. Yêu cầu quyền ADMIN. | Roles guard |
| `404` | `NOT_FOUND` | `Topic/media not found` | **404 — Không tìm thấy nội dung**<br>Chủ đề, từ vựng hoặc tệp media không tồn tại hoặc đã bị thay đổi mã định danh. | API controller |
| `503` | `STORAGE_NOT_CONFIGURED` | `Storage service unavailable` | **Dịch vụ chưa sẵn sàng**<br>Hệ thống máy chủ hoặc dịch vụ lưu trữ media đang trong quá trình khởi động hoặc bảo trì. | `MEDIA_STORAGE.md` |
| `0` | Network Error | `Failed to fetch` | **Không thể kết nối máy chủ**<br>Kết nối mạng bị gián đoạn hoặc máy chủ API chưa phản hồi yêu cầu. | Fetch client |

---

## 6. Fields Automated & Derivation Safety

| Field | Form | Derivation Source | Safety Justification & Override Capability |
|---|---|---|---|
| `slug` | `TopicEditor` (`/topics/new`) | `title` input value via `generateSlug()` | Pure mathematical transliteration (removes Vietnamese tone marks, converts punctuation to hyphens, lowercase). Editor can freely type a custom slug; automation pauses immediately upon manual input. |
| `displayOrder` | `TopicVocabulary` | `Math.max(...currentOrders) + 1` | Eliminates sequential index guessing when adding new words. Stays editable as a regular number input. |
| `cefrLevel` | `EntrySenseModal` (when adding sense to topic) | Current `topic.cefrLevel` | Avoids accidental CEFR mismatch across topic-sense links. Fully selectable via standard dropdown. |
| `mimeType` & `type` | `MediaUpload` | Uploaded `File.type` verified client-side | Inferred from actual file headers; validated against strict image/audio MIME white list before requesting upload intent. |

---

## 7. Remaining Backend Blockers

**No backend blockers exist.** All requested usability improvements, smart form automations, publication readiness validations, and actionable error translations have been implemented strictly on the frontend using existing backend contracts.

---

## 8. Verification Commands & Results

All verification suites were run directly on the repository:

| Command | Suite | Result | Details |
|---|---|---|---|
| `pnpm --filter @vocastep/web lint` | ESLint (max-warnings: 0) | **PASS** | 0 errors, 0 warnings across entire web application. |
| `pnpm --filter @vocastep/web typecheck` | Next.js Typegen & TypeScript (`tsc --noEmit`) | **PASS** | Strict TypeScript check passed with 0 type errors. |
| `pnpm --filter @vocastep/web test` | Core Unit Tests (`admin-ux-core.spec.ts` + all core specs) | **PASS** | **105/105 passed** (100% success). |
| `playwright test test/admin-ux-journey.spec.ts --project=browser` | Admin UX Usability Journey | **PASS** | **7/7 passed** (Readiness checklist, slug generation, actionable errors, field focus, responsive 375px/768px/1280px). |
| `playwright test test/admin-workflows.spec.ts --project=browser` | Admin Workflows Regression Suite | **PASS** | **18/18 passed** (Full topic/entry/media lifecycle, 401/403/404 recovery). |
| `playwright test test/admin-journey.spec.ts --project=browser` | Admin Journey Base Suite | **PASS** | **8/8 passed** (Catalogue, filters, permissions, CRUD routes). |
| `playwright test test/media-upload-journey.spec.ts --project=browser` | Media Upload Journey Suite | **PASS** | **11/11 passed** (Direct S3 upload, preview, intent cancellation, finalize). |
| `git diff --check` | Git Whitespace & Syntax Check | **PASS** | Clean diff with zero whitespace or conflict markers. |

**Total Playwright Browser Tests Executed for Admin Domain:** **44 / 44 tests PASSED.**
