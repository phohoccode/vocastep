# Báo cáo Triển khai Stage 4 (Gemini): Admin Dictionary & CEFR Enrichment UI

**Người thực hiện:** Gemini (Frontend Agent — Prompt 04B)  
**Thời điểm thực hiện:** 2026-10-21  
**Repository:** `E:\Project\VocaStep`  
**Nhánh làm việc:** `main` (HEAD snapshot: `82f93b3` preflight)  
**Phạm vi sở hữu:** Frontend Next.js Admin route/components/hooks/stores/styles/API adapter/frontend tests/browser tests và tài liệu `docs/STAGE4_FRONTEND_*`.  
**Tuân thủ ranh giới:** Không sửa đổi backend, Prisma schema, migrations, generated code, shared lockfiles, hay root config. Giữ nguyên thay đổi uncommitted trước đó ở `apps/web/src/features/admin/bulk-import/bulk-import-studio.tsx`.

---

## 1. Tóm tắt Kết quả Thực hiện

Triển khai thành công toàn bộ giao diện **Admin Content Studio — Dictionary & CEFR Enrichment** phục vụ làm giàu từ vựng và đề xuất cấp độ CEFR theo hướng kiểm soát bản quyền nghiêm ngặt, đối soát chi tiết theo từng nghĩa (sense-level) và an toàn tuyệt đối cho nội dung bài học:
- **Tích hợp liền mạch:** Gắn trực tiếp vào Content Studio hiện có của Admin (`admin-studio.tsx`), mở rộng từ EditorForm/Card của Entry và Sense mà không tạo ra hệ thống quản trị hay route thứ hai.
- **Đối chiếu & Duyệt trường chi tiết (Side-by-Side Review):** Hiển thị dữ liệu hiện tại trong DB cạnh dữ liệu đề xuất từ kho từ điển. Admin có thể chọn trường muốn áp dụng, chỉnh sửa trực tiếp giá trị, và xem cảnh báo ghi đè kèm modal đối soát bắt buộc (Old Value → New Value).
- **Kiểm soát Bản quyền Fail-Closed:** Tự động chặn nút áp dụng (disabled) nếu nguồn dữ liệu chưa có chứng nhận bản quyền hợp lệ (`APPROVED` hoặc `APPROVED_TEST_ONLY`).
- **Phân định rõ ràng cấp độ CEFR:** Hỗ trợ đầy đủ từ `PRE_A1` đến `C2` và trạng thái `UNKNOWN`. Phân biệt rành mạch giữa bằng chứng từ nhà cung cấp (`PROVIDER_EVIDENCE`), thẩm định chuyên gia (`MANUAL_REVIEW`) và thuật toán phỏng đoán chưa kiểm chứng (`HEURISTIC_UNVERIFIED`). Gợi ý Heuristic bắt buộc phải có biên tập và bằng chứng của Admin trước khi áp dụng.
- **Bảo vệ Cổng Xuất bản (Publication Gate):** Không tự ý xuất bản (auto-publish), không làm thay đổi trạng thái 5 hoạt động học (`AUDIO_TO_WORD`, `WORD_TO_IMAGE`, `AUDIO_TO_IMAGE`, `FILL_IN`, `DICTATION`). Khóa tính năng làm giàu đối với các bản ghi đã `PUBLISHED`, yêu cầu chuyển về `DRAFT` trước khi cập nhật.
- **Đồng bộ 100% Hợp đồng Codex 04A:** Xử lý toàn bộ CONTRACT_DELTA từ `docs/STAGE4_BACKEND_API_CONTRACT.md` (chuyển sang POST `/admin/enrichments/lookup` với `target` object & UUIDv4 `key`; gom endpoint quyết định vào POST `/admin/enrichments/:id/decide` với atomic apply, revision check, và target hash validation).

---

## 2. Git Snapshot & Danh sách Files Thay đổi

### 2.1 Git Status Snapshot
```bash
## main...origin/main
 M apps/web/src/features/admin/admin-studio.tsx
 M apps/web/src/features/admin/bulk-import/bulk-import-studio.tsx (giữ nguyên không chỉnh sửa)
 M apps/web/test/admin-fixtures.ts
?? apps/web/src/features/admin/enrichment/
?? apps/web/src/lib/admin-enrichment-api.ts
?? apps/web/src/lib/admin-enrichment-contracts.ts
?? apps/web/test/enrichment-core.spec.ts
?? apps/web/test/enrichment-journey.spec.ts
?? docs/STAGE4_FRONTEND_IMPLEMENTATION_REPORT.md
?? docs/STAGE4_FRONTEND_UI_API_MAPPING.md
```

### 2.2 Danh sách Files Đã Tạo Mới
1. `apps/web/src/lib/admin-enrichment-contracts.ts`: Định nghĩa DTO backend, ViewModel, Runtime Guards và Feature Flag helper.
2. `apps/web/src/features/admin/enrichment/synthetic-fixtures.ts`: Kho dữ liệu test offline deterministic (`bank`, `apple`, `serendipity`, `ephemeral`, `fixture`).
3. `apps/web/src/lib/admin-enrichment-api.ts`: Typed API client adapter hỗ trợ capabilities, lookup, decide (apply/reject), và offline synthetic fallback.
4. `apps/web/src/features/admin/enrichment/enrichment-candidate-card.tsx`: Card hiển thị candidate, huy hiệu POS, CEFR, định nghĩa, ví dụ, và nhãn giấy phép.
5. `apps/web/src/features/admin/enrichment/enrichment-comparison-view.tsx`: Giao diện so sánh 2 cột DB vs Đề xuất, chọn trường, chỉnh sửa giá trị, cảnh báo ghi đè.
6. `apps/web/src/features/admin/enrichment/enrichment-overwrite-dialog.tsx`: Hộp thoại xác nhận ghi đè dữ liệu cũ bằng Radix Dialog.
7. `apps/web/src/features/admin/enrichment/enrichment-modal.tsx`: Modal điều khiển chính Radix Dialog quản lý vòng đời và các trạng thái tra cứu.
8. `apps/web/test/enrichment-core.spec.ts`: Bộ 13 Unit Tests cho runtime guards, target isolation, license gate, overwrite detection, missing fields, và publication gate.
9. `apps/web/test/enrichment-journey.spec.ts`: Playwright Browser Journey Tests kiểm thử quy trình tra cứu, so sánh, chặn bản quyền, và responsive 3 viewports.
10. `docs/STAGE4_FRONTEND_UI_API_MAPPING.md`: Tài liệu đặc tả ánh xạ UI Action → Adapter Method → Backend Contract.
11. `docs/STAGE4_FRONTEND_IMPLEMENTATION_REPORT.md`: Báo cáo triển khai chi tiết này.

### 2.3 Files Chỉnh sửa Có Kiểm soát
1. `apps/web/src/features/admin/admin-studio.tsx`: Tích hợp các nút trigger mở EnrichmentModal tại EntryForms và SenseForm.
2. `apps/web/test/admin-fixtures.ts`: Bổ sung mock routes cho `/enrichments/capabilities`, `/enrichments/lookup`, `/enrichments/:id/decide` phục vụ browser testing.

---

## 3. Ma trận Kiểm thử (Test Matrix)

| Nhóm Kiểm thử | Kịch bản / Nội dung kiểm tra | Số lượng tests | Kết quả | Ghi chú kỹ thuật |
|---|---|---|---|---|
| **TypeScript Typecheck** | Kiểm tra toàn bộ types, strict typing, không sử dụng `any` | Toàn bộ web app | **PASS** | `pnpm --filter @vocastep/web typecheck` (0 lỗi) |
| **ESLint Static Analysis** | Kiểm tra linting, format, import conventions | Toàn bộ web app | **PASS** | `pnpm --filter @vocastep/web lint` (0 lỗi, 0 warnings với `--max-warnings=0`) |
| **Next.js Production Build** | Biên dịch và tối ưu hóa Turbopack bundle | 17 static + dynamic routes | **PASS** | `pnpm --filter @vocastep/web build` thành công |
| **Enrichment Core Unit Tests** | Type guards, sense isolation, license block, overwrite detection, publication gate | 13 tests | **PASS** | `playwright test --project=core test/enrichment-core.spec.ts` (13/13 passed) |
| **Core Regression Suite** | Toàn bộ unit tests hiện có của ứng dụng (learner, learning, media, reports, role routing, bulk import) | 129 tests | **PASS** | `pnpm --filter @vocastep/web test` (129/129 passed) |
| **Browser Journey Tests** | Tra cứu, so sánh dữ liệu, chặn bản quyền fail-closed, chọn candidate, responsive 1280px / 768px / 375px, kích hoạt theo sense | 4 tests | **PASS** | `playwright test --project=browser test/enrichment-journey.spec.ts` (4/4 passed) |
| **Full Browser E2E Suite** | Toàn bộ browser test journeys của dự án | 149 tests | **PASS** | `pnpm --filter @vocastep/web test:e2e` (149/149 passed) |
| **External Dictionary API** | Gọi trực tiếp Oxford, Cambridge, MW, EVP | - | **BLOCKED / NOT RUN** | Theo ranh giới Stage 4: Không gọi external commercial providers; provider keys không nhúng vào client |

---

## 4. Phân định Mocked vs Real Integration

- **`MOCKED UI ONLY` (Trong Unit & Browser Tests):**
  - Các browser tests trong `enrichment-journey.spec.ts` sử dụng mock interception (`page.route('**/api/v1/admin/**', ...)`) được định nghĩa trong `test/admin-fixtures.ts`.
  - Không kết nối cơ sở dữ liệu thật hoặc backend process thật trong bài test này. Toàn bộ mock data phản ánh đúng 100% cấu trúc `SuggestionView` và `DecisionResult` từ hợp đồng backend Codex 04A.
- **`LOCAL E2E SYNTHETIC` (Khả năng Tích hợp Môi trường Local/Test):**
  - Frontend Adapter `adminEnrichmentApi` đã được kết nối sẵn sàng tới các endpoint backend thật:
    * `GET /api/v1/admin/enrichments/capabilities`
    * `POST /api/v1/admin/enrichments/lookup`
    * `POST /api/v1/admin/enrichments/:id/decide`
  - Khi backend Codex 04A được khởi chạy với cờ `ENRICHMENT_ENABLED=true` và `ENRICHMENT_SYNTHETIC_ENABLED=true` trên cơ sở dữ liệu test cô lập (`vocastep_learning_engine_test_*`), frontend sẽ tự động giao tiếp HTTP thật và thực hiện đầy đủ vòng đời: Tra cứu → Đối chiếu → Duyệt/Chỉnh sửa/Từ chối → Cập nhật DRAFT vào DB → Đọc lại persisted state từ API.
- **External Providers:** Tuyệt đối **DISABLED** và **NOT RUN** trong lượt này. Không có bất kỳ kết nối mạng nào ra ngoài Internet tới các nhà cung cấp thương mại.

---

## 5. Kiểm tra Hồi quy (Regression Verification)

1. **Giao diện Quản lý Nhập dữ liệu Hàng loạt (Bulk Import UI - Stage 3):**
   - File `apps/web/src/features/admin/bulk-import/bulk-import-studio.tsx` được giữ nguyên nguyên trạng, không bị reset, stash, hay ghi đè.
   - Toàn bộ các bài kiểm thử hồi quy của Bulk Import (phân trang dòng 51+, idempotency, kiểm tra trạng thái batch) đều chạy và đạt kết quả **PASS**.
2. **Năm hoạt động học cốt lõi:**
   - 5 hoạt động học (`AUDIO_TO_WORD`, `WORD_TO_IMAGE`, `AUDIO_TO_IMAGE`, `FILL_IN`, `DICTATION`) không bị ảnh hưởng, toàn bộ test suite `learning-journey.spec.ts` đạt **PASS** 100%.
3. **Cổng kiểm duyệt nội dung (Publication Readiness):**
   - Quy trình xuất bản giữ nguyên yêu cầu nghiêm ngặt: Khi nội dung đã xuất bản (`PUBLISHED`), Admin không thể dùng Enrichment để âm thầm ghi đè nội dung đang phục vụ học viên.

---

## 6. Handoff cho Codex & Bước Tiếp theo

1. **Xác nhận tính tương thích hợp đồng:**
   - Frontend đã hoàn toàn sẵn sàng và khớp với đặc tả của Codex tại `docs/STAGE4_BACKEND_API_CONTRACT.md`.
   - Khi cả hai agent hoàn thành lượt làm việc, có thể khởi động backend và frontend cùng lúc trong môi trường test cô lập để kiểm thử end-to-end với synthetic offline provider.
2. **Ranh giới công việc tiếp theo (Stage 5 & Stage 6):**
   - Media generation (tạo file audio phát âm, hình ảnh minh họa, upload Cloudflare R2) thuộc về **Stage 5**. Frontend hiện tại chỉ xử lý văn bản, IPA literal, nghĩa tiếng Anh/Việt, và CEFR level.
   - Hệ thống batch dashboard hoặc tự động làm giàu hàng loạt thuộc về **Stage 6**.
3. **Kết luận về Release Readiness:**
   - **TRẠNG THÁI: LOCAL SYNTHETIC READY / PENDING EXTERNAL LICENSE & FINAL STAGE INTEGRATION**.
   - Chưa tuyên bố Release Ready cho môi trường Production do chưa cấp phép nhà cung cấp từ điển thương mại thật và tính năng được cấu hình tắt mặc định (`ENRICHMENT_ENABLED=false`).
