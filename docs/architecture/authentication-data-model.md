# Authentication data and access model

**Status:** Proposed in Phase 02, Step 2.1. The pilot has no implemented application profile schema or profile policies. Related documents: [architecture](authentication-architecture.md), [API contract](../api/authentication-contract.md), [UI handoff](../requirements/authentication-ui-contract.md), and [test strategy](authentication-testing-strategy.md).

## Minimal application profile

Use `public.profiles` for one display profile per verified Auth user. Supabase Auth owns email, password, verification and sessions. Keep business attributes, contact details, onboarding progress, password material and tokens out of this table. Business records and durable onboarding state belong to Phase 03.

| Column | Type | Proposed constraint and default |
| --- | --- | --- |
| `id` | `uuid` | Primary key and foreign key to `auth.users(id)` with `ON DELETE CASCADE` for this minimal profile. No generated default. It must equal the authenticated user UUID. |
| `full_name` | `text` | Required. Trim surrounding whitespace and require 1–100 Unicode characters. Preserve internal spacing and international names. Enforce a database length and nonblank check. No default. |
| `created_at` | `timestamptz` | Required. Database default `now()`, immutable to the user. |
| `updated_at` | `timestamptz` | Required. Database default `now()`. A database-maintained update mechanism sets this on a valid write. |

### Creation and update

- **Recommended:** Provision from the application after email verification with the authenticated, idempotent `POST /me/profile` contract. A concurrent request or retry returns the existing profile without overwriting its name. The adapter may use validated signup `user_metadata` only as a display-name suggestion. If metadata is absent or unsuitable, collect the name during account setup. Verified sessions survive transient provisioning failures. Offer retry at the onboarding gate.
- **Alternative:** A database trigger on `auth.users` would create profiles automatically and reduce application calls. It can run at signup before email verification and couple failures in an application table, trigger privileges or metadata handling to Auth account creation. App-managed creation makes verification and retry explicit, at the cost of handling missing profile rows. Defer any Auth-user trigger unless a later operational requirement warrants it.
- A future profile edit updates only `full_name` through a validated user-owned operation. Keep `id` and timestamps outside user update grants. Use consecutive versioned migrations for any later schema and policy adjustments. [Supabase user data guidance](https://supabase.com/docs/guides/auth/managing-user-data)

For account deletion, the Auth deletion path is a future trusted operation. Confirm ownership and reauthenticate for destructive actions. The database cascade can remove this minimal profile, while future business records, Storage objects, audit retention, backups and outstanding sessions need explicit lifecycle policies. Assess those dependencies before enabling account deletion. Keep profile delete privileges off ordinary user roles in the pilot.

## Roles and ownership

| Role | Authority |
| --- | --- |
| Standard artisan or business user | A verified Supabase Auth user whose application operations are scoped to owned resources. At pilot launch, ordinary authenticated users have the same role and can read and provision only their own profile. Profile editing and business operations are introduced with their own requirements. |
| Platform administrator | Reserved. Public registration contains no role field, and the pilot grants no administrative permissions. Future privileges should use an authoritative, server-maintained role assignment store with audited, least-privilege access. A signed claim can be a performance hint once its issuing path is controlled, with live authority checks for sensitive operations. |

Use the verified Supabase `sub` UUID for ownership. Ignore any request-supplied role or user ID when deciding access. Supabase `user_metadata` is editable by users and is unsuitable for roles or ownership. Reject extra authorization fields at backend boundaries and restrict grants so direct Data API calls cannot update ownership or privileged attributes. Administrative dashboards, user management, role assignment and cross-user reads are deferred. [Supabase Auth user metadata](https://supabase.com/docs/guides/auth/users)

## Proposed grants and RLS

1. Enable RLS on `public.profiles` before exposing it. Grant no access to `anon`. Grant the `authenticated` role only approved column operations, and restrict policy predicates to non-anonymous Auth users. Verify the confirmation configuration so pilot sessions correspond to verified accounts.
2. **SELECT:** Allow the owning authenticated user when `auth.uid() = id`. Expose only the application profile columns needed by the API.
3. **INSERT:** Allow only `id` and `full_name`. Use an ownership `WITH CHECK` that requires the row's `id` to equal the current Auth UUID. Database defaults fill timestamps. Validate name invariants at the database as well as the API because users may reach the Data API directly.
4. **UPDATE:** Reserve the owner-only policy until editing is enabled. Grant update on `full_name` only and use both owner `USING` and owner `WITH CHECK` predicates. Keep timestamp maintenance internal. **DELETE** stays unavailable to ordinary users.
5. Pass the verified original user bearer to PostgREST so PostgreSQL evaluates RLS with that session. Never use a service-role or secret key for ordinary user operations. Record all approved grants and policies in `supabase/migrations/`, following the [repository's migration conventions](supabase.md).
