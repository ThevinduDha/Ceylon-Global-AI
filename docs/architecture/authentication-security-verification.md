# Authentication security verification

**Status** · Step 2.3.3.9 local verification and disposable fixture cleanup are complete. Developer A reported OTP lifecycle exit code `0`. Independent catalog checks confirmed the final database boundary. The baseline was clean at `00286bd` on `feature/auth-backend`, aligned with its upstream.

## Consolidated evidence

Prior live evidence comes from the local runbook, the six operator-observed session scenarios, and the 22-case runtime authorization run. The signup session inspection recorded expected terminal results without a separately captured exit code. Live results apply to the reviewed local stack. Hosted parity and actual production enforcement require their own evidence. [Local Supabase runbook](../deployment/local-supabase-development.md) · [Session evidence](ordinary-session-admission-decision.md#developer-a-reported-local-evidence) · [Runtime authorization matrix](profile-runtime-access-decision.md#completed-local-verification-matrix)

| Requirement | Evidence classification and result | Remaining verification |
| --- | --- | --- |
| Email confirmation | Previously verified live · Initial password login was denied before confirmation. Newly verified live configuration · Auto-confirm is disabled. | Pending hosted compatibility and production registration flow. |
| Registration OTP | Previously verified live · Explicit `signup` verified the disposable account and produced an OTP session. | Pending Next.js callback and cookie isolation. |
| Recovery OTP | Previously verified live · Explicit `recovery` succeeded. Recovery and password update evidence includes fresh replacement-password login. | Pending Next.js recovery flow and hosted compatibility. |
| OTP purpose isolation | Newly reviewed source and newly verified offline request and rejection handling. | Unverified live · Both cross-purpose requests and their correct-purpose positive controls. |
| OTP expiry | Newly verified live configuration · 600 seconds. The source checks age when verifying the code. | Unverified live · Both types must reject their aged code while a fresh code still works. |
| OTP reuse | Source shows challenge invalidation on verification. Newly verified offline rejection classification. | Unverified live · Submit each successful code a second time. |
| OTP resend | Newly verified live configuration · 60 seconds. Newly verified offline · Correct SDK operations and exact throttling response classification. | Unverified live · Cooldown, replacement and old-code rejection for both flows. |
| Password-origin session admission | Previously verified live in the harness · Fresh signed password AMR and exact-bearer provider liveness. Previously verified offline · Invalid, expired and mismatched evidence fails closed. | Pending actual FastAPI and Next.js admission. |
| Recovery-session exclusion | Previously verified live · Active recovery session remained ineligible, including refresh and password update. | Pending application route and cookie isolation. |
| Signup-session exclusion | Previously verified live · First-confirmation OTP session and its refresh remained ineligible. | Pending application route and cookie isolation. Direct signup-session HTTP testing remains separate from the completed 12-request matrix. |
| Session refresh | Previously verified live · Password, recovery and signup refresh kept session ID and AMR and rotated the credential. | Pending browser coordination, hosted settings and drift checks. |
| Session revocation | Previously verified live · Exact-bearer liveness and refresh failed after sign-out while the JWT still verified offline. Password replacement deactivated the earlier test session. | Pending production exact-bearer liveness enforcement. |
| Parallel session isolation | Previously verified live · Local logout invalidated its own session while the other session stayed active and refreshed. | Pending end-to-end browser session behavior. |
| Restricted database access | Previously verified live · Dedicated TCP login and denied privileges. Newly verified live catalog · Approved role attributes, paths and membership. | Pending hosted role creation, connectivity and TLS review. |
| Owner-bound RLS | Previously verified live · Own-row access and fail-closed missing or invalid context. Newly verified live catalog · Both exact policies and six column grants. | Pending application admission before checkout and hosted parity. |
| Cross-user profile isolation | Previously verified live · Owner-only visibility and cross-user INSERT denial. | Pending integrated multi-user application tests. |
| Direct Data API denial | Previously verified live · Twelve requests returned SQLSTATE `42501`. Anonymous received HTTP `401`, ordinary and recovery sessions received `403`. | Pending hosted role and Data API parity. |
| Concurrent provisioning | Previously verified live · Concurrent commit and rollback races, follow-up SELECT, and unchanged winning row. | Pending FastAPI request integration and hosted connection mode. |
| Transaction-local identity cleanup | Previously verified live · Commit, rollback, exception, and cancellation cases. | Pending production request integration. |
| Pooled connection isolation | Previously verified live · Same backend reused across users, tainted sockets discarded, clean replacement. | Pending Linux and selected hosted pool mode. |
| Credential handling | Previously verified live and offline · Hidden prompts, local-only credentials, proxy and redirect controls. Newly verified offline · OTP operator prompt and hidden challenge representation. | Pending production secret storage, rotation and logging review. |
| Error sanitization | Previously verified offline · Admission and database harnesses separate invalid credentials, authorization denial and outages. Newly verified offline · OTP failures require the expected status and code, and raw diagnostics stay out of reports. | Pending application error and telemetry integration. |
| Admission before database checkout | Previously verified offline · Isolated acquisition double records zero checkout on denial or indeterminate evidence. | Pending production FastAPI enforcement and route-level tests. |

## Pinned provider and SDK findings

- GoTrue `v2.199.0` is running with auto-confirm off, six digits, a 600-second lifetime, a 60-second resend interval, and local Mailpit delivery. The alternate typed OTP lookup setting is absent and defaults to false. The installed Python `supabase` and `supabase-auth` versions are both `2.33.0`. The SDK forwards the explicit type in POST verification and can save the returned session in the client. Use separate in-memory clients. [Pinned GoTrue configuration defaults](https://github.com/supabase/auth/blob/v2.199.0/internal/conf/configuration.go#L377-L386)
- On the reviewed POST path, `signup` checks the confirmation challenge and `recovery` checks the recovery challenge. Generic `email` can search both. `invite` shares the confirmation path and `magiclink` shares the recovery path. The provider therefore distinguishes these two verification categories while allowing aliases and a generic endpoint. Recovery can also confirm an unconfirmed address on its own recovery path. Production handlers must choose the operation server-side, preserve the approved exact type, and isolate returned OTP sessions. Profiles and protected routes still require ordinary-session admission. [Pinned verification source](https://github.com/supabase/auth/blob/v2.199.0/internal/api/verify.go#L661-L751) · [Pinned recovery verification](https://github.com/supabase/auth/blob/v2.199.0/internal/api/verify.go#L348-L381)
- Signup reissue uses `resend(type="signup")`. Recovery reissue is another recovery request. The pinned mail paths check the previous send time before issuing a replacement. An exact `429 over_email_send_rate_limit` is expected for the immediate retry. An invalid, expired or consumed code can share `403 otp_expired`. Timing, a known fixture, code provenance and a positive control distinguish the cases. The model clears the relevant token on successful verification. [Pinned resend source](https://github.com/supabase/auth/blob/v2.199.0/internal/api/resend.go) · [Pinned mail source](https://github.com/supabase/auth/blob/v2.199.0/internal/api/mail.go#L304-L409) · [Pinned token clearing](https://github.com/supabase/auth/blob/v2.199.0/internal/models/user.go#L546-L565) · [Recovery token clearing](https://github.com/supabase/auth/blob/v2.199.0/internal/models/user.go#L674-L681)

## Local OTP lifecycle evidence

The utility creates two fresh `otp-…@example.test` identities only after interactive confirmation. It confirms the recovery fixture through normal signup first, then keeps separate signup and recovery challenges. It waits for both cooldowns together, checks the superseded codes while still within their original lifetime, then lets both replacement codes age together. Fresh challenges provide the positive controls for the cross-purpose probes. Successful sessions receive local-scope sign-out. No existing fixture is used for writes. [Opt-in utility](../../backend/scripts/verify_local_otp_lifecycle.py)

| Scenario | Developer A?s live observation | Result |
| --- | --- | --- |
| Signup code under `recovery`, then under `signup` | Wrong use returned `403 otp_expired` without a session. Correct use confirmed the designated recipient. | Passed |
| Recovery code under `signup`, then under `recovery` | Wrong use returned `403 otp_expired` without a session. Correct use verified the designated confirmed recipient. | Passed |
| Signup and recovery replay | The same code returned `403 otp_expired` after successful verification for each purpose. | Passed |
| Signup and recovery expiry | Both unused replacements aged naturally and returned `403 otp_expired`. Fresh challenges succeeded. | Passed |
| Signup resend and recovery reissue | Both immediate retries returned `429 over_email_send_rate_limit`. Distinct replacements arrived after cooldown and both superseded codes returned `403 otp_expired`. Mailbox behavior during the throttled attempts was not separately verified. | Passed for provider responses and replacement |

The operator used these commands from the repository root and reported exit code `0`.

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m scripts.verify_local_otp_lifecycle
$verificationExit = $LASTEXITCODE
"Local OTP lifecycle exit code: $verificationExit"
```

Local Auth and REST preflight passed. The initial recovery-fixture signup succeeded, and local Auth acknowledged sign-out for the three issued sessions. The run used the normal 600-second lifetime and 60-second cooldown.

### Disposable fixture cleanup

Before deletion, the local Docker and loopback checks passed. Exact recipient-to-UUID lookup confirmed two confirmed synthetic email accounts with zero profile rows. Dependency checks found their two email identities and zero sessions, refresh tokens, one-time tokens, or other inspected Auth dependencies. The supported local Auth admin API deleted the two exact UUIDs and returned HTTP `200` for each. Independent reads confirmed both users and their dependent identities were absent, and a before-and-after comparison confirmed the three designated Auth user records were unchanged. [Supabase Auth admin deletion](https://supabase.com/docs/reference/python/auth-admin-deleteuser)

Mailpit removed seven messages by exact-recipient message IDs. All ten unrelated messages remained. This cleanup inventory does not establish whether a throttled request produced a message at the time of the run. [Mailpit API](https://mailpit.axllent.org/docs/api-v1/)

## Gaps and hosted migration readiness

| Severity and component | Assessment |
| --- | --- |
| High · OTP and hosted provider | Local typed-purpose, replay, expiry and resend checks passed. Keep hosted application activation gated on a separate hosted compatibility review. Any wrong-purpose success on the approved typed operations requires Developer A review. The generic verification behavior is a known provider boundary. |
| High · Production FastAPI | Implement exact-bearer signature and claim verification, signed password-origin AMR, per-request provider liveness and operation authorization before database acquisition. Keep profile data access closed on indeterminate outcomes. |
| High · Production Next.js | Verify same-origin POST, server-selected type, signup-session discard, isolated recovery state, cookie and cache behavior, and protected-route rejection. |
| High · Hosted database rollout | The local catalog shows no newly discovered migration design blocker. Before hosted application, verify role provisioning, TLS hostname and trust validation, restricted-role connectivity, chosen pool mode, effective grants, provider role drift and direct denial. Hosted migration review may assess the SQL separately. Hosted application remains unapproved. |
| Medium · Deployment verification | Linux runtime compatibility, signing key rotation, provider failure behavior in application routes, and end-to-end session and multi-user behavior remain pending. |
| Low · Local workflow | Natural expiry adds one shared timed wait. Future runs require explicit approval for disposable fixture creation and selective cleanup. |

## Verification run

New read-only checks passed with exit code `0`. PostgreSQL 17.12 has three migrations, two policies, six approved column grants, zero profile rows and three confirmed designated fixtures. The runtime catalog found the expected role paths and infrastructure exceptions. Docker published the gateway, PostgreSQL and Mailpit ports on loopback only. Auth and REST smoke checks passed. No prior live session or runtime authorization scenarios were repeated.

Previously executed backend pytest passed 265 cases, including nine offline OTP utility cases. Pytest, Ruff lint, Ruff format and `pip check` each exited `0`. The prior frontend evidence remains 32 Vitest and 30 Playwright tests, with lint, typecheck and build successful. The retained total is 327 automated tests. Finalization changed documentation only and used the previously executed regression results. Step 2.3.3.10 is ready for hosted migration review after Developer A approval. Hosted deployment remains gated on provider behavior, TLS, restricted-role connectivity, pooler behavior where applicable, and effective privilege verification. [Runtime evidence](profile-runtime-access-decision.md#step-23383-evidence-and-final-state)
