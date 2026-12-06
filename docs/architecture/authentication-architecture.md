# Authentication architecture

**Status** · The Step 2.3.3.2 [closed profile access decision](closed-profile-access-decision.md) supersedes the signup-session and profile database paths proposed in Step 2.1. Application routes, guards, and policies described here await implementation. The pilot serves Sri Lankan batik and handmade-textile businesses.

Related documents: [UI handoff](../requirements/authentication-ui-contract.md), [API contract](../api/authentication-contract.md), [profile and access model](authentication-data-model.md), and [test strategy](authentication-testing-strategy.md).

## Responsibilities and trust boundaries

| System | Responsibility |
| --- | --- |
| Supabase Auth | Authoritative user UUID, password hashing, email verification and recovery codes, issuing access and refresh tokens, and session revocation. It validates provider operations and applies provider rate limits. |
| Next.js | Hosts presentation, Auth adapters, and signed-in navigation. Supabase Auth handles credentials. The server callback dispatches a closed set of email-code actions in isolated clients. The eventual SSR session is established after fresh password login and checked at protected boundaries. |
| FastAPI | Verifies the Auth access token, checks ordinary-session admission, and authorizes each protected operation. It owns profile provisioning and connects to PostgreSQL through the approved FastAPI-only boundary. |
| Supabase PostgreSQL | Stores the minimal profile. Runtime grants and RLS use the verified UUID bound by FastAPI to the current transaction. Direct profile access through the Data API stays denied. |

Authentication establishes identity. Authorization separately decides whether that identity may perform an operation. A browser state, route redirect or edited user metadata provides no authority. Developer A owns integration, guards, routes, deployment configuration and security. Developer B can build presentation and mock contracts on assigned UI tasks after approval. Landing-page ownership remains separate.

```mermaid
sequenceDiagram
    participant U as Next.js UI and auth adapter
    participant S as Supabase Auth
    participant A as FastAPI
    participant D as Supabase PostgreSQL
    U->>S: Credentials through provider SDK
    S-->>U: Session after valid login
    U->>A: Application request with access token
    A->>A: Verify bearer and ordinary-session admission
    A->>D: Restricted connection with transaction-local verified UUID
    D->>D: Apply grants and RLS
    D-->>A: Authorized result
    A-->>U: Application response
```

## Proposed flows

Routes in the destination column are planned. Navigation into Phase 03 screens awaits their implementation. A verified session alone never implies completed onboarding.

| Flow | User action and Next.js responsibility | Supabase Auth and FastAPI responsibility | Success and destination | Failure and security |
| --- | --- | --- | --- | --- |
| 1. Register | Submit full name, email and matching password fields. Validate UI fields and send email, password and display-name metadata from the adapter. | Supabase creates or handles the signup and sends the verification code with confirmation enabled. FastAPI is outside credential handling. | Stay on `/register` in the verification-pending state. | Use generic pending text even for an existing account when safe. Normalize only display name and email. Discard password fields after use. |
| 2. Verify email | Submit email and signup code from `/register` in a same-origin POST to `/auth/callback`. | Supabase verifies the purpose-specific `signup` OTP. The callback checks the verified user and confirmed email, then discards the signup session. | Clear the OTP and send the user to `/login` for fresh password sign-in. | Stay on `/register` for invalid, expired or used codes. Offer resend with cooldown. Keep codes in request bodies. |
| 3. Activate account after login | Complete the fresh password login and establish ordinary-session admission. Read account state and supply a validated name if the profile is missing. | FastAPI uses the admitted identity to retrieve or idempotently provision the profile. | Continue to `/onboarding` when incomplete or the approved signed-in destination when complete. | Keep protected data gated. Offer retry for transient state or provisioning failures. |
| 4. Log in | Enter email and password on `/login`. Resolve the destination only after admission. | Supabase verifies credentials. FastAPI verifies the bearer and requires ordinary-session admission before returning application state. | Retrieve or provision the profile, then follow the onboarding destination policy. | Stay on `/login` for credential failure. Keep protected data gated if admission or state lookup fails. |
| 5. Invalid login | Show a generic credential error and persistent links for recovery and verification. | Supabase enforces credential checks and provider throttling. FastAPI is outside the login operation. | A later valid attempt follows the normal login flow. | Map wrong password, unknown email and unverified email to the same public message. Use a separate generic rate-limit state. Never log passwords or raw provider errors. |
| 6. Log out | Trigger explicit sign-out, clear user-scoped UI state, and refresh the rendered session state. | Supabase invalidates the current session according to the configured sign-out scope. FastAPI remains stateless. | Clear the current browser session and navigate to `/login`. Sync other tabs through the SDK. | On provider failure explain that sign-out could not be confirmed and offer retry. Keep private data hidden on signed-out screens. |
| 7. Persist session | Reload or open another tab. Build request-scoped server clients from incoming cookies. | The SDK restores session material. Next.js and FastAPI revalidate identity and admission at their protected boundaries. | Remain on the authorized page. | Redirect invalid or inadmissible sessions to `/login`. Avoid writing independent storage copies. |
| 8. Refresh session | Let the SDK refresh and preserve its cookie and cache behavior. | Supabase rotates the refresh token. Protected boundaries re-evaluate ordinary-session admission for the refreshed session. | Stay on the authorized route after a successful check. | Deny if the refreshed proof is missing or ambiguous. Surface provider outages as retryable errors without granting access. |
| 9. Expired or invalid session | A protected request or API call finds unusable session material. Clear stale app state when verification establishes invalidity. | Supabase denies unusable refresh credentials. FastAPI returns a sanitized `401` for invalid or expired access tokens. | A successful authorized refresh resumes the request where safe. Otherwise redirect to `/login` with an allowlisted return target. | Cap retries, avoid loops and never automatically replay unsafe writes. A provider outage should offer retry without granting access. |
| 10. Forgot password | Submit email on `/forgot-password`. Always show the same accepted-request copy when the provider permits. | Supabase handles recovery email delivery and rate limits. FastAPI receives no recovery credentials. | Show the generic recovery-requested state with a link to `/reset-password`. | Keep account existence private. Show generic service or rate-limit messages with retry guidance. |
| 11. Reset password | On `/reset-password`, enter email, recovery code and the matching new password fields. Submit to the callback with the explicit recovery intent. | In the same POST, a fresh in-memory Supabase client verifies the OTP with `recovery` type and changes the password using only the resulting session. The callback disposes of recovery credentials and clears browser state for a fresh sign-in. | Show confirmation and continue to `/login`. No recovery session is written to browser cookies. | Invalid or expired code never changes a password. If the code was consumed before a transient write error, request a fresh code and use neutral wording if the result is uncertain. |
| 12. Auth callback | Allow only same-origin POST with an approved intent, payload, and size. | Supabase consumes the proof. FastAPI receives neither codes nor passwords. | Verification and recovery return their distinct outcomes, both with `/login` as the fixed destination. | Reject unexpected intents and cross-origin submissions. Return sanitized failures. |
| 13. Protected page | Verify identity and ordinary-session admission before reading server-owned profile and onboarding state. | FastAPI independently checks admission and authorization. PostgreSQL applies runtime grants and ownership policies. | Render only after the checks pass. | Redirect invalid or inadmissible sessions to `/login`. Route admitted incomplete users to `/onboarding`. |
| 14. Authenticated API call | Send the access token as bearer credentials. | FastAPI verifies identity and admission. For profiles it establishes transaction-local ownership over the restricted PostgreSQL connection. | Return the authorized result. | Return `401` for invalid identity, `403` for a valid identity without authorization, or another documented error. |
| 15. Incomplete onboarding | Enter or resume the onboarding flow after sign-in. | FastAPI supplies trusted profile and business progress. Phase 03 owns business state and transitions. | Route to `/onboarding`. | Profile or state lookup errors show retry. Missing data never implies completion. |
| 16. Completed onboarding | Sign in or revisit an authorized application route. | FastAPI confirms completion from application records. | Show the approved protected target or `/dashboard`. Requests to `/onboarding` redirect to `/dashboard`. | Route checks rerun on protected requests. An invalid session goes to `/login`. |

### Email proof and recovery isolation

Recommend separate Signup and Recovery templates with provider-generated codes. The user types the code into the form. A template may link to a fixed form location without including secrets in the link. The installed SDK accepts purpose-specific `signup` and `recovery` types. Require those types in the corresponding server operations. Supabase's generic `email` verification path can look up both kinds of code, so it is unsuitable for this separation. Confirm the exact behavior against the deployed provider in a dedicated test environment. If either cross-purpose test succeeds or the purpose-specific types are unavailable, block release and revisit the flow with Developer A. [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates) · [Supabase Auth verification source](https://github.com/supabase/auth/blob/master/internal/api/verify.go)

Use a separate in-memory server client for each signup or recovery OTP exchange. Disable persistent storage, URL detection, background refresh, and cookie writes. Discard signup session material after checking the verified user and confirmed email. Recovery may use its own resulting session solely for the password update within that request. Dispose of it on success or failure, and clear prior browser session state after confirmed reset before directing the user to fresh login. Verify scoped revocation separately. Neither OTP session grants access to a profile, onboarding, dashboard, or another protected operation.

The proposed POST accepts JSON with `intent: "verify_email"`, `email` and `code`, or `intent: "reset_password"`, `email`, `code` and `newPassword`. The server maps the intent to the fixed provider verification type and checks the credential proof. It returns a safe adapter outcome without returning a session or raw provider response in the body. The server must revalidate the password policy and apply CSRF and rate-limit checks.

## Routes and redirects

Developer A owns route wiring and guards in every row. Developer B may own the assigned presentation only. Invalid-session behavior for protected routes is always a redirect to `/login` with a validated return target. A temporary verification failure should present retry and keep the page gated.

| Route | Access and purpose | Redirect behavior |
| --- | --- | --- |
| `/` | Public landing page. Developer B owns its UI in Step 2.2. | None required. Signed-in navigation can be added separately. |
| `/login` | Public credential form and fixed destination after signup confirmation or password reset. | Only an admitted ordinary session enters the profile and onboarding flow. Invalid credentials stay on the form. |
| `/register` | Public registration and email-code entry. | Pending verification stays here. Successful signup OTP verification goes to `/login`. |
| `/forgot-password` | Public recovery initiation, available without an active session. | Generic confirmation links to `/reset-password`. |
| `/reset-password` | Conditional recovery form. The page can render before proof. Changing a password requires a valid recovery code verified by the server at submission. | Success leads to `/login`; invalid proof stays on the form with a link to `/forgot-password`. |
| `/auth/callback` | Conditional Next.js Route Handler for the same-origin POST exchange described above. No page UI. An authenticated session is unnecessary to submit email proof. | Returns approved outcome and destination to the adapter. Provider errors and unexpected methods never establish a session. |
| `/onboarding` | Requires verified identity and ordinary-session admission. Profile setup can be retried here. Business onboarding belongs to Phase 03. | Incomplete users stay here. Complete users go to `/dashboard`. |
| `/dashboard` | Requires verified identity, ordinary-session admission, and completed onboarding. | Incomplete users go to `/onboarding`. |
| `/products`, `/portfolio`, `/settings` | Future. Apply the dashboard requirements and operation-specific authorization. | Same gate as `/dashboard`. Enable return targets only once their routes exist. |

Use an explicit path allowlist, parsed against the configured application origin and limited to implemented destinations. Accept only the exact allowlisted paths, with no query or fragment in return targets. Reject schemes, protocol-relative paths, encoded bypasses, auth targets and unknown paths. Ignore a caller-supplied redirect for email proof and use fixed destinations for its result. Resolve onboarding before honoring a protected return target. Use the same policy in server routes and adapters. Never derive an outbound origin from a request header. Route protection complements FastAPI authorization and PostgreSQL RLS.

## Session management

- The installed versions are Next.js 16.4.6, `@supabase/supabase-js` 2.120.0 and `@supabase/ssr` 0.12.7. The existing browser factory delegates cookie-backed session storage to the SDK. Create one server factory instance per request. Its existing cookie setter handles contexts that can write, and Server Components still need Proxy-assisted refresh. Review its adapter before integration.
- Introduce `frontend/src/proxy.ts` with the Next.js 16 `proxy` convention in a future implementation step. Match relevant routes and avoid static assets and the callback that owns its cookie lifecycle. Follow the SDK's refresh behavior and use verified `getClaims()` for optimistic routing as supported. At protected pages, server data access, Route Handlers, and Server Actions, enforce full admission with a current provider lookup using the exact bearer on each protected request that would otherwise be admitted. Avoid relying on a layout to rerun on every navigation. Use `getSession()` only to obtain transport material. [Ordinary-session admission decision](ordinary-session-admission-decision.md) · [Next.js Proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy) · [Supabase SSR client guidance](https://supabase.com/docs/guides/auth/server-side/creating-a-client)
- Preserve cookies written by SSR's `setAll` on both request and response as appropriate, as well as cache headers supplied by the SDK. Use private, non-cacheable responses for authentication, session updates and sensitive data. When redirecting, carry cookie writes and relevant cache headers to the returned response. Verify these paths against the installed SDK.
- The installed SSR package defaults to path `/`, `SameSite=Lax` and `httpOnly: false` so the browser SDK can access its session storage. Verify production `Secure`, host/domain and path scope, lifetime, cookie chunking, precedence, cache headers and local development behavior. Cookie max age does not define access-token expiry. Do not silently switch SDK cookies to HttpOnly and break browser refresh.
- Supabase manages short-lived access tokens and rotated refresh tokens. Confirm token TTL, refresh reuse window, idle and maximum session limits, and sign-out scope with Developer A. Let the SDK coordinate refresh across tabs and avoid parallel custom refresh loops. Test signed-in and signed-out tab behavior. Logout clears user-scoped caches and cookies. An unexpired JWT can still verify offline after logout. The per-request provider check enforces revocation at the admission boundary. [Ordinary-session admission decision](ordinary-session-admission-decision.md#provider-liveness-revocation-and-failures)
- FastAPI receives only the access token and independently verifies it. Keep browser requests in the approved HTTPS API origin, omit ambient credentials for bearer calls, and never send refresh tokens to FastAPI. All tokens stay out of URLs, analytics, error details, and custom localStorage entries.

## Security ownership and decisions to verify

- **Supabase-managed:** Password hashing, optional strength and leaked-password checks, email verification, recovery proof, issuing and refreshing sessions, provider rate limits and anti-abuse controls. Developer A must verify deployed settings and plan availability. Configure production HTTPS, site and redirect allowlists, email templates and approved SMTP delivery before launch.
- **Application-managed:** Normalize and validate input, use generic response copy and equivalent outward behavior to reduce enumeration, rate-limit the Next.js callback and abuse-prone app operations, and handle transient failures safely. Validate enumeration resistance at the provider boundary too, since direct browser SDK calls are visible in network responses. Confirm cooldowns and allowlist behavior without revealing registered addresses. Use safe rendering and a reviewed CSP to reduce XSS risk. Verify trusted Origin on cookie-backed state changes along with applicable CSRF protections. FastAPI bearer endpoints use explicit CORS origin, method and header allowlists. CORS provides a browser boundary, independent of authentication and authorization.
- **Data and operations:** Enable and verify RLS with least-privilege grants and ownership checks. Keep privileged keys out of browser bundles, use ignored environment files and server secret settings where needed, sanitize logs and trace only safe event identifiers, and audit dependencies. Use the [API contract](../api/authentication-contract.md) and [profile design](authentication-data-model.md) for enforcement details.

## Developer A approvals and implementation prerequisites

1. Approve email-code UX and the distinct callback intents. In a dedicated test environment, confirm email confirmation, code format and expiry, resend limits, password rules and reset reauthentication behavior. Verify email delivery and provider responses for duplicate or unknown addresses.
2. Confirm canonical origins, signing mode and accepted algorithms, issuer, audience, session lifetime, revocation and logout scope. Verify the SDK's cookie and cache behavior under HTTPS. The existing variables are described in the [local Supabase guide](../deployment/supabase-local.md). Keep cloud settings unchanged until their change is approved separately.
3. Verify the approved profile and session boundary before adding runtime permissions. Confirm signing evidence, recovery denial after refresh, and transaction-local ownership isolation. Phase 03 remains responsible for business onboarding.
4. Once these decisions are reviewed, use the [UI contract](../requirements/authentication-ui-contract.md) for presentation work. Implement only the approved Step 2.3 scope, with the [acceptance criteria](authentication-testing-strategy.md) as gates for any real provider integration.
