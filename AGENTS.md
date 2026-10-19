# AGENTS.md — VocaStep coding rules

This file applies to Codex and other coding agents working in this repository.

## Product requirements

- Product name: **VocaStep**.
- Product descriptor: **A Vocabulary Learning Platform**.
- Main flow: sign in → choose a CEFR target level → browse recommended vocabulary/topics → complete the five activities in order → review results and words to practise.
- Supported levels in the UI: `PRE_A1`, `A1`, `A2`, `B1`, `B2`, `C1`, `C2`.
- The five activity types are fixed and ordered:
  1. `AUDIO_TO_WORD` — match audio with a written word.
  2. `WORD_TO_IMAGE` — match a written word with an image.
  3. `AUDIO_TO_IMAGE` — match audio with an image.
  4. `FILL_IN` — complete a word using the picture/context.
  5. `DICTATION` — listen and type the word.
- Roles: `STUDENT`, `TEACHER`, `ADMIN`. Do not rely on the UI alone for role checks.
- Teachers need classes, assignments, attendance, and student progress reports.

## Before changing code

1. Read `README.md`, [docs/UI_DESIGN_SYSTEM.md](./docs/UI_DESIGN_SYSTEM.md), [docs/UI_RESOURCES.md](./docs/UI_RESOURCES.md), and the other relevant files in `docs/`.
2. Inspect the existing source code and `package.json` before choosing packages or changing architecture.
3. Prefer small, reviewable changes. Do not rewrite working modules without a concrete reason.
4. If the repository's current implementation conflicts with these documents, describe the mismatch and make a minimal, safe change. Update the relevant documentation when a design decision changes.

## Engineering rules

- Use TypeScript with strict typing. Avoid `any`; explain any unavoidable use.
- Use clear, consistent names. API and database fields should use English names.
- Keep controllers thin. Put business logic in NestJS services and isolate persistence through Prisma.
- Validate all untrusted inputs on the server. Use DTO validation in NestJS.
- Enforce authorization in backend guards/services and verify record ownership/class membership.
- Never trust submitted score, correct-answer state, user ID, role, CEFR level, or class ownership from the client.
- Use Prisma migrations for schema changes. Check migration SQL for MySQL compatibility.
- Do not hardcode credentials, API keys, sample production data, or default admin passwords.
- Do not store access or refresh tokens in `localStorage`.
- Do not place uploaded user media on ephemeral production disk; use configured object storage.
- Keep audio/image alt text and accessible keyboard/touch alternatives for drag-and-drop activities.
- Follow `docs/UI_DESIGN_SYSTEM.md` for color, typography, spacing, cards, responsive layouts, component states and motion. Reuse design tokens; do not introduce arbitrary visual styles without a reason.
- Follow [docs/UI_RESOURCES.md](./docs/UI_RESOURCES.md) as the canonical policy for approved UI resources, component reuse, Lucide icons and dependency governance. Approval does not mean a resource is installed; verify manifests/source before use.
- Reuse the adopted shadcn/ui components in `apps/web/src/components/ui/` and Lucide React icons before creating another common control. Keep Radix-backed focus, keyboard, dialog and menu behavior; domain-specific learning interactions may remain custom when their accessible alternatives are preserved.
- Use UTC timestamps in storage; convert to the user's timezone in the UI.
- Do not log passwords, tokens, full authentication cookies, or unnecessary student data.

## Definition of done

- The change meets the requested behaviour and handles loading, empty, success, and error states.
- Permission checks are enforced server-side.
- Relevant unit/integration tests are added or updated.
- Formatting, linting, type-checking, and tests pass where configured.
- Database changes include a migration and safe seed/update strategy when applicable.
- Documentation and `.env.example` are updated when contracts or configuration change.
- No real secrets or personally identifiable sample data are committed.
