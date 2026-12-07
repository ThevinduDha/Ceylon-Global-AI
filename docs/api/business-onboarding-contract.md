# Business onboarding API contract

**Phase 05 · Step 5.3 implemented and verified locally.** These contracts extend the existing FastAPI account flow. The [architecture](../architecture/business-onboarding-architecture.md) defines the data model, codes and route behavior. The [authentication contract](authentication-contract.md) supplies the existing admission and error conventions.

## Operations

| Method and path | Purpose and decision |
| --- | --- |
| `GET /me` | Extend the existing account read with the owned business profile and authoritative onboarding status. Use it for route admission, dashboard and editor hydration. |
| `POST /me/onboarding/complete` | Create the first full business profile and let PostgreSQL set completion at insertion. |
| `PUT /me/business` | Replace the editable fields of the caller's existing business with a revision check. |
| `GET /me/business`, `GET /me/onboarding` | Omit both. The aggregate account read already provides the required snapshot in one request. |
| `POST /me/profile` | Retain the existing account provisioning endpoint and its current `201` and `200` responses. |

### Common admission and transport

Every operation requires exactly one bearer header with a currently admitted ordinary session. Use the existing FastAPI admission logic, including the local integration gate, independently of the Next.js guard. Verify trusted signed password-origin evidence, exact-bearer provider liveness and confirmed email. Derive the PostgreSQL owner from the verified subject UUID. Both writes require an existing display profile for that subject. Use the existing request boundary to authorize before protected body validation and before acquiring a PostgreSQL connection. Recovery or verification sessions cannot enter the module. [Current admission implementation](../../backend/app/core/admission.py)

The browser submits to the same-origin Next.js `POST /onboarding/complete` handler, which checks origin, JSON content type and bounded body size and independently admits the session. The server-only client calls the explicitly configured FastAPI local origin with the admitted token in the Authorization header. FastAPI receives no ambient cookies. The server-to-server pattern uses the existing CORS configuration. The endpoints use bounded network and SQL timeouts, send `Cache-Control: private, no-store` on all responses, and return success after the database transaction exits successfully.

## Schemas

### BusinessInput

A JSON object with these exact fields. Reject unknown keys, including owner IDs, business IDs, province, status, timestamps and revision. The update envelope defines the sole accepted client revision field. Require JSON for writes and cap the request body at 8 KiB, enforced while reading. Schema types are strict and codes match exactly.

| Field | JSON type | Required and validation |
| --- | --- | --- |
| `name` | string | Required. Apply the existing display-profile Unicode edge whitespace set. Require 1–100 Unicode code points after trimming, preserve internal spacing and Unicode representation, and reject NUL and unpaired surrogates. |
| `business_type` | string | Required. One business-type code. |
| `district_code` | string | Required. One district code. Derive `province_code` from the known mapping. |
| `business_stage` | string | Required. One stage code. |
| `primary_craft` | string | Required. One craft code. |
| `sales_channels` | array of strings | Optional, default `[]`. Up to five distinct sales-channel codes. Reject null. |
| `market_experience` | string or null | Optional, default `null`. If set, use one market-experience code. `none` is an explicit answer. |
| `objectives` | array of strings | Optional, default `[]`. Up to three distinct objective codes. Reject null. |

The API canonicalizes set-like arrays by ASCII code sort before comparison or storage. Use the same allowlists and Unicode fixtures in Pydantic, Zod and the reviewed database constraints where applicable. Optional fields can be omitted in either write. On `PUT`, omission resets them to their documented defaults because the operation replaces the editable representation. The editor normally submits the full prefilled form. [Business labels and codes](../architecture/business-onboarding-architecture.md#business-labels) · [Canonical trim set](../architecture/authentication-data-model.md#canonical-full-name)

### Business

All `BusinessInput` keys are always present in a successful response, including empty arrays or a null `market_experience`. Add the following server-owned fields.

| Field | JSON type | Meaning |
| --- | --- | --- |
| `id` | UUID string | Stable business identifier. The business owner is implicit in the admitted session. |
| `province_code` | string | Province code from the saved district. |
| `onboarding_completed_at` | RFC 3339 timestamp | Server-owned completion time, with time zone. |
| `created_at`, `updated_at` | RFC 3339 timestamps | Creation and last change, with time zone. |
| `revision` | integer | Positive PostgreSQL integer, starting at 1. Changes on a material update. |

### Account

Preserve the existing account payload fields. Add `business` and replace the constant status with the persisted result.

| Field | JSON type | Meaning |
| --- | --- | --- |
| `id` | UUID string | Verified caller subject. |
| `profile` | object or null | Existing response with `id`, `full_name`, `created_at` and `updated_at`, or null if absent. A present profile ID matches `id`. |
| `onboarding_status` | `"not_started"` or `"complete"` | `complete` if the owner has a committed business row. An absent row yields `not_started`. These two states cover the atomic submission model. |
| `business` | Business or null | Null iff the status is `not_started`. A non-null business also requires a non-null profile. |

## Endpoint behavior

### Read account and onboarding

`GET /me` takes no body or resource identifier. Return `200` with `Account`, including when the caller lacks a display profile or business. Use one parameterized read under the existing owner-bound transaction, joining the caller's visible `profiles` row to `business_profiles` by `owner_profile_id`. Apply RLS to both tables. If the admitted owner has no profile, return both nullable values as null. If the lookup fails, return an error and no account snapshot. The operation is read-only and safe to retry. Expected errors are `401`, `403`, `500` and `503` as listed below.

```json
{
  "id": "83bea04b-ee34-4719-90b8-c97f7c593afd",
  "profile": null,
  "onboarding_status": "not_started",
  "business": null
}
```

### Complete onboarding

`POST /me/onboarding/complete` accepts `BusinessInput`. After admission and validation, check the caller's display profile within the owner-bound transaction. If missing, return `409 PROFILE_REQUIRED`. Insert only the verified owner and canonical input values into `business_profiles`. Database defaults set the new ID, completion timestamp, edit timestamps and revision. Use the unique owner as the create conflict target with insert-or-ignore and return `201` with `Business` if this request creates the row.

If the insert returns no row, use a separate owner-scoped read in the same `READ COMMITTED` transaction so a committed winner is visible. Return `200` with the existing `Business` if the editable fields equal the canonical submitted fields. If the payload differs, return `409 ONBOARDING_ALREADY_COMPLETE` with no write and no private data in the error. This also applies if another request completed onboarding and then edited it before the retry. If the winning transaction rolled back, a contender can create the row. A race interrupted by a lock timeout, a lost parent between checks, or an inconsistent follow-up read returns a sanitized service error. [Existing profile concurrency pattern](../architecture/profile-runtime-access-decision.md#retry-safe-provisioning)

The client can retry an ambiguous completion with the same payload or refresh `GET /me`. If the server reports a different saved profile, refresh guarded state and let the user review the current business before editing. Expected errors are `401`, `403`, `409`, `422`, `500` and `503`.

### Update the business profile

`PUT /me/business` accepts a JSON object with exactly `business` (`BusinessInput`) and `expected_revision` (a strict integer in the range 1–2,147,483,647 from the last read or successful write).

```json
{
  "expected_revision": 1,
  "business": {
    "name": "Coastal Batik Studio",
    "business_type": "small_business",
    "district_code": "galle",
    "business_stage": "selling",
    "primary_craft": "batik",
    "sales_channels": ["direct_in_person"],
    "market_experience": "local_only",
    "objectives": ["find_export_markets"]
  }
}
```

In the owner-bound transaction, check the display profile, then lock and read only the caller's business row with `SELECT … FOR NO KEY UPDATE`. Return `409 PROFILE_REQUIRED` for a missing display profile or `409 ONBOARDING_REQUIRED` for a missing business. Compare the locked row's revision with `expected_revision`. If different, return `409 BUSINESS_VERSION_CONFLICT` and leave the row intact. If the revision matches and all fields are equivalent, return the current `Business` with `200`. If the fields changed, update the editable columns, let PostgreSQL maintain revision and `updated_at`, and return the new `Business` with `200` after commit. Preserve business ID, ownership, creation and completion timestamps. The business column grants cover the lock, and RLS applies to both the lock and write. [PostgreSQL locking privileges](https://www.postgresql.org/docs/17/sql-select.html#SQL-FOR-UPDATE-SHARE) · [PostgreSQL row policy checks](https://www.postgresql.org/docs/17/sql-createpolicy.html)

The lock serializes competing updates. If two different edits use the same revision, only one can change the row and the other either sees a revision conflict or receives a retryable service failure on contention. An equivalent no-op can succeed without advancing the revision. After a lost response or revision conflict, fetch `GET /me` and compare its canonical fields with the intended save. Matching values can be shown as saved. For a differing revision and payload, retain local edits and ask the user to review the latest values before resubmitting. Never silently replace a newer saved edit. Expected errors are `401`, `403`, `409`, `422`, `500` and `503`.

The browser sends the strict replacement envelope to `PUT /settings/business/update` on the local app origin. Next.js admits the ordinary session, limits JSON to 8 KiB and forwards the admitted bearer to FastAPI. It reads `GET /me` after a successful, ambiguous or conflicting write and reports success only when the canonical saved values match. The editor can read the same adapter with `GET` after a lost browser response or when the user explicitly loads the latest version. Both responses use private no-store and expose only the editable values and revision. A newer, different revision leaves the draft intact and requires explicit replacement before another save. An uncertain attempt can be retried with the same revision and payload.

## Error responses

Use the existing `error.code` and `error.message` envelope. A validation response may include `error.field_errors`, a mapping from safe field names to generic error messages, and an optional server-generated `error.request_id` can correlate responses. Use `business.<field>` for nested editor fields. Key names come from documented fields. Map codes and field names to localized frontend messages and keep raw input, provider responses, SQL errors, identifiers and secrets out of error bodies and logs.

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Check the marked fields and try again.",
    "field_errors": { "business.name": "Enter a business name." }
  }
}
```

| HTTP | Code | Meaning and recovery |
| --- | --- | --- |
| 401 | `AUTH_REQUIRED` | Missing, invalid or revoked bearer. Return `WWW-Authenticate: Bearer`. |
| 403 | `FORBIDDEN` | Verified identity fails ordinary-session eligibility or its bearer is ineligible for this operation. Includes unconfirmed email and recovery-only sessions. |
| 409 | `PROFILE_REQUIRED` | Complete the existing display-profile setup first. |
| 409 | `ONBOARDING_REQUIRED` | Complete onboarding before editing a business. |
| 409 | `ONBOARDING_ALREADY_COMPLETE` | A business exists with different saved values. Reload current state. |
| 409 | `BUSINESS_VERSION_CONFLICT` | The editor's expected revision differs from the current one. Reload and review. |
| 422 | `VALIDATION_ERROR` | Invalid JSON, media type, body size, fields or revision. Map FastAPI validation failures to the sanitized envelope. |
| 500 | `INTERNAL_ERROR` | Unexpected fault. Return generic copy and record sanitized context. |
| 503 | `SERVICE_UNAVAILABLE` | Verification, connectivity, pool, database or required state lookup unavailable. Keep private UI gated and offer retry where safe. |

The current business validators return the generic `VALIDATION_ERROR` envelope. The wizard uses Zod for field-specific guidance and localizes API errors by code. Its Next.js adapter checks the canonical write response and confirms the saved values through `GET /me`. If transport or confirmation is uncertain, it checks the same snapshot for a matching business and offers only a same-payload retry until the state is resolved. A confirmed save opens `/dashboard`, which independently admits the session and reads the committed business. A conflicting saved business can also be reviewed there. [Local verification commands](../deployment/local-supabase-development.md#verify-the-onboarding-browser-flow)
