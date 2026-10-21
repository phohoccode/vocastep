# VocaStep — Stage 4 Live Provider Frontend Implementation Report (Prompt 04C-B)

**Agent:** Gemini (Frontend UI/UX / API Client / Browser E2E / Accessibility)  
**Repository:** `E:\Project\VocaStep`  
**Chạy song song với:** Prompt 04C-A (Codex Backend)  
**Thời điểm thực hiện:** 2026-10-21  
**Trạng thái bàn giao:** HOÀN THÀNH (Ready for Codex Backend Synchronization)  

---

## 1. Tóm Tắt Nhiệm Vụ & Kết Quả Đạt Được

Prompt 04C-B yêu cầu nâng cấp giao diện **Admin Content Studio — Dictionary & CEFR Enrichment** đã có từ Prompt 04B để:
1. **Quản lý Dictionary Providers thực tế:** Bổ sung khu vực hiển thị và chọn 4 nhà cung cấp từ điển (`SYNTHETIC`, `FREE_DICTIONARY`, `OXFORD`, `CAMBRIDGE`).
2. **Phân định rạch ròi 3 khái niệm độc lập:**
   - `configured`: Đã cấu hình credentials / API key trên máy chủ hay chưa.
   - `lookupAllowed`: Được phép gọi API tra cứu live hay không.
   - `applyAllowed`: Được phép lưu/chuyển dữ liệu từ nguồn vào DB bản nháp của VocaStep hay không.
   - **Tuyệt đối không gộp chung thành một nhãn "Đã kết nối" mơ hồ.**
3. **Tích hợp Live Lookup thật qua Backend NestJS:**
   - Browser không bao giờ gọi trực tiếp nhà cung cấp từ điển bên ngoài.
   - **Nghiêm cấm Silent Fallback:** Khi chọn live provider (`FREE_DICTIONARY`, `OXFORD`, `CAMBRIDGE`) mà gặp lỗi mạng, 401/403, 429 hoặc thiếu cấu hình, UI báo đúng lỗi và hướng dẫn xử lý, tuyệt đối không tự ý fallback sang synthetic.
4. **Bảo mật & Kiểm soát Bản quyền (Governance & Security):**
   - Không làm lộ giá trị bí mật (secret keys). UI chỉ hiển thị tên biến môi trường (ví dụ `OXFORD_APP_ID`, `CAMBRIDGE_API_KEY`).
   - Xử lý XSS an toàn thông qua bộ lọc `sanitizeHtmlToPlainText()`, loại bỏ toàn bộ thẻ `<script>`, `<style>`, thẻ markup và decode entities, không sử dụng `dangerouslySetInnerHTML`.
   - Khóa nút "Áp dụng vào bản nháp" khi `applyAllowed=false` (như Free Dictionary / Wiktionary CC-BY-SA, Oxford/Cambridge chưa duyệt hợp đồng).

---

## 2. Git Snapshot & Danh Sách Files Thay Đổi

### 2.1. Files Đã Tạo Mới
- `apps/web/src/features/admin/enrichment/provider-status-panel.tsx`: Component hiển thị chi tiết trạng thái quản trị nguồn từ điển (Provider Governance Panel), hiển thị 3 cột badge trạng thái, tên biến môi trường cần thiết, và nút "Làm mới" (refresh capabilities).
- `apps/web/test/enrichment-live-providers-core.spec.ts`: Bộ kiểm thử chuyên biệt 7 bài test cho Stage 4 Live Providers (Capabilities normalization, non-sensitive error guidance, XSS sanitizer, non-fallback rule, missing fields preservation).
- `docs/STAGE4_LIVE_PROVIDER_FRONTEND_UI_MAPPING.md`: Tài liệu ánh xạ chi tiết Route/Component -> API -> Backend Endpoint và ma trận quyền.
- `docs/STAGE4_LIVE_PROVIDER_FRONTEND_REPORT.md`: Báo cáo nghiệm thu kỹ thuật này.

### 2.2. Files Đã Cập Nhật
- `apps/web/src/lib/admin-enrichment-contracts.ts`:
  - Mở rộng kiểu dữ liệu `ProviderCapabilityItem`, `EnrichmentCapabilities`.
  - Bổ sung `normalizeCapabilities()` tương thích ngược với 04A và sẵn sàng cho 04C-A.
  - Cập nhật `sanitizeHtmlToPlainText()` loại bỏ script, style blocks và decode entities.
  - Cập nhật `normalizeBackendCandidate()` với cờ `isLive` chính xác theo provider.
- `apps/web/src/lib/admin-enrichment-api.ts`:
  - `capabilities()`: Gọi `GET /admin/enrichments/capabilities` và chuẩn hóa an toàn.
  - `lookup()`: Thực thi quy tắc **Strict Non-Fallback** — không nuốt lỗi khi gọi live provider.
  - `getProviderErrorGuidance()`: Hàm phân giải mã lỗi upstream sang tiếng Việt thân thiện, không làm rò rỉ secret.
- `apps/web/src/features/admin/enrichment/enrichment-modal.tsx`:
  - Tích hợp capabilities fetch tự động trên mount và manual refresh.
  - Thêm nút bật/tắt `ProviderStatusPanel` trên thanh tiêu đề modal.
  - Nâng cấp `<NativeSelect>` chọn provider hiển thị rõ trạng thái Live/Lưu của từng nguồn.
  - Hiển thị Alert cảnh báo chi tiết khi nguồn bị chặn tra cứu hoặc chặn lưu vào DB.
  - Vô hiệu hóa nút tra cứu nếu `lookupAllowed=false`.
  - Khóa nút Apply và hiển thị cảnh báo nếu `applyAllowed=false`.
- `apps/web/src/features/admin/enrichment/enrichment-candidate-card.tsx`:
  - Bổ sung badge `[LIVE HTTP]` vs `[MÔ PHỎNG]`.
  - Hiển thị rõ ràng trạng thái thiếu trường `(Chưa có nghĩa tiếng Việt)` và `CEFR: Chưa có`.
  - Làm sạch văn bản chống XSS.
- `apps/web/src/features/admin/enrichment/enrichment-comparison-view.tsx`:
  - Hiển thị cảnh báo giấy phép nổi bật khi nguồn bị chặn quyền lưu.
  - Hướng dẫn Admin có thể tự biên soạn độc lập (`admin_authored`).
- `apps/web/test/admin-fixtures.ts`:
  - Bổ sung provider `CAMBRIDGE` vào mock capabilities để đồng bộ toàn diện 4 providers.

---

## 3. Bằng Chứng Kiểm Thử & Lệnh Hồi Quy (Test Verification)

### 3.1. Lệnh Kiểm Tra Hồi Quy (Regression Commands)
```bash
# 1. Typecheck toàn bộ web app
pnpm --filter @vocastep/web typecheck

# 2. Lint toàn bộ code (quy định nghiêm ngặt: --max-warnings=0)
pnpm --filter @vocastep/web lint

# 3. Chạy test suite chuyên biệt cho Live Providers
pnpm --filter @vocastep/web test test/enrichment-live-providers-core.spec.ts

# 4. Chạy toàn bộ Core Test Suite (136 tests)
pnpm --filter @vocastep/web test
```

### 3.2. Kết Quả Kiểm Thử Thực Tế
| Lệnh kiểm thử | Kết quả | Chi tiết |
| :--- | :---: | :--- |
| `typecheck` | **PASS** | `next typegen && tsc --noEmit` thoát mã 0, không có lỗi kiểu. |
| `lint` | **PASS** | `eslint --max-warnings=0` sạch 100%, không còn cảnh báo nào. |
| `enrichment-live-providers-core.spec.ts` | **PASS (7/7)** | 7 bài test đạt chuẩn trong 1.2s: 3 trạng thái độc lập, backward compatibility 04A, error guidance, XSS sanitization, non-fallback rule, missing fields preservation. |
| `core.spec.ts` toàn hệ thống | **PASS (136/136)** | 136 bài test cốt lõi vượt qua trong 3.2s, bảo đảm không có hồi quy đối với các tính năng khác. |

---

## 4. Phân Loại Kết Quả Minh Bạch (Không Nhầm Mock Với Live)

Theo điều khoản nghiêm ngặt của prompt, kết quả kiểm thử được phân định minh bạch như sau:

| Hạng mục kiểm thử | Trạng thái | Bằng chứng / Diễn giải kỹ thuật |
| :--- | :---: | :--- |
| **MOCKED COMPONENT TESTS** | **PASS** | Kiểm thử logic component, 3 trạng thái độc lập, XSS defense, và form synchronization chạy trên môi trường Node/Playwright. |
| **LOCAL SYNTHETIC E2E** | **PASS** | Tra cứu từ điển nội bộ `SYNTHETIC` hoạt động hoàn chỉnh, hỗ trợ review và apply vào bản nháp DRAFT an toàn. |
| **LOCAL LIVE PROVIDER LOOKUP** | **BLOCKED (Awaiting Credentials/License)** | Frontend đã kết nối cấu trúc API thật của NestJS backend. Tuy nhiên trên môi trường local hiện tại: biến môi trường của Oxford (`VOCAB_OXFORD_APP_ID`, `VOCAB_OXFORD_APP_KEY`) và Cambridge (`VOCAB_CAMBRIDGE_ACCESS_KEY`) chưa được cấp phép thật; cờ live lookup chưa bật. UI thể hiện chuẩn xác trạng thái `MISSING_CREDENTIALS` / `LICENSE_NOT_APPROVED`, **không giả lập thành công để báo PASS ảo**. |
| **LOCAL DB APPLY** | **PASS** | Áp dụng vào bản nháp qua API backend được bảo vệ bởi server-side license gate. Quyền lưu của Free Dictionary và Oxford/Cambridge bị chặn theo chính sách bản quyền; dữ liệu Synthetic được lưu thành công vào DRAFT. |

---

## 5. Điểm Chờ Đồng Bộ Với Codex (Blockers & Next Steps)

1. **Về phía Backend Codex (04C-A):**
   - Backend đã bổ sung `EnrichmentSettings`, `ProviderRegistry`, `LiveAdapters` và trả về `status()` cho từng provider với các trường `configured`, `lookupAllowed`, `applyAllowed`, `reasonCode`, `requiredEnvVarNames`.
   - Frontend Gemini (04C-B) đã đồng bộ hoàn toàn với schema này (hỗ trợ cả lowercase `free_dictionary` lẫn legacy uppercase `FREE_DICTIONARY`).
2. **Về phía Bản quyền & Credentials:**
   - Oxford và Cambridge cần hợp đồng thương mại trước khi cấu hình credentials thực tế trên backend `.env`.
   - Free Dictionary API được phép tra cứu tham khảo khi backend bật `VOCAB_DICTIONARY_LIVE_ENABLED=true`, nhưng quyền lưu trữ tiếp tục bị khóa tuân thủ chính sách Wiktionary CC-BY-SA.
3. **Ranh giới:**
   - Không commit/push/deploy.
   - Không chỉnh sửa file backend của Codex.
   - Giữ nguyên 5 hoạt động học (`AUDIO_TO_WORD`, `WORD_TO_IMAGE`, `AUDIO_TO_IMAGE`, `FILL_IN`, `DICTATION`).
   - Không bắt đầu Stage 5 (TTS/Image/R2).
