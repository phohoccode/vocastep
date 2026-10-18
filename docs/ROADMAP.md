# Implementation Roadmap

## Phase 0 — Foundation

- Set up monorepo, linting, TypeScript strict mode, environment validation and CI checks.
- Scaffold Next.js web and NestJS API.
- Configure MySQL, Prisma schema, migrations and idempotent seed process.
- Implement API envelope, error handling, request IDs and Swagger in development.
- Create the base responsive design system and public layout.

**Exit criteria:** frontend and backend run locally, database migration succeeds on a clean DB, and CI checks run.

## Phase 1 — Content and learner MVP

- Sign-in/sign-out and profile.
- Seven selectable target levels: Pre-A1, A1, A2, B1, B2, C1 and C2.
- Admin content management for topics, vocabulary senses, audio and images.
- Topic catalogue filtered by selected target level.
- The five required activities in a fixed order.
- Server-side answer checking and per-answer result history.
- Learner dashboard, attempt history and basic review-words list.

**Exit criteria:** a learner can sign in, select B1, study an available topic through all five activities, and see a reliable saved result after refreshing or signing in on another device.

## Phase 2 — Teacher/classroom

- Teacher accounts and classroom management.
- Join code/invitation workflow.
- Assign a topic and due date to a class or learner.
- Assignment completion state and teacher reports.
- Class sessions and attendance states: present, absent, late, excused.
- Export reports to CSV/Excel if needed.

**Exit criteria:** a teacher can manage their own class, assign learning, mark attendance and inspect authorized learner results.

## Phase 3 — Personalization

- Better vocabulary mastery aggregates.
- Review scheduling/spaced repetition.
- Topic/level progress visualization.
- Recommendation rules incorporating assignments, previous attempts and review due dates.
- Optional placement check that estimates a level separately from the learner's chosen target level.

## Phase 4 — Scale and polish

- Bulk content import with validation.
- More detailed teacher insights and audit logs.
- Background queue for reminders/report exports only if usage requires it.
- Performance monitoring, caching and database index tuning based on measurements.
- Accessibility/usability testing with mobile devices and a small pilot group.

## Suggested build order

Build one vertical slice at a time: authentication → CEFR selection → topic listing → one complete activity → activity history/scoring → remaining four activity types → reports → teacher workflow. Avoid generating every page as a static mock before the core data flow works.
