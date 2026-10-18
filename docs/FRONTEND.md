# Frontend Standards

## 1. Core choices

- Next.js App Router, React and TypeScript.
- Tailwind CSS for styling.
- shadcn/ui for common components where useful; retain a coherent design system rather than combining many UI libraries.
- React Hook Form + Zod for non-trivial forms.
- A typed API client around `fetch`. Add TanStack Query for client-side server-state caching and mutations when it materially simplifies the screen.
- dnd-kit for matching activities, while keeping touch, keyboard and click alternatives.

## 2. Visual design requirements

- Follow [`UI_DESIGN_SYSTEM.md`](./UI_DESIGN_SYSTEM.md) as the source of truth for VocaStep visual direction, color tokens, typography, spacing, cards, learner/teacher layout differences, responsive breakpoints and component states.
- Product direction: Friendly EdTech + Modern SaaS Dashboard + Card-based Learning UI. Keep learner pages friendly and visual; keep teacher/admin pages more restrained and data-oriented.
- Define reusable design tokens centrally and use them consistently across Tailwind/shadcn components. Avoid scattered arbitrary colors, radii and shadows.
- Every page must have clear content hierarchy, an obvious primary action, and appropriate loading, empty, error, success and disabled states.

## 3. Suggested folder structure

```text
apps/web/src/
├─ app/
│  ├─ (public)/
│  ├─ (auth)/
│  ├─ (learner)/
│  ├─ teacher/
│  └─ admin/
├─ components/
│  ├─ ui/
│  ├─ layout/
│  ├─ vocabulary/
│  ├─ activities/
│  └─ reports/
├─ features/
│  ├─ auth/
│  ├─ levels/
│  ├─ topics/
│  ├─ learning/
│  ├─ assignments/
│  └─ attendance/
├─ lib/
│  ├─ api-client.ts
│  ├─ auth.ts
│  ├─ validators/
│  └─ utils.ts
└─ types/
```

Group code by feature once it grows. Avoid putting all page logic into one component.

## 4. Rendering and state

- Prefer Server Components for read-oriented screens that do not require browser APIs.
- Use Client Components for drag/drop, audio playback, interactive forms and local activity state.
- Keep transient state (current selection, drag state, typed answer) local to the activity.
- Persist durable progress through the API. Do not rely on browser state alone to record a completed attempt.
- Display clear loading, empty, error, disabled and success states.
- Prevent double submission while an answer is being saved.

## 5. Activity interaction requirements

### Matching activities

- Make drag/drop work with mouse, touch and keyboard where supported.
- Offer a click-to-select then click-to-match alternative so the exercise is not impossible without dragging.
- Do not reveal the written word in `AUDIO_TO_IMAGE` before the answer is submitted.
- Use stable item IDs; do not use array indexes as long-lived identity.
- Randomize choices when generating a new attempt, but retain the generated question set for that attempt.

### Fill in

- Clearly mark missing characters and provide an accessible text input.
- On mobile, use the standard keyboard and avoid tiny individual input fields unless testing shows they work well.

### Dictation

- Play audio using a visible, keyboard-accessible control.
- Provide replay count only if the product's scoring policy needs it; do not block necessary replay for accessibility.
- Submit the typed response to the backend for scoring.
- Avoid sending the correct word to the browser before submission if the aim is an assessment.

## 6. Accessibility and responsive design

- Use semantic buttons and labels, visible focus states and sufficient color contrast.
- Never communicate correctness by color alone; include text/icon feedback.
- Design for small touch screens first for the activity canvas, while keeping teacher tables usable on desktop.
- Include image alternative text. Decorative images should have empty alt text.
- Respect reduced-motion preferences and do not make animation necessary for understanding an answer.

## 7. API and error handling

- Read API base URL from a public environment variable.
- Keep response types central and typed; do not scatter `as any` or repeated response casting throughout components.
- Handle 401, 403, 404, 409, 422 and 500 separately where the user needs different next actions.
- Never trust a role or score stored only in client state.

## 8. Implemented learner journey (Prompt 08)

The implemented URLs are `/login`, `/register`, `/levels`, `/topics`, and `/topics/[slug]`, grouped under `(auth)` and `(learner)` layouts. This prompt uses top-level learner URLs; the earlier `/app/...` outline is a future suggestion, not a second route tree. Activities, results, teacher/admin screens and profile-preference writes remain outside this slice.

UI text is Vietnamese, using the existing Geist Vietnamese subset, design tokens, native controls and shared helpers in `src/components`. These forms use native FormData and typed validation; React Hook Form/Zod, a query cache and a component library were not added for this slice. Nest DTO validation remains authoritative.

`src/lib/types.ts` mirrors the current public auth/catalogue DTOs. `contracts.ts` checks unknown response payloads before they enter typed state. `api-client.ts` unwraps the single success envelope, retains pagination, handles 204, applies a 15-second timeout and no-store fetching, and returns typed errors with safe validation details and request IDs. Public catalogue calls omit bearer tokens; `/auth/me` requires one. All calls include cookie credentials to the configured explicit API origin.

The only public setting is `NEXT_PUBLIC_API_BASE_URL`, with the existing localhost development default. It is baked into the browser bundle by Next; restart development or rebuild after changing it. Never put private API/JWT/database settings into public variables.

`AuthProvider` owns one `AuthSession`. Access tokens stay in memory. Bootstrap performs one coordinated refresh, then `/auth/me` without recursive refresh. Authenticated 401s get at most one coordinated refresh/retry; failures clear identity. Cookie operations are serialized within the session; supported browsers additionally coordinate tabs with Web Locks. Revision checks stop late responses restoring a logged-out identity. Authenticated login/register visitors return to the learner journey. Same-origin relative `next` paths are validated, rejecting protocol-relative, backslash and control-character paths. Frontend checks are navigation UX only; backend guards remain necessary.

Registration creates an account only, then redirects to login with a success message. Logout clears client identity even if the server cannot be reached; the UI explicitly says server revocation is unconfirmed and offers retry. Authentication defaults off: the UI reports disabled/unavailable auth and points developers to private API configuration instead of bypassing it.

`vocastep.target-level` is the only browser-storage key written by this implementation. It contains a plain CEFR code, never a credential or identity. Malformed values are ignored. Levels and topics load and validate the real seven-code catalogue before continuing; translated helper text is a separate keyed display map. The preference is device-local, is not synced to `learnerProfile.selectedCefrLevel`, and falls back to in-memory use if storage is unavailable.

Topics require a selected level and always submit that exact code. Search is explicitly submitted, trimmed and bounded to 100 characters; page size is 12 (preview: 20), with real page metadata. There is no cross-level fallback or invented vocabulary count on list cards. Detail displays the API's count and exact linked sense meanings, preserving API order and sense IDs. Only safe HTTPS media URLs with returned metadata render; native named audio controls, image alt text and load-error fallbacks are provided. Empty catalogues and hidden/unpublished 404s stay truthful. `useResource` ignores old responses after retry, query changes or unmount.

## 9. Frontend verification

- `pnpm --filter @vocastep/web test`: Playwright's Node runner executes core API/session/redirect/storage tests; no browser/server/database needed. Root `pnpm test` and `pnpm validate` include this group.
- Once per machine: `pnpm --filter @vocastep/web exec playwright install chromium`.
- `pnpm --filter @vocastep/web test:e2e`: builds production web with a child-process-only public test API URL, starts web on 3100 and test-only Nest auth servers on 3101/3102, runs Chromium tests and stops those processes. Ports must be free. The API's existing memory repository replaces persistence, so no DB or production credentials are involved. Catalogue responses are explicit browser fixtures matching Swagger and an API HTTP-test fixture; no production content is seeded.
- The browser build temporarily targets the test API. Run `pnpm build` (or `pnpm validate`) afterward before manually starting the ordinary application. Neither command edits an env file.
- Tests cover register/login, safe deep links, reload via HttpOnly refresh, disabled auth, anonymous/failed requests, local preferences, seven keyboard-selectable radios, exact-level empty topics, submitted search/pagination, preview/404/media failure and honest logout failure. The main journey is checked at 375, 768 and 1280px; screenshots contain only test catalogue content, with trace/video disabled.

This browser evidence validates the HTTP/controller/cookie contract with isolated in-memory persistence, not production deployment or a new DB-backed frontend verification. Real local API auth still requires private enablement/configuration, and real published content/media requires editorial preparation.
