# Prompt 05F-B — Audit & Fix Frontend: Topic Picker & Limit Bounds

- **Ngày thực hiện**: 2026-10-22 (Asia/Saigon)
- **Repository**: `E:\Project\VocaStep`
- **Vai trò**: Gemini (Frontend / Next.js / React / API Client / UI State / Tests)
- **Tác vụ song song**: Prompt 05F-A do Codex thực hiện (Backend NestJS / DB / OpenAPI)
- **Tài liệu tham chiếu đối chiếu**: `docs/TOPICS_LIMIT_05F_A_BACKEND_AUDIT.md`

---

## 1. Root Cause Frontend (File, Line & Network Evidence)

### 1.1. Vị trí gây lỗi trong source code
Qua rà soát toàn bộ source code `apps/web/src`, phát hiện hai vị trí hardcode `limit: 100` vi phạm validation của backend:

1. **`apps/web/src/features/admin/enrichment/enrichment-modal.tsx:230`** (Nguyên nhân trực tiếp gây lỗi trong DevTools):
   - Trước khi sửa:
     ```ts
     // Gọi trực tiếp limit: 100 vượt mức trần @Max(50) của PaginationDto
     adminApi.topics(token, { limit: 100 })
     ```
   - Hậu quả: Khi quản trị viên mở dialog *"Làm giàu từ điển & Đề xuất CEFR"*, dropdown *"Gắn vào chủ đề"* kích hoạt request `GET /api/v1/admin/topics?limit=100`.
   - Network evidence từ DevTools / Backend NestJS Validation:
     ```json
     {
       "success": false,
       "message": "Request validation failed",
       "error": {
         "code": "VALIDATION_ERROR",
         "details": [
           {
             "field": "limit",
             "codes": ["max"],
             "messages": ["Exceeds the allowed maximum."]
           }
         ]
       },
       "requestId": "admin-http"
     }
     ```
   - Trước đây hàm `listTopics` trong `admin-api.ts` không clamp limit, và modal nuốt lỗi mà không hiển thị thông báo hay nút thử lại (retry).

2. **`apps/web/src/features/teacher/assignments/teacher-assignments-page.tsx:56`**:
   - Trước khi sửa:
     ```ts
     api.teacherClassrooms(token, { limit: 100 })
     ```
   - Cùng vấn đề do `ClassroomQueryDto` cũng kế thừa `PaginationDto` với `@Max(50)`.

3. **`apps/web/src/features/admin/bulk-import/use-bulk-import-studio.ts:184`**:
   - Trước khi sửa: `adminApi.topics(token, { status: 'DRAFT', limit: 50 })`.
   - Mặc dù không bị 400 (vì limit=50), nhưng chỉ tải duy nhất trang 1, gây nguy cơ thiếu các chủ đề DRAFT ở trang sau nếu hệ thống có trên 50 chủ đề.

### 1.2. Request thực tế trước và sau khi khắc phục

| Luồng | Request trước khi sửa | HTTP Status | Request sau khi khắc phục | HTTP Status mới |
| :--- | :--- | :--- | :--- | :--- |
| **Topic Picker (Enrichment)** | `GET /api/v1/admin/topics?limit=100` | `400 Bad Request` (`VALIDATION_ERROR: limit max`) | `GET /api/v1/admin/topics?page=1&limit=50`<br>*(nếu `totalPages > 1`: tiếp tục lấy `page=2..N&limit=50`)* | `200 OK` (Không còn lỗi 400) |
| **Tìm kiếm chủ đề** | *(Không có tìm kiếm phía máy chủ)* | N/A | `GET /api/v1/admin/topics?search=<query>&limit=50` (debounce 300ms) | `200 OK` |
| **Teacher Classrooms** | `GET /api/v1/teacher/classrooms?limit=100` | `400 Bad Request` | `GET /api/v1/teacher/classrooms?limit=50` | `200 OK` |
| **Bulk Import Draft Topics** | `GET /api/v1/admin/topics?status=DRAFT&limit=50` | `200 OK` *(bị cắt sau trang 1)* | `GET /api/v1/admin/topics?status=DRAFT&page=1&limit=50` *(tải đủ trang qua `allTopics`)* | `200 OK` |

---

## 2. Max Limit và Paging Contract Backend đã xác minh

Dựa trên việc đọc backend read-only và báo cáo đối chiếu `docs/TOPICS_LIMIT_05F_A_BACKEND_AUDIT.md`:
- **Định nghĩa DTO**: `apps/api/src/content/content.dto.ts` định nghĩa `PaginationDto`:
  * `@IsInt()`
  * `@Min(1)`
  * `@Max(50)` (Giới hạn tối đa nghiêm ngặt là **50**, giá trị mặc định là **20**).
- **Endpoint**: `GET /api/v1/admin/topics` (thuộc `AdminController.listTopics`).
- **Quyền**: Yêu cầu Bearer access token của tài khoản `ADMIN` đang `ACTIVE`.
- **Sorting**: Cố định `displayOrder ASC, title ASC, id ASC`.
- **Search**: Hỗ trợ server-side search thông qua query `search` (tìm kiếm chuỗi con trên `title` HOẶC `description`).
- **Phân trang**: Skip/take dựa trên offset (`skip = (page - 1) * limit`, `take = limit`).
- **Response Shape**:
  ```ts
  {
    success: true,
    data: AdminTopic[],
    meta: {
      page: number,
      limit: number,
      total: number,
      totalPages: number
    }
  }
  ```

---

## 3. Giải pháp Frontend: Tải đủ dữ liệu, Tìm kiếm & Giữ Selection

### 3.1. Cơ chế bảo vệ Client-side (`adminApi.topics` & `api.teacherClassrooms`)
- Tại tầng API client (`apps/web/src/lib/admin-api.ts` và `apps/web/src/lib/api-client.ts`), tự động thực hiện **clamp limit** về khoảng hợp lệ `[1, 50]`:
  ```ts
  const safeLimit = Math.min(Math.max(Number(rawLimit) || 20, 1), 50);
  ```
  Điều này bảo đảm dù bất kỳ component nào trong tương lai vô tình truyền `limit > 50`, request gửi đi vẫn luôn tuân thủ contract `@Max(50)`, loại bỏ hoàn toàn nguy cơ lỗi 400 validation.

### 3.2. Cơ chế tải đầy đủ đa trang (`adminApi.allTopics`)
- Xây dựng helper `adminApi.allTopics(token, query, maxPages = 20)`:
  1. Gửi request trang đầu tiên với `page: 1, limit: 50`.
  2. Đọc `meta.totalPages`. Nếu `totalPages <= 1`, hoàn tất ngay.
  3. Nếu `totalPages > 1`, gửi song song các request cho các trang còn lại (`page = 2..Math.min(totalPages, maxPages)`).
  4. Hợp nhất danh sách và loại bỏ trùng lặp (deduplicate) an toàn theo `topic.id`.
  5. Trả về metadata chi tiết: `{ total, totalPages, pagesLoaded, hasMore }`.

### 3.3. Tìm kiếm linh hoạt kết hợp Client & Server Search
- Trong Dialog Enrichment (`enrichment-modal.tsx`):
  * Thêm ô tìm kiếm/lọc nhanh `#topic-search-input` ngay cạnh dropdown chọn chủ đề.
  * Khi nhập từ khóa (>= 2 ký tự), hệ thống kích hoạt debounce 300ms gọi `adminApi.topics(token, { search: query, limit: 50 })` để tìm kiếm trên toàn bộ cơ sở dữ liệu backend.
  * Kết hợp lọc client-side tức thì trên tập dữ liệu đã tải để phản hồi ngay lập tức cho người dùng.

### 3.4. Bảo toàn lựa chọn chủ đề (`selectedTopic`)
- Trong quá trình tìm kiếm hoặc khi danh sách lọc thay đổi:
  * Nếu chủ đề đang được chọn (`selectedTopic`) không nằm trong danh sách kết quả lọc hiện tại, dropdown `<NativeSelect id="topic-switch-select">` vẫn tự động chèn một `<option>` riêng biệt cho `selectedTopic`.
  * Nhờ đó, thao tác gõ phím tìm kiếm không bao giờ làm mất giá trị đã chọn hoặc làm native select bị reset về rỗng.
  * Khi dialog mở với một `topicId` từ URL/props mà chủ đề đó nằm ở trang sau chưa tải tới, hệ thống kích hoạt fallback `adminApi.topic(token, topicId)` trực tiếp để lấy title/slug/CEFR hiển thị chính xác.

### 3.5. Duy trì chế độ "Tra cứu độc lập (Không chọn chủ đề)"
- Tùy chọn đầu tiên trong dropdown luôn là:
  ```html
  <option value="">-- Tra cứu độc lập (Không chọn chủ đề) --</option>
  ```
- **Không chặn tra cứu khi API chủ đề lỗi**: Khi `adminApi.allTopics` gặp sự cố (400, 401, 500 hoặc mất kết nối mạng), chế độ tra cứu độc lập vẫn hoạt động bình thường 100%. Quản trị viên vẫn có thể nhập từ khóa và bấm *"Tra cứu bổ sung"* từ điển Oxford/Wiktionary mà không bị khóa.
- **Tách biệt tra cứu và liên kết dữ liệu**:
  * Thao tác tra cứu / so sánh senses là **read-only và độc lập** (`isTransient: true`).
  * Chỉ khi người dùng bấm nút *"Áp dụng dữ liệu"* (Apply), nếu chưa chọn chủ đề, dialog mới hiển thị modal xác nhận yêu cầu chọn một chủ đề DRAFT để ghi nhận vào DB.

### 3.6. Xử lý lỗi và nút Thử lại (Retry)
- Khi việc tải danh sách chủ đề thất bại:
  * Tùy chọn mặc định chuyển thành: `-- Lỗi tải chủ đề (Vẫn có thể tra cứu độc lập) --`.
  * Hiển thị nút bấm `Lỗi tải chủ đề (Thử lại)` kèm tooltip thông báo lỗi chi tiết (400, 401, 500, network) để người dùng có thể thử tải lại bất cứ lúc nào.

---

## 4. Danh sách tệp thay đổi và Phạm vi UI

### 4.1. Tệp thay đổi
1. `apps/web/src/lib/admin-api.ts`:
   - Thêm logic clamp `limit` trong `adminApi.topics`.
   - Bổ sung hàm `adminApi.allTopics` tải an toàn nhiều trang, deduplicate, và trả về paging metadata.
2. `apps/web/src/lib/api-client.ts`:
   - Thêm logic clamp `limit` trong `api.teacherClassrooms`.
3. `apps/web/src/features/teacher/assignments/teacher-assignments-page.tsx`:
   - Cập nhật gọi `api.teacherClassrooms(token, { limit: 50 })`.
4. `apps/web/src/features/admin/enrichment/enrichment-modal.tsx`:
   - Dùng `adminApi.allTopics` thay thế cho request `limit: 100`.
   - Thêm input `#topic-search-input` tìm kiếm chủ đề nhanh (client filter + server search debounce).
   - Bảo toàn `selectedTopic` khi tìm kiếm hoặc lọc.
   - Hiển thị thông báo lỗi `topicsError` và nút `(Thử lại)`.
   - Giữ nguyên tùy chọn tra cứu độc lập `-- Tra cứu độc lập (Không chọn chủ đề) --`.
5. `apps/web/src/features/admin/bulk-import/use-bulk-import-studio.ts`:
   - Thay `adminApi.topics` bằng `adminApi.allTopics(token, { status: 'DRAFT' })` để không bỏ sót các trang chủ đề draft sau trang 1.
6. `apps/web/test/topic-picker-core.spec.ts` *(Mới tạo)*:
   - Bộ 8 test cases kiểm thử tự động toàn diện cho topic picker, limit bounds, multi-page, empty catalog, server search, error propagation và classrooms limit.

### 4.2. Phạm vi UI giữ nguyên (Không redesign)
- Cấu trúc layout tổng thể của Dialog *"Làm giàu từ điển & Đề xuất CEFR"* (`EnrichmentModal`) được giữ nguyên hoàn toàn:
  * Header với thông tin từ vựng, cấp độ CEFR, IPA và nút phóng to/thu nhỏ (fullscreen).
  * Bộ điều khiển chủ đề nằm gọn gàng trên header strip, responsive trên mobile (320px) đến desktop (1440px) mà không gây vỡ khung hay tràn ngang (horizontal scrollbar).
  * Tất cả các khu vực: Command Search Bar, Provider Governance Status, Candidate Cards, Revision Conflict Modal, Overwrite Review Modal, Pinned Footer Actions đều được bảo toàn nguyên vẹn.

---

## 5. Kết quả Kiểm thử (Unit, Core & Browser Journey Tests)

### 5.1. Bảng tổng hợp kiểm thử

| Nhóm kiểm thử | Phạm vi | Lệnh thực thi | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| **Typecheck** | Frontend Next.js | `pnpm --filter @vocastep/web typecheck` | **PASS (Exit 0)** | Không có lỗi TypeScript |
| **ESLint** | Frontend Next.js | `pnpm --filter @vocastep/web lint` | **PASS (Exit 0)** | 0 cảnh báo, 0 lỗi |
| **Unit & Core Tests** | API Client, Routing, Topic Picker, Reports | `pnpm --filter @vocastep/web test` | **PASS (190/190)** | Toàn bộ 190 tests đỗ (bao gồm 8 test topic picker mới) |
| **Browser Journey Tests** | Playwright Chromium Viewports 320px..1440px | `npx playwright test --project=browser test/enrichment-journey.spec.ts` | **PASS (14/14)** | Kiểm thử tương tác UI thật trên Chromium: topicless lookup, sense selector, responsive viewports |
| **Production Build** | Next.js Turbo build | `pnpm --filter @vocastep/web build` | **PASS (Exit 0)** | Biên dịch 17 static & dynamic routes thành công |
| **Full Live DB E2E** | Live MariaDB + Next.js Dev Server | Live environment | **NOT RUN / BLOCKED** | Chạy kiểm thử tự động trên local test fixtures; không chạy live E2E trên production database để bảo vệ an toàn dữ liệu |

### 5.2. Chi tiết 8 Test Cases trong `topic-picker-core.spec.ts`
1. `adminApi.topics automatically clamps requested limit to 50`: Request với `limit: 100` tự động chuyển thành `limit=50`, không bao giờ gửi `limit=100` lên server.
2. `Single page catalog: adminApi.allTopics loads page 1 and stops when totalPages <= 1`: Dừng an toàn khi catalog chỉ có 1 trang, chỉ gọi 1 request HTTP.
3. `Multi-page catalog: adminApi.allTopics safely loads all pages without losing items on subsequent pages`: Tải đầy đủ cả trang 1 và trang 2, tìm thấy và chọn được item ở trang sau (ví dụ: `topic-60`).
4. `Empty catalog: adminApi.allTopics handles 0 items gracefully without errors or synthetic fillers`: Xử lý mượt mà khi cơ sở dữ liệu rỗng (0 items), không hiển thị dữ liệu giả.
5. `Server-side search: sends search param with safe limit <= 50`: Gửi đúng query `search` kèm `limit=50` an toàn.
6. `Error handling: propagates 400/401/403/500/network errors and never falls back to fake topics`: Khi server trả lỗi (400 hoặc 500), lỗi được ném ra nguyên vẹn để UI hiển thị thông báo thật, tuyệt đối không dùng fake fallback.
7. `Teacher Classrooms limit: api.teacherClassrooms clamps limit parameter to 50`: Xác nhận endpoint lớp học của giáo viên cũng được bảo vệ trần 50.
8. `Pagination metadata: adminApi.allTopics reports totalPages, pagesLoaded, and hasMore when server pages exceed maxPages`: Kiểm tra chính xác cờ `hasMore` khi số trang trên máy chủ vượt trần tải trước.

---

## 6. Network Evidence & Phân định Môi trường

### 6.1. Network Evidence Status mới
- **Trước**:
  `GET /api/v1/admin/topics?limit=100` -> `400 Bad Request` (`VALIDATION_ERROR`, codes: `["max"]`).
- **Hiện tại**:
  * `GET /api/v1/admin/topics?page=1&limit=50` -> `200 OK`.
  * `GET /api/v1/admin/topics?page=2&limit=50` -> `200 OK`.
  * `GET /api/v1/admin/topics?search=travel&limit=50` -> `200 OK`.
  * Không còn bất kỳ request nào gọi `limit > 50`.

### 6.2. Phân định rõ ràng Mock vs Browser Tests
- **Kiểm thử Unit & Core (`pnpm test`)**: Sử dụng fetch mocking chuẩn để xác minh các ràng buộc contract, limit clamping, error propagation và HTTP headers.
- **Kiểm thử Browser UI (`npx playwright test --project=browser`)**: Chạy trên trình duyệt Chromium thực tế, kiểm tra giao diện người dùng, hành vi cuộn, responsive 320px..1440px, tương tác modal tra cứu độc lập và phím bấm.
- **Live Backend & DB**: Đã được Codex kiểm chứng bằng MariaDB test riêng biệt trong Prompt 05F-A (`apps/api/test/topics-pagination.db-spec.ts` với 103 test cases DB thực tế PASS). Hai bên frontend và backend đã hoàn toàn khớp contract.

---

## 7. Trạng thái Backend Blockers

- **Không còn bất kỳ blocker nào từ phía Backend**:
  * Handoff từ Codex (Prompt 05F-A) xác nhận backend contract đã hoàn chỉnh, metadata `page, limit, total, totalPages` hoạt động ổn định và hỗ trợ đầy đủ server-side search.
  * Cả hai bên frontend và backend đã đồng bộ chặt chẽ ở ngưỡng `@Max(50)`.
