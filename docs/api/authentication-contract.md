# Authenticated API contract

**Status** · The profile contract includes the [approved Step 2.3.3.2 boundary](../architecture/closed-profile-access-decision.md). The existing API exposes public liveness and documentation. Protected routes await implementation.

## Operation ownership

| Operation | Owner |
| --- | --- |
| Signup, password login, verification, resend, recovery and logout | Supabase Auth. Next.js adapts presentation, email-proof POST handling and navigation. FastAPI receives no passwords or email codes. |
| Current application user and onboarding state | Proposed FastAPI `GET /me`. Authenticated read, side-effect free. |
| Initial profile provisioning | Proposed FastAPI `POST /me/profile`. Authenticated create-if-absent operation that may safely be retried. |
| Profile editing | Future profile feature. Add a dedicated update contract only when needed. |
| Business data and onboarding writes | Phase 03 FastAPI feature contracts. Authenticated business operations will guard ownership independently. |

Proposed `GET /me` requires verified identity and ordinary-session admission. It returns the verified UUID as `id`, a nullable `profile` with `id`, `full_name`, `created_at`, and `updated_at`, and `onboarding_status` as `not_started`, `in_progress`, or `complete`. Use RFC 3339 timestamps. Until Phase 03 provides authoritative business state, return `not_started`. This read never provisions a profile. Return an error on failed lookup and never infer completion.

Proposed `POST /me/profile` requires verified identity and ordinary-session admission after fresh password login following email confirmation. Accept only `full_name` and apply the [canonical name contract](../architecture/authentication-data-model.md#canonical-full-name). Derive `id` from verified `sub`. Insert with `ON CONFLICT (id) DO NOTHING`. Return `201` with the newly created profile, or read the existing row in a subsequent statement and return `200` for a valid replay or concurrent conflict. Preserve existing profile values and timestamps. Use a transaction design where the follow-up read observes the committed winner, such as separate statements at `READ COMMITTED`. Keep `GET /me` side-effect free.

## Bearer token verification

1. Require exactly one `Authorization: Bearer <access-token>` header on protected paths. Reject missing, empty, repeated, malformed or oversized credentials. Keep tokens out of query strings, cookies for FastAPI, JSON bodies and logs. Debounce client refresh and retry only when the operation is safe.
2. Derive the trusted issuer from explicit per-environment Supabase configuration after confirming the exact issuer. A hosted default example is the trusted project origin plus `/auth/v1`. For the pilot, require `authenticated` as the audience string or sole array member. Validate integer `iat` and `exp`, `nbf` when present, bounded clock skew, and canonical nonzero UUIDs for `sub` and `session_id`. Require role `authenticated` and explicit `is_anonymous: false`. Reject non-user credentials and third-party OAuth client tokens.
3. Determine the signing configuration in an approved environment before implementation. A project URL or publishable key reveals neither signing mode nor verified claims. Set a verifier mode and bounded, explicit algorithm allowlist in configuration. Reject `none`, unknown algorithms, inappropriate key types, and unverified claims. Never resolve a key URL supplied by a JWT header.
4. **Asymmetric signing:** Prefer verification with the project's trusted `/auth/v1/.well-known/jwks.json`. Allow only the confirmed algorithms, for example ES256 with EC P-256 or RS256 with RSA if configured. Match `kid`, purpose, key type and algorithm. Verify signature before using claims. Cache public keys for a bounded interval compatible with Supabase's rotation windows, allow at most a controlled refresh for an unknown key, and fail closed if no trusted key verifies. Test standby and revoked keys and document a cache purge/rotation procedure. Rate-limit discovery refresh and use bounded network timeouts.
5. **Legacy symmetric signing:** If the project is confirmed to use HS256, prefer delegating verification to the configured Supabase Auth user endpoint via the official SDK with the explicit bearer and publishable key. A successful provider verification of that exact bearer is the trust boundary. Enforce the expected issuer, audience, expiration and role on its authenticated claims and require its subject to match the returned Auth UUID. Use the approved legacy mode explicitly. Do not switch modes after local signature failure or copy a signing secret into application configuration. If a transition supports more than one mode, define allowed modes explicitly and retire the legacy path after the migration window.
6. For each protected request that would otherwise be admitted, require a current provider lookup with the exact bearer. Require the expected active session semantics, confirmed email, and a returned Auth UUID matching verified `sub`. Do not reuse a positive liveness result across requests. Resolve operation-specific access and ownership from verified identity and application state. [Ordinary-session admission decision](../architecture/ordinary-session-admission-decision.md)

After bearer verification, require positive ordinary-session admission for profile operations and protected navigation. The proposed pilot requires strict signed password-origin AMR and current provider liveness. Signup OTP and recovery sessions are ineligible, including after refresh. Reject missing or ambiguous proof. Complete the [approved security gates](../architecture/closed-profile-access-decision.md#gates-before-enabling-profile-access) before using this design in production.

The profile bearer terminates at FastAPI. Profile database operations use a restricted FastAPI PostgreSQL connection and transaction-local verified ownership, as defined in the [data model](../architecture/authentication-data-model.md#approved-grants-and-rls-boundary). The Supabase SDK may still support provider identity verification. Profile access through PostgREST remains closed.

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
| 401 | `AUTH_REQUIRED` | Missing, expired, malformed, invalid, untrusted, or conclusively revoked access token, or a verified identity or session mismatch. Return `WWW-Authenticate: Bearer` and generic sign-in guidance. |
| 403 | `FORBIDDEN` | Valid identity lacks ordinary-session admission or operation permission. Use a consistent `404` policy on future private resource lookups where revealing existence would disclose another user's data. |
| 422 | `VALIDATION_ERROR` | The authenticated request fails application schema or field rules. Use safe field names and drop raw FastAPI validation inputs. Validate identity before returning protected operation details. |
| 429 | `RATE_LIMITED` | Request throttled. Use a safe `Retry-After` when a reliable interval is available. |
| 500 | `INTERNAL_ERROR` | Unexpected application fault. Return generic copy and log only sanitized context. |
| 503 | `SERVICE_UNAVAILABLE` | Required verification or data service is temporarily unavailable. Fail closed, use safe retry advice, and avoid logging tokens. |

Current FastAPI CORS configuration allows explicit configured origins and GET. When implementing protected requests, allow only the needed frontend HTTPS origins, methods, `Authorization` and `Content-Type` headers, and verify browser preflights. Bearer calls should omit ambient cookie credentials. Authentication, authorization and RLS all remain required regardless of CORS.
