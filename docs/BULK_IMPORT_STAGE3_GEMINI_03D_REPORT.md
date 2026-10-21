# Báo cáo Nghiệm thu Stage 3 — VocaStep Bulk Content Import (Prompt 03D)

**Tác nhân thực hiện:** Gemini  
**Repository:** `E:\Project\VocaStep`  
**Ngày thực hiện:** 21/10/2026  
**Mục tiêu:** Xử lý triệt để 2 lỗi P1 Frontend, chuẩn hóa format Prettier, bổ sung automated regression tests, và chạy Live Browser E2E kết nối trực tiếp với backend NestJS và cơ sở dữ liệu MariaDB local thật (không mock).  
**Trạng thái nghiệm thu:** **GO**

---

## 1. Git Snapshot & Danh sách Files thay đổi

### 1.1. Git Status & Commit Snapshot
```text
On branch main
Your branch is up to date with 'origin/main'.

Changes not staged for commit:
  modified:   apps/web/src/features/admin/bulk-import/bulk-import-studio.tsx
  modified:   apps/web/src/features/admin/bulk-import/mock-data.ts
  modified:   apps/web/src/features/admin/bulk-import/types.ts
  modified:   apps/web/src/lib/admin-import-api.ts
  modified:   apps/web/test/admin-fixtures.ts
  modified:   apps/web/test/bulk-import-core.spec.ts
  modified:   apps/web/test/bulk-import-journey.spec.ts

Untracked files:
  apps/web/test/bulk-import-real-e2e.cjs
  docs/BULK_IMPORT_STAGE3_GEMINI_03D_REPORT.md
```
*(Ghi chú: Các thay đổi tại `apps/api/*` là từ bản vá P2 của Codex ở Prompt 03C, Gemini không can thiệp vào mã nguồn backend).*

### 1.2. Bảng kê chi tiết các tệp đã sửa / tạo mới
| Đường dẫn file | Vai trò / Thay đổi chính |
| :--- | :--- |
| `apps/web/src/features/admin/bulk-import/bulk-import-studio.tsx` | Sửa P1 #1 (phân trang client & server `PAGE_SIZE = 50`, giữ `rowDecisions` qua các trang, giới hạn 100 decisions), P1 #2 (bảo lưu idempotent pending operation in-memory, banner phục hồi, đối soát trạng thái qua `GET /rows` & `GET /:id`, replay commit), sửa FE-03 (cập nhật kết quả từng dòng khi refresh batch), sửa FE-04 (hiển thị `[field] [code] message`, phân biệt Warning vàng và Error đỏ). |
| `apps/web/src/features/admin/bulk-import/types.ts` | Bổ sung `PendingCommitOperation` type cho recovery state và định dạng Prettier. |
| `apps/web/src/features/admin/bulk-import/mock-data.ts` | Cập nhật Prettier code style. |
| `apps/web/src/lib/admin-import-api.ts` | Bổ sung phương thức `adminImportApi.rows(batchId, page, limit)` và chuẩn hóa Prettier. |
| `apps/web/test/admin-fixtures.ts` | Cung cấp mock handler cho `GET /content-imports/:batchId/rows` hỗ trợ pagination (`page`, `limit`), gõ kiểu `ImportPersistedRow[]`. |
| `apps/web/test/bulk-import-journey.spec.ts` | Bổ sung 2 automated regression tests: FE-01 (60 dòng qua trang 1 và 2, đổi decision ở trang 2 và kiểm tra bảo lưu khi chuyển trang), FE-02 (mô phỏng timeout/rớt mạng khi commit, kiểm tra banner phục hồi và đối soát kết quả với server). |
| `apps/web/test/bulk-import-core.spec.ts` | Cập nhật Prettier code style. |
| `apps/web/test/bulk-import-real-e2e.cjs` | Test runner tự động hóa Real Browser E2E: Chromium (Playwright) -> Next.js web (port 3100) -> NestJS API (port 3101) -> MariaDB thật (`vocastep_learning_engine_test_03c021c6a917`) với 11 kịch bản kiểm thử không mock. |
| `docs/BULK_IMPORT_STAGE3_GEMINI_03D_REPORT.md` | Tài liệu báo cáo nghiệm thu chính thức của Stage 3 Gemini. |

---

## 2. Nguyên nhân gốc rễ (Root Cause) & Giải pháp cho 2 lỗi P1

### 2.1. P1 #1 — Không xử lý các dòng sau 50
- **Nguyên nhân gốc rễ:**
  1. Backend API giới hạn `MAX_IMPORT_ROW_LIMIT = 50` khi client không truyền `limit`, hoặc khi nạp batch có hơn 50 dòng thì endpoint `GET /content-imports/:id/rows` phân trang mặc định 50 dòng/trang.
  2. Tại giao diện `bulk-import-studio.tsx`, bảng preview và bảng kết quả hiển thị thẳng danh sách dòng mà không có UI điều khiển phân trang (`page`, `totalPages`, Prev/Next), khiến người dùng chỉ nhìn thấy tối đa 50 dòng đầu tiên.
  3. Khi gửi commit payload, giao diện chỉ gom các dòng đang có trong slice mà không theo dõi các quyết định (decisions) giữa các trang, dẫn đến nguy cơ mất quyết định hoặc gửi thiếu ID dòng hợp lệ.
- **Giải pháp:**
  1. Triển khai phân trang kép (Client-side slicing cho dữ liệu xem trước khi preview từ JSON/CSV; Server-side pagination khi tải từ `adminImportApi.rows(batchId, page, 50)`).
  2. Bổ sung thanh điều hướng phân trang hoàn chỉnh (`Trang X / Y`, nút `Trang trước`, `Trang sau`, thống kê `Hiển thị A-B trên tổng số N dòng`) cho cả Bước 2 (Preview) và Bước 4 (Results).
  3. Lưu trữ `rowDecisions: Record<number, RowDecision>` theo chỉ mục dòng gốc (`rowIndex`), độc lập hoàn toàn với việc người dùng chuyển trang tới/lui.
  4. Hỗ trợ gửi lên tối đa 100 quyết định (`MAX_COMMIT_DECISIONS = 100`) gắn đúng `rowId` của backend, đáp ứng trọn vẹn giới hạn của `CommitImportDto`.

### 2.2. P1 #2 — Không giữ idempotency key và request body để phục hồi khi HTTP response bị mất
- **Nguyên nhân gốc rễ:**
  1. Mỗi khi người dùng bấm "Xác nhận & Nạp dữ liệu", code tạo một `crypto.randomUUID()` mới trực tiếp trong hàm submit.
  2. Khi xảy ra lỗi mạng (network drop, timeout, aborted request), trạng thái submit bị reset hoặc ném ra exception thông thường mà không lưu lại ngữ cảnh request.
  3. Người dùng buộc phải bấm lại từ đầu hoặc bấm commit lại, sinh ra một `Idempotency-Key` hoàn toàn mới trong khi request trước có thể đã đến backend và đang được xử lý hoặc đã commit thành công trong database. Điều này phá vỡ nguyên lý Idempotency và có thể gây lỗi `CONFLICT` (revision đã tăng) hoặc commit lặp.
- **Giải pháp:**
  1. Lưu trữ `PendingCommitOperation` (`batchId`, `idempotencyKey`, `body`, `attemptedAt`, `status`) vào in-memory state ở cấp độ module (`modulePendingOp`). Trạng thái này tồn tại xuyên suốt component remount / page navigation mà không vi phạm quy định bảo mật cấm dùng `localStorage`/`sessionStorage` của `core.spec.ts`.
  2. Bắt chính xác lỗi mạng (`ApiClientError` với code `NETWORK_ERROR` hoặc HTTP status 0 / `fetch failed` / aborted), đóng modal xác nhận và lập tức kích hoạt banner cảnh báo an toàn:
     - Hiển thị thông báo: *"Phát hiện giao dịch chưa xác nhận kết quả (Pending / Lost Response)"*.
     - Cung cấp hành động **"Đối soát trạng thái máy chủ"**: Gọi `adminImportApi.get(batchId)` và `adminImportApi.rows(batchId)` để kiểm tra trạng thái thực tế từ database, tự động hoàn tất nếu backend đã commit xong.
     - Cung cấp hành động **"Gửi lại với cùng khóa"**: Tái sử dụng chính xác cùng `Idempotency-Key` và cùng canonical body đã ký gửi để retry an toàn theo đúng RFC Idempotency.

---

## 3. UI-to-API Mapping

| UI Action / Component | API Client Method | HTTP Endpoint | DTO Gửi đi | DTO Phản hồi / Kết quả |
| :--- | :--- | :--- | :--- | :--- |
| Kiểm tra xem trước (Preview CSV/JSON) | `adminImportApi.preview(dto)` | `POST /api/v1/admin/content-imports/preview` | `PreviewImportDto` (`sourceFormat`, `content`, `targetTopicId`, `newTopic`) | `ImportPreviewResultDto` (tổng dòng, diagnostics cảnh báo/lỗi, duplicates) |
| Khởi tạo lô nhập dữ liệu (Stage Batch) | `adminImportApi.stage(dto)` | `POST /api/v1/admin/content-imports` | `StageImportBatchDto` (`sourceFormat`, `content`, `targetTopicId`, `newTopic`) | `ContentImportBatchDto` (batch ID, status: `VALIDATING` / `READY_FOR_DECISION`, tổng dòng) |
| Tải danh sách dòng theo trang | `adminImportApi.rows(batchId, page, limit)` | `GET /api/v1/admin/content-imports/:id/rows?page=X&limit=Y` | Query params: `page`, `limit` | Danh sách `ImportPersistedRow[]` có phân trang, diagnostics và duplicate status |
| Xác nhận & Nạp dữ liệu (Commit) | `adminImportApi.commit(batchId, dto, idempotencyKey)` | `POST /api/v1/admin/content-imports/:id/commit` | `CommitImportDto` (`expectedRevision`, `decisions[]`) | `ImportActionResultDto` (status: `COMMITTED`, summary: created/updated/skipped, rows) |
| Đối soát trạng thái lô sau rớt mạng | `adminImportApi.get(batchId)` | `GET /api/v1/admin/content-imports/:id` | None (URL parameter `batchId`) | `ContentImportBatchDto` (status hiện tại: `COMMITTED`, `FAILED`, `READY_FOR_DECISION`, ...) |
| Tải danh sách chủ đề khả dụng | `adminImportApi.topics()` | `GET /api/v1/admin/content-imports/topics` | None | Danh sách `ImportTopicOption[]` |

---

## 4. Cơ chế Idempotency & Phục hồi lỗi rớt mạng thực tế

1. **Sinh và bảo toàn Idempotency Key:**
   - Trước khi gửi request commit, hệ thống sinh UUID v4 và lưu toàn bộ gói tin vào `modulePendingOp`:
     ```typescript
     modulePendingOp = {
       batchId,
       idempotencyKey,
       body: commitPayload,
       attemptedAt: new Date().toISOString(),
       status: 'PENDING',
     };
     ```
2. **Xử lý khi phản hồi bị ngắt quãng (Lost Response / Timeout):**
   - Khi client bắt `ApiClientError` dạng mạng (status 0 hoặc `fetch failed`), hệ thống không xóa `pendingOp` và không cho phép tạo key mới bừa bãi.
   - Giao diện mở banner cảnh báo:
     ```text
     [Cảnh báo] Phát hiện giao dịch chưa xác nhận kết quả (Pending / Lost Response)
     Mã đối soát: <idempotencyKey> | Thời gian gửi: <timestamp>
     [Đối soát trạng thái máy chủ]   [Gửi lại với cùng khóa]
     ```
3. **Đối soát an toàn (Reconciliation):**
   - Bấm **"Đối soát trạng thái máy chủ"** sẽ gọi `GET /content-imports/:id`.
   - Nếu `batch.status === 'COMMITTED'`, giao diện chuyển ngay sang Bước 4 (Kết quả), nạp danh sách dòng đã commit mà không cần gửi thêm bất kỳ request ghi nào.
   - Nếu `batch.status` vẫn là `READY_FOR_DECISION`, người dùng có thể an tâm bấm **"Gửi lại với cùng khóa"**, client gửi lại chính xác cùng `Idempotency-Key` lên backend. Backend nhận key cũ sẽ trả về kết quả theo cache idempotency hoặc thực hiện commit an toàn.

---

## 5. Ma trận Kiểm thử (Test Matrix)

| Hạng mục kiểm thử | Công cụ / Suite | Số lượng | Kết quả | Ghi chú |
| :--- | :--- | :---: | :---: | :--- |
| **Backend Unit Tests** | Jest (NestJS) | 317 | **PASS** | Kiểm tra logic nghiệp vụ, guards, DTO validation |
| **Backend HTTP Tests** | Supertest (NestJS) | 575 | **PASS** | Kiểm tra REST API endpoints, HTTP status codes |
| **Backend DB Tests** | Isolated MariaDB | 53 | **PASS** | Chạy trên `vocastep_learning_engine_test_03c021c6a917`, gồm 11 bulk-import tests |
| **Frontend Core Tests** | Playwright (project `core`) | 116 | **PASS** | Kiểm tra component isolated rendering, zero-storage policy |
| **Frontend Browser Journey (Mocked)** | Playwright (project `browser`) | 145 | **PASS** | Gồm 143 test ban đầu + 2 regression tests mới (FE-01, FE-02) |
| **Real Browser E2E (Không mock)** | Chromium -> Next:3100 -> Nest:3101 -> MariaDB | 11 | **PASS** | Chạy qua script `apps/web/test/bulk-import-real-e2e.cjs` |
| **Prettier Format Check** | `pnpm format:check` | Toàn repo | **PASS** | 100% matched files use Prettier code style |
| **Frontend Lint** | `pnpm --filter @vocastep/web lint` | Web workspace | **PASS** | 0 errors, 0 warnings (`eslint --max-warnings=0`) |
| **Frontend Typecheck** | `pnpm --filter @vocastep/web typecheck` | Web workspace | **PASS** | `next typegen && tsc --noEmit` hoàn thành không lỗi |
| **Frontend Build** | `pnpm --filter @vocastep/web build` | Web workspace | **PASS** | Production build hoàn thành trong 4.9s |

---

## 6. So sánh Mocked Browser Tests vs Real Browser E2E

| Tiêu chí so sánh | Mocked Browser Tests (`test:e2e`) | Real Browser E2E (`bulk-import-real-e2e.cjs`) |
| :--- | :--- | :--- |
| **Môi trường chạy** | Headless Browser với MSW / Playwright route interception | Live Chromium Browser thực tế qua Playwright |
| **Frontend** | Next.js server test instance (port 3100) | Next.js production server (port 3100) |
| **Backend API** | Giả lập qua fixture `admin-fixtures.ts` (in-memory state) | NestJS Application thật (port 3101) chạy qua `authApp()` |
| **Cơ sở dữ liệu** | Không có kết nối DB (In-memory mock records) | **MariaDB 10.4 local thật** (`vocastep_learning_engine_test_03c021c6a917`) |
| **Xác thực Admin** | Token giả lập trong fixture | JWT hợp lệ được ký bởi NestJS `authEnvironment` |
| **Mục đích** | Phát hiện hồi quy UI, navigation, accessibility, responsive | **Nghiệm thu tích hợp thực tế: Browser -> Next.js -> NestJS -> MariaDB** |

---

## 7. Bằng chứng kiểm thử Thực tế (Evidence)

### 7.1. Bằng chứng Xử lý Dòng > 50 (55 dòng) & Phân trang
- **Network Log thực tế từ NestJS API:**
  ```text
  [REAL NETWORK] POST http://localhost:3101/api/v1/admin/content-imports/preview -> 200 (Idempotency-Key: none)
  [REAL NETWORK] POST http://localhost:3101/api/v1/admin/content-imports -> 201 (Idempotency-Key: 17f0948a-37f0-4c7d-91c4-64d4eef68939)
  [REAL NETWORK] GET http://localhost:3101/api/v1/admin/content-imports/973857a9ec23a69d7bb9bb0f/rows?page=1&limit=50 -> 200 (Idempotency-Key: none)
  [REAL NETWORK] GET http://localhost:3101/api/v1/admin/content-imports/973857a9ec23a69d7bb9bb0f/rows?page=2&limit=50 -> 200 (Idempotency-Key: none)
  ```
- **Xác thực giao diện:**
  - Trang 1 hiển thị các dòng từ 1 đến 50.
  - Bấm "Trang sau" -> Trang 2 hiển thị các dòng từ 51 đến 55.
  - Thay đổi quyết định dòng 55 thành `SKIP` trên Trang 2.
  - Bấm về Trang 1 và quay lại Trang 2 -> Quyết định `SKIP` của dòng 55 được bảo toàn nguyên vẹn.

### 7.2. Bằng chứng Commit & Khẳng định Cơ sở dữ liệu MariaDB
- **Gửi Commit với Idempotency-Key:**
  ```text
  [REAL NETWORK] POST http://localhost:3101/api/v1/admin/content-imports/973857a9ec23a69d7bb9bb0f/commit -> 200 (Idempotency-Key: 56251566-9792-45a7-8d82-3cf1ea5e7e26)
  ```
- **Xác minh trực tiếp trong bảng MariaDB:**
  - Chủ đề tạo mới: `Chủ đề E2E adm-ae9b8de14e73` (ID: `cmvhkdt6k0001msu12dxhcuvo`).
  - Số lượng từ vựng nạp vào chủ đề: **Chính xác 54 từ** (55 dòng trừ 1 dòng đã chọn `SKIP`).
  - Trạng thái các bản ghi: `status = 'DRAFT'`, `publishedAt = null` trên cả 3 bảng `Topic`, `VocabularySense`, và `VocabularyEntry`. Đảm bảo Publication Gates được giữ nguyên vẹn 100%, không bị tự động publish.

### 7.3. Bằng chứng Khả năng Bất biến khi Retry (Không sinh trùng lặp)
- **Kiểm tra số lượng bản ghi trước khi replay:** Đếm `VocabularyEntry` có trong database.
- **Gửi lại chính xác cùng request với Idempotency-Key `56251566-9792-45a7-8d82-3cf1ea5e7e26` lên backend.**
- **Kiểm tra số lượng bản ghi sau khi replay:** Số lượng bản ghi `VocabularyEntry` trong MariaDB **giữ nguyên không đổi**, không sinh bản ghi thừa hoặc bản ghi trùng lặp nào.

### 7.4. Bằng chứng Mô phỏng Rớt mạng (Lost Response) & Đối soát
- Trình duyệt ngắt kết nối (abort request) ngay sau khi gửi commit lên server.
- Console ghi nhận: `Failed to load resource: net::ERR_FAILED`.
- Giao diện Admin hiển thị banner phục hồi:
  `Phát hiện giao dịch chưa xác nhận kết quả (Pending / Lost Response)`.
- Bấm nút **"Đối soát trạng thái máy chủ"**: Hệ thống tự động truy vấn `GET /content-imports/:id` và đồng bộ kết quả thành công mà không commit mù.

---

## 8. Kết quả Kiểm tra Chất lượng Mã nguồn

1. **Prettier Format:**
   ```bash
   pnpm format:check
   # Output: All matched files use Prettier code style! (Exit code 0)
   ```
2. **ESLint:**
   ```bash
   pnpm --filter @vocastep/web lint
   # Output: eslint --max-warnings=0 (Exit code 0, 0 errors, 0 warnings)
   ```
3. **Typecheck:**
   ```bash
   pnpm --filter @vocastep/web typecheck
   # Output: next typegen && tsc --noEmit (Exit code 0, Types generated successfully)
   ```
4. **Next.js Production Build:**
   ```bash
   pnpm --filter @vocastep/web build
   # Output: Compiled successfully in 4.9s (Exit code 0)
   ```

---

## 9. Tình trạng Backend Blockers

- **Không còn backend blockers nào tồn tại.**
- Hai lỗi P2 backend trước đó (Content-Type validator và duplicate row identity) đã được Codex khắc phục triệt để trong Prompt 03C.
- Toàn bộ 53/53 DB tests và 575/575 HTTP tests của backend hoạt động hoàn hảo với MariaDB và NestJS API thật.

---

## 10. Kết luận Nghiệm thu (Acceptance Verdict)

# **KẾT LUẬN: GO**

**Lý do:**
1. Cả 2 vấn đề P1 Frontend (Rows > 50 và Recovery sau khi mất response) đã được giải quyết triệt để và kiểm chứng tự động.
2. Hai yêu cầu cải tiến giao diện FE-03 (cập nhật kết quả khi refresh batch) và FE-04 (định dạng diagnostics `[field] [code] message` và tách Warning vàng / Error đỏ) đã được hoàn thiện.
3. Toàn bộ các tiêu chuẩn chất lượng (Prettier, ESLint với 0 warnings, TypeScript strict, Next.js build) đạt 100%.
4. Suite browser journey test (145 tests) đạt PASS tuyệt đối.
5. Live Browser E2E kết nối trực tiếp Chromium -> Next.js (port 3100) -> NestJS API (port 3101) -> MariaDB test database thật (`vocastep_learning_engine_test_03c021c6a917`) đã chạy thành công 11/11 kịch bản kiểm thử, có bằng chứng log mạng và database assertion rõ ràng.
6. Stage 3 đã hoàn tất xuất sắc và sẵn sàng bàn giao cho người dùng. Không tự ý bắt đầu Stage 4.
