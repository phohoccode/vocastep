# Topic–Sense note validation — 04H-A Codex

Ngày audit: 2026-10-21 (Asia/Saigon). Phạm vi Codex: backend, backend tests và báo cáo này; frontend chỉ đọc, do Gemini phụ trách. Không commit/push/deploy.

## Contract đã xác minh — bàn giao sớm cho Gemini

- `POST /api/v1/admin/topics/:topicId/vocabulary`, `AdminController.attach`, `TopicVocabularyCreateDto`.
- Body bắt buộc `vocabularySenseId`: string khớp `^[A-Za-z0-9_-]{1,30}$`; `displayOrder`: integer 0..100000. Topic nằm trên route; không gửi `senseId`, `cefrLevel`, context, user/role hoặc field lạ.
- `note?: string`: có thể **bỏ field**, không nullable. `@ValidateIf(value !== undefined)` chỉ bỏ qua undefined; string được trim rồi `@IsString` / `@MaxLength(255)`. `""` và whitespace hợp lệ (sau trim là `""`), không truncate/coerce. `null`, object/array/number không hợp lệ. PATCH cùng quy tắc.
- Request tối thiểu: `{"vocabularySenseId":"sense-b1","displayOrder":0}`. Có ghi chú: `{"vocabularySenseId":"sense-b1","displayOrder":0,"note":"Ghi chú biên tập"}`.
- Success POST: HTTP201 `{success:true,message:"Request completed successfully",data:{topicId,vocabularySenseId,displayOrder,note}}`; DB note có thể null khi bỏ field. Đọc lại bằng `GET /api/v1/admin/topics/:id` (`data.vocabulary[]`). PATCH dùng sense ID làm `associationId`, HTTP200; bỏ note giữ giá trị, `""` xóa nội dung thành chuỗi rỗng, không gửi null.
- Error input: HTTP400 `{success:false,message:"Request validation failed",error:{code:"VALIDATION_ERROR",details:[{field:"note",codes:["maxLength","isString"],messages:["Exceeds the allowed length.","Must be a string."]}]},requestId}` cho null/sai kiểu. Chuỗi quá dài chỉ có `maxLength`.
- ADMIN hiện tại từ DB, auth enabled và trusted Origin bắt buộc; cross-site bị chặn. Topic phải DRAFT; CEFR sense phải bằng topic; archived entry/sense bị chặn; tối đa100 links; composite PK và unique order giữ nguyên; retry link trùng trả409, không idempotent201. Publication/media approval không tự động.
- Prisma `TopicVocabulary.note String? @db.VarChar(255)` là nullable storage/read model; điều này **không** cho phép null trong write DTO. Schema/migration/transaction: NOT APPLICABLE (không thay đổi).

## Bằng chứng payload / phân định nguyên nhân

Audit source ban đầu: [topic-sense-picker-modal.tsx:118](../apps/web/src/features/admin/topic-sense-picker-modal.tsx#L118) gọi `onAttachSense(senseId,nextOrder)` không có đối số note; [admin-studio.tsx:589](../apps/web/src/features/admin/admin-studio.tsx#L589) chuyển undefined thành null bằng `note: note || null`; [admin-api.ts:56](../apps/web/src/lib/admin-api.ts#L56) JSON.stringify giữ null. Không phải nested DTO hoặc exception trong service.

Route tại [admin.controller.ts:166](../apps/api/src/admin/admin.controller.ts#L166); DTO create/patch tại [admin.dto.ts:129](../apps/api/src/admin/admin.dto.ts#L129). Global pipe tại [configure-app.ts:20](../apps/api/src/config/configure-app.ts#L20) dùng transform/whitelist/forbid; mapping lỗi tại [validation.exception.ts](../apps/api/src/common/http/validation.exception.ts). HTTP tests khẳng định `AdminService.attach`/`patchAssociation` **không được gọi** khi note sai; guards vẫn chạy trước pipe, nhưng transaction/persistence/audit không bắt đầu.

Service giữ CEFR/DRAFT/duplicate tại [admin.service.ts:240](../apps/api/src/admin/admin.service.ts#L240), truyền `input.note` tới repository create tại [admin.repository.ts:73](../apps/api/src/admin/admin.repository.ts#L73). DB nullable255/composite PK/unique order tại [schema.prisma:388](../apps/api/prisma/schema.prisma#L388). Tài liệu hiện hữu [ADMIN_CONTENT_API.md — Input and lifecycle](./ADMIN_CONTENT_API.md#input-and-lifecycle) đã quy định optional text phải là string, null chỉ dành cho các media attachments: không có lý do đổi write contract theo DB nullability.

Đã chạy diagnostic Node AST: lấy đúng callback `onAttachSense` từ TSX hiện tại, transpile bằng TypeScript đã cài, thực thi cùng module `admin-api.ts` thật trong VM, chỉ thay `request` bằng collector (không gửi network/token thật). Output thực tế:

```json
{
  "url": "/admin/topics/topic-b1/vocabulary",
  "method": "POST",
  "body": { "vocabularySenseId": "sense-b1", "displayOrder": 0, "note": null }
}
```

Đây là payload serialize từ source hiện tại với IDs synthetic, **không phải** HAR/request lịch sử có requestId `23eb6536-2611-4809-a71d-5e2535b09339`. Browser DevTools chỉ có `about:blank`, không có request lịch sử để thu thập. Root cause của đường gọi hiện tại đã xác định là **frontend malformed request**. Không có bằng chứng backend defect; NO BACKEND CHANGE NEEDED đối với runtime DTO/service/repository. Giữ validator và contract.

Gemini cần bỏ `note` khi không có ghi chú (giữ field name và limit255), không dùng null để biểu thị absence; thêm frontend regression kiểm tra JSON body thật và trường hợp note hợp lệ, hiện field error và giữ selection khi lỗi. Không đổi semantics API độc lập.

## Git snapshot trước sửa

Branch `main`. Các file sau đã thay đổi trước task, được giữ nguyên; các đoạn có sẵn trong file backend dùng chung không bị ghi đè:

```text
 M apps/api/src/admin/admin.controller.ts
 M apps/api/src/admin/admin.dto.ts
 M apps/api/src/admin/admin.repository.ts
 M apps/api/src/admin/admin.service.ts
 M apps/api/test/admin.e2e-spec.ts
 M apps/api/test/run-db.ts
 M apps/api/test/support/admin-fixture.ts
 M apps/api/test/support/auth-app.ts
 M apps/web/src/features/admin/admin-controls.tsx
 M apps/web/src/features/admin/admin-studio.tsx
 M apps/web/src/features/admin/enrichment/enrichment-modal.tsx
 M apps/web/src/features/admin/media-upload.tsx
 M apps/web/src/lib/admin-api.ts
 M apps/web/test/admin-journey.spec.ts
 M apps/web/test/admin-workflows.spec.ts
 M apps/web/test/enrichment-journey.spec.ts
 M docs/ADMIN_CONTENT_API.md
?? apps/api/test/topic-editor.db-spec.ts
?? apps/web/src/features/admin/topic-cover-manager.tsx
?? apps/web/src/features/admin/topic-media-picker-modal.tsx
?? apps/web/src/features/admin/topic-sense-picker-modal.tsx
?? apps/web/test/topic-editor-journey.spec.ts
?? docs/TOPIC_EDITOR_UX_04F_A_CODEX_REPORT.md
?? docs/TOPIC_EDITOR_UX_04F_B_GEMINI_REPORT.md
?? docs/TOPIC_EDITOR_UX_BACKEND_CONTRACT.md
```

## Thay đổi riêng của 04H-A

| File                                        | Trước → sau và lý do                                                                                                                                                                                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api/test/admin.e2e-spec.ts`           | Giữ test picker đã có của04F; thêm stub attach/patch và **30 cases** qua controller/global pipe thật, service mocked: 22 POST/PATCH note cases +8 identity/order/context cases. Chứng minh lỗi xảy ra trước service, codes/messages an toàn và valid note trim đúng |
| `apps/api/test/topic-sense-note.db-spec.ts` | File mới, 2 native Node DB cases dùng AppModule/controller/guards/service/repository/Prisma thật: B1→B1, lưu/đọc qua HTTP và DB, POST/PATCH sai note không mutation/audit, uniqueness/auth/CEFR/membership/DRAFT/publication guards                                 |
| `apps/api/test/run-db.ts`                   | Giữ import `topic-editor.db-spec` có sẵn; chỉ thêm import suite note mới vào runner chuẩn                                                                                                                                                                           |
| Báo cáo này                                 | Contract sớm cho Gemini, payload tái hiện, matrix, execution evidence và giới hạn xác minh                                                                                                                                                                          |

**NO BACKEND CHANGE NEEDED** với runtime. Không sửa controller/DTO/service/repository/frontend/schema/migration/dependencies/config/env. Những thay đổi backend runtime và frontend xuất hiện trong `git diff` đã tồn tại trước04H, không thuộc task này. Không cần migration/transaction change: **NOT APPLICABLE**.

## Test matrix — expected → actual

Các payload POST dưới đây đều bổ sung `vocabularySenseId` có thật thuộc B1 và `displayOrder` hợp lệ/free (offline dùng synthetic IDs); PATCH dùng association hiện có. Note được đánh giá sau trim.

| Request / tình huống                                                                       | Expected                                                      | Actual                                                                                                                                | Trạng thái               |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `{"vocabularySenseId":"sense-b1","displayOrder":0}`                                        | POST201, lưu note null do DB default, topic/sense/entry DRAFT | HTTP201; direct Prisma read và GET topic đúng link/note/order                                                                         | PASS HTTP mock + real DB |
| `note:""`                                                                                  | POST201, giữ empty string                                     | 201, DB/GET `""`                                                                                                                      | PASS                     |
| `note:"   "`                                                                               | Trim thành `""`, hợp lệ                                       | 201, DB/GET `""`                                                                                                                      | PASS                     |
| `note:"  Ghi chú biên tập  "`                                                              | Trim, lưu/trả `Ghi chú biên tập`                              | 201, đúng ở response/Prisma/GET                                                                                                       | PASS                     |
| `note:"x" ×255`                                                                            | Hợp lệ, không truncate                                        | 201, 255 ký tự được giữ                                                                                                               | PASS                     |
| `note:null`                                                                                | 400 note: maxLength+isString                                  | 400, exact codes/messages giống lỗi báo cáo; service không gọi, DB/audit không đổi                                                    | PASS                     |
| `note:{}`, `note:["text"]`, `note:42`, `note:false`                                        | 400 note: maxLength+isString                                  | 400, cùng cặp codes; không gọi service hoặc mutation/audit                                                                            | PASS                     |
| `note:"x" ×256`                                                                            | 400 note: maxLength                                           | 400 **chỉ** maxLength, không có isString; không500                                                                                    | PASS                     |
| PATCH với toàn bộ các biến thể note trên                                                   | 200 valid /400 invalid như POST; bỏ field giữ note            | Offline exact forwarding/codes; real DB PATCH string lưu, reorder bỏ note giữ note, GET đọc lại, `""` xóa nội dung; invalid không ghi | PASS                     |
| Thiếu vocabularySenseId/order, dùng senseId, order string/âm/>100000, gửi cefrLevel/userId | 400 trước service                                             | 400, service không gọi                                                                                                                | PASS HTTP offline        |
| Duplicate cùng sense; order trùng                                                          | 409, không thêm link                                          | 409, original link/note/order giữ nguyên                                                                                              | PASS real DB             |
| Concurrent retry cùng sense                                                                | Một201, một409; đúng1 link                                    | Existing04F real DB regression PASS                                                                                                   | PASS                     |
| SenseA1 → TopicB1                                                                          | 400 levelMismatch                                             | 400, không link                                                                                                                       | PASS real DB             |
| Anonymous / STUDENT / TEACHER (kể cả JWT role forged)                                      | 401/403/403                                                   | 401/403/403                                                                                                                           | PASS                     |
| Auth disabled, untrusted/missing Origin, cross-site Fetch Metadata                         | 503/403 tương ứng                                             | Existing admin HTTP tests PASS                                                                                                        | PASS                     |
| PATCH link qua topic khác                                                                  | 404                                                           | 404, link gốc nguyên vẹn                                                                                                              | PASS real DB             |
| Archived topic / archived content / capacity100                                            | 409 draftRequired /400 archivedContent /400 maximumSenses     | New04H + existing04F suites PASS                                                                                                      | PASS real DB             |
| Publish thiếu approved media sau khi link                                                  | 400, giữ DRAFT                                                | 400 VALIDATION_ERROR; topic DRAFT, không tự promote/approve                                                                           | PASS real DB             |
| Migration / transaction change                                                             | Không cần                                                     | Không thay đổi                                                                                                                        | NOT APPLICABLE           |
| Browser end-to-end sau frontend fix                                                        | Cần Gemini sửa và chạy thật                                   | Frontend không sửa trong task; không có browser session đang mở                                                                       | NOT RUN                  |

`null`/object/array/number/boolean đều có thể tạo đồng thời `isString` + `maxLength`; response ban đầu **một mình** không phân biệt các loại này. Payload source thực thi mới xác định trường hợp hiện tại là `null`; chuỗi quá dài không giải thích được cả hai codes.

## Lệnh và output thực tế

Đã xác minh an toàn schema test có sẵn `127.0.0.1:3306/vocastep_learning_engine_test_f04a38c912b7`, MariaDB10.4.32, 11 migration checksums khớp và application tables empty bằng runner hiện hữu `pnpm db:status:learning-test`, exit0. Chỉ dùng isolated target với exact confirmation guards; không truy vấn DB dev/production, không reset/drop/migrate.

Commands DB đều có process-only exact confirmations:

```powershell
$env:VOCASTEP_LEARNING_TEST_DATABASE='vocastep_learning_engine_test_f04a38c912b7'
$env:VOCASTEP_LEARNING_TEST_CONFIRMED=$env:VOCASTEP_LEARNING_TEST_DATABASE
pnpm db:status:learning-test
pnpm db:test:learning-test
```

Offline HTTP command dùng cấu hình test riêng, không thay `.env` hoặc gateway đang chạy:

```powershell
$env:NODE_ENV='test'
$env:MEDIA_STORAGE_PROVIDER='disabled'
pnpm --filter @vocastep/api test:e2e --testPathPatterns=admin.e2e-spec
```

| Lệnh/check đã chạy                                                                                                                                 | Output / kết quả thật                                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node --version`; `pnpm --version`                                                                                                                 | v22.13.1;10.34.5                                                                                                                                                                                                                                                                             |
| Diagnostic Node AST + TypeScript + VM, source callback/admin-api thật, request collector                                                           | POST `/admin/topics/topic-b1/vocabulary`, JSON body có `note:null`; không network                                                                                                                                                                                                            |
| `pnpm db:status:learning-test`                                                                                                                     | exit0; verified isolated127.0.0.1:3306/MariaDB10.4.32; all11 migration checksums complete, application tables empty                                                                                                                                                                          |
| `pnpm db:test:learning-test`                                                                                                                       | exit0; `# tests 80`, `# suites 16`, `# pass 80`, `# fail 0`, `# duration_ms 38672.7316`; `PASS: all fixture rows removed; migration checksums/history intact.` Bao gồm 2 tests04H mới và 3 tests04F, full suite không gọi dictionary provider thật (upstream intercepted), storage dùng fake |
| HTTP admin command có test env ở trên                                                                                                              | exit0; `Test Suites: 1 passed, 1 total`; `Tests: 184 passed, 184 total`;3.622s                                                                                                                                                                                                               |
| `pnpm --filter @vocastep/api typecheck`                                                                                                            | PASS exit0 sau sửa test matcher                                                                                                                                                                                                                                                              |
| `pnpm --filter @vocastep/api lint`                                                                                                                 | PASS exit0, max-warnings=0 sau sửa matcher và format                                                                                                                                                                                                                                         |
| `pnpm exec prettier --check apps/api/test/admin.e2e-spec.ts apps/api/test/topic-sense-note.db-spec.ts apps/api/test/run-db.ts`; `git diff --check` | PASS exit0; `All matched files use Prettier code style!`; diff không có whitespace errors. `docs/` được `.prettierignore` loại theo convention, report được format/check riêng với `--ignore-path .gitignore`                                                                                |
| Browser test / real production API/DB / external dictionary                                                                                        | NOT RUN; không thuộc quyền ghi frontend hoặc phạm vi task                                                                                                                                                                                                                                    |

Lượt HTTP đầu tiên FAIL ở bootstrap vì API `.env` có development HTTP media gateway trong khi Jest chạy NODE_ENV=test; chưa đi tới validation/service. Rerun với `MEDIA_STORAGE_PROVIDER=disabled` theo workflow test có sẵn PASS, không nới validator hoặc đổi `.env`. Lượt typecheck/lint đầu bắt matcher `toHaveBeenCalledExactlyOnceWith` không có trong typings Jest hiện tại; đã thay bằng `toHaveBeenCalledTimes(1)` + `toHaveBeenCalledWith(...)`, typecheck/HTTP rerun PASS. Lượt lint kế tiếp bắt indentation của hai dòng matcher vừa sửa; đã chạy Prettier trước lượt lint cuối. Expected503 trong test auth-disabled sinh safe log của exception filter; không phải test failure.

## Kết luận

**PARTIALLY FIXED** ở mức lỗi sản phẩm: chẩn đoán và regression backend hoàn tất, backend thực hiện đúng contract; frontend callback vẫn cần Gemini bỏ `note:null` khi không có ghi chú. Không tuyên bố hành trình browser end-to-end thành công. Sau frontend fix, cần xác minh thao tác “Thêm vào chủ đề” gửi body không note, nhận201, đọc lại đúng link/order và giữ DRAFT. Không có blocker backend/schema hoặc contract change cần thống nhất; phần còn lại thuộc frontend04H-B.
