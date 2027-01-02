# Developer B reduced MVP completion track

Owner-authorized January 1, 2027. Baseline: `bfa196d`, which contains the integrated
`10cda5a` deployment baseline and all subsequent payment, authentication and
multi-craft work. The source handover is the owner's 12-page Developer B PDF,
SHA-256 `ee0db49a559e6d024045a32eff29123280e2d14038a17a3adc3e493cd137cecc`.
These eight handover phases supplement the historical application phases below;
they do not replace their architecture or verification records.

## Delivery workflow

- Integration branch: `feature/hackathon-mvp-completion`.
- One active `feature/devb-phase-XX-*` branch per milestone, using the normal
  repository checkout so startup does not accidentally serve another worktree.
- Review implementation and relevant checks, scan the staged diff for secrets,
  commit and push each accepted phase before starting the next.
- Preserve phase branches. Fast-forward the completion branch only after local
  acceptance; keep `main`, `develop` and historical worktrees unchanged.
- Report local, mocked/disposable, live-provider and hosted evidence separately.
  A provider or cloud gate is not satisfied by passing unit tests.

## Phase register

| Phase | Remaining acceptance and scope | Current disposition |
| --- | --- | --- |
| 1. Baseline and readiness | Verify lineage, local runtime, migration inventory, access boundaries and explicit dependencies. | Committed/pushed as `b69fbeea`; see [audit](developer-b-phase-01-baseline.md). |
| 2. Existing bug closure | Real multi-craft workflow, both report types in three languages, taxonomy and formatting regressions. Hosted PDF acceptance belongs to the approved rollout. | Committed/pushed as `2a1c63d2`; see [results](developer-b-phase-02-bug-closure.md). Hosted closure remains gated. |
| 3. Marketplace completion | Real authenticated success/failure/cancellation, order confirmation, retries, stock release and Buyer/Artisan/Operator consistency. | Committed/pushed as `51c26093`; see [results](developer-b-phase-03-marketplace.md). Genuine provider and hosted gates remain separate. |
| 4. Basic AI integration | Reuse existing Gemini/local adapters, accurate disabled/provider states, supported attributes and editable drafts, uncertainty and consent. | Committed/pushed as `857c772f`; see [results](developer-b-phase-04-ai-status.md). Owner keeps AI off; live generation/model qualification remains blocked. |
| 5. External data | Reuse World Bank and existing ingestion, version a small permitted knowledge set, persist provenance and populate Operator displays. | Committed/pushed as `23a22621`; see [results](developer-b-phase-05-evidence-data.md). No embeddings or cloud changes. |
| 6. Export intelligence | Evidence-based Explore Markets, basic retrieval and supported consultant questions with citations/abstention. | Committed/pushed as `c2ab9a80`; see [results](developer-b-phase-06-export-intelligence.md). Generative/hosted acceptance remains gated. |
| 7. UI/UX | Three actors, three languages, themes, keyboard/reduced-motion/responsive states and visible formatting. | Committed/pushed as `6fe54872`; real 72-viewport matrix and all 423 frontend tests passed; see [results](developer-b-phase-07-ui-acceptance.md). Cold-start/load reliability remains limited. |
| 8. Integration and staging release | Final local regression, release/rollback instructions and demo; authenticated hosted acceptance after access/approval. | Local release preparation accepted: 1,870 backend tests, fresh Artisan/Buyer signup, populated multilingual reports and client asset checks passed. See [handover](../deployment/developer-b-local-release.md). Hosted acceptance and cloud rollout require separate authorization. |

The owner's explicit instruction to keep AI integrations disabled supersedes AI
activation in the handover. Continue independent implementation and verification;
show disabled/withheld results truthfully. Do not spend AI quota, activate billing
or describe mocked output as live AI. Do not mark live AI acceptance complete.

## Existing work to preserve

- BUG-001/002: the shared PDF runtime repair and serverless font/Chromium checks
  exist. Authenticated hosted acceptance has not been established.
- BUG-003: Gemini transport, photo review and bounded description adapters exist;
  provider/model quality has not been live-qualified in this environment.
- BUG-004: essential craft expansion and fourteen-choice onboarding are coded,
  migrated and verified through the real isolated-demo browser workflow.
- BUG-005: separator and localized lead-time fixes have controlled browser evidence.
- Payment simulation, password demo registration, owner-scoped APIs, recovery OTP,
  optimistic revisions, PDF designs, CSV export and English/Sinhala/Tamil remain.

Reuse World Bank, evidence/knowledge ingestion, retrieval, readiness and market
modules. Do not rebuild them based on the older handover's partial-status labels.
Automatic product inference remains within its qualified textile scope while the
broader manual catalogue stays available. Genuine payments, comprehensive trade
coverage, advanced training and production scaling remain outside the reduced MVP.

## Protected boundaries and external gates

Only the separately provisioned `Ceylon-Password-Demo` local database is in scope
for approved local integration. Preserve the original local database, H3 stash,
Tokyo project, historical migrations, private credentials and all completed work.
No database resets or record deletion are authorized. Synthetic verification rows
are retained where a real workflow needs writes.

GitHub write access is established. Authorized Vercel, Render and Singapore
Supabase access, reviewed source-use permissions and any cloud rollout remain
explicit external gates. The existing `render.yaml` is a review-only blueprint,
not authorization to provision services, select a paid plan or move the frontend
away from the existing Vercel project. Prepare a concrete release candidate and
request deployment authorization only when the local work is reviewable.
