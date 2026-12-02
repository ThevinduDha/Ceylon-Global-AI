# Authenticated API contract

**Status:** Proposed in Phase 02, Step 2.1. The existing API only exposes public liveness and its documentation. Related documents: [architecture](../architecture/authentication-architecture.md), [data model](../architecture/authentication-data-model.md), [UI handoff](../requirements/authentication-ui-contract.md), and [testing](../architecture/authentication-testing-strategy.md).

## Operation ownership

| Operation | Owner |
| --- | --- |
| Signup, password login, verification, resend, recovery and logout | Supabase Auth. Next.js adapts presentation, email-proof POST handling and navigation. FastAPI receives no passwords or email codes. |
| Current application user and onboarding state | Proposed FastAPI `GET /me`. Authenticated read, side-effect free. |
| Initial profile provisioning | Proposed FastAPI `POST /me/profile`. Authenticated create-if-absent operation that may safely be retried. |
| Profile editing | Future profile feature. Add a dedicated update contract only when needed. |
| Business data and onboarding writes | Phase 03 FastAPI feature contracts. Authenticated business operations will guard ownership independently. |

Proposed `GET /me` returns `id` as the authenticated UUID, nullable `profile` with `id`, `full_name`, `created_at`, and `updated_at`, and `onboarding_status` as `not_started`, `in_progress`, or `complete`. Use RFC 3339 timestamps. Until Phase 03 provides authoritative business state, return `not_started`. A failed lookup returns an error and never implies completion. Historical signup metadata can prefill a missing name after validation.

Proposed `POST /me/profile` accepts only `full_name`, validated against the [profile contract](../architecture/authentication-data-model.md). Derive `id` from verified `sub`. The first successful creation returns `201` with the profile. A valid replay returns `200` and the current profile without replacing a previously edited name. Handle conflicting concurrent inserts by returning the caller's existing profile. Use `GET /me` for routing progress.

## Bearer token verification

1. Require exactly one `Authorization: Bearer <access-token>` header on protected paths. Reject missing, empty, repeated, malformed or oversized credentials. Keep tokens out of query strings, cookies for FastAPI, JSON bodies and logs. Debounce client refresh and retry only when the operation is safe.
2. Derive the trusted issuer from explicit per-environment Supabase configuration after confirming the exact issuer. A hosted default example is the trusted project origin plus `/auth/v1`. Pin the expected audience, initially `authenticated`, and verify that it is present in a string or array audience claim per JWT semantics. Validate expiration, `nbf` when present, bounded clock skew, and a valid UUID in `sub`. Require the authenticated role for the pilot and reject anonymous sessions and non-user credentials.
3. Determine the signing configuration in an approved environment before implementation. A project URL or publishable key reveals neither signing mode nor verified claims. Set a verifier mode and bounded, explicit algorithm allowlist in configuration. Reject `none`, unknown algorithms, inappropriate key types, and unverified claims. Never resolve a key URL supplied by a JWT header.
4. **Asymmetric signing:** Prefer verification with the project's trusted `/auth/v1/.well-known/jwks.json`. Allow only the confirmed algorithms, for example ES256 with EC P-256 or RS256 with RSA if configured. Match `kid`, purpose, key type and algorithm. Verify signature before using claims. Cache public keys for a bounded interval compatible with Supabase's rotation windows, allow at most a controlled refresh for an unknown key, and fail closed if no trusted key verifies. Test standby and revoked keys and document a cache purge/rotation procedure. Rate-limit discovery refresh and use bounded network timeouts.
5. **Legacy symmetric signing:** If the project is confirmed to use HS256, prefer delegating verification to the configured Supabase Auth user endpoint via the official SDK with the explicit bearer and publishable key. A successful provider verification of that exact bearer is the trust boundary. Enforce the expected issuer, audience, expiration and role on its authenticated claims and require its subject to match the returned Auth UUID. Use the approved legacy mode explicitly. Do not switch modes after local signature failure or copy a signing secret into application configuration. If a transition supports more than one mode, define allowed modes explicitly and retire the legacy path after the migration window.
6. For protected business operations, require verified identity plus operation-specific access. Resolve ownership from the verified UUID and stored records. Never trust user IDs, roles or onboarding flags sent by a caller. Bearer signature validity alone may not reflect a revoked refresh session or a deleted user until access-token expiry. Use current provider verification where a future risk assessment requires it.

Use only the original verified user access token and the project publishable key for normal user Data API requests. Create a fresh request-scoped Python client, explicitly bind the PostgREST authorization bearer for the request, and verify the installed SDK's header behavior with a test. The existing factory starts without a user session and disables persistence and automatic refresh. Neither the publishable key by itself nor a privileged key represents the user. Verify end-to-end that PostgREST sees the authenticated role and RLS evaluates `auth.uid()` as the expected UUID. Keep privileged server-only operations separate from user paths. [Supabase JWT verification](https://supabase.com/docs/guides/auth/jwts) · [JWT claims reference](https://supabase.com/docs/guides/auth/jwt-fields)

## Sanitized errors

Use a common Pydantic response model and FastAPI exception handlers for protected application endpoints in a future implementation. Keep JWT and auth-provider errors out of the body. Treat public Supabase UI errors separately in the frontend adapters.

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Check the marked fields and try again.",
    "field_errors": { "full_name": "Enter your full name." },
    "request_id": "example-request-id"
  }
}
```

`field_errors` appears only for safe, client-addressable validation fields. `request_id` is optional and generated or validated by the server. Omit the raw body, field input, provider settings, exception text, stack traces and credential values.

| HTTP | Error code | Behavior |
| --- | --- | --- |
| 401 | `AUTH_REQUIRED` | Missing, expired, malformed, invalid or untrusted access token. Return `WWW-Authenticate: Bearer` and generic sign-in guidance. |
| 403 | `FORBIDDEN` | Valid identity lacks permission for the operation. Use a consistent `404` policy on future private resource lookups where revealing existence would disclose another user's data. |
| 422 | `VALIDATION_ERROR` | The authenticated request fails application schema or field rules. Use safe field names and drop raw FastAPI validation inputs. Validate identity before returning protected operation details. |
| 429 | `RATE_LIMITED` | Request throttled. Use a safe `Retry-After` when a reliable interval is available. |
| 500 | `INTERNAL_ERROR` | Unexpected application fault. Return generic copy and log only sanitized context. |
| 503 | `SERVICE_UNAVAILABLE` | Required verification or data service is temporarily unavailable. Fail closed, use safe retry advice, and avoid logging tokens. |

Current FastAPI CORS configuration allows explicit configured origins and GET. When implementing protected requests, allow only the needed frontend HTTPS origins, methods, `Authorization` and `Content-Type` headers, and verify browser preflights. Bearer calls should omit ambient cookie credentials. Authentication, authorization and RLS all remain required regardless of CORS.
