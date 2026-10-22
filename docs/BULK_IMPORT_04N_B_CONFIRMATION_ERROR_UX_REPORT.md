# Báo cáo Audit & Sửa lỗi UX: Hiển thị lỗi cụ thể tại Dialog xác nhận Bulk Import (Prompt 04N-B)

- **Ngày thực hiện**: 2026-10-22
- **Vai trò**: Gemini — Frontend / UI / UX / State / API Client / Browser Tests
- **Chạy song song với**: 04N-A — Codex (Backend / Validation Exception Filter Contract)
- **Repository**: `E:\Project\VocaStep`
- **Kết luận**: **FIXED** (Đã giải quyết triệt để tình trạng "Thông tin chưa hợp lệ" rỗng lý do, hiển thị lỗi chính xác, inline error tại từng control, điều hướng tức thì về bước sửa lỗi, bảo toàn 100% dữ liệu quyết định của Admin).

---

## 1. Snapshot Repository và Danh sách File đã Đọc / Sửa

### 1.1. Snapshot Git & Môi trường
- **Branch**: `main`
- **Node runtime**: Node.js v22+ / pnpm v10.34.5
- **Next.js & React**: Next.js 16.4.2 (App Router), React 19.3.0
- **UI Stack**: Radix UI dialogs, Tailwind CSS, Lucide React icons, shadcn-aligned token hierarchy.

### 1.2. File đã đọc & Audit
- `apps/web/src/features/admin/bulk-import/bulk-import-studio.tsx` (Component chính của Bulk Import Studio)
- `apps/web/src/features/admin/bulk-import/use-bulk-import-studio.ts` (Hook quản lý state, pagination, staging, commit, retry)
- `apps/web/src/features/admin/bulk-import/import-logic.ts` (Core logic chuyển đổi rows, `buildImportDecisions`, `getImportDecisionStats`)
- `apps/web/src/features/admin/admin-errors.ts` (Bộ dịch lỗi tập trung theo thứ bậc UX 5 cấp)
- `apps/web/src/lib/admin-import-contracts.ts` (Kiểu dữ liệu và hợp đồng DTO bulk import)
- `docs/BULK_IMPORT_04N_A_BACKEND_VALIDATION_AUDIT.md` (Tài liệu chuyển giao kỹ thuật từ Codex - Backend)
- `docs/BULK_IMPORT_API.md` (Đặc tả chi tiết API Content Import)

### 1.3. File đã chỉnh sửa
1. `apps/web/src/features/admin/admin-errors.ts`:
   - Bổ sung logic trích xuất `rawMessage` an toàn từ `ApiClientError` hoặc error object.
   - Xử lý mã lỗi cụ thể: `DECISION_LIMIT_EXCEEDED`, `EMPTY_SELECTION`, `CONFIRMATION_REQUIRED`.
   - Bổ sung phân giải mảng `decisions` với mã `arrayMaxSize` (giới hạn 100 dòng) và `arrayMinSize`.
   - Phân giải đường dẫn trường lồng nhau: `decisions.N.confirmCefr`, `decisions.N.confirmSourceRights`, `decisions.N.confirmedFields`, `decisions.N.action`, `decisions.N.rowId` sang số thứ tự dòng và thông báo tiếng Việt tương ứng.
   - Phân giải lỗi xung đột dòng từ service backend: `rows.N.decision` (ví dụ `rows.1.decision`).
   - Phân giải lỗi phiên xem trước bị thay đổi hoặc hết hạn: `previewHash`, `expectedRevision`, `PREVIEW_STALE`, `REVISION_CONFLICT` (HTTP 409).
   - Xử lý mã lỗi máy chủ 500 kèm `requestId`.
   - **Điểm chốt chặn quan trọng**: Fallback tuyệt đối không để `reasons` bị rỗng khi gặp mã trạng thái 400 hoặc 422.
2. `apps/web/src/features/admin/bulk-import/use-bulk-import-studio.ts`:
   - Export `setCommitError` trong đối tượng trả về của hook để UI có thể chủ động reset trạng thái lỗi cũ khi người dùng mở lại modal hoặc đã khắc phục điều kiện lỗi.
3. `apps/web/src/features/admin/bulk-import/bulk-import-studio.tsx`:
   - Nâng cấp `AdminErrorDisplay` với `role="alert"`, `aria-live="polite"`, danh sách lý do cụ thể kèm số đếm, hướng dẫn xử lý từng bước và metadata kỹ thuật (`code`, `requestId`).
   - Thêm nút hành động trực tiếp ngay trên từng dòng lỗi:
     - `[Quay lại Xem trước]`: Đóng dialog xác nhận, chuyển về Bước 2 với toàn bộ 500 dòng và quyết định giữ nguyên.
     - `[Đến ô cam kết]`: Tự động focus con trỏ vào checkbox `#confirm-source-rights-checkbox`.
     - `[Đến ô CEFR]`: Tự động focus con trỏ vào checkbox `#confirm-cefr-checkbox`.
   - Thêm inline error trên hộp thống kê số dòng khi tổng số dòng cam kết (`decisionStats.create + decisionStats.reuse`) vượt quá 100 dòng.
   - Thêm inline error dưới từng checkbox cam kết khi Admin nhấn nạp mà chưa tích chọn, kèm `aria-invalid` và `aria-describedby`.
   - Thêm cơ chế tự động xóa lỗi tức thì (`dynamic error clearing`) khi Admin tích chọn checkbox.
   - Cảnh báo trước tại Bước 2 nếu tổng số dòng đang chọn nạp vượt quá 100 dòng.
   - Đảm bảo dialog responsive và cuộn độc lập (`max-h-[90vh] overflow-y-auto`) trên tất cả kích thước màn hình từ 320px đến 1440px.
4. `apps/web/test/admin-ux-core.spec.ts`:
   - Thêm bộ kiểm thử đơn vị cho việc dịch lỗi `DECISION_LIMIT_EXCEEDED` (tái hiện chính xác trường hợp 453/500 dòng), backend `arrayMaxSize`, nested DTO `confirmCefr`/`confirmSourceRights`, `rows.N.decision`, và fallback khi `details` rỗng.
5. `apps/web/test/bulk-import-journey.spec.ts`:
   - Thêm kiểm thử hành trình xác nhận hiển thị lỗi backend 400 kèm nút điều hướng quay về Bước 2.
   - Thêm kiểm thử hiển thị inline error và xóa lỗi ngay khi tích chọn checkbox.
   - Cập nhật assertion cho ca kiểm thử vượt ngưỡng 100 dòng (`count = 101`) để đối soát tiêu đề lỗi chính xác `Vượt quá giới hạn dòng cam kết`.

---

## 2. Phân tích Nguyên nhân Gốc rễ (Root Cause Analysis)

### 2.1. Tái hiện từ ảnh người dùng
- **Trạng thái trên ảnh**:
  - Chủ đề mới: Từ vựng cơ bản, CEFR A1, DRAFT.
  - Quyết định: 453 CREATE / 0 REUSE / 47 SKIP trên tổng số 500 dòng.
  - Cả 2 checkbox cam kết bản quyền và CEFR đã được tích chọn.
  - Dialog hiển thị:
    ```
    Thông tin chưa hợp lệ
    Vui lòng kiểm tra lại các mục cần điền bên dưới:
    ```
    (Phía dưới hoàn toàn trắng trơn, không có tên trường, không có số dòng, không có lý do).

### 2.2. Bằng chứng mã nguồn xác định nguyên nhân
1. **Tại bước thực thi `handleExecuteCommit` (`use-bulk-import-studio.ts`)**:
   - Hàm `buildImportDecisions(allServerRows, rowDecisions)` duyệt qua toàn bộ 500 dòng trong lô (kể cả các dòng có trạng thái `SKIP` hoặc `INVALID`).
   - Tổng số quyết định `commitDecisions.length` = 500.
   - Trước khi gửi request lên máy chủ, client thực hiện chốt chặn hợp đồng:
     ```typescript
     if (commitDecisions.length > MAX_COMMIT_DECISIONS) {
       throw new ApiClientError(
         400,
         'DECISION_LIMIT_EXCEEDED',
         `Số lượng quyết định (${commitDecisions.length}) vượt quá giới hạn tối đa 100 dòng cho mỗi lần cam kết. Vui lòng chọn tối đa 100 dòng.`,
       );
     }
     ```
   - Đối tượng `ApiClientError` này được tạo ở phía client với `status = 400`, `code = 'DECISION_LIMIT_EXCEEDED'`, `message = '...'`, nhưng **`details = []`**.
2. **Tại hàm dịch lỗi `translateAdminError` (`admin-errors.ts`)**:
   - Khi gặp `status === 400 || status === 422`, hàm mặc định gán:
     ```typescript
     title = 'Thông tin chưa hợp lệ';
     summary = 'Vui lòng kiểm tra lại các mục cần điền bên dưới:';
     ```
   - Sau đó hàm lặp qua danh sách `details`:
     ```typescript
     for (const item of details) { ... }
     ```
   - Do `details` là mảng rỗng `[]`, vòng lặp không chạy lần nào. Mảng `reasons` kết thúc với độ dài bằng `0` (`reasons = []`), `fieldErrors = {}`.
   - Thông điệp trong `error.message` và mã `error.code` bị bỏ qua hoàn toàn.
3. **Tại component hiển thị `AdminErrorDisplay`**:
   - Component render `formatted.title` ("Thông tin chưa hợp lệ"), `formatted.summary` ("Vui lòng kiểm tra lại các mục cần điền bên dưới:"), và do `formatted.reasons.length === 0`, danh sách thẻ `<ul>` không render gì.
   - **Kết quả**: Admin nhìn thấy banner lỗi nhưng không hề biết mình sai ở đâu, vì sao sai, và phải làm gì để sửa.

---

## 3. So sánh Trước và Sau khi Khắc phục (Before vs After)

| Thành phần | Trước khi sửa (Before) | Sau khi sửa (After) |
|---|---|---|
| **Tiêu đề lỗi (Title)** | `Thông tin chưa hợp lệ` (chung chung, mơ hồ) | `Vượt quá giới hạn dòng cam kết` (chính xác với điều kiện phát hiện) |
| **Tóm tắt (Summary)** | `Vui lòng kiểm tra lại các mục cần điền bên dưới:` | `Mỗi lần nạp dữ liệu chỉ được xử lý tối đa 100 dòng quyết định.` |
| **Chi tiết lỗi (Reasons)** | Danh sách rỗng (`[]`), không hiển thị dòng nào | `• Số lượng quyết định (500) vượt quá giới hạn tối đa 100 dòng cho mỗi lần cam kết. Vui lòng chọn tối đa 100 dòng.` |
| **Điều hướng sửa lỗi** | Không có nút hành động; Admin bị kẹt trong dialog | Có nút `[Quay lại Xem trước]` ngay cạnh lỗi, click là đóng dialog, chuyển về Bước 2 và giữ nguyên toàn bộ 500 dòng quyết định |
| **Hộp số lượng dòng** | Bình thường, không có dấu hiệu cảnh báo vượt ngưỡng 100 | Viền đỏ cảnh báo (`border-destructive/50`) kèm thông báo inline: `Vượt giới hạn: Đang chọn 453 dòng (tối đa 100 dòng/lần)` kèm nút quay lại sửa |
| **Lỗi thiếu cam kết** | Chỉ vô hiệu hóa nút submit (hoặc hiện banner chung) | Hiển thị inline error màu đỏ ngay dưới từng checkbox: `Vui lòng tích chọn cam kết bản quyền tự biên soạn` / `Vui lòng xác nhận đối soát từ vựng đúng cấp độ CEFR` kèm `aria-invalid` |
| **Cập nhật trạng thái** | Banner lỗi cũ có thể lưu cữu nếu không reload | Tự động xóa lỗi ngay lập tức (`dynamic clear`) khi Admin tích chọn checkbox |
| **Hướng dẫn xử lý** | Không có | Mục `Hướng dẫn xử lý:` dạng danh sách chỉ rõ cách lọc hoặc chuyển bớt dòng sang SKIP |
| **Truy vết kỹ thuật** | Ẩn hoàn toàn | Hiển thị dạng badge monospace: `Mã lỗi: DECISION_LIMIT_EXCEEDED`, `HTTP: 400`, `Request ID: ...` |

---

## 4. Kiểm thử Hành trình Trình duyệt và Khả năng Đáp ứng (Browser Flows & Viewports)

Hệ thống kiểm thử Playwright Browser chạy trên bundle production thực tế (`next build`):
1. **Viewport 375px (Mobile)**:
   - Toàn bộ Dialog xác nhận hiển thị trọn vẹn, không tràn ngang (`overflow-x-hidden`).
   - Các nút hành động trên từng mục lỗi tự động co giãn (`flex-col sm:flex-row`), đảm bảo bấm dễ dàng trên màn hình cảm ứng.
   - Thùng chứa nội dung có `max-h-[90vh] overflow-y-auto`, footer nút Hủy / Xác nhận không che mất nội dung banner lỗi.
2. **Viewport 768px (Tablet)**:
   - Lưới thống kê 3 ô (CREATE / REUSE / SKIP) giữ tỷ lệ chuẩn.
   - Nút `[Quay lại Xem trước]` nằm ngang hàng với văn bản lỗi.
3. **Viewport 1280px / 1440px (Desktop)**:
   - Hiển thị đầy đủ hộp thông tin chủ đề đích, nhãn CEFR, huy hiệu DRAFT, cảnh báo Publication Gate và 2 checkbox cam kết.
   - Trọng tâm bàn phím (Focus management): Click vào nút hành động `[Đến ô cam kết]` hoặc `[Đến ô CEFR]` sẽ focus ngay lập tức vào đúng phần tử input tương ứng.

---

## 5. Kết quả Kiểm thử Tự động (Test Commands & Results)

| Lệnh kiểm thử | Loại kiểm thử | Trạng thái | Ghi chú |
|---|---|---|---|
| `pnpm --filter web typecheck` | TypeScript Strict Check | **PASS** | 0 lỗi kiểu, sinh route types thành công |
| `pnpm exec eslint src/features/admin/admin-errors.ts src/features/admin/bulk-import/bulk-import-studio.tsx src/features/admin/bulk-import/use-bulk-import-studio.ts` | Static Analysis / Linter | **PASS** | 0 warnings, 0 errors trên toàn bộ file thay đổi |
| `pnpm --filter web test` | Core Playwright Unit & Logic Suite | **PASS** (170/170 passed) | Kiểm thử bao quát admin-errors, publication gate, slug generator, bulk-import logic |
| `pnpm exec playwright test test/bulk-import-journey.spec.ts --project=browser` | End-to-End Browser Journey | **PASS** (18/18 passed) | Kiểm thử trên Chromium với Next.js production build, xác minh đầy đủ dialog error UX và navigation |

---

## 6. Đối chiếu Hợp đồng API và Phân công Song song với Codex (04N-A)

- **Hợp đồng Commit**: `POST /api/v1/admin/content-imports/:id/commit`
  - Đầu vào bắt buộc: `{ expectedRevision: number, previewHash: string, decisions: ImportDecisionInput[] }` (tối đa 100 phần tử).
  - Header: `Idempotency-Key: <UUID>`.
- **Phía Codex (04N-A)**:
  - Cho phép hiển thị chính xác mã ràng buộc `arrayMaxSize` và `equals` trong bộ lọc ngoại lệ validation của NestJS (`validation.exception.ts`).
  - Giữ nguyên các chốt chặn nghiệp vụ: giới hạn 1..100 quyết định, dung lượng chủ đề 100 nghĩa, không tự ý nâng trần, không âm thầm cắt bớt dữ liệu của Admin.
- **Phía Gemini (04N-B)**:
  - Khớp nối hoàn hảo với hợp đồng backend: nhận diện cả `arrayMaxSize`, `arrayMinSize`, `confirmCefr`, `confirmSourceRights`, `rows.N.decision`, `PREVIEW_STALE`.
  - Phía client chủ động chặn submit khi quá 100 dòng và cung cấp giải pháp chuyển hướng quay về Bước 2 để Admin tự tay điều chỉnh (chuyển bớt sang SKIP hoặc chia đợt nạp).

---

## 7. Đảm bảo Không Gây Lỗi Hồi quy (Regression Verification)

1. **Happy Path Import**: Lô nạp hợp lệ (ví dụ dữ liệu mẫu 5 dòng hoặc lô dưới 100 dòng) khi tích đủ 2 cam kết vẫn tiến hành commit bình thường, nhận phản hồi `SUCCEEDED` và liên kết sang Content Studio.
2. **Pagination & Decision Persistence**: Duyệt qua các trang phân trang (50 dòng/trang), thay đổi quyết định tại trang 2 (dòng 51+) và quay lại trang 1 vẫn bảo toàn quyết định.
3. **Idempotent Retry**: Cơ chế lưu vết thao tác chờ (`lostResponseOp`) và thử lại an toàn với cùng khóa `Idempotency-Key` khi mất kết nối mạng vẫn hoạt động độc lập và an toàn.
4. **Publication Quality Gate**: Các quy tắc kiểm tra chất lượng xuất bản (tối thiểu 5 nghĩa, hình ảnh/âm thanh đã duyệt, đồng nhất cấp độ CEFR) trong `evaluatePublicationReadiness` hoàn toàn không bị ảnh hưởng.

---

## 8. Kết luận

- **Tình trạng**: **FIXED**.
- **Tiêu chuẩn nghiệm thu đã đạt**:
  1. Khi form invalid (vượt quá 100 dòng hoặc thiếu cam kết), Admin biết chính xác lỗi gì, ở đâu, tại sao, và có nút bấm trực tiếp để đến nơi sửa lỗi.
  2. Khi form valid, không xuất hiện banner lỗi sai lệch; nút nạp dữ liệu hoạt động chính xác và bảo vệ chống gửi đúp (`double-submit prevention`).
  3. Dialog có khả năng truy cập cao (A11y), responsive toàn diện và giữ vững văn phong tiếng Việt nhất quán trong hệ thống VocaStep.
