# Approved UI resources — VocaStep

This is the canonical policy for UI resource selection, dependency status and icon use. [UI_DESIGN_SYSTEM.md](./UI_DESIGN_SYSTEM.md) remains the authority for visual tokens and design; [FRONTEND.md](./FRONTEND.md) covers frontend structure and behavior. These resources complement one another: styling/layout, project-owned components, accessible interaction primitives and icons have different responsibilities.

## Resources and verified status

Status checked on 2026-10-19 against the [web manifest](../apps/web/package.json), root/API manifests, [lockfile](../pnpm-lock.yaml), installed web dependency list and source tree. Approval is not an instruction to install a package or replace working components.

| Resource | Role in VocaStep | When to use | Official documentation (primary) | Wappalyzer reference | Installation status |
|---|---|---|---|---|---|
| Tailwind CSS | Default utility styling and responsive layout | Layout, spacing, typography, token colors and component states | [Tailwind docs](https://tailwindcss.com/docs) | [Tailwind overview](https://www.wappalyzer.com/technologies/ui-frameworks/tailwind-css/) | **Verified installed** in web: manifest `^4`, resolved 4.3.3; imported by `globals.css` |
| shadcn/ui | Preferred source for common application components that fit the design/configuration | Reuse an existing adopted component, or add only a feature-justified component in a separate implementation task | [shadcn/ui docs](https://ui.shadcn.com/docs) | [shadcn/ui overview](https://www.wappalyzer.com/technologies/ui-frameworks/shadcn-ui/) | **Not installed/adopted**: no copied shadcn component tree or `components.json`; CLI not installed. Approved future choice |
| Radix UI Primitives | Accessible, unstyled behavior and interaction primitives | Direct use only for a concrete interaction/accessibility need not met by project/shadcn components | [Radix introduction](https://www.radix-ui.com/primitives/docs/overview/introduction) | [Radix overview](https://www.wappalyzer.com/technologies/ui-frameworks/radix-ui/) | **Not installed as a web dependency** or imported by application source. Tooling-only transitive Radix packages exist through Prisma Studio; they do not establish frontend adoption |
| Lucide / `lucide-react` | Approved default family for product UI icons | Actions, navigation and meaningful status icons when implementation is requested | [Lucide React docs](https://lucide.dev/guide/packages/lucide-react) | [Lucide overview](https://www.wappalyzer.com/technologies/font-scripts/lucide/) | **Not installed** or imported by web source; approved default to adopt in a separate implementation task |

[Wappalyzer UI frameworks overview](https://www.wappalyzer.com/technologies/ui-frameworks/) provides technology overview/detection context. Use the official documentation above for APIs, installation, accessibility and usage decisions. Reference links are clean, without tracking parameters. Match guidance to the project's actual versions; do not infer package availability from these links or prescribe unverified versions.

shadcn/ui supplies component **source copied into and owned by the project**, not an opaque component package. Depending on the chosen component, that source may use Radix primitives and other dependencies. Tailwind styles those components and direct Radix compositions; Lucide supplies their icons. They are not four interchangeable UI frameworks.

## Existing implementation to reuse

- [Shared UI helpers](../apps/web/src/components/ui.tsx) export `primaryButton`, `secondaryButton`, `inputClass`, `cardClass`, `Loading`, `ErrorNotice`, `PageHeading`, `Pagination` and `BackToTopics`. These are project-authored helpers/components, not shadcn exports. There is currently no `src/components/ui/` directory or reusable shadcn `Button` component.
- Existing learner shell/media preview and [learning feature components](../apps/web/src/features/learning) use native controls, named audio, click/tap/keyboard alternatives and native dialog confirmation. Preserve working implementations; approval of a resource alone does not justify rewriting them.
- [globals.css](../apps/web/src/app/globals.css) imports Tailwind and defines color/radius/font tokens, visible focus and reduced-motion rules with `@theme`/CSS variables. Existing utilities include `bg-primary`, `text-text-muted`, `rounded-control`, `rounded-panel`, `min-h-11` and responsive `sm:` variants.

## Component selection and dependency governance

1. Inspect the existing source, manifests and component conventions first. Reuse or extend a project component/helper before adding another implementation. Semantic native HTML remains appropriate for simple controls.
2. Once adopted, prefer existing shadcn/ui components for common patterns: Button, Input, Select, Dialog, Dropdown Menu, Tabs, Tooltip, Checkbox, Radio Group, Popover and Toast/Sonner where the app supports them. This is a selection policy, not a claim that these components or Sonner currently exist. For example, reuse an adopted Button before writing a second button; until adoption, reuse the current button helpers.
3. For a modal, first consider an existing project/adopted Dialog. A shadcn Dialog may be backed by Radix where applicable; verify the selected source. Use Radix directly only when an existing component cannot satisfy a concrete accessibility/interaction need. Avoid wrapping the same primitive twice or duplicating overlay/focus behavior.
4. Do not copy an entire component catalog. Add only components justified by the feature, after checking compatibility with the current Next.js/React/TypeScript/Tailwind versions and local conventions. Map new component tokens/variants to VocaStep's tokens rather than assuming generic library defaults fit.
5. Do not add a second UI framework/component library without a documented reason **and an explicit task requirement**. Do not mix icon libraries without a clear, documented requirement.
6. This documentation task installs, removes and upgrades nothing, runs no shadcn CLI and generates no components. It changes no application source/tests, manifests/lockfiles, environment/secrets, database/schema/migrations, CI or deployment settings. Future package additions require a separately scoped implementation task; preserve current versions unless that task authorizes a justified change.

The gap between approved resources and current native/project-authored components is intentional and recorded above. A future feature task may adopt Lucide and the minimum shadcn/Radix components it actually needs, map tokens, review keyboard/focus behavior and verify affected screens. There is no requirement for a bulk migration or immediate installation.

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
