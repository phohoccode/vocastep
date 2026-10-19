# Approved UI resources — VocaStep

This is the canonical policy for UI resource selection, dependency status and icon use. [UI_DESIGN_SYSTEM.md](./UI_DESIGN_SYSTEM.md) remains the authority for visual tokens and design; [FRONTEND.md](./FRONTEND.md) covers frontend structure and behavior. These resources complement one another: styling/layout, project-owned components, accessible interaction primitives and icons have different responsibilities.

## Resources and verified status

Status checked on 2026-10-19 against the [web manifest](../apps/web/package.json), root/API manifests, [lockfile](../pnpm-lock.yaml), installed web dependency list and source tree. Prompt 16 adopted the minimum Radix preset components required by the existing routes; approval is not an instruction to copy the entire catalog.

| Resource | Role in VocaStep | When to use | Official documentation (primary) | Wappalyzer reference | Installation status |
|---|---|---|---|---|---|
| Tailwind CSS | Default utility styling and responsive layout | Layout, spacing, typography, token colors and component states | [Tailwind docs](https://tailwindcss.com/docs) | [Tailwind overview](https://www.wappalyzer.com/technologies/ui-frameworks/tailwind-css/) | **Verified installed** in web: manifest `^4`, resolved 4.3.3; imported by `globals.css` |
| shadcn/ui | Project-owned source for common application components | Reuse `src/components/ui/`; add only a feature-justified component and customize it with VocaStep tokens | [shadcn/ui for Next.js](https://ui.shadcn.com/docs/installation/next), [components](https://ui.shadcn.com/docs/components) | [shadcn/ui overview](https://www.wappalyzer.com/technologies/ui-frameworks/shadcn-ui/) | **Adopted** with `components.json`, Radix preset, and the minimum source files used by current routes |
| Radix UI Primitives | Accessible, unstyled behavior and interaction primitives behind the adopted source | Dialog, menu, sheet, tooltip, progress, slot and related behavior; preserve the official focus/dismissal patterns | [Radix introduction](https://www.radix-ui.com/primitives/docs/overview/introduction), [Dialog](https://www.radix-ui.com/primitives/docs/components/dialog) | [Radix overview](https://www.wappalyzer.com/technologies/ui-frameworks/radix-ui/) | **Adopted** through the explicit `radix-ui` web dependency; no direct duplicate primitive package was added |
| Lucide / `lucide-react` | Standard functional icon family | Individual named icons for navigation, actions, status, media and five activities; pair unclear icons with text | [Lucide React docs](https://lucide.dev/guide/react/) | [Lucide overview](https://www.wappalyzer.com/technologies/font-scripts/lucide/) | **Adopted** and visibly used across landing, auth, learner, Learning and Admin routes |

[Wappalyzer UI frameworks overview](https://www.wappalyzer.com/technologies/ui-frameworks/) provides technology overview/detection context. Use the official documentation above for APIs, installation, accessibility and usage decisions. Reference links are clean, without tracking parameters. Match guidance to the project's actual versions; do not infer package availability from these links or prescribe unverified versions.

shadcn/ui supplies component **source copied into and owned by the project**, not an opaque component package. Depending on the chosen component, that source may use Radix primitives and other dependencies. Tailwind styles those components and direct Radix compositions; Lucide supplies their icons. They are not four interchangeable UI frameworks.

## Existing implementation to reuse

- [Shared UI helpers](../apps/web/src/components/ui.tsx) retain VocaStep-specific state/layout roles and now compose the adopted `Button`, `Alert`, `Badge`, `Skeleton` and Lucide icons. The shadcn source lives under `src/components/ui/`; use it for common controls.
- Learner/admin/auth shells now use shared controls and Lucide navigation. Learning feature components retain native audio and click/tap/keyboard matching alternatives, with common controls and Radix dialogs supplied by the adopted source.
- [globals.css](../apps/web/src/app/globals.css) imports Tailwind and defines color/radius/font tokens, visible focus and reduced-motion rules with `@theme`/CSS variables. Existing utilities include `bg-primary`, `text-text-muted`, `rounded-control`, `rounded-panel`, `min-h-11` and responsive `sm:` variants.

## Component selection and dependency governance

The current source was generated with shadcn CLI 4.22.1 (`--base radix --preset nova`). Runtime dependencies added: `radix-ui` 1.8.1 (the official unified import package), `lucide-react` 1.59.0, `class-variance-authority` 0.7.1, `cn` 0.5.0 and `tw-animate-css` 1.4.0. `cn` is the current shadcn class merging helper and is re-exported through `@/lib/utils`. The CLI itself is invoked through `pnpm dlx`, not retained as an application dependency. The generated generic stylesheet import was replaced by VocaStep's explicit token mapping and standard Radix `data-state` animation variants, so it does not require the CLI package at runtime. Tailwind 4.3.3, Next 16.4.2, React 19.3.0 and pnpm 10.34.5 are unchanged. Do not add individual duplicate Radix packages alongside this supported import approach.

Official component entry points: [shadcn components](https://ui.shadcn.com/docs/components), [Radix components](https://www.radix-ui.com/primitives/docs/components), [Radix Dialog](https://www.radix-ui.com/primitives/docs/components/dialog). Use official version-matched setup/API documentation rather than discovery-site summaries.

1. Inspect the existing source, manifests and component conventions first. Reuse or extend a project component/helper before adding another implementation. Semantic native HTML remains appropriate for simple controls.
2. Prefer the existing shadcn/ui components for common patterns. The adopted subset is Button, Input, Textarea, Label, NativeSelect, Card, Badge, Separator, Progress, Skeleton, Alert, Dialog, Sheet, DropdownMenu and Tooltip. RadioGroup, Tabs, Popover and Sonner are not installed as source components; add one only when a concrete feature requires it.
3. For a modal, first consider an existing project/adopted Dialog. A shadcn Dialog may be backed by Radix where applicable; verify the selected source. Use Radix directly only when an existing component cannot satisfy a concrete accessibility/interaction need. Avoid wrapping the same primitive twice or duplicating overlay/focus behavior.
4. Do not copy an entire component catalog. Add only components justified by the feature, after checking compatibility with the current Next.js/React/TypeScript/Tailwind versions and local conventions. Map new component tokens/variants to VocaStep's tokens rather than assuming generic library defaults fit.
5. Do not add a second UI framework/component library without a documented reason **and an explicit task requirement**. Do not mix icon libraries without a clear, documented requirement.
6. Prompt 16 authorizes the adopted frontend stack. Future additions still require feature justification, compatibility review and a pnpm-generated lockfile. Keep the current Next/React/Tailwind versions unless a verified compatibility issue requires a separately reviewed change. UI work must not change backend, schema/migrations, database, environment/secrets, CI or deployment settings.

The remaining native controls are intentional domain interactions (radio selection, audio/video elements, and the click/touch/keyboard matching mechanics). They sit inside the shared component system and retain accessible labels, focus and media fallback behavior. Add future shadcn/Radix source only when a route needs it; do not bulk-copy unused components.

## Visual integration

Follow the existing **Friendly EdTech + Modern SaaS Dashboard + Card-based Learning UI** direction in [UI_DESIGN_SYSTEM.md](./UI_DESIGN_SYSTEM.md). Learner views should be approachable and visual; teacher/admin views should be calmer, more restrained and data-oriented.

Use Tailwind as the default styling/layout mechanism with the existing CSS variables and utility conventions. Do not scatter arbitrary hex colors or independent spacing/radius/shadow scales. Reuse documented typography, spacing, elevation and approved component variants; customize library defaults through these tokens. Keep hover, pressed, focus, disabled, loading, empty, success, validation and server/network error states consistent. Compose layouts responsively from small screens upward; preserve readable teacher/admin tables and test for unintended overflow.

## Lucide icon policy

- When icon implementation is requested, use named `lucide-react` components with consistent size and stroke conventions across the relevant control family. Prefer the standard 2px stroke and a shared 20px/24px size as starting conventions; document purposeful variants. These are icon dimensions, not touch-target dimensions.
- Pair action icons with visible text when their meaning may be unclear. Icon-only buttons require an accessible name and visible focus; a tooltip alone is insufficient. Decorative SVGs should not duplicate the control's accessible name.
- Do not use emoji as functional interface icons. Do not mix icon families without a documented requirement, or add decorative icons that obscure the task. Existing symbols are not silently replaced by this documentation task.

## Accessibility and responsive acceptance

Component libraries do not replace verification. Each future UI change must preserve:

- Semantic HTML, associated labels and accessible names; use ARIA only where needed, without redundant roles/attributes on native elements.
- Complete keyboard navigation and visible focus indicators. Dialogs/popovers/overlays must handle initial focus, focus containment when appropriate, dismissal and focus restoration correctly for their interaction pattern.
- Sufficient contrast, readable typography, reduced-motion behavior and touch-friendly targets (prefer at least 44px controls per the design system). Follow documented responsive breakpoints; verify narrow mobile, tablet and desktop layouts.
- Tap/select/click and keyboard-operable alternatives to drag-and-drop in learning activities, accessible media controls and useful media fallbacks.
- Consistent loading, empty, disabled, validation, success and server/network error states with meaningful text; never communicate correctness/status by color alone.

Use the component's official accessibility guidance and verify the resulting composed UI, including VocaStep customizations. Do not claim browser/build/test verification from this documentation update.
