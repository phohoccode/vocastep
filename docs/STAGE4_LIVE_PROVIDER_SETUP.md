# Stage 4 — Local/test live provider setup

Ngày 2026-10-21. Ba adapter HTTP thật đã nối vào module Stage4. **Người dùng chọn chỉ test HTTP giả lập**, chưa xác nhận quyền live. Không live smoke, không tạo key/hợp đồng hoặc bật production. `.env` local được bổ sung35defaults rỗng/false, giữ nguyên byte/nội dung cũ; Git ignore file này.

## Config load thật

`validateEnvironment` gọi `enrichmentEnvironment` → `Environment.ENRICHMENT` → Nest ConfigModule/ConfigService → EnrichmentSettings/DictionaryHttp. Không sửa prisma.config.ts: offline datasource placeholder không điều khiển dictionary. Không secrets trong frontend/public env. `apps/api/.env.example` là danh sách đầy đủ; `.env` thật không được commit.

| Biến | Default / validation |
|---|---|
| ENRICHMENT_ENABLED | false; reuse04A thay tên gợi ý VOCAB_ENRICHMENT_ENABLED |
| ENRICHMENT_SYNTHETIC_ENABLED | false; chỉ fixture trên DB test riêng |
| VOCAB_DICTIONARY_LIVE_ENABLED | false; chặn outbound kể cả đã có key |
| VOCAB_DICTIONARY_DEFAULT_PROVIDER | free_dictionary, hoặc oxford/cambridge; UI vẫn gửi lựa chọn rõ |
| VOCAB_DICTIONARY_LOOKUP_TIMEOUT_MS | 8000; integer100–15000 |
| VOCAB_DICTIONARY_MAX_CONCURRENCY | 3; integer1–5 |
| VOCAB_DICTIONARY_RATE_LIMIT_PER_MIN | 30; integer1–60 |
| VOCAB_DICTIONARY_DAILY_REQUEST_BUDGET | 100; integer1–1000, UTC day/process |
| VOCAB_FREE_DICTIONARY_BASE_URL | https://api.dictionaryapi.dev/api/v2; không key |
| VOCAB_OXFORD_BASE_URL | https://od-api.oxforddictionaries.com/api/v2; cũng allow exact sandbox https://od-api-sandbox.oxforddictionaries.com/api/v2 |
| VOCAB_OXFORD_APP_ID / VOCAB_OXFORD_APP_KEY | rỗng; phải cung cấp cả cặp, backend headers |
| VOCAB_OXFORD_LANGUAGE | en-gb; cho phép en-gb/en-us theo plan được cấp |
| VOCAB_CAMBRIDGE_BASE_URL | https://dictionary.cambridge.org/api/v1 |
| VOCAB_CAMBRIDGE_ACCESS_KEY | rỗng; backend accessKey header |
| VOCAB_CAMBRIDGE_DICTIONARY_CODE | rỗng; lấy dataset đã cấp từ API discovery, không mặc định mã chưa xác minh |

Boolean chỉ true/false string. Invalid numeric/boolean/key nửa cặp/host khác allowlist fail startup bằng tên biến, không echo values. URL exactHTTPSbase không credentials/query/fragment/customport. Chỉ fixedAPIroutes, redirect:error không forward key sang host khác. Response JSON tối đa262144bytes, không audio/media fetch. Cambridge entryContent XML/HTML được chuyển plain text, không trả rawmarkup.

## Operator license attestations

Mỗi prefix `VOCAB_FREE_DICTIONARY_`, `VOCAB_OXFORD_`, `VOCAB_CAMBRIDGE_` có:

| Suffix | Default / ý nghĩa |
|---|---|
| LOOKUP_APPROVED | false; quyền tra cứu/display tạm thời đúng use-case |
| PERSISTENCE_APPROVED | false; quyền lưu content |
| REDISTRIBUTION_APPROVED | false; quyền tái phân phối |
| COMMERCIAL_APPROVED | false; quyền commercial cho VocaStep |
| LICENSE_REFERENCE | rỗng; HTTPS evidence URL không query/credentials/fragment |
| LICENSE_REVIEWED_BY | rỗng; người/nhóm có thẩm quyền review |
| LICENSE_REVIEWED_AT | rỗng; timestamp ISO có timezone |

Tên thật ví dụ `VOCAB_OXFORD_LOOKUP_APPROVED`. Bất kỳ approval true cần reference/reviewer/time và lookup approval. Apply cần đủ persistence+redistribution+commercial. Đây là attestation của operator sau khi có quyền, không phải code cấp giấy phép. **Không đặt true chỉ để mở nút UI**; generic terms URL không chứng minh hợp đồng cho use-case. Chưa có attestation thật nào được thêm trong lượt này.

Free public/no key không chứng minh quyền cache/rehost/commercial dataset: [site](https://dictionaryapi.dev/), [repo](https://github.com/meetDeveloper/freeDictionaryAPI). Oxford: [credentials](https://developer.oxforddictionaries.com/documentation/getting_started), [terms](https://developer.oxforddictionaries.com/api-terms-and-conditions), [FAQ](https://developer.oxforddictionaries.com/faq); sandbox có giới hạn khác paid, không suy quyền lưu từ API access. Cambridge: [about](https://dictionary-api.cambridge.org/api/about), [FAQ](https://dictionary-api.cambridge.org/api/faq), [spec](https://dev.eim-ciip-cambridge.org/api/specification); operator gửi use-case, nhận approval/key/dataset, negotiate storage license riêng. Không scrape website khi chưa được API cấp quyền. Không đăng ký/đồng ý terms thay operator. Quota/giá gói phải xác nhận trước khi bật; local limits không phải cam kết giá của nhà cung cấp.

## Bật khi đã có quyền (NOT RUN trong lượt này)

1. `.env` đã có thì tự điền key riêng tư, giữ giá trị khác; chưa có thì copy `apps/api/.env.example` thành `.env`, giữ defaultsOFF, tự điền DB/auth phù hợp. Không commit secrets.
2. NODE_ENV development/test, DATABASE_URL MySQL loopback đã xác minh. General/manual/live dùng entity/membership/DRAFT checks hiện tại. Synthetic cần cả hai flaglegacy và schema `vocastep_learning_engine_test_<12hex>`.
3. Điền cấu hình đúng provider và attestation quyền lookup. Sau approval mới bật ENRICHMENT_ENABLED và VOCAB_DICTIONARY_LIVE_ENABLED. Không cần bật synthetic để dùng live/manual. Restart API bằng `pnpm dev:api` trong terminal operator quản lý; không bật production.
4. GET capabilities bằng Admin session. configured không đồng nghĩa lookupAllowed hoặc applyAllowed. AVAILABLE chỉ eligibility, không chứng minh provider đã live-tested.
5. POST lookup chọn provider+target thật. Lookup-only chỉ xem tạm, không cache vào browser persistence/không apply; refresh/replay không giữ text. Tự biên soạn dùng provider manual + declaration/evidence; không dùng để sao chép provider text thiếu quyền.

Curl không chứa dictionary keys; Admin token nằm trong biến môi trường riêng:

```powershell
curl.exe -H "Authorization: Bearer $env:VOCASTEP_ADMIN_TOKEN" http://localhost:3001/api/v1/admin/enrichments/capabilities
# lookup.json chứa key UUIDv4 mới, target {topicId,entryId,senseId?}, provider "free_dictionary"
curl.exe -X POST -H "Authorization: Bearer $env:VOCASTEP_ADMIN_TOKEN" -H "Origin: http://localhost:3000" -H "Content-Type: application/json" --data-binary "@lookup.json" http://localhost:3001/api/v1/admin/enrichments/lookup
```

Không log/share token. Server mới gửi provider key đến allowlistedAPI, không gửi key về UI. Cambridge một lookup có discovery/search/tối đa3entries, tất cả tính HTTP budget. Có bounded retry/timeout/cancellation, không queue/distributed quota/purgeworker. Không suy local/test completion thành production release. [API contract](./STAGE4_LIVE_PROVIDER_API_CONTRACT.md) là handoff thực tế cho Gemini.
