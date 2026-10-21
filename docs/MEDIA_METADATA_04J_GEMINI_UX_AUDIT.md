# Media & duyệt metadata — 04J-B Gemini UX & Frontend Audit

**Ngày thực hiện:** 2026-10-21 (Asia/Saigon)  
**Tác giả:** Gemini (phối hợp song song với Codex 04J-A)  
**Phạm vi sở hữu:** Frontend Next.js, navigation/routes, UI/UX components, browser journey tests, tài liệu thiết kế.  
**Kết luận tổng thể:** **KEEP PAGE** (Giữ lại trang `/admin/content/media` và mục menu; **CHƯA AN TOÀN ĐỂ GỠ BỎ (NOT SAFE TO REMOVE)**).

---

## 1. Môi trường Git, Worktree và Các Routes/Components Được Audit

### 1.1 Trạng thái Git & Môi trường
- **Repository:** `E:\Project\VocaStep`
- **Branch:** `main`
- **Worktree:** Duy nhất `E:/Project/VocaStep`
- **Báo cáo backend đối ứng:** `docs/MEDIA_METADATA_04J_CODEX_AUDIT.md` (Codex đã hoàn tất kiểm tra backend với kết luận `MERGE REQUIRED`, không có endpoint backend dư thừa nào để xóa).

### 1.2 Danh mục Routes & Components Frontend được Audit
1. **Route chuyên dụng:**
   - URL: `/admin/content/media`
   - Dispatcher: `apps/web/src/features/admin/admin-studio.tsx` (hàm `AdminStudio({ path })` khi `path=['media']` gọi `<MediaStudio />`).
   - Điều hướng: `apps/web/src/components/app-navigation.tsx` (mục menu `Media & duyệt` với icon `Image`, dẫn tới `/admin/content/media`).
2. **Components tại màn Media (`MediaStudio`):**
   - `<MediaStudio>`: Chứa tiêu đề `PageHeading`, điều hướng phân trang, thanh lọc media (`type`: IMAGE/AUDIO, `status`: DRAFT/APPROVED/ARCHIVED).
   - `<MediaUpload>` (`apps/web/src/features/admin/media-upload.tsx`): Khối tải lên tệp S3/R2 độc lập kèm công cụ khôi phục/hủy session dở (`Tìm phiên upload cần dọn`).
   - `<EditorForm title="Tạo metadata media">`: Form đăng ký tệp media từ đường dẫn HTTPS ngoài (không qua lưu trữ R2).
   - `<MediaCard>`: Thẻ hiển thị từng tệp media, tải URL xem trước có chữ ký (`uploadApi.preview`), nghe thử audio (`<audio>`), xem ảnh (`<img>`), form chỉnh sửa metadata (`adminApi.patchMedia`), nút **"Duyệt media"** (`adminApi.approveMedia`) và **"Từ chối / thu hồi"** (`adminApi.rejectMedia`).
3. **Components tại các màn hình biên tập khác:**
   - **Topic Editor:** `<TopicCoverManager>` (`apps/web/src/features/admin/topic-cover-manager.tsx`) và `<TopicMediaPickerModal>` (`apps/web/src/features/admin/topic-media-picker-modal.tsx`).
   - **Entry / Sense Editor:** `<AdminMediaField>` (`apps/web/src/features/admin/admin-media-field.tsx`), `<AdminMediaPickerModal>` (`apps/web/src/features/admin/admin-media-picker-modal.tsx`), và `<AdminAudioPlayer>` (`apps/web/src/features/admin/admin-audio-player.tsx`).
   - **Shared Libraries & Contracts:** `apps/web/src/lib/admin-api.ts`, `apps/web/src/lib/media-upload.ts`, `apps/web/src/features/admin/admin-controls.tsx`.

---

## 2. Ma trận Workflow: Màn Media Hiện Tại vs. Các Màn Thay Thế

Bảng đối chiếu chi tiết từng luồng nghiệp vụ của Admin giữa trang `/admin/content/media` và các component thay thế (Topic Editor, Entry/Sense Editor, Media Picker):

| Nghiệp vụ Admin | Có tại `/admin/content/media` | Đã có tại Topic / Entry / Sense Editor | Bằng chứng Code & Test | Đánh giá & Khả năng thay thế |
|---|---|---|---|---|
| **1. Tải lên tệp ảnh/audio nhị phân** | Có (`MediaUpload` nhúng độc lập ở đầu trang) | Có (`TopicCoverManager` và tab Upload của `AdminMediaPickerModal` / `TopicMediaPickerModal`) | Cả hai đều tái sử dụng `apps/web/src/features/admin/media-upload.tsx`, gọi API `limits`, `intents`, `PUT R2`, `finalize`. Kiểm chứng qua `admin-media-picker-journey.spec.ts`. | **MERGE / DƯ THỪA VỊ TRÍ**: Việc đặt khối upload riêng lẻ ở trang Media bị trùng lặp với inline upload trong modal. Tuy nhiên, API và logic upload là dùng chung. |
| **2. Duyệt & tìm kiếm thư viện media** | Có (`GET /admin/media-assets` với bộ lọc loại và trạng thái) | Có (`TopicMediaPickerModal`, `AdminMediaPickerModal` có tìm kiếm, lọc `APPROVED`/`DRAFT`, phân trang, preview) | `apps/web/src/features/admin/admin-media-picker-modal.tsx:355-520`. Test `admin-media-picker-journey.spec.ts:228`. | **MERGE**: Picker đáp ứng hoàn hảo nhu cầu *tìm và chọn media để gắn vào bài học*. Nhưng picker chỉ phục vụ việc gán ID, không thay thế được việc quản lý toàn diện thư viện. |
| **3. Duyệt media (Approve)** | **CÓ DUY NHẤT** (`MediaCard` gọi `adminApi.approveMedia`) | **KHÔNG CÓ** | `admin-studio.tsx:1514` gọi `adminApi.approveMedia(token, media.id)`. Picker và Editor **không hề có** nút hay hành động approve. | **KEEP / ĐỘC QUYỀN**: Màn Media là nơi DUY NHẤT Admin có thể bấm duyệt tệp từ `DRAFT` sang `APPROVED`. |
| **4. Từ chối / Thu hồi media (Reject / Revoke)** | **CÓ DUY NHẤT** (`MediaCard` gọi `adminApi.rejectMedia` với lý do) | **KHÔNG CÓ** | `admin-studio.tsx:1525` gọi `adminApi.rejectMedia(token, media.id, reason)`. Test `admin-workflows.spec.ts:257`. | **KEEP / ĐỘC QUYỀN**: Màn Media là nơi DUY NHẤT Admin có thể từ chối tệp hoặc thu hồi tệp đã duyệt kèm theo ghi nhận lý do vào hệ thống. |
| **5. Sửa metadata / Ghi công / Bản quyền** | **CÓ DUY NHẤT** (`MediaCard` form gọi `adminApi.patchMedia`) | **KHÔNG CÓ** | `admin-studio.tsx:1496` gọi `adminApi.patchMedia(token, media.id, input)`. Picker chỉ cho nhập lúc upload, không có form sửa sau đó. | **KEEP / ĐỘC QUYỀN**: Màn Media là nơi DUY NHẤT Admin có thể chỉnh sửa lại nguồn, tác giả, giấy phép, altText của một media đã lưu. |
| **6. Đăng ký Media HTTPS ngoài (External URL)** | **CÓ DUY NHẤT** (Form `Tạo metadata media` gọi `adminApi.createMedia`) | **KHÔNG CÓ** | `admin-studio.tsx:1259` gọi `adminApi.createMedia(token, input)`. Test `admin-workflows.spec.ts:241`. Picker không hỗ trợ nhập URL ngoài. | **KEEP / ĐỘC QUYỀN**: Màn Media là nơi DUY NHẤT Admin có thể tạo record cho tệp media HTTPS ngoài mà không cần upload binary lên R2. |
| **7. Dọn dẹp phiên upload dở (Orphan Cleanup)** | Có (`MediaUpload` -> "Tìm phiên upload cần dọn") | Có (trong tab upload của modal picker) | `media-upload.tsx:47-49` gọi `uploadApi.outstanding` và `uploadApi.cancel`. | **MERGE / KEEP**: Có ở cả hai nơi; trang media đóng vai trò bảng điều khiển quản trị tập trung tiện lợi hơn. |

---

## 3. Quyết định Đánh Giá (KEEP / MERGE / REMOVE / BLOCKED)

1. **Trang `/admin/content/media` (như một thực thể giao diện):**  
   👉 **KEEP PAGE (BẮT BUỘC GIỮ)**  
   *Lý do:* Trang này hiện chứa các chức năng nghiệp vụ sống còn và **độc nhất** trong ứng dụng: Duyệt media (`approve`), Từ chối media (`reject`), Chỉnh sửa bản quyền/nguồn/giấy phép (`patchMedia`), và Đăng ký URL ngoài (`createMedia`).
2. **Khối Upload tệp độc lập trên trang Media:**  
   👉 **MERGE (Đề xuất hợp nhất / thu gọn trong tương lai)**  
   *Lý do:* Nhu cầu tải tệp đã được đưa trực tiếp vào ngữ cảnh biên tập (Topic Cover, Entry Pronunciation, Sense Image). Trên trang Media, khối này có thể thu gọn vào một nút "Tải tệp mới" thay vì dàn trải nguyên form chiếm diện tích đầu trang.
3. **Thư viện tìm kiếm & Lọc trên trang Media:**  
   👉 **KEEP**  
   *Lý do:* Khác với Picker chỉ phục vụ chọn tệp để gán vào từ vựng (chỉ lọc theo từng loại IMAGE hoặc AUDIO), trang Media cho phép Admin lọc chéo toàn bộ hệ thống, xem các tệp `DRAFT` cần duyệt gấp, hoặc xem các tệp `ARCHIVED` đã bị từ chối.
4. **Form tạo metadata media từ URL HTTPS ngoài:**  
   👉 **KEEP**  
   *Lý do:* Backend hỗ trợ đầy đủ `POST /admin/media-assets` cho external URL; không thể xóa lối nhập liệu này khi picker chưa hỗ trợ.
5. **Duyệt (Approve), Từ chối (Reject), Sửa metadata (Patch):**  
   👉 **KEEP**  
   *Lý do:* Không có bất kỳ component nào khác trong toàn bộ frontend thực hiện các thao tác này.
6. **Mục Menu `Media & duyệt` trên thanh điều hướng:**  
   👉 **KEEP**  
   *Lý do:* Không được xóa liên kết dẫn đến một trang chứa nghiệp vụ độc nhất.

---

## 4. Các Chức Năng Bắt Buộc Không Được Đánh Mất

Nếu tùy tiện xóa trang `/admin/content/media`, hệ thống sẽ gặp các tổn hại nghiêm trọng sau:

1. **Làm tê liệt điều kiện xuất bản chủ đề (Publication Readiness):**
   - Theo quy tắc nghiệp vụ trong `apps/api/src/admin/publication.service.ts` và `apps/web/src/features/admin/admin-errors.ts`: Một chủ đề chỉ đủ điều kiện xuất bản (`PUBLISHED`) khi tất cả ảnh bìa (`coverMediaId`), âm thanh phát âm (`pronunciationAudioId`) và ảnh minh họa nghĩa (`imageMediaId`) đều ở trạng thái **`APPROVED`**.
   - Khi tải tệp lên qua picker, tệp luôn mặc định ở trạng thái **`DRAFT`**.
   - Nếu không có màn duyệt media để chuyển tệp sang `APPROVED`, **Admin sẽ không bao giờ có thể xuất bản được chủ đề nào**.
2. **Nguyên tắc Kiểm duyệt Con người (Explicit Human Review):**
   - Không được phép tự động chuyển tệp sang `APPROVED` khi vừa upload, vì máy chủ không thể tự xác minh bản quyền hình ảnh, tính phù hợp sư phạm của phát âm hay nội dung nhạy cảm. Thao tác duyệt là cam kết pháp lý của Admin.
3. **Quản lý Nguồn gốc & Bản quyền (Provenance & Attribution):**
   - Các trường `source`, `attribution`, `license`, `altText` bắt buộc phải lưu trữ và cho phép cập nhật khi có phản hồi bản quyền. Hiện chỉ có `MediaCard` cho phép cập nhật các trường này.
4. **Hỗ trợ Media ngoài (External HTTPS Media):**
   - Các học liệu dùng link CDN trường học hoặc đối tác giáo dục bên ngoài phải được đăng ký qua form tạo metadata, không bị ép buộc phải tải file lên Cloudflare R2.

---

## 5. Tình Trạng Giao Diện, Hướng Đi Tái Thiết Kế & Lộ Trình Hợp Nhất (Merge Plan)

### 5.1 Quyết định về mã nguồn hiện tại
- **Không xóa file giao diện nào** trong đợt audit này.
- **Không gỡ bỏ mục menu** `Media & duyệt` trong `apps/web/src/components/app-navigation.tsx`.
- Duy trì route `/admin/content/media` hoạt động trơn tru.

### 5.2 Khuyến nghị Tái thiết kế Giao diện (UX Recommendations cho tương lai)
Hiện tại, trang `/admin/content/media` có bố cục tuần tự:
1. Tiêu đề trang + Hướng dẫn kiểm duyệt.
2. Form `MediaUpload` to bản.
3. Form `EditorForm` tạo metadata ngoài.
4. Thanh lọc media (`type`, `status`).
5. Danh sách `MediaCard` cuộn dài.

**Đề xuất tối ưu (Next-step UX Refactor):**
- Đổi tên trang/menu thành **"Kiểm duyệt & Thư viện Media"** (Media Moderation & Library) để làm nổi bật mục đích chính: kiểm duyệt nội dung.
- Đặt **Hàng đợi kiểm duyệt (Pending Review Queue)** lên đầu tiên: Mặc định lọc các tệp `status=DRAFT` cần duyệt gấp trước.
- Thu gọn 2 form "Tải tệp S3/R2" và "Đăng ký URL HTTPS" thành 2 nút mở Modal/Sheet dạng popup (tương tự như `TopicCreateModal`), giúp trang chính trở thành một bảng điều khiển kiểm duyệt (Moderation Dashboard) thanh thoát và chuyên nghiệp.

### 5.3 Điều kiện tiên quyết để có thể REMOVE PAGE trong tương lai (nếu muốn)
Để một ngày nào đó có thể xóa bỏ hoàn toàn route `/admin/content/media`, Frontend BẮT BUỘC phải hoàn thành việc **MERGE** vào các component khác như sau:
1. **Trong `AdminMediaPickerModal` / `TopicMediaPickerModal`:**
   - Bổ sung nút "Duyệt nhanh" (`Phê duyệt media này`) ngay trong sidebar chi tiết media đối với tài khoản có quyền ADMIN.
   - Bổ sung nút "Sửa thông tin ghi công / bản quyền" trực tiếp trong modal.
   - Bổ sung tab "Đăng ký URL ngoài" bên cạnh tab "Tải tệp lên" và "Thư viện".
2. **Xây dựng Global Review Hub:**
   - Nếu không có trang media riêng, cần có một widget hoặc tab "Cần duyệt" trong trang tổng quan của Admin.
3. **Kiểm thử E2E đầy đủ:**
   - Viết test chứng minh Admin có thể tải lên -> duyệt -> gắn vào từ vựng -> xuất bản chủ đề mà không cần truy cập `/admin/content/media`.
   - Cài đặt HTTP Redirect vĩnh viễn (308/307) từ `/admin/content/media` về trang mới để bảo toàn bookmark của Admin.

---

## 6. Các Phần Phụ Thuộc Kết Luận Codex (Backend Coordination)

1. **Phối hợp API Contracts:**
   - Codex xác nhận trong `docs/MEDIA_METADATA_04J_CODEX_AUDIT.md`: Toàn bộ các API `GET /admin/media-assets`, `POST /admin/media-assets`, `PATCH /admin/media-assets/:id`, `POST /admin/media-assets/:id/approve`, `POST /admin/media-assets/:id/reject`, `GET /admin/media-uploads/:assetId/preview` đều là API nghiệp vụ cốt lõi, **không phải dead code** và bắt buộc phải **KEEP**.
2. **Không tự phát minh Endpoint mới:**
   - Frontend không tự ý thêm các endpoint giả định như `bulk-approve` hay `auto-approve` khi backend chưa hỗ trợ.
3. **Phụ thuộc bảo vệ dữ liệu:**
   - Database và R2 không bị xóa hay migration; tính toàn vẹn khóa ngoại `onDelete: SetNull` được bảo lưu.

---

## 7. Bằng Chứng Thực Nghiệm & Kết Quả Kiểm Thử (Test Evidence)

Tất cả các kiểm thử frontend và browser đã được thực thi và xác nhận trực tiếp trong môi trường workspace:

```powershell
# 1. Typecheck toàn diện Next.js + TypeScript
pnpm --filter web typecheck

# 2. Bộ unit/integration core tests
pnpm --filter web test

# 3. Bộ kiểm thử E2E Browser Playwright
pnpm exec playwright test test/topic-create-modal-journey.spec.ts --project=browser
pnpm exec playwright test test/admin-journey.spec.ts --project=browser
pnpm exec playwright test test/admin-media-picker-journey.spec.ts --project=browser
pnpm --filter web build
```

### Bảng kết quả kiểm thử thực tế:

| Bộ kiểm thử | Mục đích kiểm chứng | Loại test | Kết quả thực tế |
|---|---|---|---|
| `pnpm --filter web typecheck` | Kiểm tra tính chặt chẽ của kiểu TypeScript, route types và props | Static Typecheck | **PASS** (exit code 0, 0 errors) |
| `pnpm --filter web test` | 140 bài test core (routing, validation, learning contracts, media URL rules) | Node / Unit | **PASS** (140/140 passed, 2.8s) |
| `topic-create-modal-journey.spec.ts` | Quy trình tạo chủ đề bằng Modal popup mới (04J UI update) | Browser E2E (Chromium) | **PASS** (3/3 passed, 9.1s) |
| `admin-journey.spec.ts` | Quy trình Admin Studio, kiểm tra quyền 403, kiểm tra form Media draft và nút Duyệt media | Browser E2E (Chromium) | **PASS** (8/8 passed, 11.9s) |
| `admin-media-picker-journey.spec.ts` | Hành trình chọn ảnh/audio, nghe thử, xem trước, cảnh báo DRAFT trong picker modal | Browser E2E (Chromium) | **PASS** (5/5 passed, 11.8s) |
| `pnpm --filter web build` | Kiểm tra biên dịch Next.js production bundle với Turbopack | Build Verification | **PASS** (17/17 pages generated cleanly) |
| *Kiểm thử trên Production Cloudflare R2 / Live DB* | Tải tệp trực tiếp lên bucket Cloudflare thật | Live External Provider | **NOT RUN** (Theo quy tắc không kết nối hạ tầng production trực tiếp) |

---

## 8. Kết Luận Cuối Cùng & Đề Xuất Bàn Giao

- **Đánh giá cuối cùng:** **KEEP PAGE** (Trang `/admin/content/media` là **bắt buộc cần thiết** trong cấu trúc ứng dụng hiện tại).
- **Phần thật sự dư thừa:** Khối tải tệp S3/R2 độc lập ở đầu trang bị lặp lại với chức năng tải tệp trong modal chọn ảnh/audio của từng bài học.
- **Nghiệp vụ không thể thay thế:** Duyệt media (`approve`), từ chối (`reject`), sửa thông tin bản quyền (`patch`) và đăng ký URL ngoài (`create external`).
- **Khuyến nghị cho nhóm phát triển:** Giữ nguyên trang và menu; trong các giai đoạn phát triển tiếp theo, nếu muốn tối giản menu, hãy thực hiện kế hoạch **MERGE FIRST** (tích hợp nút duyệt media trực tiếp vào `AdminMediaPickerModal`) trước khi nghĩ đến việc gỡ bỏ trang này.
