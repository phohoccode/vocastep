# VocaStep — Stage 4 Live Provider Frontend UI Mapping

Tài liệu này ánh xạ chi tiết các routes, components, user actions sang API client methods, các endpoints backend NestJS tương ứng, trạng thái 3 quyền độc lập (`configured`, `lookupAllowed`, `applyAllowed`), và chính sách phân định rành mạch giữa Dữ liệu Thật (Live) và Dữ liệu Mô phỏng (Synthetic).

---

## 1. Bản đồ Route, Components & API Client Mapping

| UI Component | Vị trí / Hành động của Admin | API Client Method | Endpoint Backend NestJS | Ghi chú & Xử lý Trạng thái |
| :--- | :--- | :--- | :--- | :--- |
| **`EnrichmentModal`** | Khi mở modal hoặc bấm nút **Làm mới** | `adminEnrichmentApi.capabilities(token)` | `GET /api/v1/admin/enrichments/capabilities` | Nhận danh sách 4 providers + trạng thái 3 quyền độc lập (`configured`, `lookupAllowed`, `applyAllowed`). |
| **`ProviderStatusPanel`** | Bấm toggle nút **Nguồn từ điển** trên header | `adminEnrichmentApi.capabilities(token)` | `GET /api/v1/admin/enrichments/capabilities` | Drawer/Panel quản trị cấu hình & giấy phép nguồn. Không làm lộ secret/API key. |
| **`EnrichmentModal`** (Search Bar) | Chọn Provider trong dropdown `<NativeSelect>` | `setProviderFilter(id)` | Phía Client | Hiển thị badge trạng thái từng nguồn: `[Mô phỏng - Lưu OK]`, `[Live - Chặn lưu DB]`, `[Cần API Key]`. Vô hiệu hóa nút tra cứu nếu `lookupAllowed=false`. |
| **`EnrichmentModal`** | Nhập từ khóa, nhấn **Tra cứu bổ sung** | `adminEnrichmentApi.lookup(token, params)` | `POST /api/v1/admin/enrichments/lookup` | **STRICT NON-FALLBACK**: Nếu gọi live provider thất bại, UI báo lỗi trung thực theo `errorGuidance`, tuyệt đối không tự ý fallback sang synthetic. |
| **`EnrichmentCandidateCard`** | Click chọn một candidate sense | `applyCandidateToForm(cand)` | Phía Client | Hiển thị rõ badge `[LIVE]` vs `[MÔ PHỎNG]`, trạng thái `Giấy phép hợp lệ` vs `Chặn bản quyền`. Làm sạch văn bản chống XSS. |
| **`EnrichmentComparisonView`** | So sánh 2 cột DB hiện tại vs Đề xuất | `handleToggleField(field)`, `handleChangeValue(field, val)` | Phía Client | Nếu `candidate.meaningVi` hoặc `cefrLevel` vắng mặt từ upstream, hiển thị `Chưa có từ nguồn upstream`, cho phép Admin tự soạn (`admin_authored`). |
| **`EnrichmentOverwriteDialog`** | Bấm **Áp dụng vào bản nháp** khi có trường bị ghi đè | `executeApply()` | `POST /api/v1/admin/enrichments/:id/decide` | Dialog xác nhận ghi đè các trường có dữ liệu cũ. Khóa nút apply nếu `applyAllowed=false`. |
| **`EnrichmentModal`** | Xác nhận áp dụng / lưu vào bản nháp | `adminEnrichmentApi.apply(token, input)` | `POST /api/v1/admin/enrichments/:id/decide` | Gửi kèm `idempotencyKey`, `expectedRevision`, `expectedTargetHash`. Ngăn chặn double-submit (`APPLYING` state). |
| **`EnrichmentModal`** | Bấm **Từ chối đề xuất** | `adminEnrichmentApi.reject(token, input)` | `POST /api/v1/admin/enrichments/:id/decide` | Gửi `action: 'REJECT'` với `expectedRevision` để lưu vết audit trên ledger, loại bỏ candidate khỏi view. |

---

## 2. Ma trận 3 Khái niệm Quyền Độc lập của Dictionary Providers

Theo yêu cầu nghiêm ngặt của Stage 4 Prompt 04C-B, hệ thống **không bao giờ gộp chung** thành một nhãn "Đã kết nối". Mỗi provider được phân định độc lập theo 3 chiều:

| Provider ID | Tên hiển thị | Mode | 1. `configured` (Có cấu hình?) | 2. `lookupAllowed` (Được gọi Live?) | 3. `applyAllowed` (Được lưu DB?) | Lý do & Biến môi trường Backend (.env) |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **`SYNTHETIC`** | Synthetic Offline (Nội bộ) | `SYNTHETIC_TEST_ONLY` | **Có** | **Cho phép** | **Cho phép** | Dữ liệu mô phỏng nội bộ VocaStep. Phục vụ kiểm thử offline và review draft. (`ENRICHMENT_SYNTHETIC_ENABLED`) |
| **`FREE_DICTIONARY`** | Free Dictionary API | `LIVE` | **Có** (Không cần key) | **Cho phép** (Nếu bật Live flag) | **BỊ CHẶN** | **Chặn lưu DB do giấy phép**: Dữ liệu từ Wiktionary (CC-BY-SA) chưa duyệt thương mại. Chỉ dùng tra cứu tham khảo. (`VOCAB_DICTIONARY_LIVE_ENABLED`) |
| **`OXFORD`** | Oxford Dictionaries API | `LIVE` | **Chưa** (Nếu thiếu key) | **BỊ CHẶN** | **BỊ CHẶN** | **Cần API Credentials**: Cần thiết lập `OXFORD_APP_ID` và `OXFORD_APP_KEY`. Cần hợp đồng thương mại với Oxford University Press. |
| **`CAMBRIDGE`** | Cambridge Dictionary API | `LIVE` | **Chưa** (Nếu thiếu key) | **BỊ CHẶN** | **BỊ CHẶN** | **Cần API Key**: Cần thiết lập `CAMBRIDGE_API_KEY` (hoặc `VOCAB_CAMBRIDGE_ACCESS_KEY`). Cần thỏa thuận cấp phép với Cambridge University Press. |

---

## 3. Mapping Mã Lỗi Upstream sang Hướng Dẫn Thân Thiện (Non-Sensitive Guidance)

Frontend phân giải mã lỗi có cấu trúc từ backend thông qua `getProviderErrorGuidance()`:

| Mã lỗi Backend / HTTP | Tiêu đề hiển thị | Hướng dẫn hành động (Action Hint) | Retryable? |
| :--- | :--- | :--- | :---: |
| `MISSING_CREDENTIALS` | Chưa cấu hình API Credentials | Thiết lập biến ENV tương ứng phía backend (`OXFORD_APP_ID`, `CAMBRIDGE_API_KEY`) và khởi động lại server. | **Không** |
| `LICENSE_NOT_APPROVED` | Giấy phép chưa được phê duyệt | Dữ liệu bị chặn lưu theo chính sách `STAGE4_SOURCE_LICENSE_DECISIONS`. Chỉ được dùng tham khảo. | **Không** |
| `RATE_LIMITED` / `429` | Quá giới hạn tần suất yêu cầu | Đã vượt hạn ngạch trong khung thời gian. Vui lòng chờ 5-10 giây trước khi thử lại. | **Có** |
| `UPSTREAM_UNAVAILABLE` / `504` | Nhà cung cấp không phản hồi | Kiểm tra kết nối mạng của máy chủ backend hoặc thử lại sau giây lát. | **Có** |
| `FEATURE_DISABLED` | Tính năng tra cứu đang tắt | Cần bật cờ `ENRICHMENT_ENABLED=true` trên máy chủ backend. | **Không** |
| `LIVE_LOOKUP_DISABLED` | Tra cứu mạng đang tắt | Máy chủ đang ở chế độ Synthetic Offline. Bật `VOCAB_DICTIONARY_LIVE_ENABLED=true` để gọi API ngoài. | **Không** |
| `NO_MATCH` | Không tìm thấy dữ liệu | Thử kiểm tra lại chính tả hoặc tìm kiếm theo từ gốc (lemma). | **Không** |

---

## 4. Bảo Vệ An Toàn Dữ Liệu & Bản Quyền

1. **Nguyên tắc Không Rò Rỉ Secret (No Secret Leakage):**
   - Tuyệt đối không đọc, lưu hoặc hiển thị API key trong client Next.js.
   - Không đặt key của Oxford hay Cambridge vào `NEXT_PUBLIC_*`.
   - UI Provider Status chỉ hiển thị **tên biến môi trường** (ví dụ `OXFORD_APP_ID`), không hiển thị giá trị.
2. **Chống Tấn Công XSS (XSS Defense):**
   - Cambridge và Oxford có thể trả về các đoạn mã định dạng HTML (`<span class="def">...</span>`, `<script>`).
   - Hàm `sanitizeHtmlToPlainText()` tự động bóc tách sạch các khối `<script>...</script>`, `<style>...</style>`, thẻ HTML và decode an toàn các entities (`&amp;`, `&quot;`, `&#39;`).
   - Nghiêm cấm dùng `dangerouslySetInnerHTML`.
3. **Phân Biệt Rạch Ròi Xuất Xứ (Provenance):**
   - Khi Admin tự nhập nội dung dịch tiếng Việt hoặc định nghĩa thay vì dùng văn bản từ nhà cung cấp bị chặn, trường dữ liệu được gắn cờ `admin_authored`.
   - Nghiêm cấm sao chép nguyên văn provider text chưa cấp phép rồi đổi nhãn thành `admin_authored`.
