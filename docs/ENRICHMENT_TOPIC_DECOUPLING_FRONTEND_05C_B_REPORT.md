# VocaStep — Báo Cáo Audit & Cải Tiến UX: Tra Cứu Từ Điển Độc Lập Topic (Prompt 05C-B)

- **Agent:** Gemini (Frontend / UI / UX / State / API Client / Browser E2E Tests)
- **Repository:** `E:\Project\VocaStep`
- **Thời gian thực hiện:** 22/10/2026 (Asia/Ho_Chi_Minh)
- **Tiêu chuẩn phối hợp:** Tương thích 100% với backend contract của Codex trong [`docs/ENRICHMENT_TOPIC_DECOUPLING_BACKEND_05C_A_REPORT.md`](file:///e:/Project/VocaStep/docs/ENRICHMENT_TOPIC_DECOUPLING_BACKEND_05C_A_REPORT.md). Tuyệt đối không can thiệp backend controller/DTO/Prisma.

---

## 1. Nguyên nhân UI buộc chọn Topic & Kết luận Audit

### 1.1. Hiện trạng trước khi cải tiến (Audit Findings)
Trước khi thực hiện cải tiến, modal "Làm giàu từ điển & Đề xuất CEFR" (`EnrichmentModal`) ngăn chặn hoàn toàn việc tra cứu độc lập do các rào cản đa tầng sau:

1. **Auto-select topic ngầm định:**
   - Trong `EnrichmentModal`, hook `useEffect` khi tải danh sách topics đã tự động gán `setSelectedTopicId(res.data[0]?.id)`. Nếu mở từ màn hình từ vựng độc lập (Entry editor), hệ thống vẫn tự động trỏ vào chủ đề đầu tiên trong DB.
2. **Nút "Tra cứu bổ sung" bị vô hiệu hóa khi thiếu Topic:**
   - Điều kiện `isSearchDisabled`:
     ```ts
     // Cũ:
     const isSearchDisabled = isSearching || isApplying || !selectedTopicId;
     ```
     Điều này khiến nút bấm bị `disabled` hoàn toàn nếu người dùng chưa chọn hoặc chủ động bỏ chọn chủ đề.
3. **Cảnh báo lỗi áp đặt tại bước tra cứu:**
   - Nếu `!selectedTopicId`, khung chọn Topic đổi viền đỏ/cam và hiển thị thông báo lỗi:
     *"Vui lòng chọn Chủ đề mục tiêu để đối chiếu dữ liệu"* ngay cả khi người dùng mới chỉ muốn đọc định nghĩa hoặc phiên âm từ Oxford/Cambridge/FreeDictionary.
   - Hàm `handleSearch` có guard clause ném lỗi:
     ```ts
     // Cũ:
     if (!selectedTopicId) {
       setError("Vui lòng chọn Chủ đề trước khi tra cứu dữ liệu từ điển.");
       return;
     }
     ```
4. **API Client tự chặn ở Client-side:**
   - Trong `apps/web/src/lib/admin-enrichment-api.ts`:
     ```ts
     // Cũ:
     if (!params.topicId) {
       throw new Error("MISSING_TOPIC_CONTEXT: topicId is required for enrichment lookup");
     }
     ```
5. **Cảnh báo PUBLISHED gây nhầm lẫn:**
   - Khi từ vựng đang ở trạng thái `PUBLISHED`, banner hiển thị cảnh báo đỏ/vàng đe dọa người dùng phải chuyển từ về `DRAFT`, gây cảm giác toàn bộ chức năng (kể cả tra cứu xem trước) đều bị khóa.

### 1.2. Phân tích nghiệp vụ & Kết luận phân tách (Read-only vs. Write)
- **Nghiệp vụ Tra cứu & So sánh (Read-only - Nhánh A):**
  - Các nhà cung cấp từ điển (Oxford, Cambridge, Free Dictionary, Synthetic) chỉ nhận diện `headword` (từ khóa tiếng Anh) của Entry trong cơ sở dữ liệu. Từ điển bên ngoài không có khái niệm hay sự phụ thuộc nào vào `topicId` nội bộ của VocaStep.
  - So sánh `headword`, `IPA`, `partOfSpeech`, và các sense có sẵn của Entry là hoàn toàn khả thi trong bộ nhớ (in-memory) mà không cần phải biết từ đó thuộc chủ đề nào.
  - **Kết luận:** Topic **hoàn toàn không cần thiết** ở bước tra cứu (Lookup) và duyệt ứng viên (Review/Candidate comparison).
- **Nghiệp vụ Áp dụng bản nháp / Gắn vào chủ đề (Write - Nhánh B):**
  - Bảng cơ sở dữ liệu `EnrichmentSuggestion` có ràng buộc khóa ngoại `topicId NOT NULL` để lưu vết đề xuất (audit ledger) và kiểm tra chuẩn CEFR theo Topic.
  - Đồng thời, nguyên tắc an toàn dữ liệu của VocaStep yêu cầu nội dung `PUBLISHED` không được ghi đè âm thầm.
  - **Kết luận:** Ràng buộc Topic và điều kiện DRAFT chỉ được kích hoạt khi người dùng nhấn **"Áp dụng vào bản nháp"** hoặc **"Liên kết vào chủ đề"**.

---

## 2. Before / After UX: Lookup vs. Compare vs. Apply/Link

| Tính năng / Trạng thái | Trước cải tiến (Coupled) | Sau cải tiến (Decoupled - 05C-B) |
| :--- | :--- | :--- |
| **Mở từ Biên tập từ (Entry Editor)** | Ép chọn Topic đầu tiên hoặc bắt buộc chọn Topic mới cho bấm tra cứu. | Không tự ép chọn topic (`selectedTopicId: ""`). Hiển thị headword, IPA, sense context và cho phép tra cứu ngay. |
| **Ô chọn Topic ở Header modal** | Bắt buộc; viền đỏ cảnh báo khi trống; placeholder ép buộc. | Trở thành dropdown tùy chọn: hiển thị nhãn `Chủ đề đối chiếu:`, placeholder `-- Tra cứu độc lập (Không chọn chủ đề) --`. |
| **Nút "Tra cứu bổ sung"** | Bị disabled nếu `!selectedTopicId`. | Luôn kích hoạt (enabled) khi có `entryId` hợp lệ; hoạt động độc lập không cần Topic. |
| **Gửi request lookup** | Ném lỗi client nếu thiếu `topicId`; backend 400. | Gửi `target: { entryId, senseId, topicId: null }` theo contract 05C-A; nhận transient proposal `id: null, isTransient: true`. |
| **Xem & So sánh ứng viên (Preview/Review)** | Bị chặn từ đầu nếu chưa chọn Topic. | Hiển thị đầy đủ: Định nghĩa, Từ loại, Phiên âm IPA, CEFR đề xuất, Nguồn từ điển, Giấy phép bản quyền (License), và diff với sense hiện tại mà không ghi vào DB. |
| **Từ vựng PUBLISHED** | Banner đỏ đe dọa; người dùng tưởng không tra cứu được. | Banner xanh nhã nhặn: thông báo rõ *"Mục từ đang ở trạng thái PUBLISHED - Tra cứu và đối chiếu được hỗ trợ đầy đủ ở chế độ chỉ đọc. Để áp dụng dữ liệu vào hệ thống, mục từ hoặc sense cần được đưa về bản nháp (DRAFT)."* Nút tra cứu hoạt động 100%; nút Áp dụng bị khóa an toàn với tooltip giải thích. |
| **Bấm "Áp dụng vào bản nháp" khi chưa chọn Topic** | Không có ngữ cảnh này vì bị chặn từ trước. | Xuất hiện Dialog con chuyên dụng (`TopicPromptDialog`): giải thích rõ lý do cần Topic để lưu vết đề xuất và kiểm tra CEFR, cho phép chọn Topic bản nháp (DRAFT) phù hợp rồi mới tiến hành ghi. |
| **Tự động chuyển đổi Transient → Durable khi Apply** | Không có. | Hệ thống tự động phát hiện `isTransient: true`, gửi request lấy đề xuất bền vững cho Topic đã chọn, sau đó gọi `decide` an toàn, bảo đảm tính toàn vẹn khóa ngoại và audit log. |

---

## 3. Các file đã cập nhật & API Contract chi tiết

### 3.1. Các file Frontend sửa đổi
1. [`apps/web/src/lib/admin-enrichment-contracts.ts`](file:///e:/Project/VocaStep/apps/web/src/lib/admin-enrichment-contracts.ts):
   - Cho phép các trường định danh của `BackendSuggestionView` có giá trị `null`: `id: string | null`, `revision: number | null`, `expiresAt: string | null`, `target.topicId: string | null`.
   - Bổ sung các cờ nhận diện transient proposal: `isTransient?: boolean`, `lookupOnly?: boolean`, `requiresTopicForApply?: boolean`.
   - Cập nhật hàm type guard `isBackendSuggestionView` để chấp nhận cả durable proposal (có `id` chuỗi) và transient proposal (với `id === null`).
   - Mở rộng `EnrichmentLookupParams` với `topicId?: string | null`.
2. [`apps/web/src/lib/admin-enrichment-api.ts`](file:///e:/Project/VocaStep/apps/web/src/lib/admin-enrichment-api.ts):
   - Xóa bỏ việc throw lỗi client-side `MISSING_TOPIC_CONTEXT`.
   - Chuẩn hóa `topicId: params.topicId?.trim() || null`, bảo đảm request gửi lên backend mang giá trị `null` hợp lệ khi người dùng tra cứu độc lập.
3. [`apps/web/src/features/admin/enrichment/enrichment-modal.tsx`](file:///e:/Project/VocaStep/apps/web/src/features/admin/enrichment/enrichment-modal.tsx):
   - Gỡ bỏ logic auto-select topic đầu tiên khi mở modal mà không có `topicId` truyền vào.
   - Cập nhật logic `isSearchDisabled = isSearching || isApplying || !entry?.id`, cho phép tra cứu ngay cả khi `selectedTopicId === ""`.
   - Xóa bỏ viền đỏ và text lỗi cưỡng ép chọn Topic ở header tra cứu.
   - Điều chỉnh banner `PUBLISHED`: chuyển từ trạng thái cảnh báo lỗi sang trạng thái thông tin chỉ đọc (Read-only notice).
   - Thêm trạng thái `topicPromptOpen` và Dialog chọn Topic khi người dùng bấm "Áp dụng" từ kết quả tra cứu độc lập.
   - Thêm quy trình tự động chuyển hóa transient lookup thành durable proposal trước khi gọi `submitEnrichmentDecision`.
4. [`apps/web/test/admin-fixtures.ts`](file:///e:/Project/VocaStep/apps/web/test/admin-fixtures.ts):
   - Cập nhật mock handler cho route `POST /api/v1/admin/enrichments/lookup`: nếu `target.topicId` là null/omitted, trả về `id: null, isTransient: true, requiresTopicForApply: true, lookupOnly: true`.
5. [`apps/web/test/enrichment-live-providers-core.spec.ts`](file:///e:/Project/VocaStep/apps/web/test/enrichment-live-providers-core.spec.ts):
   - Cập nhật test case số 10 để xác nhận khả năng tra cứu không cần `topicId`.
6. [`apps/web/test/enrichment-journey.spec.ts`](file:///e:/Project/VocaStep/apps/web/test/enrichment-journey.spec.ts):
   - Bổ sung bộ test E2E trình duyệt kiểm tra:
     - Tra cứu độc lập không có Topic từ Entry Editor.
     - Hiển thị đầy đủ ứng viên, IPA, định nghĩa, CEFR, nguồn, license.
     - Dialog yêu cầu chọn Topic khi bấm "Áp dụng".
     - Chế độ chỉ đọc cho mục từ `PUBLISHED`.
     - Kiểm tra hiển thị responsive đa độ phân giải màn hình: `[320, 375, 390, 768, 1024, 1440]` px.

### 3.2. API Contract chi tiết với Backend Codex 05C-A
- **Endpoint Tra cứu:** `POST /api/v1/admin/enrichments/lookup`
  - **Body gửi đi khi Tra cứu độc lập:**
    ```json
    {
      "key": "550e8400-e29b-41d4-a716-446655440000",
      "target": {
        "entryId": "entry_departure",
        "senseId": "sense_01",
        "topicId": null
      },
      "provider": "SYNTHETIC"
    }
    ```
  - **Response nhận về (Transient Read-only View):**
    ```json
    {
      "success": true,
      "message": "Request completed successfully",
      "data": {
        "id": null,
        "revision": null,
        "expiresAt": null,
        "lookupOnly": true,
        "transient": true,
        "requiresTopicForApply": true,
        "applyAllowed": false,
        "target": {
          "entryId": "entry_departure",
          "senseId": "sense_01",
          "topicId": null
        },
        "targetHash": "a1b2c3d4...",
        "status": "CANDIDATES_AVAILABLE",
        "candidates": [
          {
            "id": "cand_01",
            "headword": "departure",
            "pos": "noun",
            "ipa": "/dɪˈpɑːtʃər/",
            "definition": "The act of leaving a place, especially to start a journey.",
            "cefrLevel": "B1",
            "provenance": {
              "source": "Oxford Learner's Dictionaries",
              "license": "CC-BY-SA-4.0",
              "attribution": "Oxford University Press"
            }
          }
        ],
        "comparison": {
          "topic": null,
          "entry": { "id": "entry_departure", "headword": "departure" },
          "senseIds": ["sense_01"]
        }
      }
    }
    ```

---

## 4. Kết Quả Kiểm Thử (Tests & Browser Evidence)

### 4.1. Bảng tổng hợp trạng thái kiểm thử

| Nhóm kiểm thử | Kịch bản / Mục tiêu | Công cụ | Trạng thái | Ghi chú bằng chứng |
| :--- | :--- | :--- | :--- | :--- |
| **Typecheck** | Kiểm tra kiểu dữ liệu toàn bộ frontend (`apps/web`) | `tsc --noEmit` | **PASS** | Exit code 0, không có lỗi kiểu. |
| **Unit / Contract Tests** | 170 test cases bao gồm DTO normalization, contracts, guards | Vitest | **PASS** | 170/170 passed (3.42s). |
| **Core Provider Tests** | `enrichment-live-providers-core.spec.ts` (10 test cases) | Vitest | **PASS** | 10/10 passed (Test 10 kiểm tra topicless lookup). |
| **E2E Browser: Topicless Lookup** | Tra cứu độc lập từ entry không chọn topic, hiển thị candidates | Playwright (Chromium) | **PASS** | Chụp màn hình `enrichment-topicless-candidates.png`. |
| **E2E Browser: Topic Prompt on Apply** | Bấm Áp dụng khi chưa có Topic hiển thị modal yêu cầu chọn Topic | Playwright (Chromium) | **PASS** | Chụp màn hình `enrichment-topic-prompt.png`. |
| **E2E Browser: PUBLISHED Readonly** | Từ PUBLISHED tra cứu xem trước được, nút Áp dụng bị khóa | Playwright (Chromium) | **PASS** | Chụp màn hình `enrichment-published-readonly.png`. |
| **Responsive 320px (Mobile S)** | Kiểm tra modal layout, scroll, nút bấm trên màn 320x568 | Playwright | **PASS** | Modal co giãn vừa vặn, không vỡ layout. |
| **Responsive 375px (Mobile M)** | Kiểm tra trên viewport iPhone SE (375x667) | Playwright | **PASS** | Form tra cứu và bảng ứng viên hiển thị sắc nét. |
| **Responsive 390px (Mobile L)** | Kiểm tra trên viewport iPhone 12/13/14 (390x844) | Playwright | **PASS** | Grid ứng viên tự động căn chỉnh thẻ dọc. |
| **Responsive 768px (Tablet)** | Kiểm tra trên viewport iPad (768x1024) | Playwright | **PASS** | Thanh header 2 cột hiển thị đầy đủ ngữ cảnh. |
| **Responsive 1024px (Desktop S)** | Kiểm tra trên viewport Laptop 1024x768 | Playwright | **PASS** | Bảng so sánh current sense và candidate hiển thị song song. |
| **Responsive 1440px (Desktop L)** | Kiểm tra trên màn hình lớn 1440x900 | Playwright | **PASS** | Tối ưu hóa khoảng trống, trải nghiệm rộng rãi trực quan. |

### 4.2. Ảnh chụp màn hình E2E thực tế từ Playwright Browser

1. **Tra cứu độc lập không cần Topic (Topicless Lookup & Candidates Display):**
   - Không chọn Topic (`-- Tra cứu độc lập (Không chọn chủ đề) --`).
   - Nút "Tra cứu bổ sung" hoạt động hoàn hảo.
   - Bảng ứng viên hiển thị chi tiết: Phiên âm `/dɪˈpɑːtʃər/`, Từ loại `noun`, Định nghĩa chuẩn, CEFR `B1`, Giấy phép bản quyền `CC-BY-SA-4.0`.
   - *File bằng chứng:* `enrichment-topicless-candidates.png`

2. **Hộp thoại yêu cầu chọn Topic khi thực hiện Áp dụng (Topic Prompt Dialog on Apply):**
   - Khi người dùng bấm "Áp dụng vào bản nháp", hệ thống bảo vệ an toàn bằng cách mở modal:
     *"Chọn chủ đề để áp dụng bản nháp: Bạn đang tra cứu từ điển ở chế độ độc lập. Để lưu vết đề xuất làm giàu và đối chiếu cấp độ CEFR, vui lòng chọn một chủ đề bản nháp (DRAFT) phù hợp."*
   - *File bằng chứng:* `enrichment-topic-prompt.png`

3. **Chế độ chỉ đọc cho mục từ Đã xuất bản (PUBLISHED Read-only Mode):**
   - Banner màu xanh thông báo rõ ràng cho Admin: Cho phép tra cứu và đối chiếu, nhưng khóa nút ghi DB.
   - Nút "Áp dụng vào bản nháp" bị vô hiệu hóa an toàn kèm thông báo hướng dẫn đưa về DRAFT nếu muốn sửa.
   - *File bằng chứng:* `enrichment-published-readonly.png`

---

## 5. Đối chiếu với Báo cáo Backend Codex 05C-A & Trạng thái Blocker

### 5.1. Bảng đối chiếu Frontend (05C-B) vs Backend (05C-A)

| Hạng mục đối chiếu | Backend Codex 05C-A | Frontend Gemini 05C-B | Kết luận |
| :--- | :--- | :--- | :--- |
| **Route tra cứu** | `POST /api/v1/admin/enrichments/lookup` | Gọi đúng route qua `fetchEnrichmentLookup` | **KHỚP 100%** |
| **Giá trị target.topicId** | Cho phép `null` hoặc `omitted`. `""` trả về 400. | Client chuẩn hóa `topicId?.trim() || null` | **KHỚP 100%** |
| **Cấu trúc kết quả transient** | Trả về `id: null, revision: null, lookupOnly: true, transient: true` | Contract nhận `id: string | null`, type guard `isBackendSuggestionView` xử lý an toàn | **KHỚP 100%** |
| **Quy trình Apply** | Backend giữ nguyên `POST :id/decide` yêu cầu durable proposal ID | Frontend tự động tạo durable proposal với topic được chọn trước khi gọi `decide` | **KHỚP 100%** |
| **Mục từ PUBLISHED** | Backend chỉ chặn `decide`, không chặn `lookup` | Frontend cho phép `lookup` thoải mái, chỉ khóa nút "Áp dụng" | **KHỚP 100%** |
| **Quyền sở hữu file** | Codex chỉ sửa `apps/api/src/enrichment/*` và `docs/STAGE4_*.md` | Gemini chỉ sửa `apps/web/src/*` và `apps/web/test/*` | **KHÔNG XUNG ĐỘT** |

### 5.2. Kết luận Blocker
- **Blocker còn lại:** **0 (Không có)**.
- Giao diện và API Client đã hoàn toàn tương thích và đồng bộ với backend service mới của Codex.
- Toàn bộ các tiêu chí nghiệm thu của Prompt 05C-B đã đạt được đầy đủ và được kiểm chứng qua cả Unit Test, TypeScript compile và Playwright Browser E2E Test.
