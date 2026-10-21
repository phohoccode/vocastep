# Bulk Import Studio — logic refactor04K, UI FREEZE

Ngày thực hiện: 2026-10-21 (Asia/Saigon). **Hoàn tất refactor trong phạm vi bulk import; JSX/UI giữ nguyên.** 161 core tests và16 browser tests PASS;23 cặp PNG +23 DOM/form/focus snapshots khớp byte-for-byte với bản gốc Git. Build/typecheck/scoped lint/formatter PASS. Lint toàn web vẫn FAIL ở `topic-create-modal.tsx` với đúng3 lỗi/1 warning đã có trước refactor, không tự sửa ngoài scope.

## 1. Repository snapshot và phạm vi

Branch `main`, HEAD `6a6d4a5`; `git status --short`/`git diff --stat` rỗng lúc bắt đầu. File thực tế là `apps/web/src/features/admin/bulk-import/bulk-import-studio.tsx`, không nằm trực tiếp dưới admin/. Consumer: `apps/web/src/features/admin/admin-studio.tsx` import `BulkImportStudio`, dispatch route `/admin/content/bulk-import`. Public export/props không đổi; vẫn là `export function BulkImportStudio()` không props.

Đã đọc AGENTS.md, README, apps/web/AGENTS.md, manifests/scripts, docs/UI_DESIGN_SYSTEM.md, UI_RESOURCES.md, FRONTEND.md và BULK_IMPORT_API.md; local Next16.4.2 guide `apps/web/node_modules/next/dist/docs/01-app/03-api-reference/01-directives/use-client.md`. Giữ client boundary và conventions hiện có; không thêm component library/package.

Các module audit: studio, `bulk-import/types.ts`, `mock-data.ts`, `lib/admin-import-api.ts`, `admin-import-contracts.ts`, shared API client/auth session, admin error/slug helpers; existing bulk core/journey tests, browser-test/fixtures, Playwright config/run-browser, real-E2E script (chỉ đọc, không chạy DB).

Trong khi làm việc, ba file ngoài scope bị thay đổi song song: `apps/web/src/features/admin/admin-controls.tsx` (license label), `admin-media-picker-modal.tsx` (classes), `media-upload.tsx` (license label). **Codex không sửa/format/restore các file đó.** Những diff UI này không thuộc04K; kết luận UI freeze áp dụng cho Bulk Import Studio. Source JSX và screenshot/DOM của bulk được đối chiếu độc lập như phía dưới.

## 2. Trước refactor: trách nhiệm, phụ thuộc và rủi ro thực tế

Studio ban đầu2.376 dòng (đếm bằng `split('\n').length`, gồm trailing empty line),92.081 bytes; riêng function BulkImportStudio2.233 dòng. Khoảng869 dòng state/handlers nằm trước render; return/render+AdminErrorDisplay1.387 dòng. Component gọi trực tiếp auth, topics client và import client, đồng thời giữ payload parsing, decision mapping, per-page assembly, commit/retry/reconciliation và presentation.

| Nhóm state / việc làm | Thực tế baseline                                                                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| UI/input              | activeStep1..4; CSV/JSON, target type/topic, title/slug/CEFR/description, provider/attribution, source text/file metadata, confirmation modal/checkboxes; file input ref |
| Import domain         | previewData, stagedRows, rowDecisions keyed rowNumber, batchId/createdBatch/batchView/actionResult                                                                       |
| Computed              | activeRows prefers stagedRows; status/diagnostic filters; pagination50; stats tính trên **mọi dòng**; server row-ID decisions; result ledger                             |
| Requests/events       | Topic selection fetch, FileReader/sample/title handlers, preview, staging create/read all pages, commit, retry row, refresh, reconcile/replay/reset                      |
| Pending/recovery      | Private module singleton `modulePendingOp`; UUID+canonical payload trước create/commit/retry ở các callsites hiện có; isSubmittingRef chống commit/retry double-submit   |
| Effects/cancellation  | Không useEffect hoặc polling tự động trong studio; FileReader không có abort mới; refresh/reconcile là thao tác chủ động. Không thêm effect/timer/cancellation khác      |

Vấn đề cụ thể:5 bản sao vòng lặp GET rows page1→N trong staging, commit preflight, results expansion, reconciliation và refresh;3 bản sao projection persisted row→action row; các pure transforms phải test thông qua component rất lớn. JSX và network/state nằm cùng scope khiến review thay đổi logic dễ đụng UI. Không dùng các nghi ngờ stale closure/race làm lý do âm thầm sửa behavior.

Kế hoạch đã trình bày trước sửa: tách helpers trước, rồi một controller hook + shared page loader; giữ nguyên JSX; baseline và kiểm tra core/browser/screenshot trước–sau; không hỏi xác nhận vì vẫn thuộc scope.

## 3. Thiết kế sau refactor

```text
BulkImportStudio (original JSX + inline UI callbacks)
  └─ useBulkImportStudio (same state order/defaults/handlers/pending lifetime)
       ├─ import-logic (payload/decisions/filter/stats/ledger/constants)
       ├─ import-rows (one sequential page1→N read)
       │    └─ existing adminImportApi.rows → existing request/auth
       ├─ existing adminApi/topics, adminImportApi preview/create/get/commit/retry
       └─ existing useAuth/session + slug/template helpers
```

- `import-logic.ts`: source payload/JSON shape parsing, byte formatting/constants, initialize decisions without overwriting earlier choices, status/duplicate filtering, pagination slice, all-row stats, row-ID decision mapping, result ledger projection. Không parse CSV bằng parser mới: CSV nguyên byte được gửi tới server. JSON row contents vẫn do server validate như trước, kể cả null/primitive row values; không thêm coercion hoặc filtering.
- `import-rows.ts`: reuse API client hiện có; đọc page1 rồi pages2..N **tuần tự**, limit50; không sort/dedup/cache mới. Page failure throw tới caller; từng handler giữ nguyên fallback/catch, state updates và quyền clear pending.
- `use-bulk-import-studio.ts`: giữ40 useState,2 useRef,2 useCallback,4 useMemo và useAuth theo đúng thứ tự tương đối cũ. Không có effect mới. Private pending singleton và UUID generator chuyển cùng logic vào module hook, không chuyển sang localStorage/sessionStorage hoặc thay lifetime.
- Studio chỉ destructure dữ liệu/callback cũ từ hook; không tách UI component, không đổi JSX expression/handler markup. AdminErrorDisplay vẫn tại chỗ.

Không generic framework, dependency injection/state library/client thứ hai hoặc props abstraction mới. Hook expose đúng bindings cần cho JSX cũ để không sửa render.

## 4. Metrics trước / sau

| Metric                                                |           Trước |                                   Sau |
| ----------------------------------------------------- | --------------: | ------------------------------------: |
| Studio file LOC                                       |            2376 |               1511 (**-865 /-36,4%**) |
| BulkImportStudio function LOC (AST)                   |            2233 |                                  1441 |
| React state/refs/memos/callbacks trực tiếp trong view |        40/2/4/2 | 0/0/0/0; một call useBulkImportStudio |
| State/controller module                               |     Không riêng |   777 LOC; controller function692 LOC |
| Pure/transform helpers                                | Trong component |                               270 LOC |
| API page loader                                       |        5 copies |               1 implementation,26 LOC |
| Persisted→ledger projection                           |        3 copies |                              1 helper |
| Tổng LOC4 source modules                              |            2376 |                           2584 (+208) |

Tổng LOC tăng do explicit types/imports và return/destructure bindings giữ nguyên JSX; **không** tuyên bố giảm tổng source. Lợi ích đo được là view ngắn hơn, loại bỏ repeated pagination/projection và có seam kiểm thử domain độc lập. Hook vẫn chứa orchestration phức tạp có chủ ý; không chia thành nhiều hook phụ làm thay đổi ordering/coupling của state trong đợt UI freeze này.

## 5. UI freeze audit / bằng chứng trước–sau

1. AST xác định return statement của original BulkImportStudio từ Git HEAD và version mới. Toàn bộ suffix từ `return (` đến hết file (bao gồm AdminErrorDisplay), sau chuẩn hóa **CRLF→LF**, giống hệt byte. SHA256 cả hai:

   `70c9a4f4dfb0fe6ae1f460545d8615ffa8814ecd882b3d02afb40f3129b2b0fc`

   Không đổi HTML/JSX structure, classes, labels/copy, icon, aria/semantics, responsive, motion hoặc CSS/tokens. Diff view chỉ đổi imports/state/logic prefix. Không có ngoại lệ compile phải sửa JSX.

2. Existing browser suite ban đầu có3 test stale selector đòi `1. Nguồn & Chủ đề` trong khi baseline DOM tách số và label thành2 spans, không có dấu chấm. Chỉ sửa **test locator** tới label thực tế (exact text), không sửa UI để khớp test cũ. Sau chỉnh locator,9 existing tests PASS trên source gốc.
3. `bulk-import-freeze.ts` thêm opt-in capture vào chính existing journey/fixtures: cố định UUID trong browser test context, chờ fonts.ready, screenshot full page `animations:'disabled',caret:'hide'`; DOM capture main+portal dialog và input/select/textarea values/checked/focus ID. Không mask text, không thay production CSS hoặc bật chế độ UI riêng.
4. Baseline đầy đủ16 tests chạy trên **original Git source** tại HEAD6a6d4a5; code refactor được lưu exact vào ignored tmp, original studio chỉ được materialize tạm để build/test, rồi restore trong finally với kiểm tra source chưa bị ai thay để không overwrite.3 module mới không được component gốc import trong baseline. Sau restore, build refactored source với cùng fixture URL/viewport rồi chạy compare cùng16 tests. Đây là đối chiếu source thực, không tự tạo ảnh sau refactor rồi gọi là baseline.
5. **23 PNG pairs +23 JSON DOM/form/focus pairs đều byte-identical**. Initial, sample-selected-file, preview/row-warning, row-error filter, checked confirmation và success tại375/768/1280×900; thêm partial-failure, pending-recovery, actual file selection, duplicate-review và committing/loading. Frame focus/form state trong JSON giống nhau; component không thay focus/keyboard handlers. Không tuyên bố kiểm thử mọi tổ hợp input/OS/browser khác ngoài các trạng thái này.

Local artifacts (ignored, không commit): [comparison.json](../tmp/04k-ui-freeze/comparison.json), thư mục `tmp/04k-ui-freeze/baseline/` và `after/`. Ví dụ [mobile preview baseline](../tmp/04k-ui-freeze/baseline/preview-375.png), [mobile preview after](../tmp/04k-ui-freeze/after/preview-375.png), [confirmation desktop baseline](../tmp/04k-ui-freeze/baseline/confirmation-1280.png), [confirmation desktop after](../tmp/04k-ui-freeze/after/confirmation-1280.png). Manifest có SHA256 cho mỗi pair; output tổng hợp thực tế `{"pngs":23,"doms":23,"allIdentical":true}`.

## 6. Behavior và contract bất biến / tests bảo vệ

| Bất biến                                                         | Bằng chứng                                                                                                                                                                                                    |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CSV raw/BOM/quoted commas/invalid syntax không bị normalize thêm | New core payload test: sourceText exact; structural CSV validation vẫn server, existing browser400 diagnostic                                                                                                 |
| JSON array / `{rows}`; invalid shape/parse; max1000              | Core: accepted payload/order/values; INVALID_JSON400, ROW_LIMIT413/1001; browser invalid JSON generic error như baseline                                                                                      |
| Empty/oversize file, fileReader/sample paths                     | Browser actual empty0, >2MiB error và selected.csv sourceText; screenshots selected-file; no file upload/media endpoint mới                                                                                   |
| Whitespace/default/undefined semantics                           | Core: trim topic/source declaration như cũ, blank provider fallback, undefined attribution omitted on JSON.stringify; existing topic ID không tự trim                                                         |
| Source rights/CEFR confirmations / DRAFT                         | Browser confirm disabled tới cả2 checked; request decisions giữ true flags theo baseline; JSX DRAFT/readiness copy nguyên vẹn, API không thay                                                                 |
| Preview không gọi commit                                         | Browser boundary request counter0 trước confirm; create staging >50 vẫn là existing metadata staging behavior, không tự thêm domain write                                                                     |
| All rows / identity / order                                      | Core count0/1/50/51/100/101/151/1000; server loader0/1/50/51/100/101 fetch đúng pages/order/limit/auth. Browser60 và51/100/101, server IDs sau50 đúng                                                         |
| Decisions qua pagination / reuse / invalid / duplicates          | Existing60-row FE-01 + new boundary row51 SKIP persists; pure previous decision preserved, invalid default SKIP, REUSE uses first existing senseId; diagnostic duplicate codes giữ nguyên                     |
| Commit limit1..100, không âm thầm chunk                          | Browser51/100 gửi đủ decisions, row51 SKIP đúng, last row ID đúng;101 giữ error dialog/no commit request dù chỉ100 CREATE +1 SKIP theo semantics cũ                                                           |
| Partial results / retry / ledger                                 | Existing PARTIAL_FAILED→retry success; pure ledger preserves statuses/results/undefined keys/diagnostics ref; expanded result pages dùng shared loader, fallback/error branches giữ nguyên                    |
| Double-submit / loading                                          | Deferred browser commit:2 DOM clicks nhưng1 HTTP request, confirmation disabled khi pending; loading screenshot identical                                                                                     |
| Lost response / replay / reconcile                               | Existing FE-02 + new remount test: first commit abort, client navigate away/back còn pending; replay **same serialized body +same Idempotency-Key**,2 attempts; reconcile RUNNING/settled handlers giữ nguyên |
| Refresh/remount                                                  | Same client-module remount giữ pending; full page reload bỏ pending như baseline memory-only. Không claim refresh durability mới                                                                              |
| Auth/API/envelopes/headers                                       | Existing API client/contracts unchanged, core request loader kiểm bearer/path/query; browser unauthorized route không render studio,400 response retains field diagnostics                                    |
| Page errors không silently return partial staging                | Core lost page2 propagates ApiClientError; caller catch/fallback policy unchanged                                                                                                                             |
| Cleanup/order/races                                              | Hook AST order identical: useAuth→refs/callback/state/memos như cũ; no new effect/polling/abort. Network retry/reset state updates và isSubmittingRef giữ cùng handlers                                       |

Không có search text riêng trong baseline studio để thay semantics; giữ status filters và native target selection. Không sửa API parser hoặc introduce local CSV validation để làm test xanh.

## 7. Files thay đổi của04K

| File                                                             | Lý do                                                                                                                     |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/features/admin/bulk-import/bulk-import-studio.tsx` | Render-only integration; nguyên JSX suffix                                                                                |
| `.../bulk-import/import-logic.ts` (mới)                          | Pure transformations/types/constants dễ test                                                                              |
| `.../bulk-import/import-rows.ts` (mới)                           | Một implementation cho5 page loops, dùng client hiện hữu                                                                  |
| `.../bulk-import/use-bulk-import-studio.ts` (mới)                | State/handlers/API orchestration/pending singleton cùng lifecycle cũ                                                      |
| `apps/web/test/bulk-import-logic-core.spec.ts` (mới)             | 21 behavior tests cho extraction/boundaries/errors/authenticated pagination                                               |
| `apps/web/test/bulk-import-freeze.ts` (mới)                      | Opt-in baseline/compare artifacts, default no-op                                                                          |
| `apps/web/test/bulk-import-journey.spec.ts`                      | Fix4 stale text assertions, capture checkpoints và7 regression scenarios mới; reuse existing browser fixtures/API harness |
| Báo cáo này                                                      | Audit, metrics, test evidence, UI freeze/backlog                                                                          |

Không đổi `types.ts`, templates, public route/layout, common API client/contracts, backend, Prisma/database, R2/media, env, package scripts/dependencies/lockfile. `git diff --quiet` trên các path bảo vệ ở trên PASS. Không commit/push/deploy. Không format toàn repo; concurrent changes ở ba file media đã nêu không thuộc04K.

## 8. Commands / kết quả thực tế

Baseline kiểm trước integration: core140 PASS, typecheck PASS, formatter PASS, frontend build PASS (NEXT_PUBLIC_API_BASE_URL chỉ override trong process cho isolated browser harness). Full lint FAIL3 errors/1 warning ngoài scope từ đầu. Existing browser raw run6 pass/3 fail stale selectors; sau sửa test selector:9 pass13.7s.

| Check                                              | Baseline                                    | Sau refactor                                                                   |
| -------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------ |
| `pnpm --filter @vocastep/web test`                 | 140 passed5.1s                              | **161 passed4.8s**; gồm21 regression mới                                       |
| `pnpm --filter @vocastep/web typecheck`            | PASS exit0                                  | PASS exit0 (`next typegen && tsc --noEmit`)                                    |
| `pnpm --filter @vocastep/web build`                | PASS exit0                                  | PASS exit0, browser-target build và normal build cuối đã restore               |
| `pnpm --filter @vocastep/web lint`                 | FAIL tại topic-create-modal.tsx             | FAIL đúng3 errors/1 warning cùng file/call sites, không có lỗi mới trong bulk  |
| Scoped ESLint, command bên dưới                    | Không lỗi target baseline                   | **PASS**, max-warnings0 cho cả source/tests đã sửa                             |
| Scoped Prettier + `git diff --check`               | PASS                                        | PASS exit0                                                                     |
| Full16 browser journeys (cùng fixtures)            | **16 passed16.8s** trên original Git source | **16 passed21.3s** trên refactor, gồm23 PNG+23 DOM exact comparisons           |
| Live Browser→Nest→DB / production / actual storage | NOT RUN                                     | NOT RUN; không được gán kết quả fixture browser thành real backend integration |

Commands reproducible từ workspace root:

```powershell
pnpm --filter @vocastep/web test
pnpm --filter @vocastep/web test bulk-import-logic-core.spec.ts
pnpm --filter @vocastep/web typecheck
pnpm --filter @vocastep/web lint
pnpm --filter @vocastep/web exec eslint src/features/admin/bulk-import test/bulk-import-freeze.ts test/bulk-import-journey.spec.ts test/bulk-import-logic-core.spec.ts --max-warnings=0
pnpm exec prettier --check apps/web/src/features/admin/bulk-import/bulk-import-studio.tsx apps/web/src/features/admin/bulk-import/import-logic.ts apps/web/src/features/admin/bulk-import/import-rows.ts apps/web/src/features/admin/bulk-import/use-bulk-import-studio.ts apps/web/test/bulk-import-freeze.ts apps/web/test/bulk-import-journey.spec.ts apps/web/test/bulk-import-logic-core.spec.ts
```

Browser builds/captures chỉ process-local fixture URL, không sửa env/config files:

```powershell
$env:NEXT_PUBLIC_API_BASE_URL='http://localhost:3101/api/v1'
pnpm --filter @vocastep/web build
$env:BULK_IMPORT_FREEZE_MODE='baseline' # chạy trên original source để tạo baseline
pnpm --filter @vocastep/web exec playwright test --project=browser bulk-import-journey.spec.ts
# restore refactor source + rebuild với cùng URL, sau đó:
$env:BULK_IMPORT_FREEZE_MODE='compare'
pnpm --filter @vocastep/web exec playwright test --project=browser bulk-import-journey.spec.ts
```

Các commands thực tế được chạy trong processes riêng; normal build cuối chạy **không fixture URL override**, phục hồi `.next` thông thường. Không để browser server tồn tại hoặc stop user server; Playwright quản lý isolated3100/3101.

Các lỗi trong iteration đã sửa trong scope:1 import PAGE_SIZE bị bỏ khi consolidate loops làm build typecheck fail, đã restore import và build PASS; browser start sau build lỗi ban đầu không có BUILD_ID nên không coi là UI failure. Hai assertion regression mới ban đầu kỳ vọng raw INVALID_JSON/decision-limit text, nhưng baseline AdminErrorDisplay chỉ render generic400 title; đã sửa **test kỳ vọng đúng UI cũ**, giữ raw error coverage ở pure tests, không đổi renderer. Final16 tests chạy cùng source gốc và refactor đều PASS, không có skip/test-only code trong production.

## 9. Rủi ro/backlog ngoài scope (giữ nguyên)

- Global lint blocker: `topic-create-modal.tsx:58` unused touched; synchronous effect setState tại64; ref reads trong render tại557/570. Không sửa vì unrelated UI và baseline đã fail.
- Pending singleton chỉ tồn tại trong module memory: refresh/process mới mất recovery. Đây là baseline limitation đã được browser test chứng minh; muốn durable storage cần task/contract riêng, không thêm sessionStorage trong refactor.
- Existing staging-create path chưa lưu pending key như execute-commit create path; CREATE pending có thể thiếu batchId, retry/replay UI có những giới hạn cũ. Replay handler gọi commit như trước; không tự thiết kế recovery mới cho CREATE/RETRY hoặc thay cách clear pending.
- Source JSON/decision-limit local errors được shared renderer dịch thành generic400 title; không sửa microcopy/diagnostics visibility trong UI freeze.
- Existing draft-topic fetch chỉ first50, FileReader không abort giữa các lần chọn và source changes trong async staging chưa có lifecycle cancellation mới. Không suy ra đã sửa race ngoài scope; nếu cần thay đổi thì bổ sung task/behavior tests riêng.
- Max100 decisions mỗi commit vẫn tính cả SKIP/INVALID; datasets>100 có thể bị chặn dù preview/staging xử lý đủ1000. Không tự batch/split/redefine quyết định để né limit.
- Browser evidence dùng Chromium/Next production build với existing intercepted API fixtures. UI freeze được chứng minh ở23 states/3 viewports đã nêu; live DB idempotency/no-duplicate không được test lại trong task frontend này. Backend/client contract không đổi; không tuyên bố live integration đã PASS.

Không còn blocker do refactor; global lint gate vẫn bị lỗi baseline ngoài scope. Toàn bộ thay đổi runtime04K chỉ chuyển trách nhiệm và giảm duplication, không thêm tính năng hoặc thay contract/UI.
