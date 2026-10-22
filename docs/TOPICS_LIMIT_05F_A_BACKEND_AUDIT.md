# Prompt 05F-A — Audit backend topics limit

Ngày kiểm tra: 2026-10-22 (Asia/Saigon). Repo `E:/Project/VocaStep`, branch `main`, HEAD ban đầu `d98c7b230ccc98cd18e7e52f68d09c35e164528e`. `git status --short` và `git diff --stat` ban đầu trống. Đã đọc repository instructions, README, UI design/resources, backend/API, Admin content và hướng dẫn DB local; đối chiếu source/manifests trước khi sửa. Không sửa frontend, runtime config/secrets, Prisma schema/migration; không commit/push/deploy.

## 1. Root cause và quyết định

**BACKEND_CONTRACT_CORRECT_FRONTEND_CHANGE_NEEDED.** Không có inconsistency backend cần đổi contract. Giữ page size tối đa **50**: DTO, OpenAPI, service, repository và tài liệu `ADMIN_CONTENT_API.md` cùng một contract. Backend đã có đầy đủ metadata để lấy các trang tiếp theo. Không có bằng chứng hiệu năng để nâng max lên 100; lỗi không cần thay đổi giới hạn để giải quyết.

Caller gây lỗi tại `apps/web/src/features/admin/enrichment/enrichment-modal.tsx:230` gọi `adminApi.topics(token, { limit: 100 })`. Theo source tại HEAD ban đầu, đây là query tới **GET `/api/v1/admin/topics?limit=100`**, không phải danh sách catalogue public. Khi auth hợp lệ, lỗi xảy ra ở global DTO validation **trước controller/service/Prisma**:

| Bước                   | Source và bằng chứng                                                                                                                                                                                                                                                                                              |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI → API client        | `enrichment-modal.tsx:230` → `apps/web/src/lib/admin-api.ts:67`; hàm `list` dòng 28 tạo `URLSearchParams` và path `/admin/topics?...`, không clamp limit                                                                                                                                                          |
| Fetch / rewrite        | `apps/web/src/lib/api-client.ts:99,197`: ghép `NEXT_PUBLIC_API_BASE_URL` (default `http://localhost:3001/api/v1`) với path, gửi bearer. Nếu dùng URL cùng origin thì `apps/web/next.config.ts:32` rewrite `/api/v1/:path*` tới backend, không đổi params                                                          |
| Route / prefix / quyền | `apps/api/src/config/configure-app.ts:9`; `apps/api/src/admin/admin.controller.ts:70,74,79`: `api/v1` + `admin` + GET `topics`, AuthEnabled → AccessToken → Admin → Origin guards                                                                                                                                 |
| DTO và parser          | `apps/api/src/admin/admin.dto.ts:43`: `AdminTopicQueryDto extends PaginationDto`. `apps/api/src/content/content.dto.ts:15,18,30`: chỉ chuỗi toàn chữ số được chuyển thành Number; `@IsInt`, `@Min(1)`, **`@Max(50)`** trên limit                                                                                  |
| Lỗi 400                | `apps/api/src/config/configure-app.ts:19,25`: ValidationPipe transform/whitelist/forbid + `validationException`. `apps/api/src/common/http/validation.exception.ts:17,21,27`: map `max` thành `Exceeds the allowed maximum.` và BadRequestException. `api-exception.filter.ts:38,45`: envelope `VALIDATION_ERROR` |
| Service → DB           | `apps/api/src/admin/admin.service.ts:147`: tạo filter, skip `(page-1)*limit`, take `limit`. `apps/api/src/admin/admin.repository.ts:160,166`: bounded `findMany` + `count` với cùng where trong transaction; sort `displayOrder ASC, title ASC, id ASC`                                                           |
| Success                | `admin.service.ts:53`: `ResponsePayload` chứa `page,limit,total,totalPages`; `common/http/success.interceptor.ts:17` tạo success envelope                                                                                                                                                                         |

Regression HTTP xác nhận chính xác `limit=100` trả:

```json
{
  "success": false,
  "message": "Request validation failed",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": [
      {
        "field": "limit",
        "codes": ["max"],
        "messages": ["Exceeds the allowed maximum."]
      }
    ]
  },
  "requestId": "admin-http"
}
```

Không phải custom service error, Google/provider configuration error hay DB error. Các test invalid xác nhận `AdminService.listTopics` không được gọi.

## 2. Contract đã xác minh / handoff cho Gemini 05F-B

| Mục                | Contract                                                                                                                                                                                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Endpoint           | GET `/api/v1/admin/topics`                                                                                                                                                                                                                                                |
| Auth               | Bearer access token của user ACTIVE có role ADMIN đọc lại từ DB; không tin role trong JWT/client. Không có owner filter: Admin xem tập editorial chung                                                                                                                    |
| `page`             | Integer dạng chuỗi chữ số, **min/default/max = 1/1/100000**                                                                                                                                                                                                               |
| `limit`            | Integer dạng chuỗi chữ số, **min/default/max = 1/20/50**                                                                                                                                                                                                                  |
| `status`           | Optional `DRAFT`, `PUBLISHED`, `ARCHIVED`. Omit = cả ba; không tự loại archived/published                                                                                                                                                                                 |
| `level`            | Optional `PRE_A1`, `A1`, `A2`, `B1`, `B2`, `C1`, `C2`; tên query là `level`, field kết quả là `cefrLevel`                                                                                                                                                                 |
| `search`           | Optional string, trim, max 100 ký tự; literal substring trên **title OR description**, `%`, `_`, backslash được escape; matching theo collation DB. Empty/omit = không filter search                                                                                      |
| Filters            | Kết hợp status AND level AND (title OR description). Áp dụng phía server trước skip/take và cho cả count; không search cục bộ trên một trang                                                                                                                              |
| Sorting            | Cố định `displayOrder ASC, title ASC, id ASC`; ID là tiebreaker. Không có query sort/order                                                                                                                                                                                |
| Pagination         | Offset: skip `(page-1)*limit`, take `limit`; không nhận `offset` hoặc `cursor`. `total` = tổng sau filter; `totalPages=ceil(total/limit)`; **không có `hasNext`**                                                                                                         |
| Empty / vượt trang | 200, `data:[]`; total=0 ⇒ totalPages=0. Page quá totalPages vẫn giữ page yêu cầu và metadata tổng thật                                                                                                                                                                    |
| Error              | 400 `VALIDATION_ERROR` + field details; 401 `UNAUTHORIZED` cho thiếu/sai/hết hạn token hoặc user không ACTIVE; 403 `FORBIDDEN` cho STUDENT/TEACHER; auth feature disabled/missing DB dependency có thể 503 `SERVICE_UNAVAILABLE`; unexpected failure 500 envelope an toàn |

GET không yêu cầu Origin write assertion. Unknown keys bị reject. Repeated `limit`/`page` được Express parser hiện tại chuyển thành array và bị `isInt` reject (400); không dùng first/last-wins. Chuỗi âm/decimal/non-numeric/empty không được integer transformer chuyển kiểu, nên có `isInt` và có thể thêm min/max. `0` chuyển thành số rồi bị `min`. Không buộc client dựa vào chỉ một code cho input sai kiểu.

Ví dụ hợp lệ:

```http
GET /api/v1/admin/topics?page=1&limit=50
GET /api/v1/admin/topics?page=2&limit=50
GET /api/v1/admin/topics?status=DRAFT&level=A1&search=travel&page=1&limit=20
Authorization: Bearer <access-token-in-memory>
```

Schema response list:

```ts
{
  success: true;
  message: string;
  data: Array<{
    id: string;
    slug: string;
    title: string;
    description: string | null;
    cefrLevel: 'PRE_A1' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
    status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
    displayOrder: number;
    publishedAt: string | null;
    coverMediaId: string | null;
    createdAt: string;
    updatedAt: string;
    vocabularyCount: number;
  }>;
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  }
}
```

Picker cần toàn bộ danh sách phải gửi limit <= 50 và lấy tiếp page+1 trong khi `meta.page < meta.totalPages`, giữ nguyên filters; không chỉ thay 100 thành 50 rồi bỏ các trang sau. Có thể dùng UI search/pagination phía server thay vì tải hết. Giữ loading/error/retry/cancel và không báo thành công nếu một trang fail. `vocabularyCount` là số association, không phải publication readiness.

Enrichment đọc độc lập Topic vẫn hợp lệ: không chọn Topic vẫn lookup/compare transient theo entry/sense; danh sách Topic lỗi không được chặn lookup. Topic chỉ bắt buộc cho workflow durable proposal/apply hiện hữu và thao tác link. Xem `ENRICHMENT_TOPIC_DECOUPLING_BACKEND_05C_A_REPORT.md`; không đổi DTO/service lookup trong 05F-A.

Sort ổn định đã được kiểm tra khi tập dữ liệu không đổi, kể cả nhiều record trùng displayOrder/title. Offset pagination giữa nhiều HTTP request không cung cấp snapshot khi đồng thời có insert/delete/reorder; client cần deduplicate ID/reload khi refresh, không được suy diễn cursor/snapshot guarantee.

## 3. Inventory caller (frontend chỉ đọc)

Inventory dưới đây ghi source tại HEAD ban đầu; tìm toàn bộ `adminApi.topics` và `/admin/topics` trong `apps/web/src`:

| Caller                                                      | Params                                                        | Kết luận / việc frontend cần làm                                                                                                                        |
| ----------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Content Studio `admin-studio.tsx:165`                       | search/level/status/page, limit=20                            | Hợp lệ; có Pagination chuyển page. Empty filter được client bỏ khỏi URL                                                                                 |
| Dictionary Enrichment `enrichment/enrichment-modal.tsx:230` | limit=100, page omit                                          | **Không hợp lệ**; đây là nguyên nhân. Hiện catch nuốt lỗi, chỉ set topics từ một response. Cần error/retry và pagination đầy đủ                         |
| Bulk Import `bulk-import/use-bulk-import-studio.ts:184`     | status=DRAFT, limit=50, page omit                             | Query hợp lệ nhưng picker chỉ nhận trang 1, thiếu draft topic nếu >50; Gemini cần xử lý phân trang đầy đủ                                               |
| Topic picker trong Enrichment                               | Dùng state `topics` từ caller trên                            | Cùng lỗi 100/cùng nguy cơ thiếu trang; không tự lọc status tùy tiện. Tách eligibility cho từng action theo workflow                                     |
| `topic-sense-picker-modal.tsx:121`                          | `adminApi.entries` search/page/limit=10; nhận Topic qua props | Không gọi list topics. Đừng nhầm với route `/topics/:topicId/sense-options`, route này cũng kế thừa pagination nhưng đang chọn sense trong topic cụ thể |
| Public learner `api-client.ts:344`                          | GET `/topics`, level/page/limit=12/search                     | Endpoint khác, chỉ catalogue PUBLISHED theo public readiness, không dùng thay editorial topic picker. Chung PaginationDto max=50                        |

Trong lúc chạy kiểm thử, worktree xuất hiện thay đổi frontend từ công việc song song (`apps/web/src/lib/admin-api.ts`, `apps/web/src/features/teacher/assignments/teacher-assignments-page.tsx`); Codex giữ nguyên. Bản helper `allTopics` quan sát lúc 17:15 đang giới hạn `maxPages=10` với `Math.min(totalPages,maxPages)`, có thể âm thầm thiếu topic sau 500 bản ghi. Handoff: cần tải tiếp hoặc UI báo rõ còn dữ liệu/cho chuyển trang; không coi capped response là toàn bộ danh sách. Thay đổi clamp limit trong client chỉ giải quyết query vượt max, không tự giải quyết completeness. Đây là quan sát giữa lúc frontend đang sửa, không phải kết luận về bản frontend cuối hay kiểm chứng browser.

## 4. Thay đổi và tương thích

- `apps/api/test/admin.e2e-spec.ts`: regression default/min/max/page bounds, max+1/100, malformed/repeated/unsupported params, exact error envelope, không gọi service khi invalid, expired ADMIN token và OpenAPI min/default/max.
- `apps/api/test/topics-pagination.db-spec.ts`: fixture riêng 0/1/50/51 topics; Nest HTTP → service → Prisma → DB thật; full metadata, stable tie order/no omissions/duplicates, default20, ngoài trang, đủ status và filters/search trên toàn tập. Fixture states được tạo trực tiếp trong DB test để kiểm tra list, không giả vờ đã vượt publication gate.
- `apps/api/test/run-db.ts`: đăng ký regression DB vào runner hiện có.
- File report này: contract và handoff.

Không sửa runtime backend vì audit không chứng minh bug ở backend. Không đổi response, max limit, quyền, lookup semantics, dependencies hoặc env example (không có config contract mới). Không thay schema/migration. Backward compatibility giữ nguyên.

## 5. Kiểm thử và an toàn DB

Các lệnh dưới chạy từ `apps/api` trừ nhóm `pnpm db:*` chạy từ root. Test HTTP/unit dùng process-only `MEDIA_STORAGE_PROVIDER=disabled`, `MEDIA_ENRICHMENT_ENABLED=false` để tránh nạp live storage từ private `.env`; fixture tự cấp config/auth in-memory. Không sửa `.env`, không gọi provider thật, không in token/credentials.

| Trạng thái                                     | Command / evidence                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PASS                                           | `pnpm exec jest --config ./test/jest-e2e.json --runInBand --runTestsByPath test/admin.e2e-spec.ts test/enrichment.e2e-spec.ts` → **2 suites, 319 tests passed**                                                                                                                                       |
| PASS                                           | Rerun sau sửa typing: `pnpm exec jest --config ./test/jest-e2e.json --runInBand --runTestsByPath test/admin.e2e-spec.ts` → **1 suite, 297 tests passed** (lặp lại, không cộng vào 319)                                                                                                                |
| PASS                                           | `pnpm exec jest --runInBand --runTestsByPath src/admin/publication.service.spec.ts src/common/http/validation.exception.spec.ts` → **2 suites, 36 tests passed**                                                                                                                                      |
| PASS                                           | `pnpm exec tsc --noEmit --project tsconfig.db.json` → exit 0, bao gồm DB test mới                                                                                                                                                                                                                     |
| PASS                                           | Guarded `pnpm db:learning-test:create`, `pnpm db:migrate:learning-test` với exact confirmation `vocastep_learning_engine_test_05fa22bb0011` → identity 127.0.0.1:3306, MariaDB 10.4.32; target mới chưa tồn tại; **12 migrations hiện hữu** deploy, checksum/history hợp lệ, application tables empty |
| PASS                                           | `pnpm db:test:learning-test` trên target mới → **103 tests, 103 pass, 0 fail/skipped**, khoảng 60.5s; có regression 05F-A và suite topicless lookup. Runner xác minh cuối: **all fixture rows removed; migration checksums/history intact**                                                           |
| PASS                                           | `pnpm --filter @vocastep/api lint` → exit 0 sau sửa typing test; `pnpm --filter @vocastep/api typecheck` → exit 0; `pnpm --filter @vocastep/api build` → exit 0 (Prisma 7.10.1 generate + Nest build)                                                                                                 |
| PASS                                           | Format check cho đúng bốn file thay đổi và `git diff --check` (kết quả chốt cùng report)                                                                                                                                                                                                              |
| FAIL (attempt ban đầu, đã khắc phục cách chạy) | Jest chạy trực tiếp khi private `.env` đang bật live R2: startup validation từ chối HTTP localhost media gateway trong NODE_ENV=test, trước khi assertions chạy. Rerun với process-only storage disabled đạt 319 PASS; không thay app config để ép pass                                               |
| FAIL (attempt ban đầu, đã sửa)                 | Lint phát hiện 5 unsafe assignment/member access từ Jest asymmetric matcher/Supertest body trong test mới. Đổi sang `ErrorResponse` và assertion có kiểu; rerun lint, HTTP và tsc đạt PASS                                                                                                            |
| BLOCKED (target mặc định, không sửa)           | `pnpm db:status:learning-test` trên `vocastep_learning_engine_test`: identity probe thành công nhưng schema/history/empty gate từ chối. Không bypass gate/reset/drop/update dữ liệu. Dùng target mới ở trên                                                                                           |
| NOT RUN                                        | Browser/frontend UX và Gemini 05F-B; Codex không claim đã fix UX                                                                                                                                                                                                                                      |
| NOT RUN                                        | Oracle MySQL 8.4 / production DB. DB thật trong audit là MariaDB local riêng; không suy diễn cross-engine hoặc production PASS                                                                                                                                                                        |

Các case HTTP: thiếu limit, limit1/50 (PASS200), limit51/100/0/-1/nope/1.5/empty/repeated (PASS400 safe field envelope, không500); page1/2/100000 hợp lệ, page0/-1/nope/1.5/100001/repeated và cursor/offset không hợp lệ; anonymous401, STUDENT/TEACHER403 dù JWT claim ADMIN, inactive identity và expired401. OpenAPI kiểm tra cùng min/default/max với DTO. DB kiểm tra bounded 50+1 cùng count, không query không giới hạn; repository source dùng take từ DTO. Không có benchmark chứng minh nên tăng limit, nên giữ nguyên bảo vệ hiện hữu.

## 6. Kết luận tích hợp và phần còn lại

Backend contract đã xác minh đúng bằng source, OpenAPI, HTTP assertions và DB thật riêng. Có thể kiểm thử tích hợp frontend với backend bằng page size <=50 và metadata như trên; không còn blocker backend cho contract list topics. Phía frontend đang được sửa song song và vẫn cần kiểm chứng request thực tế, đầy đủ trang, loading/error/retry và lookup không chọn Topic. Không tuyên bố đã fix UX. Oracle MySQL 8.4/browser chưa chạy; DB test mặc định bị guard từ chối đã được tránh bằng target mới, không bị sửa. Không có quyền/token test thật nào được thêm vào runtime và không có synthetic runtime data.
