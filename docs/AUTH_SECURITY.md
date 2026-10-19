# Authentication, Authorization and Privacy

Prompt 07 adds an AdminGuard after AuthEnabledGuard/AccessTokenGuard on every admin-content operation. It trusts only the current active database identity role, never client/JWT privilege claims. Anonymous enabled-auth requests return 401; STUDENT/TEACHER return 403; disabled auth remains 503. Every admin write also uses the existing trusted-Origin/cross-site guard. No user promotion route, persistent test admin or default credential was added. Test-only fixtures and manual local prerequisites are documented in [ADMIN_CONTENT_API.md](./ADMIN_CONTENT_API.md).

Prompt 05 implementation and exact endpoint/configuration/security behavior are documented in [AUTH_API.md](./AUTH_API.md). The production design remains JWT plus rotating opaque HttpOnly-cookie refresh sessions; local XAMPP MariaDB verification is documented separately from MySQL 8.4 verification.

## 1. Roles

- `STUDENT`: study published content, view own history, review own words, join permitted classes and view assigned work.
- `TEACHER`: manage their own classes, invite/manage members within permission, assign published content, record attendance and view reports only for authorized learners/classes.
- `ADMIN`: manage accounts, vocabulary/topic content and system-level settings. Admin access should be limited and audited.

Implement authorization in NestJS guards/services. Hiding a frontend button is not an access-control mechanism.

## 2. Authentication approach

Recommended starting point:

- Passwords hashed with Argon2id where supported, or a maintained password-hashing library configured according to its security guidance.
- Short-lived access JWT.
- Rotating refresh token in a `Secure`, `HttpOnly`, appropriately configured `SameSite` cookie.
- Store only a hash/identifier for refresh-token sessions in the database and support revocation/sign-out.
- Keep access tokens out of `localStorage` and `sessionStorage`.
- Use HTTPS in production.
- Configure CORS with an explicit allowlist; do not combine wildcard origin with credentials.

Because frontend and API may be on separate domains, decide the production domain/proxy layout before finalizing cookie settings. Test login, refresh, sign-out and CSRF protections in the real deployment arrangement.

## 3. Password and account operations

- Use generic responses for password-reset requests so account existence is not revealed.
- Use time-limited, single-use password-reset tokens; store a hash rather than the raw token where practical.
- Rate-limit sign-in, refresh, password reset and join-code attempts.
- Do not create a known default admin password in committed code or seed files.
- Provide account deactivation and session revocation for compromised accounts.

## 4. Authorization checks

- Learners can only read or change their own profile, attempts and review list.
- Teachers can only manage classes they own or have explicitly been granted access to.
- A teacher report endpoint must verify current classroom membership and assignment/class ownership on every request.
- Do not rely on client-supplied learner IDs or class IDs without checking access.
- Use a policy/service check for access to a particular resource, not only broad role checks.

## 5. Student data and minors

- Collect only data required to deliver learning and class management.
- Avoid public profiles, public leaderboards with real names and unnecessary birth-date/address collection.
- Make attendance and learning-history visibility explicit to the learner/appropriate teacher.
- Define retention and deletion rules for accounts and historical records; preserve only what is necessary and legally appropriate.
- Do not log full answers or personal details unless the feature requires it. Restrict staff access to exports.
- Use non-identifying demo data in development and screenshots.

## 6. Upload security

- Check allowed media types, file sizes and signatures; do not trust filename extensions alone.
- Authorize uploads and bind uploaded assets to the appropriate owner/content item.
- Use signed uploads/URLs when appropriate.
- Do not permit arbitrary executable files or public access to private student uploads.
- Admin media uploads use owner-scoped expiring intents, random server keys, MIME/size/signature/SHA-256 verification, exact-key cleanup and private preview. Storage credentials stay server-side; public delivery checks approved status and reviewer state at the API gateway.

## 7. Operational security checklist

- Validate inputs and constrain pagination/search lengths.
- Use safe error messages; do not send stack traces or secrets to the browser in production.
- Keep secrets in environment/secret manager, never in git.
- Set security headers and HTTPS.
- Keep dependencies patched and review major upgrades.
- Back up the database and test restoration.
- Audit sensitive admin and teacher actions.

## 8. Frontend session integration (Prompt 08)

The web journey keeps access JWTs in `AuthSession` memory, uses `credentials: "include"` for the API's HttpOnly refresh cookie, and never writes tokens, identity or passwords to localStorage, sessionStorage, IndexedDB or JavaScript cookies. Only the device-local target-level preference persists. Reload uses one refresh then bearer `/auth/me`; authenticated 401s get at most one coordinated refresh/retry. Cookie operations are serialized, and Web Locks coordinate supported browser tabs without sharing token data. Without Web Locks the guarantee is per tab; server replay detection still applies.

Logout clears client identity even if the server cannot be reached, with explicit unconfirmed-revocation text and retry. A surviving HttpOnly cookie can restore a session on a later reload, so the UI does not claim successful revocation after failure. Learner route redirects and safe internal `next` validation provide UX; Nest guards, current DB roles and future ownership checks remain the actual security boundary. Public catalogue endpoints remain public independently of this signed-in product UI. No API security policy, auth flag, secret, cookie/CORS/Origin setting or database contract was changed.

## Classroom authorization (Prompt 26A)

TeacherGuard follows AccessTokenGuard and accepts only active DB TEACHER identity.
Every management query/mutation includes the authenticated owner in its database
predicate, including membership changes. Foreign resources return safe 404.
Student routes use the existing LearnerGuard and scope membership/detail queries
by the active STUDENT identity. ADMIN receives 403 for both groups: the existing
system/content role does not silently grant cross-class access or impersonation.
Writes retain trusted-Origin checks. Join is limited to 10 attempts/IP/minute per
API process using the existing throttler; clustered deployment needs a shared
limiter as a separate infrastructure decision. Codes are 128-bit random values,
seven-day expiry, body-only, stored as SHA-256 and returned only on rotate.
Rotation/disable/archive invalidate old codes. Removed students cannot rejoin
with a valid code; code knowledge otherwise permits active student enrollment.
Audits use only action/actor/class IDs inside the business transaction. No code,
hash, request body or student details are logged. Responses exclude secret fields
and student emails. See [CLASSROOM_API.md](./CLASSROOM_API.md) for exact policy.
