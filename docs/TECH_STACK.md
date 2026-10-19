# Technology Stack

## 1. Chosen stack

| Layer | Technology | Reason |
|---|---|---|
| Frontend framework | Next.js App Router + React | Component-based UI, routing, layouts and good support for content pages |
| Language | TypeScript | Shared language across frontend and backend; catches many mistakes before runtime |
| Styling | Tailwind CSS | Fast, consistent responsive styling |
| UI components / behavior | Approved: project-owned shadcn/ui source + Radix primitives where suitable; not yet adopted in web | See [UI_RESOURCES.md](./UI_RESOURCES.md) for verified status and selection policy; reuse current project components first |
| UI icons | Approved future default: Lucide React (`lucide-react`); not installed | Consistent product icons; naming, accessibility and usage policy in [UI_RESOURCES.md](./UI_RESOURCES.md) |
| Drag-and-drop | dnd-kit React API if a future interaction needs it; current activities use native dragging | Preserve tap/click/keyboard alternatives; see implemented behavior in [FRONTEND.md](./FRONTEND.md) |
| Forms | React Hook Form + Zod | Manage form state and reusable client-side validation |
| API state | Native `fetch` wrapped in a typed API client; add TanStack Query where caching/revalidation is useful | Avoid unnecessary dependencies while supporting server-state needs |
| Backend | NestJS REST API | Modular server structure, dependency injection, guards, validation and testing |
| ORM | Prisma ORM | Typed database access and schema migrations |
| Relational database | MySQL | Fits users, classes, assignments, vocabulary, sessions and reports |
| Authentication | Short-lived JWT access token + rotating refresh token in secure HttpOnly cookie | Separate authorization from UI; avoid browser local storage for tokens |
| Validation | NestJS DTOs + `class-validator`/`class-transformer` | Validate incoming API requests at the server boundary |
| Media storage | S3-compatible object storage (e.g. Cloudflare R2 or AWS S3) | Store vocabulary audio/images independently from the API server |
| Unit/integration tests | Jest for NestJS; React Testing Library for UI | Validate business logic and interaction behaviour |
| End-to-end tests | Playwright | Verify complete sign-in → study → result and teacher workflows |
| Package manager | pnpm workspaces for a monorepo | One repository with separate deployable frontend/backend apps |

## 2. Runtime and package versions

The table records selected technologies, including optional future choices; it is not an installation inventory. [UI_RESOURCES.md](./UI_RESOURCES.md) is the canonical UI resource/reference/status document. Current forms use native FormData and typed validation; React Hook Form/Zod and dnd-kit have not been added to web.

- Use an actively supported Node.js LTS release that satisfies the requirements of the selected Next.js, NestJS and Prisma versions.
- Pin the chosen Node.js version in the repository (for example `.nvmrc` or a documented container image).
- Commit the lockfile. Do not install unpinned package versions in CI.
- Select mutually compatible stable package versions during project initialization. Re-check official migration notes before major upgrades.
- Do not assume an older dnd-kit API is interchangeable with the current `@dnd-kit/react` API. Follow one API generation consistently.

## 3. Architecture decision

Use a monorepo with separately deployable apps:

```text
vocastep/
├─ apps/
│  ├─ web/                 # Next.js
│  └─ api/                 # NestJS + Prisma
├─ docs/
├─ AGENTS.md
├─ README.md
├─ package.json
└─ pnpm-workspace.yaml
```

Keep frontend and backend as separate runtime services even when they live in one repository. The frontend must call the backend API for protected business operations. Do not make direct browser-to-database connections.

## 4. Not included in the MVP

- Redis/BullMQ: add only when scheduled jobs, queues or high-volume notifications require it.
- Microservices: a modular monolith is sufficient for the first version.
- AI-generated recommendations: start with deterministic, testable rules based on level, topic, mastery and assignments.
- Real-time sockets: ordinary REST endpoints are sufficient for initial reports and attendance. Add WebSocket/SSE only for a proven live-update requirement.
- Native mobile app: make the web app responsive first.

## 5. Deployment direction

- Web: deploy to a platform that supports the chosen Next.js features, or run in a container.
- API: deploy as a separate Node.js service/container on a managed platform or VPS.
- Database: managed MySQL is preferable to keeping the only production database on the same small VPS as the application.
- Images/audio: object storage with public or signed URLs according to the asset's privacy.
- Use HTTPS, environment-specific secrets and database backups.

## 6. Official references

- [Next.js App Router](https://nextjs.org/docs/app)
- [NestJS documentation](https://docs.nestjs.com/)
- [Prisma documentation](https://www.prisma.io/docs)
- [Tailwind CSS documentation](https://tailwindcss.com/docs)
- [dnd-kit React Quickstart](https://dndkit.com/react/quickstart/)
