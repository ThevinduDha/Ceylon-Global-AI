# H4 · Feature, API and actor completion

Issue #42 · `feature/hackathon-feature-api-actor-completion` · baseline `d70b8fb`

## H4.0 audit

The merged H1–H3 baseline supports the local artisan workflow and link-only public portfolio. The MVP gaps identified for H4 were consultation history, portfolio drafting, public contact and social fields, and opt-in public discovery. The data operator can use the existing restricted CLI. WDI remains authorized aggregate context. The fictional cohort supports the demo, and observed commercial listings and broader legal findings remain gated.

## H4.1 secure consultation history

**PASS for the local hackathon workflow.** The controlled-draft browser journey exercised genuine loopback authentication, persistence, redisplay and deletion. API spend was USD 0.

The owner can select **Save this consultation** for a single submission. The control starts unchecked and resets after submission. History opens from the protected Consultant workspace. The list shows result category, date and original language. Opening a saved result uses the existing localized result and citation presentation. Owners can confirm deletion even when the evidence has been withheld.

One forward migration adds owner-scoped RLS, restricted grants, per-owner duplicate prevention, creation and expiry timestamps, and an index for recent results. Opted-in queries save after the existing Consultant checks. The browser and backend preserve the H3 response body and signal the save outcome separately. No raw questions, prompts, source chunks, private product context or citation URLs are stored. [API contract](../api/export-consultant-contract.md#private-consultation-history) · [Database policy](supabase.md#private-consultation-history)

On 15 December 2026 the owner separately approved H4.1 local-only retention for up to 30 days and owner-only redisplay of the approved English, Sinhala and Tamil Article 1 wording and citation for consolidation `02011R1007-20180215`, digest `3085bbdcd635a85fbfa6c36bd3919e2db1d91cc62fcd798c0a85477a15a262af`. The grant is recorded as `h4.1-article1-local-owner-v1`. It requires European Union attribution, CC BY 4.0, and the unofficial-adaptation notice. The extra `CEYLON_LOCAL_CONSULTANT_ARTICLE1_HISTORY_ENABLED=true` setting is required for this scope. Expired or withdrawn inputs and scope mismatches withhold both the claim and citation. [H3 source scope](hackathon-h3-ai-export-consultant.md#h32--local-inference-and-approved-article-1-scope)

The owner also approved applying only the H4.1 migration to the existing loopback Supabase database after isolated policy verification. The version advanced from 14 applied entries to 15. The previously pending commercial-projection and regulatory-grant migrations were left pending. The SQL policy probe passed on both the disposable and local databases, with fixture transactions rolled back.

### Verification

- 330 focused backend tests passed, including opt-in, fabricated claims and citations, purpose-specific permission, exact source and claim identity, and existing Consultant and ordinary-session regressions. Ruff lint and formatting passed. The backend retained its existing Starlette TestClient deprecation warning.
- 41 focused Consultant Vitest cases and six controlled Chromium cases passed. The focused browser suite uses the real Next.js proxy. It verifies opt-in and reload, localized citations, withholding and deletion, and the existing EN/SI/TA generated-response and failure paths. Frontend lint, TypeScript and Git whitespace checks passed.
- With two disposable ordinary artisan accounts, the actual local Auth, FastAPI, Next.js and PostgreSQL path left history empty with saving off, saved with opt-in, and reopened the Tamil result and exact Article 1 citation after reload. The second owner saw an empty list and received 404 on the first owner's detail and deletion attempts. Direct local checks also verified anonymous 401, one row from duplicate submissions, forged fields rejected with 422, expired detail 404 and owner deletion 204 followed by detail 404. The controlled browser exited 0 and disposable accounts were removed. The ignored evidence is `backend/test-results/h4/h41-local.json`. This used a controlled draft and live evidence checks. H2 and H3 genuine inference were not repeated.

### Operating limits

The 30-day delivery cutoff applies even if the operator has not run physical cleanup. Saves purge that owner's expired rows. Use the checked-in expiry SQL for inactive accounts, since this local database has no configured expiry scheduler. After verification the local history table contained zero rows. Redisplaying approved history needs the local restricted evidence reader. A reader outage or permissions failure withholds the answer while leaving metadata and deletion available. Broader regulatory guidance, production deployment and hosted inference require separate qualification.
