# Prompt 02B — Nguồn dữ liệu và chính sách bản quyền import

Prompt 03A triển khai bulk text theo [BULK_IMPORT_API.md](./BULK_IMPORT_API.md),
chỉ nhận SELF_AUTHORED assertions. LICENSED/provenance/provider integrations vẫn
bị từ chối cho đến khi có evidence registry và xác minh quyền phía server.

Ngày đối chiếu: **2026-10-20**. Repository: `E:\Project\VocaStep`, branch
`main`, HEAD `235127a`. Đây là **đề xuất thiết kế**, chưa triển khai integration,
schema hay chính sách runtime. Đọc cùng
[audit Giai đoạn 1B](./BACKEND_CONTENT_IMPORT_AUDIT.md) và
[API contract đề xuất](./BULK_IMPORT_API_CONTRACT_PROPOSAL.md).

## 1. Kết luận và phạm vi bằng chứng

- MVP: text do biên tập viên tự biên soạn hoặc có hợp đồng cho phép nhập/lưu/phân
  phối; CEFR xác nhận theo từng sense; ảnh tự sở hữu hoặc Commons được kiểm tra
  từng file; audio tự sở hữu hoặc Google Cloud TTS sau phê duyệt điều khoản/budget.
- Dictionary lookup, CEFR, ảnh và audio là bốn nguồn độc lập. Không có bằng chứng
  một API miễn phí cung cấp đầy đủ meaningVi, bảy level, ảnh và audio có quyền rehost.
- Không chọn Oxford, Merriam-Webster hay Cambridge làm bulk source trước hợp đồng.
  dictionaryapi.dev chỉ là ứng viên prototype lookup; quyền lưu toàn bộ payload và
  audio vào sản phẩm thương mại **chưa xác minh**.
- Text import không tự gọi enrichment/TTS. Asset/content mới ở DRAFT, cần human
  review; commit không đồng nghĩa approve, publish hay learning-ready.
- Chưa chốt nhà cung cấp có phí, ngân sách, retention và xử lý homograph. Các mục
  chưa rõ không chặn thiết kế text-only nhưng chặn connector tương ứng.

Lượt này chỉ đọc source và trang tài liệu công khai chính thức. Không gọi endpoint
dữ liệu/search/synthesis của provider, không dùng key, đăng ký tài khoản, tải asset,
gọi DB/R2 hay dùng credit. Cột “dữ liệu” dưới đây mô tả **contract được tài liệu
provider công bố**, không phải response live đã thử. Mọi nguồn web trong mục 2
được đối chiếu ngày **2026-10-20**; không có SLA/quota tài khoản thực tế được đo.

## 2. Provider và quyền sử dụng

### 2.1. Dictionary và audio đi kèm

| Provider / nguồn chính thức                                                                                                                                                                                                                                      | Dữ liệu và access được công bố                                                                                                                                                                                         | Quota/giá đã xác minh                                                                                                                                                                   | Cache, hiển thị, tái phân phối, thương mại                                                                                                                                                                                                                                            | Attribution / code license / kết luận                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Free Dictionary API — [homepage](https://dictionaryapi.dev/), [repository](https://github.com/meetDeveloper/freeDictionaryAPI), [LICENSE](https://raw.githubusercontent.com/meetDeveloper/freeDictionaryAPI/master/LICENSE)                                      | Ví dụ tài liệu có word, phonetic, phonetics/audio, meanings/POS/definitions/example/synonyms/antonyms. Request mẫu không dùng key; không bảo đảm mọi trường luôn có. Không có contract meaningVi/CEFR/ảnh đã xác minh. | Homepage nói dịch vụ miễn phí; numeric rate limit, SLA và commercial content pricing **Unknown**.                                                                                       | Quyền cache lâu dài, sửa/dịch definition, hiển thị thương mại và redistribute text/audio **Unknown** từ tài liệu đã đọc. URL audio mẫu trỏ bên thứ ba không cấp quyền rehost.                                                                                                         | GPL-3.0 của repository là license phần mềm, không chứng minh quyền đối với mọi output/recording. License/source URL từng response chưa được live kiểm tra. **Suitable for prototype** lookup có kiểm soát; **Unknown** cho bulk persistent commercial import. |
| Oxford Dictionaries — [FAQ](https://developer.oxforddictionaries.com/faq), [commercial terms, mục 5–6](https://developer.oxforddictionaries.com/api-terms-and-conditions?tab=commercial)                                                                         | App ID/key; JSON definitions/examples/IPA/lexical metadata, audio US/GB trong pronunciations. Availability tùy ngôn ngữ/endpoint; không mặc định có CEFR per sense hoặc bản dịch Việt theo plan.                       | Sandbox **500 calls tổng**, chỉ từ bắt đầu bằng chữ cái đầu bảng chữ cái. Giá paid Lite/Growing/Enterprise **chưa xác minh** qua tài khoản.                                             | FAQ yêu cầu Enterprise cho caching/saving/offline. Commercial terms chỉ cho session display cache trong phạm vi hẹp; lưu local cần Enterprise riêng. Bulk download, phân phối lại, chỉnh sửa và dùng với AI có hạn chế; cần hợp đồng bao phủ use case VocaStep, kể cả DB và audio R2. | Giữ notices/branding theo hợp đồng; không suy từ SDK sang nội dung. **Needs license/contract**.                                                                                                                                                               |
| Merriam-Webster — [Terms](https://www.dictionaryapi.com/info/terms-of-service), [FAQ](https://www.dictionaryapi.com/info/frequently-asked-questions)                                                                                                             | Key sau đăng ký; JSON reference data; FAQ có hướng dẫn audio/illustration. Trường chính xác phụ thuộc reference work, **chưa xác minh contract từng sản phẩm**.                                                        | Free noncommercial: tối đa **1.000 queries/ngày/reference work**, tối đa **2 reference works** theo Terms; FAQ diễn đạt theo API key. Commercial/overage phải liên hệ, giá **Unknown**. | Terms 5(a) yêu cầu chấp thuận bằng văn bản cho automated/recorded queries. Không suy free quota cho phép bulk import, permanent cache, dịch hay rehost. Cache/redistribution/audio storage cần xác nhận riêng trong hợp đồng.                                                         | FAQ yêu cầu logo theo branding; thương hiệu không đồng nghĩa endorsement. Client code không cấp license dữ liệu. **Needs license/contract**, không dùng free plan làm importer mặc định.                                                                      |
| Cambridge Dictionary — [FAQ](https://dictionary-api.cambridge.org/api/faq), [about](https://dictionary-api.cambridge.org/api/about), [developer](https://dictionary.cambridge.org/develop.html), [data licensing](https://dictionary.cambridge.org/license.html) | Official search index mô tả embedding dictionary content từ server, API key sau xét duyệt. Chi tiết payload/CEFR/audio theo dictionary **chưa xác minh**.                                                              | Numeric quota, trial allowance và giá **Unknown**.                                                                                                                                      | Official FAQ search snippet nói storing data cần thương lượng license. Mở trực tiếp FAQ trả **403**; developer page fetch lỗi. Chưa đọc được đầy đủ điều khoản hiện hành nên cache/display/commercial redistribution không được coi là đã cấp phép.                                   | Attribution/SDK/content scope **Unknown** đến khi nhận terms. **Needs license/contract**; bằng chứng **Partially verified**, không dùng Cambridge Core terms thay Dictionary API.                                                                             |
| Audio từ dictionary bất kỳ                                                                                                                                                                                                                                       | Có link phát âm không có nghĩa đã có byte, quyền tải hoặc quyền phát lại. Phải chọn đúng locale/accent/POS/sense của phát âm.                                                                                          | Theo hợp đồng và traffic plan, **Unknown** nếu chưa ký.                                                                                                                                 | Chỉ ingest khi có bằng chứng cho download, lưu R2, phát qua gateway, sử dụng thương mại và thời hạn/quyền sau termination. Không lấy URL công khai làm license.                                                                                                                       | Giữ provider/recording ID, creator nếu có, license/contract evidence, attribution. **Needs license/contract**; audio không đủ quyền không phải fallback tự động.                                                                                              |

Chỉ đọc tài liệu không chứng minh coverage, độ chính xác, pronunciation hay quyền
của một asset cụ thể. Không sao chép provider definition rồi gọi bản dịch là nội
dung tự biên soạn. Không lưu raw payload vào staging nếu điều khoản cấm cache;
connector bị tắt cho đến khi quyền lưu cả staging đã rõ.

### 2.2. Ảnh và metadata media

| Provider / nguồn chính thức                                                                                                                                                                                                                                                                                                     | Dữ liệu / auth / quota                                                                                                                                                                                                                                                                  | Lưu trữ, display, commercial reuse và attribution                                                                                                                                                                                                                                                                         | Rủi ro / kết luận                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Openverse — [terms](https://docs.openverse.org/terms_of_service.html), [auth/throttling](https://docs.openverse.org/api/reference/authentication_and_throttling.html), [client docs](https://docs.openverse.org/packages/js/api_client/index.html)                                                                              | Tìm metadata ảnh/audio từ bên thứ ba. Consumer schema được trỏ từ [API docs index](https://docs.openverse.org/api/index.html); không gọi search. Anonymous hoặc OAuth client ID/secret, có authenticated tiers. Numeric quota live **chưa xác minh**; không đưa số mặc định từ blog cũ. | Terms (effective 2022-05-05, được đọc ngày trên) yêu cầu tuân thủ license từng asset/host, không scrape catalog/vượt limit; Openverse không xác minh license. Sản phẩm phải thể hiện dùng Openverse và không được Openverse chứng nhận. Terms bảo lưu khả năng thu phí commercial/heavy usage; giá tài khoản **Unknown**. | Chỉ làm discovery, không tự cấp quyền cache/rehost/redistribute. `@openverse/api-client` MIT là code license. Cần verify origin file, creator, license/version/URL và quyền transformation. **Suitable for prototype** suggestions có human review; chưa phù hợp auto ingest. |
| Wikimedia Commons — [reuse](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia), [Imageinfo](https://www.mediawiki.org/wiki/API:Imageinfo), [CommonsMetadata](https://www.mediawiki.org/wiki/Extension:CommonsMetadata), [access policy](https://www.mediawiki.org/wiki/Wikimedia_APIs/Access_policy) | Action API imageinfo có URL/MIME/size và extmetadata; Artist có thể chứa HTML, license field có thể là suy đoán. Read-only public access có thể anonymous; auth được rate cao hơn, cần User-Agent có liên hệ. Không cam kết numeric quota/pricing/SLA chưa đo.                          | Quyền theo trang mô tả **từng file**, thường free license hoặc public domain; được tải/hotlink khi đáp ứng điều khoản. Ghi tác giả thực, nguồn, license link, thay đổi và ShareAlike nếu có. License văn bản website không thay license ảnh.                                                                              | Commons không bảo đảm metadata chính xác; kiểm quyền nhân thân/thương hiệu và public-domain jurisdiction. **Suitable for prototype** với file đã review; MVP ưu tiên CC0/PD có bằng chứng hoặc CC BY được đáp ứng đầy đủ.                                                     |

**Policy MVP đề xuất**, không phải diễn giải rằng mọi nguồn đều có cùng license:

- Cho phép self-owned/commissioned với quyền sử dụng rõ ràng; CC0/public domain
  sau kiểm chứng; CC BY sau khi đáp ứng attribution và điều khoản đúng version.
- CC BY-SA/GFDL cần quy trình xử lý nghĩa vụ tương ứng trước khi bật. NC/ND,
  “all rights reserved”, missing/contradictory license: loại khỏi MVP tự động.
  Openverse có thể trả nhiều loại license; bộ lọc không thay kiểm tra source.
- Ghi title, creator và creator URL, source landing URL, license identifier/version/
  URL, attribution, modifications, retrievedAt và bằng chứng review. Không lấy
  uploader làm creator mặc định; sanitize HTML metadata, không render HTML thô.
- Attribution phải xuất hiện ở bề mặt sử dụng/credits phù hợp điều khoản, không chỉ
  nằm trong database. Khi asset bị khiếu nại, giữ provenance phục vụ điều tra và
  thu hồi theo dependency; không xóa hàng loạt objects đang được dùng.

Đối chiếu license riêng: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
cho phép chia sẻ/chuyển thể, kể cả thương mại, khi đáp ứng attribution, license
link và thông báo thay đổi; không thêm hạn chế trái license. [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
là cơ chế từ bỏ quyền trong phạm vi luật cho phép, không bảo đảm mọi quyền khác
đã được giải quyết. Đây không phải kết luận rằng một file cụ thể mang license đó.

### 2.3. Google Cloud Text-to-Speech

| Hạng mục            | Bằng chứng và kết luận ngày 2026-10-20                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Input/output        | [Basics](https://docs.cloud.google.com/text-to-speech/docs/basics): text/SSML, chọn voice/locale, trả audio; có MP3/LINEAR16/Ogg theo khả năng voice. Không phải dictionary, IPA hoặc CEFR source.                                                                                                                                                                                                                                                        |
| Auth                | [Quickstart](https://docs.cloud.google.com/text-to-speech/docs/get-started): project/API/billing và server-side authentication. Chưa tạo project/key, chưa kiểm tra quyền hoặc số dư.                                                                                                                                                                                                                                                                     |
| Giá công bố         | [Pricing](https://cloud.google.com/text-to-speech/pricing): Standard và WaveNet bảng hiện tại cùng SKU, free 0–4 triệu ký tự/tháng, sau đó **US$4/triệu**; Neural2 0–1 triệu, sau đó **US$16/triệu**; Chirp 3 HD 0–1 triệu, sau đó **US$30/triệu**. Billing phải bật; ký tự gồm whitespace/SSML trừ mark. Không cộng allowance của các dòng cùng SKU. Thuế, currency, free balance và account pricing thực tế **Unknown**; dịch vụ cloud khác tính riêng. |
| Quota               | [Quotas](https://docs.cloud.google.com/text-to-speech/quotas): input thường tối đa **5.000 bytes/request**; quota chung **1.000 requests/phút/project** cho voice không có quota riêng. Đây không phải cam kết quota project VocaStep; voice/model khác có giới hạn riêng.                                                                                                                                                                                |
| Lưu/phát audio      | Quotas/Basics cho phép dùng audio đã tạo trong app/media theo GCP Terms và luật áp dụng. Đây là bằng chứng có điều kiện cho app playback, không phải tuyên bố public domain, quyền độc quyền hay blanket resale. [Service terms](https://cloud.google.com/terms/service-terms) tồn tại; chưa hoàn tất đối chiếu hợp đồng của tài khoản cho redistribution/retention cụ thể.                                                                               |
| License/attribution | CC BY của trang docs và Apache của code samples không phải license cho generated audio. Lưu service/terms reference, voice/model/version khi provider công bố, locale/accent, input hash, generatedAt, cost ledger và người nghe duyệt. Không bịa creator hoặc license “CC0”. Nghĩa vụ attribution cụ thể cho deployment cần owner xác nhận.                                                                                                              |
| Kết luận            | **Suitable for prototype** có điều kiện; ứng viên TTS MVP sau owner duyệt terms, budget và voice. Chưa xác minh chất lượng phát âm homograph hoặc integration live. Không dùng voice cloning hoặc model preview cho MVP.                                                                                                                                                                                                                                  |

## 3. Chiến lược MVP và fallback

1. **Text:** CSV/JSON do đội nội dung tự biên soạn, có xác nhận quyền cho từng nhóm
   trường. MeaningVi/definition/example/IPA không được tự điền khi thiếu. Dictionary
   chỉ là nguồn tham khảo hoặc candidate sau license review; Oxford/MW/Cambridge
   là lựa chọn trả phí về sau nếu hợp đồng phù hợp.
2. **CEFR:** đề xuất tại sense, ghi method/evidence/reviewer; không gán level của một
   headword cho tất cả nghĩa. Có thể thiếu level ở staging, nhưng không tạo core
   sense khi thiếu required level/meaningVi. Không tự default A1. Bảy enum của sản
   phẩm không phải chứng nhận đầu ra của provider. [Council of Europe descriptors](https://www.coe.int/en/web/common-european-framework-reference-languages/cefr-descriptors)
   là khung mô tả năng lực, không được coi là API word-to-level của importer.
3. **Ảnh:** ưu tiên ảnh sở hữu; Commons reviewed là nguồn dự phòng. Openverse chỉ
   mở rộng discovery sau khi duyệt terms và attribution UI. Không đủ quyền/không
   đúng nghĩa thì giữ thiếu ảnh, không tự tải ảnh khác chỉ để vượt gate.
4. **Audio:** bản thu có quyền hoặc Google Standard/voice ổn định được duyệt.
   Chưa chốt voice/locale cụ thể; Admin chọn variant và nghe lại. Với homograph có
   phát âm khác nhau, schema hiện có một audio/entry là hạn chế cần xử lý riêng.
5. **Failure:** provider down/quota/license unknown → NEEDS_REVIEW hoặc lỗi rõ ràng;
   text DRAFT vẫn giữ được. Manual upload có provenance dùng lifecycle hiện hữu;
   không fallback sang scraping, unlicensed dictionary audio hoặc auto publish.

## 4. Schema hiện tại và provenance đề xuất

Nguồn: `apps/api/prisma/schema.prisma`, `admin.dto.ts`, `admin.service.ts`,
`publication.service.ts`. Bảng này mô tả source, không trạng thái applied của DB.

| Model/trường hiện có                                                                  | Đáp ứng                                                                 | Gap / thay đổi thiết kế cần review ở Giai đoạn 3                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VocabularyEntry: headword/normalizedHeadword, ipa, pronunciationAudioId               | Canonical lookup; IPA và một audio chung entry                          | Chưa có source per field, pronunciation variants/POS mapping hay rights. Không đổi uniqueness để giải homograph trong prompt này.                                                                                                            |
| VocabularySense: meaningVi, definitionEn, POS, examples, cefrLevel, imageMediaId      | Nghĩa/level riêng, ảnh riêng                                            | Chưa có provider sense ID, CEFR evidence/method/review, source/license cho text. Unique(entryId,cefrLevel,meaningVi) không nhận diện sense theo nguồn.                                                                                       |
| MediaAsset: source(255), attribution(500), license(120), locale/accent, reviewer/time | Metadata review tối thiểu; provider/scope/bytes/SHA cho managed asset   | Thiếu structured sourceURL/creatorURL/licenseURL/version/external ID/rights/evidence/retrievedAt/transformations; thiếu TTS job/input/voice/model, duration/decoder review. Không nhét JSON hoặc cắt attribution vào free-text để né schema. |
| Topic/TopicVocabulary                                                                 | Topic CEFR, membership/order unique, tối đa 100 association qua service | Chưa có batch origin, import result mapping hoặc reviewed provenance của text/topic.                                                                                                                                                         |
| MediaUploadIntent và AuditLog                                                         | Idempotent upload theo actor/requestId; audit nghiệp vụ                 | Không thay durable job/stage ledger hoặc cost/provenance store. AuditLog không nên giữ nguyên file/provider payload.                                                                                                                         |
| Job/provenance/usage models                                                           | **Not found** trong schema hiện tại                                     | PROPOSED: ImportBatch/Row/StageExecution, ContentProvenance theo field, AssetProvenance, ProviderPolicy/TermsReview, UsageReservation/Ledger, outbox/lease. Chưa thêm migration.                                                             |

Provenance tối thiểu đề xuất: entity+field path+value hash; provider/external ID;
source/landing URL; creator (nullable kèm lý do); license ID/version/URL hoặc
contract evidence ID; attribution/modifications; retrievedAt UTC; method/version;
rights flags riêng cho cache/display/rehost/redistribute/commercial/transform;
reviewStatus `UNKNOWN/NEEDS_REVIEW/VERIFIED/REJECTED/EXPIRED`, reviewer/time và lý do.
Đây là enum mới **PROPOSED**, không phải MediaStatus hiện có. Rights client gửi chỉ
là assertion, server/biên tập viên xác nhận. Text tự soạn vẫn có authoredBy và quyền
nội bộ; dữ liệu cũ để UNKNOWN, không backfill giả license hoặc người duyệt.

Không phải mọi field đều do cùng provider cấp. Một sense có meaningVi tự soạn,
definition được cấp phép và ảnh CC BY cần ba provenance record độc lập. Evidence
chỉ lưu nội dung mà hợp đồng cho phép; có thể chỉ lưu reference/hash/ngày/decision,
không mặc định lưu full copyrighted response.

## 5. Security, review và chi phí

- ADMIN dựa current ACTIVE DB identity; không mở TEACHER bulk scope. Worker kiểm
  tra lại quyền trước stage ghi/có phí, không lưu JWT/cookie Admin để chạy nền.
- Provider credentials chỉ server-side; không đưa vào CSV, URL, browser, audit hay
  row errors. Chỉ public metadata/provenance đã sanitize được trả về Admin UI.
- URL source dùng HTTPS, không credential/query secret. Khi fetch asset sau này:
  allowlist host/provider, kiểm DNS/redirect từng hop, chặn private/loopback/link-local
  và cloud metadata, giới hạn bytes/time/decode; không fetch URL arbitrary từ CSV.
- Reuse upload intent → signed PUT → verify/seal → finalize DRAFT; hash/MIME/magic
  không chứng minh chất lượng decode hoặc copyright. Cần bounded decoder, dimension/
  duration và pronunciation/ảnh đúng nghĩa review. Không cấp APPROVED khi worker xong.
- **Approved managed media có thể được public gateway phục vụ ngay cả khi topic
  chưa publish**. DRAFT private; signed preview có TTL. Không diễn đạt “private đến
  lúc publish topic” vì code hiện tại không bảo đảm điều đó.
- Cần quota toàn hệ thống/provider và theo actor, không chỉ limiter in-memory theo
  IP hiện có. Reserve budget trước call, đối soát actual/cancel/unknown outcome;
  timeout có phí không được blind retry. Không cam kết provider exactly-once.
- Ước tính: billable characters theo quy tắc provider × đơn giá/SKU, cộng search
  calls, retries, bytes, storage và delivery costs khi đã biết. Hiển thị estimate
  và maximum reservation riêng; **không giả định còn free tier**. Không có R2 cost
  quote live trong lượt này. Budget alert không thay hard cap ở scheduler.
- Orphan pending: cleanup exact-key theo intent ownership/scope. Finalized/shared
  assets không được xóa bằng cancel; retention/takedown cần inventory dependency,
  audit và phê duyệt riêng. Retention raw staging đề xuất 7 ngày, summary/audit 90
  ngày chỉ là default cần owner chốt, hợp đồng ngắn hơn được ưu tiên.

## 6. Quyết định owner cần chốt

| Quyết định                                                      | Default đề xuất                                                   | Chặn phần nào                                                            |
| --------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Quyền của bộ text đầu tiên và evidence review                   | Self-authored/commissioned; không enrichment tự động              | Chặn nhập thật nếu chưa có quyền; không chặn parser bằng fixture tự viết |
| License ảnh và attribution bề mặt sử dụng                       | Self-owned, verified CC0/PD/CC BY; chưa bật SA/NC/ND              | Chặn provider ingestion/public approval tương ứng                        |
| Google terms cho deployment, locale/accent/voice và hard budget | TTS tắt đến khi duyệt; không dùng free-tier assumption            | Chặn TTS/call trả phí                                                    |
| Homograph/pronunciation variants                                | Giữ schema; ambiguous row cần quyết định, không merge âm thầm     | Chặn row mơ hồ, không toàn importer                                      |
| Retention, quyền takeover job và incident takedown              | Owner-scoped job, no takeover MVP; retention như mục 5 là đề xuất | Chốt trước vận hành persisted jobs                                       |

## 7. Evidence map và giới hạn kiểm chứng

| Nhận định                                                    | Evidence cụ thể                                                                                                                                                                                      | Mức bằng chứng                                                                                   |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Admin auth/origin và version/envelope                        | `src/auth/auth.guards.ts:AccessTokenGuard,AuthOriginGuard`; `src/admin/admin.guard.ts`; `src/config/configure-app.ts`; `src/common/http/api-response.ts,api-exception.filter.ts` (đều dưới apps/api) | **Verified — source**, không thử phiên Admin live                                                |
| Models/unique/collation                                      | `prisma/schema.prisma`; migrations content/editorial/media ghi trong audit 1B; `AdminService.canonicalHeadword`                                                                                      | **Verified — source/SQL**, applied DB/collation live **Unknown**                                 |
| Review/publish khác learning                                 | `PublicationService.topicIssues`; `learning.engine.ts:contentSnapshot,generateQuestions`; `publication.service.spec.ts`, `learning.engine.spec.ts`                                                   | **Verified — source/test definitions**; không chạy test mới                                      |
| Upload intent/finalize và private/public                     | `media.controller.ts`, `MediaService.create/finalize/preview/publicDownload/cancel`, `storage.provider.ts`; `media.service.spec.ts`, `storage.provider.spec.ts`                                      | **Verified — source**; real R2/CORS/IAM hiện tại **Unknown**                                     |
| Import/TTS/enrichment/job API                                | Schema, app module/routes, manifests và inventory backend đối chiếu audit 1B                                                                                                                         | **Not found**; các contract kèm theo là đề xuất                                                  |
| FreeDictionary/Oxford/MW/Commons/Openverse/Google docs       | URL ở mục 2, đọc tài liệu công khai 2026-10-20                                                                                                                                                       | **Verified — documentation** cho claim đã nêu; response/quota/quyền tài khoản cụ thể **Unknown** |
| Cambridge contract                                           | Official search-index snippets; direct FAQ 403/developer fetch error                                                                                                                                 | **Partially verified**; không đủ bật connector                                                   |
| Mọi asset cụ thể, account terms, pronunciation/CEFR accuracy | Không gọi data API hoặc tải asset                                                                                                                                                                    | **Unknown**, phải kiểm ở giai đoạn thực thi                                                      |
| 108/108 tests                                                | Audit 1B ghi 5 suites offline/fake/in-memory PASS                                                                                                                                                    | **Historical**; không phải kết quả chạy Prompt 02B                                               |

Không có tuyên bố DB/R2/browser/production integration PASS. Kết quả kiểm tra hai
tài liệu và phạm vi thay đổi được ghi trong API proposal; backlog triển khai cũng
ở tài liệu đó.
