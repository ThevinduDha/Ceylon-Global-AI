# Authentication data and access model

**Status** · Schema and access boundary approved in [Step 2.3.3.2](closed-profile-access-decision.md). The table, restricted roles, runtime grants and policies are implemented locally. Developer A verified all 22 local runtime authorization cases. Production integration remains pending. [Runtime access design](profile-runtime-access-decision.md) · [API contract](../api/authentication-contract.md) · [Test strategy](authentication-testing-strategy.md)

## Minimal application profile

Use `public.profiles` for one display profile per verified Auth user. Supabase Auth owns email, password, verification and sessions. Keep business attributes, contact details, onboarding progress, password material and tokens out of this table. Business records and durable onboarding state belong to Phase 03.

| Column | Type | Proposed constraint and default |
| --- | --- | --- |
| `id` | `uuid` | Primary key and foreign key to `auth.users(id)` with `ON DELETE CASCADE` for this minimal profile. No generated default. It must equal the authenticated user UUID. |
| `full_name` | `text` | Required, with no default. Store the canonical name defined below. Check its length and canonical form in PostgreSQL. |
| `created_at` | `timestamptz` | Required. Database default `now()`, immutable to the user. |
| `updated_at` | `timestamptz` | Required. Database default `now()`. Add database-maintained update behavior only in the later editing design. |

The primary-key index covers profile lookups and duplicate prevention. No further columns or indexes are approved for the pilot.

### Canonical full name

Trim only the leading and trailing code points in the following fixed set. The set follows Unicode `White_Space` and is listed explicitly so all three implementations agree.

`U+0009–U+000D`, `U+0020`, `U+0085`, `U+00A0`, `U+1680`, `U+2000–U+200A`, `U+2028`, `U+2029`, `U+202F`, `U+205F`, `U+3000`. [Unicode character properties](https://www.unicode.org/Public/UCD/latest/ucd/PropList.txt)

Count 1–100 Unicode code points after trimming. Preserve all internal spacing and the original Unicode representation, including combining marks. Reject NUL and invalid Unicode scalar input such as an unpaired surrogate. TypeScript should count by code point and Python should use the length of the validated string. Use the same explicit trim set in both languages, since JavaScript `trim()` and Python `strip()` differ. PostgreSQL should verify the stored value equals its explicitly trimmed form and apply `char_length` on a UTF-8 database. Validate by code point, independent of collation, bytes, or grapheme count. [PostgreSQL string functions](https://www.postgresql.org/docs/current/functions-string.html)

### Creation and update

- Provision only after email confirmation, fresh password login, and ordinary-session admission through the idempotent `POST /me/profile` contract. Treat validated signup `user_metadata` as a display-name suggestion. Collect the name during account setup if the suggestion is missing or unsuitable. Keep `GET /me` side-effect free.
- Keep profile creation application-controlled. An `auth.users` signup trigger could run before confirmation and couple provider signup to an application table failure.
- A future profile edit updates only `full_name` through a validated user-owned operation. Keep `id` and timestamps outside user update grants. Use consecutive versioned migrations for any later schema and policy adjustments. [Supabase user data guidance](https://supabase.com/docs/guides/auth/managing-user-data)

For account deletion, the Auth deletion path is a future trusted operation. Confirm ownership and reauthenticate for destructive actions. The database cascade can remove this minimal profile, while future business records, Storage objects, audit retention, backups and outstanding sessions need explicit lifecycle policies. Assess those dependencies before enabling account deletion. Keep profile delete privileges off ordinary user roles in the pilot.

## Roles and ownership

| Role | Authority |
| --- | --- |
| Standard artisan or business user | An email-confirmed user with an admitted ordinary session. Once the profile gates are verified, that user can read and provision only their own profile through FastAPI. |
| Platform administrator | Reserved. Public registration contains no role field, and the pilot grants no administrative permissions. Future privileges should use an authoritative, server-maintained role assignment store with audited, least-privilege access. A signed claim can be a performance hint once its issuing path is controlled, with live authority checks for sensitive operations. |

Use the verified Supabase `sub` UUID for ownership. Ignore any request-supplied role or user ID when deciding access. Supabase `user_metadata` is editable by users and is unsuitable for roles or ownership. Reject extra authorization fields at backend boundaries and restrict grants so direct Data API calls cannot update ownership or privileged attributes. Administrative dashboards, user management, role assignment and cross-user reads are deferred. [Supabase Auth user metadata](https://supabase.com/docs/guides/auth/users)

## Approved grants and RLS boundary

Create the table with RLS enabled, no access policies, and effective privileges denied to `PUBLIC`, `anon`, and `authenticated`. Keep direct Data API access denied even after runtime access is enabled. Review automatic and inherited grants in the chosen environment.

The later migration may grant the FastAPI-only runtime role `SELECT` on the approved response columns and column-level `INSERT` on `id` and `full_name`. No runtime `UPDATE` or `DELETE` grant is permitted in the pilot. The role must have no ownership, `BYPASSRLS`, or unnecessary inherited privileges. Data API roles must be unable to assume it. Owner `USING` and insert `WITH CHECK` predicates must compare the row ID with transaction-local verified ownership. Missing or invalid context must deny access.

FastAPI sets ownership context only after verifying identity and admitting the ordinary session. Keep context scoped to the same transaction as the database work and verify cleanup on commit, rollback, and pool reuse. Authenticated TCP, two-user isolation and physical pool reuse passed locally with runtime policies enabled. Keep service-role keys out of ordinary profile operations. [Restricted database access decision](restricted-database-access-decision.md) · [Rollout gates](closed-profile-access-decision.md#gates-before-enabling-profile-access)
