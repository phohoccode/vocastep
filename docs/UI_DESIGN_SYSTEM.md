# UI Design System — VocaStep

## 1. Product design direction

VocaStep uses a **Friendly EdTech + Modern SaaS Dashboard + Card-based Learning UI** direction.

- **Learner experience:** friendly, encouraging, visual, low-friction and game-like without looking noisy or babyish.
- **Teacher experience:** professional, calm and data-oriented. Reuse the same brand colors and components but reduce decorative illustrations and playful motion.
- **Shared principle:** the interface should help users understand where they are, what to do next and how they are progressing.

Do not copy a reference site's exact layout or branding. Build a consistent VocaStep identity.

[UI_RESOURCES.md](./UI_RESOURCES.md) is the canonical companion policy for approved resources, installation status, component selection, icons and dependency governance. This document remains the authority for VocaStep's visual system.

## 2. Design principles

1. **One primary action per view.** Make the next step obvious, such as “Continue learning”, “Start activity” or “Submit answer”.
2. **Progressive disclosure.** Show essential information first; place secondary details behind tabs, expandable sections or detail pages.
3. **Consistent learning flow.** Keep the five activities in a fixed order: Audio → Word, Word → Image, Audio → Image, Fill in, Dictation.
4. **Friendly but not cluttered.** Use illustrations where they teach or clarify; avoid decorative images on every card when they add no meaning.
5. **Feedback is immediate and understandable.** Pair color with a label/icon and clear text; never use color alone to communicate correctness.
6. **Accessible interactions.** Support keyboard navigation, visible focus, readable text, sufficient contrast and alternatives to drag-and-drop.
7. **Mobile-first for exercises.** Design audio controls, answer areas and matching targets for touch before adapting them to larger screens.
8. **Data integrity over visual tricks.** Progress, scores and completion states must reflect persisted server data, not just animations or local UI state.

## 3. Color tokens

Use these tokens as the initial brand palette. Prefer CSS variables/design tokens rather than repeating literal hex values throughout components.

| Token | Value | Usage |
|---|---|---|
| `--color-primary` | `#2563EB` | Main actions, links, selected navigation and progress indicators |
| `--color-primary-hover` | `#1D4ED8` | Hover/active state for primary controls |
| `--color-primary-soft` | `#EFF6FF` | Selected level cards and subtle blue surfaces |
| `--color-accent` | `#FBBF24` | Small emphasis, badges, progress highlights and playful accents |
| `--color-accent-soft` | `#FEF3C7` | Soft accent surfaces; do not use yellow for small text on white |
| `--color-background` | `#F8FAFC` | Main application background |
| `--color-surface` | `#FFFFFF` | Cards, dialogs and content panels |
| `--color-text` | `#0F172A` | Primary text |
| `--color-text-muted` | `#475569` | Secondary metadata and hints; strengthened for small text on light surfaces |
| `--color-border` | `#E2E8F0` | Dividers, card outlines and input borders |
| `--color-success` | `#15803D` | Correct/success status with text or icon |
| `--color-warning` | `#B45309` | Warnings and needs-review status |
| `--color-error` | `#B91C1C` | Incorrect/error status with text or icon |
| `--color-info` | `#0369A1` | Informational state |

The shadcn tokens `--background`, `--foreground`, `--card`, `--primary`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`, `--input` and `--ring` are mapped once to these brand colors in `globals.css`. Input borders use `#64748B` for visible control contrast; yellow accents always use dark foreground text. Button variants are primary, outline, secondary, ghost, destructive and link. Controls target at least 44px, with wrapping text and a visible 2px blue keyboard outline. Cards use 16px radius, controls 12px.

Keep color meaning consistent across all pages. Validate foreground/background contrast for real component combinations before release. Do not rely on the accent yellow for body text or small labels.

## 4. Typography

- Use **Geist** or **Inter** as the primary sans-serif font, with a reliable system fallback. Confirm Vietnamese diacritics render correctly.
- Body text: typically `14–16px` on desktop; aim for at least `16px` for learner activity instructions where space allows.
- Page title: `28–32px` desktop and `24–28px` on small screens.
- Section title: `20–24px`; card title: `16–18px`; metadata/helper text: `12–14px`.
- Use a clear hierarchy and comfortable line height (around `1.45–1.6` for paragraphs).
- Avoid long ALL-CAPS headings, tiny gray text and overly light font weights.

These values are starting tokens, not rigid requirements; adjust for content and accessibility.

## 5. Spacing, shape and elevation

- Use a consistent `4px` spacing base: common gaps are `4, 8, 12, 16, 24, 32, 40, 48px`.
- Cards: `12–16px` radius; major dashboard panels may use `16–20px`.
- Buttons and inputs: around `10–12px` radius (`rounded-control`), with clear padding and a comfortably large touch target adhering to the 44px standard contract.
- Use light borders and restrained shadows. Avoid strong shadows on every element.
- Use whitespace to group content; don't put every block inside a card. Card surfaces should represent meaningful, related information.
- Keep icon style and stroke weight consistent. Icons should support a label rather than replace an unclear label.

### 5.1 Form control sizing contract

All interactive single-line controls, selects, triggers, date/number inputs, and action buttons adhere to a unified sizing scale managed strictly through shared UI primitives (`Input`, `NativeSelect`, `Button`):

| Variant | Target Height | CSS / Tailwind Tokens | Intended Use |
|---|---|---|---|
| `sm` / compact | **36px** | `h-9 min-h-9 px-3 py-1 text-xs` | Dense table filters, compact toolbar search controls, inline report actions |
| `default` / form | **44px** | `h-11 min-h-11 px-3.5 py-2 text-sm` | Standard single-line inputs, selects, native date/number inputs, regular form submit buttons, dialog footers |
| `lg` / prominent | **48px** | `h-12 min-h-12 px-4 py-2.5 text-base` | Hero search inputs, prominent landing call-to-actions (never mixed in same row with default) |

#### Rules and Exceptions:
1. **Row alignment:** Controls placed alongside each other on the same form row must use matching variants (`default` 44px or `sm` 36px). Never mix an oversized 50px+ input with 36px or 38px controls.
2. **Dialog footers:** Primary submit and secondary cancel/back buttons must share equal outer heights (44px `default`).
3. **Icon-only buttons:** Must be deliberately square (`size-11 min-h-11 min-w-11` for 44px, `size-9 min-h-9 min-w-9` for 36px), never stretched like text buttons, with accessible names (`aria-label` or `.sr-only`).
4. **Textarea (Multiline exception):** Intentionally multiline; provides a minimum height (`min-h-16` / 60–80px) and vertical resize behavior. Never constrained to single-line input height.
5. **Read-only informational controls:** Summary widgets (such as CEFR information boxes in assignment forms) placed in a form row must match their sibling controls' outer geometry (`h-11 min-h-11`, `rounded-control`, consistent padding) while maintaining distinct read-only visual styling (subtle muted surface, clear semantic icon).
6. **No layout shift on focus:** Focus rings use Tailwind `ring-3 ring-ring/50` with `outline-none` and zero layout shift, preserving full keyboard accessibility.

## 6. Layout patterns

### Learner dashboard

- Desktop: compact sidebar or top navigation, main welcome/continue-learning section, progress summary and recommended topic cards.
- Mobile: single-column layout with the most relevant action near the top; navigation should remain easy to reach.
- A topic card may include illustration, topic name, CEFR level, word count and completion progress. Keep metadata secondary.
- Make **Continue learning** the primary action only when there is an unfinished activity; otherwise show a sensible “Start learning” action.

### CEFR level selection

- Show the seven product choices: Pre-A1, A1, A2, B1, B2, C1 and C2.
- Each option should have a short, plain-language description. Indicate the selected card using border/surface/check icon and accessible state, not color alone.
- Explain that the selected level is a learning target, not a certified assessment of the user's actual proficiency.
- Keep the current level easy to change without deleting learning history.

### Vocabulary topic library

- Provide search and simple filters such as level, topic category and learning status when useful.
- Use consistent card dimensions and image aspect ratios. Use illustrations that clearly represent the vocabulary topic.
- Avoid showing too many badges and metrics on a single card.

### Activity canvas

- Keep one clear task instruction, a visible progress indicator (for example, `3 of 10`), a large answer area and a clear audio/replay control.
- Matching exercises must have enough space between targets; provide click/tap-to-match as an alternative to dragging.
- After submission, show a clear result and next action. Prevent double-submit while saving.
- In Dictation, make the audio button prominent and the answer input easy to focus. Do not expose the correct word to the client before submission when it is an assessment.

### Teacher dashboard

- Favor readable tables, clear filters, date/class selectors, restrained charts and meaningful empty states.
- Separate attendance, assignment completion and learning accuracy; they measure different things.
- Put student names and important statuses first. Allow drill-down from class summary to a student or attempt detail.
- On narrow screens, provide a responsive table strategy (horizontal scrolling, compact rows or stacked detail views) rather than shrinking text excessively.

## 7. Component states

Every interactive component should consider the applicable states below:

- Default
- Hover (pointer devices)
- Keyboard focus (clearly visible)
- Pressed/active
- Selected
- Disabled
- Loading
- Success/correct
- Error/incorrect
- Empty/no data

Use labels and icons with semantic color for status. For example, a correct answer may use a check icon plus “Correct”; an incorrect answer may use an alert icon plus a short hint. Provide useful error recovery instead of displaying only a generic failure.

## 8. Motion and feedback

- Use small transitions for hover, selection, progress and feedback, normally around `150–220ms`.
- Reserve celebration effects for meaningful milestones; do not animate every click.
- Motion must not delay answering, create confusion or carry information unavailable to users who cannot perceive animation.
- Respect `prefers-reduced-motion` and provide a usable reduced-motion experience.

## 9. Responsive breakpoints

Use the project's Tailwind breakpoints consistently unless an implementation need is documented:

- Base/mobile: below `640px` — single-column content, touch-first exercise controls.
- Small tablet: `640px` and up — introduce two-column topic layouts when space permits.
- Desktop: `1024px` and up — dashboard navigation, denser topic grids and full teacher tables.
- Wide desktop: `1280px` and up — constrain content width rather than stretching paragraphs and activity areas across the full screen.

Always verify real layouts at narrow mobile widths, tablet widths and desktop. Avoid horizontal overflow except where a table deliberately supports scrolling.

## 10. Illustrations and media

- Use a consistent illustration style: simple, colorful, high clarity and friendly. Do not mix unrelated illustration/photo styles on the same screen without a reason.
- Each vocabulary image must be relevant to the exact word or meaning. Avoid images that could plausibly represent several different answers in a matching activity.
- Use meaningful alt text for informative images and empty alt text for purely decorative images.
- Audio controls need an accessible name and visible focus state. Never rely only on an unlabeled speaker icon.
- Define image/audio fallback states for missing or failed media.

## 11. Implementation rules

- Define tokens in a central stylesheet (for example, CSS custom properties in `globals.css`) and map them to Tailwind/shadcn theme tokens as appropriate.
- Build a small reusable set of controls and states (buttons, cards, badges, progress, audio, activity shells, empty/error states and page headings). These are design roles, not a claim that components with those names already exist; see the current inventory in [UI_RESOURCES.md](./UI_RESOURCES.md).
- Use the component selection and dependency rules in [UI_RESOURCES.md](./UI_RESOURCES.md); customize adopted component tokens and variants so pages look like one product.
- Avoid arbitrary hex values and ad hoc radii/shadows in individual components when a design token exists.
- Before building a new page, inspect existing components and extend them where suitable.
- When completing a UI task, check responsive layout, keyboard interaction, loading/error/empty states and text contrast.

### Shared component and icon examples

- Use `Button`/`buttonVariants` for actions and action links, `Card` for related content panels, `Input`/`Textarea`/`Label`/`NativeSelect` for forms, and `Alert`/`Badge`/`Progress`/`Skeleton` for states. These are project-owned shadcn/ui source backed by Radix where interaction behavior requires it.
- Use `Dialog` for confirmations and destructive actions, `Sheet` for mobile navigation, `DropdownMenu` for account actions, and `Tooltip` only when it adds discoverability to an icon-only control. Radix manages focus containment, Escape dismissal and restoration.
- Import named `lucide-react` icons individually. Keep a 20px/2px functional icon pattern, pair icons with action text where needed, and give every icon-only control an accessible name.
- Domain-specific matching and media controls may remain custom when they preserve keyboard/click/touch alternatives, safe media fallbacks and server-authoritative learning behavior.

## 12. Definition of done for UI changes

- The page matches this visual direction and reuses existing tokens/components.
- It works on mobile and desktop without unintended overflow.
- Interactive controls have labels, focus states and appropriate disabled/loading states.
- Correctness and progress are understandable without relying on color or animation alone.
- The content hierarchy makes the primary action obvious.
- Relevant tests, linting and type checks pass where configured.

## 13. Admin & Content Studio UX Guidelines (Prompt 34)

Content Studio admin workflows prioritize editorial clarity, safe automation, actionable errors, and pre-submission rule visibility over decorative flourishes:

1. **5-Level Error Hierarchy:** All error presentations follow a structured sequence in natural Vietnamese:
   - Level 1: Clear, humane Title (e.g. `Chủ đề chưa thể xuất bản`).
   - Level 2: Plain-language summary of what is preventing the operation.
   - Level 3: Bulleted breakdown of affected items, resolving actual headwords/meanings where available.
   - Level 4: Numbered next steps pointing content editors to actionable remedies.
   - Level 5: Secondary technical details (error codes, support request IDs) kept subdued for debugging without overwhelming the primary message.
2. **Pre-Submission Publication Readiness:** Topic publication criteria (basic metadata, 5 distinct senses, CEFR level alignment, approved image assets, approved audio assets) must be computed and visible via live checklist widgets before the user attempts submission.
3. **Safe Predictable Automation:**
   - URL slugs are derived mathematically from titles without Vietnamese diacritics; manual edits are respected and never silently overwritten.
   - Sequence orders increment automatically to reduce manual counting.
   - Target CEFR levels are inherited from context.
   - No educational content, IPA, copyright licenses, or approval states are ever fabricated.
4. **Accessible Inline Validation & Focus Management:**
   - Field errors link to form inputs accessibly via `aria-invalid` and `aria-describedby`.
   - On submission failure, focus moves smoothly to the first invalid field.
   - Form input states are strictly preserved on failure; forms are never wiped.
