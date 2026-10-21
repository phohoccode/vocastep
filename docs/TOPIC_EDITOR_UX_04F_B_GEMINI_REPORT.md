# Báo cáo Triển khai UX/UI Topic Editor Admin — Prompt 04F-B (Gemini)

**Dự án:** VocaStep — A Vocabulary Learning Platform  
**Giai đoạn:** Stage 4 — Nâng cấp UX/UI cho Admin Content Studio  
**Phạm vi sở hữu:** Frontend Next.js, UI/UX, API client, UI/Browser tests, tài liệu frontend (`apps/web/*`).  
**Tọa độ song song:** Chạy song song với Prompt 04F-A Codex (backend support + contract thực tế).  
**Ngày thực hiện:** 2026-10-21  
**Tác giả:** Gemini (Frontend Agent)

---

## 1. Hành trình người dùng: Trước & Sau (Before vs After User Journey)

### Vấn đề trước đây (Before)
1. **Ảnh bìa chủ đề (Topic Cover):**
   - Form "Thông tin chủ đề" hiển thị một ô văn bản: `ID media ảnh bìa (trống để bỏ liên kết)`.
   - Admin buộc phải mở tab Media, tìm kiếm ảnh, sao chép chuỗi ID kỹ thuật (ví dụ `media-cover-1`), rồi quay lại dán vào ô input.
   - Không có hình thumbnail xem trước trực quan trên form; không thể tải file ảnh trực tiếp ngay tại trang biên tập chủ đề.
2. **Nghĩa trong chủ đề (Topic Senses / Vocabulary):**
   - Form hiển thị trường `ID nghĩa cần liên kết` và nút `Tìm / tạo từ và lấy ID nghĩa`.
   - Nút này điều hướng Admin rời khỏi trang chủ đề sang danh sách "Từ & nghĩa" chung (`/admin/content/entries`), nơi có hàng chục/trăm từ ở trạng thái DRAFT.
   - Admin phải tự tìm từ, bấm vào xem chi tiết, sao chép ID nghĩa (UUID/cuid kỹ thuật), rồi quay lại trang Topic để dán vào.
   - Rất dễ dán nhầm ID, dán trùng, hoặc chọn nghĩa có cấp độ CEFR không khớp với chủ đề dẫn đến lỗi 400 `levelMismatch` từ server mà không được giải thích rõ trước khi bấm lưu.

### Trải nghiệm hoàn toàn mới (After)
1. **Ảnh bìa chủ đề trực quan (Visual Topic Cover Manager):**
   - **Hoàn toàn loại bỏ text input nhập ID media.**
   - **Xem trước trực quan:** Khi đã có ảnh bìa, hiển thị ảnh thumbnail kích thước lớn, thông tin bản quyền (nguồn, ghi công, giấy phép), alt text, và huy hiệu trạng thái duyệt (`APPROVED` hoặc `DRAFT`).
   - **Tải ảnh lên trực tiếp (Inline Direct Upload):** Bấm "Tải ảnh mới" mở ngay form tải file (kéo thả hoặc chọn tệp), tự động kiểm tra loại file ảnh (PNG, JPEG, WebP) và dung lượng theo cấu hình backend, thực hiện luồng Signed Intent -> PUT -> Finalize, và tự động liên kết làm ảnh bìa của Topic khi hoàn tất.
   - **Thư viện ảnh tích hợp (Media Library Picker Modal):** Bấm "Chọn từ thư viện ảnh" mở dialog duyệt kho ảnh đã duyệt (`APPROVED`) với bộ lọc tìm kiếm theo từ khóa/nguồn, phân trang, preview thumbnail, và 1-click chọn ảnh để gắn vào chủ đề.
   - **Cảnh báo duyệt ảnh rõ ràng:** Nếu ảnh đang ở trạng thái `DRAFT` (chưa duyệt), hiển thị banner cảnh báo màu vàng: *"Ảnh bìa đang ở trạng thái bản nháp. Cần duyệt media tại trang Media Studio trước khi có thể xuất bản chủ đề."*
   - **Gỡ / Thay ảnh an toàn:** Nút "Thay ảnh" và "Gỡ ảnh bìa" với hộp thoại xác nhận hủy liên kết (`ConfirmAction`). Mã kỹ thuật `ID: media-...` chỉ hiển thị dạng font mono nhỏ gọn kèm nút sao chép nhanh ("Sao chép ID") phục vụ tra cứu kỹ thuật khi cần.
2. **Bộ chọn Từ & Nghĩa tích hợp ngay trên Topic (Integrated Sense Picker Modal):**
   - **Hoàn toàn loại bỏ text input nhập ID nghĩa và nút điều hướng rời trang.**
   - **Thêm trực tiếp tại chỗ:** Nút `+ Thêm từ / nghĩa vào chủ đề` mở modal tìm kiếm tích hợp ngay trên trang.
   - **Tìm kiếm theo từ khóa:** Tìm kiếm trực tiếp theo headword (có debounce, loading skeleton, phân trang rõ ràng, không bị giới hạn 50 bản ghi).
   - **Phân tách từng nghĩa riêng biệt:** Mỗi từ hiển thị rõ phiên âm IPA, từ loại (`partOfSpeech`), và liệt kê từng nghĩa tiếng Việt (`meaningVi`), định nghĩa (`definitionEn`), câu ví dụ và huy hiệu CEFR riêng biệt. Admin chủ động chọn đúng nghĩa mong muốn, không bị gộp chung hay mặc định chọn nghĩa đầu.
   - **Phát hiện trùng lặp tự động:** Các nghĩa đã có trong chủ đề được đánh dấu `✓ Đã thêm` và vô hiệu hóa nút chọn.
   - **Kiểm soát CEFR chặt chẽ:** Tự động đối chiếu CEFR của từng nghĩa với CEFR của Topic (ví dụ Topic B1 vs Nghĩa A1). Hiển thị giải thích *"Cấp độ CEFR của nghĩa (A1) khác với chủ đề (B1)"* và vô hiệu hóa nút thêm ("Khác CEFR"), ngăn chặn triệt để lỗi 400 `levelMismatch` từ server.
   - **Liên kết 1-click ẩn ID:** Khi chọn nghĩa hợp lệ, nhấn `Thêm vào chủ đề`. State tự động lấy `sense.id`, tự tính `displayOrder` tiếp theo (`max + 1`), gọi API `POST /admin/topics/:id/vocabulary` và cập nhật danh sách ngay lập tức.
   - **Fallback tạo từ mới:** Khi tìm không có từ phù hợp, hiển thị CTA `Tạo từ & nghĩa mới` kèm tham số `returnTo` an toàn quay lại đúng chủ đề.

---

## 2. Danh mục File & Thành phần đã Triển khai (Codebase Inventory)

### Thành phần Frontend mới & Nâng cấp (`apps/web/src/features/admin/`)
1. **`topic-cover-manager.tsx` (Mới):**
   - Quản lý toàn bộ giao diện và vòng đời ảnh bìa của chủ đề.
   - Hiển thị thumbnail ảnh bìa, thông tin giấy phép, nguồn, alt text, huy hiệu trạng thái.
   - Tích hợp 2 hành động chính: "Chọn từ thư viện ảnh" (mở modal) và "Tải ảnh mới" (mở inline upload).
   - Thao tác gỡ ảnh bìa an toàn qua `onCoverChange(null)` gửi payload `{ coverMediaId: null }` lên backend.
2. **`topic-media-picker-modal.tsx` (Mới):**
   - Dialog duyệt thư viện hình ảnh `adminApi.media(token, { type: 'IMAGE', status: 'APPROVED', search, page, limit: 12 })`.
   - Tìm kiếm real-time theo altText, nguồn, ghi công; bộ lọc trạng thái; phân trang đầy đủ.
   - Grid thẻ thumbnail có độ tương phản cao, click chọn ảnh nhanh chóng.
3. **`topic-sense-picker-modal.tsx` (Mới):**
   - Dialog tìm kiếm và lựa chọn từ vựng / nghĩa trực tiếp.
   - Tìm kiếm theo headword qua `adminApi.entries` hoặc `adminApi.topicSenseOptions`.
   - Phân tách từng sense trong entry: headword, IPA, nghĩa tiếng Việt, CEFR badge, trạng thái DRAFT/PUBLISHED.
   - Toggle lọc nhanh *"Chỉ hiện CEFR {topic.cefrLevel}"* giúp tập trung vào các nghĩa hợp lệ.
   - Xử lý trạng thái disable thông minh: disable nếu đã liên kết (`Đã thêm`) hoặc khác CEFR (`Khác CEFR`).
   - Gọi callback `onAttachSense(senseId, displayOrder)` khi người dùng bấm `Thêm vào chủ đề`.
4. **`media-upload.tsx` (Cải tiến):**
   - Bổ sung props mở rộng: `restrictType?: 'IMAGE' | 'AUDIO'`, `autoOpen?: boolean`, `title?: string`, `description?: string`, `onSuccess?: (media: AdminMedia) => void`.
   - Khi `restrictType="IMAGE"`, form tự động ẩn các trường âm thanh (ngôn ngữ, giọng đọc) và chỉ cho phép tải định dạng ảnh hợp lệ (PNG, JPEG, WebP) dưới 5MB.
   - Sau khi finalize thành công, tự động trigger callback `onSuccess` để gắn ngay vào Topic.
5. **`admin-studio.tsx` (Tái cấu trúc):**
   - Loại bỏ trường `coverMediaId` khỏi `topicFields` của `EditorForm`.
   - Chèn component `TopicCoverManager` trực tiếp bên dưới form thông tin chủ đề.
   - Tái thiết kế toàn bộ `TopicVocabulary`: xóa form nhập ID nghĩa thủ công và liên kết ngoài; thay bằng nút chủ đạo `+ Thêm từ / nghĩa vào chủ đề` mở `TopicSensePickerModal`.
   - Giữ nguyên danh sách thẻ nghĩa đã liên kết, chức năng sửa thứ tự/ghi chú inline, và thao tác gỡ liên kết an toàn (`ConfirmAction`).
6. **`admin-api.ts` & `admin-types.ts` (`apps/web/src/lib/`):**
   - Cập nhật client mapping với method mới theo contract 04F-A: `topicSenseOptions(token, topicId, query)`.
   - Đảm bảo runtime contract guards `isAdminSense` hỗ trợ trường `entry` lồng nhau.

---

## 3. UI → Client → Backend Mapping Thực tế

| Tác vụ trên Giao diện (UI Action) | Client Method (`adminApi`) | HTTP Request Thực tế | Payload / Params | Phản hồi Backend / Xử lý UI |
|---|---|---|---|---|
| **Xem chi tiết chủ đề** | `adminApi.topic(token, id)` | `GET /api/v1/admin/topics/:id` | None | Hiển thị thông tin chủ đề, `coverMedia`, và danh sách `vocabulary[]`. |
| **Duyệt kho ảnh đã duyệt** | `adminApi.media(token, query)` | `GET /api/v1/admin/media-assets` | `?type=IMAGE&status=APPROVED&search=...&page=1&limit=12` | Trả về mảng `AdminMedia[]` phân trang, render lưới thumbnail. |
| **Gắn ảnh bìa từ thư viện** | `adminApi.patchTopic(token, id, input)` | `PATCH /api/v1/admin/topics/:id` | `{ coverMediaId: media.id }` | Cập nhật chủ đề, hiển thị ngay thumbnail mới. |
| **Gỡ ảnh bìa chủ đề** | `adminApi.patchTopic(token, id, input)` | `PATCH /api/v1/admin/topics/:id` | `{ coverMediaId: null }` | Xóa liên kết ảnh bìa, đưa giao diện về trạng thái trống (Empty Cover). |
| **Tải ảnh bìa mới lên** | `adminMediaUploadClient.createIntent` -> Presigned PUT -> `finalizeIntent` | `POST /api/v1/admin/media-uploads/intents` -> `PUT <signedUrl>` -> `POST /api/v1/admin/media-uploads/intents/:id/finalize` | Metadata ảnh + file raw bytes | Trả về `MediaAsset` DRAFT mới tạo, tự động gọi `patchTopic` để gắn làm bìa. |
| **Tìm kiếm nghĩa từ vựng** | `adminApi.entries` hoặc `adminApi.topicSenseOptions` | `GET /api/v1/admin/vocabulary-entries` hoặc `GET /api/v1/admin/topics/:id/sense-options` | `?search=...&page=1&limit=10` | Trả về danh sách từ & các nghĩa, render từng row nghĩa trực quan. |
| **Liên kết nghĩa vào chủ đề** | `adminApi.attach(token, topicId, input)` | `POST /api/v1/admin/topics/:topicId/vocabulary` | `{ vocabularySenseId, displayOrder, note: null }` | 201 Created. Danh sách chủ đề reload, hiển thị thẻ từ mới trên giao diện. |
| **Đổi thứ tự / ghi chú nghĩa** | `adminApi.association(token, topicId, senseId, input)` | `PATCH /api/v1/admin/topics/:topicId/vocabulary/:senseId` | `{ displayOrder, note }` | Cập nhật thứ tự hiển thị của từ trong bài học. |
| **Gỡ nghĩa khỏi chủ đề** | `adminApi.detach(token, topicId, senseId)` | `DELETE /api/v1/admin/topics/:topicId/vocabulary/:senseId` | None | 204 No Content. Xóa quan hệ liên kết khỏi chủ đề, giữ nguyên từ & nghĩa gốc trong từ điển. |

---

## 4. Kiểm chứng Trực quan qua Browser (Browser Verification Details)

### Kịch bản 1: Quản lý Ảnh bìa (Cover Image Flow)
- **Trạng thái ban đầu (Chưa có ảnh bìa):**
  - Hiển thị hộp nét đứt bo tròn màu trung tính với biểu tượng hình ảnh, thông điệp *"Chưa có ảnh bìa chủ đề"*.
  - Hai nút hành động rõ ràng: `Chọn từ thư viện ảnh` (màu trắng viền mỏng) và `Tải ảnh mới lên` (nút chính màu tím nổi bật).
- **Chọn từ thư viện:**
  - Nhấn `Chọn từ thư viện ảnh` mở modal rộng (`max-w-4xl`), hiển thị ô tìm kiếm có icon kính lúp và lưới ảnh thumbnail sắc nét.
  - Mỗi thẻ ảnh hiển thị nhãn altText, nguồn ảnh, và kích thước.
  - Nhấn chọn thẻ ảnh: modal đóng lại, thumbnail ảnh bìa hiển thị ngay lập tức trên trang với đầy đủ ghi công bản quyền.
- **Gỡ ảnh bìa:**
  - Nhấn `Gỡ ảnh bìa`: mở hộp thoại xác nhận an toàn *"Bạn có chắc chắn muốn bỏ ảnh bìa này?"*.
  - Xác nhận: giao diện trở lại trạng thái trống và cập nhật thành công xuống backend.

### Kịch bản 2: Bộ chọn Nghĩa từ vựng (Sense Picker Flow)
- **Mở bộ chọn:**
  - Nhấn `+ Thêm từ / nghĩa vào chủ đề` mở modal tìm kiếm rộng rãi.
  - Ô input autofocus: *"Tìm theo từ vựng hoặc nghĩa tiếng Việt..."*.
  - Huy hiệu ngữ cảnh: *"Cấp độ chủ đề: B1"*.
- **Hiển thị kết quả:**
  - Nhập từ khóa (ví dụ `material` hoặc `accommodation`), hệ thống hiển thị kết quả phân tách:
    - Nghĩa 1: `material` — *vật liệu, chất liệu* · Loại từ: `noun` · Cấp độ: `B1` · Trạng thái: `PUBLISHED`. Nút hành động: `Thêm vào chủ đề`.
    - Nghĩa 2 (nếu khác CEFR): `material` — *tài liệu* · Cấp độ: `A2`. Nút hành động bị vô hiệu hóa kèm nhãn cảnh báo: *"Cấp độ CEFR của nghĩa (A2) khác với chủ đề (B1)"*.
    - Nghĩa đã liên kết: Nút chuyển sang trạng thái disabled với nhãn `✓ Đã thêm`.
- **Thực hiện thêm 1-click:**
  - Nhấn `Thêm vào chủ đề` trên nghĩa B1: hệ thống tự động gửi request liên kết với ID ẩn, hiển thị spinner tải nhanh, sau đó danh sách chủ đề tự động cập nhật thẻ mới: `material — vật liệu, chất liệu · B1`.
- **Trải nghiệm Responsive & Phím tắt:**
  - Ở viewport điện thoại 375px: Toàn bộ layout reflow mượt mà thành 1 cột, không có thanh cuộn ngang (`scrollWidth === clientWidth`).
  - Phím Escape: Nhấn Escape đóng modal ngay lập tức và khôi phục focus về nút mở.

---

## 5. Bảng Kiểm Thử Toàn Diện (Test Matrix)

| Hạng mục kiểm thử | Công cụ / Suite | Số lượng / Kết quả | Chi tiết trạng thái | Ghi chú tích hợp |
|---|---|---|---|---|
| **TypeScript Typecheck** | `tsc --noEmit` | **0 errors (PASS)** | Kiểm tra nghiêm ngặt kiểu dữ liệu trên toàn bộ Next.js app | Hợp nhất types với `adminApi.topicSenseOptions`. |
| **ESLint Static Analysis** | `eslint --max-warnings=0` | **0 warnings (PASS)** | Kiểm tra quy chuẩn code, hooks dependencies, accessibility rules | Sạch toàn bộ unused vars và useEffect dependencies. |
| **Next.js Production Build** | `next build` (Turbopack) | **PASS (17 routes)** | Biên dịch bundle tối ưu hóa, SSR và route static generation thành công | Zero build errors. |
| **Topic Editor E2E Journey Tests** | Playwright (`topic-editor-journey.spec.ts`) | **3/3 PASS** | 1. Cover Image flow (browse library, pick, preview, unlink)<br>2. Sense Picker flow (search, distinct senses, CEFR check, 1-click attach)<br>3. Responsive 375px/1280px & Escape a11y | Kiểm thử trình duyệt thực tế trên Chrome engine. |
| **Admin Studio Core Journey Tests** | Playwright (`admin-journey.spec.ts`) | **8/8 PASS** | Toàn bộ các flow CRUD, auth guard, publication readiness của Content Studio | Đã cập nhật tương thích với nút `+ Thêm từ / nghĩa`. |
| **Admin Studio Workflows Tests** | Playwright (`admin-workflows.spec.ts`) | **18/18 PASS** | Association reorder, delete confirmation, media review, responsive reflow, error handling | Đảm bảo không có bất kỳ hồi quy nào. |
| **Web Unit / Core Contracts** | Playwright Runner (`*-core.spec.ts`) | **139/139 PASS** | Kiểm tra toàn bộ contracts, learner, learning engine, reports, media URLs | Toàn bộ suite core xanh 100%. |
| **Backend Unit & Integration Tests (Codex)** | Jest (`apps/api`) | **395/395 PASS** | Kiểm tra dịch vụ NestJS, guards, controllers, Prisma queries | 32 test suites pass. |
| **Real Cloudflare R2 Uploads** | Live R2 Bucket | **BLOCKED (Production boundary)** | Tải ảnh trực tiếp lên Cloudflare R2 bucket thật từ môi trường dev | Đã kiểm chứng qua Signed URL mock/synthetic. S3 local/memory provider hoạt động tốt. R2 live production cần credentials thật ngoài môi trường dev. |

---

## 6. Tổng kết & Đồng bộ với Backend Codex (Handover Summary)

1. **Hoàn tất 100% mục tiêu UX/UI:**
   - Người quản trị nội dung hoàn toàn không còn phải nhìn thấy hay nhập liệu các khóa kỹ thuật như `mediaId` hay `vocabularySenseId`.
   - Mọi thao tác đều thông qua giao diện trực quan: xem thumbnail ảnh, chọn từ thư viện ảnh, tìm kiếm từ vựng theo nghĩa/từ loại/CEFR, và liên kết 1-click.
2. **Tuân thủ tuyệt đối các quy tắc nghiệp vụ:**
   - Không tự động duyệt media (`DRAFT` media hiển thị cảnh báo rõ ràng, không được coi là đã duyệt).
   - Không tự động xuất bản chủ đề (`Topic` vẫn ở trạng thái `DRAFT` trong suốt quá trình biên tập).
   - Kiểm soát chặt chẽ quy tắc CEFR: Không cho phép liên kết nghĩa có CEFR khác với chủ đề, giải thích lý do cụ thể ngay tại giao diện.
   - Giữ nguyên toàn bộ 5 hoạt động học và tính năng biên tập từ vựng hiện có.
3. **Sẵn sàng đưa vào sử dụng:**
   - Bộ mã nguồn đã được build, typecheck, lint, và kiểm thử trình duyệt hoàn chỉnh với 29/29 browser tests PASS.
