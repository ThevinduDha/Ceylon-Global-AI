# Phase 12.4 multilingual RAG and generation refinement

The Export Consultant is ready for technical review as a bounded local pilot. It ranks explicit multilingual references more reliably, asks artisans to confirm product and destination handoffs, explains which search ran, and preserves clarification, insufficient evidence, outside scope and unavailable generation. Substantive regulatory answers and edition-level citation delivery remain subject to approval. The strongest supported competition workflow is **verified clarification, evidence availability and transparent abstention**. [Integration strategy](phase-12-integration-strategy.md) · [Artisan Atelier direction](phase-12-premium-design-direction.md) · [Design reference](https://theindiacrafthouse.com/)

## Baseline and retained knowledge

The starting branch was `feature/full-system-integration`. HEAD and the local `origin/feature/full-system-integration` were both `a1839730524e5b822b4690b154b8abfcdd53aaf0`. The worktree and index were clean. The remote-tracking check used the local Git reference.

The retained Silver artifacts match the two pinned document identities and chunk digests. Textiles edition `02011R1007-20180215` has 43 parent chunks. Product safety edition `02023R0988-20260529` has 79. The retained embedding artifact matches its SHA-256 filename and has 130 vectors of 384 dimensions under `intfloat/multilingual-e5-small`. Phases 07 and 10 recorded live PostgreSQL and pgvector verification of these assets. The existing runtime reads from the restricted, permission-filtered projection and verifies both pinned parent sets before ranking. A Phase 12.4 restricted-reader attempt failed because the local Docker Linux engine was unreachable and Supabase's database listener was absent. [Phase 07 local embedding verification](../deployment/local-supabase-development.md#step-76-local-official-vector-retrieval) · [Phase 10 architecture](phase-10-rag-architecture.md) · [Phase 10 final verification](phase-10-final-verification.md)

## Retrieval and applicability

- `export-retrieval-v2` retains the original submitted text and sends its NFC and whitespace-normalized form to the existing semantic path. The lexical channel uses Unicode letters, numbers and combining marks. For matching the existing bounded terminology surfaces only, it compares joiner-insensitive NFC forms. The 16 phrase mappings and four-alias cap still apply. No transliteration or automatic translation is enabled. Sinhala and Tamil copy and terminology need native-language review.
- Lexical priority uses the same bounded reference parser as evidence selection. Explicit act and edition identifiers and English, Sinhala and Tamil provision labels can identify a candidate. Native decimal article and paragraph numerals are canonicalized for matching while original spans are retained. The exact boost requires a single act and compatible edition and locator. A bare provision, incompatible edition or ambiguous act can still produce keyword candidates. Evidence must independently resolve the reference.
- The lexical channel keeps up to 12 distinct edition-and-provision representatives. The evidence index still resolves all parent passages for a provision, checks the exact document and edition, validates its locators and subdivisions, and follows bounded required dependencies. Hybrid still uses equal reciprocal rank fusion with `k = 60` over parent identities. Segment duplicates share a parent rank. Separate semantic parents from one provision can still occupy multiple hybrid positions.
- A bounded English origin phrase, “from Sri Lanka”, no longer creates a conflicting destination. Destination mentions and intended destination remain separate when the user also says “to” another market. Country-specific selections such as France and Germany remain distinct from EU-wide scope in Consultant. The narrow product starter in three languages requests confirmation of missing product facts for the reviewed Article 12 path.
- The currently supported application mode is explicit lexical retrieval. The historical strict hybrid evaluator still requires actual hybrid mode. The semantic worker, embedding model and admission, cancellation, deadline, transaction and worker cleanup bounds remain as previously approved. No full-stack semantic warm-up or Phase 12.2 investigation was undertaken. [Retrieval verification](phase-10-retrieval-verification.md) · [Evidence verification](phase-10-evidence-verification.md)

## Evaluation

The separate Phase 12.4 development probe fixture has 11 ranked cases and five clarification or abstention cases. The implementation author wrote the probes and assigned locators against the pinned editions. Several cases carry explicit act and provision references, so these scores measure exact lookup in addition to topical matching. Each ranked case has one expected act-and-locator identity. Recall@5 measures how often that identity appeared in the first five candidates, and MRR@5 uses the reciprocal rank of its first occurrence. The archived v1 implementation and v2 ran on the same 122 verified retained parent artifacts. Neither run used live pgvector or a semantic worker. [Probe fixture](../../backend/tests/fixtures/export_refinement_probe_v1.json) · [Evaluation command](../../backend/scripts/evaluate_export_refinement.py)

| Language | Ranked probes | v1 lexical Recall@5 / MRR@5 | v2 lexical Recall@5 / MRR@5 | Historical hybrid Recall@5 / MRR@5 |
| --- | ---: | --- | --- | --- |
| English | 3 | 3/3 · 0.833 | 3/3 · 0.833 | 6/6 · 0.875 |
| Sinhala | 3 | 1/3 · 0.083 | 2/3 · 0.667 | 3/6 · 0.417 |
| Tamil | 3 | 1/3 · 0.083 | 3/3 · 0.750 | 2/6 · 0.333 |
| Mixed | 2 | 2/2 · 0.600 | 2/2 · 1.000 | Unmeasured |

The Sinhala topical composition question missed its expected provision. The Tamil result comes from a small draft sample that includes two exact references. Independent coverage of natural questions, spelling variants, inflected terms and mixed-language queries remains a gate. The acceptance targets are still at least **80% Recall@5 per language** and **0.65 overall MRR@5** on an appropriate evaluation. Phase 10's frozen split is a historical regression. Its thresholds, judgments, fixtures and split are retained. Phase 12.4 did not rescore those cases. [Historical results](phase-10-retrieval-verification.md#historical-held-out-regression)

The actual decision code with a controlled database projection over the retained chunks matched **8/8** labeled decisions and reason codes. All five clarification or abstention cases withheld an answer. The other three reached internal evidence sufficiency. The response provider continues to report generation unavailable for internally answerable cases. The projection test supplies retained rows and ordinals to the existing decision pipeline. Live permissions and owner admission require a separate run.

Run `python -m scripts.evaluate_export_refinement` from `backend/` with the repository virtual environment for artifact lexical ranking. `--live` selects the existing restricted reader and also checks labeled decisions. The probe LF SHA-256 is `b3a790bd4d1b60cf0b1b74aaa10bdbda8488b538afd427719720ea247944005f`. The archived Phase 10.2 implementation freeze reproduced from starting Git objects as `1b1eb6f8f5b4a777a67f457ba4887242258accd155ec5683734d64d679134ae2`. The Step 10.3 implementation freeze also reproduced as `8666ee3d8dbe477584081fe052041b802036f3ce3d09d07d62afa68ec67d07da`. The original retrieval and evidence fixture digests are checked separately from the evolving implementation. Independent evaluation requires an external case author, native Sinhala and Tamil reviewers, and an applicability reviewer who freezes expected editions, provisions, dependencies and abstentions before scoring.

## Rights and grounding

The same project permission status applies to both `02011R1007-20180215` and `02023R0988-20260529`. EUR-Lex describes broad legal-document reuse and CC BY 4.0 for EU-owned consolidated texts, subject to stated conditions and separate rights. It describes public-domain dedication for EUR-Lex metadata. Those policies inform a future edition- and use-specific project review. [EUR-Lex legal notice](https://eur-lex.europa.eu/content/legal-notice/legal-notice.html?locale=en) · [Decision 2011/833/EU](https://eur-lex.europa.eu/eli/dec/2011/833/oj/eng) · [Phase 07 source assessment](phase-07-source-assessment.md)

| Operation | Project disposition for both editions |
| --- | --- |
| Collection, retention and ETL | The two exact English editions are cleared under the pinned Phase 07 source conditions, with attributable internal artifacts. |
| Internal retrieval and citation metadata | Cleared for the restricted index and internal provenance. Current runtime permissions and identities are checked by the projection and application. |
| Embedding | The separate Phase 07 approval covers local E5 encoding and stored vectors for the exact English editions. |
| Derived substantive responses and model input | `review_required`. The provider returns generation unavailable before dispatch. |
| Quotation and translation | `review_required`. |
| Public display, redistribution and outward citation metadata | `review_required` under project delivery policy. Predefined responses carry empty claim, next-step and citation arrays and a null model. |

Access2Markets remains a narrow candidate for an edition-specific rights review. The existing EDB, Sri Lanka Customs and Department of Commerce entries remain link-only or uncleared for ingestion. This phase used the existing corpus. [Phase 07 candidates](phase-07-source-assessment.md) · [Prior response-provider decision](phase-10-response-provider-verification.md)

Internal delivery checks now reject mismatched title, authority, language, jurisdiction, edition date, license and other pinned provenance, unsupported destination scope and incomplete required evidence. The reviewed product path requires an owner-authorized current revision and affirmed applicability facts. Catalogue category is available. Intended use, animal-origin composition and sales or production circumstances still require separate confirmation before they can ground a product claim. Tests reject forged citation metadata, incomplete support and an invented certification claim carrying a valid citation identity. That last test exercises fail-closed delivery. Structural integrity cannot establish factual entailment. A feasible substantive pilot would use explicitly reviewed, narrow claim forms linked to exact editions and dependencies, with human-reviewed applicability and translations. Broader free-text generation would require adversarial evaluation of unsupported, contradicted and conditionally true claims in each language. [Evidence policy](phase-10-evidence-verification.md) · [Delivery implementation](../../backend/app/modules/export_delivery.py)

## Generation feasibility

R9 Phase 1 implements a private replay of fictional Amber Weir cases. It uses complete evidence groups, purpose-specific permissions, exact claim forms with required support roles and current owner and grant snapshots before returning a fixture result. The two authorized internal editions continue to require separate model-input and outward delivery review. [R9 Phase 1 report](functional-recovery-r9-consultant-generation.md)

| Option | Grounding, quality and output | Cost, operations, rights and demonstration |
| --- | --- | --- |
| A. Existing predefined provider | Typed states, controlled localized copy and decision-linked clarification. English, Sinhala and Tamil UI strings are available. Native review remains open. The provider emits no substantive claims. | No model call or per-token cost. Runs in process with the existing deadline and avoids external data processing. The evidence worker and reader still determine availability. This is the competition path once local services and owner sign-in are verified. |
| B. Lightweight local generator | No approved candidate. The tested isolated Qwen3-1.7B Q8_0 configuration returned strict output on 3/9 and passed overall quality on 1/9, English 1/3, Sinhala 0/3 and Tamil 0/3. Even exact citation structure does not constrain unsupported claims. | Local processing can keep owner data on the host. A new candidate would need artifact-license and source-use approval, pinned runtime, language and output evidence, and measured throughput, cold-start latency and peak memory with the full stack. Existing resource pressure and failed gates make it unsuitable for this demo. |
| C. Hosted generator | No provider was evaluated. Three-language grounding and typed output would need measured evidence, with application-owned provenance and abstention. | Hosting shifts model memory off the laptop and adds network latency, provider charges, eligibility, quota, private data processing and source reuse review. Project access, cost and latency are unverified. Rights and entailment gates currently prevent a justified provider proposal. |

No model was downloaded, installed, initialized or called. No generated answer, external transfer, provider account or spend occurred. Phase 12.2's isolated CUDA success and unresolved combined-stack cold start remain separate. [Generation runtime evidence](phase-10-generation-runtime-verification.md) · [Product Studio runtime disposition](phase-12-ai-product-understanding-verification.md)

## Product journey and workspace

Product detail, Market Intelligence and Export Readiness offer an owner-resolved product to the Consultant. Phase 12.3's market codes map to Consultant jurisdictions without projecting another module's regulatory scope. The Consultant asks the artisan to attach the product or ask generally and to accept or change the destination hint. Market mode, comparisons, pricing inputs, questionnaire text and revisions do not travel in links. The Consultant can carry the product and destination to Readiness. Readiness checks the hint against current availability, then requires its own destination selection and explicit assessment. The backend still checks the product owner and authoritative revision before and after assessment. Returned stale or missing product contexts block further bound submissions until refreshed and confirmed or cleared.

The Atelier composer retains the original question, locale controls, draft on cancellation and context-scoped late response guards. The workspace offers a reference-oriented starter and a product-oriented starter, a destination focus action for clarification and a preparation link for confirmed product context. Replies show the actual retrieval mode and explain why edition-level references remain internal. The responsive layout, semantic theme tokens and reduced-motion behavior follow the existing workspace. [API contract](../api/export-consultant-contract.md) · [Phase 12.3 market integration](phase-12-market-intelligence-integration.md)

## Verification and release gates

FastAPI started over loopback and returned HTTP 200 for health and HTTP 401 for an anonymous Consultant request. Genuine owner sign-in and restricted database-backed retrieval could not be exercised because the existing Docker Desktop installation did not expose its Linux engine after startup and no local Supabase listener was available. Phase 12.8 should verify a fresh owner browser session and the following workflow on the retained stack. The historical Phase 10 owner test provides prior evidence for that setup. [Historical genuine verification](phase-10-final-verification.md)

| Requested case | Phase 12.4 evidence |
| --- | --- |
| A. English general question | Retained corpus exact retrieval and controlled decision. |
| B. Sinhala product-specific question | Controlled exact-reference applicability asks for intended use with the selected current textile category. |
| C. Tamil destination-specific question | Retained corpus exact retrieval and controlled explicit US outside-scope response. |
| D. Ambiguous question | Missing destination and ambiguous act require clarification in the controlled projection. |
| E. Insufficient evidence | The mixed-language label-substitution question abstains in the controlled projection. |
| F. Unsupported destination or product | Controlled scope gates cover unsupported jurisdiction, outside-topic questions and products with incompatible applicability facts. |
| G–H. Stale or unauthorized product | Focused API and controlled browser cases exercise rejection and current-revision recovery. |
| I. Generation unavailable | Controlled provider, API and browser checks show unavailability with localized copy and no substantive output. |
| J. Cancel and ignore late responses | Controlled retrieval, API and browser tests exercise cancellation and discard obsolete responses. |

Focused backend checks passed 361 Pytest cases, Ruff lint and formatting, and `pip check`. The existing Starlette/httpx `TestClient` deprecation warning appeared. Frontend lint, TypeScript, production build, 78 focused Vitest tests and seven controlled Chromium cases passed. Four Consultant cases covered three locales, responsive reflow, keyboard use, theme behavior, reduced motion, stale and archived context, and generation and retrieval errors. Three Market Intelligence cases covered destination handoff, evidence mode and revision recovery. The initial Market run encountered an occupied port. Both successful suites required cleanup of their own lingering Next.js test listener. [Backend tests](../../backend/tests/test_export_retrieval.py) · [Consultant browser scenarios](../../frontend/tests/consultant/workspace.spec.ts) · [Market browser scenarios](../../frontend/tests/market/workspace.spec.ts)

All 14 SQL migrations, prior evaluation fixtures and tracked data paths match the starting tree. The database connection attempt was read-only. This run had no database write path, reset or hosted deployment. Live Auth, catalogue, Storage, portfolio, evidence and embedding preservation fingerprints could not be refreshed. The three historical Auth fingerprint discrepancies and the Phase 11 session and refresh-token finding remain open. [Preservation register](phase-12-system-audit.md#read-only-auth-and-preservation-plan)

For the competition, use the local Consultant with a product selected by the artisan, an EU-wide question and an explicit answer language. Show a product clarification, evidence search mode, and a question outside the pilot. A third example can show the generation-unavailable state when internal evidence suffices. Complete genuine owner and reader verification before calling this a live end-to-end demonstration. Source clearance, independent native-reviewed evaluation, claim entailment, integrated hybrid feasibility and hosted release approval remain separate gates. The proposed commit is `feat: refine multilingual export consultation and context handoffs`.

## Changed files

```text
backend/app/modules/export_delivery.py
backend/app/modules/export_evidence.py
backend/app/modules/export_query.py
backend/app/modules/export_references.py
backend/app/modules/export_retrieval.py
backend/app/schemas/export_response.py
backend/scripts/evaluate_export_refinement.py
backend/tests/fixtures/export_refinement_probe_v1.json
backend/tests/test_export_consultant.py
backend/tests/test_export_evidence.py
backend/tests/test_export_response.py
backend/tests/test_export_retrieval.py
docs/api/export-consultant-contract.md
docs/architecture/development-roadmap.md
docs/architecture/phase-12-rag-generation-refinement.md
docs/architecture/phase-12-system-audit.md
frontend/src/app/(application)/export-consultant/page.tsx
frontend/src/app/(application)/products/[productId]/export-readiness/page.tsx
frontend/src/app/(application)/products/[productId]/market-intelligence/page.tsx
frontend/src/app/(application)/products/[productId]/page.tsx
frontend/src/features/export-consultant/context.tsx
frontend/src/features/export-consultant/contract.ts
frontend/src/features/export-consultant/handoff.ts
frontend/src/features/export-consultant/result.tsx
frontend/src/features/export-consultant/workspace.tsx
frontend/src/features/export-readiness/page.tsx
frontend/src/features/export-readiness/results.tsx
frontend/src/features/export-readiness/workspace.tsx
frontend/src/features/market-intelligence/workspace.tsx
frontend/src/i18n/messages/en.json
frontend/src/i18n/messages/si.json
frontend/src/i18n/messages/ta.json
frontend/tests/components/export-consultant.test.tsx
frontend/tests/components/export-readiness.test.tsx
frontend/tests/consultant/workspace.spec.ts
frontend/tests/market/workspace.spec.ts
frontend/tests/unit/export-consultant.test.ts
```
