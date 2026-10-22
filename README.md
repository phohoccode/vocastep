# VocaStep — Technology Documentation

Bulk text import backend (Prompt 03A): xem [contract thực tế](./docs/BULK_IMPORT_API.md)
và [báo cáo triển khai/kiểm thử](./docs/BULK_IMPORT_IMPLEMENTATION_REPORT.md).

Bộ tài liệu định hướng công nghệ và quy ước phát triển cho **VocaStep — A Vocabulary Learning Platform**.

VocaStep là nền tảng học từ vựng tiếng Anh theo cấp độ CEFR, dành cho người mới bắt đầu, trẻ em và người muốn củng cố kiến thức căn bản. Mỗi chủ đề có 5 dạng bài cố định: Audio → Word, Word → Image, Audio → Image, Fill in và Dictation. Nền tảng còn có tài khoản học viên/giáo viên/quản trị viên, lớp học, giao bài, điểm danh và báo cáo kết quả.

## Tài liệu

| File                                                         | Nội dung                                                                   |
| ------------------------------------------------------------ | -------------------------------------------------------------------------- |
| [`AGENTS.md`](./AGENTS.md)                                   | Quy tắc dành cho Codex/AI coding agents khi làm việc trong repo            |
| [`docs/TECH_STACK.md`](./docs/TECH_STACK.md)                 | Công nghệ được chọn và lý do                                               |
| [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)             | Kiến trúc hệ thống, luồng dữ liệu và cấu trúc thư mục                      |
| [`docs/FRONTEND.md`](./docs/FRONTEND.md)                     | Quy ước frontend Next.js                                                   |
| [`docs/UI_DESIGN_SYSTEM.md`](./docs/UI_DESIGN_SYSTEM.md)     | Phong cách UI, design tokens, bố cục, responsive và trạng thái tương tác   |
| [`docs/UI_RESOURCES.md`](./docs/UI_RESOURCES.md)             | Nguồn UI được duyệt, vai trò, trạng thái cài đặt và quy tắc component/icon |
| [`docs/BACKEND.md`](./docs/BACKEND.md)                       | Quy ước backend NestJS                                                     |
| [`docs/DATABASE.md`](./docs/DATABASE.md)                     | Mô hình dữ liệu và quan hệ chính                                           |
| [`docs/LEARNING_ENGINE.md`](./docs/LEARNING_ENGINE.md)       | CEFR, đề xuất nội dung và 5 dạng bài                                       |
| [`docs/AUTH_SECURITY.md`](./docs/AUTH_SECURITY.md)           | Xác thực, phân quyền, bảo mật và quyền riêng tư                            |
| [`docs/API_CONVENTIONS.md`](./docs/API_CONVENTIONS.md)       | Quy ước REST API và ví dụ payload                                          |
| [`docs/TESTING_DEPLOYMENT.md`](./docs/TESTING_DEPLOYMENT.md) | Kiểm thử, biến môi trường và triển khai                                    |
| [`docs/ROADMAP.md`](./docs/ROADMAP.md)                       | Thứ tự triển khai các giai đoạn                                            |

## Công nghệ đề xuất

- **Frontend:** Next.js App Router, React, TypeScript, Tailwind CSS 4; shadcn/ui source, Radix UI và Lucide React đã được tích hợp vào web ở Prompt 16. Xem [UI_RESOURCES.md](./docs/UI_RESOURCES.md) để biết component và dependency hiện có.
- **Backend:** NestJS, TypeScript, REST API.
- **Database:** MySQL và Prisma ORM.
- **Tương tác kéo thả:** dnd-kit; cung cấp thao tác thay thế bằng chạm/click cho thiết bị di động và khả năng truy cập.
- **Validation:** Zod ở frontend; `class-validator`/`class-transformer` ở backend.
- **Media:** lưu ảnh và audio tại object storage tương thích S3, không lưu file tải lên trực tiếp trên filesystem của server production.
- **Testing:** Jest cho backend, React Testing Library cho giao diện và Playwright cho luồng end-to-end quan trọng.

Đây là lựa chọn khởi đầu, không phải yêu cầu phải giữ nguyên trong mọi trường hợp. Dùng phiên bản ổn định tương thích của các package tại thời điểm khởi tạo; kiểm tra tài liệu chính thức trước khi nâng cấp.

## Định hướng giao diện

VocaStep dùng phong cách **Friendly EdTech + Modern SaaS Dashboard + Card-based Learning UI**. Hãy đọc [`docs/UI_DESIGN_SYSTEM.md`](./docs/UI_DESIGN_SYSTEM.md) trước khi xây dựng hoặc chỉnh sửa giao diện. Học viên được thiết kế thân thiện và giàu tính trực quan; dashboard giáo viên ưu tiên khả năng đọc dữ liệu và thao tác hiệu quả.

## Quy tắc quan trọng

1. `CEFR level mục tiêu` không được coi là kết quả đánh giá năng lực thực tế. Học viên có thể tự chọn level và đổi level sau này.
2. Một nghĩa từ vựng có thể thuộc level khác với nghĩa khác của cùng một từ. Mô hình dữ liệu phải phân biệt từ và nghĩa.
3. Kết quả mỗi lần làm bài cần được lưu thành dữ liệu có cấu trúc để giáo viên xem lịch sử, không chỉ lưu điểm tổng cuối cùng.
4. Không tin dữ liệu điểm số do frontend gửi lên. Backend phải tự kiểm tra đáp án và tính điểm.
5. Không đưa secret, mật khẩu mặc định, refresh token hoặc thông tin cá nhân nhạy cảm vào mã nguồn/log.
6. Không dùng `prisma db push` để thay thế migration trên production. Dùng migration có kiểm soát.

## Chạy monorepo foundation

Repo hiện có `apps/web` (Next.js App Router, React, TypeScript, Tailwind CSS) và `apps/api` (NestJS REST API). Trang chủ giới thiệu sản phẩm; API có health cùng register/login/refresh/logout/me (auth bật qua cấu hình). Health không phụ thuộc database. Frontend đã có luồng learner đăng nhập → chọn CEFR → chủ đề → xem trước từ vựng ở Prompt 08; các hoạt động học, lớp học và báo cáo vẫn là phần tiếp theo.

Runtime đã kiểm tra: Node.js **22.13.1** (ghim trong `.nvmrc`) và pnpm **10.34.5** (`packageManager`). Giữ Node 22 LTS; không cần thay đổi Node toàn máy. Các app có TypeScript strict mode. Phiên bản package chính được giữ trong manifest và toàn bộ dependency graph trong một `pnpm-lock.yaml` tại root.

Chạy các lệnh sau từ thư mục root trong PowerShell hoặc terminal khác:

```sh
pnpm install
pnpm dev
```

Hoặc mở hai terminal riêng và chạy `pnpm dev:web`, `pnpm dev:api`. Dừng bằng `Ctrl+C` trong terminal đã khởi chạy.

- Web: <http://localhost:3000>.
- API health: <http://localhost:3001/api/v1/health>, trả về `success`, `message` và `data.status: "ok"`. Health chỉ xác nhận API process đang phản hồi.
- `pnpm build`: production build cả hai app.
- `pnpm lint`: ESLint cả hai app, không tự sửa file.
- `pnpm typecheck`: kiểm tra TypeScript cả hai app (web tạo Next route types trước).
- `pnpm test`: Jest unit tests và HTTP integration tests của API, sau đó core frontend tests. `pnpm --filter @vocastep/web test:e2e` chạy browser journey bằng API Nest test-only trong bộ nhớ (cổng 3100–3102), không dùng database hay credentials thật; xem `docs/FRONTEND.md`.
- `pnpm format:check` / `pnpm format`: kiểm tra / sửa định dạng source và cấu hình; giữ nguyên các đặc tả trong `docs/` và `AGENTS.md`.
- `pnpm validate`: Prisma schema/migration check → format check → lint → typecheck → test → build, dừng khi một bước thất bại. API tự generate Prisma client trước dev/build/typecheck/test.
- `pnpm media:smoke:r2`: opt-in storage-only R2 smoke; requires explicit process enable and a permitted test prefix, never inferred production storage. Missing config is BLOCKED, not PASS. See [MEDIA_STORAGE.md](./docs/MEDIA_STORAGE.md) for setup, exact-object cleanup and browser CORS limits.
- Sau build: `pnpm --filter @vocastep/web start` và `pnpm --filter @vocastep/api start:prod` chạy riêng hai dịch vụ.

Không cần tạo `.env` để chạy health mặc định local. `apps/web/.env.example` mô tả `NEXT_PUBLIC_API_BASE_URL`; `apps/api/.env.example` mô tả DB/auth và cấu hình runtime. Giữ nguyên `.env` hiện hữu; chỉ đặt cấu hình riêng tư cần thiết qua môi trường/IDE. Next/Nest đọc file trong thư mục app; các lệnh root filter đã chạy đúng thư mục. Local mặc định dùng cổng `3000`/`3001` và CORS origin `http://localhost:3000` có credentials. Production yêu cầu `WEB_ORIGIN` HTTPS cụ thể, không wildcard. API kiểm tra môi trường/port/auth khi khởi động; web kiểm tra public API URL khi nạp cấu hình. Không đặt secret vào biến `NEXT_PUBLIC_`.

Scaffold được tạo bằng `create-next-app@16.4.2` và `@nestjs/cli@11.0.10` với `--skip-install` rồi cài tại workspace root. CLI Nest 12 gặp lỗi ESM `ERR_REQUIRE_CYCLE_MODULE` trên Node 22.13.1; dùng dòng Nest 11 ổn định tương thích thay vì đổi Node hệ thống. Registry gắn Prisma 8 RC vào tag `latest`; Prompt 03 chọn bản ổn định 7.10.1 có hỗ trợ Node `^22.12`. Không thêm shadcn/ui hay thư viện tính năng khi chưa dùng.

Prompt 03 bổ sung Prisma **7.10.1** + MySQL provider và generated client ở `apps/api/src/generated/prisma` (thư mục build không đưa vào source control), cùng Prisma config và migration SQL offline. `DATABASE_URL` là tuỳ chọn cho foundation/liveness; khi dùng Prisma service phải là MySQL URL hợp lệ. Migration đầu chỉ tạo các bảng User/LearnerProfile/RefreshTokenSession/AuditLog và enum CEFR cần cho Prompt 04; content, learning, classroom và attendance được thêm ở các prompt tương ứng. Không có seed user/admin.

API contract dùng success interceptor, centralized exception filter, request ID và Swagger. `error.details` luôn là mảng (rỗng nếu không phải validation); validation chỉ trả field/code/message an toàn. Swagger ở `/api/docs` và `/api/docs-json` mặc định bật development/test, tắt production và có thể điều khiển bằng `SWAGGER_ENABLED`.

`@nestjs/config` dùng bản 4.0.2 tương thích Nest 11 và Jest trên Node 22; thử bản 12 đã gặp lỗi ESM trong HTTP integration tests trước khi được thay bằng bản này. pnpm có thể báo bỏ qua install script tùy chọn của `@parcel/watcher`, Prisma engines hoặc `@scarf/scarf`; lint, tests, build và dev server đã được kiểm tra trên Windows với cấu hình đó. Font Geist do `next/font/google` tải lúc build (có subset tiếng Việt), nên lần build đầu cần truy cập nguồn font.

Các lệnh Prisma tại root: `pnpm prisma:validate`, `pnpm prisma:generate`, `pnpm prisma:check-migration` đều chạy offline, không cần DB. Từ Prompt 32A, `pnpm prisma:status` dùng cùng guard với `db:status`: yêu cầu `DATABASE_URL_TEST` và xác nhận target test, không lấy ngầm URL từ `.env`. CLI có truy cập DB phải đi qua runner local đã xác minh target; xem [LOCAL_DATABASE.md](./docs/LOCAL_DATABASE.md). Prompt 05 đã deploy hai migration và chạy DB tests trên **XAMPP MariaDB 10.4.32 / `vocastep_dev`** sau khi xác minh DB rỗng và được phép sử dụng. **Chưa chạy trên Oracle MySQL 8.4**. Chi tiết migration nằm trong [DATABASE.md](./docs/DATABASE.md). Kết luận release hiện tại nằm trong [PRODUCTION_READINESS_AUDIT.md](./docs/PRODUCTION_READINESS_AUDIT.md).

CI chạy các kiểm tra workspace, Prisma offline và build, không deploy; workflow chưa chạy trên GitHub vì chưa cấu hình remote/push. Xem [API_CONVENTIONS.md](./docs/API_CONVENTIONS.md) cho contract và [ADR lifecycle](./docs/decisions/0001-learning-session-lifecycle.md) cho quyết định session/attempt. Tài liệu `docs/IMPLEMENTATION_PLAN.md` giữ snapshot audit và thêm delivery notes để phân biệt kế hoạch với phần đã triển khai.

Admin có thể đọc trạng thái tích hợp qua `GET /api/v1/admin/integrations/status`
(yêu cầu ADMIN hiện hành). `configured` không đồng nghĩa provider đang hoạt động;
không có health evidence thì trạng thái là `UNKNOWN`. Backend không tự cấp dữ liệu
synthetic cho UI khi thiếu cấu hình; synthetic adapter chỉ được inject trong test
harness riêng. Contract/error mapping cho frontend: [Stage 5 real-data contract](./docs/STAGE5_REAL_DATA_BACKEND_CONTRACT.md).

## Learner frontend (Prompt 08)

Open `/register` to create a STUDENT account, then `/login` → `/levels` → `/topics` → `/topics/[slug]`. Registration does not establish a session. Learner UI uses Vietnamese and the existing design tokens; activities/scoring/classroom/admin UI are not part of this journey.

Web reads `NEXT_PUBLIC_API_BASE_URL` from the existing public configuration (restart/rebuild after a change). API auth remains disabled by default: privately configure `AUTH_ENABLED`, `JWT_ACCESS_SECRET` and the existing API prerequisites described in [AUTH_API.md](./docs/AUTH_API.md). `WEB_ORIGIN` must match the browser's web origin, with credentialed requests and the existing same-site cookie arrangement. No real `.env` was changed by this frontend task.

Access tokens stay in memory. Reload uses the HttpOnly refresh cookie; browser storage contains only the device-local CEFR code, not a synced profile preference. Topics use the selected level exactly; an empty catalogue is expected while real content remains DRAFT. No published content or media was fabricated/seeded for the product UI.

Core web tests run in `pnpm test`/`pnpm validate`. Install Chromium once with `pnpm --filter @vocastep/web exec playwright install chromium`, then run `pnpm --filter @vocastep/web test:e2e`. This command builds web against isolated test API servers on ports 3100–3102 and runs the browser checks. Run `pnpm build` or `pnpm validate` afterward to restore an ordinary build before manual startup. See [FRONTEND.md](./docs/FRONTEND.md) for routes, session lifecycle, media/error behavior and verification boundaries.

## Tài liệu tham khảo chính thức

- [Next.js App Router](https://nextjs.org/docs/app)
- [NestJS Documentation](https://docs.nestjs.com/)
- [Prisma ORM](https://www.prisma.io/docs)
- [Tailwind CSS](https://tailwindcss.com/docs)
- [dnd-kit React Quickstart](https://dndkit.com/react/quickstart/)
- [Council of Europe — CEFR](https://www.coe.int/en/web/common-european-framework-reference-languages)
- [English Vocabulary Profile](https://englishprofile.org/)

## Kiểm tra MySQL local (Prompt 04)

Workflow dành riêng cho DB test nằm trong [LOCAL_DATABASE.md](./docs/LOCAL_DATABASE.md). Compose ghim MySQL 8.4.7, chỉ mở `127.0.0.1:3307`, DB `vocastep_local_test`; `.env.mysql.example` chỉ có trường mật khẩu rỗng. Task không tạo file env thật; file env hiện hữu được giữ nguyên.

Sau khi xác minh target local mới/rỗng và cấu hình biến môi trường riêng tư: `pnpm prisma:generate`, `pnpm db:migrate`, `pnpm db:status`, `pnpm db:test`. Các lệnh yêu cầu `DATABASE_URL_TEST` và xác nhận `VOCASTEP_DB_TEST_DISPOSABLE=vocastep_local_test`; không lấy URL của API làm mặc định. `pnpm db:start`/`pnpm db:stop` chỉ quản lý service Compose `mysql-test`, giữ nguyên volume. Đọc hướng dẫn trước khi khởi chạy.

Prompt 04 chưa được phép dùng XAMPP, nên báo cáo lúc đó là BLOCKED. Prompt 05 đã cho phép và xác minh `vocastep_dev` rỗng trên MariaDB local; deploy/status và DB tests đã PASS. Docker Engine vẫn tắt nên MySQL 8.4 chưa được xác minh. `pnpm validate` và CI vẫn không cần DB; health không query Prisma.

## Public CEFR and content API (Prompt 06)

The API exposes public `GET /api/v1/cefr-levels`, `/topics`, `/topics/:slug` and `/topics/:slug/vocabulary-preview`. Catalogue reads return published content only, filter exactly by an optional selected CEFR level, and use the standard envelope/pagination contract. Vocabulary is linked to sense-specific meanings; unapproved media and storage keys are omitted. Development seed is guarded to XAMPP with `VOCASTEP_XAMPP_CONFIRMED=vocastep_dev` and remains DRAFT: `pnpm db:seed:xampp`. See [API_CONVENTIONS.md](./docs/API_CONVENTIONS.md), [DATABASE.md](./docs/DATABASE.md) and [LOCAL_DATABASE.md](./docs/LOCAL_DATABASE.md).

## Authentication API (Prompt 05)

API có `POST /api/v1/auth/register`, `/login`, `/refresh`, `/logout` và `GET /api/v1/auth/me`. Public signup chỉ tạo STUDENT; mật khẩu dùng Argon2id, access JWT ngắn hạn, refresh token chỉ trong HttpOnly cookie và lưu hash trong DB. Rotation/replay/concurrent refresh được kiểm tra với Prisma thật. Mọi auth POST yêu cầu Origin khớp `WEB_ORIGIN`.

Auth mặc định tắt; bật bằng `AUTH_ENABLED=true` và cung cấp riêng tư `JWT_ACCESS_SECRET` ít nhất 32 byte, không có secret mặc định. Task không sửa `.env` thật hay tạo account mẫu. Xem [AUTH_API.md](./docs/AUTH_API.md) cho contract/cookie/CSRF/rate-limit và [LOCAL_DATABASE.md](./docs/LOCAL_DATABASE.md) cho lệnh XAMPP riêng: `pnpm db:migrate:xampp`, `pnpm db:status:xampp`, `pnpm db:test:xampp` với `VOCASTEP_XAMPP_CONFIRMED=vocastep_dev`.

## Admin content API (Prompt 07)

ADMIN-only backend authoring/review/publication APIs are available for topics, exact vocabulary senses, membership/order and media metadata. Publishing requires at least five matching-level senses with reviewed image/audio and editorial source/licence/alt/locale metadata. Published dependencies must be explicitly unpublished before edits. The existing auth flag remains off by default; no admin account or secret is seeded. See [ADMIN_CONTENT_API.md](./docs/ADMIN_CONTENT_API.md) for all 23 routes, input/lifecycle/error contracts and local test prerequisites.

## Learning Session and Five-Activity API (Prompt 09)

**Prompt 10 verification:** all five migrations and 29 DB tests now pass on the separate XAMPP MariaDB 10.4.32 database `127.0.0.1:3306/vocastep_learning_engine_test`. The original `vocastep_dev` and its guard remain untouched. Use the [isolated workflow](./docs/LOCAL_DATABASE.md); see the [verification record](./docs/LEARNING_DATABASE_VERIFICATION.md) for schema audit, seven Learning scenarios, commands and limits. Oracle MySQL 8.4 remains unverified. The Prompt 09 notes below retain their historical context.

The backend now contains protected topic-run sessions, distinct activity retries, persisted shuffled questions, server-only answer checking, append-only responses and first-response scores for AUDIO_TO_WORD ? WORD_TO_IMAGE ? AUDIO_TO_IMAGE ? FILL_IN ? DICTATION. It preserves the existing frontend journey; interactive activity/results screens remain future work. See [LEARNING_API.md](./docs/LEARNING_API.md) for all seven routes, DTO/result shapes, sequence/scoring, media eligibility and stale-content recovery.

The additive learning migration is created and checked offline, but **not applied**: guarded verification of the existing MariaDB10.4.32 vocastep_dev found two users, so deploy was refused. Status/test prerequisites failed and the four new DB scenarios did not execute. Existing accounts/content and all old migrations are preserved. Configure/prepare an appropriately safe target through the documented workflow before using the new persistence API; do not delete records or weaken guards for tests. Real licensed/approved opaque-named learning assets and separate MySQL8.4/production verification remain follow-up gates.

## Private media storage (Prompt 18)

Admin Media Studio supports configured S3-compatible image/audio uploads, private previews and the existing human review workflow. The API verifies ownership/expiry, file bytes, MIME, SHA-256 and format signature before creating DRAFT media. See [MEDIA_STORAGE.md](./docs/MEDIA_STORAGE.md) for R2 setup, server-only variables, CORS, approved delivery and scoped cleanup. Apply the additive media migration on a verified target before using the updated media queries. Live storage is not configured or verified by the automated suite; tests use a fake object provider, a separate guarded MariaDB schema and mocked browser storage requests.

## UI stack (Prompt 16)

The existing Next.js web app uses Tailwind CSS 4 with project-owned shadcn/ui source configured by `apps/web/components.json` and the explicit Radix preset. Shared controls live in `apps/web/src/components/ui/`; `@/lib/utils` provides `cn`. Lucide React is the functional icon family used across landing, auth, learner, Learning and Admin routes. Add only feature-justified components with `pnpm dlx shadcn@latest add <component> -c apps/web`; do not scaffold another app or copy the full catalog.

## Assignments API (Prompt 28A)

The backend now supports teacher-owned draft/publish/archive assignments, owned
classroom/direct student targets, learner start/resume and server-derived results.
See [ASSIGNMENTS_API.md](./docs/ASSIGNMENTS_API.md) and
[ADR 0002](./docs/decisions/0002-assignment-lifecycle-retries-and-results.md) for the
frontend handoff and lifecycle. This adds no frontend or production rollout.
The new migration was verified only on its isolated MariaDB test database;
shared dev requires a separate data-preserving migration rollout. Root validation
currently stops on pre-existing frontend format issues; backend validation and
real DB evidence are recorded in the implementation plan.
