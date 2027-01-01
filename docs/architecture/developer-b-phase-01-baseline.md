# Developer B Phase 1 baseline and readiness audit

Date: January 1, 2027. Phase branch: `feature/devb-phase-01-baseline`.
Integration branch: `feature/hackathon-mvp-completion`. Both start at `bfa196d`.
The initial working tree was clean and `10cda5a` was verified as an ancestor.
Existing payment, password-registration and multi-craft commits are retained.

## Observed local baseline

| Check | Observation |
| --- | --- |
| Runtime | Node 22.18.0, npm 10.9.3, existing CPython 3.14.11 virtual environment. `pip check` found no broken requirements. |
| Frontend | Normal checkout serves `http://localhost:3000`; login returned HTTP 200. |
| Backend | Normal `scripts.run_local_api` process restarted against current source; health returned HTTP 200. |
| Published contracts | OpenAPI `Business` includes `primary_crafts`; `ProductDetail` includes `volume`. Custom request parsing does not publish a standalone `BusinessInput` component. |
| Supabase | Six `*_Ceylon-Password-Demo` Docker services are healthy/running. Auth health and publishable-key settings acceptance returned HTTP 200. |
| Migration inventory | 28 versions, latest `20261231120000`; password enrollment, payment simulation and multi-craft migrations are present. |
| Security metadata | Business/product RLS enabled; FORCE RLS false, matching their historical baseline. Anonymous `/me` and Operator dashboard returned HTTP 401. |
| Local demo modes | Password signup and payment simulation enabled; no real payment processing. |
| AI | Gemini key absent, master/feature flags disabled. Owner explicitly confirmed that AI integrations must remain disabled for now. |
| Original environment | Six `*_Ceylon-Global-AI` containers remain stopped, with their existing volumes retained. No original database or cloud operation was performed. |

The existing backend had been running before the latest source changes. Restarting
it makes the execution checkpoint explicit. Readiness was checked using actual
response schemas rather than assuming a `BusinessInput` OpenAPI component name.
The no-argument Gemini checker returned SKIPPED and made no external model call.

HTTP health, publishable-key acceptance, database metadata and authentication
denial are separate observations. These checks do not establish cross-owner RLS,
photo storage, AI quality, hosted reliability or live cloud permissions. Those
remain explicit acceptance checks in later phases.

## Existing verification, not rerun in this documentation milestone

At `bfa196d`: 1,845 backend tests passed, 417 frontend unit/component tests passed
with one intentional hosted-only skip, and the production build/TypeScript, lint
and format checks passed. The multi-craft source and local migration are complete,
but its real browser path remains pending. Phase 2 must exercise it rather than
infer browser success from these test counts.

## Gaps assigned to later phases

1. PDF implementation exists; authenticated hosted report acceptance is still open.
2. Current multi-craft onboarding, saved business selection, inferred category/craft,
   contextual measurements/pricing and retained legacy values need live acceptance.
3. Simulation has actual disposable SQL and controlled-browser evidence; the current
   integrated live three-actor order path needs verification.
4. Operator AI status currently derives vision from local-only configuration and
   consultant status from the deterministic provider setting. It must represent
   configured Gemini and disabled states accurately without consuming model quota.
5. World Bank and evidence/knowledge ingestion already exist. Audit data availability
   and source permissions before adding a bounded dataset or new connector.
6. Retrieval and consultant modules exist, but hosted knowledge access, meaningful
   supported answers, multilingual evaluation and live generative acceptance remain
   separate gates. With AI disabled, keep evidence-backed/deterministic behavior
   labelled and do not manufacture model output or citations.
7. Existing deployment files and historical reports contain older status statements.
   This continuation register is the current Developer B scope checkpoint; source
   code and actual verification take precedence over historical claims.

## Phase 1 disposition

Local baseline audit accepted with the external gates recorded. No new application
feature, dependency installation, data ingestion, record deletion, billing action,
cloud configuration change or deployment occurred. Proceed to Phase 2 after this
audit is committed and pushed. Real secrets and generated diagnostics remain in
ignored local files.
