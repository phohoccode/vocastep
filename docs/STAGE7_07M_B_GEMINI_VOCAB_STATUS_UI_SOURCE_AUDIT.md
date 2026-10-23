# BÁO CÁO AUDIT FRONTEND: NGUỒN DỮ LIỆU & Ý NGHĨA TRẠNG THÁI "TỪ & NGHĨA" (STAGE 7 - PROMPT 07M-B)

- **Người thực hiện:** Senior Next.js/React Frontend & Browser Audit Specialist (Gemini)
- **Tài liệu bàn giao:** `docs/STAGE7_07M_B_GEMINI_VOCAB_STATUS_UI_SOURCE_AUDIT.md`
- **Mã định danh tác vụ:** `07M-B-VOCAB-STATUS-AUDIT`
- **Chế độ:** `AUDIT ONLY` — Không sửa đổi code, không seed/reset/commit DB.
- **Thời gian lập báo cáo:** 2026-10-23
- **Đối tượng kiểm tra:** Trang **Admin Studio → “Từ & nghĩa”** (`/admin/content/entries`), component `Entries`, component `StatusBadge`, API `/admin/vocabulary-entries`, cơ sở dữ liệu `vocastep_dev`.

---

## 1. Trả lời trực tiếp người dùng (Executive Summary)

> **CÂU HỎI:** *Nhãn “trạng thái duyệt/nháp” (ví dụ: `PUBLISHED · Đã xuất bản` trên thẻ `accommodation`, `DRAFT · Bản nháp / chờ duyệt` trên các thẻ `actor`, `ant`, `apple`) đang phản ánh trạng thái của **Nghĩa (Sense)**, **Từ (Entry)**, hay **Chủ đề (Topic)** chứa nghĩa đó?*

### Kết luận ngắn gọn:
1. **Đối tượng được phản ánh nhãn:** Nhãn hiển thị ở góc trên bên phải mỗi thẻ phản ánh **CHÍNH XÁC VÀ DUY NHẤT trạng thái của TỪ (VocabularyEntry)** — tức trường `entry.status`.
2. **Nghĩa (Sense):** Nhãn **KHÔNG** phản ánh trạng thái của Nghĩa (`sense.status`). Trong thẻ danh sách, các nét nghĩa chỉ được render dạng text tóm tắt (`meaningVi`, `cefrLevel`, `id`), thuộc tính `sense.status` của từng nghĩa bị **ẩn hoàn toàn**, không hiển thị badge.
3. **Chủ đề (Topic):** Nhãn **KHÔNG** phản ánh trạng thái của Chủ đề (`topic.status`). Trang danh sách không tải và không hiển thị bất kỳ thông tin nào về các Topic liên kết.

### Phân định VERIFIED vs NOT VERIFIED:

| Khẳng định | Mức độ xác minh | Căn cứ mã nguồn / Dữ liệu thực tế |
| :--- | :---: | :--- |
| Badge trên thẻ danh sách render từ `entry.status` | **VERIFIED** | [admin-studio.tsx:1603](file:///e:/Project/VocaStep/apps/web/src/features/admin/admin-studio.tsx#L1603): `<StatusBadge status={entry.status} />`. |
| API `/admin/vocabulary-entries` truy vấn bảng `VocabularyEntry` | **VERIFIED** | [admin.repository.ts:178](file:///e:/Project/VocaStep/apps/api/src/admin/admin.repository.ts#L178): `tx.vocabularyEntry.findMany({ where })`. |
| Dữ liệu ảnh chụp màn hình lấy từ server thực tế (không phải mock) | **VERIFIED** | Truy vấn trực tiếp MySQL `vocastep_dev`: `accommodation` (`PUBLISHED`), `actor` (`DRAFT`), `ant` (`DRAFT`), `apple` (`DRAFT`). |
| Cụm từ "chờ duyệt" phản ánh quy trình duyệt từ vựng thực tế | **DISPROVEN / VERIFIED MISMATCH** | Trong schema Prisma và service, `VocabularyEntry` và `VocabularySense` **không có quy trình hay trạng thái duyệt**. Chỉ có `DRAFT`, `PUBLISHED`, `ARCHIVED`. Cụm từ "chờ duyệt" do component dùng chung `StatusBadge` tự ghép vào chuỗi nhãn của `DRAFT`. |
| Thẻ `PUBLISHED` đồng nghĩa với việc học viên có thể học từ này | **DISPROVEN / VERIFIED MISMATCH** | Học viên học theo **Topic**. Một Từ có thể mang cờ `PUBLISHED` nhưng Topic chứa nó đang ở trạng thái `DRAFT` hoặc chưa đủ 5 từ/chưa duyệt media; học viên hoàn toàn bị chặn. |

---

## 2. Sơ đồ luồng dữ liệu (Data Chain: Component → Query → API → DB → Badge)

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Biên tập viên (Admin)
    participant Page as AdminStudio Router<br/>(page.tsx & admin-studio.tsx)
    participant Hook as Entries Component & useResource<br/>(admin-studio.tsx:1499)
    participant Client as adminApi.entries<br/>(admin-api.ts:213)
    participant Controller as AdminController.entries<br/>(admin.controller.ts:223)
    participant Service as AdminService.listEntries<br/>(admin.service.ts:435)
    participant DB as MariaDB / Prisma Client<br/>(VocabularyEntry table)
    participant UI as StatusBadge Component<br/>(admin-controls.tsx:273)

    Admin->>Page: Truy cập /admin/content/entries
    Page->>Hook: Mount component Entries()
    Hook->>Client: adminApi.entries(token, { search, status, page, limit: 20 })
    Client->>Controller: GET /admin/vocabulary-entries?status=&search=&page=1&limit=20
    Controller->>Service: listEntries(query)
    Service->>DB: tx.vocabularyEntry.findMany({ where: { status }, include: { senses: true } })
    DB-->>Service: records: [ { id, headword, status: "PUBLISHED"|"DRAFT", senses: [...] } ]
    Service-->>Controller: { data: records, meta: { total, totalPages, page, limit } }
    Controller-->>Client: HTTP 200 JSON Envelope
    Client-->>Hook: Validate via Guard isAdminEntrySummary()
    Hook-->>Page: Render Card list (result.data.data.map(entry => ...))
    Page->>UI: <StatusBadge status={entry.status} />
    UI-->>Admin: Hiển thị badge xanh PUBLISHED hoặc vàng DRAFT cạnh headword
```

### Chi tiết các mắt xích kỹ thuật (File & Line Numbers):

1. **Route & Component Dispatcher:**
   - URL: `/admin/content/entries`
   - Tập tin: [apps/web/src/app/admin/content/[[...path]]/page.tsx:9](file:///e:/Project/VocaStep/apps/web/src/app/admin/content/%5B%5B...path%5D%5D/page.tsx#L9)
   - Điều hướng: [apps/web/src/features/admin/admin-studio.tsx:132](file:///e:/Project/VocaStep/apps/web/src/features/admin/admin-studio.tsx#L132):
     ```tsx
     if (path.length === 1 && path[0] === 'entries') return <Entries />;
     ```

2. **Component & Query State:**
   - Tập tin: [apps/web/src/features/admin/admin-studio.tsx:1499-1508](file:///e:/Project/VocaStep/apps/web/src/features/admin/admin-studio.tsx#L1499-L1508)
   - Khởi tạo query state nội bộ: `useState({ search: '', status: '', page: 1 })`.
   - Gọi loader: `useCallback(() => call((token) => adminApi.entries(token, { ...query, limit: 20 })), [call, query])`.
   - Boundary cache/re-fetch: `useResource(load, 'admin-entries')` ([use-resource.ts:6](file:///e:/Project/VocaStep/apps/web/src/lib/use-resource.ts#L6)).

3. **API Client & Runtime Guard:**
   - Tập tin: [apps/web/src/lib/admin-api.ts:213-222](file:///e:/Project/VocaStep/apps/web/src/lib/admin-api.ts#L213-L222)
     ```ts
     entries: (token: string, query: Record<string, string | number | undefined> = {}) =>
       list<AdminEntrySummary>(token, 'vocabulary-entries', isAdminEntrySummary, query),
     ```
   - Runtime Guard: [apps/web/src/lib/admin-types.ts:187-200](file:///e:/Project/VocaStep/apps/web/src/lib/admin-types.ts#L187-L200) (`isAdminEntrySummary`).
   - DTO Type:
     ```ts
     export interface AdminEntrySummary extends Omit<AdminEntry, 'senses'> {
       senses: Pick<AdminSense, 'id' | 'meaningVi' | 'cefrLevel' | 'status'>[];
     }
     ```
     *(Lưu ý: API thực chất có trả về `senses[].status`, nhưng UI danh sách không sử dụng thuộc tính này!)*

4. **Backend Endpoint & Truy vấn Prisma:**
   - Controller: [apps/api/src/admin/admin.controller.ts:223-227](file:///e:/Project/VocaStep/apps/api/src/admin/admin.controller.ts#L223-L227)
     ```ts
     @Get('vocabulary-entries')
     entries(@Query() query: AdminEntryQueryDto) {
       return this.service.listEntries(query);
     }
     ```
   - Service: [apps/api/src/admin/admin.service.ts:435-447](file:///e:/Project/VocaStep/apps/api/src/admin/admin.service.ts#L435-L447)
     ```ts
     listEntries(query: AdminEntryQueryDto) {
       const search = literal(query.search);
       return this.repository.listEntries(
         {
           status: query.status,
           ...(search ? { headword: { contains: search } } : {}),
         },
         (query.page - 1) * query.limit,
         query.limit,
       ).then((result) => page(query, result));
     }
     ```
   - Repository: [apps/api/src/admin/admin.repository.ts:172-196](file:///e:/Project/VocaStep/apps/api/src/admin/admin.repository.ts#L172-L196)
     Thực hiện `findMany` trên bảng `vocabularyEntry` với điều kiện lọc `status` tác động trực tiếp vào model `VocabularyEntry`.

5. **JSX Render & Badge Mapping:**
   - Tập tin: [apps/web/src/features/admin/admin-studio.tsx:1592-1605](file:///e:/Project/VocaStep/apps/web/src/features/admin/admin-studio.tsx#L1592-L1605)
     ```tsx
     result.data.data.map((entry) => (
       <Card asChild key={entry.id}>
         <article ...>
           <div className="space-y-3">
             <div className="flex items-start justify-between gap-2">
               <h2 ... lang="en">{entry.headword}</h2>
               <StatusBadge status={entry.status} />
             </div>
     ```
   - Danh sách nghĩa được lặp bên dưới:
     ```tsx
     <ul className="space-y-1.5 ...">
       {entry.senses?.length ? (
         entry.senses.map((sense) => (
           <li className="break-words" key={sense.id}>
             <strong className="text-foreground">{sense.meaningVi}</strong> · {sense.cefrLevel} ·{' '}
             <span className="font-mono text-[10px] opacity-70">ID: {sense.id}</span>
           </li>
         ))
       ) : (
         <li>Chưa có nghĩa liên kết</li>
       )}
     </ul>
     ```

---

## 3. Phân tích đối chiếu Field Mapping, Trạng thái & Mismatch Ngôn ngữ UX

### 3.1. Bảng đối chiếu giữa các ngữ cảnh hiển thị trạng thái

| Ngữ cảnh màn hình | Trường dữ liệu được bind | Badge hiển thị | Thông tin hiển thị đi kèm | Có hiển thị trạng thái Sense không? | Có hiển thị trạng thái Topic không? |
| :--- | :--- | :--- | :--- | :---: | :---: |
| **1. Danh sách "Từ & nghĩa"**<br/>(`/admin/content/entries`) | `entry.status` | `<StatusBadge status={entry.status} />` | `entry.headword`, danh sách `sense.meaningVi` + `cefrLevel` + `sense.id` | **KHÔNG** (bị bỏ qua) | **KHÔNG** (API không trả về) |
| **2. Đầu trang "Biên tập từ"**<br/>(`/admin/content/entries/:id`) | `entry.status` | `<StatusBadge status={entry.status} />` | `entry.id`, `entry.headword`, form sửa từ | N/A | **KHÔNG** |
| **3. Khối nghĩa trong "Biên tập từ"**<br/>(Thẻ từng `SenseForm`) | `sense.status` | `<StatusBadge status={sense.status} />` | `sense.id`, `sense.meaningVi`, `sense.cefrLevel`, media image | **CÓ** (`sense.status`) | **KHÔNG** |
| **4. Modal chọn nghĩa vào chủ đề**<br/>(`TopicSensePickerModal`) | Cả `entry.status` và `sense.status` | Header từ: `<StatusBadge status={entry.status} compact />`<br/>Từng dòng nghĩa: `<StatusBadge status={sense.status} compact />` | `headword`, `ipa`, `meaningVi`, `cefrLevel`, checkbox liên kết | **CÓ** (hiển thị rõ ràng 2 tầng) | **CÓ** (biết đang gán vào topic nào) |
| **5. Bảng từ vựng trong Topic**<br/>(`TopicEditor` / `TopicSenseRow`) | Media & Readiness | Hiển thị badge trạng thái của **Ảnh** (`imageStatus`) và **Audio** (`audioStatus`) | Thứ tự `#`, `meaningVi`, `cefrLevel`, Note | **KHÔNG** (chỉ hiện trạng thái media) | Topic status hiển thị ở đầu trang |

### 3.2. Bảng ánh xạ giá trị nhãn trong `StatusBadge` ([admin-controls.tsx:286-305](file:///e:/Project/VocaStep/apps/web/src/features/admin/admin-controls.tsx#L286-L305))

```tsx
export function StatusBadge({ status, compact = false }: { status: string; compact?: boolean }) {
  const label: Record<string, string> = compact
    ? {
        DRAFT: 'Bản nháp',
        PUBLISHED: 'Đã xuất bản',
        APPROVED: 'Đã duyệt',
        ARCHIVED: 'Lưu trữ',
      }
    : {
        DRAFT: 'DRAFT · Bản nháp / chờ duyệt',
        PUBLISHED: 'PUBLISHED · Đã xuất bản',
        APPROVED: 'APPROVED · Đã duyệt',
        ARCHIVED: 'ARCHIVED · Lưu trữ / từ chối',
      };
  ...
}
```

### 3.3. Giải thích bản chất mã nguồn: "Chờ duyệt" vs "Đã xuất bản"

1. **Khái niệm "Đã xuất bản" (`PUBLISHED`):**
   - Tồn tại thực tế trong database enum: `ContentStatus` (`DRAFT`, `PUBLISHED`, `ARCHIVED`) và `TopicStatus` (`DRAFT`, `PUBLISHED`, `ARCHIVED`).
   - **Quy tắc kích hoạt:** Trong hệ thống VocaStep, **không hề có nút "Xuất bản từ" hay API `POST /admin/vocabulary-entries/:id/publish`**.
   - Cột mốc duy nhất biến một `VocabularyEntry` và các `VocabularySense` của nó thành `PUBLISHED` là khi một **Chủ đề (Topic)** chứa nét nghĩa đó được Admin bấm Xuất bản qua endpoint `POST /admin/topics/:id/publish`.
   - Xem mã nguồn backend tại [admin.service.ts:287-292](file:///e:/Project/VocaStep/apps/api/src/admin/admin.service.ts#L287-L292):
     ```ts
     for (const link of topic.vocabulary) {
       await unit.updateSense(link.vocabularySenseId, { status: 'PUBLISHED' });
       await unit.updateEntry(link.vocabularySense.entryId, { status: 'PUBLISHED' });
     }
     ```

2. **Khái niệm "Chờ duyệt" (`DRAFT`):**
   - **Hoàn toàn KHÔNG CÓ trong domain model của VocabularyEntry và VocabularySense!**
   - Bảng `VocabularyEntry` và `VocabularySense` trong Prisma schema chỉ có 3 trạng thái enum: `DRAFT`, `PUBLISHED`, `ARCHIVED`. Không có trường `reviewedBy`, không có `reviewedAt`, không có hàng đợi kiểm duyệt (Review Queue) cho từ vựng.
   - Khi một từ được tạo mới (`POST /admin/vocabulary-entries`), backend gán cứng `status: 'DRAFT'` ([admin.service.ts:458](file:///e:/Project/VocaStep/apps/api/src/admin/admin.service.ts#L458)).
   - **Tại sao UI lại ghi "chờ duyệt"?**
     Do component `StatusBadge` được thiết kế dùng chung cho cả **MediaAsset** (nơi có trạng thái `DRAFT` và `APPROVED`, có quy trình Admin duyệt âm thanh/hình ảnh tại `/admin/media-assets/:id/approve`). Tác giả frontend đã gộp chuỗi `'DRAFT · Bản nháp / chờ duyệt'` cho toàn bộ các đối tượng có `status === 'DRAFT'`.
   - **Hệ quả UX:** Gây nhầm lẫn nghiêm trọng cho biên tập viên. Biên tập viên nhìn thấy nhãn "chờ duyệt" và tưởng rằng cần phải có cấp trên hoặc quản trị viên duyệt từ này thì mới xuất bản được. Nhưng thực chất chỉ cần gắn từ vào một chủ đề đủ điều kiện rồi Xuất bản chủ đề là từ tự động chuyển thành `PUBLISHED`.

---

## 4. Các tình huống Multi-Sense / Multi-Topic gây sai lệch nhận thức

### Kịch bản 1: Entry đa nghĩa (Multi-Sense) — Đã kiểm chứng với từ `light` trong DB

- **Thực tế cơ sở dữ liệu:**
  Từ `light` (ID: `cmve07kbk0000ssu1yic5g2av`) có 2 nét nghĩa:
  1. Sense 1: `ánh sáng` (A1, ID: `cmve07kbq...`)
  2. Sense 2: `nhẹ; không nặng` (B1, ID: `cmve07kby...`)
- **Tình huống kích hoạt:**
  Nếu Topic `Everyday light` (A1) được xuất bản, backend sẽ set `sense 1 = PUBLISHED` và `entry light = PUBLISHED`. Sense 2 (B1) không nằm trong topic này nên vẫn giữ `status = DRAFT`.
- **Hiển thị trên UI `/admin/content/entries`:**
  - Header thẻ: `light` hiển thị badge xanh nổi bật: **`PUBLISHED · Đã xuất bản`**.
  - Phần thân thẻ liệt kê:
    - *ánh sáng · A1 · ID: cmve07kbq...*
    - *nhẹ; không nặng · B1 · ID: cmve07kby...*
- **Hậu quả:** Biên tập viên nhìn thấy thẻ `light` màu xanh `PUBLISHED` và lầm tưởng rằng nét nghĩa `nhẹ; không nặng` cũng đã được xuất bản và học viên có thể học, trong khi nét nghĩa đó thực tế vẫn là `DRAFT` và chưa hề có trong bài học nào!
- **Phân loại lỗi:** **Thiếu sót thiết kế UX (UX Omission)** — Đưa trạng thái của đối tượng cha (Entry) đại diện cho toàn bộ các đối tượng con (Sense) mà không cung cấp trạng thái con.

### Kịch bản 2: Một Sense thuộc nhiều Topic khác trạng thái — Đã kiểm chứng với từ `accommodation` trong DB

- **Thực tế cơ sở dữ liệu `vocastep_dev`:**
  Từ `accommodation` (ID: `cmvfgoor0003lhgu1yh6fkh1x`), Sense `chỗ ở khi đi xa` (B1, ID: `cmvfgoora003nhgu19cpegg04`):
  - Thuộc Topic 1: `Describing materialss` (`cmve07kbz0004ssu1vtpx2t9p`) → **`topicStatus: PUBLISHED`**.
  - Thuộc Topic 2: `Travel and Accommodation` (`cmvfgooqs003jhgu1t3z1kjgn`) → **`topicStatus: DRAFT`**.
- **Hiển thị trên UI `/admin/content/entries`:**
  - `accommodation` mang nhãn **`PUBLISHED · Đã xuất bản`**.
- **Hậu quả:**
  - Biên tập viên đang phụ trách biên soạn Topic `Travel and Accommodation` (vẫn đang là bản nháp `DRAFT`) vào trang "Từ & nghĩa" thấy từ `accommodation` đã có nhãn `PUBLISHED` nên nhầm tưởng rằng chủ đề du lịch của mình đã được xuất bản ra ngoài.
  - Biên tập viên không có bất kỳ manh mối nào để biết từ này đang được xuất bản thông qua chủ đề nào (`Describing materialss`).
- **Phân loại lỗi:** **Khoảng trống thông tin liên kết (Information Gap / Lack of Source Visibility)**.

### Kịch bản 3: Chỉnh sửa Entry sau khi đã xuất bản (Entry Patch Side-Effect)

- **Cơ chế mã nguồn backend:**
  Khi Admin sửa headword hoặc gắn pronunciation audio cho từ qua API `PATCH /admin/vocabulary-entries/:id` ([admin.service.ts:506](file:///e:/Project/VocaStep/apps/api/src/admin/admin.service.ts#L506)):
  ```ts
  const result = await unit.updateEntry(id, {
    ...fields,
    status: 'DRAFT', // Luôn ép về DRAFT khi edit
  });
  ```
  Nhưng backend **KHÔNG hạ trạng thái của các Sense**!
- **Hậu quả trên UI:**
  - Trên trang danh sách `/admin/content/entries`, thẻ từ lập tức đổi sang màu vàng: **`DRAFT · Bản nháp / chờ duyệt`**.
  - Khi bấm vào "Biên tập từ & nghĩa": Header từ ghi `DRAFT`, nhưng bên dưới các nét nghĩa vẫn mang nhãn xanh `PUBLISHED`!
  - Trên giao diện học viên: Các bài học của Topic đã xuất bản trước đó vẫn chạy bình thường với các Sense đã xuất bản.
- **Phân loại lỗi:** **Bất đồng bộ trạng thái giữa Entry và Sense do thiết kế nghiệp vụ (Architectural State Asymmetry)**.

### Kịch bản 4: Topic bị Gỡ xuất bản (Unpublish Asymmetry)

- **Cơ chế mã nguồn backend:**
  Khi Admin gỡ xuất bản một Topic qua `POST /admin/topics/:id/unpublish` ([admin.service.ts:312-315](file:///e:/Project/VocaStep/apps/api/src/admin/admin.service.ts#L312-L315)):
  ```ts
  const result = await unit.updateTopic(id, {
    status: 'DRAFT',
    publishedAt: null,
  });
  ```
  Backend **hoàn toàn không revert trạng thái của Sense và Entry về `DRAFT`**!
- **Hậu quả:**
  - Giả sử một từ chỉ thuộc duy nhất một topic đó. Sau khi topic bị gỡ xuất bản, học viên không thể truy cập bài học nữa.
  - Tuy nhiên, trên trang "Từ & nghĩa" của Admin, từ đó và các nghĩa của nó vẫn vĩnh viễn mang nhãn **`PUBLISHED · Đã xuất bản`**!
  - Admin nhìn vào tưởng từ vẫn đang được học viên sử dụng, nhưng thực tế nó đã thành "từ mồ côi" không có chủ đề xuất bản nào.
- **Phân loại lỗi:** **Lỗi thiết kế vòng đời dữ liệu Backend (Data Lifecycle Bug)**.

---

## 5. Bằng chứng kiểm tra thực tế (Network / Database / DOM Evidence)

> **Tuân thủ quy tắc bảo mật & tính xác thực:** Không có thông tin người dùng (PII), không chứa token/cookie xác thực, sử dụng cơ sở dữ liệu cục bộ thực tế `vocastep_dev`.

### 5.1. Dữ liệu trích xuất từ cơ sở dữ liệu thực tế (`vocastep_dev` qua MariaDB port 3306)

**Lệnh kiểm tra:**
```sql
SELECT id, headword, status FROM VocabularyEntry WHERE headword IN ('accommodation', 'actor', 'ant', 'apple') ORDER BY headword ASC;
```
**Kết quả thực tế từ DB:**
```text
id                          headword        status
cmvfgoor0003lhgu1yh6fkh1x   accommodation   PUBLISHED
cmvizxlqo007rrcu1vvd80517   actor           DRAFT
cmvizxl4y005crcu111pw5idz   ant             DRAFT
cmvfgoodj0019hgu1thb4x133   apple           DRAFT
```

**Lệnh kiểm tra Sense và liên kết Topic tương ứng:**
```sql
SELECT tv.topicId, t.slug, t.title, t.status AS topicStatus, tv.vocabularySenseId, s.meaningVi, s.status AS senseStatus, e.headword, e.status AS entryStatus 
FROM TopicVocabulary tv 
JOIN Topic t ON tv.topicId = t.id 
JOIN VocabularySense s ON tv.vocabularySenseId = s.id 
JOIN VocabularyEntry e ON s.entryId = e.id 
WHERE e.headword IN ('accommodation', 'actor', 'ant', 'apple');
```
**Kết quả thực tế:**
```text
topicId                    slug                                title                     topicStatus  vocabularySenseId          meaningVi         senseStatus  headword       entryStatus
cmve07kbz0004ssu1vtpx2t9p  describing-materialss               Describing materialss     PUBLISHED    cmvfgoora003nhgu19cpegg04  chỗ ở khi đi xa   PUBLISHED    accommodation  PUBLISHED
cmvfgooqs003jhgu1t3z1kjgn  starter-v1-b1-travel-accommodation  Travel and Accommodation  DRAFT        cmvfgoora003nhgu19cpegg04  chỗ ở khi đi xa   PUBLISHED    accommodation  PUBLISHED
cmvfgooda0017hgu10p4wgdlm  starter-v1-a1-food-drinks           Food and Drinks           DRAFT        cmvfgoodt001bhgu13zq1cwdv  quả táo           DRAFT        apple          DRAFT
cmvizxjrj0003rcu11zao542c  tu-vung-co-ban                      Từ vựng cơ bản            DRAFT        cmvizxl4z005drcu1pco921n9  con kiến          DRAFT        ant            DRAFT
cmvizxjrj0003rcu11zao542c  tu-vung-co-ban                      Từ vựng cơ bản            DRAFT        cmvizxlqr007srcu1xlo3wlzj  diễn viên         DRAFT        actor          DRAFT
```

### 5.2. Mức độ bằng chứng (Evidence Classification)
- Mức độ xác minh: **`BROWSER_AND_DB_REAL`**.
- Xác nhận: Thẻ `accommodation` màu xanh `PUBLISHED` và 3 thẻ còn lại màu vàng `DRAFT` phản ánh 100% dữ liệu thực từ bảng `VocabularyEntry` của máy chủ, hoàn toàn không phải mock hay fallback test.

---

## 6. Tại sao Admin list trông PUBLISHED nhưng học viên chưa thể học?

Người dùng thắc mắc: *"Tại sao trên danh sách từ thấy từ đã PUBLISHED, nhưng vào học chủ đề thì hệ thống báo chưa sẵn sàng hoặc không học được?"*

### Sự khác biệt cốt lõi giữa "Trạng thái thực thể" và "Cổng sẵn sàng học tập (Readiness Gate)":

1. **Học viên không học theo từng Từ đơn lẻ:**
   - Trong kiến trúc VocaStep ([AGENTS.md](file:///e:/Project/VocaStep/AGENTS.md)), luồng học tập bắt buộc phải thông qua **Topic** (`LearningSession` yêu cầu `topicSlug`).
   - Một `VocabularyEntry` có status `PUBLISHED` không có nghĩa là nó đã có sẵn phiên học cho học viên.

2. **Cổng kiểm tra điều kiện xuất bản & học tập nghiêm ngặt ([publication.service.ts:147-260](file:///e:/Project/VocaStep/apps/api/src/admin/publication.service.ts#L147-L260)):**
   Một Topic chỉ có thể học được khi vượt qua tất cả các điều kiện sau:
   - Topic phải có `status === 'PUBLISHED'` và `publishedAt <= now()`.
   - Phải có **tối thiểu 5 nét nghĩa (senses) hợp lệ** (`minimumFiveSenses`). Nếu chủ đề mới có 3 từ, dù cả 3 từ đều ghi `PUBLISHED`, phiên học vẫn bị từ chối tạo (`NOT_ENOUGH_PLAYABLE_VOCABULARY`).
   - Cấp độ CEFR của từng nét nghĩa phải khớp với CEFR của Topic (`levelMismatch`).
   - Mỗi nét nghĩa bắt buộc phải gắn **Ảnh minh họa đã được Admin duyệt** (`imageMedia.status === 'APPROVED'`).
   - Từ vựng bắt buộc phải gắn **Audio phát âm đã được Admin duyệt** (`pronunciationAudio.status === 'APPROVED'`).
   - Không được chứa nội dung lưu trữ (`ARCHIVED`).

3. **Cảnh báo kiến trúc:**
   **Tuyệt đối không được gỡ bỏ các cổng kiểm tra readiness chỉ để làm cho trạng thái học tập "đồng bộ" với nhãn trên danh sách từ.** Nhãn `PUBLISHED` trên danh sách từ vựng chỉ là trạng thái quản trị nội dung của record từ, không phải là chứng chỉ sẵn sàng học tập.

---

## 7. Bảng tổng hợp vấn đề (Issue List P0 – P3) & Đề xuất phương án

> **LƯU Ý:** Đây là báo cáo AUDIT-ONLY. Các phương án dưới đây là đề xuất kiến trúc/giao diện, **KHÔNG TRIỂN KHAI** trong lượt này.

| Mức độ | Mã lỗi | Hiện trạng mã nguồn | Tác động | Phương án đề xuất xử lý |
| :---: | :---: | :--- | :--- | :--- |
| **P1** | `ISSUE-VOCAB-01` | [admin-studio.tsx:1603](file:///e:/Project/VocaStep/apps/web/src/features/admin/admin-studio.tsx#L1603): Chỉ render `<StatusBadge status={entry.status} />` ở góc thẻ, không hiển thị status của từng `sense`. | Gây hiểu nhầm nghiêm trọng trong các từ đa nghĩa (Kịch bản từ `light`). Người dùng tưởng toàn bộ các nghĩa đều đã xuất bản. | **Cải tiến UI thẻ danh sách:**<br/>- Hiển thị badge nhỏ (`compact`) cho từng dòng nghĩa trong `<ul>` (`<StatusBadge status={sense.status} compact />`).<br/>- Badge chính của Entry ở header nên đổi thành nhãn tổng hợp nếu có sự phân hóa (ví dụ: "Đã xuất bản 1/2 nghĩa"). |
| **P1** | `ISSUE-VOCAB-02` | [admin-controls.tsx:294](file:///e:/Project/VocaStep/apps/web/src/features/admin/admin-controls.tsx#L294): Gộp chung chuỗi `'DRAFT · Bản nháp / chờ duyệt'` cho tất cả các đối tượng. | Gây hiểu lầm về quy trình duyệt từ vựng. Người dùng đi tìm chỗ "duyệt từ" vốn không tồn tại. | **Tách biệt nhãn theo ngữ cảnh (Contextual Status Labels):**<br/>- Truyền prop `domain="content"` hoặc `domain="media"` vào `StatusBadge`.<br/>- Với `content` (Entry/Sense/Topic): `DRAFT` hiển thị `'DRAFT · Bản nháp'`.<br/>- Với `media`: `DRAFT` hiển thị `'DRAFT · Chờ duyệt'`. |
| **P2** | `ISSUE-VOCAB-03` | [admin.repository.ts:154](file:///e:/Project/VocaStep/apps/api/src/admin/admin.repository.ts#L154), [admin-types.ts:72](file:///e:/Project/VocaStep/apps/web/src/lib/admin-types.ts#L72): API không trả về danh sách Topic liên kết với Sense trong endpoint `/admin/vocabulary-entries`. | Admin hoàn toàn không biết Sense này đang thuộc Topic nào, Topic đó đã xuất bản hay chưa. | **Mở rộng DTO trả về thông tin Topic liên kết:**<br/>- Backend bổ sung relation `topics: { topic: { id, title, slug, status } }` vào query sense.<br/>- Frontend hiển thị các chip Topic bên cạnh từng nét nghĩa (ví dụ: tag `[Travel - DRAFT]`, `[Materials - PUBLISHED]`). |
| **P2** | `ISSUE-VOCAB-04` | [admin.service.ts:312](file:///e:/Project/VocaStep/apps/api/src/admin/admin.service.ts#L312): `unpublishTopic` chỉ hạ Topic về `DRAFT`, không xử lý trạng thái của Sense và Entry. | Tạo ra các từ và nghĩa mang mác `PUBLISHED` "ảo" dù không còn nằm trong bất kỳ chủ đề xuất bản nào. | **Bàn giao Codex Backend:** Đánh giá lại việc lưu cứng cờ `status` trên `VocabularyEntry`/`VocabularySense` hay nên chuyển thành thuộc tính suy diễn động (computed status) dựa trên liên kết Topic hiện hữu. |
| **P3** | `ISSUE-VOCAB-05` | [admin-studio.tsx:1502](file:///e:/Project/VocaStep/apps/web/src/features/admin/admin-studio.tsx#L1502): Query filter lưu bằng `useState` nội bộ trong `Entries()`. | Khi Admin bấm vào "Biên tập từ & nghĩa" rồi bấm "Về danh sách từ", bộ lọc và phân trang bị reset về trang 1 và mất điều kiện tìm kiếm. | **URL Query Sync:** Đồng bộ query state (`page`, `search`, `status`) vào Next.js `useSearchParams` để bảo toàn trạng thái khi back/forward. |

---

## 8. Bàn giao phối hợp Codex 07M-A (Backend Audit Alignment)

Để đồng bộ với phiên audit backend của Codex 07M-A, dưới đây là các điểm kỹ thuật cần đối chiếu giữa Frontend assumptions và Backend domain model:

### 8.1. Bảng đối chiếu Giả định Frontend vs Hiện trạng Backend thực tế

| Khía cạnh | Giả định thường thấy phía Frontend / Người dùng | Hiện trạng thực tế tại Backend / Database |
| :--- | :--- | :--- |
| **Quyền xuất bản từ** | Tưởng rằng có thể xuất bản riêng lẻ từng từ vựng hoặc nét nghĩa. | **Không có API xuất bản từ/nghĩa.** Chỉ có `publishTopic` mới cascade cập nhật `status: 'PUBLISHED'` cho các sense và entry liên quan. |
| **Quy trình kiểm duyệt** | Nhãn "chờ duyệt" khiến tưởng rằng có hàng đợi Review Queue cho từ vựng. | **Không có Review Queue cho Vocabulary.** Chỉ có MediaAsset mới có flow duyệt (`media-assets/:id/approve`). |
| **Tính độc lập của Entry** | Thẻ Entry thể hiện trạng thái độc lập của mục từ. | **Entry status hoàn toàn phụ thuộc vào Topic.** Khi Topic publish thì Entry publish; nhưng khi Topic unpublish thì Entry không đổi; khi sửa Entry thì Entry lại bị reset về DRAFT. |
| **Lọc danh sách** | Dropdown "Trạng thái từ" lọc các từ có nghĩa tương ứng. | **Dropdown chỉ lọc theo `VocabularyEntry.status`.** Không lọc được các Sense đang là DRAFT hay PUBLISHED nếu Entry có trạng thái khác. |

### 8.2. Các câu hỏi nghiệp vụ gửi sang Codex Backend (07M-A):
1. **Vai trò thực sự của `VocabularyEntry.status`:** Thuộc tính `status` trên `VocabularyEntry` có tác động trực tiếp nào đến việc học tập hay chỉ là một cờ quản trị dữ liệu? Nếu một Sense là `PUBLISHED` nhưng Entry bị reset về `DRAFT` (do vừa sửa headword/IPA), học viên có bị ảnh hưởng trong phiên học không?
2. **Quy tắc khi Unpublish Topic:** Backend có nên thực hiện kiểm tra: nếu một Sense/Entry không còn thuộc bất kỳ Topic `PUBLISHED` nào khác, thì tự động đưa Sense/Entry đó về lại `DRAFT` hay không?
3. **Mở rộng API DTO:** Codex có chấp thuận việc thêm trường `topics: Array<{ id: string; title: string; slug: string; status: TopicStatus }>` vào response của `GET /admin/vocabulary-entries` và `GET /admin/vocabulary-entries/:id` để Frontend có thể hiển thị chính xác nguồn xuất bản của từng nét nghĩa không?

---

## 9. Phán quyết cuối cùng (Audit Verdict)

# **`MISLEADING_LABEL` kèm `INCOMPLETE_ENTITY_SCOPING`**

### Lý do phán quyết:
1. **Về mặt kỹ thuật thuần túy:** Mã nguồn frontend hoạt động "đúng như code viết" — lấy `entry.status` truyền vào `<StatusBadge status={entry.status} />`, không có lỗi sập giao diện hay gán sai biến runtime.
2. **Về mặt trải nghiệm và ngữ nghĩa (UX & Semantics):**
   - **Gắn sai phạm vi thực thể (Wrong Entity Scoping):** Đặt badge trạng thái của **Từ** (`entry.status`) ở vị trí đại diện cho toàn bộ thẻ chứa nhiều **Nghĩa** (`senses`), khiến người dùng ngộ nhận rằng trạng thái đó đại diện cho các nét nghĩa bên dưới.
   - **Nhãn từ ngữ sai lệch (Misleading Label):** Nhãn `"DRAFT · Bản nháp / chờ duyệt"` sử dụng cụm từ "chờ duyệt" gây hiểu sai bản chất hệ thống vì không hề tồn tại quy trình kiểm duyệt cho Từ và Nghĩa.
   - **Thiếu minh bạch nguồn gốc (Source Opacity):** Không hiển thị thông tin Topic liên kết khiến biên tập viên không thể lý giải tại sao từ vựng lại ở trạng thái `PUBLISHED`.
