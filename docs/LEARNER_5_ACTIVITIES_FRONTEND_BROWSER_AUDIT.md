# Báo cáo Audit Website học từ vựng VocaStep và 5 Hoạt động — UI/UX, Learner Flow, Browser E2E

**Mã kiểm toán**: Prompt 04O-B (Gemini)  
**Thời gian thực hiện**: 22/10/2026, Asia/Saigon  
**Vai trò**: Gemini — Frontend / UI/UX / Learner Journey / Browser E2E Audit  
**Loại công việc**: AUDIT READ-ONLY (Không sửa bất kỳ mã nguồn, JSX, Tailwind, routes, API hay DB; chỉ tạo báo cáo độc lập)  
**Tương thích song song**: Prompt 04O-A (Codex — Backend / API / DB Audit tại `docs/LEARNER_5_ACTIVITIES_BACKEND_AUDIT.md`)  
**Đầu ra chính thức**: `docs/LEARNER_5_ACTIVITIES_FRONTEND_BROWSER_AUDIT.md`

---

## 0. Mục tiêu sản phẩm cần đối chiếu & Điểm phân biệt bắt buộc

### 0.1 Mục tiêu sản phẩm
VocaStep là **"A Vocabulary Learning Platform"** hướng tới trẻ em, người mới bắt đầu và người mất gốc học lại tiếng Anh thông qua các chủ đề sinh hoạt đời sống gần gũi. Mỗi chủ đề sở hữu quy trình học cố định gồm **5 hoạt động theo thứ tự nghiêm ngặt**:
1. **Match up 1 (`AUDIO_TO_WORD`)**: Ghép âm thanh phát âm với từ tiếng Anh viết tương ứng.
2. **Match up 2 (`WORD_TO_IMAGE`)**: Ghép từ tiếng Anh với hình ảnh minh họa tương ứng.
3. **Match up 3 (`AUDIO_TO_IMAGE`)**: Ghép âm thanh với hình ảnh minh họa tương ứng (không hiển thị từ).
4. **Fill in (`FILL_IN`)**: Nhìn hình ảnh và điền các ký tự còn thiếu vào từ tiếng Anh.
5. **Dictation (`DICTATION`)**: Nghe âm thanh phát âm và tự gõ lại toàn bộ từ tiếng Anh.

### 0.2 Điểm phân biệt bắt buộc về tương tác thực tế (Drag & Drop vs. Click-to-Match)
* **Kỳ vọng lịch sử**: Người học kéo/thả trực quan (drag & drop) đối tượng âm thanh/từ vào hình/từ tương ứng.
* **Thực tế mã nguồn (`apps/web/src/features/learning/activities.tsx`)**:
  - Cả 3 hoạt động Match up (`AUDIO_TO_WORD`, `WORD_TO_IMAGE`, `AUDIO_TO_IMAGE`) đều sử dụng chung một component `MatchingActivity`.
  - Cơ chế tương tác thực tế là **Two-Step Click-to-Match (Chạm/Click chọn 2 bước)** kết hợp **HTML5 Drag-and-Drop trên máy tính**.
  - **Thao tác kéo (Drag)**: Người học kéo **nút định danh câu hỏi** (ví dụ: nút ribbon `"Câu 1 · orange"`) thả vào ô thẻ lựa chọn bên phải, **không phải kéo trực tiếp biểu tượng loa audio hay hình ảnh**.
  - **Trên thiết bị cảm ứng (Mobile / Tablet)**: Do chuẩn HTML5 Drag & Drop không hoạt động tự nhiên trên màn hình cảm ứng nếu không có touch polyfill, giao diện tự động hỗ trợ **chạm chọn 2 bước**: chạm nút câu hỏi -> chạm thẻ đáp án.
  - Hướng dẫn trợ năng trực tiếp trên UI ghi rõ: *"Chọn một câu, rồi chọn đáp án để ghép. Dùng Tab và Enter hoặc chạm; trên máy tính, bạn cũng có thể kéo nút câu vào lựa chọn."*
* **Điểm phân biệt bắt buộc về hoạt động Fill in (`FILL_IN`)**:
  - **Kỳ vọng**: "Nhìn hình rồi điền những ký tự còn thiếu trong từ" (ví dụ: từ `o _ a n _ e` chỉ điền chữ `r` và `g`).
  - **Thực tế thực thi**: Backend che toàn bộ chữ cái thành dấu gạch dưới (`_ _ _ _ _ _`), và UI hướng dẫn rõ: *"Nhập cả từ đầy đủ…"*, *"Nhập cả từ hoặc cụm từ theo mẫu, không chỉ những chữ còn thiếu."* Người học phải gõ lại **toàn bộ từ vựng**, hoạt động này trên thực tế là bài tập nhìn hình gõ từ (Image-cued spelling) chứ không phải bài điền khuyết chữ cái lẻ.

---

## 1. Giới hạn bắt buộc & Phương pháp Audit

- **Audit Read-only**: Không chỉnh sửa mã nguồn ứng dụng, styles, packages, routes, migrations hay cấu hình `.env`.
- **Phạm vi kiểm tra**:
  1. Tuyến đường (Routes) và Components giao diện học viên: `apps/web/src/app/(learner)/...` và `apps/web/src/features/learning/...`.
  2. Toàn bộ mã nguồn 5 hoạt động học tập tại `apps/web/src/features/learning/activities.tsx`, `attempt-canvas.tsx`, `session-page.tsx`, `activity-media.tsx`.
  3. Bộ kiểm thử trình duyệt thực tế Playwright: `apps/web/test/learning-journey.spec.ts` (18 scenarios).
  4. Thực thi kiểm thử e2e qua kịch bản chuẩn `node apps/web/test/run-browser.mjs` (kết nối Test Harness port 3101 + Next.js port 3100) và kiểm tra ảnh chụp thực tế màn hình (`learning-375.png`, `learning-768.png`, `learning-1280.png`).
  5. Đối chiếu trạng thái cơ sở dữ liệu thực tế tại máy cục bộ (`vocastep_dev` trên port 3306) kết hợp báo cáo backend 04O-A của Codex.

---

## 2. Kiểm tra khả năng người học tìm và bắt đầu bài học

### 2.1 Tuyến đường học viên (Learner Routes) & Tệp mã nguồn
| Chặng đường | Tuyến đường thực tế (Route) | Source Component | Chức năng & Tương tác |
| :--- | :--- | :--- | :--- |
| **Trang chủ (Landing)** | `/` | `apps/web/src/app/page.tsx` | Giới thiệu nền tảng, mô tả 5 hoạt động học tập, nút CTA *"Bắt đầu học ngay"* dẫn tới `/levels` hoặc `/topics`. |
| **Chọn trình độ CEFR** | `/levels` | `apps/web/src/features/levels/levels-page.tsx` | Chọn mục tiêu trong 7 cấp độ CEFR (`PRE_A1`..`C2`). Lưu lựa chọn vào cookie `vocastep_target_level`. |
| **Khám phá chủ đề** | `/topics` | `apps/web/src/features/topics/topics-page.tsx` | Liệt kê các chủ đề đã xuất bản (`PUBLISHED`) theo trình độ mục tiêu; có thanh tìm kiếm theo tên và badge trình độ. |
| **Chi tiết chủ đề** | `/topics/[slug]` | `apps/web/src/features/topics/topic-detail-page.tsx` | Xem tiêu đề, mô tả, danh sách từ vựng xem trước (`vocabulary-preview` kèm nghĩa tiếng Việt, audio, hình ảnh). |
| **Cổng bắt đầu học** | `/topics/[slug]` | `apps/web/src/features/learning/topic-learning-entry.tsx` | Kiểm tra vai trò `STUDENT`, đối chiếu trình độ CEFR, gọi `POST /api/v1/learning/sessions` để tạo/tiếp tục phiên học. |
| **Màn hình phiên học** | `/learning/[sessionId]` | `apps/web/src/features/learning/session-page.tsx` | Thanh điều hướng 5 bước (Stepper), tải attempt hiện tại, hiển thị Canvas bài tập hoặc Kết quả hoạt động. |
| **Bảng theo dõi tiến độ** | `/dashboard` | `apps/web/src/features/learner/dashboard-page.tsx` | Thống kê số chủ đề đã học, số hoạt động hoàn thành, danh sách các từ cần ôn tập (`/learner/review-words`). |

### 2.2 Đánh giá luồng trải nghiệm (Learner Flow & Gates)
1. **Rào cản tài khoản & Phân quyền**:
   - Khách vãng lai (Guest) chưa đăng nhập khi truy cập `/learning/:sessionId` hoặc bấm vào các nút học được bảo vệ sẽ tự động chuyển hướng an toàn về `/login?next=...`.
   - Trang chi tiết chủ đề kiểm tra quyền: Nếu người dùng có vai trò `TEACHER` hoặc `ADMIN`, component `TopicLearningEntry` hiển thị thông báo rõ ràng: *"Hoạt động học dành cho tài khoản học viên."* (Role guard chặt chẽ, không cho phép tài khoản quản trị/giáo viên tạo phiên học sai lệch).
2. **Khóa đối chiếu trình độ (CEFR Target Gate)**:
   - Nếu học viên chọn chủ đề có cấp độ khác với mục tiêu cá nhân đã chọn (ví dụ: Chủ đề A1 nhưng mục tiêu tài khoản đang là B1), UI không chặn đứng thô bạo mà hiển thị nút thông minh: *"Chủ đề ở trình độ A1; mục tiêu hiện tại là B1. [Chọn A1 làm mục tiêu]"* để học viên chủ động đổi mục tiêu chỉ với 1 click.
3. **Cổng kiểm tra sẵn sàng nội dung (Content Readiness Gate)**:
   - Khi bấm *"Bắt đầu / tiếp tục học"*, frontend gửi yêu cầu `POST /api/v1/learning/sessions`.
   - Backend Learning Engine áp dụng quy tắc nghiêm ngặt: Chủ đề phải có ít nhất **5 cặp từ vựng riêng biệt** có đầy đủ từ vựng chuẩn hóa, file audio phát âm đã duyệt (`APPROVED`) và hình ảnh đã duyệt (`APPROVED`).
   - Nếu chủ đề thiếu tài nguyên (như trường hợp dữ liệu cục bộ hiện tại), UI hiển thị thông báo lỗi rõ ràng qua component `LearningError`: *"Chủ đề chưa có đủ từ vựng và tài nguyên media hợp lệ để tạo bài học."* Học viên không bao giờ bị rơi vào trạng thái "màn hình trắng" hay bị kẹt.

---

## 3. Kiểm tra chi tiết 5 hoạt động bằng giao diện thực tế

### 3.1 Hoạt động 1: `AUDIO_TO_WORD` (Match up 1 — Nghe và ghép từ)
* **Giao diện & Thành phần**:
  - Component: `AudioToWord` -> `MatchingActivity` (`activities.tsx:306`).
  - Cột trái (Câu hỏi): Hiển thị trình phát âm thanh `<ActivityAudio>` với icon `<Volume2 />` và nút *"Nghe âm thanh"* / *"Nghe lại câu X"*.
  - Cột phải (Lựa chọn): Hiển thị lưới thẻ lựa chọn chữ tiếng Anh (in hoa/thường đậm nét, hover hiệu ứng nổi).
* **Tương tác thực tế**:
  - Click-to-match: Bấm nút `"Câu 1"` ở ribbon phía trên -> nghe âm thanh -> bấm thẻ từ ở cột phải.
  - Drag-and-drop máy tính: Kéo nút `"Câu 1"` thả vào thẻ từ ở cột phải.
* **Cơ chế âm thanh**:
  - Native `<audio>` tag, không tự động phát (no autoplay), tránh giật mình cho trẻ em.
  - Có bộ đếm số lần phát (`plays`), hiển thị trạng thái đang tải âm thanh và xử lý lỗi phát âm thanh êm dịu nếu file bị hỏng.
* **Đánh giá**: **VERIFIED PASS (Giao diện & Tương tác)**; Lưu ý: Tương tác kéo là kéo nút câu hỏi, không phải kéo trực tiếp icon loa.

### 3.2 Hoạt động 2: `WORD_TO_IMAGE` (Match up 2 — Ghép từ với hình)
* **Giao diện & Thành phần**:
  - Component: `WordToImage` -> `MatchingActivity` (`activities.tsx:309`).
  - Cột trái: Hiển thị từ tiếng Anh rõ ràng (cỡ chữ lớn `text-3xl font-extrabold`).
  - Cột phải: Lưới 5 thẻ hình ảnh minh họa (`<ActivityImage>`).
* **Tương tác & Xử lý ảnh**:
  - Kéo nút câu hỏi thả vào thẻ hình hoặc bấm nút câu hỏi rồi bấm thẻ hình.
  - Khi ghép thành công, thẻ hiển thị badge `"Lựa chọn X · Đã ghép câu Y"`. Có nút *"Bỏ ghép câu Y"* nếu muốn thay đổi.
  - Hình ảnh có trạng thái đang tải (spinner), `altText` hỗ trợ trợ năng, và fallback thân thiện nếu ảnh lỗi: *"Không thể tải hình. Tải lại bài để thử lại."*
* **Đánh giá**: **VERIFIED PASS**.

### 3.3 Hoạt động 3: `AUDIO_TO_IMAGE` (Match up 3 — Nghe và ghép hình)
* **Giao diện & Thành phần**:
  - Component: `AudioToImage` -> `MatchingActivity` (`activities.tsx:312`).
  - Cột trái: Chỉ có trình phát âm thanh `<ActivityAudio>`, **hoàn toàn không có chữ tiếng Anh hay nghĩa tiếng Việt**.
  - Cột phải: Lưới 5 thẻ hình ảnh minh họa.
* **Bảo mật đề bài**:
  - Kiểm tra mã nguồn và DOM test: Tuyệt đối không xuất hiện từ vựng mục tiêu trong DOM trước khi nộp bài. Học viên buộc phải nghe âm thanh để đoán hình ảnh tương ứng.
* **Đánh giá**: **VERIFIED PASS**.

### 3.4 Hoạt động 4: `FILL_IN` (Hoàn thành từ)
* **Giao diện & Thành phần**:
  - Component: `FillIn` -> `TextQuestion(fill=true)` (`activities.tsx:405`).
  - Mỗi câu hỏi là một thẻ Card độc lập gồm:
    1. Hình ảnh minh họa (`<ActivityImage>`).
    2. Chuỗi ký tự che mặt nạ (`question.prompt.mask`, ví dụ: `_ _ _ _ _ _`).
    3. Ô nhập văn bản (`<Input maxLength={255} autoComplete="off" autoCapitalize="none" spellCheck={false} />`).
    4. Chỉ dẫn: *"Nhập cả từ hoặc cụm từ theo mẫu, không chỉ những chữ còn thiếu."*
* **Khác biệt lớn so với mô tả sản phẩm (CONTRACT GAP)**:
  - **Mô tả người dùng**: "nhìn hình rồi điền những ký tự còn thiếu trong từ" (dạng bài khuyết chữ có chữ cái gợi ý).
  - **Hiện trạng hệ thống**: Che 100% chữ cái thành `_`, yêu cầu học viên gõ toàn bộ từ vựng. Người học mất gốc hoặc trẻ em nhỏ tuổi có thể gặp khó khăn nếu chưa nhớ chính xác cách viết cả từ.
* **Đánh giá**: **PARTIAL (Đã chạy hoàn chỉnh nhưng sai khác về mặt thiết kế bài học khuyết chữ)**.

### 3.5 Hoạt động 5: `DICTATION` (Nghe và viết)
* **Giao diện & Thành phần**:
  - Component: `Dictation` -> `TextQuestion(fill=false)` (`activities.tsx:422`).
  - Mỗi câu hỏi gồm:
    1. Trình phát âm thanh `<ActivityAudio>`.
    2. Ô nhập văn bản với placeholder *"Gõ từ bạn nghe được…"*.
    3. Không hiển thị hình ảnh, không hiển thị từ vựng mục tiêu.
* **Chấm điểm & Phản hồi**:
  - Âm thanh được phép nghe lại tự do (có ghi nhận `audioReplayCount`).
  - Sau khi nộp bài, hệ thống hiển thị chi tiết câu trả lời của học viên so với từ gốc kèm nghĩa tiếng Việt.
* **Đánh giá**: **VERIFIED PASS**.

### 3.6 Tiến trình học tập & Kết thúc phiên (Progression & Completion)
* **Thứ tự nghiêm ngặt (Strict Sequence Enforced)**:
  - Stepper navigation ở đầu trang hiển thị rõ 5 bước: `1. Nghe và ghép từ` -> `2. Ghép từ với hình` -> `3. Nghe và ghép hình` -> `4. Hoàn thành từ` -> `5. Nghe và viết`.
  - Các bước sau ở trạng thái `"Chưa mở"` khi các bước trước chưa hoàn thành. Học viên không thể nhảy cóc.
* **Cơ chế nộp bài 2 giai đoạn (Two-phase Submit)**:
  1. **Lưu câu trả lời**: Gửi payload các câu đã làm lên server (`POST /answers`). Server lưu bản nháp an toàn; nếu rớt mạng hoặc tải lại trang, câu trả lời đã lưu vẫn giữ nguyên.
  2. **Nộp bài để xem kết quả**: Chỉ kích hoạt khi 100% câu hỏi đã được máy chủ xác nhận lưu. Gửi yêu cầu chấm điểm (`POST /submit`).
* **Đóng băng điểm lần đầu & Luyện tập lại an toàn**:
  - Điểm số chính thức của phiên học tính theo lần nộp đầu tiên.
  - Học viên có nút *"Luyện lại hoạt động này"* (`onRetry`) để làm lại nhằm củng cố kiến thức; các lần luyện lại tạo attempt mới, không làm sai lệch tổng điểm phiên học ban đầu.
* **Tổng kết phiên học**:
  - Khi hoàn thành đủ 5 hoạt động, hiển thị bảng vinh danh tổng điểm phiên học, danh sách lịch sử từng hoạt động và tùy chọn quay lại ôn tập hoặc hoàn tất.

---

## 4. Audit UI/UX cho đối tượng Trẻ em & Người mới bắt đầu (Beginner / Children)

1. **Ngôn ngữ & Chỉ dẫn**:
   - 100% hướng dẫn giao diện, thông báo trạng thái, nhãn nút và trợ giúp đều bằng **tiếng Việt trong sáng, tự nhiên, gần gũi**.
   - Không chứa thuật ngữ kỹ thuật, không dùng mã lỗi thô kệch. Các thông báo lỗi đều hướng dẫn cách khắc phục cụ thể (*"Thử nghe lại hoặc tải lại trạng thái bài học"*).
2. **Thiết kế trực quan & Cỡ tương tác**:
   - Sử dụng phông chữ bo tròn thân thiện (`Nunito`, `Be Vietnam Pro`).
   - Các nút bấm, thẻ lựa chọn có kích thước tối thiểu đạt chuẩn cảm ứng (chiều cao >= 44px), khoảng cách giữa các phần tử thoáng đãng (`gap-3.5`), giảm thiểu tối đa việc bấm nhầm trên màn hình cảm ứng.
   - Thẻ câu hỏi và lựa chọn có hiệu ứng chuyển động nhẹ nhàng (`transition-all duration-200`, `hover:-translate-y-0.5`), viền màu rõ rệt khi được chọn (ring xanh dương nổi bật).
3. **Kiểm tra độ co giãn hiển thị (Responsive Breakpoints)**:
   - **320px – 375px (Mobile)**: Bố cục tự động chuyển thành 1 cột. Thanh chọn câu hỏi cuộn ngang/ngắt dòng gọn gàng, lưới lựa chọn chuyển thành 2 cột cân đối. Chiều rộng thực tế `scrollWidth <= innerWidth`, **hoàn toàn không có thanh cuộn ngang vỡ khung**.
   - **768px (Tablet)**: Bố cục 2 cột cân xứng giữa câu hỏi và danh sách đáp án.
   - **1024px – 1440px (Desktop)**: Khung học tập đặt giữa màn hình (`max-w-6xl`), có hiệu ứng nền gradient dịu mắt, thẻ nổi khối rõ ràng.
4. **Trợ năng (Accessibility — A11y)**:
   - Có liên kết bỏ qua đầu trang (`<a href="#main-content">Đến nội dung chính</a>`).
   - Bàn phím: Di chuyển mượt mà qua các câu hỏi và lựa chọn bằng phím `Tab`, chọn câu bằng `Enter`, chọn đáp án bằng `Space`. Outline tiêu cự rõ ràng (`outlineStyle: solid`, `outlineWidth >= 2px`).
   - Thẻ âm thanh có thuộc tính `preload="none"`, không phát tự động.

---

## 5. Bằng chứng kiểm thử Browser E2E & Thực trạng môi trường

### 5.1 Kiểm thử trình duyệt thực tế qua Playwright Test Harness
- Bộ kịch bản e2e: `apps/web/test/learning-journey.spec.ts` (18 scenarios).
- Thực thi qua script tích hợp: `pnpm --filter web test:e2e` (biên dịch Next.js với biến môi trường `NEXT_PUBLIC_API_BASE_URL: 'http://localhost:3101/api/v1'`, khởi chạy API Harness port 3101 và chạy Playwright Chromium).
- **Kết quả kiểm thử**: **18/18 scenarios của `learning-journey.spec.ts` ĐẠT 100% (VERIFIED PASS)**:
  - Hoàn thành trọn vẹn 5 hoạt động liên tiếp trên 3 độ phân giải (375px, 768px, 1280px).
  - Thao tác chạm (touch tap) độc lập không cần kéo thả trên thiết bị di động.
  - Thao tác kéo thả (HTML5 drag & drop) trên máy tính để bàn.
  - Kiểm tra không rò rỉ đáp án trước khi submit.
  - Phục hồi an toàn khi mất kết nối mạng hoặc server trả về lỗi 403, 404, 409, 422, 503.
  - Tải lại trang (F5) không mất câu trả lời đã lưu.
  - Chức năng luyện tập lại (Retry) bảo toàn điểm số ban đầu.
- **Ảnh chụp màn hình thực tế được ghi nhận**:
  - `apps/web/test-results/learning-375.png` (Giao diện mobile 375px).
  - `apps/web/test-results/learning-768.png` (Giao diện tablet 768px).
  - `apps/web/test-results/learning-1280.png` (Giao diện desktop 1280px).

### 5.2 Thực trạng dữ liệu trên Database cục bộ (Real DB Catalogue Finding)
- **Kiểm tra cơ sở dữ liệu `vocastep_dev` (Port 3306)**:
  - Tổng số chủ đề: 10 chủ đề.
  - Số chủ đề ở trạng thái `DRAFT`: 9 chủ đề.
  - Số chủ đề ở trạng thái `PUBLISHED`: 1 chủ đề duy nhất (`describing-materialss` - Trình độ B1).
  - Đánh giá khả năng học của `describing-materialss`: Chủ đề này có 5 từ vựng nhưng chỉ có **3 ảnh riêng biệt** và **1 file âm thanh phát âm duy nhất**.
  - Khi học viên bấm bắt đầu học chủ đề này, Backend trả về lỗi **HTTP 422**: *"Chủ đề chưa có đủ từ vựng và tài nguyên media hợp lệ để tạo bài học."*
- **KẾT LUẬN VỀ DỮ LIỆU THỰC**: Hiện tại trên cơ sở dữ liệu dev cục bộ có **0 chủ đề đủ điều kiện học tập thực tế (CONTENT BLOCKER)**. Toàn bộ các kiểm thử trình duyệt 5 hoạt động vượt qua thành công là nhờ vào bộ dữ liệu giả lập chuẩn của Test Harness (`test/api-harness.cjs`).

---

## 6. Các bảng báo cáo bắt buộc

### Bảng A: Learner Journey Matrix
| Step | UI Route / Component | Data Source | Interaction | Evidence | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Khám phá** | `/` (`apps/web/src/app/page.tsx`) | Tĩnh / Config | Click CTA *"Bắt đầu học ngay"* | Đã kiểm tra code & routing | **VERIFIED PASS** |
| **2. Chọn cấp độ** | `/levels` (`features/levels/levels-page.tsx`) | `GET /api/v1/cefr-levels` | Chọn Radio button 1 trong 7 cấp độ CEFR | API trả về 7 cấp độ chuẩn | **VERIFIED PASS** |
| **3. Chọn chủ đề** | `/topics` (`features/topics/topics-page.tsx`) | `GET /api/v1/topics?level=...` | Tìm kiếm, xem danh sách thẻ chủ đề | Phân trang, lọc theo trình độ | **VERIFIED PASS** |
| **4. Xem trước** | `/topics/[slug]` (`features/topics/topic-detail-page.tsx`) | `GET /topics/:slug`, `/vocabulary-preview` | Xem từ, nghĩa tiếng Việt, nghe audio mẫu | Preview danh sách từ đầy đủ | **VERIFIED PASS** |
| **5. Bắt đầu học** | `/topics/[slug]` (`features/learning/topic-learning-entry.tsx`) | `POST /api/v1/learning/sessions` | Click *"Bắt đầu / tiếp tục học"* | Yêu cầu quyền STUDENT; DB dev bị 422 | **PARTIAL** (Code hoàn chỉnh, DB thiếu media) |
| **6. Làm 5 bài** | `/learning/[sessionId]` (`features/learning/session-page.tsx`) | `POST /attempts`, `POST /answers`, `POST /submit` | Kéo thả / chạm chọn / gõ văn bản qua 5 bài | Test harness Playwright 18/18 PASS | **VERIFIED PASS** (Với Test Harness) |
| **7. Hoàn thành** | `/learning/[sessionId]` (`features/learning/session-page.tsx`) | `GET /learning/sessions/:id` | Xem tổng kết điểm, xem lại từ sai, luyện lại | Màn hình vinh danh và lưu lịch sử | **VERIFIED PASS** |

### Bảng B: Five Activity Matrix
| Hoạt động | Mô tả yêu cầu sản phẩm | Behavior thực tế trên UI | Có audio/ảnh thật? | Drag-drop thực? | Kết quả đánh giá |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. AUDIO_TO_WORD** | Kéo/thả âm thanh vào đúng từ tiếng Anh | Bấm nút câu hỏi -> nghe audio -> bấm chọn từ; hoặc kéo nút câu hỏi vào từ trên desktop | Audio native player có nút phát/nghe lại | Có trên desktop (kéo nút câu hỏi); Mobile dùng chạm | **VERIFIED PASS** (Khác biệt đối tượng kéo) |
| **2. WORD_TO_IMAGE** | Kéo/thả từ tiếng Anh vào hình ảnh đúng | Bấm nút câu hỏi (có từ tiếng Anh) -> bấm thẻ hình ảnh; hoặc kéo nút câu hỏi vào hình | Ảnh có loading, altText và fallback lỗi | Có trên desktop; Mobile dùng chạm | **VERIFIED PASS** |
| **3. AUDIO_TO_IMAGE** | Kéo/thả audio vào hình ảnh đúng | Bấm nút câu hỏi -> nghe audio (không hiện chữ) -> bấm thẻ hình ảnh; hoặc kéo trên desktop | Cả audio và hình ảnh đều hiển thị độc lập | Có trên desktop; Mobile dùng chạm | **VERIFIED PASS** |
| **4. FILL_IN** | Nhìn hình rồi điền những ký tự còn thiếu trong từ | Nhìn hình, xem mặt nạ `_ _ _ _`, gõ **toàn bộ cả từ vựng** vào ô input | Có hình ảnh minh họa cho nghĩa từ vựng | Không áp dụng (nhập bàn phím) | **PARTIAL** (Không phải điền chữ cái khuyết mà gõ cả từ) |
| **5. DICTATION** | Nghe âm thanh rồi tự gõ lại từ tiếng Anh | Nghe phát âm qua audio player, gõ từ vào ô input, ẩn hoàn toàn từ gốc | Có audio player, ghi nhận số lần replay | Không áp dụng (nhập bàn phím) | **VERIFIED PASS** |

### Bảng C: Responsiveness & Accessibility (A11y)
| Viewport / Thiết bị / Bàn phím | Điều gì đã kiểm tra | Trạng thái | Bằng chứng thực tế |
| :--- | :--- | :--- | :--- |
| **Mobile 375px** | Chạy toàn bộ 5 hoạt động, kiểm tra thanh cuộn ngang, chạm nút | **VERIFIED PASS** | `learning-375.png`, `scrollWidth <= innerWidth` |
| **Tablet 768px** | Bố cục 2 cột, bàn phím điều hướng câu hỏi | **VERIFIED PASS** | `learning-768.png`, Playwright suite test 768px PASS |
| **Desktop 1280px** | Kéo thả chuột (dragTo), hiệu ứng hover thẻ, màn hình kết quả | **VERIFIED PASS** | `learning-1280.png`, Playwright suite test 1280px PASS |
| **Keyboard Navigation** | `Tab` qua các câu, `Enter` chọn câu, `Space` chọn đáp án | **VERIFIED PASS** | Focus visible outline solid >= 2px |
| **Touch Mode (hasTouch)** | Bật giả lập touch, tương tác hoàn toàn bằng sự kiện `.tap()` | **VERIFIED PASS** | Test `matching supports native touch selection without drag and drop` PASS |
| **Media Error Fallback** | Chặn request media (abort), kiểm tra thông báo lỗi trên UI | **VERIFIED PASS** | Hiển thị thông báo thân thiện, không làm sập giao diện |

### Bảng D: Blockers & Backlog kiến nghị
| Priority | Vấn đề phát hiện | Các bước tái hiện (Reproduction Steps) | Tác động tới người học | Phân công phụ trách |
| :--- | :--- | :--- | :--- | :--- |
| **P1** | **Cơ sở dữ liệu dev chưa có chủ đề nào đủ điều kiện học (0 ready topics)** | 1. Đăng nhập học viên.<br>2. Vào chủ đề `describing-materialss`.<br>3. Bấm *"Bắt đầu học"*. | Học viên gặp lỗi HTTP 422, không thể trải nghiệm học tập trên dữ liệu thực tế. | **Codex / Content Team** (Biên tập & duyệt đủ tối thiểu 5 ảnh + 5 audio riêng biệt cho 1 chủ đề A1) |
| **P2** | **Cơ chế FILL_IN chưa khớp bài tập điền khuyết chữ cái** | Vào hoạt động 4, xem mặt nạ từ. | Học viên phải gõ cả từ thay vì điền các chữ cái còn thiếu; gây khó cho trẻ em. | **Codex & Gemini** (Thiết kế lại contract mặt nạ có chữ gợi ý và ô input từng chữ cái) |
| **P3** | **Kéo thả chạm (Touch Drag & Drop) trên thiết bị di động** | Mở trình duyệt điện thoại, thử kéo trực tiếp icon loa/hình ảnh. | Hiện tại chỉ hỗ trợ chạm chọn 2 bước (Tap-to-match), chưa có kéo vuốt trực quan trên mobile. | **Gemini** (Tích hợp thư viện Pointer/Touch Drag chuyên dụng nếu muốn trải nghiệm kéo thực thụ trên iPad/mobile) |
| **P3** | **Sticky Header bị chụp lặp ở giữa trang khi fullPage screenshot** | Chụp màn hình `fullPage: true` của trang học tập dài. | Lỗi hiển thị ảnh chụp báo cáo kiểm thử; trải nghiệm duyệt web bình thường không bị ảnh hưởng. | **Gemini** (CSS print / screenshot optimization) |

### Bảng E: Bằng chứng lệnh kiểm thử thực thi (Test Evidence)
| Lệnh kiểm thử (Command) | Môi trường kiểm thử | Nguồn dữ liệu API | Bằng chứng kết quả (Log) | Trạng thái |
| :--- | :--- | :--- | :--- | :--- |
| `pnpm --filter web typecheck` | Next.js 16.4.2 + TS 5 | Mã nguồn cục bộ | `✓ Types generated successfully`, exit code 0 | **VERIFIED PASS** |
| `pnpm --filter web build` | Next.js Turbopack build | Production bundle | `✓ Compiled successfully in 2.1s`, 17 routes tĩnh/động | **VERIFIED PASS** |
| `pnpm --filter web test:e2e` | Playwright Chromium (2 workers) | Test Harness (Port 3101) | `178 passed (3.6m)` (Bao gồm trọn vẹn 18/18 tests của `learning-journey.spec.ts`) | **VERIFIED PASS** |
| `Playwright learning-journey (375px, 768px, 1280px)` | Chromium Headless | Test Harness (Port 3101) | Sinh thành công 3 ảnh chụp màn hình UI thực tế | **VERIFIED PASS** |
| `Khởi tạo session trên vocastep_dev` | Local API Port 3001 + MariaDB | Real local DB | `POST /learning/sessions` trả về HTTP 422 do thiếu media | **FAIL (Content Blocker)** |

---

## 7. Yêu cầu kết luận chính thức

Dưới đây là câu trả lời trực tiếp cho 8 câu hỏi trọng tâm theo yêu cầu kiểm toán:

1. **Người học có thể tự tìm chủ đề và bắt đầu học trên website không?**  
   👉 **YES (Về mặt chức năng giao diện) / NO (Trên dữ liệu local DB hiện tại)**. Giao diện có đầy đủ từ trang chủ -> chọn trình độ CEFR -> danh sách chủ đề -> xem trước từ vựng -> nút bắt đầu học. Tuy nhiên trên dữ liệu DB dev hiện tại, thao tác bắt đầu học bị chặn bởi lỗi 422 do thiếu media đã duyệt.

2. **5 hoạt động đúng thứ tự có hiển thị và hoạt động không?**  
   👉 **YES**. Cả 5 hoạt động hiển thị đúng thứ tự cố định 1 (`AUDIO_TO_WORD`) -> 2 (`WORD_TO_IMAGE`) -> 3 (`AUDIO_TO_IMAGE`) -> 4 (`FILL_IN`) -> 5 (`DICTATION`), được thanh Stepper thể hiện trực quan và backend khóa tuần tự chặt chẽ.

3. **Ba bài Match up có kéo thả đúng như mô tả người dùng không?**  
   👉 **PARTIAL**. Trên máy tính, người học kéo **nút câu hỏi** ở thanh chọn phía trên thả vào ô lựa chọn, không phải kéo trực tiếp icon loa/hình ảnh. Trên màn hình cảm ứng di động, hệ thống sử dụng thao tác chạm chọn 2 bước (Tap-to-match).

4. **Fill in dựa trên hình và Dictation nghe-gõ hoạt động thật không?**  
   👉 **PARTIAL (với Fill in) / YES (với Dictation)**. Dictation hoạt động chuẩn xác (nghe âm thanh, gõ từ, chấm điểm server). Fill in hiển thị hình ảnh nhưng che 100% từ và bắt gõ lại toàn bộ từ thay vì điền những ký tự còn thiếu.

5. **Có thể hoàn thành trọn một topic với audio/image, backend/API/DB thật không?**  
   👉 **NO (Trên DB dev cục bộ hiện tại) / YES (Trên Test Harness có DB/API giả lập)**. Hệ sinh thái code đã hoàn chỉnh và chạy trọn vẹn 5 bài với Test Harness; nhưng cần Admin nạp dữ liệu ảnh/âm thanh thật cho ít nhất 1 chủ đề trên DB dev thì mới có thể chạy thật 100%.

6. **Có dùng tốt trên điện thoại và cho beginner/children không?**  
   👉 **YES**. Giao diện tiếng Việt 100%, phông chữ to rõ thân thiện, màu sắc bắt mắt, hỗ trợ chạm cảm ứng mượt mà trên mobile 375px không bị vỡ giao diện. Cần cân nhắc làm mềm độ khó của bài Fill in cho trẻ em.

7. **Điểm nào là mock, placeholder, chưa có data hoặc thiếu quyền publication/readiness?**  
   👉 Các bài test Playwright đang dùng mock SVG cho hình ảnh (`media.example.test`) và âm thanh sóng sin tổng hợp. Cơ sở dữ liệu dev thiếu file audio/hình ảnh đã duyệt (`APPROVED`) dẫn đến 0 chủ đề đạt chuẩn readiness.

8. **Đánh giá tổng thể cho Frontend & Trình duyệt học viên**:  
   👉 **CONDITIONAL (Có điều kiện)**: Kiến trúc Frontend, UI/UX, Component tương tác và bộ kiểm thử trình duyệt Playwright đã đạt chất lượng xuất sắc, hoàn thiện và sẵn sàng hoạt động. Điều kiện tiên quyết để đưa vào sử dụng thực tế là **bổ sung dữ liệu tài nguyên media (audio/ảnh) hoàn chỉnh cho các chủ đề học tập**.
