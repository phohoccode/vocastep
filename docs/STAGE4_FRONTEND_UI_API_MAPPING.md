# VocaStep Stage 4 — Frontend UI & API Mapping Document

**Thời điểm:** 2026-10-21  
**Tác giả:** Gemini (Frontend Agent — Prompt 04B)  
**Phạm vi:** Admin Content Studio — Dictionary & CEFR Enrichment UI  
**Trạng thái tích hợp:** Đồng bộ hoàn toàn với Hợp đồng Backend Codex 04A (`docs/STAGE4_BACKEND_API_CONTRACT.md`)

---

## 1. Danh mục Files / Components / Adapters Đã Triển Khai

| STT | File Path | Mục đích / Trách nhiệm chính |
|---|---|---|
| 1 | `apps/web/src/lib/admin-enrichment-contracts.ts` | Khai báo toàn bộ DTO Backend Stage 4 (`BackendCandidate`, `BackendSuggestionView`, `BackendDecisionDto`, `BackendDecisionResult`), ViewModel UI (`EnrichmentCandidate`, `EnrichmentLookupResult`), Runtime Guards type-safe và Helper Feature Flag `isEnrichmentFeatureEnabled()`. |
| 2 | `apps/web/src/features/admin/enrichment/synthetic-fixtures.ts` | Tập dữ liệu Synthetic Offline Deterministic phục vụ test/preview: đa nghĩa, đa POS, thiếu trường (IPA, example, meaningVi), phân biệt CEFR (`PROVIDER_EVIDENCE` vs `HEURISTIC_UNVERIFIED`), và giấy phép bản quyền (`APPROVED_TEST_ONLY`, `UNVERIFIED_LICENSE`, `RESTRICTED_LICENSE`). |
| 3 | `apps/web/src/lib/admin-enrichment-api.ts` | Typed Frontend Adapter giao tiếp với Backend Stage 4: `GET /admin/enrichments/capabilities`, `POST /admin/enrichments/lookup`, `POST /admin/enrichments/:id/decide`, có xử lý fallback synthetic test an toàn khi offline. |
| 4 | `apps/web/src/features/admin/enrichment/enrichment-candidate-card.tsx` | Component hiển thị từng candidate: badge từ loại, huy hiệu CEFR kèm cảnh báo heuristic, định nghĩa tiếng Anh, ví dụ ngữ cảnh, và nhãn giấy phép bản quyền (Giấy phép hợp lệ vs Chặn bản quyền). |
| 5 | `apps/web/src/features/admin/enrichment/enrichment-comparison-view.tsx` | Component so sánh dữ liệu hai cột: **Hiện tại trong DB** vs **Đề xuất mới (có thể chỉnh sửa)**. Hỗ trợ chọn/bỏ chọn từng trường, cảnh báo ghi đè, nhập bằng chứng thủ công khi chỉnh sửa CEFR/trường. |
| 6 | `apps/web/src/features/admin/enrichment/enrichment-overwrite-dialog.tsx` | Modal cảnh báo xác nhận ghi đè bắt buộc (Radix Dialog) khi áp dụng vào các trường đã có dữ liệu trong DB. Hiển thị bảng đối chiếu Giá trị cũ → Giá trị mới. |
| 7 | `apps/web/src/features/admin/enrichment/enrichment-modal.tsx` | Modal chính điều khiển toàn bộ quy trình: Quản lý vòng đời (`IDLE` → `FETCHING` → `CANDIDATES_AVAILABLE` / `NO_MATCH` / `POLICY_BLOCKED` / `RATE_LIMIT` / `TIMEOUT` / `ERROR` → `APPLYING` → `SUCCESS` / `CONFLICT`), chuyển đổi sense đích, từ chối đề xuất, và chặn cập nhật khi trạng thái record là `PUBLISHED`. |
| 8 | `apps/web/src/features/admin/admin-studio.tsx` | Tích hợp nút trigger: "Tra cứu từ điển & CEFR" ở cấp Entry và "Làm giàu nghĩa này" ở từng Sense con. |
| 9 | `apps/web/test/enrichment-core.spec.ts` | Bộ 13 Unit Tests kiểm tra runtime guards, target sense isolation, license blocking gate, overwrite detection, missing fields handling, và publication gate. |
| 10 | `apps/web/test/enrichment-journey.spec.ts` | Browser Journey Tests (Playwright) kiểm thử toàn diện quy trình tra cứu, so sánh, chặn bản quyền, responsive trên 3 kích thước màn hình (1280px, 768px, 375px) và kích hoạt theo sense đích. |

---

## 2. Ma trận Ánh xạ UI Action → Adapter Method → Backend Capability & Contract

Mỗi hành động của người dùng trên giao diện được định nghĩa rõ ràng về trạng thái tích hợp:
- **`INTEGRATED`**: Đã map đúng 100% với endpoint backend Codex 04A (phương thức HTTP, URL path, DTO payload, auth guard, mã lỗi chuẩn).
- **`LOCAL_E2E_SYNTHETIC`**: Hoạt động đầy đủ qua Playwright Browser Test với synthetic provider / route mock nội bộ an toàn.
- **`BLOCKED`**: Bị khóa / vô hiệu hóa có chủ đích theo chính sách bảo vệ dữ liệu (ví dụ: Live External Commercial Dictionary API hoặc gọi trực tiếp từ trình duyệt).

| UI Action / Thao tác người dùng | Frontend Adapter Method | Backend Endpoint & Method | DTO Input / Payload | Expected Response & HTTP Status | Phân loại trạng thái |
|---|---|---|---|---|---|
| **Kiểm tra khả năng & nguồn được duyệt** | `adminEnrichmentApi.getCapabilities(token)` | `GET /api/v1/admin/enrichments/capabilities` | Không có body (Bearer token) | `{ enabled, mode, fields, providers, limits }` (HTTP 200) | `INTEGRATED` |
| **Tra cứu candidate bổ sung** | `adminEnrichmentApi.lookup(token, params)` | `POST /api/v1/admin/enrichments/lookup` | `{ key: UUIDv4, target: { topicId, entryId, senseId? }, provider }` | `SuggestionView` (`id, revision, targetHash, candidates, mode: "SYNTHETIC_TEST_ONLY"`) (HTTP 200) | `INTEGRATED` / `LOCAL_E2E_SYNTHETIC` |
| **Chọn candidate & kiểm tra bản quyền** | Client-side reactive selection | Không gọi server (chạy trực tiếp trên UI) | Candidate model & `provenance.rights` | Nếu license != `APPROVED`/`APPROVED_TEST_ONLY`: Nút Áp dụng bị `disabled` và hiện banner cảnh báo | `INTEGRATED` |
| **Chấp nhận candidate (ACCEPT)** | `adminEnrichmentApi.apply(token, input)` | `POST /api/v1/admin/enrichments/:id/decide` | `{ key: UUIDv4, expectedRevision, expectedTargetHash, action: "ACCEPT", candidateId, senseId, fields, overwriteFields, confirmSourceRights: true }` | `DecisionResult` (`suggestionId, status: "ACCEPTED", appliedFields, mode: "SYNTHETIC_TEST_ONLY"`) (HTTP 200) | `INTEGRATED` / `LOCAL_E2E_SYNTHETIC` |
| **Biên tập và áp dụng (EDIT)** | `adminEnrichmentApi.apply(token, input)` (kèm `edits`) | `POST /api/v1/admin/enrichments/:id/decide` | `{ key: UUIDv4, expectedRevision, expectedTargetHash, action: "EDIT", candidateId, senseId, fields, overwriteFields, edits: [{ field, value, evidence }], confirmSourceRights: true, confirmCefr? }` | `DecisionResult` (`suggestionId, status: "ACCEPTED", appliedFields`) (HTTP 200) | `INTEGRATED` / `LOCAL_E2E_SYNTHETIC` |
| **Từ chối đề xuất (REJECT)** | `adminEnrichmentApi.reject(token, input)` | `POST /api/v1/admin/enrichments/:id/decide` | `{ key: UUIDv4, expectedRevision, expectedTargetHash, action: "REJECT", fields: [], overwriteFields: [] }` | `DecisionResult` (`suggestionId, status: "REJECTED"`) (HTTP 200, không sửa đổi core domain) | `INTEGRATED` / `LOCAL_E2E_SYNTHETIC` |
| **Áp dụng trực tiếp vào Published Record** | Bị chặn từ Client & Server | Không gửi / Backend chặn | Topic/Entry/Sense có status `PUBLISHED` | UI ẩn/disable nút áp dụng, hiển thị thông báo yêu cầu gỡ xuất bản về DRAFT trước | `INTEGRATED` (Fail-Closed) |
| **Gọi trực tiếp External Dictionary API (Oxford, Cambridge, MW, EVP)** | Không có | Không có | Bị cấm gọi từ browser; backend chưa cấp phép | Trạng thái `PROVIDER_NOT_APPROVED` (HTTP 403) | `BLOCKED` (By Policy) |

---

## 3. Xử lý CONTRACT_DELTA giữa Codex 04A và Gemini 04B

Trong quá trình phát triển song song, Backend Codex 04A đã hoàn thiện hợp đồng tại `docs/STAGE4_BACKEND_API_CONTRACT.md`. Frontend Gemini đã chủ động đọc và điều chỉnh toàn bộ code để tương thích 100%:

1. **Endpoint Lookup & Target Shape:**
   - *Ban đầu dự kiến:* GET lookup với query params headword và entryId rời rạc.
   - *Thực tế đã triển khai:* `POST /admin/enrichments/lookup` với JSON body bắt buộc chứa `key: UUIDv4` và `target: { topicId, entryId, senseId? }`. Headword được server resolve từ DB target để đảm bảo tính toàn vẹn.
2. **Cấu trúc Candidate DTO:**
   - *Ban đầu dự kiến:* DTO phẳng (`candidate.candidateId`, `candidate.ipa`, ...).
   - *Thực tế đã triển khai:* Backend phân tầng `candidate.id`, các trường nằm trong `candidate.values`, các trường thiếu nằm trong `candidate.unavailable`, và provenance lưu per-field trong `candidate.provenance[field]`.
   - *Adapter:* Đã tạo hàm `normalizeBackendCandidate()` để chuyển đổi mượt mà sang UI ViewModel mà không làm hỏng hiển thị.
3. **Quyết định Duyệt (Decide Endpoint):**
   - *Ban đầu dự kiến:* Hai endpoint riêng biệt cho apply và reject.
   - *Thực tế đã triển khai:* Gom thành một endpoint duy nhất `POST /admin/enrichments/:id/decide` với phân loại `action: 'ACCEPT' | 'EDIT' | 'REJECT'`, nhận `expectedRevision`, `expectedTargetHash`, `overwriteFields`, `edits`, `confirmSourceRights`, và `confirmCefr`.
4. **Loại bỏ `exampleTranslationVi` khỏi Backend Selection:**
   - Phù hợp với chỉ đạo Stage 4 v1: Dictionary API tiếng Anh không cung cấp nghĩa tiếng Việt mẫu nên trường này không được gửi lên backend nhằm tránh lỗi validation `400 VALIDATION_ERROR`.

---

## 4. Accessibility, Responsive & Design System Compliance

1. **Tuân thủ UI Design System (`docs/UI_DESIGN_SYSTEM.md` & `docs/UI_RESOURCES.md`):**
   - Sử dụng 100% token chuẩn của hệ thống: màu `primary`, `surface`, `border`, `text-muted`, `destructive`, `font-sans`, `font-mono`.
   - Sử dụng các biểu tượng Lucide React đã được phê duyệt: `Sparkles`, `BookOpen`, `ShieldCheck`, `ShieldAlert`, `CheckCircle2`, `AlertTriangle`, `Loader2`, `Info`, `ExternalLink`, `Lock`.
   - Tái sử dụng component primitives Radix UI / Shadcn: `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `Card`, `Badge`, `Button`, `Input`, `Select`, `Label`.
2. **Khả năng tiếp cận (Accessibility - a11y):**
   - Danh sách Candidate được bọc với `role="radio"` và `aria-checked`, hỗ trợ điều hướng và chọn bằng bàn phím (`Space` / `Enter`).
   - Modal Radix Dialog quản lý focus trap tự động, trả focus về nút kích hoạt khi đóng modal, hỗ trợ phím `Escape`.
   - Bảng so sánh trường hiển thị nhãn `lang="en"` cho các trường văn bản tiếng Anh (Headword, IPA, Definition, Example).
   - Vùng thông báo lỗi có `role="alert"` và `aria-live="polite"` cho các cập nhật trạng thái động.
3. **Responsive Layout:**
   - **Desktop (1280px):** Bố cục 2 cột side-by-side: Cột trái (380px) hiển thị danh sách Candidates; Cột phải mở rộng hiển thị Form so sánh dữ liệu và chỉnh sửa.
   - **Tablet (768px):** Bố cục reflow linh hoạt, vùng cuộn nội dung độc lập, không bị tràn ngang.
   - **Mobile (375px):** Bố cục 1 cột xếp chồng (stacked), các nút bấm đạt tiêu chuẩn kích thước tối thiểu 44px (touch target), thanh công cụ cuộn mượt mà. Đã được kiểm thử tự động không có horizontal overflow.

---

## 5. Hành vi Feature Flag & Nguyên tắc Bảo vệ Dữ liệu

1. **Mặc định Tắt (OFF by default):**
   - Biến môi trường `NEXT_PUBLIC_ENABLE_STAGE4_ENRICHMENT` mặc định là `undefined` hoặc `false`.
   - Helper `isEnrichmentFeatureEnabled()` chỉ kích hoạt khi cờ được bật rõ ràng hoặc trong môi trường test tự động (`process.env.NODE_ENV === 'test'`).
2. **Fail-Closed khi Kiểm tra Bản quyền:**
   - Candidate chỉ có thể áp dụng nếu `provenance.licenseStatus` là `APPROVED` hoặc `APPROVED_TEST_ONLY`.
   - Mọi trạng thái khác (`UNVERIFIED_LICENSE`, `RESTRICTED_LICENSE`, thiếu license) đều **vô hiệu hóa nút Áp dụng**, kèm thông báo lý do rõ ràng.
3. **Bảo vệ Trạng thái Xuất bản (Publication Gate):**
   - Nếu Topic, Entry, hoặc Sense đang ở trạng thái `PUBLISHED`, chức năng làm giàu từ điển sẽ khóa việc ghi đè trực tiếp, yêu cầu Admin chuyển record về `DRAFT` trước để bảo đảm quy trình kiểm duyệt bài học.
