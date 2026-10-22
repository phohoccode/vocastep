# Báo Cáo Nghiệm Thu UI/UX & Browser E2E Admin Batch Workflows — Giai Đoạn 6 (Gemini)

**Ngày thực hiện:** 22/10/2026  
**Agent:** Gemini (Frontend & Browser Specialist)  
**Repository:** `E:\Project\VocaStep`  
**Chế độ:** AUDIT ONLY (Không chỉnh sửa source, không thêm component, không sửa API client/backend, không thay đổi cấu hình)  
**Tiến trình song song:** Prompt 06C-A (Codex — Backend NestJS/Prisma/Database Audit)  
**Tệp bàn giao duy nhất:** [STAGE6_06C_B_GEMINI_UI_BROWSER_ACCEPTANCE_AUDIT.md](file:///e:/Project/VocaStep/docs/STAGE6_06C_B_GEMINI_UI_BROWSER_ACCEPTANCE_AUDIT.md)  
**Kết luận sơ bộ Frontend:** **NO-GO (PHÁT HIỆN LỖI P0 CONTRACT MISMATCH VÀ THIẾU BẰNG CHỨNG BROWSER REAL TRÊN DỮ LIỆU THẬT)**

---

## 1. Thông Tin Môi Trường & Snapshot Mã Nguồn

| Thông số | Giá trị ghi nhận thực tế | Ghi chú an toàn |
| :--- | :--- | :--- |
| **Git Branch** | `main` | Khớp nhánh chính của kho lưu trữ |
| **Commit HEAD** | `ee8ffd8bd912530d69cbe7916fd554a5d2794dc4` | Commit: *"feat: Add Stage 6 implementation reports for backend and frontend workflows"* |
| **Trạng thái Git** | `nothing to commit, working tree clean` | Không có file dirty trước khi audit |
| **Thời điểm Audit** | `2026-10-22T19:26:00+07:00` | Giờ địa phương |
| **URL Frontend Web** | `http://localhost:3000` | Next.js 16.4.2 dev server đang chạy (PID 34060) |
| **URL Backend API** | `http://localhost:3001/api/v1` | Cổng 3001 hiện **chưa mở** (NestJS server chưa được chạy ở chế độ live listener) |
| **Cơ sở dữ liệu** | `127.0.0.1:3306` (MariaDB 10.4.32) | Đang lắng nghe trên cổng 3306; cơ chế DB test được cô lập an toàn |
| **Tài liệu đối chiếu** | [STAGE6_BATCH_API_CONTRACT.md](file:///e:/Project/VocaStep/docs/STAGE6_BATCH_API_CONTRACT.md)<br>[STAGE6_CODEX_BACKEND_IMPLEMENTATION_REPORT.md](file:///e:/Project/VocaStep/docs/STAGE6_CODEX_BACKEND_IMPLEMENTATION_REPORT.md)<br>[STAGE6_GEMINI_ADMIN_BATCH_UX_REPORT.md](file:///e:/Project/VocaStep/docs/STAGE6_GEMINI_ADMIN_BATCH_UX_REPORT.md) | Đối chiếu trực tiếp giữa mã nguồn đã triển khai và các báo cáo trước đó |

---

## 2. Kiểm Tra Thành Phần UI, Routes & API Client

### 2.1. Cấu trúc Routes và Thành phần UI đã đăng ký
Mọi tương tác quản trị batch trong Giai đoạn 6 được tích hợp bên trong cấu trúc Next.js App Router tại [admin-studio.tsx](file:///e:/Project/VocaStep/apps/web/src/features/admin/admin-studio.tsx):

- `/admin/content/bulk-import`: Mounts [BulkImportStudio](file:///e:/Project/VocaStep/apps/web/src/features/admin/bulk-import/bulk-import-studio.tsx) (Quy trình nhập CSV/JSON 4 bước: File Upload, Validation & Preview, Duplicate Decision Matrix, Commit Execution).
- `/admin/content/batches`: Mounts [BatchDashboard](file:///e:/Project/VocaStep/apps/web/src/features/admin/batches/batch-dashboard.tsx) (Bảng điều khiển theo dõi đợt nhập, bộ lọc trạng thái, tìm kiếm, tra cứu trực tiếp theo ID).
- `/admin/content/batches/:batchId`: Mounts [BatchDetail](file:///e:/Project/VocaStep/apps/web/src/features/admin/batches/batch-detail.tsx) (Chi tiết đợt nhập, chẩn đoán lỗi từng dòng, thử lại đơn lẻ và chạy lại hàng loạt).
- `/admin/content/review` hoặc `/admin/content/review-queue`: Mounts [ReviewQueue](file:///e:/Project/VocaStep/apps/web/src/features/admin/review-queue/review-queue.tsx) (Hàng đợi kiểm duyệt: Tab 1 — Chủ đề DRAFT & Thẩm định Server `/readiness`, Tab 2 — Duyệt Media DRAFT, Tab 3 — Làm giàu từ điển).
- Điều hướng: [app-navigation.tsx](file:///e:/Project/VocaStep/apps/web/src/components/app-navigation.tsx) đã cấu hình Dropdown menu "Xử lý hàng loạt" (Desktop) và Nhóm "Quy trình & Hàng loạt" (Mobile Drawer) với 3 liên kết trên.

### 2.2. Kiểm tra Runtime Mock & Dữ liệu giả lập
- **Không có dữ liệu giả lập tĩnh (Static Fake Data):** Trong toàn bộ mã nguồn của [batch-dashboard.tsx](file:///e:/Project/VocaStep/apps/web/src/features/admin/batches/batch-dashboard.tsx) và [batch-detail.tsx](file:///e:/Project/VocaStep/apps/web/src/features/admin/batches/batch-detail.tsx), không có danh sách mock tĩnh hoặc bản ghi giả được render cứng.
- **Không có thanh phần trăm tiến độ giả (% Progress Simulation):** UI hoàn toàn sử dụng số đếm thực tế từ thuộc tính `counts` (`totalRows`, `COMMITTED_DRAFT`, `REUSED`, `FAILED`, `INVALID`, `SKIPPED`, `QUEUED`).
- **Cơ chế In-memory Session Cache:** Tệp [batch-tracker.ts](file:///e:/Project/VocaStep/apps/web/src/features/admin/batches/batch-tracker.ts) sử dụng mảng bộ nhớ RAM trong phiên (`inMemoryTrackedBatches: TrackedBatchInfo[]`), tuân thủ triệt để nguyên tắc không ghi token/batch vào `localStorage` hay `sessionStorage`.

---

## 3. Bảng Ánh Xạ Chi Tiết UI Action ➔ Client Method ➔ HTTP Backend Route (Contract Mapping)

Bảng đối chiếu toàn bộ hành động người dùng (UI Action) sang phương thức Client và API backend thực tế:

| UI Control / Màn hình | Frontend Client Method | HTTP Route theo Gọi thực tế | HTTP Route Backend Hiện Có | Payload / Query | Auth / Origin | Phản hồi & Trạng thái UI | Phân loại & Mismatch |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Batch Dashboard** — Tải danh sách batch | [adminImportApi.batches](file:///e:/Project/VocaStep/apps/web/src/lib/admin-import-api.ts#L52-L77) | `GET /admin/content-imports?page=...&limit=...` | `GET /admin/batches` (query: `BatchQueryDto`) | Query: `page`, `limit` (kẹp 1..50), `status`, `search` | Bearer Token, Active Admin | **Lỗi 404 NOT_FOUND!** Backend không có route `GET /admin/content-imports`. UI kích hoạt fallback `getTrackedBatches()`. | **BLOCKED (P0 Mismatch)**: Sai hoàn toàn endpoint và kiểu dữ liệu trả về (`ImportBatchView[]` thay vì `BatchSummary[]`). |
| **Batch Dashboard** — Tra cứu trực tiếp Batch ID | Điều hướng Router | `/admin/content/batches/:batchId` | Client route | URL param: `batchId` | Không cần | Mở màn hình `<BatchDetail batchId={...} />` | **EXISTS_VERIFIED** |
| **Batch Detail** — Tải thông tin chung đợt nhập | [adminImportApi.get](file:///e:/Project/VocaStep/apps/web/src/lib/admin-import-api.ts#L79-L85) | `GET /admin/content-imports/:id` | `GET /admin/content-imports/:id` | Không body | Bearer Token, Active Admin | Trả về `ImportBatchView`. Hiển thị trạng thái, revision, counts, topic đích. 404 nếu khác owner. | **EXISTS_VERIFIED** |
| **Batch Detail** — Tải danh sách dòng dữ liệu | [adminImportApi.rows](file:///e:/Project/VocaStep/apps/web/src/lib/admin-import-api.ts#L87-L109) | `GET /admin/content-imports/:id/rows?page=...&limit=50` | `GET /admin/content-imports/:id/rows` (`ImportRowsQueryDto`) | Query: `page`, `limit=50`. (Backend hỗ trợ thêm `status`, `retryable` nhưng client **không truyền**) | Bearer Token, Active Admin | Trả về `ImportPersistedRow[]` kèm `meta`. Hiển thị danh sách dòng, chẩn đoán tiếng Việt, clientRowId. | **PARTIAL**: Phân trang server hoạt động, nhưng bộ lọc FAILED/WARNING chỉ lọc trên 50 dòng trang hiện tại ở client. |
| **Batch Detail** — Thử lại 1 dòng lỗi (Single Retry) | [adminImportApi.retry](file:///e:/Project/VocaStep/apps/web/src/lib/admin-import-api.ts#L130-L147) (qua `retryRow`) | `POST /admin/content-imports/:id/retry` | `POST /admin/content-imports/:id/retry` (Legacy 200) hoặc `POST /admin/batches/IMPORT/:id/retry` (Strict 409) | Header: `Idempotency-Key` (UUID). Body: `{ expectedRevision, rowIds: [rowId] }` | Bearer Token, Active Admin, WEB_ORIGIN | Trả về `ImportActionResult`. Cập nhật trạng thái dòng sau khi reload. | **PARTIAL**: Hoạt động qua legacy route, chưa kết nối strict Stage 6 route. Tạo UUID mới mỗi lần bấm (chưa lưu vết phục hồi lost response). |
| **Batch Detail** — Chạy lại tất cả dòng lỗi (Batch Retry) | [adminImportApi.retry](file:///e:/Project/VocaStep/apps/web/src/lib/admin-import-api.ts#L130-L147) | `POST /admin/content-imports/:id/retry` | `POST /admin/content-imports/:id/retry` (Legacy 200) hoặc `POST /admin/batches/IMPORT/:id/retry` (Strict 409) | Header: `Idempotency-Key` (UUID). Body: `{ expectedRevision, rowIds: [...] }` | Bearer Token, Active Admin, WEB_ORIGIN | Modal hiển thị số dòng thử lại. Gửi mảng `rowIds`. | **PARTIAL**: Chỉ gom các dòng `FAILED` trong 50 dòng của trang hiện tại; không gom được các dòng lỗi ở trang 51+. |
| **Review Queue** — Danh sách chủ đề DRAFT | [adminApi.allTopics](file:///e:/Project/VocaStep/apps/web/src/lib/admin-api.ts) | `GET /admin/topics?status=DRAFT` | `GET /admin/topics` | Query: `status=DRAFT` | Bearer Token, Active Admin | Trả về danh sách chủ đề DRAFT. Checklist hiển thị đánh giá ban đầu. | **EXISTS_VERIFIED** |
| **Review Queue** — Thẩm định thực tế Server | [adminApi.readiness](file:///e:/Project/VocaStep/apps/web/src/lib/admin-api.ts#L71) | `GET /admin/topics/:id/readiness` | `GET /admin/topics/:id/readiness` (NestJS `AdminController`) | Không body | Bearer Token, Active Admin | Trả về `TopicReadinessResult` gồm `canPublish`, `learningReady`, `publicationIssues`. | **EXISTS_VERIFIED** |
| **Review Queue** — Danh sách Media DRAFT | [adminApi.media](file:///e:/Project/VocaStep/apps/web/src/lib/admin-api.ts) | `GET /admin/media-assets?status=DRAFT&limit=50` | `GET /admin/media-assets` | Query: `status=DRAFT&limit=50` | Bearer Token, Active Admin | Hiển thị thẻ Media: Preview ảnh, phát audio, thông tin source/license/attribution. | **EXISTS_VERIFIED** |
| **Review Queue** — Phê duyệt Media | [adminApi.approveMedia](file:///e:/Project/VocaStep/apps/web/src/lib/admin-api.ts) | `POST /admin/media-assets/:id/approve` | `POST /admin/media-assets/:id/approve` | `{}` | Bearer Token, Active Admin, WEB_ORIGIN | Chuyển trạng thái Media thành `APPROVED`. | **EXISTS_VERIFIED** |
| **Review Queue** — Từ chối Media (Reject) | *Chưa triển khai trong UI* | *Không có* | `POST /admin/media-assets/:id/reject` | Body: `{ reason }` | Bearer Token, Active Admin, WEB_ORIGIN | Chuyển trạng thái Media thành `ARCHIVED`. | **MISSING (P1)**: Review Queue thiếu nút Từ chối Media kèm lý do. |
| **Review Queue** — Hàng đợi làm giàu từ điển | [adminApi.entries](file:///e:/Project/VocaStep/apps/web/src/lib/admin-api.ts) | `GET /admin/vocabulary-entries?limit=50` | `GET /admin/batches?type=ENRICHMENT&status=CANDIDATES_AVAILABLE` | Query: `limit=50` | Bearer Token, Active Admin | Chỉ mở modal tra cứu live độc lập (`EnrichmentModal`). | **MISSING (P1)**: Chưa kết nối hàng đợi các đề xuất đã lưu (`EnrichmentSuggestion`) để chấp thuận/từ chối theo contract. |

---

## 4. Ma Trận Kiểm Thử Từng Luồng (Test Execution Matrix)

Phân loại mức độ bằng chứng thực tế:
- `CODE_ONLY`: Đọc và phân tích trực tiếp mã nguồn.
- `UNIT_MOCK`: Chạy unit test Playwright/Jest với hàm `fetch` bị thay thế giả lập (mocked).
- `BROWSER_MOCK`: Chạy browser Playwright với can thiệp mạng `page.route('**/api/v1/**', ...)`.
- `BROWSER_REAL`: Trình duyệt tương tác thực sự với NestJS backend và database thật (không intercept).
- `DB_REAL_LOCAL`: Chạy DB test trực tiếp trên cơ sở dữ liệu MariaDB cục bộ.

| STT | Luồng nghiệp vụ | Kết quả kiểm thử | Mức độ bằng chứng | Bằng chứng & Chi tiết phát hiện |
| :---: | :--- | :---: | :---: | :--- |
| **1** | **Batch Dashboard — Tải danh sách batch thực tế** | **FAIL** | `CODE_ONLY` + `UNIT_MOCK` | Hàm `adminImportApi.batches` gọi sai URL (`/admin/content-imports` thay vì `/admin/batches`). Backend trả về 404; UI rơi vào chế độ cảnh báo fallback. `UNIT_MOCK` trong `batch-workflows-core.spec.ts` pass do đã stub URL `/admin/content-imports`. |
| **2** | **Bộ lọc Search/Status & Phân trang Batch Dashboard** | **FAIL** | `CODE_ONLY` | Tìm kiếm và lọc trạng thái được thực hiện ở client trên mảng fallback `batches`. Không thể kích hoạt bộ lọc server-side SQL do không gọi được `GET /admin/batches`. |
| **3** | **Batch Detail — Tải chi tiết & Phân trang dòng** | **PASS** | `CODE_ONLY` + `UNIT_MOCK` | Tải thành công `ImportBatchView` qua `GET /admin/content-imports/:id` và danh sách dòng qua `:id/rows`. Phân trang server 50 dòng/trang hoạt động tốt, không mất dữ liệu ở trang 51+. |
| **4** | **Chẩn đoán lỗi dòng & Hiển thị tiếng Việt** | **PASS** | `CODE_ONLY` + `UNIT_MOCK` | Hàm `translateDiagnosticCode` dịch chính xác 13 mã lỗi (`REQUIRED_FIELD`, `INVALID_CEFR`, `ENTRY_EXISTS`, `MEDIA_MISSING`, v.v.) kèm trường dữ liệu bị lỗi. |
| **5** | **Thử lại đơn lẻ (Single-row Retry)** | **PASS (CONDITIONAL)** | `CODE_ONLY` + `UNIT_MOCK` | Chỉ hiển thị nút "Thử lại dòng" khi `row.retryable === true` và `status === 'FAILED'`. Gửi đúng `expectedRevision`, `rowId` và `Idempotency-Key`. Dùng legacy route thay vì strict route. |
| **6** | **Chạy lại hàng loạt (Batch Retry Modal)** | **PARTIAL** | `CODE_ONLY` + `UNIT_MOCK` | Modal xác nhận rõ ràng, hiển thị số lượng dòng thử lại. Tuy nhiên, chỉ lọc `retryableRows` trên trang hiện tại (tối đa 50 dòng), bỏ sót các dòng lỗi ở trang khác nếu batch lớn hơn 50 dòng. |
| **7** | **Phục hồi thất lạc phản hồi (Lost Response)** | **FAIL** | `CODE_ONLY` | Mỗi lần người dùng click Retry, hệ thống sinh một UUID mới (`generateUuid()`). Không lưu vết idempotency key cũ để gửi lại cùng body khi gặp timeout/network error theo Stage 6 contract. |
| **8** | **Review Queue — Thẩm định chủ đề DRAFT** | **PASS** | `CODE_ONLY` + `UNIT_MOCK` | Tab 1 tải danh sách chủ đề DRAFT. Nút "Kiểm tra thẩm định thực tế (Server)" gọi chính xác `GET /api/v1/admin/topics/:id/readiness`, hiển thị `canPublish`, `learningReady` và danh sách lỗi. Không tự động xuất bản. |
| **9** | **Review Queue — Phê duyệt Media DRAFT** | **PARTIAL** | `CODE_ONLY` + `UNIT_MOCK` | Duyệt từng tài nguyên ảnh/audio riêng lẻ qua `POST /admin/media-assets/:id/approve`. Không có bypass duyệt hàng loạt. Tuy nhiên, **hoàn toàn thiếu nút Từ chối (Reject)**. |
| **10** | **Review Queue — Làm giàu từ điển (Enrichment)** | **FAIL** | `CODE_ONLY` | Chỉ là danh sách từ vựng thông thường mở modal tra cứu live độc lập. Không kết nối hàng đợi các bản ghi `EnrichmentSuggestion` chờ duyệt (`status=CANDIDATES_AVAILABLE`). |
| **11** | **Bảo mật Zero-Storage (Không rò rỉ Token/Batch)** | **PASS** | `UNIT_MOCK` | Kiểm thử `only the CEFR preference module writes local browser storage` trong `core.spec.ts` đạt tuyệt đối. `batch-tracker.ts` chỉ dùng In-Memory array. |
| **12** | **Kịch bản kiểm thử Browser Real E2E với API/DB thật** | **BLOCKED / NOT RUN** | `BROWSER_REAL` | Backend API server chưa chạy trên cổng 3001. Chưa có test Playwright tương tác thực tế giữa trình duyệt và backend không qua mock. Toàn bộ 187 browser tests lịch sử đều là `BROWSER_MOCK`. |

---

## 5. Kết Quả Kiểm Thử Thực Tế, Tự Động Hóa & Đáp Ứng Giao Diện

### 5.1. Kết quả chạy kiểm thử tự động (Quality Gates)
1. **TypeScript Typecheck (`pnpm --filter @vocastep/web typecheck`):**
   - **Mã thoát (Exit Code):** `0`
   - **Kết quả:** `✓ Types generated successfully` — Không có lỗi biên dịch kiểu dữ liệu.
2. **ESLint (`pnpm --filter @vocastep/web lint`):**
   - **Mã thoát (Exit Code):** `0`
   - **Kết quả:** `eslint --max-warnings=0` — Không có cảnh báo hoặc lỗi linting.
3. **Frontend Playwright Core Unit Tests (`pnpm --filter @vocastep/web test`):**
   - **Mã thoát (Exit Code):** `0`
   - **Kết quả:** **198 PASSED (5.8s)**
   - *Đánh giá:* 198 test pass này chỉ chứng minh các logic nội bộ và hợp đồng mocked, không phản ánh sự sẵn sàng trên server thật do tệp test `batch-workflows-core.spec.ts` mock `global.fetch`.
4. **Browser E2E Suite (`pnpm --filter @vocastep/web test:e2e`):**
   - **Mã thoát (Exit Code):** `1`
   - **Kết quả:** **187 PASSED, 11 FAILED (4.0m)**
   - *Phân tích 11 test thất bại:* Các lỗi đều thuộc các bộ kiểm thử cũ (Prompt 04I/05 MOCKED) do thời gian chờ selector vượt quá timeout 30s hoặc lệch nhãn dialog. Chưa có browser test nào được xây dựng cho các route mới của Stage 6.

### 5.2. Đánh giá Responsive & Khả năng Tiếp cận (Accessibility — a11y)
Đánh giá chi tiết trên các viewport: 320px, 375px, 390px, 768px, 1024px, 1440px:
- **Ngăn chặn tràn ngang (Horizontal Overflow):**
  - Các mã định danh kỹ thuật dài (`batchId`, `clientRowId`, `entryId`, `senseId`) được định dạng bằng `font-mono text-xs truncate max-w-[180px] sm:max-w-xs`, kèm nút Copy chuyên dụng. Không gây vỡ layout ở màn hình 320px và 375px.
  - Bảng đếm số liệu (`Counters Strip`) sử dụng CSS Grid co giãn (`grid-cols-2 sm:grid-cols-3 lg:grid-cols-6`), tự động xuống hàng mượt mà.
  - Thanh điều hướng Admin Studio sử dụng Dropdown Menu "Xử lý hàng loạt" và class `whitespace-nowrap shrink-0`, giải quyết triệt để tình trạng vỡ dòng tiêu đề trên desktop.
- **Điều hướng bàn phím (Keyboard Navigation) & ARIA:**
  - Nút đóng mở modal, tra cứu trực tiếp và các bộ lọc `NativeSelect` hỗ trợ phím `Tab` và `Enter/Space` đầy đủ.
  - Có nhãn `aria-label` trên các nút icon (như nút sao chép mã định danh).
  - Vùng thông báo phản hồi (Feedback notice) sử dụng thuộc tính `role="status"`.
  - Icon phụ trợ đều được đánh dấu `aria-hidden` để tránh làm nhiễu công cụ đọc màn hình (Screen Reader).

---

## 6. Nhật Ký Lỗi Nghiêm Trọng & Phân Định Trách Nhiệm (Issue Log)

### [ISSUE-01] P0 (BLOCKER) — Mismatch Endpoint Danh Sách Batch Dashboard (`GET /admin/content-imports` vs `GET /admin/batches`)
- **Mức độ nghiêm trọng:** **P0 — Chặn toàn bộ luồng giám sát đợt nhập**.
- **Chủ quản xử lý (Owner):** **Gemini (Frontend)**.
- **Hiện trạng thực tế:**
  Trong [admin-import-api.ts](file:///e:/Project/VocaStep/apps/web/src/lib/admin-import-api.ts#L63), phương thức `batches` gọi:
  ```ts
  request<ImportBatchView[]>(`/admin/content-imports?${params}`, ...)
  ```
  Nhưng trên backend NestJS, [import.controller.ts](file:///e:/Project/VocaStep/apps/api/src/content-import/import.controller.ts) **hoàn toàn không có endpoint `GET /admin/content-imports`**. Endpoint danh sách batch thực tế do Codex xây dựng nằm tại [batch.controller.ts](file:///e:/Project/VocaStep/apps/api/src/batches/batch.controller.ts) với route `GET /admin/batches` trả về `BatchSummary[]`.
- **Hậu quả:** Khi Admin mở `/admin/content/batches`, API trả về HTTP 404. Giao diện hiển thị cảnh báo máy chủ chưa sẵn sàng và rơi vào danh sách rỗng từ `getTrackedBatches()`. Admin không thể xem bất kỳ batch nào đã lưu trong DB nếu truy cập trực tiếp hoặc tải lại trang.
- **Cách tái hiện (Reproduction):**
  1. Khởi động Web và API backend.
  2. Đăng nhập Admin và truy cập `http://localhost:3000/admin/content/batches`.
  3. Mở tab Network: Thấy request `GET /api/v1/admin/content-imports?limit=20` nhận mã phản hồi **404 NOT_FOUND**.
  4. Màn hình xuất hiện banner màu hổ phách: *"Endpoint danh sách toàn bộ `/admin/content-imports` đang được máy chủ chuẩn bị."* và bảng batch báo *"Chưa có đợt nhập nào"*.

---

### [ISSUE-02] P1 — Lọc Trạng Thái Dòng & Batch Retry Bị Giới Hạn Cục Bộ Trong 50 Dòng (Client-side Truncation)
- **Mức độ nghiêm trọng:** **P1 — Nguy cơ bỏ sót dữ liệu lỗi và retry không đầy đủ**.
- **Chủ quản xử lý (Owner):** **Gemini (Frontend)**.
- **Hiện trạng thực tế:**
  Trong [batch-detail.tsx](file:///e:/Project/VocaStep/apps/web/src/features/admin/batches/batch-detail.tsx#L170-L196), bộ lọc trạng thái dòng (`rowFilter`) và danh sách dòng có thể thử lại (`retryableRows`) được tính toán bằng JavaScript client-side trên mảng `rows` (chỉ chứa 50 dòng của trang hiện tại). Frontend client `adminImportApi.rows` không truyền `status` hoặc `retryable` xuống backend mặc dù NestJS `ImportRowsQueryDto` đã hỗ trợ lọc trực tiếp trong database.
- **Hậu quả:** Đối với batch có trên 50 dòng:
  1. Nếu các dòng lỗi nằm từ dòng 51 trở đi, Admin chọn bộ lọc "Thất bại" ở trang 1 sẽ thấy danh sách trống.
  2. Nút "Chạy lại tất cả các dòng lỗi" (`handleExecuteBatchRetry`) chỉ gom các dòng lỗi của trang hiện tại (`rows`), không thể chạy lại các dòng lỗi ở các trang tiếp theo.
- **Cách tái hiện (Reproduction):**
  1. Mở một batch có 101 dòng với các dòng lỗi nằm ở trang 2 (dòng 51–100).
  2. Ở trang 1, chọn Lọc: "Thất bại / Lỗi (FAILED/INVALID)".
  3. UI hiển thị: "Không có dòng nào phù hợp" dù batch có nhiều dòng lỗi. Nút Batch Retry bị vô hiệu hóa hoặc không thể tác động tới các dòng lỗi trang 2.

---

### [ISSUE-03] P1 — Thiếu Hàng Đợi Kiểm Duyệt Đề Xuất Từ Điển Đã Lưu (`EnrichmentSuggestion` Queue)
- **Mức độ nghiêm trọng:** **P1 — Tính năng bị thiếu so với hợp đồng Stage 6**.
- **Chủ quản xử lý (Owner):** **Gemini (Frontend)**.
- **Hiện trạng thực tế:**
  Theo [STAGE6_BATCH_API_CONTRACT.md](file:///e:/Project/VocaStep/docs/STAGE6_BATCH_API_CONTRACT.md), hàng đợi kiểm duyệt làm giàu từ điển phát hiện các đề xuất đã lưu qua `GET /api/v1/admin/batches?type=ENRICHMENT&status=CANDIDATES_AVAILABLE`, xem chi tiết và phê duyệt/từ chối qua `POST /api/v1/admin/enrichments/:id/decide`.
  Tuy nhiên, trong [review-queue.tsx](file:///e:/Project/VocaStep/apps/web/src/features/admin/review-queue/review-queue.tsx#L591-L658), Tab 3 ("Làm giàu từ điển") chỉ gọi `adminApi.entries` để liệt kê danh sách từ vựng thông thường và mở popup tra cứu trực tiếp.
- **Hậu quả:** Admin không có giao diện hàng đợi để phê duyệt các đề xuất nét nghĩa/CEFR đã được lưu trong cơ sở dữ liệu.

---

### [ISSUE-04] P1 — Thiếu Nút Từ Chối (Reject) Trong Hàng Đợi Kiểm Duyệt Media (`ReviewQueue`)
- **Mức độ nghiêm trọng:** **P1 — Thiếu hành động kiểm duyệt cơ bản**.
- **Chủ quản xử lý (Owner):** **Gemini (Frontend)**.
- **Hiện trạng thực tế:**
  Trong [review-queue.tsx](file:///e:/Project/VocaStep/apps/web/src/features/admin/review-queue/review-queue.tsx#L568-L581), thẻ Media DRAFT chỉ có duy nhất nút "Phê duyệt" (`handleApproveMedia` gọi `POST /admin/media-assets/:id/approve`). Backend NestJS đã hỗ trợ đầy đủ `POST /admin/media-assets/:id/reject` với body `{ reason: string }` để lưu trữ tài nguyên vi phạm bản quyền hoặc sai quy cách.
- **Hậu quả:** Admin không thể loại bỏ hoặc từ chối các ảnh/audio không đạt chuẩn; các tài nguyên này sẽ tồn tại vĩnh viễn trong hàng đợi DRAFT.

---

### [ISSUE-05] P2 — Chưa Tích Hợp Strict Stage 6 Import Routes (`/admin/batches/IMPORT/:id/commit` & `retry`)
- **Mức độ nghiêm trọng:** **P2 — Cải tiến giao thức HTTP**.
- **Chủ quản xử lý (Owner):** **Gemini (Frontend)**.
- **Hiện trạng thực tế:**
  Frontend `adminImportApi` vẫn gọi legacy routes `POST /admin/content-imports/:id/commit` và `/retry`. Chưa chuyển sang gọi routes nghiêm ngặt `POST /admin/batches/IMPORT/:id/commit` và `/retry`.
- **Hậu quả:** Legacy routes trả về HTTP 200 cho các trường hợp thất bại một phần (`PARTIAL_FAILED`), có thể gây nhầm lẫn hiển thị thông báo thành công nếu client không phân tích kỹ payload.

---

### [ISSUE-06] P2 — Chưa Lưu Vết Idempotency Key Để Phục Hồi Thất Lạc Phản Hồi (Lost Response)
- **Mức độ nghiêm trọng:** **P2 — Độ tin cậy mạng**.
- **Chủ quản xử lý (Owner):** **Gemini (Frontend)**.
- **Hiện trạng thực tế:**
  Trong [batch-detail.tsx](file:///e:/Project/VocaStep/apps/web/src/features/admin/batches/batch-detail.tsx#L204) và dòng 235, mỗi lần bấm thử lại hệ thống đều tạo một UUID mới.
- **Hậu quả:** Khi gặp sự cố mạng chập chờn (request đã tới server nhưng phản hồi bị timeout), việc bấm lại sinh key mới sẽ không tận dụng được cơ chế replay biên nhận đã lưu của server, có nguy cơ gây lỗi xung đột revision hoặc tăng số lần attempt không cần thiết.

---

### [ISSUE-07] P2 — Hàng Đợi Media Chưa Hỗ Trợ Theo Dõi `MediaEnrichmentOperation`
- **Mức độ nghiêm trọng:** **P2 — Trải nghiệm quản trị tác vụ sinh media**.
- **Chủ quản xử lý (Owner):** **Gemini (Frontend)**.
- **Hiện trạng thực tế:**
  Màn hình kiểm duyệt Media chỉ truy vấn bảng `MediaAsset` trạng thái DRAFT. Chưa hiển thị các tác vụ sinh ảnh/TTS từ bảng `MediaEnrichmentOperation` (`GET /admin/batches?type=MEDIA`) để hỗ trợ phục hồi bytes đã sinh qua `POST /admin/media-enrichment/operations/:id/retry`.

---

### [ISSUE-08] P1 — Thiếu Bằng Chứng Browser Real E2E Với Backend & Database Thật
- **Mức độ nghiêm trọng:** **P1 — Tiêu chí nghiệm thu bắt buộc chưa thỏa mãn**.
- **Chủ quản xử lý (Owner):** **Gemini & Codex**.
- **Hiện trạng thực tế:**
  Hiện tại server NestJS chưa mở cổng listener 3001 trong phiên làm việc. Toàn bộ 187 browser tests trong repo đều là `BROWSER_MOCK` (Playwright chặn request và trả về dữ liệu mẫu). Chưa có kịch bản kiểm thử tự động nào chạy từ trình duyệt thực tế tới API NestJS và MariaDB thật cho các màn hình Giai đoạn 6.
- **Trạng thái:** **BLOCKED / NOT RUN**.

---

## 7. Kết Luận Nghiệm Thu (Verdict) & Điều Kiện Bàn Giao

### 7.1. Kết luận chính thức
> ### **KẾT LUẬN UI / BROWSER GIAI ĐOẠN 6: NO-GO**
> 
> **Lý do quyết định:**
> 1. **Tồn tại lỗi P0 Blocker (ISSUE-01):** API Client `adminImportApi.batches` gọi sai route (`/admin/content-imports` thay vì `/admin/batches`), khiến Batch Dashboard không thể phát hiện hoặc hiển thị bất kỳ đợt nhập nào từ cơ sở dữ liệu thật.
> 2. **Tồn tại các lỗi P1 (ISSUE-02, ISSUE-03, ISSUE-04):** Lọc dòng và retry hàng loạt bị cắt lát cục bộ 50 dòng; thiếu hàng đợi duyệt đề xuất từ điển đã lưu; thiếu nút từ chối Media kèm lý do.
> 3. **Thiếu bằng chứng BROWSER_REAL (ISSUE-08):** Toàn bộ kiểm thử trình duyệt hiện có là mock; chưa có bằng chứng network/trình duyệt thực tế kết nối API và MariaDB thật.
> 
> *Lưu ý:* Báo cáo này độc lập về phạm vi UI/Browser của Gemini và không mâu thuẫn với báo cáo backend của Codex. Việc xác định đúng thực trạng NO-GO giúp bảo vệ tính toàn vẹn của hệ thống trước khi bước vào Giai đoạn 7.

---

### 7.2. Danh sách điều kiện để Giai đoạn 6 được nghiệm thu (Remediation Checklist)

Để chuyển trạng thái từ **NO-GO** sang **GO**, cần thực hiện các bước sau trong phiên phát triển tiếp theo:

1. **[Frontend — P0] Sửa ánh xạ `adminImportApi.batches`:**
   - Chuyển URL gọi từ `/admin/content-imports` sang `/admin/batches`.
   - Cập nhật kiểu dữ liệu trả về từ `ImportBatchView` sang `BatchSummary` (khớp với DTO backend trong `STAGE6_BATCH_API_CONTRACT.md`).
   - Cập nhật hiển thị số liệu trong `BatchDashboard` để sử dụng trực tiếp các thuộc tính của `BatchSummary` (`counts.succeeded`, `counts.failed`, `counts.skipped`, `counts.retryable`).
2. **[Frontend — P1] Hoàn thiện Server-side Row Filtering & Batch Retry:**
   - Bổ sung tham số `status` và `retryable` vào phương thức `adminImportApi.rows`.
   - Chuyển `rowFilter` trong `BatchDetail` thành query gửi xuống server để lọc trực tiếp trong database.
   - Cho phép Batch Retry gọi lệnh thử lại dựa trên toàn bộ các dòng lỗi của batch (hoặc gọi endpoint retry không cần truyền mảng `rowIds` cụ thể nếu backend hỗ trợ retry toàn bộ dòng lỗi).
3. **[Frontend — P1] Hoàn thiện Review Queue:**
   - Bổ sung tab/danh sách duyệt các `EnrichmentSuggestion` đang ở trạng thái `CANDIDATES_AVAILABLE` qua `GET /admin/batches?type=ENRICHMENT`.
   - Bổ sung nút và Modal "Từ chối Media" (nhập lý do `reason`) gọi `POST /admin/media-assets/:id/reject`.
4. **[Frontend — P2] Nâng cấp giao thức Retry & Idempotency:**
   - Chuyển sang gọi strict route `POST /admin/batches/IMPORT/:id/retry` và xử lý mã HTTP 409 `BATCH_ITEMS_FAILED`.
   - Lưu trữ `idempotencyKey` trong trạng thái component để tái sử dụng khi người dùng bấm thử lại do mất mạng.
5. **[E2E Testing — P1] Thực thi Browser E2E trên dữ liệu thật (`BROWSER_REAL`):**
   - Khởi động đồng thời NestJS API (cổng 3001) và Web App (cổng 3000) trên môi trường MariaDB test sạch.
   - Ghi nhận network logs thực tế: Login Admin ➔ Vào `/admin/content/batches` (nhận 200 từ `GET /admin/batches`) ➔ Mở Batch Detail ➔ Thử lại dòng lỗi ➔ Thẩm định `/readiness` chủ đề DRAFT ➔ Duyệt Media DRAFT.
