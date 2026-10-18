# System Architecture

## 1. High-level view

```text
Browser / Mobile Web
        |
        v
Next.js Web App (apps/web)
        |
        | HTTPS REST API (/api/v1)
        v
NestJS API (apps/api)
        |          \
        |           \--> Object storage (images/audio)
        v
Prisma ORM
        |
        v
MySQL
```

The Next.js frontend handles presentation and navigation. NestJS owns business rules, authorization, answer checking, scoring, report calculations and database access.

## 2. Backend modules

Create NestJS modules as the project grows. Suggested module boundaries:

- `AuthModule`: sign-in, sign-out, refresh, password reset and profile.
- `UsersModule`: account management and learner preferences.
- `CefrModule`: level metadata and level-based content filters.
- `TopicsModule`: topic catalogue and publication state.
- `VocabularyModule`: word entries, meanings, image/audio metadata.
- `LearningModule`: sessions, activity generation, answer evaluation and progress.
- `AssignmentsModule`: teacher assignments, due dates and submissions.
- `ClassroomsModule`: classes and membership.
- `AttendanceModule`: class sessions and attendance records.
- `ReportsModule`: progress, assignment and attendance reports.
- `AdminModule`: user/content administration and audit-sensitive operations.
- `MediaModule`: upload authorization and object-storage metadata.

Keep modules cohesive. Do not create a separate microservice for each module in the MVP.

## 3. Frontend route outline

```text
/                         public landing page
/login                    sign-in
/register                 sign-up (if enabled)
/app                      learner dashboard
/app/levels                select/switch target CEFR level
/app/topics                topic recommendations/catalogue
/app/topics/[slug]         topic details and vocabulary preview
/app/learn/[topicId]       five-step learning flow
/app/results/[sessionId]   activity/session results
/app/review                 words that need review
/teacher                    teacher dashboard
/teacher/classes            class management
/teacher/assignments        assignment management
/teacher/attendance          attendance
/teacher/reports             learner/class reports
/admin                      administration
/admin/topics               topic/content management
/admin/vocabulary           word/sense management
```

Protect route groups for user experience, but remember that frontend route protection is not a substitute for backend authorization.

## 4. Data flow: complete a learning activity

1. Client requests the next activity for a topic and the authenticated learner.
2. API checks account access, topic publication state, selected CEFR level and required prior activity status.
3. API returns a question set with opaque question IDs and the minimum data needed to render it.
4. Client submits responses, not trusted scores.
5. API validates the activity session and checks answers server-side.
6. API stores session metrics and per-question answer records.
7. API calculates results and updates learner progress/mastery.
8. Client shows the result and next allowed activity.

## 5. Deployment boundaries

Web and API may be deployed independently. Use a configured API base URL. Prefer a same-site deployment arrangement or carefully configured credentialed CORS/cookies for authentication. Do not use wildcard CORS together with credentials.

## 6. Reliability expectations

- Pagination is required for large lists and report endpoints.
- Database writes that must succeed together should use appropriate Prisma transactions.
- Never keep a database transaction open while waiting for user input, audio playback or other slow external operations.
- Store dates in UTC and render them in the configured user timezone.
- Log a request/correlation ID for production error investigation without logging secrets.
