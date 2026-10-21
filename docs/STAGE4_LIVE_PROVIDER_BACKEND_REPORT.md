# Stage 4 04C-A — Live provider backend report

Ngày 2026-10-21. **IMPLEMENTED (HTTP adapters thật), TESTED với upstream bị intercept. Không provider nào được gọi live.** Người dùng đã chọn: “Chỉ triển khai và test giả lập HTTP; chưa xác nhận quyền live”. Không coi đây là LIVE E2E hoặc production release.

## Git snapshot / phạm vi

Preflight `main`, HEAD `b7530893cd6860ac01d6d0d2b05e0da8439a73bc`, worktree clean. Đã đọc AGENTS/README/design/resources, module04A thật, ENV validation/ConfigModule, guards/envelope, Prisma ledger/migrations, frontend04B contract/reports, local DB harness. Mapping capability trước code nằm đầu [API contract](./STAGE4_LIVE_PROVIDER_API_CONTRACT.md). Không làm lại04A, không chờ/chạy03E, không Stage5/6.

Trong lượt này Gemini sửa frontend enrichment components, frontend API/contracts, provider panel, frontend fixtures/tests và hai docs frontend04C. Backend chỉ đọc chúng, không sửa/format/stash/reset. Không sửa root manifest/lockfile/config, Prisma schema/migrations, prisma.config.ts, Stage3 import engine/tests, Learning engine/5activities hoặc media/TTS/R2. Không commit/push/deploy, không kết nối production DB.

## IMPLEMENTED

| Provider | HTTP implementation thật | LIVE_TESTED | Trạng thái thực tế |
|---|---|---|---|
| Free Dictionary | GET `https://api.dictionaryapi.dev/api/v2/entries/en/{encodedWord}`, no key | NO | Live flag OFF + lookup permission chưa được xác nhận; không gọi trong lượt này |
| Oxford | v2 Entries en-gb/en-us; backend headers app_id/app_key; fixed paid/sandbox base allowlist | NO | BLOCKED: credentials + approval; không fallback synthetic |
| Cambridge | GET dictionaries → search → tối đa3 getEntry; header accessKey + Accept JSON; dataset verify từ response | NO | BLOCKED: key, dataset, approval; không scrape website |
| Synthetic | Giữ offline adapter04A và publication marker | OFFLINE TESTED | Chỉ explicit flags + isolated test schema |
| Manual | Blank proposal qua cùng lookup/review/decide ledger, không outbound | LOCAL DB TESTED | Admin khai báo nội dung biên soạn độc lập + evidence; không giả provider |

`DictionaryFetch` mặc định gọi Node HTTPS fetch thật; chỉ test override class này. Không static mock thay cho ba adapter trong runtime. `DictionaryHttp` kiểm flags/license trước call, allowlist host/base/fixed API routes, HTTPS/no credentials in URL/no arbitrary endpoint, redirect:error, credentials:omit, no-store, JSON/body cap262144bytes. Timeout/cancel và bounded retry giữ ProviderRunner04A, có cấu hình live. No queue, 3attempts với backoff25/50ms; auth/plan/shape/license không retry. Slots giữ cho adapter bỏ qua abort đến khi thực sự settle. Process-local concurrency/rate/daily budget, transport tính từng HTTP request (Cambridge có nhiều request/lookup).

Mapping theo sense/POS, không chọn candidate đầu tiên trong service. Free lấy phonetic/phonetics.text, không audio; Oxford lấy lexicalEntries/entries/senses/subsenses; Cambridge chuyển body XML/HTML thành plain text bằng reader bounded/khôngDTD/entities/network/execution. Unsupported markup trả headword-only, không bịa definition hoặc ghép toàn entry thành một sense. Actual licensed dataset còn phải xác minh khi có quyền/key. Không suy VI/CEFR từ English definitions hoặc markup badges; trả unavailable. Provenance mỗi field có provider/dataset/entry-senseRef/time/mode/rights/attribution, không lộ keys.

## License gates / persistence

Ma trận đủ API_INTEGRATED/LIVE_TESTED/ACCESS_GRANTED/DISPLAY/CACHE/PERSIST/REDISTRIBUTE/COMMERCIAL/REVIEWED_BY/EVIDENCE_URL/REVIEWED_AT ở [source decisions](./STAGE4_SOURCE_LICENSE_DECISIONS.md), verified2026-10-21 bằng tài liệu chính thức. Không suy codeGPL/public/free=dataset license. Direct Cambridge docs có403/502; official search index cung cấp FAQ/spec, nhưng không chứng minh account approval. Oxford cache scope/plan phải được cấp cụ thể. Không tự đăng ký key hoặc đồng ý terms.

- Lookup permission và storage permission tách biệt. Operator attestation qua server ENV cần reference/reviewer/ISO timestamp; chưa đặt true trong `.env` thật. Default scopes false/UNKNOWN. Các approval/key trong test chỉ là fixture tự dựng, không grant thật.
- Lookup-only: candidate text chỉ trong POST response, Cache-Control no-store/private. SQL `EnrichmentSuggestion.candidates=NULL`; audit/receipt không có raw body/snippet. GET refresh/replay trả metadata và candidates[], không re-fetch/cache. Muốn lookup mới dùng key mới.
- Apply kiểm lại current server policy và từng field provenance. Chưa approved persistence/distribution/commercial → APPLY_NOT_ALLOWED; EDIT/confirmIndependentAuthoring trên live row không vượt gate. Không nhận license flag/URL/key từ client.
- Admin muốn tự biên soạn dùng **proposal MANUAL mới**, EDIT mọi selected field có evidence + confirmIndependentAuthoring, CEFR manual_review + confirmCefr. Không coi sao chép/biên dịch lại provider text thiếu quyền là tự biên soạn. Provenance MANUAL không nhận attribution Oxford/Cambridge.
- Giữ owner/current ACTIVE ADMIN/membership, expectedRevision/targetHash, overwrite confirmation, Serializable atomic core+review+audit+receipt và idempotency04A. Reject không đổi domain, audit lỗi rollback. Không auto publish/unpublish/readiness. SyntheticOnly marker không bị live/manual xoá.
- TTL7ngày cho review, GET lazy-prunes expired/revoked candidate text. Không có purge worker; không tự xoá nội dung core đã apply hợp lệ hoặc audit history khi config thay đổi. Việc chấm dứt hợp đồng/xử lý nội dung đã xuất bản cần remediation theo quyền/terms thực tế, ngoài kiểm thử local này.

## ENV thật

`validateEnvironment` → `enrichmentEnvironment` → Environment.ENRICHMENT → ConfigService. Có strict booleans, numeric bounds, credential-pair, dataset/language và URL allowlist validation. Errors chỉ nêu tên biến, không value. Production/remote DB luôn disabled; general/manual/live hoạt động trên local/test MySQL loopback; synthetic vẫn isolated schema04A. Không sửa offline datasource placeholder trong prisma.config.ts.

| Ý định prompt | Tên implement |
|---|---|
| VOCAB_ENRICHMENT_ENABLED | reuse **ENRICHMENT_ENABLED**, không tạo alias thứ hai |
| Synthetic opt-in | ENRICHMENT_SYNTHETIC_ENABLED |
| Live/default/timeout/concurrency/rate | VOCAB_DICTIONARY_LIVE_ENABLED / DEFAULT_PROVIDER / LOOKUP_TIMEOUT_MS / MAX_CONCURRENCY / RATE_LIMIT_PER_MIN |
| HTTP budget | VOCAB_DICTIONARY_DAILY_REQUEST_BUDGET |
| Free base (no key) | VOCAB_FREE_DICTIONARY_BASE_URL |
| Oxford credentials/endpoint/dialect | VOCAB_OXFORD_APP_ID, VOCAB_OXFORD_APP_KEY, VOCAB_OXFORD_BASE_URL, VOCAB_OXFORD_LANGUAGE |
| Cambridge credentials/dataset | VOCAB_CAMBRIDGE_ACCESS_KEY, VOCAB_CAMBRIDGE_BASE_URL, VOCAB_CAMBRIDGE_DICTIONARY_CODE |
| Operator scopes mỗi provider | VOCAB_{FREE_DICTIONARY,OXFORD,CAMBRIDGE}_{LOOKUP_APPROVED,PERSISTENCE_APPROVED,REDISTRIBUTION_APPROVED,COMMERCIAL_APPROVED,LICENSE_REFERENCE,LICENSE_REVIEWED_BY,LICENSE_REVIEWED_AT} |

Đã bổ sung defaults vào API `.env.example`, append **35 biến còn thiếu** vào `.env` local (không overwrite), kiểm tra `ExistingBytesPreserved=true`, `.env` vẫn Git ignored. Không in secret; validator đọc private `.env` và chỉ báo boolean: localEnvValidated=true, liveEnabled=false, Oxford/Cambridge credentialsPresent=false, operatorLookupApproved=false. Không enable outbound trong lượt này. [Setup](./STAGE4_LIVE_PROVIDER_SETUP.md) ghi range/default, nơi đăng ký keys, opt-in sau approval và curl không chứa dictionary key.

## API / Gemini handoff

Giữ năm route04A, thêm capability fields và provider/manual semantics, không tạo engine hay public API song song:

| Capability | Method/path thật |
|---|---|
| Provider state | GET /api/v1/admin/enrichments/capabilities |
| Target/snapshot | GET /api/v1/admin/enrichments/target |
| Lookup/manual blank proposal | POST /api/v1/admin/enrichments/lookup |
| Metadata/review/refresh | GET /api/v1/admin/enrichments/:id |
| Accept/edit/reject + atomic apply | POST /api/v1/admin/enrichments/:id/decide |

Auth ADMIN/current identity + Origin, envelope, exact DTO/examples/errors/modes/transient/idempotency ở [contract04C-A](./STAGE4_LIVE_PROVIDER_API_CONTRACT.md). Những chênh lệch cần Gemini đối chiếu (backend không sửa frontend):

1. Backend provider IDs lowercase + legacyId uppercase; per-provider mode lowercase live/synthetic/manual; lookup mode LIVE/MANUAL/SYNTHETIC_TEST_ONLY. Đừng hardcode mọi provider đang “đã kết nối”.
2. Không có alias OXFORD_APP_ID/OXFORD_APP_KEY/CAMBRIDGE_API_KEY; dùng chính xác prefix VOCAB_* trong setup. Live flag đơn lẻ không đủ quyền lookup; cần operator approval/evidence. Không khẳng định Free data license/nguồn Wiktionary đã verified từ code license.
3. Backend verification APPROVED_FOR_LOOKUP/APPROVED_FOR_PERSISTENCE/UNKNOWN cần được runtime guards/frontend view model hỗ trợ. Lookup-only vẫn hiển thị được transient text nhưng apply phải disabled; không dùng `approved` legacy làm persistence approval.
4. GET refresh và replay không giữ transient text; UI cần giữ warning, không ghi browser persistence hoặc trình bày như persisted cache. FAILED/NO_MATCH nằm trong HTTP200 phải được kiểm tra status/failureCode.
5. MANUAL là provider/proposal riêng thứ5 (ngoài bốn provider yêu cầu), với confirmIndependentAuthoring; không dùng EDIT live row thiếu quyền hoặc fallback canonical PATCH để apply. Endpoint không thay đổi, DTO có thêm declaration.
6. Real provider error không fallback synthetic. Frontend/browser E2E do Gemini làm, chưa được backend kiểm chứng, không suy unit/mock journey thành full-stack live.

## Files backend thay đổi

- Mới: `apps/api/src/config/enrichment-settings.ts` + unit tests; `src/enrichment/dictionary-http.ts`, `live-adapters.ts` + unit tests, `provider-text.ts`, `provider.registry.ts`; `test/enrichment-live.db-spec.ts`, `test/support/dictionary-fixtures.ts`.
- Mở rộng: `src/config/environment.ts`, enrichment types/settings/DTO/controller/module/service/runner, settings tests; API `.env.example` và ignored local `.env`.
- Harness: `test/support/auth-app.ts` defaultsOFF độc lập env máy và injectable HTTP boundary; `admin-fixture.ts` override config nhưng giữ DB đã verify; `run-db.ts`; test04A update expected blocked codes mới, không sửa import tests/core.
- Docs: new live-provider API contract/setup/report; cập nhật source-license matrix và baseline04A contract note. Không sửa docs Gemini.
- Không có schema/migration mới; 11 migrations và constraints giữ nguyên, không cần backfill/rollback DDL.

## TESTED — commands / exit codes

PowerShell repo root: NODE_ENV=test, MEDIA_STORAGE_PROVIDER=disabled để cô lập với media config máy. DB commands có VOCASTEP_LEARNING_TEST_DATABASE và VOCASTEP_LEARNING_TEST_CONFIRMED cùng tên `vocastep_learning_engine_test_c40a9b6d218e`.

| Command đã chạy | Exit cuối | Evidence |
|---|---|---|
| `pnpm --filter @vocastep/api test` | 0 | **32 suites / 395 tests PASS**, gồm config/live-adapter/mapping/failure tests mới |
| `pnpm --filter @vocastep/api test:e2e` | 0 | **19 suites / 606 tests PASS**, existing guards/DTO/envelopes và Stage3 regression |
| `pnpm --filter @vocastep/api typecheck` | 0 | Prisma generate + strict tsc |
| `pnpm --filter @vocastep/api lint` | 0 | max-warnings=0 |
| `pnpm --filter @vocastep/api build` | 0 | Prisma generate + Nest build, không deploy |
| `pnpm --filter @vocastep/api db:learning-test:create` | 0 | Target **mới** đã xác minh MariaDB10.4.32/loopback3306, schema trước đó chưa tồn tại/rỗng |
| `pnpm --filter @vocastep/api db:migrate:learning-test` | 0 | 11 migration checksums complete, app tables empty |
| `pnpm --filter @vocastep/api db:test:learning-test` | 0 | **69 tests PASS**, gồm **5 test mới HTTP+real DB+intercept upstream**, 11 synthetic04A, 11 Stage3 importDB tests; fixture cleanup/history intact |
| `pnpm --filter @vocastep/api db:status:learning-test` | 0 | verified target, all11migrations complete, app tables empty |
| `git diff --check` | 0 | no whitespace errors |
| `node --require ts-node/register` (stdin private-env validator, TS_NODE_PROJECT=tsconfig.db.json, cwd apps/api) | 0 | defaults hợp lệ, live/approval false, chỉ boolean, không secret |

Format command thực tế (exit0):

```powershell
pnpm --filter @vocastep/api exec prettier --check src/config/enrichment-settings.ts src/config/enrichment-settings.spec.ts src/config/environment.ts 'src/enrichment/*.ts' test/enrichment.db-spec.ts test/enrichment-live.db-spec.ts test/run-db.ts test/support/admin-fixture.ts test/support/auth-app.ts test/support/dictionary-fixtures.ts
```

DB chỉ target test mới đã xác minh `127.0.0.1:3306/vocastep_learning_engine_test_c40a9b6d218e`, không `vocastep_dev` hoặc production. Harness lấy private local credentials vào memory, không in URL/key; kiểm target identity trước mỗi fixture và sau cleanup. Giữ DB test rỗng, không DROP/reset.

Coverage: HTTP200/404/401/403/429/5xx, timeout/cancel/bounded retries, missing keys/license/live flag, malformed JSON/type/shape/body cap, partial fields, multiPOS/sense, unknownVI/CEFR, encoded input/SSRF/redirect policy, XML/HTML/XSS/DTD/ambiguous POS/examples, no-secret output, no outbound when OFF, production gate. Database proves transient content không lưu, apply gate chống EDIT bypass, independent manual provenance, licensed fixture apply/revocation, owner/auth, concurrent replay + audit, synthetic publication protection/Stage3/5activities regression.

Các lỗi trong quá trình làm đã sửa trước kết quả cuối: strict narrowing của unknown (typecheck2), fixture test syntax (format/test1), fixture Response.clone cancellation gây timeout giả (test1, đổi fixture response mới), helper argument đặt nhầm signature (typecheck2/lint1), unnecessary cast/no-base-to-string/format lint1. Private-env validator inline `node -e` vướng quoting PowerShell (exit1), đã chạy lại bằng literal stdin exit0. Không dùng các lần lỗi này làm evidencePASS. Không có script generate Prisma chạy đồng thời.

## BLOCKED / NOT RUN / release boundaries

- **LIVE_TESTED: NO cho cả ba** — theo lựa chọn người dùng không gọi API thật. Free chưa xác nhận quyền lookup. Oxford/Cambridge thêm thiếu credentials/dataset/approval. Không bịa HTTP latency/status/coverage live.
- **HTTP transport mocked only in tests**; API guards/service/Prisma/DB của các ca DB là thật. Không coi mocked upstream là dictionary live integration acceptance.
- Default local dev health `http://127.0.0.1:3001/api/v1/health` không phản hồi trong kiểm tra2giây; không tự start/restart process của người dùng. Automated HTTP fixtures vẫn pass. Operator restart API sau đổi env; không khẳng định dev UI đang dùng code/config mới.
- **NOT RUN**: browser/frontend tests (Gemini owns), production deployment/DB, external provider requests, media/TTS/R2, audit03E, distributed quota/purge worker, actual licensed Cambridge payload validation.
- Technical backend implementation hoàn thành độc lập với license/live approval. Release còn cần operator phê duyệt đúng use-case/scopes/terms, cấp credentials đúng plan và dataset, opt-in smoke khi được phép, đối chiếu frontend contract + real browser integration. Không nâng trạng thái thành production-ready chỉ vì adapter đã code/test.
