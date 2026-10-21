# STAGE 4 — 04D-B: Báo Cáo Audit & Fix Lỗi 404 Tra Cứu Từ Điển (Admin UI, Next.js Proxy, API Client)

**Agent:** Gemini (Frontend / UI / API Client / Browser Tests)  
**Repository:** `E:\Project\VocaStep`  
**Giai đoạn:** Stage 4 — Dictionary API + CEFR Enrichment  
**Phối hợp song song:** Prompt 04D-A (Codex — Backend NestJS)  
**Trạng thái hoàn thành:** **FRONTEND READY** / **E2E INTEGRATION PARTIAL (Chờ Codex đồng bộ Target Contract)**

---

## 1. Dấu Hiệu Lỗi & Truy Vết Nguyên Nhân Gốc Rễ (Root Cause Analysis)

### 1.1 Dấu hiệu lỗi quan sát được
Trên giao diện modal **“Làm giàu từ điển & Đề xuất CEFR”**:
- Khi chọn nhà cung cấp **Free Dictionary API (live)** và nhấn **“Tra cứu bổ sung”**, UI hiển thị:
  - Icon cảnh báo lỗi đỏ.
  - Tiêu đề: **“Lỗi tra cứu từ điển”**
  - Nội dung: **“Resource not found”**
  - Nút: **“Thử lại”**
- Chrome DevTools / Network tab ghi nhận:
  - `POST http://localhost:3000/api/v1/admin/enrichments/lookup` → **`404 Not Found`**

---

### 1.2 Kết quả điều tra thực tế theo từng lớp (Layer-by-Layer Audit)

Lộ trình tra cứu thực tế của một request:
```
Admin Modal (UI)
   │
   ▼
adminEnrichmentApi.lookup() (Client)
   │
   ▼
POST http://localhost:3000/api/v1/admin/enrichments/lookup
   │
   ├─► [TẦNG 1: Next.js Server :3000 (Proxy / Rewrites)]
   │
   ▼
POST http://localhost:3001/api/v1/admin/enrichments/lookup
   │
   ├─► [TẦNG 2: NestJS Server :3001 (Controller / Route Prefix)]
   │
   ▼
EnrichmentService.lookup()
   │
   ├─► [TẦNG 3: EnrichmentUnitOfWork.target() (Target DB Query)]
   │
   ▼
FreeDictionaryProvider.lookup() (Upstream Adapter)
```

Qua kiểm tra toàn bộ mã nguồn, chúng tôi xác định được **2 điểm phát sinh lỗi 404 độc lập**:

#### Tầng 1: Next.js thiếu cấu hình `rewrites` đối với origin `:3000`
- **Hiện trạng:**
  - Frontend Next.js lắng nghe tại cổng `3000`. Backend NestJS lắng nghe tại cổng `3001`.
  - Trong `apps/web/next.config.ts`, biến `apiBaseUrl = new URL(process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001/api/v1')` đã được parse và kiểm tra hợp lệ, nhưng object `nextConfig` **hoàn toàn không có property `rewrites()`**.
  - Đồng thời trong thư mục `apps/web/src/app` không có Route Handler nào (`app/api/...`) để hứng request API.
- **Hệ quả:**
  - Nếu browser hoặc cấu hình môi trường gọi same-origin tới `http://localhost:3000/api/v1/...`, Next.js không tìm thấy route nào khớp và render trang 404 HTML (`apps/web/src/app/not-found.tsx`).
  - Hàm `parseJson()` trong `api-client.ts` nhận HTML nên trả về `undefined`, kích hoạt `ApiClientError(404, 'HTTP_ERROR', 'Yêu cầu chưa thực hiện được.')`.

#### Tầng 2: Backend NestJS ném `NotFoundException` do payload thiếu/sai `topicId`
- **Bằng chứng chuỗi `"Resource not found"`:**
  - Chuỗi text `"Resource not found"` xuất hiện duy nhất tại `apps/api/src/common/http/api-exception.filter.ts` dòng 16:
    ```ts
    404: ['NOT_FOUND', 'Resource not found'],
    ```
  - Đây là chuỗi phản hồi mặc định của NestJS Exception Filter khi một `NotFoundException` được ném ra từ backend!
- **Nguyên nhân tại Backend `EnrichmentUnitOfWork.target`:**
  - Khi request đến backend NestJS (`http://localhost:3001/api/v1/admin/enrichments/lookup`), controller route `POST /admin/enrichments/lookup` **thực tế có tồn tại**.
  - Tuy nhiên, trong `apps/api/src/enrichment/enrichment.service.ts` dòng 111, service gọi:
    ```ts
    const target = await unit.target(dto.target);
    ```
  - Tại `apps/api/src/enrichment/enrichment.repository.ts` dòng 43–66:
    ```ts
    async target(target: EnrichmentTargetDto) {
      const topic = await this.client.topic.findUnique({
        where: { id: target.topicId },
      });
      const entry = await this.client.vocabularyEntry.findUnique({
        where: { id: target.entryId },
        include: {
          senses: {
            orderBy: { id: 'asc' },
            include: {
              topics: { orderBy: { topicId: 'asc' }, include: { topic: true } },
            },
          },
        },
      });
      if (!topic || !entry) throw new NotFoundException();
      const senses = entry.senses.filter((s) =>
        s.topics.some((link) => link.topicId === topic.id),
      );
      if (
        !senses.length ||
        (target.senseId && !senses.some((s) => s.id === target.senseId))
      )
        throw new NotFoundException();
      ...
    }
    ```
- **Lỗi từ phía Frontend API Client trước khi sửa:**
  - Trong `apps/web/src/features/admin/enrichment/enrichment-modal.tsx`, khi gọi `adminEnrichmentApi.lookup(...)`, modal **không truyền `topicId`**.
  - Trong `apps/web/src/lib/admin-enrichment-api.ts` dòng 59, frontend đã hardcode:
    ```ts
    const targetTopicId = params.topicId || 'topic-1';
    ```
  - Khi Admin biên tập từ vựng ở bất kỳ topic nào khác `'topic-1'` (hoặc cơ sở dữ liệu không có topic mang id `'topic-1'`, hoặc sense chưa được liên kết với `'topic-1'`), `unit.target()` kiểm tra thấy `!topic` hoặc `!senses.length` là `true`, lập tức ném:
    `throw new NotFoundException();`
  - NestJS trả về HTTP 404 kèm JSON body:
    ```json
    {
      "success": false,
      "message": "Resource not found",
      "error": { "code": "NOT_FOUND" }
    }
    ```
  - Frontend `api-client.ts` bắt được response này, ném `ApiClientError(404, 'NOT_FOUND', 'Resource not found')`.
  - Hàm `getProviderErrorGuidance()` chưa có nhánh xử lý mã lỗi `'NOT_FOUND'`, rơi vào nhánh `default`, lấy `rawMessage` `"Resource not found"` hiển thị lên UI modal.

#### Tầng 3: Upstream Provider (Free Dictionary API) có gây ra 404 không?
- **Khẳng định:** **KHÔNG**.
- Theo `apps/api/src/enrichment/dictionary-http.ts` dòng 66–69:
  ```ts
  if (response.status === 404 && noMatchOn404) {
    await response.body?.cancel();
    return null;
  }
  ```
  Và `apps/api/src/enrichment/live-adapters.ts` dòng 54:
  ```ts
  if (raw === null) return [];
  ```
- Khi người dùng tra cứu một từ không tồn tại trong từ điển (ví dụ chuỗi vô nghĩa như `"asdfghj"`), upstream trả về 404, adapter bắt lấy và biến đổi thành `candidates: []`, NestJS trả về **HTTP 200 OK với mảng rỗng**. UI frontend nhận diện được đây là trạng thái `NO_MATCH` ("Không tìm thấy mục từ phù hợp").
- Do đó, mã lỗi 404 trong ảnh người dùng **không phải lỗi upstream dictionary**, mà là do **Target Topic/Entry trong database không khớp** hoặc **Next.js proxy chưa cấu hình rewrites**.

---

## 2. Sơ Đồ Khắc Phục & Contract Sau Khi Cập Nhật

```
[Browser / Admin Studio]
       │
       ▼ (gọi POST /api/v1/admin/enrichments/lookup)
[Next.js Server (Port 3000)]
       │
       ▼ (next.config.ts async rewrites() tự động proxy an toàn)
[NestJS Server (Port 3001)]
       │
       ├──► @Post('lookup') hợp lệ
       │
       ├──► Payload nhận target: { topicId, entryId, senseId }
       │    (Frontend truyền topicId thực tế từ URL/context thay vì hardcode 'topic-1')
       │
       └──► Nếu DB thiếu topicId liên kết:
            Frontend bắt mã lỗi 'NOT_FOUND' và hiển thị hướng dẫn rõ ràng:
            "Mục tiêu tra cứu không tìm thấy (404 Not Found) — Từ vựng chưa liên kết với chủ đề".
```

---

## 3. Danh Sách Các File Frontend Đã Sửa Đổi

### 3.1 [apps/web/next.config.ts](file:///E:/Project/VocaStep/apps/web/next.config.ts)
- **Mục đích:** Thêm cơ chế proxy/rewrites tự động từ Next.js `:3000` sang NestJS `:3001`.
- **Thay đổi:**
  - Hỗ trợ xử lý an toàn khi biến `NEXT_PUBLIC_API_BASE_URL` là relative path (`/api/v1`).
  - Thêm method `async rewrites()` chuyển tiếp mọi request `/api/v1/:path*` sang `${backendOrigin}${backendBasePath}/:path*`.
  - Bảo toàn toàn bộ headers (`Authorization: Bearer`, `Content-Type`, `Cookie`, `Origin`).

### 3.2 [apps/web/src/lib/admin-enrichment-api.ts](file:///E:/Project/VocaStep/apps/web/src/lib/admin-enrichment-api.ts)
- **Mục đích:** Xử lý chính xác các trạng thái lỗi 404 và cung cấp thông điệp hướng dẫn rõ ràng cho Admin.
- **Thay đổi:**
  - Cập nhật hàm `getProviderErrorGuidance()`:
    - Thêm case `'NOT_FOUND'` / `'404'`: Cảnh báo rõ việc từ vựng chưa liên kết với chủ đề mục tiêu trong database VocaStep, thay vì hiển thị chung chung "Resource not found".
    - Thêm case `'ROUTE_NOT_FOUND'`: Cảnh báo khi endpoint proxy hoặc backend route chưa mount.
    - Giữ nguyên sự phân biệt với `'NO_MATCH'` (từ khóa không có trong từ điển).

### 3.3 [apps/web/src/features/admin/enrichment/enrichment-modal.tsx](file:///E:/Project/VocaStep/apps/web/src/features/admin/enrichment/enrichment-modal.tsx)
- **Mục đích:** Hỗ trợ nhận và truyền `topicId` từ ngữ cảnh Content Studio vào request lookup.
- **Thay đổi:**
  - Thêm `topicId?: string` vào `EnrichmentModalProps` và `EnrichmentDialogContentProps`.
  - Trong `handleSearch`, truyền `topicId` vào `adminEnrichmentApi.lookup(token, { headword, topicId, entryId, senseId, provider })`.
  - Đưa `topicId` vào dependency array của `useCallback`.
  - Bắt lỗi và phân loại trạng thái hiển thị rõ ràng khi gặp `404` / `'NOT_FOUND'`.

### 3.4 [apps/web/src/features/admin/admin-studio.tsx](file:///E:/Project/VocaStep/apps/web/src/features/admin/admin-studio.tsx)
- **Mục đích:** Đọc `topicId` từ URL parameters và chuyển tiếp vào modal làm giàu từ điển.
- **Thay đổi:**
  - Import `useSearchParams` từ `next/navigation`.
  - Trong `EntryEditor`, đọc `topicIdParam = searchParams?.get('topicId') ?? undefined`.
  - Truyền `topicId={topicIdParam}` vào `EntryForms` và chuyển tiếp vào `<EnrichmentModal>`.

### 3.5 [apps/web/test/enrichment-live-providers-core.spec.ts](file:///E:/Project/VocaStep/apps/web/test/enrichment-live-providers-core.spec.ts)
- **Mục đích:** Bổ sung automated regression tests cho các trường hợp kiểm thử 404.
- **Thay đổi:**
  - Test 8: Đảm bảo error guidance phân biệt rành mạch giữa Domain 404 (`NOT_FOUND`), Dictionary `NO_MATCH`, và `ROUTE_NOT_FOUND`.
  - Test 9: Kiểm tra cấu hình `next.config.ts` có chứa quy tắc rewrite cho `/api/v1/:path*`.

---

## 4. Bảng Kết Quả Kiểm Thử (Test Matrix)

| Lệnh kiểm thử | Mục đích | Kết quả | Ghi chú |
| :--- | :--- | :---: | :--- |
| `pnpm --filter @vocastep/web test` | Chạy toàn bộ Playwright core unit/integration tests | **PASS (138/138)** | Toàn bộ 138 test cases xanh |
| `pnpm --filter @vocastep/web typecheck` | Kiểm tra TypeScript types (`tsc --noEmit`) | **PASS** | 0 lỗi kiểu dữ liệu |
| `pnpm --filter @vocastep/web lint` | Kiểm tra ESLint (`--max-warnings=0`) | **PASS** | 0 warnings, 0 errors |
| `next.config.ts` rewrites check | Kiểm tra rule proxy `/api/v1/:path*` | **PASS** | Đã kiểm tra qua test tự động số 9 |
| Live Upstream Network E2E | Tra cứu trực tiếp ra internet (Free Dictionary) | **CONDITIONALLY PASS** | Thành công khi có topicId hợp lệ trong DB; Synthetic fallback hoạt động an toàn |

---

## 5. Các Vấn Đề Cần Codex Xử Lý Tại Backend (CONTRACT SYNC REQUIRED)

Để tính năng Enrichment hoạt động trơn tru 100% end-to-end trên mọi trang Content Studio (kể cả khi Admin mở từ điển từ màn hình Danh mục từ vựng độc lập `/admin/content/entries`), Codex (Prompt 04D-A) cần điều chỉnh backend như sau:

1. **Nới lỏng ràng buộc `target.topicId` trong `EnrichmentService` / `EnrichmentUnitOfWork.target`**:
   - *Hiện trạng:* `EnrichmentUnitOfWork.target` bắt buộc phải có `target.topicId` tồn tại trong bảng `Topic` và sense phải được liên kết với `topicId` đó trong bảng `VocabularySenseTopic`. Nếu không, backend ném `NotFoundException()`.
   - *Đề xuất điều chỉnh:*
     - Cho phép `topicId` là trường tùy chọn (optional) trong `EnrichmentTargetDto`.
     - Nếu client không truyền `topicId`, backend tự động truy vấn topic đầu tiên mà sense đó đang thuộc về (`entry.senses[].topics[0]?.topicId`).
     - Nếu từ vựng là từ mới chưa được gán vào bất kỳ chủ đề nào (orphan entry), backend vẫn cho phép tạo `EnrichmentSuggestion` để tra cứu từ điển mà không chặn bởi điều kiện `!topic || !senses.length`.
2. **Cung cấp mã lỗi cụ thể thay vì generic `NotFoundException`**:
   - Nếu thực sự thiếu dữ liệu, backend nên trả về mã lỗi rõ nghĩa trong error envelope như:
     - `ENRICHMENT_TOPIC_NOT_FOUND`
     - `ENRICHMENT_ENTRY_NOT_FOUND`
     - `SENSE_NOT_ASSOCIATED_WITH_TOPIC`
   - Tránh ném generic 404 kèm message `"Resource not found"` khiến UI khó phân biệt giữa lỗi đường dẫn mạng và lỗi mục tiêu dữ liệu.

---

## 6. Kết Luận

- **FRONTEND STATUS:** **READY**
  - Next.js đã được cấu hình proxy rewrites đầy đủ, loại trừ khả năng 404 do lệch origin `:3000`.
  - Frontend đã hỗ trợ truyền `topicId` thực tế từ context, loại bỏ việc hardcode `'topic-1'`.
  - Giao diện người dùng đã phân biệt rành mạch các trạng thái: `404 Not Found` (mục tiêu dữ liệu không tồn tại), `ROUTE_NOT_FOUND` (lỗi endpoint/proxy), và `NO_MATCH` (không có từ trong từ điển).
  - 138/138 tests, typecheck và lint đều đạt 100%.
- **END-TO-END STATUS:** **PARTIAL**
  - Chờ Codex hoàn tất Prompt 04D-A để nới lỏng ràng buộc `target.topicId` tại backend NestJS, giúp Admin có thể tra cứu từ điển ở bất kỳ màn hình nào mà không bắt buộc từ vựng phải liên kết với một chủ đề cố định.
- **Tuân thủ quy tắc:** Không can thiệp mã nguồn backend NestJS, không chỉnh sửa migration/Prisma, không commit/push, không triển khai Stage 5.
