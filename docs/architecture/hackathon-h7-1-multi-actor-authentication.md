# H7.1 Multi-actor authentication and migration review

**H7.1 is conditionally accepted for the local hackathon MVP. Its technical verdict remains PARTIAL PASS.** H7.1A passed investigation and design, and H7.1B completed the approved shared local cutover and three-actor rehearsal. Issue #52. [H7.0 architecture](hackathon-h7-0-multi-actor-ui-ux-specification.md) · [Roadmap](development-roadmap.md)

## Repository and current boundaries

The clean starting branch was `feature/multi-actor-auth-premium-ui` at `0c1e1ac`, matching the local tracking ref and GitHub. The original H3 backup stash remains at `e1c4a9b90dd9b5b26d1bcde7a42001d4dc1f0c46`. The existing local stack uses Supabase GoTrue `v2.199.0`, Mailpit `v1.31.3` and PostgreSQL `17.12`. The read-only migration ledger contained 17 entries through `20261215180000`. Deferred commercial projection `20261213120000` and regulatory grants `20261214120000` were absent.

- The [Next Auth callback](../../frontend/src/app/auth/callback/route.ts) submits password signup, handles the signup/recovery OTP paths separately and revokes the temporary proof session. Login commits browser cookies only after ordinary-session admission and the authoritative application lookup. Sign-out clears the cookie family, including refresh cookies. The [Next proxy](../../frontend/src/proxy.ts) refreshes transport on selected paths. The [FastAPI admission helper](../../backend/app/api/protected.py) and [bearer verifier](../../backend/app/core/admission.py) validate the exact provider bearer, password AMR, verified identity and liveness. These checks remain independent of navigation.
- [Profile and business tables](../../supabase/migrations/) link the profile UUID to `auth.users.id` and the business owner to that profile. Existing [profile runtime transactions](../../backend/app/core/profile_database.py) bind the admitted UUID in a transaction-local setting. Owner RLS and restricted Storage remain in force. The Supabase `authenticated` claim and PostgreSQL runtime roles serve transport and database duties. Neither expresses an Artisan, Buyer or Operator entitlement.
- `/me`, profile and business operations, catalogue and private media, Studio, embeddings, market, readiness, Consultant and history, and private portfolio operations require a new Artisan policy at their trusted entry points. `/artisans`, approved showcases and current published media use their existing anonymous, restricted projection. H6 evidence covers these owner and publication boundaries. [H6 acceptance](hackathon-h6-5-2-mvp-acceptance.md)

## Signup identity binding

### Observed pinned-provider behavior

The provider probe used cached GoTrue, PostgreSQL and Mailpit images in a disposable Docker network namespace with no published ports and no external network. It used generated test credentials and synthetic addresses only. The isolated provider used email confirmation, six-digit configuration and the original 60-second send interval. The probe consumed the default local confirmation link through the pinned provider's typed signup verification endpoint and independently retrieved the identity with the exact bearer. It did not exercise the application's custom email template or Next callback, and its isolated signing configuration did not qualify the shared ES256 application admission path.

| Scenario | Genuine isolated result |
| --- | --- |
| New signup | HTTP 200 with a nonempty identity list, no confirmed email and no session. Password login before confirmation returned 400. |
| Immediate pending signup retry | HTTP 429 `over_email_send_rate_limit`, with no usable identity or session returned from that request. Keep the original pending verification and do not assign a role from the retry. |
| Signup confirmation and identity retrieval | Typed signup confirmation and exact-bearer `/user` each returned 200 with the same verified UUID. Subsequent ordinary password login returned 200 for that UUID. |
| Existing confirmed email | Signup returned HTTP 200 with an obfuscated UUID different from the existing confirmed identity, zero identities, and no session. The provider did not create an extra Auth row. |
| Concurrent signup | One run returned 200 and 500 for competing submissions. Only one response matched the identity that verified, and only one password worked. The disposable database contained two verified Auth rows for two distinct test emails across the whole run. Provider outcomes are unsuitable as proof of which role intent owns the transactional insert. |
| Client metadata | The provider retained the signup-supplied `role` field as user metadata. Authenticated profile metadata update returned 200 and changed that field without changing the verified UUID or provider role. It requires no application role authority. |

### Proposed binding contract

The signup response is suitable for displaying a neutral pending-verification state. It cannot authorize a role. OTP proof and authenticated `/user` corroborate the identity and email confirmation; they do not prove which request created it. In particular, comparing a normalized email or checking for a populated user ID leaves duplicate and concurrent requests ambiguous. Even server-issued claims can lag a role revocation, and editable user metadata supplies no entitlement. [Pinned GoTrue signup source](https://github.com/supabase/auth/blob/v2.199.0/internal/api/signup.go) · [Supabase signup contract](https://supabase.com/docs/reference/javascript/auth-signup) · [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security)

1. The same-origin Auth callback accepts distinct Artisan and Buyer registration intents. It chooses the role from a fixed server map. Accept only the email, password and allowed input fields through strict schemas, validate origin and rate, and never forward arbitrary metadata. Allocate a 30-minute registration intent with a hashed browser continuation handle and an independently generated marker digest. The original marker is server-only. Use a short-lived, host-only HttpOnly continuation cookie with appropriate same-site and secure attributes and without identity authority on its own. Keep the intent's canonical email private. The request sends the marker to GoTrue through the existing publishable-key client.
2. A narrowly scoped `BEFORE INSERT` trigger on `auth.users` reads the marker on that insert only, strips that field from `NEW.raw_user_meta_data` and attaches `NEW.id` to the exact unexpired open intent whose marker digest and canonical email agree. The deferred FK allows binding in the provider's insert transaction. Lock/conditional-update semantics admit one binding. A duplicate, replayed or unrecognized marker cannot attach an existing account. User metadata outside this transient path has no authority. A raw provider signup without a bound intent may create an Auth identity but defaults to no application role.
3. After a successful `type=signup` OTP verification, check the exact temporary bearer against the provider `/user` endpoint, compare its confirmed UUID and email to the bound intent and verify the browser continuation. Finalize only from the trusted server callback with a function that locks the intent and verified Auth identity and atomically inserts the active assignment, records the audit event and consumes the intent. Existing assignments never change here. If completion is interrupted after verification, allow the original browser to resume once through a fresh admitted password login for that same confirmed UUID and an unexpired bound intent. Missing or mismatched proof stays unassigned. Expired or lost continuity needs reviewed recovery. `type=recovery` never finalizes enrolment. Revoke temporary OTP sessions. Only ordinary password admission opens the role workspace.
4. Retry an unexpired registration in the original browser against the same intent and continue from the bound row if the Auth response was lost. Lock a unique outstanding email reservation so two role choices cannot race into the same identity. Other callers receive the same neutral pending response. Expired reservations move to a terminal state and allow fresh signup attempts, but a retry can never bind an existing Auth row retroactively. Prune or minimize expired private enrolment data under an approved retention procedure.

This adds a provider insert binding hook to the H7.0 proposal because identity confirmation by itself is insufficient for assigning the role selected during signup. It avoids placing a broad Auth administration credential in public registration. Hook behavior, marker stripping, stalled intent recovery and any provider transaction regression require isolated verification before activation.

## Legacy artisan classification and cutover

The shared inventory returned counts only. Of 41 Auth identities, 38 profiles had a linked business and met the candidate checks. There were zero business-linked profiles requiring review under those checks, zero profile-only rows, zero profile-to-Auth or business-to-profile orphans, and zero normalized-email conflict groups. Three Auth identities had no profile. Existing dependent counts were 57 products, 61 image rows, 15 analyses, zero consultation-history rows, eight portfolio drafts and one publication. These are observations for review, not a migration input by themselves.

1. Rehearse the approved backfill against disposable fixtures and inspect a fresh read-only shared inventory before cutover. Eligible automatic candidates come through the unique `business_profiles.owner_profile_id → profiles.id → auth.users.id` chain. Require an active confirmed email/password identity, a matching email-provider identity, no SSO/anonymous/deleted/banned state and no ambiguous normalized Auth email. Use the UUID join for ownership. Email comparisons detect ambiguity and never link owners together.
2. Auth-only, profile-only, conflicting, ambiguous and orphaned cases go to private owner review. For an in-progress legacy artisan, require a verified UUID, ordinary session proof and trusted historical onboarding evidence or owner approval before assigning Artisan. No blanket role for Auth users, and no inferred Buyer or Operator. Keep unresolved accounts unchanged and deny actor-gated access when enforcement begins. Resolve any legitimate user impact with the owner before cutover.
3. Generate a redacted count report and a restricted manifest of exact eligible UUIDs for approval. Stage the approved IDs server-side; lock and revalidate the qualifying relations in the cutover transaction. Insert role and audit rows for new approvals only. Repeat runs reconcile identical assignments and abort on a conflicting role or scope change. Compare before/after ownership fingerprints and dependent counts without printing IDs. Preserve existing Auth/profile/business UUIDs, private Storage paths, model/history rows and publication consent.
4. Add schema and inspected backfill before enabling the protected route guards. Verify owner, foreign-owner and anonymous behavior on the candidate stack, then activate new classifications and role guards together. If a release needs reversal, stop new enrolment and use a reviewed forward corrective migration or return the pre-H7 application only to an isolated pre-H7 data environment. Reverting to permissive artisan-only authorization on a provider already holding Buyer or Operator accounts would expose routes. Preserve actor assignments and audit history during rollback.

## Proposed migrations and grants

Use two forward-only revisions, ordered after the current head and named when H7.1B is authorized. The first establishes the private schema and role routines. The second applies the reviewed legacy backfill with transaction assertions. An isolated candidate SQL exercise is not a shared migration. The two deferred migrations stay separate.

| Proposed object | Exact constraints and policy |
| --- | --- |
| `app_access.actor_accounts` | `auth_user_id uuid` PK and FK to `auth.users(id) ON DELETE CASCADE`. Checked role `artisan\|buyer\|operator`, checked status `active\|suspended\|revoked`, created/updated UTC timestamps with ordering, and positive revision. One role per UUID. No automatic role transitions. Enable and FORCE RLS. `actor_read_own` allows SELECT only for the actor runtime on the UUID bound transaction-locally by FastAPI. No browser or runtime DML. |
| `app_access.enrolment_intents` | UUID PK, distinct unique 32-byte SHA-256 digests for continuation and insert marker, private normalized email, checked role Artisan or Buyer, checked `open\|bound\|consumed\|expired` state, UTC timestamps with expiry/consumption invariants, nullable unique bound Auth UUID referencing `auth.users(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED`. Partial unique index on canonical email for open or bound intents. Index expiry. Force RLS, no public or direct server-login DML; named definer owners get only command-specific policies for the routines below. |
| `app_access.actor_role_events` | Identity event PK, target Auth UUID recorded for audit, previous/new role and status, actor or system provenance, reason code, UTC timestamp and assignment revision. Append-only for the dedicated function owners; no runtime reads or update/delete. Target UUID is an audit reference without a cascading FK so events survive an authorized account deletion. Restrict review to trusted maintenance and define retention before rollout. |
| `auth.users` insert hook | A single narrowly scoped signature-locked trigger is the only proposed change to existing application/provider tables. Fixed search path, schema-qualified names, no dynamic SQL, no read of credentials. Only expected intent columns may be updated. Conditional binding and marker removal occur within the same Auth transaction. Trust no email/role value from a provider callback by itself. Verify effect on signup availability and test rollback and revocation before retaining the hook. |

**Database principals.** Use NOLOGIN owners for schema and separately scoped bind, enrolment and maintenance definer functions, with NOINHERIT/NOBYPASSRLS. The proposed `cgai_actor_lookup_login` selects only `auth_user_id, role, status, revision` through own-subject RLS. `cgai_actor_enrol_login` receives EXECUTE only on `reserve_enrolment`, `enrolment_status` and `finalize_enrolment`. The insert binder receives no login or callable application endpoint. Trusted maintenance receives only `assign_reviewed_actor`, `set_actor_status` and restricted audit SELECT. The binder owner can look up the digest, canonical email, state and expiry and update only bound UUID/state on intents. The enrolment owner can insert reservations, update terminal intent fields, insert an initial actor row and append its audit event. The maintenance owner can insert approved actor rows, update only status/revision/timestamps and append events. Give those owners column grants and operation-specific FORCE-RLS policies, with narrow Auth verification reads for finalization and maintenance. Revoke schema, table, sequence and routine privileges from PUBLIC, `anon`, `authenticated`, `authenticator` and browser service paths. Revoke default function EXECUTE and grant only named call sites. Keep the schema outside exposed PostgREST schemas. Preserve existing owner and publication grants.

**Boundaries and revocation.** Admission resolves active role by the verified UUID for each protected operation. The FastAPI role check runs before opening an owner Storage/data scope. For writes use a role row lock that conflicts with status updates through commit; for long-running AI work recheck at settlement in a fresh owner transaction. Scope the DB identity to that transaction and test checkout/reset of pooled connections. Revoked and suspended assignments deny on the next protected authorization and can be followed by provider session revocation. Operate H7.1 without a privileged browser credential or role-derived cookie.

## Minimal routes and API contracts

| Surface | Proposed H7.1 behavior |
| --- | --- |
| `GET /me/actor` | Return the admitted user's own `{role, account_state, destination}`. No email, member list, private profile, DB details or permissions beyond what the client needs. Allow only known role and destination enums; private, no-store. Invalid or expired admission returns 401, unassigned/wrong/suspended/revoked actor 403, and unverifiable provider/store state 503. Preserve 404 on foreign owner resources inside permitted artisan scope. |
| `POST /auth/enrol/artisan` and `POST /auth/enrol/buyer` | Proposed focused FastAPI handlers, used through the same-origin callback. Password and email use existing validation, provider errors are sanitized and duplicate states return neutral pending 202. Role is route-owned. Existing callback processes typed proof and opaque continuation with trusted server code. No public role write or Operator enrolment route. |
| `/login/artisan`, `/login/buyer`, `/login/operator` | Minimal variants reuse existing forms and password recovery. Validate the requested portal against authoritative role before committing new cookies. Wrong role receives generic denial and a fixed portal or login choice. `/login` remains a role-resolved compatibility entry. |
| `/register`, `/register/artisan`, `/register/buyer` | Existing registration keeps Artisan semantics. The Buyer variant uses the separate route-owned intent. Reuse verification, recovery, resend and signup-recovery separation with role-specific destinations allowlisted server-side. Reset does not change role. |
| `/artisan/dashboard`, `/buyer/dashboard`, `/operator/dashboard` | Server-guarded entry points. Artisan alias redirects to the existing `/dashboard` after Artisan admission; `/account` and `/onboarding` remain canonical for that role. Buyer and Operator show minimal authenticated workspaces with no commerce, monitoring, or ingestion controls. Wrong actor receives a denied view without rendering protected data; anonymous gets the fixed portal login. |

Use the existing proxy for session refresh and add explicit matchers for new pages and BFF paths. Pages, Route Handlers and FastAPI enforce access independently. Validate return destinations against a fixed role map; never interpret user-supplied destinations as a URL. Add role messages in English, Sinhala and Tamil and retain shared theme controls. Avoid per-role credential storage. On sign-out or switching invalidate user-scoped caches and pending requests, clear cookie state, then use a fresh normal sign-in or an isolated browser profile. Never let browser state satisfy authorization.

| Actor | Own Artisan workspace, resources and actions | Own Buyer workspace | Operator read-only workspace | Approved anonymous public content |
| --- | --- | --- | --- | --- |
| Anonymous | 401 | 401 | 401 | Allow |
| Artisan | Allow within ownership | 403 | 403 | Allow |
| Buyer | 403 | Allow | 403 | Allow |
| Operator | 403 | 403 | Allow | Allow |

## Trusted local demo provisioning

The proposed separate CLI requires an explicit local-demo flag, development mode, a verified checkout-local loopback Supabase target and specifically authorized invocation. The trusted provisioner privately supplies the local admin credential if needed. It never resides in browser code or normal public enrolment. Use approved fixture identifiers for `artisan@demo.example`, `buyer@demo.example`, `operator@demo.example`; require exact UUID and fixture-marker match on repeat runs. Create and verify real identities, set the intended role with the scoped maintenance transaction, and fail on an unmatched existing address, role conflict or unverified account. Use secure prompting or approved private storage for passwords, no password command-line arguments or plaintext output. Partial creation stops in a non-admitted state and can resume using a private ignored manifest. Retries preserve existing identity, password and ownership. The Artisan fixture uses only fictional data and existing approved synthetic imagery.

Use three independent browser profiles or ordinary logout and fresh password login through the selected portal. Clear in-flight requests, user-scoped cache and session state on replacement. Preserve only locale/theme/layout preferences. H7.1 establishes role-aware entry and clearance; the polished switcher belongs to H7.9. Public signups cannot request or learn any operator provisioning secret.

## Acceptance gates for H7.1B

- Verify positive, duplicate, no-intent and conflicting signup binding with the actual hook and pinned provider, including two-role tab/concurrency and a crash after Auth creation or OTP verification. Verify trusted Operator provisioning is private and idempotent, and local demo mode is closed in other environments.
- Verify RLS/grants under actual anonymous, authenticated, actor lookup, enrolment and maintenance logins. Check rollback, audited status changes, grant/projection denial, pooled identity clearance and exact preservation of legacy ownership and Storage. Perform isolated migration tests before approved shared application.
- Verify all nine actor-to-workspace pairs, expired/invalid/unverified/missing/revoked admission, direct API denial, owner-to-owner and private-image isolation, unchanged anonymous discovery and withdrawal, ordinary signup/recovery/logout and cross-tab session clearing. Run focused Pytest, Vitest and Playwright checks alongside Ruff, ESLint, TypeScript and relevant build checks.
- Full H7.1 acceptance requires real verified sessions for all three roles after approved application and scoped end-to-end checks. Planned tests and retained H6 evidence are separate from H7.1 implementation results.

## H7.1A verification and repository state

The pinned provider signup probe passed with two synthetic verified identities. A rollback-only PostgreSQL prototype used those UUIDs and passed the identity foreign key, one-role constraint, role allowlist, bound-identity RLS lookup, unbound and browser denial, lookup-role mutation denial and rollback checks. The complete proposed migration, insert hook, existing-user backfill, H7.1 application routes and three-actor end-to-end tests remain pending. Initial isolated startup and probe setup failures were corrected within the lab. Disposable services were stopped and no infrastructure was provisioned in the shared project.

At the end of H7.1A this report was the sole Git deliverable. The isolated probe and its output reside in ignored `backend/test-results/h7-1a/`. The project owner subsequently approved isolated implementation, the Artisan candidate rule and keeping the three Auth-only identities unassigned.

## H7.1B implementation and verification

The [actor access migration](../../supabase/migrations/20261217140000_create_actor_access.sql) defines the private role, enrolment and audit tables, least-privilege logins, constraints and RLS. An Auth insert hook binds an open enrolment to the exact newly inserted UUID and removes its marker. A separate Auth update hook removes the marker if the pinned provider writes original metadata during confirmation. Only two non-login routine owners may read the verification columns on `auth.users`, scoped by a trusted routine to one UUID. The [backfill migration](../../supabase/migrations/20261217141000_prepare_reviewed_artisan_backfill.sql) installs candidate and apply routines. Applying the SQL files alone creates zero role assignments.

The [Auth callback](../../frontend/src/app/auth/callback/route.ts) keeps the continuation in a callback-scoped HttpOnly cookie and sends the signup proof only after typed provider verification. FastAPI uses `POST /auth/enrol/complete` to verify the exact bearer and consume the matching bound intent under lock. An ordinary password login cannot complete enrolment. If verification succeeds but finalization is interrupted, or the browser loses its continuation, use trusted individual review. This is stricter than the H7.1A proposed password-login recovery path. A lost response after a successful database commit is safe to retry and does not duplicate the assignment.

With local actor access enabled on both applications, FastAPI checks the live role on role-protected requests. Existing Artisan routes require Artisan, and write transactions hold an active-role row lock through commit. The three workspace endpoints enforce the nine role/route combinations in FastAPI. Next resolves the role before saving login cookies and guards the corresponding pages server-side. The old login and registration URLs, private owner scope and anonymous public endpoints retain their existing contracts.

| Evidence | Result |
| --- | --- |
| Disposable GoTrue 2.199.0, PostgreSQL 17.12 and Mailpit | Actual provider insert bound the exact UUID. No role was present before proof. Typed verification, exact-bearer identity and normal password login succeeded. Auth metadata edits had no role authority, and confirmation did not leave a marker in metadata. |
| Duplicate and concurrent signup | Pending duplicate returned 429. The confirmed duplicate returned an obfuscated UUID and no session. The competing provider requests returned 200 and 500 with one verified identity and one usable password. Neither signup response grants a role. |
| Real PostgreSQL policies and routines | Wrong proof and wrong role rejected. Two legacy Artisan assignments replayed without extra rows. Buyer and Operator denied Artisan writes. One Artisan could read only their own product and private image row. Browser role and runtime lookup could not mutate roles. Revocation denied the next Artisan guard check. Two concurrent trusted Operator calls succeeded idempotently with one audit event. Exactly one of two competing Artisan/Buyer enrolment reservations won. The provisioning script's database functions reused the same fictional Artisan business on replay. The test transaction rolled back and all three disposable services were removed. |
| Application tests | 175 focused Pytest cases passed, including all nine combinations, direct API denial, anonymous directory access and catalogue/AI/readiness ownership regressions. A separate profile, business and pool run passed 104 cases. Four final Vitest files passed with 35 tests. The targeted desktop Playwright run passed seven tests and skipped the mobile-only test. These controlled HTTP and UI checks are separate from the live provider and SQL exercise. |
| Static and repository checks | Ruff lint and format, frontend ESLint, TypeScript, Next production build, Git whitespace and the changed-file credential pattern scan passed. No disposable container remained. The temporary Playwright listener was stopped after the browser assertions finished. |

The two environment templates contain disabled flags and empty credential placeholders. The landing page, model settings and existing migration files are untouched. The original H3 stash is intact.

### Git deliverables

- Backend under `backend/` — `.env.example`, `app/api/protected.py`, `app/api/router.py`, `app/api/routes/actor.py`, `app/core/admission.py`, `app/core/config.py`, `app/core/profile_database.py`, `app/main.py`, `scripts/provision_local_actors.py`, `tests/test_actor_access.py` and `tests/test_profile_database.py`.
- Frontend entry points under `frontend/` — `.env.example`, `src/app/artisan/dashboard/page.tsx`, `src/app/auth/callback/route.ts`, `src/app/buyer/dashboard/page.tsx`, `src/app/login/[portal]/page.tsx`, `src/app/operator/dashboard/page.tsx`, `src/app/register/[portal]/page.tsx` and `src/proxy.ts`.
- Frontend authentication under `frontend/src/features/auth/` — `account-destination.ts`, `components/actor-pages.tsx`, `components/live-auth.tsx`, `components/login-form.tsx`, `components/reset-password-form.tsx`, `components/verify-email-form.tsx`, `server/actor.ts` and `types/auth.ts`.
- Frontend supporting files under `frontend/` — `src/features/market-intelligence/presentation.tsx`, `src/i18n/messages/en.json`, `src/i18n/messages/si.json`, `src/i18n/messages/ta.json` and `tests/unit/auth-callback.test.ts`.
- Database and documentation — `supabase/migrations/20261217140000_create_actor_access.sql`, `supabase/migrations/20261217141000_prepare_reviewed_artisan_backfill.sql`, `docs/architecture/hackathon-h7-1-multi-actor-authentication.md` and `docs/architecture/development-roadmap.md`.

## Revalidated shared inventory

The H7.1B check evaluated the exact candidate query in a read-only repeatable-read transaction. It found 41 Auth identities, 38 eligible business-linked Artisan candidates and three Auth-only identities. There were zero profile-only cases, ineligible business-linked cases, ownership orphans or duplicate canonical-email groups. The sorted, comma-separated UUID manifest SHA-256 is `e04bcb5c28441e34cb30b97ec7bebe291af39776bed24f85767d3493ff85bd13`. Keep the UUID list inside the checkout-local DBA session or approved private storage.

Before cutover, the ledger contained 17 entries through `20261215180000`. Both H7.1 revisions, the deferred commercial and regulatory revisions and the shared actor schema were absent. The baseline contained 57 products, 61 private image rows, 15 analyses, zero saved consultations, eight portfolios and one portfolio publication.

## Reviewed shared cutover procedure

1. In a maintenance window, capture the existing 17-version ledger and restricted before-state ownership and publication fingerprints. Keep the existing application flags off while applying only `20261217140000_create_actor_access.sql` followed by `20261217141000_prepare_reviewed_artisan_backfill.sql` using the reviewed targeted local migration procedure. Do not use a broad pending-migrations command. Leave `20261213120000` and `20261214120000` deferred.
2. Use a DBA-only transaction with a short lock timeout. Lock `auth.users`, `auth.identities`, `public.profiles` and `public.business_profiles` in SHARE mode. Generate the sorted UUID array from `app_access.legacy_artisan_candidates()`, check count 38 and match its SHA-256 against the owner-approved digest above. Pass that exact array to `app_access.apply_legacy_artisans(uuid[])`, which independently rechecks equality under the locks. Abort on any mismatch or conflict. Confirm 38 active Artisan assignments, one audit event per new assignment and zero assignments for the three Auth-only identities before commit.
3. Provision separate credentials for `cgai_actor_lookup_login` and `cgai_actor_enrol_login` through the private DBA session. Set `CEYLON_ACTOR_LOOKUP_DB_PASSWORD` and `CEYLON_ACTOR_ENROL_DB_PASSWORD` in ignored backend configuration. Set the same independently generated `CEYLON_ACTOR_ENROLMENT_KEY` of at least 32 bytes in ignored backend and frontend configurations. Enable `CEYLON_LOCAL_ACTOR_ACCESS=true` together on the authorized local applications. Verify existing UUIDs, ownership fingerprints, dependent rows and publication state before admitting any new actor. Repeat the genuine portal and denial checks with the actual local ES256 admission path.
4. With separately authorized trusted provisioning, run `python -m scripts.provision_local_actors operator --apply` from `backend/` in its virtual environment and enter the approved verified Auth UUID at the hidden prompt. For demo aliases use `python -m scripts.provision_local_actors demo --apply` with `CEYLON_LOCAL_DEMO_ACCOUNTS=true`, checkout-local services and a privately entered modern local admin key. The CLI reuses only marked Auth fixtures, preserves their passwords on replay and seeds only the fictional Artisan profile and business. Disable the provisioning flag afterward. Operator registration stays closed.

The locked backfill block below produces no UUID output. Run it only in the approved DBA transaction after the two SQL revisions have been included. Confirm the audit, ownership fingerprints and dependent counts before issuing `COMMIT`. Roll back the transaction on a failed check.

```sql
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE auth.users, auth.identities, public.profiles, public.business_profiles IN SHARE MODE;
DO $review$
DECLARE
    manifest uuid[];
    digest text;
BEGIN
    SELECT array_agg(id ORDER BY id),
           encode(sha256(convert_to(string_agg(id::text, ',' ORDER BY id), 'UTF8')), 'hex')
      INTO manifest, digest
      FROM app_access.legacy_artisan_candidates() AS candidate(id);
    IF cardinality(manifest) IS DISTINCT FROM 38
       OR digest IS DISTINCT FROM 'e04bcb5c28441e34cb30b97ec7bebe291af39776bed24f85767d3493ff85bd13' THEN
        RAISE EXCEPTION 'The shared candidate manifest no longer matches approval';
    END IF;
    IF app_access.apply_legacy_artisans(manifest) IS DISTINCT FROM 38 THEN
        RAISE EXCEPTION 'The reviewed Artisan assignments did not reconcile';
    END IF;
END
$review$;
```

Reconcile the local migration ledger only after successful SQL application. The final ledger must contain exactly the original 17 versions plus the two reviewed versions. Verify it independently before enabling flags. The deferred versions must still be absent. Provision the two DB login passwords using the hidden psql `\password` prompts.

## Rollback and remaining assurance

An error before commit rolls back the affected SQL transaction. The trusted backfill routine never changes Auth, profile, product, Storage, analysis, history or publication rows. If there is a post-commit fault, stop enrolment and restrict protected service admission while preparing a reviewed forward corrective migration. Keep the assignments, events and existing user data. Disable runtime credentials or remove the affected new hooks and grants through that corrective migration if needed. Once non-Artisan identities exist, keep legacy artisan-only application authorization offline against that database. A pre-H7 application can run against an isolated pre-H7 data copy.

The disposable setup used a separate signing configuration and verified trusted routine replay and concurrency. The shared cutover and rehearsal below cover ES256 browser login, real Storage delivery and demo CLI replay. An expired or interrupted enrolment requires manual review. Expired intent retention needs a separate reviewed policy. Hosted activation and H7.2 are outside this checkpoint.

The owner subsequently approved the two named migrations and exact manifest digest. The shared execution and remaining acceptance gates are below.

## Shared local cutover

The checkout-local database and gateway labels matched the repository. The backend actor and demo flags were off at preflight, and no application was listening on either configured app port. A PostgreSQL custom-format recovery archive was created inside the local database container with mode 0600 in a mode 0700 directory. The archive was hashed, its table-of-contents entries were checked, and `pg_restore` read and decoded it into a discard sink. This verifies the archive is readable. A complete restore into a second running database was outside this cutover.

The two DDL revisions, exact backfill, audit checks and the two ledger entries committed in one transaction. The transaction locked the relevant tables and rechecked the 38-candidate SHA-256, 41 original Auth identities, three unassigned Auth-only identities, zero normalized-email conflicts and zero ownership orphans immediately before backfill. It verified 38 active Artisan assignments with 38 matching legacy audit events, forced RLS on all three actor tables, the Auth hooks and narrowed policy, runtime function grants and the assignment constraints. All 12 before/after fingerprints matched across the original Auth users and identities, profiles, business ownership, catalogue, private image and Storage metadata, analysis and consultation history, portfolio drafts, publications and publication assets.

The committed migration ledger contains the original 17 entries plus only `20261217140000` and `20261217141000`, for 19 total. The deferred `20261213120000` and `20261214120000` revisions are absent.

```text
20261206075129  20261206131708  20261206143030  20261207185000
20261208100000  20261208120000  20261208140000  20261208160000
20261209130000  20261209160000  20261209173000  20261210100000
20261210100500  20261210110000  20261215140000  20261215160000
20261215180000  20261217140000  20261217141000
```

The shared database exposed a difference from the isolated launcher. The ordinary local `postgres` socket login could see the actor schema but could neither call the trusted assignment routine nor assume the profile write role. The local provisioning CLI now uses the verified checkout-local administrative socket for those two calls. Two actual CLI invocations through the pinned gateway provisioned the three approved fictional demo accounts and replayed the same UUIDs with exactly three demo audit events. No existing password was reset. Verification passwords for the new demo accounts were generated privately and protected with Windows user-scoped encryption in ignored local verification storage.

### Genuine shared browser and Storage checks

The isolated service probes had mocked the application connection constructor. The first shared run exposed that the two new database subclasses inherited the base dataclass constructor defaults and failed their fixed-principal check. Both now declare their own dataclass fields, with targeted tests covering the restricted principals, SCRAM and the lookup connection’s read-only default. The shared provider issued ES256 tokens and the final browser run used real password login, authorized account routing, genuine provider refresh and application logout with session cookie removal for all three demo actors.

| Genuine authenticated actor | Artisan workspace | Buyer workspace | Operator workspace |
| --- | --- | --- | --- |
| Artisan | 200 | 403 | 403 |
| Buyer | 403 | 200 | 403 |
| Operator | 403 | 403 | 200 |

The matrix shows direct FastAPI results. All three authorized Next pages loaded, and all six wrong-role browser URLs returned 404. The Buyer and Operator could not access private Artisan account, product, portfolio or demo image endpoints. The demo Artisan uploaded fictional swatch imagery to actual local Storage and received a private WebP from the owner endpoint, with anonymous access denied. The same Artisan received 404 for a pre-existing Artisan’s historical image, and an anonymous caller received 401. The sample remains a private draft in the approved fictional Artisan demo business.

A separate Buyer registered through the browser, retrieved the local email code, verified it and completed the exact bound intent. Ordinary password login opened the Buyer workspace and denied both other roles. The Operator registration page returned 404 and the callback rejected the Operator registration request with 422. The mobile-only Playwright authentication and landing test passed. The final focused Pytest run passed 45 tests, including blocked demo provisioning without opt-in, in production and away from the approved loopback target. Ruff lint and formatting passed for the four backend files changed during this integration.

The disposable Buyer was identified by its exact synthetic address, UUID, fixture name, bound intent and lack of Artisan dependencies. Its Auth identity, assignment, enrolment, test audit entry and one verification email were removed. Post-rehearsal checks found zero disposable identity or role rows and verified the original 12 relation fingerprints a second time, excluding only the three approved demo identities and their fictional profile, business and private swatch. The final role inventory is 39 Artisans, one Buyer and one Operator, plus the original three unassigned Auth-only identities. The existing publication count is one.

The owner directed the review to proceed without a pre-existing Artisan password check. Those users’ Auth IDs, ownership and historical records were verified by locked database fingerprints, and the restricted publication reader could still read the existing projection. A genuine pre-existing Artisan browser login and owner delivery of that Artisan’s historical image were skipped. The current public discovery HTTP path was not rerun because its existing publication reader password was unavailable. The H6 public HTTP verification remains historical evidence. No existing role credential was changed to perform that check.

The application actor flags were enabled only in the controlled local verification processes. Those processes were stopped after verification. No persistent runtime flags were changed. The schema and 38 backfilled assignments are active in the shared database, and the three fictional demo accounts remain available for future approved local work.

This integration changed `backend/app/core/profile_database.py`, `backend/scripts/provision_local_actors.py`, `backend/tests/test_actor_access.py`, `backend/tests/test_profile_database.py` and this report. The broader H7.1 working-tree inventory remains listed above. The local changes are ready for review. Commit and push still require approval. The H3 backup stash remains intact, and H7.2 has not started.

## Conditional acceptance and final H7 rehearsal

The project owner accepts the local hackathon MVP with H7.1's technical PARTIAL PASS. The migration, manifest and fingerprint checks, genuine three-actor browser journeys, cross-role denial, private demo media and trusted provisioning replay remain accepted evidence.

The final H7 rehearsal will cover three deferred checks:

- Sign in with a pre-existing, backfilled Artisan's ordinary password and confirm their existing business and catalogue.
- Retrieve that Artisan's historical private image as its owner through the normal application path.
- Verify public artisan discovery over HTTP without a session, using the existing publication reader credential configured in the API.

Use an approved legacy account and enter the existing credentials privately. These checks remain rehearsal gates. They do not block review or an authorized commit of H7.1.

## Start the accepted local demo

Use the same Windows account that ran the shared verification and the existing checkout-local Supabase stack. The gateway listens on `127.0.0.1:54321` and PostgreSQL on `127.0.0.1:54322`. Start the applications from the repository root in two PowerShell terminals. Use `http://localhost:3000` in the browser. The Auth callback checks that exact origin and Next calls the API at `http://127.0.0.1:8000`. The full demo launcher uses the installed dependencies and the existing H6 local model assets and settings. [Hackathon demo runbook](../deployment/hackathon-demo-runbook.md)

In **each** terminal, load the Windows user-encrypted vault into a private shell variable. Its path is Git-ignored. The vault stays encrypted on disk.

```powershell
$h71VaultPath = '.\backend\test-results\h7-1b\shared-local-credentials.dpapi'
$h71SecureVault = ConvertTo-SecureString -String (Get-Content -Raw -LiteralPath $h71VaultPath)
$h71Vault = [Net.NetworkCredential]::new('', $h71SecureVault).Password | ConvertFrom-Json
```

In the **API terminal**, keep the existing profile database password configured in the ignored `backend/.env` as `CEYLON_PROFILE_DB_PASSWORD`. Export the current passwords for `cgai_actor_lookup_login` and `cgai_actor_enrol_login`, plus the shared coordinator key. For the public discovery rehearsal, also read the existing publication reader password at the hidden prompt. The launcher resolves the verified local publishable and private Storage credentials, configures development and local Auth, and binds the API to loopback.

```powershell
$env:CEYLON_LOCAL_ACTOR_ACCESS = 'true'
$env:CEYLON_LOCAL_DEMO_ACCOUNTS = 'false'
$env:CEYLON_ACTOR_LOOKUP_DB_PASSWORD = $h71Vault.lookup
$env:CEYLON_ACTOR_ENROL_DB_PASSWORD = $h71Vault.enrol
$env:CEYLON_ACTOR_ENROLMENT_KEY = $h71Vault.coordinator
Remove-Variable h71Vault, h71SecureVault, h71VaultPath

# Required when rehearsing anonymous public discovery.
$h71Publication = Read-Host 'Existing local publication reader password (Enter to skip)' -AsSecureString
if ($h71Publication.Length -gt 0) {
    $env:CEYLON_PUBLICATION_DB_PASSWORD = [Net.NetworkCredential]::new('', $h71Publication).Password
}
Remove-Variable h71Publication
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -Mode Api
```

In the **frontend terminal**, export only the coordinator key and actor opt-in. The launcher resolves the local publishable key and sets `NEXT_PUBLIC_CEYLON_LOCAL_AUTH=1`, the loopback Supabase URL and the API origin. Close both terminals when finished to clear their process-scoped environment.

```powershell
$env:CEYLON_LOCAL_ACTOR_ACCESS = 'true'
$env:CEYLON_ACTOR_ENROLMENT_KEY = $h71Vault.coordinator
Remove-Variable h71Vault, h71SecureVault, h71VaultPath
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\backend\scripts\start_hackathon_demo.ps1 -Mode Frontend
```

| Existing demo account | Browser entry | Vault field |
| --- | --- | --- |
| `artisan@demo.example` | `http://localhost:3000/login/artisan` | `artisan` |
| `buyer@demo.example` | `http://localhost:3000/login/buyer` | `buyer` |
| `operator@demo.example` | `http://localhost:3000/login/operator` | `operator` |

Use separate browser profiles or fully sign out before switching roles. Use a trusted password manager or transfer the chosen vault value directly into the browser password field. If using the clipboard, turn off its history and sync first. In a separate PowerShell terminal run the vault prelude, use `Set-Clipboard -Value $h71Vault.artisan` with the chosen field, paste into the password field, then run `Set-Clipboard -Value ''` and close the terminal. Keep passwords, privileged keys and the coordinator key out of command arguments, transcripts and Git. If the vault is unavailable to the current Windows user, obtain the current credentials from the authorized local operator through a private channel. Signing in to the three existing accounts requires no provisioning.
