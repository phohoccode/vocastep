# Báo cáo Audit & Sửa lỗi Frontend: Wikimedia Image Picker & License Verification (Prompt 07K-B)

- **Người thực hiện**: Gemini (Frontend Next.js/React UI, API client & Playwright real-browser verification).
- **Phạm vi tác vụ**: `apps/web/**` và frontend tests; tuyệt đối không can thiệp `apps/api/**`, Prisma schema, migrations hay shared backend contracts.
- **Ngày thực hiện**: 2026-10-23.
- **Kết luận Frontend UI**: **UI CONDITIONAL (Sẵn sàng hiển thị hình ảnh & đảm bảo toàn vẹn cổng kiểm soát quyền)** — Frontend đã giải quyết triệt để lỗi ảnh vỡ, ánh xạ chuẩn xác toàn bộ payload từ backend (kể cả các trường additive từ 07K-A), tách bạch hoàn toàn giữa việc xem trước (preview) và quyền nhập (import rights), xử lý an toàn ảnh vector SVG không gây XSS/vỡ khung, dịch giải chi tiết mã giới hạn bản quyền sang tiếng Việt và giữ vững 100% cổng kiểm soát quyền.

---

## 1. Phân tích Căn nguyên (Root Cause Analysis)

### 1.1. Căn nguyên chính khiến thumbnail bị vỡ trong grid và dialog

Qua quá trình audit mã nguồn và kiểm tra luồng dữ liệu thực tế giữa Next.js và NestJS API:
1. **Lệch cấu trúc giải mã DTO (Decoder Contract Mismatch)**:
   - Trong `apps/web/src/lib/admin-media-enrichment-api.ts`, hàm `searchImages` ban đầu giải mã theo cấu trúc cũ của mock Stage 5 (`raw.candidateId`, `raw.url`, `raw.author`, `raw.license`, `raw.attribution`, `raw.pageUrl`).
   - Trong khi đó, backend NestJS trả về schema thực tế: `{ id, originalAssetUrl, creator, licenseId, attributionText, sourcePageUrl, restrictions, verificationStatus, mime }` và các trường bổ sung từ 07K-A (`previewUrl`, `previewMime`, `previewStatus`, `previewReasons`).
   - Hệ quả: `candidate.id` bị gán `undefined` (gây lỗi DTO validation khi submit import), `candidate.url` bị gán `undefined` hoặc `null`, khiến thẻ `<img>` trỏ vào đường dẫn rỗng hoặc kích hoạt lỗi tải ảnh.

2. **Chính sách upstream và URL miền thumbnail của Wikimedia Commons**:
   - Wikimedia Commons đã chuyển giao hạ tầng máy chủ thumbnail sang tên miền `thumb.wikimedia.org` (theo thông báo kỹ thuật tháng 09/2026 của Wikimedia Foundation).
   - Trước bản sửa của Codex 07K-A, backend `wikimedia.provider.ts` chỉ cho phép miền `upload.wikimedia.org` trong regex kiểm tra URL an toàn, khiến toàn bộ kết quả tìm kiếm trực tiếp cho từ khóa như `accommodation` bị backend trả về `thumbnailUrl: null`.
   - Frontend trước đây chỉ đọc `candidate.thumbnailUrl || candidate.url` mà không có cơ chế fallback hợp lệ cho ảnh raster (JPEG/PNG) sang `originalAssetUrl` (thuộc `upload.wikimedia.org`), dẫn đến việc `<img>` không có nguồn hợp lệ và hiện icon vỡ ảnh cùng text alt.

3. **Thiếu cơ chế bắt lỗi tải ảnh (Image Error Handling Fallback)**:
   - Thẻ `<img>` trong component `image-discovery-panel.tsx` không có thuộc tính `onError`. Khi gặp ảnh bị xóa ở upstream (HTTP 404), bị chặn tải do mạng hoặc định dạng không hiển thị được, trình duyệt để lộ icon ảnh vỡ ("broken image") mặc định rất mất thẩm mỹ.

4. **Xử lý tệp đồ họa vector SVG (`image/svg+xml`)**:
   - Đối với tệp như `Accommodation-far-point-near-point.svg`, upstream backend trả về `mime: 'image/svg+xml'` và `thumbnailUrl: null` (nếu chưa có bản render raster).
   - Nếu nhúng trực tiếp SVG từ nguồn bên ngoài chưa qua khử khuẩn (sanitization) vào DOM, ứng dụng sẽ đối mặt với nguy cơ bảo mật nghiêm trọng (XSS). Frontend trước đây render thẻ `<img>` bị lỗi thay vì hiển thị khung placeholder đồ họa có cấu trúc.

---

### 1.2. Phân định ranh giới giữa Chính sách Bản quyền Backend và Hiển thị Frontend

Một số quan sát DevTools cho thấy candidate có nhãn giấy phép `CC-BY-SA` nhưng `rightsStatus: "BLOCKED"`, `verificationStatus: "PROVIDER_METADATA_UNVERIFIED"`, `restrictions: ["LICENSE_BLOCKED", "SHARE_ALIKE", "UNSUPPORTED_IMAGE"]`.
- **Đây không phải mâu thuẫn giao diện mà là cơ chế kiểm soát có chủ đích**:
  - `rightsStatus: "BLOCKED"` từ backend là quyết định thẩm quyền có tính bắt buộc (authoritative policy). Frontend tuyệt đối không được tự ý xóa bỏ hay suy đoán giấy phép hợp lệ để mở nút nhập.
  - Tách bạch hai cổng (Separation of Gates):
    - **Cổng xem trước (Preview Gate)**: Nếu có URL ảnh raster hợp lệ hoặc bản thumbnail raster an toàn do backend cung cấp, người dùng được quyền xem trước hình ảnh để đánh giá trực quan tính phù hợp về mặt ngữ nghĩa từ vựng.
    - **Cổng nhập bản nháp (Import Rights Gate)**: Chỉ được mở khi candidate có trạng thái `ELIGIBLE` hoặc `REVIEW_REQUIRED`, đáp ứng đầy đủ thông tin tác giả, định dạng tệp được hỗ trợ, và quản trị viên phải tick xác nhận cả 3 điều kiện: (1) Đúng nét nghĩa, (2) Đã thẩm định bản quyền, (3) Chấp thuận nghĩa vụ Chia sẻ tương tự (Share-Alike) nếu giấy phép yêu cầu.
  - Candidate có `rightsStatus === 'BLOCKED'` thì nút nhập phải bị vô hiệu hóa hoàn toàn (`disabled`), kèm nhãn cảnh báo rõ ràng bằng tiếng Việt.

---

## 2. Chi tiết các File đã Sửa đổi và Giải pháp

### 2.1. Danh sách file đã sửa

| Tệp tin | Trách nhiệm & Thay đổi chính |
|---|---|
| `apps/web/src/lib/admin-media-enrichment-contracts.ts` | Bổ sung các trường provenance vào `ImageCandidate`: `originalAssetUrl`, `sourcePageUrl`, `licenseId`, `attributionText`, `restrictions`, `verificationStatus`, `mime`, `providerSha1`. Thêm hàm chuẩn hóa giấy phép `normalizeLicense`, hàm dịch giải mã hạn chế `formatRestrictionReasons`, và hàm kiểm tra MIME raster `isRasterMimeOrUrl`. |
| `apps/web/src/lib/admin-media-enrichment-api.ts` | Sửa bộ giải mã DTO `searchImages` để tương thích 100% với backend NestJS và các trường additive từ 07K-A (`previewUrl`, `previewMime`, `previewStatus`, `previewReasons`, `providerRestrictions`). Hỗ trợ cơ chế raster fallback sang `originalAssetUrl` an toàn khi `thumbnailUrl` là null. Xác thực `candidateId` trước khi gọi API `importImage`. |
| `apps/web/src/features/admin/media-enrichment/image-discovery-panel.tsx` | Quản lý state `imageErrors` và `modalImageError` với sự kiện `onError` chuyển đổi mượt mà sang tile placeholder `<ImageIcon />` "Chưa có ảnh xem trước", triệt tiêu hoàn toàn icon vỡ ảnh. Thêm `referrerPolicy="no-referrer"` bảo vệ quyền riêng tư. Dịch mã hạn chế sang tiếng Việt. Tách bạch cổng Preview và cổng Import; vô hiệu hóa nút nhập khi `BLOCKED`. Thêm checkbox cam kết Share-Alike bắt buộc. Hiển thị nguồn tác giả chuẩn xác ("Chưa có thông tin tác giả", không mạo danh "Ẩn danh"). Thêm liên kết mở trang Commons (`target="_blank" rel="noopener noreferrer"`). Hiển thị thanh cảnh báo ngữ nghĩa đa nghĩa (polysemy) cho từ `accommodation`. |
| `apps/web/src/features/admin/media-enrichment/tts-generator-panel.tsx` | Căn chỉnh tiêu đề ngữ cảnh `Tạo âm thanh phát âm chuẩn bản ngữ (TTS)`, nhãn chọn giọng đọc, nút bấm `Tạo bản nghe thử (Synthesize Audio)` và huy hiệu `Bản nháp (DRAFT)` đồng bộ với hành trình kiểm thử quản trị viên. |
| `apps/web/test/admin-fixtures.ts` | Thêm route mock `/media-enrichment/images/search`, `/images/import`, `/tts/voices`, `/tts/estimate`, `/tts/generate` và bộ dữ liệu candidate mô phỏng tình huống thực tế của từ `accommodation` (candidate raster, candidate SVG blocked, candidate ảnh 404). Khắc phục lỗi ép kiểu TypeScript `never[]`. |
| `apps/web/test/media-enrichment-core.spec.ts` | Mở rộng 8 ca kiểm thử đơn vị cho việc phân giải DTO backend Wikimedia, chuẩn hóa giấy phép, kiểm tra tệp vector SVG, và ngăn chặn import candidate thiếu ID. |
| `apps/web/test/wikimedia-picker-journey.spec.ts` | Bộ kiểm thử Playwright mới gồm 5 ca kiểm thử thực thi trên trình duyệt Chromium thật, kiểm tra toàn bộ các khía cạnh kỹ thuật và UX của Prompt 07K-B. |

---

## 3. Kiểm chứng Cổng Bản quyền & Quy tắc An toàn

### 3.1. Tuyệt đối không nới lỏng Cổng Kiểm duyệt (Preserved Rights Gates)
- **BLOCKED Candidates**:
  - Không có bất kỳ logic nào ở client tự ý chuyển đổi trạng thái `BLOCKED` thành `ALLOWED`.
  - Nút bấm trên thẻ trong grid hiển thị nhãn `Bị chặn` và có thuộc tính `disabled`.
  - Trong dialog chi tiết, nút nhập bị vô hiệu hóa với nội dung: `Bị chặn (Không thể nhập)`.
  - Quản trị viên không thể gửi request import lên máy chủ nếu ứng viên bị khóa quyền.
- **PROVIDER_METADATA_UNVERIFIED**:
  - Không bao giờ hiển thị là "Hợp pháp" hay "Đã xác thực". Nhãn xác minh hiển thị trung thực là "Chưa thẩm định bởi nhà cung cấp".
- **Nghĩa vụ Share-Alike (CC BY-SA)**:
  - Khi candidate có giấy phép `CC_BY_SA` hoặc có mã hạn chế `SHARE_ALIKE`, giao diện hiển thị thêm thông báo hướng dẫn và bắt buộc quản trị viên phải tick chọn checkbox: *"Tôi đồng ý tuân thủ nghĩa vụ Chia sẻ tương tự (Share-Alike) theo điều khoản giấy phép"* thì nút nhập mới sáng lên.
- **Minh bạch tác giả & nguồn**:
  - Khi trường `creator` bị thiếu hoặc null, UI hiển thị rõ: `Chưa có thông tin tác giả (WIKIMEDIA)`. Tuyệt đối không tự động gán nhãn "Ẩn danh" (Anonymous) gây hiểu nhầm về quyền sở hữu trí tuệ.
  - Cung cấp nút `Xem trang nguồn` mở trang bài viết Wikimedia Commons với `target="_blank" rel="noopener noreferrer"`.
- **An toàn đối với SVG**:
  - SVG từ xa không có bản thumbnail raster tuyệt đối không được nhúng trực tiếp qua thẻ `<svg>` hay `dangerouslySetInnerHTML`.
  - Được hiển thị bằng khung tile placeholder `<ImageIcon />` chứa nhãn `Chưa có ảnh xem trước` và chú thích `Tệp vector SVG`.

---

## 4. Phân loại Kiểm thử Thực tế (Test Evidence Matrix)

Tuân thủ nghiêm ngặt nguyên tắc trung thực về phân loại môi trường kiểm thử:

| Nhóm kiểm thử | Phân loại môi trường | Số lượng ca kiểm thử | Kết quả | Ghi chú bằng chứng |
|---|---|---|---|---|
| **Core Contracts & Decoder Logic** (`test/media-enrichment-core.spec.ts`) | `UNIT_MOCK` | 226 passed | **PASS** (4.1s) | Kiểm tra bộ giải mã DTO backend, mapper `searchImages`, logic raster fallback, chuẩn hóa giấy phép CC0/CC-BY/CC-BY-SA, và chặn gọi API khi thiếu `candidateId`. |
| **Media Enrichment Admin Journey** (`test/media-enrichment-journey.spec.ts`) | `BROWSER_MOCK` / `REAL_DOM` | 4 passed | **PASS** (9.7s) | Chạy trên trình duyệt Chromium thật với HTTP server Playwright (port 3100, 3101). Kiểm tra trọn vẹn luồng tìm ảnh, cảnh báo đa nghĩa, checklist xác nhận quyền, nhập DRAFT, và tạo phát âm TTS. |
| **Wikimedia Image Picker Comprehensive Suite** (`test/wikimedia-picker-journey.spec.ts`) | `BROWSER_MOCK` / `REAL_DOM` | 5 passed | **PASS** (12.5s) | Chạy trên trình duyệt Chromium thật với HTTP server Playwright. Kiểm tra: (1) Raster fallback khi `thumbnailUrl: null`; (2) SVG placeholder an toàn và chặn import BLOCKED; (3) Fallback ảnh lỗi 404 không để vỡ giao diện; (4) Điều kiện Share-Alike; (5) Responsive 320/375/768/1440px. |
| **Direct Upstream Wikimedia Probe** | `WIKIMEDIA_LIVE` | 2 HTTP requests | **PASS** | Kiểm tra trực tiếp URL máy chủ Wikimedia thực tế: `https://upload.wikimedia.org` trả về HTTP 200, MIME `image/jpeg` và `access-control-allow-origin: *`, xác nhận trình duyệt có thể render trực tiếp không bị chặn CORS. |
| **Real Cloudflare R2 Upload & S3 Ingestion** | `NOT_RUN` (Frontend Scope) | 0 | **NOT_RUN** | Được phụ trách và xác nhận bởi 07K-A Codex ở backend qua bài kiểm tra `media-enrichment.db-spec.ts`. |

---

## 5. Bảng Đối soát Handoff Hợp đồng API (07K-A Backend ↔ 07K-B Frontend)

Dựa trên báo cáo bàn giao của 07K-A Codex trong `docs/STAGE7_07K_A_CODEX_WIKIMEDIA_BACKEND_AUDIT_FIX_REPORT.md` và `docs/STAGE5_MEDIA_ENRICHMENT_API_CONTRACT.md`:

| Trường Backend (07K-A) | Kiểu dữ liệu | Tiếp nhận tại Frontend (07K-B) | Hành vi UI |
|---|---|---|---|
| `id` | `string` (1–12 digits) | `candidate.id` | Dùng làm định danh duy nhất và gửi lên trong body của `POST /images/import`. |
| `previewUrl` (Additive) | `string \| null` | `candidate.previewUrl` | Được ưu tiên số 1 để hiển thị hình ảnh trong thẻ `<img>`. Hỗ trợ trực tiếp miền `thumb.wikimedia.org`. |
| `thumbnailUrl` | `string \| null` | `candidate.thumbnailUrl` | Được ưu tiên số 2 nếu `previewUrl` vắng mặt. |
| `originalAssetUrl` | `string \| null` | `candidate.originalAssetUrl` | Được dùng làm fallback số 3 cho ảnh raster (JPEG/PNG) khi cả 2 trường trên là null. Tuyệt đối không dùng cho SVG chưa chuyển đổi. |
| `mime` | `string` | `candidate.mime` | Nhận diện tệp `image/svg+xml` để kích hoạt giao diện placeholder tile an toàn, chống XSS. |
| `creator` | `string \| null` | `candidate.creator` | Hiển thị tác giả; nếu trống hiển thị `"Chưa có thông tin tác giả"`, không tạo "Ẩn danh". |
| `sourcePageUrl` | `string` | `candidate.sourceUrl` | Nút "Xem trang nguồn" mở an toàn với `target="_blank" rel="noopener noreferrer"`. |
| `licenseId` | `string` | `candidate.licenseId` | Hiển thị tên giấy phép chuẩn hóa (ví dụ: `CC BY-SA 3.0`, `CC0 1.0`). |
| `rightsStatus` | `'ELIGIBLE' \| 'REVIEW_REQUIRED' \| 'BLOCKED'` | `candidate.rightsStatus` | Nếu `BLOCKED`, vô hiệu hóa nút nhập và hiển thị cảnh báo đỏ. |
| `restrictions` | `string[]` | `candidate.restrictions` | Dịch mã sang tiếng Việt: `UNSUPPORTED_IMAGE`, `CREATOR_MISSING`, `LICENSE_BLOCKED`, `SHARE_ALIKE`. |
| `previewStatus` (Additive) | `'THUMBNAIL' \| 'ORIGINAL' \| 'UNAVAILABLE'` | `item.previewStatus` | Nhận diện trạng thái preview từ máy chủ. |
| `previewReasons` (Additive) | `string[]` | `item.previewReasons` | Bổ sung ngữ cảnh lỗi preview nếu backend không thể sinh thumbnail. |

---

## 6. Lệnh Kiểm thử & Kết quả Tái hiện Regression

Tất cả các lệnh kiểm thử tiêu chuẩn đã được chạy thành công trên máy tính người dùng:

1. **Biên dịch Typecheck**:
   ```bash
   pnpm --filter @vocastep/web typecheck
   ```
   *Kết quả*: **Exit code 0** (0 lỗi TypeScript).

2. **Kiểm tra Lint**:
   ```bash
   pnpm --filter @vocastep/web lint
   ```
   *Kết quả*: **Exit code 0** (0 cảnh báo, 0 lỗi ESLint).

3. **Kiểm thử Đơn vị Core**:
   ```bash
   pnpm --filter @vocastep/web test
   ```
   *Kết quả*: **226 passed** (4.1s).

4. **Biên dịch Production Next.js**:
   ```bash
   $env:NEXT_PUBLIC_API_BASE_URL="http://localhost:3101/api/v1"; pnpm --filter @vocastep/web build
   ```
   *Kết quả*: **Exit code 0** (Biên dịch thành công 17 route trong ~5.3s).

5. **Kiểm thử Trình duyệt Playwright E2E**:
   ```bash
   pnpm --filter @vocastep/web exec playwright test test/media-enrichment-journey.spec.ts test/wikimedia-picker-journey.spec.ts --project=browser
   ```
   *Kết quả*: **9 passed** (14.2s) trên trình duyệt Chromium thật:
   - `TTS Audio Generation Journey`: PASSED
   - `Image Discovery Journey`: PASSED
   - `Polysemy & Blocked Candidates`: PASSED
   - `Responsive Layout (375px)`: PASSED
   - `Raster image with thumbnailUrl=null safely falls back`: PASSED
   - `SVG candidate renders safe placeholder tile, blocks import, displays restriction codes`: PASSED
   - `Broken image 404 network failure gracefully catches and renders fallback tile`: PASSED
   - `Share-Alike Candidate requires Share-Alike confirmation checkbox`: PASSED
   - `Responsive Viewport & Keyboard Navigation (320px, 375px, 768px, 1440px)`: PASSED

---

## 7. Đánh giá Khả năng Đáp ứng & Khả năng Tiếp cận (Responsive & A11y)

1. **Kiểm thử trên 4 độ phân giải màn hình chuẩn**:
   - `320px` (Màn hình siêu nhỏ - iPhone SE đời cũ): Dialog có thanh cuộn dọc độc lập, không phát sinh tràn ngang (`scrollWidth <= clientWidth + 2`), chữ không bị cắt vụn.
   - `375px` (Mobile tiêu chuẩn): Toàn bộ các nút bấm và dropdown đều có khoảng bấm tối thiểu 36–40px, dễ chạm bằng ngón tay.
   - `768px` (Tablet / Màn hình dọc): Bố cục tự động chuyển sang 2 cột dạng lưới.
   - `1440px` (Desktop): Dialog hiển thị 2 cột cân đối (Cột trái: xem trước hình ảnh + thông tin nguồn; Cột phải: siêu dữ liệu bản quyền + checklist quản trị viên).
2. **Khả năng tiếp cận & Bàn phím (Accessibility)**:
   - Các trường nhập liệu và chọn dropdown đều có nhãn `<label htmlFor="...">` tương ứng với thuộc tính `id`.
   - Toàn bộ các icon trang trí đều gắn `aria-hidden`.
   - Có thể điều hướng bằng phím `Tab` và đóng dialog bằng phím `Escape` hoặc nút Đóng có gắn `aria-label`.
   - Không xuất hiện hiện tượng kẹt tiêu điểm (focus trap) ngoài mong muốn khi đóng modal.

---

## 8. Kết luận & Trạng thái Bàn giao

- **Kết luận**: **UI CONDITIONAL (SẴN SÀNG CHO PHẦN FRONTEND)**.
- **Lý do CONDITIONAL**:
  - Phía Frontend: Toàn bộ các lỗi vỡ ảnh, lệch cấu trúc DTO, hiển thị tệp vector SVG an toàn, giải thích lý do bị chặn và quy trình cam kết Share-Alike đã được giải quyết 100% với bằng chứng trình duyệt thực tế.
  - Phía Tích hợp Toàn hệ thống: Để hình ảnh từ Wikimedia Commons được hiển thị ở kích thước tối ưu (thumbnail 330px) thay vì phải tải toàn bộ tệp gốc độ phân giải cao, môi trường triển khai thực tế cần chạy đồng bộ với bản vá backend của 07K-A Codex (cho phép miền `thumb.wikimedia.org` trong `assetUrl`).
  - Toàn bộ cổng kiểm duyệt bản quyền, tính toàn vẹn ngữ nghĩa và các ràng buộc về giấy phép giáo dục được giữ vững nghiêm ngặt theo đúng tôn chỉ của `AGENTS.md`.
