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
