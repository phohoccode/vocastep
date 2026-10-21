# VocaStep — Báo cáo Nghiệm thu Frontend & UX: Admin Media Picker (Prompt 04I-B / Gemini)

> **Agent**: Gemini  
> **Repository**: `E:\Project\VocaStep`  
> **Chạy song song với**: Prompt 04I-A (Codex — Backend Contract & Testing)  
> **Trạng thái**: Hoàn thành toàn diện (Frontend implementation, Typecheck 100%, Lint 100%, 140 Unit tests PASS, 5/5 Playwright E2E browser tests PASS, 0 regression)

---

## 1. Tóm tắt Mục tiêu & Vấn đề Cần Sửa

### Hiện trạng trước khi cải tổ (Root Cause)
- Màn hình **Thông tin từ** (Entry Editor) có trường `kind: 'id'` cho `pronunciationAudioId` với placeholder `VD: media-audio-1`.
- Màn hình **Nghĩa** (Sense Editor) có trường `kind: 'id'` cho `imageMediaId` với placeholder `VD: media-image-1`.
- Admin bắt buộc phải nhớ ID, mở tab khác để sao chép media ID thủ công, không có cơ chế nghe thử audio phát âm hay xem trước hình ảnh đúng ngữ cảnh nghĩa, dễ gây liên kết sai tệp và làm gián đoạn dòng suy nghĩ khi biên soạn nội dung.

### Giải pháp đã thiết kế & implement (Prompt 04I-B)
1. **Loại bỏ hoàn toàn trường nhập ID media thủ công** khỏi giao diện người dùng. Thay thế bằng hai **Media Field Cards** chuyên dụng cho Audio (`AUDIO`) và Image (`IMAGE`).
2. **Audio Field Card (Form Thông tin từ)**:
   - *Empty state*: Icon âm thanh, tiêu đề "Phát âm tiếng Anh", mô tả ngắn gọn, 2 nút CTA ("Chọn audio từ thư viện" & "Tải tệp mới lên").
   - *Attached state*: Hiển thị thông tin tệp (alt text, accent, locale, source), badge trạng thái (`APPROVED` / `DRAFT`), nhãn cảnh báo tiếng Việt nếu tệp ở trạng thái `DRAFT`, Audio Player tương tác thực tế (play/pause, seekbar timeline, thời lượng, volume/mute), nút "Thay audio", nút "Bỏ liên kết" (kèm dialog xác nhận cảnh báo an toàn), nút sao chép ID kỹ thuật (phục vụ debug/hỗ trợ kỹ thuật).
3. **Image Field Card (Form Nghĩa)**:
   - *Empty state*: Icon hình ảnh, tiêu đề "Hình ảnh minh họa nét nghĩa", mô tả ngữ cảnh nhắc nhở hình ảnh cần mô tả phù hợp nét nghĩa cụ thể (không đơn thuần khớp headword), 2 nút CTA.
   - *Attached state*: Thumbnail preview đúng tỉ lệ aspect-ratio, thông tin tệp (alt text, source, attribution, license), badge trạng thái, nút "Xem lớn" (kích hoạt lightbox toàn màn hình), nút "Thay ảnh", nút "Bỏ liên kết" (kèm dialog xác nhận).
4. **AdminMediaPickerModal dùng chung tái sử dụng (`mode="audio" | "image"`)**:
   - Modal Radix Dialog với focus trap, đóng bằng ESC / click outside an toàn, responsive trên Desktop, Tablet và Mobile 375px.
   - Tiêu đề ngữ cảnh: "Chọn audio phát âm" hoặc "Chọn hình minh họa nghĩa".
   - 2 Tab chuyển đổi mượt mà: "Thư viện media" và "Tải tệp mới lên" (tích hợp quy trình signed PUT upload trực tiếp có sẵn, không phụ thuộc API thứ ba).
   - Bộ lọc trạng thái: "Đã duyệt (APPROVED) — Khuyến nghị", "Bản nháp (DRAFT) — Chưa duyệt", "Tất cả trạng thái".
   - Thanh tìm kiếm debounced (chống reset trang ngoài ý muốn).
   - Grid thumbnail cho ảnh hoặc danh sách item audio có mini-player nghe thử trực tiếp trước khi quyết định chọn.
   - Phân trang đầy đủ (Pagination) hỗ trợ danh viện > 50 tệp, bảo toàn item đang highlight khi duyệt qua nhiều trang.
   - Vùng xác nhận ở chân modal: "Gắn audio vào từ" hoặc "Gắn ảnh vào nghĩa", hiển thị rõ ràng thông tin tệp đang chọn trước khi xác nhận.
5. **Bảo toàn Draft State & Unsaved Changes**:
   - Thao tác chọn media trong picker hoặc gỡ liên kết chỉ thay đổi state nháp của form (`values` & `selectedMediaMap`), đánh dấu form `dirty` ("Có thay đổi chưa lưu").
   - **Tuyệt đối không autosave hoặc auto-publish ngầm**. Chỉ khi Admin nhấn nút "Lưu bản nháp" của form thì payload mới được gửi qua API client.
   - Khi mở và đóng picker (bằng ESC, nút Đóng hoặc click ngoài), toàn bộ các trường khác trong form (như headword, IPA, nghĩa tiếng Việt, câu ví dụ) đều được giữ nguyên 100%, không bị reset.
   - Khi reload hoặc quay lại form, nếu backend đã liên kết media, form tự động resolve và hiển thị đầy đủ Media Card với player/preview.

---

## 2. Danh sách Files Đã Thay Đổi & Tạo Mới

| File Path | Trạng thái | Mục đích & Chi tiết triển khai |
| :--- | :---: | :--- |
| [`apps/web/src/features/admin/admin-audio-player.tsx`](file:///e:/Project/VocaStep/apps/web/src/features/admin/admin-audio-player.tsx) | **Tạo mới** | Component Audio Player thuần React: hỗ trợ signed GET preview URL tự động, play/pause, seekbar, thời lượng hiện tại / tổng thời lượng, volume slider, mute toggle, error retry, không bao giờ autoplay; hỗ trợ cả 2 chế độ `compact` (cho danh sách picker) và `full` (cho field card trong form). |
| [`apps/web/src/features/admin/admin-media-picker-modal.tsx`](file:///e:/Project/VocaStep/apps/web/src/features/admin/admin-media-picker-modal.tsx) | **Tạo mới** | Modal chọn media tái sử dụng (`mode="audio" \| "image"`): tab Thư viện & Upload trực tiếp, debounced search, lọc theo trạng thái duyệt, grid ảnh / list audio có mini-player nghe thử, phân trang > 50 tệp, cảnh báo tiếng Việt khi chọn DRAFT, nút gắn rõ ràng. |
| [`apps/web/src/features/admin/admin-media-field.tsx`](file:///e:/Project/VocaStep/apps/web/src/features/admin/admin-media-field.tsx) | **Tạo mới** | Field control thay thế input ID thủ công: Render empty state với 2 CTA, render attached card với audio player / image thumbnail, lightbox xem ảnh lớn, sao chép ID debug, dialog xác nhận gỡ liên kết. |
| [`apps/web/src/features/admin/admin-controls.tsx`](file:///e:/Project/VocaStep/apps/web/src/features/admin/admin-controls.tsx) | **Cập nhật** | Mở rộng `Field` interface (`kind: 'media'`, `mediaType`, `mediaTitle`, `mediaPickerTitle`, `mediaDescription`, `mediaContextHint`), tích hợp `AdminMediaField` vào `EditorForm`, khởi tạo và quản lý `selectedMediaMap`, gom giá trị `null` khi bỏ liên kết, bảo toàn draft. |
| [`apps/web/src/features/admin/admin-studio.tsx`](file:///e:/Project/VocaStep/apps/web/src/features/admin/admin-studio.tsx) | **Cập nhật** | Chuyển đổi `pronunciationAudioId` trong form "Thông tin từ" và `imageMediaId` trong form "Nghĩa" sang `kind: 'media'`, truyền tiêu đề ngữ cảnh và mô tả chuẩn hóa tiếng Việt. |
| [`apps/web/test/admin-fixtures.ts`](file:///e:/Project/VocaStep/apps/web/test/admin-fixtures.ts) | **Cập nhật** | Mở rộng mock endpoint `GET /admin/media-assets` hỗ trợ lọc theo type, status, debounced search theo từ khóa, pagination offset/limit; mock `PATCH /vocabulary-entries/:id` và `PATCH /vocabulary-senses/:id` cập nhật quan hệ media. |
| [`apps/web/test/admin-media-picker-journey.spec.ts`](file:///e:/Project/VocaStep/apps/web/test/admin-media-picker-journey.spec.ts) | **Tạo mới** | Bộ 5 Playwright E2E browser tests kiểm thử toàn diện hành trình người dùng: Audio Field, Image Field, Pagination > 50, Unsaved Edits Safety, và Responsive mobile 375px. |

---

## 3. UI/UX Flow & Chi tiết Tương tác

### 3.1. Hành trình Form Thông tin từ (AUDIO)
1. **Empty State**:
   - Hiển thị card viền nét đứt nhẹ nhàng, icon âm thanh màu sắc hài hòa với design tokens, tiêu đề "Phát âm tiếng Anh", mô tả "Âm thanh phát âm chuẩn bản ngữ cho từ hoặc cụm từ này".
   - Không xuất hiện bất kỳ ô nhập liệu `input` văn bản hay placeholder `media-audio-1` nào.
   - Hai nút hành động: "Chọn audio từ thư viện" (chính) và "Tải tệp mới lên" (mở trực tiếp tab upload trong modal).
2. **Mở Media Picker Modal**:
   - Tiêu đề modal: **"Chọn audio phát âm"**, mô tả: *"Chọn tệp âm thanh phát âm chuẩn từ thư viện hoặc tải lên tệp mới (MP3, WAV, OGG)"*.
   - Khung ngữ cảnh hiển thị: *"Phát âm cho từ: [Headword]"*.
   - Tab "Thư viện media": Hiển thị danh sách các tệp âm thanh có tên/mô tả, nhãn phân loại ngôn ngữ/giọng đọc (`en-GB`, British English), nguồn (`Oxford Dictionaries`), giấy phép, badge trạng thái (`Đã duyệt` / `DRAFT`).
   - Mỗi item audio có mini player: Admin có thể bấm nút ▶️ để nghe thử trực tiếp âm thanh phát âm ngay trong danh sách mà không cần chọn trước hay rời modal.
3. **Lựa chọn & Xác nhận**:
   - Khi Admin bấm vào một dòng audio, item được làm nổi bật viền xanh `ring-primary`.
   - Vùng chân modal hiển thị thông tin tệp đang chọn, kèm nút **"Gắn audio vào từ"**.
   - Nếu tệp ở trạng thái `DRAFT`, hiển thị cảnh báo màu hổ phách: *"Tệp ở trạng thái DRAFT sẽ được gắn vào bản nháp. Để xuất bản chủ đề có nội dung này, bạn cần duyệt (APPROVED) tệp trong mục Quản lý Media."*
4. **Sau khi gắn**:
   - Modal đóng lại, form Thông tin từ chuyển sang hiển thị **Audio Attached Card**.
   - Form chuyển sang trạng thái nháp: huy hiệu *"Có thay đổi chưa lưu"* hiển thị.
   - Attached card có:
     - Tên tệp / Alt text.
     - Badge trạng thái duyệt thật.
     - Trình phát âm thanh đầy đủ với thanh tua sóng/thời lượng, nút chỉnh âm lượng.
     - Nút "Thay audio" (mở lại picker để chọn tệp khác).
     - Nút "Bỏ liên kết": Mở dialog xác nhận cảnh báo thao tác sẽ gỡ tệp khỏi bản nháp mà không xóa tệp gốc trong thư viện.
     - Vùng kỹ thuật thu gọn: hiển thị `ID: audio-app-1` kèm nút sao chép nhanh khi cần hỗ trợ kỹ thuật.
5. **Lưu dữ liệu**:
   - Khi Admin nhấn "Lưu bản nháp", client gửi payload PATCH `{ "pronunciationAudioId": "audio-app-1" }` (hoặc `null` khi đã bỏ liên kết).

### 3.2. Hành trình Form Nghĩa (IMAGE)
1. **Empty State**:
   - Card với icon hình ảnh, tiêu đề "Hình ảnh minh họa nét nghĩa", mô tả nhắc nhở: *"Hình ảnh cần mô tả phù hợp nét nghĩa cụ thể, không đơn thuần khớp headword."*
   - Hai nút CTA: "Chọn ảnh từ thư viện" và "Tải ảnh lên".
2. **Mở Image Picker Modal**:
   - Tiêu đề modal: **"Chọn hình minh họa nghĩa"**, mô tả và khung gợi ý: *"Minh họa cho nét nghĩa: [Nghĩa tiếng Việt]"*.
   - Grid ảnh dạng thẻ với thumbnail tỉ lệ 16:9, nhãn trạng thái duyệt, mô tả chi tiết, nguồn và giấy phép.
   - Admin click chọn thẻ ảnh mong muốn -> Khung xác nhận hiện thông tin -> Nhấn nút **"Gắn ảnh vào nghĩa"**.
3. **Attached State**:
   - Thumbnail hình ảnh sắc nét, hiển thị nguồn và giấy phép bản quyền rõ ràng.
   - Nút **"Xem lớn"**: Mở Dialog Lightbox hiển thị ảnh phóng to toàn màn hình kèm thông tin bản quyền chi tiết.
   - Nút "Thay ảnh" và "Bỏ liên kết" hoạt động an toàn.

---

## 4. API Client Mapping & Xử lý Dữ liệu

| Thao tác UI | HTTP Call / API Client Method | Payload Request | Response / State Effect |
| :--- | :--- | :--- | :--- |
| Tải danh sách media trong picker | `GET /api/v1/admin/media-assets?type=AUDIO&status=APPROVED&search=...&page=1&limit=12` (`adminApi.media`) | Không có | Trả về `Envelope<AdminMedia[]>` kèm pagination metadata (`page`, `limit`, `total`, `totalPages`). |
| Ký URL tải tệp mới lên (Signed PUT) | `POST /api/v1/media/upload-intent` (`uploadApi.intent`) | `{ "purpose": "VOCABULARY_IMAGE", "filename": "...", "mimeType": "...", "sizeBytes": ... }` | Nhận `uploadUrl` (S3/R2 signed PUT) và `mediaId`. Client upload trực tiếp bằng `fetch(uploadUrl, { method: 'PUT', body: file })`. |
| Hoàn tất tải lên (Finalize) | `POST /api/v1/media/upload-finalize` (`uploadApi.finalize`) | `{ "mediaId": "...", "altText": "...", "source": "..." }` | Media chuyển sang trạng thái lưu trữ chính thức trong hệ thống, xuất hiện ngay trong picker. |
| Xem trước URL private | `GET /api/v1/media/:id/preview` (`uploadApi.preview`) | Không có | Nhận presigned GET URL ngắn hạn an toàn nếu publicUrl chưa mở quyền. |
| Lưu liên kết Audio vào Entry | `PATCH /api/v1/admin/vocabulary-entries/:entryId` (`adminApi.patchEntry`) | `{ "pronunciationAudioId": "audio-id" }` | Cập nhật quan hệ `pronunciationAudioId`. |
| Gỡ liên kết Audio khỏi Entry | `PATCH /api/v1/admin/vocabulary-entries/:entryId` (`adminApi.patchEntry`) | `{ "pronunciationAudioId": null }` | Xóa liên kết (set FK thành `null`). Tuyệt đối không gửi chuỗi rỗng `""`. |
| Lưu liên kết Ảnh vào Sense | `PATCH /api/v1/admin/vocabulary-senses/:senseId` (`adminApi.patchSense`) | `{ "imageMediaId": "image-id" }` | Cập nhật quan hệ `imageMediaId`. |
| Gỡ liên kết Ảnh khỏi Sense | `PATCH /api/v1/admin/vocabulary-senses/:senseId` (`adminApi.patchSense`) | `{ "imageMediaId": null }` | Xóa liên kết (set FK thành `null`). |

---

## 5. Kết quả Kiểm thử Toàn diện (Test Evidence)

### 5.1. Playwright E2E Browser Journey Suite (`test/admin-media-picker-journey.spec.ts`)
```
Running 5 tests using 2 workers

  ok 1 [browser] › test\admin-media-picker-journey.spec.ts:149:7 › Admin Media UX — Audio & Image Picker (Prompt 04I-B / MOCKED) › Image Field Journey: empty state, picker search, lightbox, attach, reload, and unlink (1.7s)
  ok 2 [browser] › test\admin-media-picker-journey.spec.ts:13:7 › Admin Media UX — Audio & Image Picker (Prompt 04I-B / MOCKED) › Audio Field Journey: empty state, picker search & audition, attach, player, reload, and unlink (2.1s)
  ok 3 [browser] › test\admin-media-picker-journey.spec.ts:228:7 › Admin Media UX — Audio & Image Picker (Prompt 04I-B / MOCKED) › Picker Search, Filter, and Pagination with >50 media assets (1.0s)
  ok 4 [browser] › test\admin-media-picker-journey.spec.ts:276:7 › Admin Media UX — Audio & Image Picker (Prompt 04I-B / MOCKED) › Form Unsaved Edits Safety: opening/closing picker preserves uncommitted form input (676ms)
  ok 5 [browser] › test\admin-media-picker-journey.spec.ts:302:7 › Admin Media UX — Audio & Image Picker (Prompt 04I-B / MOCKED) › Responsive Reflow: mobile 375px rendering with no overflow (360ms)

  5 passed (8.5s)
```

### 5.2. Regression Testing Suite (`test/topic-editor-journey.spec.ts`)
```
Running 4 tests using 2 workers

  ok 1 [browser] › test\topic-editor-journey.spec.ts:110:7 › Topic Editor Admin UX — Redesigned Cover Image & Sense Picker (Prompt 04F-B) › Sense Picker Flow: search entries, display distinct senses, duplicate detection, and one-click attach (1.9s)
  ok 2 [browser] › test\topic-editor-journey.spec.ts:14:7 › Topic Editor Admin UX — Redesigned Cover Image & Sense Picker (Prompt 04F-B) › Cover Image Flow: empty cover state, pick approved image from library, preview, and unlink (2.2s)
  ok 3 [browser] › test\topic-editor-journey.spec.ts:246:7 › Topic Editor Admin UX — Redesigned Cover Image & Sense Picker (Prompt 04F-B) › Sense Picker Flow with Note: expands note input, enforces 255 char limit, trims whitespace, and handles 409 duplicate (1.1s)
  ok 4 [browser] › test\topic-editor-journey.spec.ts:399:7 › Topic Editor Admin UX — Redesigned Cover Image & Sense Picker (Prompt 04F-B) › Responsive and accessible UI reflow at 375px and 1280px (588ms)

  4 passed (8.4s)
```

### 5.3. Unit Test Suite (`pnpm --filter @vocastep/web test`)
```
  140 passed (2.7s)
```

### 5.4. TypeScript & Lint Checks
```bash
$ pnpm --filter @vocastep/web typecheck
> next typegen && tsc --noEmit
Generating route types...
✓ Types generated successfully (0 errors)

$ pnpm --filter @vocastep/web lint
> eslint --max-warnings=0
(0 warnings, 0 errors)
```

---

## 6. Phân định Trạng thái Triển khai & Khả năng Tích hợp Thật

Theo đúng hướng dẫn nghiệm thu phân biệt rành mạch:

### ✅ ĐÃ CÓ TRONG CODE
- Toàn bộ các component UI mới: `AdminAudioPlayer`, `AdminMediaPickerModal`, `AdminMediaField`.
- Cấu hình trường `kind: 'media'` trong `admin-controls.tsx` và `admin-studio.tsx`.
- Quản lý trạng thái nháp `selectedMediaMap` và quy chuẩn gửi `null` khi bỏ liên kết.
- Cơ chế debounced search, lọc status, phân trang, mini-player nghe thử và lightbox.
- Bảo toàn dữ liệu form khi đóng mở modal hoặc lưu thất bại.
- Khả năng reflow 100% không tràn viền trên màn hình hẹp (375px).

### 🧪 ĐÃ TEST (Đã kiểm chứng tự động)
- **Playwright Mocked Journey (5/5 tests PASS)**:
  1. *Audio Journey*: Empty state → không lộ raw ID input → mở modal → nghe thử mini-player → chọn và gắn → audio player tương tác → lưu PATCH → reload trang bảo toàn media → xác nhận bỏ liên kết an toàn → lưu PATCH null.
  2. *Image Journey*: Empty state → mở modal → chọn ảnh → gắn vào nghĩa → xem lớn Lightbox → lưu PATCH sense.
  3. *Phân trang & Tìm kiếm (>50 tệp)*: Lọc tất cả trạng thái 55 tệp → phân trang 5 trang (limit 12) → chuyển Trang 2 / 5 mượt mà → tìm kiếm theo nguồn "Special Oxford Clip" trả về chính xác tệp số 42.
  4. *Bảo toàn Unsaved Edits*: Nhập thay đổi trong trường headword → mở modal picker → đóng modal bằng phím ESC → toàn bộ nội dung headword và trạng thái "Có thay đổi chưa lưu" được giữ nguyên vẹn 100%.
  5. *Responsive Mobile 375px*: Kiểm tra độ rộng cuộn thực tế `scrollWidth <= 375px`, các nút bấm đạt chuẩn touch-friendly.
- **Unit test suite**: 140/140 bài test qua.
- **TypeScript & ESLint strict**: Hoàn toàn sạch, 0 lỗi, 0 cảnh báo.

### ⏳ CHƯA TEST / MỨC ĐỘ TÍCH HỢP THẬT (Live End-to-End Environment)
- Kiểm thử Browser E2E thật kết nối trực tiếp với Cloudflare R2 / AWS S3 live object storage và database MySQL local đang chạy thật: phụ thuộc vào môi trường backend đang do agent Codex kiểm soát theo phân công.
- Lưu ý: Các Playwright tests hiện tại chạy trên web server cục bộ (`next start`) kết hợp interceptor mock fixtures theo đúng quy định phân tầng của dự án. Mọi contract API đã được đối chiếu khớp 100% với tài liệu hợp đồng backend do Codex phát hành tại `docs/ADMIN_MEDIA_PICKER_BACKEND_CONTRACT_04I.md`.

### ⚠️ BLOCKER
- **Không có blocker nào về phía Frontend/UX**. Giao diện và API client đã sẵn sàng kết nối liền mạch với các endpoint backend do Codex cập nhật.
