# Supabase Auth configuration

Phase 02, Step 2.3.1 · Development project inspection and proposed configuration

This runbook records the Step 2.3.1 read-only inspection and the Step 2.3.2 live provider smoke test reported by Developer A. Dashboard actions described here require approval before saving.

Step 2.3.2 adds [Developer A's Dashboard observations and the manual smoke test](#18-controlled-authentication-smoke-test). The earlier findings below record what the read-only inspection could establish.

Related decisions live in the [authentication architecture](../architecture/authentication-architecture.md), [API contract](../api/authentication-contract.md), [data model](../architecture/authentication-data-model.md), [UI contract](../requirements/authentication-ui-contract.md), and [testing strategy](../architecture/authentication-testing-strategy.md).

## 1. Current project findings

| Area | Status | Evidence |
| --- | --- | --- |
| Auth settings endpoint | Verified | `GET /auth/v1/settings` returned 401 without a key and 200 with the configured publishable key. Only known settings flags were reported. |
| Email provider and public signup | Verified | Email is enabled, public signup is allowed, and email auto-confirmation is off. The metadata covers the Email provider, which offers several email methods. It does not prove email delivery or successful password signup. |
| Anonymous, phone, other providers | Verified | Anonymous and phone sign-in are disabled. No other returned provider flag is enabled and the returned SAML flag is off. Check third-party Auth registrations separately. |
| Public signing metadata | Verified | `GET /auth/v1/.well-known/jwks.json` returned HTTP 200 and advertised one ES256 key. Active and legacy signing modes remain open. |
| SDKs | Verified | Next.js 16.4.6, `@supabase/supabase-js` and `@supabase/auth-js` 2.120.0, `@supabase/ssr` 0.12.7, Python `supabase` and `supabase-auth` 2.33.0. The frontend has lazy browser and request-scoped SSR clients. The backend factory creates a fresh client without session persistence or automatic refresh. |
| Local settings | Verified | The probe validated the configured HTTPS origin and modern publishable key without reporting their values. It read the backend settings. The frontend uses `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The backend uses `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. |
| Hosted settings beyond public metadata | Requires manual confirmation | Templates, delivery mode, password and OTP policy, linking, third-party integrations, Site URL and redirect allowlist, active signer, token and session settings, abuse controls, rate limits, and current plan. Phase 01 recorded Free. |
| Live provider Auth | Passed for one dedicated development account | Developer A reported successful signup and recovery delivery, OTP verification, password change, and fresh login. See [the live result](#live-provider-result). |
| Application Auth and ownership | Pending implementation or testing | The provider smoke test did not exercise Next.js SSR, FastAPI authorization, or PostgreSQL RLS. |

## 2. Authentication providers

**Recommended.** Keep the Email provider enabled, public signup allowed, and **Confirm Email** enabled. Keep anonymous sign-in and unused phone, social, SAML and third-party sign-in disabled. Keep **Allow manual linking** off during the initial release. Manual linking is distinct from Supabase’s automatic linking for eligible identities with the same verified email address. Confirm the manual toggle and review automatic-linking behavior before enabling additional providers. Email is the provider switch for several methods. Plan to expose only password signup and login, code confirmation, and code recovery through the application. Do not assume a separate hosted switch blocks passwordless requests against an enabled Email provider. [General Auth configuration](https://supabase.com/docs/guides/auth/general-configuration) · [Identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking) · [Passwordless email](https://supabase.com/docs/guides/auth/auth-email-passwordless)

## 3. Password policy

**Recommended.** Require at least **12 Unicode code points** and at most **72 UTF-8 bytes** for new passwords. Preserve a stricter current policy pending review and avoid adding composition requirements to the proposed baseline. Support passphrases, paste, password-manager generation, and `autocomplete="new-password"` for signup and reset. Pass passwords through exactly as entered. Compare the confirmation locally and send only the new password to the provider. Keep login validation to a required password so existing accounts can still authenticate and change weaker passwords through the approved flow.

Supabase exposes a configurable minimum and optional required character sets (lowercase, uppercase, digits, and symbols). The upstream Auth configuration documents a default minimum of six and Supabase recommends eight or more. The upstream validator counts Unicode code points for the minimum and bytes for the bcrypt limit. Apply the approved policy consistently in the signup and reset UI and request validation using code-point and UTF-8 byte counts. Test the 12-character boundary and multibyte overflow against the dedicated deployment. Inspect the actual minimum, composition, and secure password-change settings before writing UI copy. **Not available on Free:** leaked-password protection is documented for Pro and above. Verify the current project plan before relying on it. [Password security](https://supabase.com/docs/guides/auth/password-security) · [Auth configuration defaults](https://github.com/supabase/auth/blob/master/README.md) · [Upstream validator](https://github.com/supabase/auth/blob/master/internal/api/password.go)

## 4. Signup OTP

**Requires manual confirmation.** Inspect **Confirm sign up** to determine whether the active template sends `{{ .ConfirmationURL }}`, `{{ .Token }}`, or both. Review the Email provider’s OTP expiry and the configured digit count. Supabase documents a six-digit default and one-hour expiry. The email OTP expiry also affects recovery and other Auth email links. [Email template variables](https://supabase.com/docs/guides/auth/auth-email-templates) · [Email OTP settings](https://supabase.com/docs/guides/auth/auth-email-passwordless)

**Recommended.** Use a six-digit code, a 10-minute shared expiry (600 seconds), and a resend cooldown of at least 60 seconds. Preserve a stricter configuration pending review. Render the code as text, preserving leading zeros. Start with `signUp({ email, password, ... })` and show a neutral verification-pending state. With confirmation required, expect no session from initial signup. Resend via `resend({ type: "signup", email })` after the cooldown. Submit email and code in a same-origin POST from `/register` to `/auth/callback`. The approved contract uses `verifyOtp({ email, token, type: "signup" })`. Confirm that exact type against the installed SDK and dedicated project because provider examples also use the generic `email` type. Keep the explicit type requirement until purpose separation has been verified. [Password signup](https://supabase.com/docs/reference/javascript/auth-signup) · [Resend](https://supabase.com/docs/reference/javascript/auth-resend) · [Verify OTP](https://supabase.com/docs/reference/javascript/auth-verifyotp)

On accepted signup proof, check the verified user and confirmed email, then establish the planned SSR session and start idempotent profile activation. Continue to `/onboarding` when needed and apply the normal signed-in destination policy after onboarding. For wrong, expired, consumed, or wrong-purpose codes, remain on `/register` with a neutral error and offer resend when allowed. Clear code inputs and keep codes out of URLs, telemetry, and logs. Cross-purpose checks remain a dedicated-environment release gate.

## 5. Password recovery OTP

**Requires manual confirmation.** Inspect **Reset password** for the active template and **Email** for the shared OTP settings. Inspect secure password change and reauthentication controls. A recovery OTP, a recent session check, and the optional reauthentication nonce serve different purposes. Verify when `updateUser` requires a nonce under the approved settings. [Reset password request](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail) · [Update user](https://supabase.com/docs/reference/javascript/auth-updateuser) · [Password security](https://supabase.com/docs/guides/auth/password-security)

**Recommended.** Request recovery on `/forgot-password` using `resetPasswordForEmail(email)` and show the same accepted response for known and unknown accounts where the provider allows. Repeat the recovery request for resend after the cooldown. On `/reset-password`, send the email, code, and validated new password in one same-origin POST to `/auth/callback`. A fresh in-memory Auth client verifies `type: "recovery"` and calls `updateUser({ password })` with that session. Disable session persistence, auto-refresh, and URL session detection for this client. Never copy its tokens to browser cookies or responses. Dispose of it on every outcome. After success, clear the existing browser session and send the user to `/login` for a fresh password sign-in. If verification consumes a code before the update fails, offer a new code and keep the message neutral about the account state.

### Recovery isolation release gate

Supabase can issue a bearer session after recovery proof. Application-side disposal controls the callback’s own client. It does not constrain a session obtained directly from Supabase using the publishable interface. Before ordinary business reads or writes ship, enforce a positive **ordinary sign-in** check at the Next.js route, FastAPI authorization, and PostgreSQL RLS boundaries. Evaluate a verified provider-signed password authentication-method claim that survives refresh only if dedicated tests show reliable semantics across issuance, recovery, and refresh. Otherwise choose a trusted session-admission design that both FastAPI and RLS can enforce. Fail closed if proof is missing or ambiguous. Preserve the post-confirmation SSR session for narrowly scoped profile activation and confirm its transition to business access with Developer A. Do not use a client role, intent flag, or generic OTP authentication-method claim as proof of ordinary sign-in. [JWT claims](https://supabase.com/docs/guides/auth/jwt-fields) · [User sessions](https://supabase.com/docs/guides/auth/sessions)

Test whether the deployed Email provider accepts signup or recovery codes in the opposite flow and whether passwordless sign-in creates a proof accepted for recovery. The generic `email` verification example does not establish purpose separation. Review any conflicting provider behavior with Developer A before approving either flow. Verify revocation scope for other sessions and refresh tokens on reset. An already-issued access token can survive until expiry unless the application enforces a stronger session check. [Upstream OTP verification](https://github.com/supabase/auth/blob/master/internal/api/verify.go) · [Sign-out behavior](https://supabase.com/docs/reference/javascript/auth-signout)

## 6. Proposed Auth email templates

Use an HTML body with the human-readable `{{ .Token }}` value and an ordinary link back to the application. Do not include `{{ .ConfirmationURL }}`, `{{ .TokenHash }}`, or token-bearing redirect parameters in these two bodies. The plain links assume a canonical Site URL without a trailing slash. No redirect URL entry is needed for these ordinary links. [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates)

### Confirm sign up

**Subject** · Verify your Ceylon Global AI email

```html
<h1>Verify your Ceylon Global AI email</h1>
<p>Enter this code to finish creating your account:</p>
<p><strong>{{ .Token }}</strong></p>
<p>Go back to <a href="{{ .SiteURL }}/register">email verification</a> to enter the code.</p>
<p>Keep this code private. If you did not request it, you can ignore this email.</p>
```

### Reset password

**Subject** · Your Ceylon Global AI password reset code

```html
<h1>Reset your Ceylon Global AI password</h1>
<p>Enter this code to choose a new password:</p>
<p><strong>{{ .Token }}</strong></p>
<p>Go back to <a href="{{ .SiteURL }}/reset-password">reset your password</a> to enter the code.</p>
<p>Keep this code private. If you did not request it, you can ignore this email.</p>
```

## 7. Email delivery

**Requires manual confirmation.** Check whether the project uses built-in delivery, custom SMTP, or an enabled Send Email hook. The built-in service is best-effort for development, limited to addresses belonging to the Supabase organization team, and currently capped at two Auth messages per project per hour. A teammate’s GitHub collaborator status does not grant Supabase mail eligibility. The built-in service blocks email OTP tests for external recipients even when public signup is enabled. Custom SMTP is the recommended route for hosted testing with external recipients. The documented initial custom SMTP Auth cap is 30 messages/hour, adjustable subject to provider limits. [SMTP limits and restrictions](https://supabase.com/docs/guides/auth/auth-smtp) · [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits)

**Recommended.** Use mocks for fast checks and a local mail catcher or dedicated approved non-production project with synthetic accounts for real email integration. For production, use a verified sender and domain with SPF, DKIM, and DMARC, disable link tracking for Auth mail, and monitor deliveries and quota. Keep SMTP credentials in the provider configuration and out of the app and repository. Agree on the testing venue and sender access before enabling a public pilot. [Testing Auth flows](https://supabase.com/docs/guides/auth/testing-auth-flows) · [SMTP production guidance](https://supabase.com/docs/guides/auth/auth-smtp)

## 8. Site URL and redirects

**Recommended.** Use `http://localhost:3000` as the canonical development Site URL. Use that hostname in the browser throughout each SSR flow so host-scoped cookies remain consistent. Code-only signup and recovery require no Supabase redirect entries, `emailRedirectTo`, or `redirectTo`. The two body links open `/register` and `/reset-password` directly. `/login` and `/forgot-password` are ordinary application pages. `/auth/callback` is a planned same-origin POST handler invoked by the forms. No provider GET callback is required for either selected OTP flow. If a future approved link or OAuth flow requires one, allowlist its exact callback URL and separately validate the application return target. Use an explicit same-origin path allowlist for application targets and reject absolute, protocol-relative, encoded bypass, and unknown targets. Review existing approved entries before changing the allowlist. When production hosting is approved, configure the exact HTTPS Site URL and add only URLs required by an implemented flow. [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) · [Approved application route rules](../architecture/authentication-architecture.md)

Supabase’s redirect settings control Auth redirect destinations. FastAPI CORS controls browser requests to the API. Keep the canonical frontend origin explicit in CORS. Enable only implemented methods and the required request headers, including `Authorization` for future browser calls that use a bearer token. FastAPI and PostgreSQL still enforce authorization independently.

## 9. JWT signing verification

**Verified.** One ES256 key is advertised publicly. A published key can be in use, staged, or retained for verification. The probe establishes neither the active signing mode nor the maximum TTL or effective claims. Supabase does not expose symmetric secrets through JWKS.

**Requires manual confirmation.** Inspect **Project Settings → JWT Keys → JWT Signing Keys** and read the current/in-use algorithm, any standby or previously used keys, and whether legacy signing remains in use. Read only status and algorithm metadata. Do not reveal, export, import, rotate, or revoke keys. Check access token expiry in **Authentication → Sessions**. Later use a synthetic session in the approved test environment to confirm the actual `alg`, `iss`, `aud`, `exp`, and verified user `sub` without sharing the token. Expect the configured HTTPS Auth issuer ending in `/auth/v1` and the `authenticated` user audience. Verify both before freezing the API verifier configuration. [Signing keys](https://supabase.com/docs/guides/auth/signing-keys) · [Supabase JWTs](https://supabase.com/docs/guides/auth/jwts) · [JWT claims](https://supabase.com/docs/guides/auth/jwt-fields)

**Pending implementation or testing.** If asymmetric signing is active and approved, pin accepted algorithms and verify using trusted JWKS, issuer, audience, expiry, and subject in FastAPI. Use a bounded cache and bounded refresh for unknown key IDs. Plan rotation overlap with access token lifetime and Supabase’s published JWKS caching behavior. If legacy symmetric signing is active, follow the approved contract’s Auth-server validation path using the publishable interface and user bearer, with equivalent configured claim checks. A verifier must fail closed when its selected mode cannot verify a token. It must not fall back to a different mode on a bad signature. [FastAPI authentication contract](../api/authentication-contract.md)

## 10. Sessions and abuse protection

| Control | Status and recommendation |
| --- | --- |
| Access token expiry | **Requires manual confirmation.** Supabase recommends 3,600 seconds for most projects and advises against a lifetime below five minutes. Use 3,600 seconds as the proposed baseline and preserve an existing safer setting pending review. |
| Refresh token rotation | **Requires manual confirmation.** Retain rotation. Documentation describes single-use refresh tokens with a default 10-second reuse exception and an exception for the session’s active token parent. Keep the existing secure defaults and test SSR refresh, multiple tabs, and concurrent requests. |
| Session lifetime, inactivity, single session | **Not available on Free.** Supabase documents time-boxing, inactivity timeouts, and single-session enforcement for Pro and above. If available, keep current controls pending review. Enforcement can occur at refresh, so these controls do not guarantee immediate access-token invalidation. |
| CAPTCHA and abuse controls | **Requires manual confirmation.** Inspect CAPTCHA and rate-limit settings. Preserve existing protections. Plan the required client and server verification wiring before enabling a new CAPTCHA requirement and before broadening signup to the public. |
| Recovery permissions and logout | **Pending implementation or testing.** Enforce the recovery boundary described above, verify logout and refresh revocation, and test stale access tokens. Short access-token lifetime and explicit authorization reduce the residual window. |

[Supabase session configuration](https://supabase.com/docs/guides/auth/sessions) · [CAPTCHA configuration](https://supabase.com/docs/guides/auth/auth-captcha)

## 11. Auth rate limits

The current rate-limit reference lists these defaults. They are documentation values and have not been read from the project. The older production checklist lists different quotas for some operations, so use the project’s **Rate Limits** page as the final authority.

| Provider limit | Documented default |
| --- | --- |
| Built-in Auth email delivery | 2 messages per project per hour across mail-sending endpoints |
| Signup, recovery and OTP issuance | 60-second repeat window for the same user on the individual issuance endpoints |
| Combined signup, recovery, resend, magic link, OTP and user operations | 30 requests per five minutes per IP, burst capacity 30 |
| OTP verification | 30 requests per five minutes per IP, burst capacity 30 |
| Token endpoint, including password sign-in and refresh | 150 requests per five minutes per IP, burst capacity 30 |

Inspect the real repeat window, mail quota, resend behavior and verification limits. Keep provider throttling and use neutral cooldown copy. Where the Next.js server proxies Auth requests, add trusted per-client and per-account throttling for issuance and verification, handle `429` with safe retry guidance, and check pooled server IP behavior in integration tests. Treat a client timer as UX. Do not introduce privileged keys to forward client IPs. [Auth rate-limit reference](https://supabase.com/docs/guides/auth/rate-limits) · [Production checklist](https://supabase.com/docs/guides/deployment/going-into-prod)

## 12. Security and ownership boundaries

- Supabase owns identity, password handling, confirmation, OTP consumption, token issuance, refresh rotation, and provider throttles. Keep publishable-key access separate from authorization.
- Next.js owns form validation, sanitized responses, local redirects, and SSR cookie handling. Use the existing request-scoped server client and the planned Next.js 16 Proxy and per-route verification. Protect the same-origin POST handler with method, origin, content-type, size, and intent checks. Use HTTPS in hosted environments. Verify actual SSR cookie behavior, refresh, and logout before release. Keep tokens, passwords, and OTPs out of URLs, logs, analytics, and custom browser storage. Use neutral copy for account discovery and public recovery requests.
- FastAPI owns verification and business authorization. Forward only the verified caller’s bearer to the trusted Supabase project for user-scoped operations. RLS must enforce ownership and least privilege using verified user identity, including direct API access. Keep privileged credentials outside normal user operations. Apply and test grants and policies in the later database step.
- Review rate limits, CAPTCHA, dependency updates, and sanitized logs before exposure to external testers. A confirmation or recovery flow must never disclose token material through diagnostics.

## 13. Manual Dashboard inspection

Open the existing development project in [Supabase Dashboard](https://supabase.com/dashboard/projects). Select the project by its known name and confirm the organization before reading settings. Use the following paths for inspection. Save only the changes Developer A approves after review.

| Dashboard path | What to verify |
| --- | --- |
| **Authentication → Sign In / Providers** | Under general settings, check **Allow new users to sign up**, **Allow anonymous sign-ins**, and **Allow manual linking**. Under **Auth Providers → Email**, check provider activation, **Confirm Email**, password minimum and required characters, leaked-password protection, secure password change, and **Email OTP expiration**. Read the OTP length if shown. Review other listed providers. [Auth configuration](https://supabase.com/docs/guides/auth/general-configuration) |
| **Authentication → Third Party Auth** | Confirm no unintended third-party integration. Review SAML/SSO settings separately if present. [Third-party Auth](https://supabase.com/docs/guides/auth/third-party/overview) |
| **Authentication → Email Templates** (Templates tab in the Auth Email section) | Open **Confirm sign up** and **Reset password** and inspect subjects and bodies for `{{ .Token }}` or link variables. Review the separate Magic link or OTP template for exposure planning. Do not send a test message here. [Email templates](https://supabase.com/docs/guides/auth/auth-email-templates) |
| **Authentication → Email → SMTP Settings** | Confirm built-in vs. custom SMTP. Check whether a **Send Email** hook is enabled under **Authentication → Hooks**. Read delivery mode and applicable quota without viewing or copying credentials. [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Send Email hook](https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook) |
| **Authentication → URL Configuration** | Read **Site URL** and **Redirect URLs**. Compare with the canonical local hostname and identify existing entries that support approved flows. [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) |
| **Project Settings → JWT Keys → JWT Signing Keys** | Read key status and algorithm only. Confirm whether a legacy signer is active. [Signing keys](https://supabase.com/docs/guides/auth/signing-keys) |
| **Authentication → Sessions** | Read **JWT expiry**, refresh rotation/reuse controls if shown, and any enabled time-box, inactivity, or single-session controls. [Sessions](https://supabase.com/docs/guides/auth/sessions) |
| **Authentication → Rate Limits** and **Authentication → Attack Protection** | Record available email, verification, and token thresholds, and the current CAPTCHA setting under bot and abuse protection. Some Dashboard versions show this under Authentication settings. [Rate limits](https://supabase.com/docs/guides/auth/rate-limits) · [CAPTCHA](https://supabase.com/docs/guides/auth/auth-captcha) |
| **Organization → Billing** | Confirm whether the project is still on Free before relying on paid features. |

If a control is absent, record it as unconfirmed. Resolve it through the approved Dashboard or dedicated test environment before updating the implementation contract. Keep screenshots and notes free of keys, tokens, real addresses, SMTP credentials, and signing material.

## 14. Developer A decisions

- Approve the 12-code-point minimum, 72-byte cap, and treatment of any existing stronger password settings.
- Approve both templates, the shared OTP expiry and code length, resend cooldown, canonical local Site URL, and any changes to existing redirect entries.
- Select the mail test environment and confirm delivery eligibility and quotas. Decide when custom SMTP and CAPTCHA are required for external pilot access.
- Confirm the active signing mode, intended issuer and audience, TTL, refresh settings, and applicable plan features. Approve the recovery admission strategy and the activation-to-business transition before protected data becomes accessible.

## 15. Verification checklist

- [x] Verify the Email and signup flags, key acceptance, and advertised JWKS algorithm with read-only requests.
- [x] Inspect installed SDKs, existing configuration contracts, and the approved authentication documents.
- [ ] Confirm all Dashboard-only settings and record status without secrets before requesting hosted changes.
- [ ] In an approved test environment, verify delivery and template rendering, eligibility and throttling, correct and wrong-purpose codes, expiry, reuse, and resend.
- [ ] Verify signup session creation, recovery isolation, the password update and fresh login, revoked refresh behavior, multi-tab refresh, issuer, audience, and selected verifier mode.
- [ ] Before business data access, verify FastAPI authorization and RLS deny direct and proxied access with an inadmissible recovery session, including after refresh.

## 16. Remaining limitations

Public metadata cannot confirm the requirements marked for Dashboard inspection. The hosted plan, sender, active signing mode, mail eligibility, and actual OTP behavior affect integration readiness. The completion of local inspection establishes neither hosted email delivery nor a working authentication flow. Application profile tables, RLS policies, and business authorization tests are future work.

## 17. Inputs required for Step 2.3.2

Carry forward the confirmed provider, email/OTP, password, URL, signing, session, and rate-limit settings. Obtain Developer A’s approval for any hosted changes and confirm the approved non-production test environment. Preserve the explicit signup and recovery contracts and record any provider mismatch before implementation. Define synthetic test cases for delivery, purpose separation, session issuance and revocation, and the ordinary business admission boundary in the [authentication testing strategy](../architecture/authentication-testing-strategy.md). Step 2.3.2 produced the provider result below.

## 18. Controlled authentication smoke test

### Evidence and open checks

| Evidence | Settings or result |
| --- | --- |
| Developer A’s Dashboard observations, 2026-12-05 | Custom Gmail SMTP at `smtp.gmail.com:465`, sender name **Ceylon Global AI**. Separate registration and recovery templates use `{{ .Token }}`. |
| Developer A’s Dashboard observations, 2026-12-05 | Email provider, email OTP, secure email change, and secure password change enabled. Password minimum is 12 characters with no mandatory composition. Email OTP expiry is 600 seconds and codes are six numeric digits. |
| Earlier independent read-only verification | The Auth settings endpoint accepted the publishable key and returned Email enabled, signup allowed, and auto-confirmation off. This observation predates the reported Dashboard edits. |
| Live provider verification reported by Developer A | Gmail SMTP delivered both messages. Supabase enforced email confirmation, accepted the signup and recovery codes in their respective flows, and allowed password reset and fresh login for the dedicated test account. |

### Live provider result

Developer A manually ran the smoke test against the development Supabase project. The test passed for one dedicated account:

- **Signup and confirmation.** The Gmail SMTP registration message arrived. Supabase rejected password login before email confirmation, accepted the registration code with the `signup` type, and issued a confirmed session. Login with the original password and local sign-out succeeded.
- **Recovery and fresh login.** The Gmail SMTP recovery message arrived. Supabase accepted the code with the `recovery` type and allowed the password update in the isolated recovery client. The client was discarded. A fresh login with the replacement password and local sign-out succeeded.
- **Account state.** The dedicated test account remains in Supabase.

### Remaining verification

The successful run establishes provider behavior for this account. Application security remains a separate release gate:

- Test that signup and recovery OTPs are rejected in the opposite flow. Verify expired and already-used OTP rejection, and check the configured expiry and rate limits.
- Verify that recovery sessions cannot authorize ordinary business operations, including when a session is obtained directly from Supabase. Confirm server-side session and refresh-token revocation, including the behavior of already-issued access tokens. The observed local sign-out did not establish server-side revocation.
- Exercise Next.js SSR session cookies, refresh, logout, and protected-route checks. Verify FastAPI authorization and PostgreSQL RLS separately, including cross-user access denial.

### Run manually after Developer A approves

1. Confirm that the backend's effective Supabase configuration points to the approved **development** project and uses its publishable key. In **Authentication → Sign In / Providers → Email**, review **Confirm Email** without changing it.
2. Choose a dedicated inbox explicitly authorized for this test. In **Authentication → Users**, confirm the address has never been registered in this project. Use a fresh address for each full run. A failed or interrupted signup may leave an account behind. Review its state in the Dashboard before arranging another run. Use distinct, disposable test passwords and keep them out of commands, notes, and chat.
3. Run the following from the repository root in an interactive PowerShell terminal. Enter `RUN` only after completing the checks above. The email address, both passwords and confirmations, and each OTP are entered at hidden prompts. The command does not ask for SMTP credentials.

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m scripts.smoke_supabase_auth --live
```

| Checkpoint | Expected result |
| --- | --- |
| Signup | The signup call also requests the verification email. It returns an unconfirmed user without a session. A password login before confirming is rejected specifically with `email_not_confirmed`. An unexpected session or ambiguous signup result stops the run. |
| Registration verification | Read the signup OTP from the approved mailbox. The script verifies it with `type: "signup"` and checks that the confirmed session belongs to the test user. The original password then signs in successfully. |
| Recovery | In a separate client, the script requests recovery. Read the recovery OTP from the same mailbox. The script verifies it with `type: "recovery"`, checks the user ID, updates the password using that session, and calls local-scope sign-out before discarding the client. |
| Fresh sign-in | A new client signs in with the replacement password, checks the test user's identity, and calls local-scope sign-out. Only fixed progress and result messages are printed. |

Leave time for delivery and use the latest code for its intended operation. The utility sends one signup and one recovery email on a successful run. It does not automatically resend or retry. If no mail arrives, inspect Auth delivery status and the test mailbox without exporting codes or credentials. If a rate limit is reported, respect the configured cooldown and check the account state before retrying. If the provider requests a reauthentication nonce or the password update result is uncertain, stop and review that behavior with Developer A. Keep secure password change enabled. A consumed code may require a new recovery request in a separately approved follow-up.

The utility uses the existing Python SDK and configuration validator, with persistence, background refresh, HTTP redirects, and environment-provided proxies disabled. It opens separate in-memory clients and connections for signup/login, recovery, and fresh login. It never deletes a remote account. Local-scope SDK sign-out clears that client's session and requests revocation for the current session. Its automated tests use a mock HTTP transport and send no mail.
