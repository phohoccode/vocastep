# Stage 4 — Source/license decisions

## 04C-A update — verified 2026-10-21

Quyết định04A bên dưới là snapshot trước HTTP adapters. Hiện Free Dictionary/Oxford/Cambridge **API_INTEGRATED=true trong code**, nhưng không provider nào được live-tested hoặc cấp phép thật trong lượt04C-A. Người dùng chọn **chỉ test HTTP giả lập, chưa xác nhận quyền live**; giữ LIVE_ENABLED=false và toàn bộ operator approvals=false trong defaults mới. Fake keys/approval evidence trong test fixtures không phải access grant/license thật.

| Provider | API_INTEGRATED | LIVE_TESTED | ACCESS_GRANTED | DISPLAY_ALLOWED | CACHE_ALLOWED | PERSIST_ALLOWED | REDISTRIBUTE_ALLOWED | COMMERCIAL_ALLOWED | REVIEWED_BY | EVIDENCE_URL | REVIEWED_AT |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Free Dictionary | YES, real GET adapter | NO, user opted out | UNKNOWN (public/no key, chưa có xác nhận dùng thật) | UNKNOWN | UNKNOWN, runtime no-cache | UNKNOWN, runtime blocked | UNKNOWN, runtime blocked | UNKNOWN | Codex: technical review; owner approval pending | [site](https://dictionaryapi.dev/), [official repo](https://github.com/meetDeveloper/freeDictionaryAPI) | 2026-10-21 |
| Oxford | YES, v2 headers/entries | NO | UNKNOWN, credentials absent | UNKNOWN, subject to plan/use-case | RESTRICTED, cần scope lưu cụ thể | UNKNOWN, runtime blocked | UNKNOWN, runtime blocked | UNKNOWN, subject to contract | Codex: technical review; owner approval pending | [getting started](https://developer.oxforddictionaries.com/documentation/getting_started), [terms](https://developer.oxforddictionaries.com/api-terms-and-conditions), [FAQ](https://developer.oxforddictionaries.com/faq) | 2026-10-21 |
| Cambridge | YES, discovery/search/getEntry | NO | UNKNOWN, key/approval/dataset absent | UNKNOWN, subject to approval | RESTRICTED, ordinary terms không cho store | UNKNOWN, cần negotiated license; runtime blocked | UNKNOWN, runtime blocked | UNKNOWN | Codex: technical review; owner approval pending | [about](https://dictionary-api.cambridge.org/api/about), [FAQ](https://dictionary-api.cambridge.org/api/faq), [spec](https://dev.eim-ciip-cambridge.org/api/specification) | 2026-10-21 |

Các URL Oxford getting-started và terms đọc được; credentials chỉ do operator đăng ký/cấp. FAQ Oxford nói cache/save/offline thuộc Enterprise; generic API access/Sandbox không chứng minh quyền persist cho VocaStep. Không tự ký/đồng ý terms thay operator, không dùng noncommercial research permission làm commercial data approval. Giá/quota gói thực tế vẫn UNKNOWN.

Cambridge about/FAQ trực tiếp403 và developer spec trực tiếp502 ở lần đọc, nhưng official search index cung cấp FAQ/spec: Accept JSON, accessKey header, format html/xml cho entryContent, datasetCode từ getDictionaries; storage cần thỏa thuận riêng. Đây là bằng chứng contract kỹ thuật, không phải approval/account access. Không thay bằng scrape website. Supported markup được test bằng nội dung tự dựng; actual licensed payload vẫn cần kiểm thử khi có key/quyền.

Free site public và code GPL3 không đủ chứng minh data persistence/redistribution/commercial scope. Không sao chép payload online vào fixture. Lookup tạm chỉ mở khi operator bật live và attests quyền lookup với reference/reviewer/time; không suy quyền lưu. Apply đòi scope persist+redistribute+commercial cùng evidence được người có thẩm quyền xác nhận; defaultUNKNOWN/false. Các attestation ENV không cấp quyền pháp lý mới.

Backend lookup-only không cache/persist text: POST response transient + no-store/private, ledger candidates SQL NULL, refresh/replay không dựng lại text. EDIT trên row lookup-only cũng blocked. Nội dung Admin biên soạn độc lập dùng proposal MANUAL riêng và declaration/evidence, không được sao chép/biên dịch content thiếu quyền rồi nhận tự biên soạn. Không cung cấpVI/CEFR nếu response/permission không có; hiện cả ba mapper để unavailable.

Chi tiết [setup](./STAGE4_LIVE_PROVIDER_SETUP.md), [API contract](./STAGE4_LIVE_PROVIDER_API_CONTRACT.md). Phần04A dưới đây giữ lịch sử, code gate/capability mới ở04C-A thay phần mô tả chỉ có synthetic.

## 04A snapshot

Verified 2026-10-21, chỉ đọc tài liệu chính thức, không gọi dictionary data API. Đây là quyết định kỹ thuật fail closed, không thay tư vấn pháp lý/phê duyệt của chủ quyền. Không có keys, hợp đồng, ngân sách hoặc cấp phép kết nối thật. External calls OFF trong toàn bộ lượt này.

| Nguồn / terms | Display/cache/persist/redistribute/commercial | Attribution/key/quota/price | Decision |
|---|---|---|---|
| Synthetic tự viết trong repo | Local/test display + persist/review được phép; không xuất bản cho học viên, không bằng chứng từ điển/CEFR thật | SYNTHETIC_TEST_ONLY; không key/chi phí; giới hạn runner nội bộ | APPROVED chỉ local/test bật rõ |
| [Free Dictionary](https://dictionaryapi.dev/), [official code](https://github.com/meetDeveloper/freeDictionaryAPI) | Trang public/free và GPL-3.0 của code không chứng minh quyền dữ liệu, lưu hoặc phân phối thương mại. Tất cả quyền nội dung chưa xác minh | Không key; quota/price/content attribution chưa đủ bằng chứng | UNVERIFIED, disabled |
| [Oxford FAQ](https://developer.oxforddictionaries.com/faq), [terms](https://developer.oxforddictionaries.com/api-terms-and-conditions?tab=commercial) | FAQ chỉ cho cache/save/offline dưới Enterprise; chưa có hợp đồng cho VocaStep. Display/redistribution/commercial phải theo gói/terms cụ thể | App ID/key; branding theo hợp đồng. Sandbox 500 calls hạn chế; production quota/price chưa được cấp | RESTRICTED, disabled |
| [Merriam-Webster terms](https://www.dictionaryapi.com/info/terms-of-service), [developer](https://www.dictionaryapi.com/) | Free noncommercial không cấp quyền thương mại hoặc bulk cache. Automated/recorded queries cần chấp thuận bằng văn bản; persistence/redistribution cần xác nhận hợp đồng | Key; tối đa 1000/day/reference work, 2 reference works theo free terms; commercial đàm phán, logo theo policy | RESTRICTED, disabled |
| [Cambridge FAQ](https://dictionary-api.cambridge.org/api/faq), [licensing](https://dictionary.cambridge.org/license.html) | FAQ trực tiếp trả 403; chưa đọc đủ terms hiện hành. Không suy quyền display/cache/persist/redistribute/commercial | Key/license đàm phán; quota/price/attribution chưa xác minh | UNVERIFIED, disabled |
| [EVP terms](https://englishprofile.org/?menu=evp-terms-of-use), [contact](https://englishprofile.org/?menu=contact-us) | Truy xuất hiện tại không trả nội dung; quyết định Stage 2 ghi hạn chế personal noncommercial và không cấp license commercial. Không scrape; chưa có quyền tái sử dụng | Không feed CEFR/key được cấp; attribution/quota/price chưa xác minh | REJECTED cho ingestion hiện tại |

Không coi định nghĩa tiếng Anh là quyền dịch hoặc là dữ liệu VI/CEFR. Provider chưa được duyệt trả `PROVIDER_NOT_APPROVED` trước lookup/persistence. Không lưu raw payload hoặc text từ các nguồn này. Muốn mở live cần phê duyệt riêng đúng use-case, quyền display/cache/persist/redistribute/commercial và thời hạn, attribution, credentials đúng môi trường, quota/budget và kiểm thử tích hợp riêng. Không có cờ client nào thay thế được phê duyệt này.
