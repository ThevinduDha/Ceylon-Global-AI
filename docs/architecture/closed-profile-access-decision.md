# Architecture decision · Closed profile access

**Status** · Approved by Developer A in Phase 02, Step 2.3.3.2. Implementation and security verification are pending.

## Decisions and superseded plans

| Area | Approved decision | Superseded plan |
| --- | --- | --- |
| Signup confirmation | Verify the signup OTP in isolation, discard its session, and send the user to `/login` for fresh password login. Establish ordinary-session admission before profile access or protected navigation. | Persist the signup OTP session in SSR cookies and use it for immediate profile activation. |
| Profile transport | FastAPI alone accesses profiles over a restricted PostgreSQL connection. Its authorization check and transaction-local verified UUID precede database work. | Forward the end-user bearer to PostgREST for profile reads and creation. |
| Rollout | Enable RLS in the initial four-column migration. Revoke effective access from `PUBLIC`, `anon`, and `authenticated`. Keep direct profile Data API access denied in both rollout stages. | Grant authenticated Data API callers owner-scoped profile `SELECT` and `INSERT`. |
| Provisioning | Keep explicit, retry-safe `POST /me/profile` and side-effect-free `GET /me`. Updates and deletion remain unavailable in the pilot. | The application-controlled provisioning contract is retained. |

The [authentication architecture](authentication-architecture.md) owns navigation and session behavior. The [profile data model](authentication-data-model.md) owns schema, name validation, and database permissions. The [API contract](../api/authentication-contract.md) owns request, response, and retry semantics.

## Gates before enabling profile access

1. Prove that documented, verified provider-signed evidence reliably identifies ordinary password sessions and excludes signup OTP and recovery sessions, including after refresh. If it cannot, obtain separate approval for a trusted server-controlled admission mechanism bound to the verified user and session. Missing, malformed, stale, or ambiguous admission evidence fails closed.
2. Design and verify the FastAPI-only database role, connection method, driver, credential handling, and pool configuration. Prove transaction-local verified ownership and cleanup on success, rollback, and connection reuse. Keep browser-facing Supabase keys limited to their approved provider uses.
3. Use separate reviewed UTC-timestamped migrations. The first creates `public.profiles` with closed grants and RLS, for example `YYYYMMDDHHMMSS_create_profiles_closed.sql`. A later `YYYYMMDDHHMMSS_grant_profile_runtime_access.sql` may add only the verified FastAPI runtime grants and owner policies. Rehearse the second migration locally and verify both security gates independently before permitting runtime access in a shared environment.

The earlier provider smoke test established email delivery and password recovery for one development account. The [security test plan](authentication-testing-strategy.md) covers the still-unverified admission, database authorization, and pooling behavior.

## Approved implementation order

| Step | Deliverable |
| --- | --- |
| 2.3.3.2 | Record the approved architecture and security boundaries. |
| 2.3.3.3 | Pin and verify local tooling and prepare the database test workflow. |
| 2.3.3.4 | Draft and locally verify the closed profile migration. |
| 2.3.3.5 | Establish ordinary-session admission and prove recovery denial, including refresh. |
| 2.3.3.6 | Draft the conditional runtime-access migration and test restricted grants, RLS, and transaction-local context. |
| 2.3.3.7 | Implement verified, retry-safe profile provisioning and retrieval in FastAPI. |
| 2.3.3.8 | Run local database, direct Data API, concurrency, pooling, and end-to-end security tests. |
| 2.3.3.9 | Review hosted schema drift and migration history. Apply reviewed migrations to development only after separate approval and verification of the relevant gates. |
| 2.3.3.10 | Run separately approved hosted development acceptance tests and record remaining release blockers. |

## Step 2.3.3.3 preparation

Use Supabase CLI **3.5.0** as the proposed exact pin for Windows validation. Confirm the pin runs with the workspace Node.js version, select a Docker-compatible local runtime and record its version, and document how both developers reproduce the same setup. Check the pinned CLI's generated config format and local seed and test paths before creating configuration. [Supabase CLI 3.5.0 release](https://github.com/supabase/cli/releases/tag/v3.5.0) · [Supabase local setup](https://supabase.com/docs/guides/local-development/cli/getting-started)

Use `npx.cmd supabase@3.5.0` for the proposed PowerShell invocation. In the next step, verify the version and local container health, then document init, start, status, local-only reset, database tests, and stop. Keep the stack unlinked from the hosted project and use synthetic fixtures. Tool installation, project initialization, and execution are outside Step 2.3.3.2. [Supabase CLI reference](https://supabase.com/docs/reference/cli/start)
