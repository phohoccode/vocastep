# Báo cáo Audit & Sửa lỗi UX Media Studio — VocaStep Prompt 04M-B (Gemini)

- **Agent:** Gemini (Workstream: Frontend/UI/UX, Frontend API Client, Accessibility, Responsive/Browser Tests)
- **Ngày hoàn thành:** 2026-10-21
- **Phạm vi:** `/admin/content/media` (Media Studio), modal components, multi-field search, responsive reflow, and Playwright verification suites.
- **Tình trạng tích hợp backend:** Đã đối chiếu hoàn toàn với backend contract tại `docs/MEDIA_STUDIO_04M_API_CONTRACT.md` và implementation của Codex tại `apps/api/src/admin/admin.service.ts`.

---

## 1. Nguyên nhân gốc rễ (Root Causes) và các vị trí tràn ngang (Horizontal Overflow)

Trước khi tiến hành sửa đổi, trang `/admin/content/media` gặp các lỗi bố cục nghiêm trọng sau trên thiết bị di động (320px – 768px):

1. **Hai khối form lớn chiếm dụng không gian phía trên danh sách:**
   - Khối upload tệp và khối tạo metadata dài hơn 15 trường luôn hiển thị thường trực (`static block`), đẩy danh sách media ra ngoài màn hình đầu tiên (below the fold) ngay cả trên màn hình desktop.
2. **Horizontal Overflow trên Media Cards tại Viewport < 768px:**
   - Thẻ `MediaCard` được thiết kế lưới cố định `grid-cols-12` với cột preview chiếm 5 cột và cột form metadata chiếm 7 cột mà không có breakpoint stack cho màn hình hẹp (`< 1024px`).
   - Các chuỗi văn bản dài (Media UUID `0272...`, URL HTTPS đầy đủ, Storage key S3, chuỗi Attribution bản quyền) không được khai báo `min-w-0` hoặc `overflow-wrap: anywhere` (`break-all`), khiến thẻ card bị nở rộng theo chiều ngang vượt quá 320px/375px/390px.
   - Nút hành động "Duyệt media" và "Từ chối / thu hồi" cùng các nút copy/preview nằm trong container flexbox không cho phép wrap (`flex-nowrap`), gây cắt mất nút và tạo thanh cuộn ngang trang.
3. **Bộ lọc tĩnh và thiếu thanh tìm kiếm đa trường:**
   - Trước đây trang chỉ có 2 dropdown select (Loại & Trạng thái), không có ô search theo từ khóa, khiến quản trị viên không thể tra cứu nhanh theo Media ID, alt text, giọng đọc, tác giả hay giấy phép.
4. **Tiêu đề kỹ thuật khó hiểu:**
   - Tiêu đề card chỉ hiển thị thô `AUDIO · 0272338f-b98a-...` hoặc `IMAGE · ...` mà không làm nổi bật mô tả ngữ nghĩa (Alt text của ảnh, hoặc thông tin ngôn ngữ/giọng đọc của audio).

---

## 2. So sánh Before / After UX

| Tiêu chí | Trước khi sửa (Before) | Sau khi hoàn thiện (After) |
|---|---|---|
| **Vùng tạo media trên đỉnh trang** | 2 khối form dài thường trực chiếm >1200px chiều dọc, người dùng phải cuộn sâu mới thấy danh sách media. | Thanh toolbar "Thêm media & tải tệp" nhỏ gọn (cao ~70px) với 3 action buttons rõ ràng: Nút chính "Tải tệp ảnh / âm thanh" (toggle panel), Nút thứ cấp "Tạo metadata media" (mở dialog), và "Tìm phiên upload cần dọn" (mở modal popup). |
| **Form tạo metadata** | Nằm cố định trên trang với đầy đủ field của cả ảnh và âm thanh lẫn lộn. | Radix `Dialog` tiêu chuẩn trợ năng (`aria-label`, focus trap, Esc/backdrop close). Tự động nhóm logic (Đường dẫn, Âm thanh/Giọng đọc, Bản quyền), chỉ hiển thị field liên quan theo loại media được chọn. Có dialog cảnh báo xác nhận khi đóng lúc có dữ liệu chưa lưu. |
| **Tìm kiếm media** | Không có ô tìm kiếm. Chỉ lọc theo loại và trạng thái. | Ô tìm kiếm nổi bật với debounce 300ms, biểu tượng Clear (X), tìm kiếm trên 7 trường backend: `id`, `altText`, `locale`, `accent`, `source`, `license`, `attribution`. Kết hợp mượt mà với bộ lọc Loại/Trạng thái và tự động reset về trang 1. |
| **Tiêu đề Media Card** | Tiêu đề thô kỹ thuật: `AUDIO · 0272...` | Tiêu đề thân thiện ưu tiên ngữ nghĩa người dùng (Alt text, Ngôn ngữ + Giọng đọc), nhãn nguồn/loại lưu trữ rõ ràng, kèm nút 1-click "Sao chép ID" tiện dụng. |
| **Bố cục Media Card di động** | Lưới ngang bị tràn mép, cắt nút, cuộn ngang ở màn hình 320px–390px. | Tự động chuyển thành bố cục 1 cột dọc thanh thoát trên mobile (`< lg`), chuyển sang 2 cột tối ưu trên tablet/desktop (`lg:`). Áp dụng `min-w-0`, `[overflow-wrap:anywhere]`, và wrap linh hoạt cho tất cả các nút hành động. |
| **Xử lý phiên upload cần dọn** | Form bảng dàn trải phía dưới. | Modal popup chuyên biệt `MediaCleanupModal`, hiển thị danh sách phiên hết hạn, trạng thái hủy, và nút "Dọn phiên" từng mục an toàn. |

---

## 3. Danh sách các file & component đã thay đổi

### Các file tạo mới:
1. `apps/web/src/features/admin/media-create-modal.tsx`:
   - Radix Dialog modal cho form tạo metadata media ngoài.
   - Nhóm trường theo loại `IMAGE` (Mô tả ảnh) và `AUDIO` (Ngôn ngữ audio, Giọng đọc audio).
   - Kiểm tra định dạng URL HTTPS, storage key, validation inline rõ ràng, ngăn chặn double submit.
   - Footer bar bố cục ngay ngắn, cân đối: có đường kẻ phân cách (`border-t border-border`), nền `bg-muted/40`, phía trái hiển thị ghi chú trạng thái `DRAFT` kèm icon khiên, phía phải căn chỉnh đều nút "Hủy" và "Lưu bản nháp".
   - Modal cảnh báo xác nhận khi đóng lúc form đang dirty.
2. `apps/web/src/features/admin/media-cleanup-modal.tsx`:
   - Modal popup quản lý các phiên upload dang dở (`uploadApi.outstanding`, `uploadApi.cancel`).
   - Tự động tải danh sách phiên khi mở, hiển thị trạng thái và thời gian hết hạn theo giờ Việt Nam.
3. `apps/web/test/media-studio-core.spec.ts`:
   - Bộ unit tests kiểm tra serialization query tìm kiếm đa trường, gọi API endpoint duyệt/từ chối, semantics trạng thái `DRAFT`, và RBAC route guard.
4. `apps/web/test/media-studio-journey.spec.ts`:
   - Bộ browser tests toàn diện: kiểm thử toolbar, modal tạo metadata, xác nhận dirty close, tìm kiếm đa trường, empty state, review workflow, và audit responsive trên 6 viewports: 320px, 375px, 390px, 768px, 1024px, 1280px.

### Các file sửa đổi:
1. `apps/web/src/features/admin/admin-studio.tsx`:
   - Thay thế 2 khối tĩnh bằng toolbar gọn gàng "Thêm media & tải tệp".
   - Tích hợp ô tìm kiếm đa trường với debounce, nút xóa tìm kiếm, bộ lọc Loại/Trạng thái, huy hiệu tổng số media và huy hiệu bộ lọc đang kích hoạt.
   - Cải tiến `MediaCard`: tiêu đề ngữ nghĩa thân thiện, nút copy ID, responsive stack 1 cột trên mobile và 2 cột trên desktop, provenance hiển thị có wrap an toàn.
2. `apps/web/src/features/admin/media-upload.tsx`:
   - Khôi phục nhãn chuẩn `Giấy phép / quyền sử dụng` để duy trì 100% tương thích với existing workflow tests.
3. `apps/web/test/admin-fixtures.ts`:
   - Bổ sung logic lọc đa trường trong browser mock fixture (`id`, `altText`, `locale`, `accent`, `source`, `license`, `attribution`) đồng bộ hoàn toàn với backend contract.

### Ảnh hưởng tới các component dùng chung (Media Picker):
- **Không gây bất kỳ regression nào:** Luồng Media Picker tại các màn hình biên tập khác (như chọn ảnh bài học, chọn audio phát âm trong Entries/Topics) sử dụng `media-picker.tsx` độc lập, không bị ảnh hưởng bởi thay đổi layout của trang Admin Studio `/admin/content/media`.

---

## 4. Mapping Tìm kiếm & Bộ lọc UI → API Contract Backend

| Trường tìm kiếm trên UI | Tham số API gửi lên | Trường dữ liệu tương ứng trong Model Backend (Prisma) | Ghi chú & Logic tìm kiếm |
|---|---|---|---|
| **Ô tìm kiếm chung** (`search`) | `GET /admin/media-assets?search=...` | OR across: <br>- `id` (prefix/full ID)<br>- `altText`<br>- `locale`<br>- `accent`<br>- `source`<br>- `license`<br>- `attribution` | Backend Codex (04M-A) đã triển khai logic tìm kiếm OR không phân biệt chữ hoa thường (case-insensitive substring) trên 6 trường metadata và prefix trên `id`. |
| **Loại media** (`type`) | `GET /admin/media-assets?type=IMAGE\|AUDIO` | `type` (`IMAGE` \| `AUDIO`) | Kết hợp AND với `search`. |
| **Trạng thái media** (`status`) | `GET /admin/media-assets?status=DRAFT\|APPROVED\|ARCHIVED` | `status` (`DRAFT` \| `APPROVED` \| `ARCHIVED`) | Kết hợp AND với `search` và `type`. |
| **Phân trang** (`page`, `limit`) | `GET /admin/media-assets?page=1&limit=20` | `skip: (page - 1) * limit`, `take: limit` | Tự động reset về `page=1` mỗi khi thay đổi từ khóa hoặc bộ lọc. |

> **Hiện trạng tích hợp với Codex 04M-A:**
> - Codex đã hoàn thành và tích hợp tham số `search` vào `AdminMediaQueryDto`, `admin.controller.ts` và `admin.service.ts` (dòng 481).
> - Frontend API client `adminApi.media()` trong `apps/web/src/lib/admin-api.ts` tự động serialize `URLSearchParams` đẩy trực tiếp lên endpoint `/admin/media-assets`.
> - **Không có blocker nào giữa Frontend và Backend.**

---

## 5. Bảng ma trận kiểm thử (Test Matrix)

| Suite kiểm thử | Lệnh thực thi | Kết quả | Chi tiết |
|---|---|---|---|
| **Media Studio Core Contracts** | `pnpm --filter @vocastep/web exec playwright test --project=core media-studio-core.spec.ts` | **PASS (4/4)** | - Multi-field search serialization<br>- Review actions (POST /approve, POST /reject)<br>- Metadata creation DRAFT semantics<br>- RBAC restriction (ADMIN only) |
| **Media Studio Journey & Responsive** | `pnpm --filter @vocastep/web exec playwright test --project=browser media-studio-journey.spec.ts` | **PASS (12/12)** | - Compact toolbar & modal opening<br>- Form validation & confirmation dialog<br>- Multi-field search combination & reset<br>- Dedicated empty state<br>- Responsive reflow at 320px, 375px, 390px, 768px, 1024px, 1280px<br>- Human review gate preservation |
| **Media Upload Journey (Existing)** | `pnpm --filter @vocastep/web exec playwright test --project=browser media-upload-journey.spec.ts` | **PASS (11/11)** | - Tải tệp ảnh/audio, private preview, finalize retry, cancellation |
| **Admin Workflows Media Test** | `pnpm --filter @vocastep/web exec playwright test --project=browser admin-workflows.spec.ts:222` | **PASS (1/1)** | - Tạo metadata media qua form modal, preview failure, human review separation |
| **Admin Workflows Responsive** | `pnpm --filter @vocastep/web exec playwright test --project=browser admin-workflows.spec.ts:295` | **PASS (3/3)** | - Reflow ở 375px, 768px, 1280px |
| **All Web Core Unit Tests** | `pnpm --filter @vocastep/web test` | **PASS (165/165)** | - Toàn bộ 165 test cases của ứng dụng web đều vượt qua |
| **TypeScript Typecheck** | `pnpm --filter @vocastep/web typecheck` | **PASS (0 errors)** | - `next typegen && tsc --noEmit` hoàn tất không có lỗi |
| **Production Build** | `pnpm --filter @vocastep/web build` | **PASS (1.6s)** | - Next.js 16.4.2 Turbopack biên dịch thành công toàn bộ routes |
| **ESLint Validation** | `pnpm --filter @vocastep/web exec eslint src/features/admin/admin-studio.tsx src/features/admin/media-create-modal.tsx src/features/admin/media-cleanup-modal.tsx src/features/admin/media-upload.tsx` | **PASS (0 errors, 0 warnings)** | - Mã nguồn tuân thủ nghiêm ngặt ESLint và React 19 rules |

---

## 6. Bằng chứng kiểm thử Responsive & Trợ năng (Accessibility)

### Kiểm chứng Viewport & Chống tràn (Zero Horizontal Overflow):
Đã chạy kiểm tra thực tế bằng Playwright browser harness tại tất cả các độ phân giải:
- **320px (Màn hình siêu nhỏ - iPhone SE đời cũ):**
  - Card media chuyển hoàn toàn sang 1 cột dọc (`flex flex-col`).
  - Tiêu đề alt text và ID co giãn tự nhiên; nút "Sao chép ID" hiển thị gọn gàng.
  - Kiểm tra script `document.documentElement.scrollWidth <= window.innerWidth` đạt kết quả `true` (không tràn trang).
- **375px (iPhone tiêu chuẩn):**
  - Không tràn ngang, touch target của các nút đạt tối thiểu 36px–44px.
  - Dialog tạo metadata hiển thị vừa vặn trong màn hình, vùng nội dung cuộn bên trong, header và footer nút cố định ở 2 đầu.
- **390px (iPhone hiện đại):**
  - Bộ lọc search input và select wrap tự nhiên, layout ổn định.
- **768px (Tablet portrait):**
  - Thanh toolbar hiển thị các nút ngang hàng. Card media chuyển tiếp mượt mà.
- **1024px & 1280px (Desktop / Laptop):**
  - Card media hiển thị dạng 2 cột trực quan: Cột trái (Preview + Provenance + Thao tác duyệt), Cột phải (Form biên tập metadata chi tiết).

### Trợ năng (Accessibility):
- Tất cả các trường input đều có `<Label>` liên kết chuẩn qua `htmlFor` và `id`.
- Modal tuân thủ Radix Dialog chuẩn WAI-ARIA (`role="dialog"`, `aria-describedby`, focus trap, Esc to close).
- Focus visible rõ ràng trên mọi control khi duyệt bằng bàn phím.
- Text contrast đạt chuẩn WCAG AA trên nền sáng/tối của theme hệ thống.

---

## 7. Xử lý Lỗi & Bảo toàn Nghiệp vụ Bản quyền

- **Không tự ý cấp quyền duyệt:** Tệp mới tạo (qua upload hay metadata ngoài) luôn mang trạng thái `DRAFT`. Nút "Duyệt media" chỉ hoạt động khi tài khoản có quyền `ADMIN` và trạng thái hiện tại là `DRAFT`.
- **Thông báo lỗi API hữu ích:** Các mã lỗi `400` (Validation), `401` (Hết phiên đăng nhập), `403` (Không có quyền), `409` (Trùng lặp / xung đột dữ liệu) đều được ánh xạ sang thông báo tiếng Việt rõ ràng, giữ lại dữ liệu đang nhập để người dùng không phải gõ lại.
- **Bảo toàn tính riêng tư:** Không hiển thị signed PUT URL, bearer token hay thông tin hạ tầng nội bộ ra ngoài giao diện.

---

## 8. Kết luận

### **Tình trạng:** `READY` (Sẵn sàng đưa vào sử dụng)
- Mọi yêu cầu của Prompt 04M-B đã được giải quyết triệt để và kiểm chứng bằng test tự động.
- Giao diện Admin Media Studio đạt tiêu chuẩn gọn gàng, hiện đại, hỗ trợ mobile-first, tìm kiếm đa trường server-side, và tương thích 100% với backend API của Codex 04M-A.
