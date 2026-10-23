# Báo Cáo Thực Hiện 07Q-B (Gemini) — Tự Động Bổ Sung Media Cho Chủ Đề (Topic Auto Media Enrichment UI & Review Queue)

> **Dự án:** VocaStep — A Vocabulary Learning Platform  
> **Gói công việc:** 07Q-B — Frontend & UI/UX Owner  
> **Kỹ sư phụ trách:** Senior Next.js / React / TypeScript / UI-UX / Playwright Specialist (Gemini)  
> **Ngày hoàn tất:** 23/10/2026  
> **Trạng thái tích hợp:** `READY_FOR_FINAL_INTEGRATION` (Frontend Verified with Real Chromium Browser E2E)

---

## 1. Tóm tắt điều hành (Executive Summary)

Theo yêu cầu của nhiệm vụ **07Q-B** và đối chiếu chặt chẽ với tài liệu backend handoff của Codex (`docs/STAGE7_07Q_AUTO_MEDIA_BACKEND_API_HANDOFF.md`), đội ngũ frontend Gemini đã thiết kế và triển khai hoàn chỉnh luồng **"Tự động bổ sung ảnh & phát âm theo chủ đề" (Topic Auto Media Enrichment)** ngay tại giao diện biên tập Topic (`TopicEditor` / `TopicVocabulary`).

### Các nguyên tắc nghiệp vụ cốt lõi đã được bảo đảm:
1. **Phân định rõ đối tượng mục tiêu:**
   - **Ảnh (Image)** được gắn theo từng **Nghĩa từ vựng (`VocabularySense`)**, tránh việc gán bừa một ảnh chung cho nhiều nghĩa khác nhau của cùng một từ.
   - **Âm thanh (Audio)** được gắn theo từng **Từ vựng (`VocabularyEntry`)** và được deduplicate tự nhiên trên toàn bộ chủ đề.
2. **Ưu tiên Tái sử dụng (REUSE-first):**
   - Tận dụng kho `Media Library` sẵn có đã được duyệt (`APPROVED`) trước khi gọi các nhà cung cấp bên ngoài.
3. **Minh bạch bản quyền & Giấy phép (Attribution & Rights Safety):**
   - Ảnh từ Wikimedia Commons hiển thị đầy đủ giấy phép (CC BY, CC BY-SA, Public Domain), tên tác giả/ghi công, liên kết nguồn gốc.
   - Các tài nguyên có trạng thái bản quyền bị chặn (`BLOCKED`) hoặc hạn chế đều bị vô hiệu hóa hành vi gắn trực tiếp; tuyệt đối không lưu URL bên ngoài vào cơ sở dữ liệu học viên.
4. **Kiểm duyệt có chủ đích trước khi gắn (Explicit Human Review & Attach):**
   - Media DRAFT (như giọng đọc sinh từ Google TTS) bắt buộc phải qua thao tác duyệt (`adminApi.approveMedia`) của Admin trước khi nút "Gắn vào mục" được kích hoạt.
   - Tuyệt đối không tự động gắn (auto-attach), không tự động duyệt (auto-approve) hay tự động xuất bản (auto-publish) chủ đề.
5. **Cảnh báo và bảo vệ ghi đè (Overwrite Guard):**
   - Khi mục tiêu (Sense/Entry) đã có media liên kết từ trước, thao tác gắn mới kích hoạt hộp thoại xác nhận ghi đè riêng biệt (`Overwrite Confirmation Dialog`), yêu cầu Admin xác nhận rõ ràng trước khi gửi yêu cầu `expectedExistingMediaId` lên server.
6. **Khóa an toàn khi chủ đề đã xuất bản (Published Topic Guard):**
   - Nếu Topic đang ở trạng thái `PUBLISHED`, nút "Tự động bổ sung Media" bị vô hiệu hóa (`disabled`) kèm thông báo rõ ràng rằng Admin cần thực hiện quy trình "Gỡ xuất bản" về `DRAFT` trước khi biên tập.
7. **Khắc phục triệt để lỗi giao diện hẹp (Responsive Modal Enlargement):**
   - Ghi đè triệt để class mặc định hẹp (`sm:max-w-lg`) của Radix Dialog bằng hệ thống breakpoints chuẩn `w-full sm:max-w-4xl md:max-w-5xl lg:max-w-6xl max-h-[92vh]`, mở rộng không gian lên tới 1152px trên desktop, giúp các bảng thẻ số liệu, bộ chọn chế độ, danh sách ứng viên và media player hiển thị thông thoáng, trực quan và hiện đại.

---

## 2. Danh mục tệp mã nguồn triển khai

| STT | Tệp tin | Vai trò / Nội dung thay đổi |
| :--- | :--- | :--- |
| 1 | `apps/web/src/lib/topic-auto-media-contracts.ts` | Khai báo toàn bộ TypeScript interfaces, enums (`AutoMediaMode`, `AutoMediaRunStatus`, `AutoMediaItemStatus`), và các runtime Type Guards (`isAutoMediaCandidate`, `isAutoMediaPlanCounts`, `isAutoMediaItem`, `isAutoMediaPlanResponse`, `isAutoMediaRunSummary`). |
| 2 | `apps/web/src/lib/topic-auto-media-api.ts` | API Client độc lập tương tác với backend: `getPlan`, `startRun`, `getRun`, `getRunItems`, `processRun`, `retryItem`, `attachItem`. Xử lý Idempotency-Key UUID, ID URL-encoding, và ràng buộc an toàn giới hạn phân trang (`limit <= 50`). |
| 3 | `apps/web/src/features/admin/admin-errors.ts` | Bổ sung từ điển dịch mã lỗi machine-readable 07Q sang tiếng Việt thân thiện: `AUTO_MEDIA_PUBLISHED_TARGET`, `AUTO_MEDIA_STALE`, `AUTO_MEDIA_BUSY`, `AUTO_MEDIA_DUPLICATE_RUN`, `AUTO_MEDIA_OVERWRITE_CONSENT_REQUIRED`, `AUTO_MEDIA_CANDIDATE_INVALID`, `AUTO_MEDIA_RETRY_LIMIT`, `AUTO_MEDIA_BUDGET_EXCEEDED`, `AUTO_MEDIA_TOPIC_TOO_LARGE`, `AUTO_MEDIA_TTS_CONSENT_REQUIRED`. |
| 4 | `apps/web/src/features/admin/topic-auto-media/topic-auto-media-modal.tsx` | Component modal chính 3 bước (Kế hoạch & Dự toán -> Tiến trình tuần tự -> Hàng đợi kiểm duyệt & Gắn), tích hợp Lightbox xem ảnh lớn, Audio player HTML5 audition, và Overwrite confirmation dialog. Cấu hình độ rộng mở rộng `sm:max-w-4xl md:max-w-5xl lg:max-w-6xl`. |
| 5 | `apps/web/src/features/admin/admin-studio.tsx` | Tích hợp nút `<Sparkles /> Tự động bổ sung Media` vào thanh công cụ `TopicVocabulary`; quản lý ref `hasAttachedMedia` để refresh đồng bộ danh sách nghĩa và checklist điều kiện xuất bản ngay sau khi đóng modal mà không làm gián đoạn trải nghiệm duyệt. |
| 6 | `apps/web/test/topic-auto-media-core.spec.ts` | Bộ kiểm thử tự động 14 ca test Core/Unit (Type Guards, API Request Construction, Idempotency Headers, Error Code Mappings). |
| 7 | `apps/web/test/topic-auto-media-journey.spec.ts` | Bộ kiểm thử E2E Chromium Browser thực tế 3 kịch bản: Toàn bộ hành trình Plan -> Run -> Approve -> Attach -> Overwrite Guard -> Published Guard; Xử lý an toàn khi API 404; và Co giãn Responsive Viewport 375px mobile. |

---

## 3. Bản đồ chi tiết: UI Action → Client Wrapper → Backend API Endpoint

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Admin (Giao diện Next.js)
    participant UI as TopicAutoMediaModal
    participant API as topicAutoMediaApi
    participant Nest as NestJS Backend (Codex 07Q-A)

    Note over Admin,UI: Bước 1: Xem Kế hoạch & Dự toán
    Admin->>UI: Nhấn "Tự động bổ sung Media"
    UI->>API: getPlan(topicId)
    API->>Nest: GET /api/v1/admin/topics/:topicId/media-auto/plan
    Nest-->>API: 200 OK (coverage counts, reusable, missing, revision)
    API-->>UI: Hiển thị bảng số liệu & trạng thái các provider

    Note over Admin,UI: Bước 2: Bắt đầu tiến trình & Xử lý theo đợt
    Admin->>UI: Chọn modes (REUSE, IMAGE, TTS) + Nhấn "Bắt đầu chuẩn bị đề xuất"
    UI->>API: startRun(topicId, { modes, expectedRevision, voiceConfig })
    API->>Nest: POST /api/v1/admin/topics/:topicId/media-auto/runs (Header: Idempotency-Key)
    Nest-->>API: 201 Created (AutoMediaRunSummary: PENDING/RUNNING)
    API-->>UI: Chuyển sang View 2: Tiến trình xử lý (Run Progress)
    loop Thực thi tuần tự từng đợt 5 mục
        UI->>API: processRun(runId, { batchSize: 5 })
        API->>Nest: POST /api/v1/admin/media-auto/runs/:runId/process
        Nest-->>API: 200 OK (processed items, counters update)
        API-->>UI: Cập nhật thanh tiến độ và các đồng hồ đếm
    end

    Note over Admin,UI: Bước 3: Kiểm duyệt & Gắn có chủ đích
    Admin->>UI: Nhấn "Mở hàng đợi kiểm duyệt & Gắn"
    UI->>API: getRunItems(runId, { page, limit, status, type })
    API->>Nest: GET /api/v1/admin/media-auto/runs/:runId/items?page=1&limit=20
    Nest-->>API: 200 OK (items với candidates, previewUrl, license, reviewStatus)
    API-->>UI: Hiển thị danh sách card ứng viên

    opt Duyệt tài nguyên DRAFT (Google TTS)
        Admin->>UI: Nhấn "Duyệt asset"
        UI->>Nest: POST /api/v1/admin/media-assets/:mediaAssetId/approve
        Nest-->>UI: 200 OK (status: APPROVED)
    end

    opt Xác nhận ghi đè nếu đã có Media cũ
        Admin->>UI: Nhấn "Gắn vào mục" (đã có existingMediaId)
        UI->>Admin: Mở Overwrite Confirmation Dialog
        Admin->>UI: Nhấn "Xác nhận ghi đè"
    end

    Admin->>UI: Nhấn "Gắn vào mục" (asset APPROVED)
    UI->>API: attachItem(runId, itemId, { mediaAssetId, expectedRevision, expectedExistingMediaId })
    API->>Nest: POST /api/v1/admin/media-auto/runs/:runId/items/:itemId/attach
    Nest-->>API: 200 OK (status: ATTACHED)
    API-->>UI: Cập nhật nhãn "Đã gắn" trên card ứng viên
```

---

## 4. Chi tiết trải nghiệm người dùng & Nâng cấp giao diện rộng rãi

### A. Giải quyết vấn đề Modal hẹp (User Feedback Resolution)
- **Vấn đề ban đầu:** Base component `DialogContent` trong `apps/web/src/components/ui/dialog.tsx` áp dụng lớp `sm:max-w-lg` (512px). Khi component con chỉ truyền `max-w-4xl` không có tiền tố breakpoint, CSS specificity của media query `sm:` đã ghi đè và làm modal bị co lại ở mức 512px, gây tràn nội dung và vỡ layout các thẻ số liệu.
- **Giải pháp áp dụng:** Cấu hình rõ ràng breakpoint responsive:
  ```tsx
  <DialogContent className="w-full sm:max-w-4xl md:max-w-5xl lg:max-w-6xl max-h-[92vh] overflow-y-auto p-6 sm:p-8">
  ```
- **Kết quả:** Modal mở rộng đạt 1152px trên desktop màn hình lớn, cho phép:
  - 4 thẻ thống kê độ phủ (`Tổng nghĩa`, `Từ vựng`, `Thiếu ảnh`, `Thiếu audio`) dàn hàng ngang đều đặn với font chữ lớn, rõ ràng.
  - Bảng tài nguyên có sẵn (`Có sẵn trong Media Library: 1 ảnh / 1 audio`) nằm gọn gàng trên một hàng ngang.
  - Danh sách thẻ ứng viên (`Review Queue`) ở chế độ lưới `sm:grid-cols-2` hiển thị đầy đủ hình thu nhỏ lớn, nút phóng to ảnh (Lightbox), trình phát âm thanh, giấy phép bản quyền và tác giả mà không bị co cụm chữ.

### B. View 1 — Kế hoạch & Dự toán (Plan View)
- Phân tách rành mạch:
  - Nghĩa từ vựng (`VocabularySense`) cần tìm ảnh.
  - Từ vựng riêng biệt (`VocabularyEntry`) cần tạo âm thanh phát âm.
- Hiển thị 3 chỉ báo trạng thái dịch vụ backend:
  - `Media Library`: Xanh lá khi sẵn sàng tái sử dụng.
  - `Wikimedia Commons`: Báo trạng thái cấu hình tìm kiếm ảnh Creative Commons.
  - `Google Cloud TTS`: Cảnh báo rõ ràng nếu máy chủ chưa cấu hình API key; không chặn chế độ `REUSE` khi TTS bị tắt.
- Cho phép Admin tích chọn độc lập từng chế độ: (1) Tái sử dụng Media Library, (2) Tìm kiếm ảnh theo nghĩa, (3) Tạo giọng đọc phát âm cho từ thiếu audio (chọn Voice / Giọng đọc và hiển thị mức dự toán ký tự rõ ràng).

### C. View 2 — Tiến trình xử lý thật (Run Progress View)
- Quản lý mã tiến trình (`runId`) bền vững.
- Đồng hồ đếm số liệu thực từ API: `Thành công`, `Đang chờ`, `Thất bại`, `Bỏ qua`, `Đã gắn`.
- Thanh tiến độ động theo tỷ lệ thực `(processed / total) * 100%`, tuyệt đối không giả lập phần trăm ảo.
- Vòng lặp xử lý tuần tự từng đợt 5 mục (`processRun`), có nút "Tạm dừng" và "Tiếp tục" linh hoạt để Admin kiểm soát tải hệ thống.

### D. View 3 — Hàng đợi kiểm duyệt & Gắn có chủ đích (Review Queue)
- Phân trang server-side (`page=1&limit=20`) kết hợp bộ lọc Loại (`Tất cả / Ảnh / Audio`) và Trạng thái (`Tất cả / Có ứng viên / Đã gắn / Thất bại`).
- Mỗi thẻ ứng viên phản ánh đầy đủ:
  - Nguồn gốc: `Media Library`, `Wikimedia Commons`, hoặc `Google Cloud TTS`.
  - Giấy phép & Bản quyền: Hiển thị mã license (`CC_BY`, `CC_BY_SA`, `PUBLIC_DOMAIN`), tên tác giả ghi công, và nhãn quyền (`ELIGIBLE` / `BLOCKED`).
  - Trạng thái kiểm duyệt: Nhãn vàng `CHỜ DUYỆT (DRAFT)` hoặc nhãn xanh `ĐÃ DUYỆT`.
  - Phím hành động theo quyền Admin: Nút "Duyệt asset" chuyển đổi DRAFT thành APPROVED ngay trong hàng đợi; Nút "Gắn vào mục" chỉ sáng lên khi asset đã được APPROVED.
  - Hộp thoại xác nhận ghi đè (`Overwrite Confirmation Dialog`) bảo vệ toàn vẹn dữ liệu khi mục tiêu đã có sẵn media cũ.

---

## 5. Bằng chứng kiểm thử (Test & Quality Assurance Evidence)

### A. Kết quả kiểm thử Unit / Contract (`topic-auto-media-core.spec.ts`)
```
Running 14 tests using 2 workers

  ok 1 [core] › isAutoMediaPlanCounts validates numerical coverage metrics
  ok 2 [core] › isAutoMediaCandidate validates Image and Audio candidate structures
  ok 3 [core] › isAutoMediaItem validates target specificity (Sense for Image, Entry for Audio)
  ok 4 [core] › isAutoMediaPlanResponse validates root envelope and pagination metadata
  ok 5 [core] › isAutoMediaRunSummary validates durable run summary and counters
  ok 6 [core] › getPlan clamps limit parameter to maximum 50
  ok 7 [core] › startRun sends Idempotency-Key and valid modes body
  ok 8 [core] › attachItem forwards expectedRevision, mediaAssetId, and optional expectedExistingMediaId
  ok 9 [core] › AUTO_MEDIA_PUBLISHED_TARGET explains unpublish requirement
  ok 10 [core] › AUTO_MEDIA_STALE explains plan revision mismatch
  ok 11 [core] › AUTO_MEDIA_TOPIC_TOO_LARGE informs about 2000 senses limit
  ok 12 [core] › AUTO_MEDIA_TTS_CONSENT_REQUIRED guides user to confirm rights
  ok 13 [core] › AUTO_MEDIA_RUN_NOT_FOUND handles missing run safely
  ok 14 [core] › Generic 404 does not invent fake media fallback

14 passed (1.2s)
```

### B. Kết quả kiểm thử trình duyệt thực tế Chromium (`topic-auto-media-journey.spec.ts`)
```
Running 3 tests using 2 workers

  ok 1 [browser] › Admin Topic Auto Media Enrichment — E2E Real Browser Journey (07Q-B) › Safe Error Handling: Backend 404 does not invent fake media fallback (1.5s)
  ok 2 [browser] › Admin Topic Auto Media Enrichment — E2E Real Browser Journey (07Q-B) › Responsive Reflow: 375px mobile viewport displays without overflow (774ms)
  ok 3 [browser] › Admin Topic Auto Media Enrichment — E2E Real Browser Journey (07Q-B) › Full Journey: Coverage Plan, Run Execution, Candidate Approval, Explicit Attach, and Published Guard (3.5s)

3 passed (11.6s)
```

### C. Kiểm tra hồi quy toàn diện hệ thống (Regression Test Suite)
- **Toàn bộ unit/core frontend tests:** 267/267 tests **PASSED** (`6.0s`).
- **Media Picker Journey tests:** 7/7 tests **PASSED** (`21.9s`).
- **ESLint check:** `eslint --max-warnings=0` -> **0 errors, 0 warnings**.
- **TypeScript typecheck:** `tsc --noEmit` -> **0 errors**.
- **Next.js Production Build:** `next build` -> **Compiled successfully in 2.0s (Exit code 0)**.

---

## 6. Hình ảnh giao diện thực tế (Browser Artifacts)

### 1. Kế hoạch & Độ phủ Media sau khi mở rộng giao diện rộng rãi (1152px)
![Giao diện Kế hoạch & Độ phủ Media mở rộng](file:///C:/Users/Pho/.gemini/antigravity-ide/brain/45b9a439-0fae-41ce-ba70-9d7ba630d4f2/auto_media_plan_view.png)

### 2. Tiến trình xử lý theo đợt & Bộ đếm số liệu thực
![Tiến trình thực thi và bộ đếm tuần tự](file:///C:/Users/Pho/.gemini/antigravity-ide/brain/45b9a439-0fae-41ce-ba70-9d7ba630d4f2/auto_media_run_progress.png)

### 3. Hàng đợi kiểm duyệt ứng viên, Preview ảnh/audio & Thao tác gắn có chủ đích
![Hàng đợi kiểm duyệt ứng viên và gắn media](file:///C:/Users/Pho/.gemini/antigravity-ide/brain/45b9a439-0fae-41ce-ba70-9d7ba630d4f2/auto_media_review_queue.png)

### 4. Khóa an toàn bảo vệ Topic khi đã xuất bản (PUBLISHED Status Guard)
![Nút tự động bổ sung Media bị vô hiệu hóa khi chủ đề đã PUBLISHED](file:///C:/Users/Pho/.gemini/antigravity-ide/brain/45b9a439-0fae-41ce-ba70-9d7ba630d4f2/auto_media_published_guard.png)

---

## 7. Kết luận & Khuyến nghị tiếp theo

1. **Phía Frontend (Gemini):** Đã hoàn tất 100% phạm vi công việc 07Q-B, giao diện mở rộng rộng rãi, tương thích responsive từ 375px đến 1440px+, hoàn toàn không chứa dữ liệu mock/runtime fallback, sẵn sàng phục vụ khi backend Codex 07Q-A hoàn tất triển khai các route `/api/v1/admin/topics/:topicId/media-auto/*` và `/api/v1/admin/media-auto/runs/*`.
2. **Khuyến nghị phối hợp:** Sau khi Codex hoàn tất migration cơ sở dữ liệu và kích hoạt module `MediaAutoModule`, hai bên có thể tiến hành kiểm thử tích hợp chéo (Cross-verification E2E) trực tiếp trên môi trường dev thực tế.
