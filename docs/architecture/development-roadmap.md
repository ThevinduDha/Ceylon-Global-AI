# Ceylon Global AI development roadmap

**Phases 01–11 are integrated into `develop` for their approved local-development scopes.** Phase 03 landed at `6222ed0` through PR #4, Phase 04 at `6b463fb` through PR #5, Phase 05 at `de6844c` through PR #6, Phase 06 at `b6f3ca4` through PR #7, and Phase 07 at `91e495bb815d87974656d5c1f3f98a2a47af1504` through PR #8. Phases 08–11 landed at `4d4ab85`, `808635d`, `7f67212` and `b755985` through PRs #9–12. Developer A is the primary solo developer using VS Code and Codex. Teammate contributions are optional and independently scoped. Every milestone can be completed by Developer A. Preserve and reuse the existing implementations, interfaces, migrations and tests. Group related work into milestones with a working outcome and relevant tests. [Contributor instructions](../../AGENTS.md) · [Phase 12 release gates](phase-12-system-audit.md#consolidated-release-gate-register)

## Product quality requirements

- Build a premium, professional AI-powered SaaS platform for Sri Lankan artisans and small-scale craft businesses. Use a distinctive custom design inspired by authentic Sri Lankan craft, with deliberate typography, spacing, hierarchy and interactions. Review imagery and copy with the intended audience in mind. Avoid generic AI-generated styling.
- Provide complete English (`en`), Sinhala (`si`) and Tamil (`ta`) support. Cover navigation, forms, validation, status messages, emails, charts and AI interactions. Define locale routing or resolution, locale persistence, document language and formatting early. Verify script rendering and layout with representative translations.
- Provide persistent light, dark and system preferences. Build on semantic design tokens, follow OS changes in system mode, and test first render and hydration. Verify mobile, tablet, laptop and desktop layouts.
- Make navigation, forms, charts and AI interfaces usable with a keyboard and assistive technology. Provide visible focus, readable contrast, text alternatives and consistent loading, empty, error and success states.
- Deliver functional AI with explanations and traceable evidence. Never fabricate market data, citations, metrics or AI results. Show limitations and uncertainty when evidence is insufficient. Keep the initial AI pilot focused on batik and handmade textiles, with schemas and evaluation sets that can extend to other crafts.

Establish the locale, theme and accessibility conventions during the first new user-facing work. Phase 03 applies them across the design system. [Design system](design-system.md)

## Delivery status and security boundaries

| Status | Evidence or remaining work |
| --- | --- |
| Completed and verified | Phase 01 foundation includes the responsive landing page, shared UI, FastAPI liveness, Supabase client foundations and automated checks. The preservation checkpoint at `e781dcf` saved hosted-preflight work. Local testing verified signup and recovery OTP behavior, ordinary-session admission evidence, restricted profile roles, transaction-local ownership, owner-bound RLS and direct Data API denial. |
| Local authentication foundation | Phase 02 connected the local account flow, protected navigation and FastAPI profile endpoints. The preview retains synthetic callbacks. Hosted authentication and database rollout remain deferred. |
| Public website and auth UI integrated | Steps 4.1–4.5 deliver the approved navigation, five-image hero, planned capability previews, editorial sections and redesigned existing authentication and account interfaces. The Phase 04 merge is recorded at `6b463fb`. |
| Phase 05 workspace and business onboarding | Steps 5.1–5.6 were committed at `c538523`, `d3bba2e`, `6ee424d`, `3c3c26d`, `79cf681` and `edefdd8`. Step 5.7 completed local integration and regression verification. PR #6 integrated the phase into `develop` at `de6844c`. [Final local verification](../deployment/local-supabase-development.md#phase-05-final-integration-verification) |
| Phase 06 product management and portfolio | Local integration and regression verification passed and received technical approval. Frontend and backend GitHub CI passed. PR #7 merged into `develop` at `b6f3ca4`. Fixture cleanup remains deferred local maintenance. [Local verification](../deployment/local-supabase-development.md#phase-06-final-integration-verification) · [GitHub CI](https://github.com/ThevinduDha/Ceylon-Global-AI/actions/runs/48012276662) |
| Phase 07 data engineering and knowledge base | Local verification and technical approval completed. Frontend and backend GitHub CI passed on `6d6afe4`. PR #8 merged into `develop` at `91e495b`. [Local verification](../deployment/local-supabase-development.md#step-77-final-phase-07-integration-verification) · [GitHub CI](https://github.com/ThevinduDha/Ceylon-Global-AI/actions/runs/48335254185) |
| Deferred hosted infrastructure | Hosted migration, backup and isolated restore validation are postponed. The hosted read-only inventory completed. VHDX detachment confirmation remains pending and does not block unrelated local software development. |
| Unverified production assumptions | Confirm hosted OTP and session behavior, signing key rotation, exact-bearer liveness, restricted-role connectivity and effective grants on the deployment network, Linux runtime behavior, and end-to-end authorization before release. A successful local run or administrative preflight supplies evidence for its own environment. |

Preserve the approved auth design. Signup and recovery OTP sessions stay isolated and cannot grant protected access. Require a fresh password login, verified signed password-origin evidence and current provider liveness for the exact bearer. Next.js and FastAPI enforce admission independently. FastAPI authorizes before acquiring a restricted profile connection and binds the verified UUID inside the transaction. Keep owner-bound RLS and direct profile Data API denial in place. [Auth architecture](authentication-architecture.md) · [API contract](../api/authentication-contract.md) · [Ordinary-session admission](ordinary-session-admission-decision.md) · [Restricted roles](restricted-database-access-decision.md) · [Runtime grants and RLS](profile-runtime-access-decision.md) · [OTP and security verification](authentication-security-verification.md) · [Hosted preflight and recovery](../deployment/hosted-supabase-migration-readiness.md)

## Master roadmap

| Phase | Milestone | Acceptance outcome |
| --- | --- | --- |
| **01 · Completed** | Project foundation | Preserve the repository, landing page, UI components, API skeleton and test tooling. |
| **02 · Local foundation** | Repository recovery and essential authentication integration | Preserve the completed checkpoint. Connect existing forms, ordinary-session guards and restricted profile endpoints against local Supabase. Prove one complete account flow and denial paths. |
| **03 · Completed** | Premium design system, internationalization and themes | Reusable visual foundations verified and integrated into `develop`. |
| **04 · Completed** | Professional public website and authentication UI | The approved landing page and authentication UI passed local verification across languages and themes and were integrated into `develop`. |
| **05 · Completed locally** | Application dashboard and business onboarding | Integrated a protected, multilingual workspace with atomic onboarding, persisted business information, server-owned completion, a functional dashboard and business and account settings. |
| **06 · Completed** | Product management and digital portfolio | Integrated an owner-scoped product catalogue with archive and restore, private product images, portfolio preview and explicit publication of approved content. |
| **07 · Completed and integrated** | Data engineering, market datasets and knowledge base | Integrated authorized ingestion, exact-value ETL, cited knowledge and restricted vector retrieval into `develop`. Live marketplace access, production retrieval quality and hosted rollout remain pending. |
| **08 · Conditionally complete for local development** | AI product understanding and computer vision | Implementation and integration are conditionally approved for continued local development. Regression, security and preservation verification passed. Model evaluation is incomplete and deferred, and the genuine combined browser workflow remains unverified. Both are Phase 12 release blockers. Production deployment requires separate approval. |
| **09 · Integrated into develop** | Hybrid multimodal market matching, pricing intelligence and product gap analysis | Implementation and local verification were technically approved through Step 9.7. PR #10 merged into `develop` at `808635d`. Hosted release requirements remain open. [Final integration verification](phase-09-final-verification.md) |
| **10 · Integrated conditionally for local development** | Multilingual RAG AI export consultant | The bounded deterministic pilot passed local verification and was merged in PR #11. Substantive generation, source delivery, multilingual quality and production approval remain open. [Final verification](phase-10-final-verification.md) |
| **11 · Integrated conditionally for local development** | Export readiness and market requirement assessment | Regression, genuine owner-session integration and preservation verification completed with documented Auth limitations. PR #12 merged the phase. Earlier release gates remain open. [Phase 11 sequence](#phase-11-export-readiness-and-eligibility) |
| **12 · Step 12.2 blocked at worker startup** | Full system integration and refinement | Step 12.1 was approved and published to the feature branch. Step 12.2 met host admission after operator recovery and timed out during ML dependency imports. The genuine Studio and frozen evaluation gates remain open. [Phase 12 sequence](#phase-12-full-system-integration-and-refinement) · [Step 12.2 verification](phase-12-ai-product-understanding-verification.md) |
| **13** | Testing, optimization, deployment and competition preparation | Run release checks for security, accessibility, multilingual quality, performance and AI evaluations. Rehearse hosted migration and recovery under separate approval. Document deployment, monitoring and rollback. Prepare a repeatable demo using approved data. |

Low-risk AI research can begin early using synthetic or approved samples. Evaluate dataset licenses and coverage, assemble authoritative export sources, and design test cases without making later AI dependencies prerequisites for the local account milestone. Run focused tests with each milestone and retain the existing CI workflow. [Testing strategy](testing-strategy.md) · [CI workflow](../deployment/ci-workflow.md)

## Phase 03 completion and verification

- **3.1** established the jade and craft-gold design tokens, shared primitives, persistent light, dark and system themes, and reduced-motion behavior.
- **3.2** localized the existing public and authentication interfaces to English, Sinhala and Tamil, with server-side locale resolution and script-appropriate fonts.
- **3.3** delivered reusable editorial layouts, a keyboard- and touch-operable slideshow, and five approved AI-generated brand illustrations with documented provenance.
- **3.4** improved contrast, Escape focus restoration and text reflow at 200% size. The local desktop slideshow lead image decreased from 216,092 B to 107,352 B.
- **3.5** verified `cabf454` locally with ESLint, TypeScript, Git whitespace checks, a Next.js production build, 49 passing Vitest tests, and 54 passing Chromium Playwright tests. Nine Playwright project cases were intentionally skipped and zero failed. PR #4 integrated the phase at `6222ed0`.

Native-speaker Sinhala and Tamil review, Firefox and WebKit verification, assistive-technology testing, and real-user performance validation remain open. Remove or restrict the design-system showcase and its public entry link before production deployment. [Design system and verification evidence](design-system.md)

## Phase 04 public website and authentication UI

Use the visual rhythm of a craft editorial and the clarity of a SaaS product. Give the headline and textiles generous space, use asymmetric text and media compositions on wide screens, and create rhythm with fine rules, jade and emerald surfaces, and restrained craft gold. Use Geist and the existing Sinhala and Tamil font stacks. Keep the public header on an opaque themed surface. It stays in the document flow, and the compact menu expands below the wordmark and preference controls.

The landing page opens with **navigation and a photographic-style hero** (`#home`), followed by **the platform introduction and artisan business challenges** (`#about`), **planned capability showcases** (`#features`), **the artisan workflow** (`#how-it-works`), **global markets and export readiness** (`#global-markets`), **craftsmanship and entrepreneurship**, and **a registration call to action and footer**. Illustrative previews explain the intended workflow. The journey distinguishes local account access from planned business onboarding, product tools, AI guidance, pricing and export assessments. The market section directs readers to relevant authorities to confirm export requirements and eligibility. [Design system and asset records](design-system.md)

| Step | Integration work |
| --- | --- |
| **4.1** | Establish creative direction and landing structure. Implement the wordmark, section navigation, preference controls and account links. |
| **4.2** | Pair the localized hero copy with an asymmetric five-image `PhotoSlideshow` spanning craftsmanship, enterprise and export. Reserve the media frame, prioritize the first image, and verify four-second autoplay, manual controls, reduced motion and first-load stability. |
| **4.3** | Complete the public landing page with editorial splits, illustrative capability previews, a five-step journey, market and maker stories, registration and login links, and a footer. |
| **4.4** | Redesign sign-in, registration, verification and recovery using the existing authentication forms and boundaries. Give the account page basic visual consistency. |
| **4.5** | Close implementation with final frontend checks, review the integrated landing-to-account experience, reuse prior responsive and local auth evidence, and confirm GitHub integration readiness. |

Final local verification at `db7aa77` passed ESLint, TypeScript, the Next.js production build, Git whitespace checks, 50 Vitest tests and 78 Chromium Playwright cases. The 21 intentional project skips are documented in the design system. PR #5 subsequently integrated Phase 04 into `develop` at `6b463fb`. [Final verification notes](design-system.md#phase-04-final-local-verification)

Release work remains open for Firefox and WebKit coverage, native-speaker Sinhala and Tamil review, hands-on assistive-technology testing, and production field performance. Restrict or remove `/design-system` and `/auth-preview` before deployment. Hosted Supabase migration and recovery preparation remain deferred. [Design system verification](design-system.md) · [Hosted migration readiness](../deployment/hosted-supabase-migration-readiness.md)

## Phase 05 application dashboard and business onboarding

Build the workspace on the existing design system and signed-in account flow. Enforce ordinary-session admission independently at both application boundaries. Move beyond the constant onboarding placeholder by reading committed business state through the existing account endpoint. Use a short form that saves in one transaction. Users can return to their saved business after completion, and unfinished form inputs stay in memory during the form visit. [Business onboarding architecture](business-onboarding-architecture.md) · [Business API contract](../api/business-onboarding-contract.md)

| Step | Depends on | Acceptance outcome |
| --- | --- | --- |
| **5.1 · Architecture, database model and API contracts** | Phase 04 integrated at `6b463fb` | Review the journey, route and outage behavior, one-owner data model, database grants and RLS, API contracts and verification plan. Approve the design before implementation. |
| **5.2 · Premium application shell and navigation** | 5.1 approval | Build shared desktop and mobile presentation with design-system components, preference controls and accessible focus behavior. Verify it with typed synthetic fixtures while existing account entry and protection remain in use. |
| **5.3 · Business onboarding backend and database** | 5.1 approval, after the shell milestone in the solo sequence | Add reviewed local schema, runtime grants and policies, the account read extension, and completion and update operations. Verify two-owner isolation, direct Data API denial, transaction failures, replays and concurrent writes before enabling the new frontend flow. Apply local migrations only under the agreed implementation scope. |
| **5.4 · Multilingual business onboarding interface** | 5.2 and 5.3 | Wire the protected two-section form to the API with validated codes, localized labels and safe failure and retry behavior. Exercise it against local Auth and PostgreSQL. During this milestone, `/account` remains the entry and post-completion destination. Offer eligible users an onboarding link and show a saved confirmation on return. |
| **5.5 · Functional dashboard and business overview** | 5.4 | Render the admitted business and its real objectives from `GET /me`. Enable the successful login and completion handoffs to `/dashboard` with server-side account and onboarding gates. Verify completion lands on a real dashboard. Enable settings and business-editor links when those destinations ship in 5.6. |
| **5.6 · Business profile and account settings** | 5.2, 5.3 and 5.5 | Add the business editor with revision protection and settings navigation. Preserve the display-profile provisioning and account behavior, existing preferences and logout. Verify edit/save/reload without resetting completion. |
| **5.7 · Final integration, verification and GitHub merge** | 5.2–5.6 accepted | Run frontend, backend and local integration checks, record results, review the `develop` baseline and submit the focused changes through the reviewed GitHub flow. Merge after review and CI. Hosted activation needs separate approval. |

Keep the proposed step order. Step 5.2 can produce a verified shell without a live business dependency. The 5.3 data and security checks precede real form persistence in 5.4. Delay switching the post-login destination until 5.5 so that onboarding, login and dashboard form a complete path when enabled. Developer A can execute each milestone independently.

Step 5.2 renders the shared shell for `/account` after the existing admission and profile checks. The `(application)` route group keeps the public URL stable. During development, `/design-system/workspace` demonstrates the shell with synthetic identity and two preview-only links. Step 5.3 adds authoritative state to `GET /me`, atomic completion, and revision-checked updates. In 5.4 and 5.5, supply real business state to protected pages and enable links as their destinations ship. [Workspace patterns and verification](design-system.md#application-workspace) · [Local business verification](../deployment/local-supabase-development.md#verify-local-business-onboarding)

## Phase 06 product management and digital portfolio

Start with the existing workspace, ordinary-session admission and the verified business ownership chain. The catalogue serves batik and handmade textiles first. Keep product lifecycle independent of publication. A business curates one private portfolio and explicitly approves the current public edition. [Product and portfolio architecture](product-portfolio-architecture.md) · [API contract](../api/product-portfolio-contract.md)

| Step | Depends on | Acceptance outcome |
| --- | --- | --- |
| **6.1 · Product architecture, database and API contracts** | Phase 05 integrated at `de6844c` | Review the product model, logical schema, access and media boundaries, public projection, API contract and verification plan. Obtain technical approval before implementation. |
| **6.2 · Secure product backend and image storage** | 6.1 approval | Implement local product and media persistence, owner-scoped APIs, image normalization and minimal private Storage. Verify isolation, conflicts, direct access denial and consistency under failures. |
| **6.3 · Premium product management interface** | 6.2 | Build a protected multilingual listing and product detail, with search, filters, status, pagination and responsive states using the real product read contract. Keep the workspace entry inactive until the editor ships. |
| **6.4 · Product creation, editing and image uploads** | 6.2 and 6.3 | Implementation, verification and Artisan Atelier visual approval are complete. Fixture cleanup is deferred until the existing Storage grace period expires and can proceed independently of subsequent local development. [Workspace design standard](design-system.md#artisan-atelier-workspace-standard) |
| **6.5 · Digital portfolio management** | 6.4 | Integrated one owner-scoped draft per business, ordered selection, cover and private preview. [Local verification](../deployment/local-supabase-development.md#step-65-private-portfolio) |
| **6.6 · Public portfolio and publication controls** | 6.5 | Implements exact-preview approval, atomic snapshot publication and revocation, anonymous showcase and checked asset delivery. Complete with technical and visual approval. [Local verification](../deployment/local-supabase-development.md#step-66-public-showcase) |
| **6.7 · Integration, verification and GitHub merge** | 6.2–6.6 accepted | The full local journey, regression and security checks passed and received technical approval. Frontend and backend CI passed, and PR #7 merged into `develop` at `b6f3ca4`. [Local verification](../deployment/local-supabase-development.md#phase-06-final-integration-verification) · [Pull request](https://github.com/ThevinduDha/Ceylon-Global-AI/pull/7) |

Keep the proposed order. Build the product read and write boundary before its UI, ship a usable catalogue before curation, and verify the private preview before exposing public endpoints. Hosted activation requires separate approval.

## Phase 07 data engineering and knowledge base

Pilot Sri Lankan batik, handmade textiles and related textile accessories. Use Python batches and local Supabase PostgreSQL to deliver traceable market observations and official export evidence for M04–M09 and Phases 08–11. Keep market evidence, aggregate trade context and synthetic fixtures independently identifiable. [Data architecture](phase-07-data-architecture.md) · [Source assessment and authorization](phase-07-source-assessment.md)

| Step | Depends on | Acceptance outcome |
| --- | --- | --- |
| **7.1 · Data architecture and source strategy** | Phase 06 integrated at `b6f3ca4` | Approved and pushed at `975a478`. Defines source rights, evidence modes, market and knowledge contracts, database boundaries, quality rules and the model evaluation plan. |
| **7.2 · Database and data foundation** | 7.1 approval and local database preflight | Locally verified and technically approved. Includes private evidence tables and projections, restricted roles, typed contracts and deterministic fixtures. pgvector is available locally and remains uninstalled. Extension setup, embedding storage and dimension selection are deferred to 7.6. [Local verification](../deployment/local-supabase-development.md#step-72-local-evidence-foundation) |
| **7.3 · Authorized data ingestion** | 7.2 and approved rights for live sources | Locally verified and technically approved. The bounded WDI check collected 90 aggregate rows and preserved one null value. The textile generator produced 300 fictional listings and 900 observations with matching replay hashes. Marketplace collection remains blocked pending authorization. [Local verification](../deployment/local-supabase-development.md#step-73-local-bronze-ingestion) |
| **7.4 · ETL and data quality pipeline** | 7.2 and the 7.3 input contract | Locally verified, approved and pushed at `115e74c`. Loaded all 90 WDI records exactly, including the valid null, and preserved the initial 25 quarantine outcomes. Loaded 300 synthetic listings and 900 historical observations. Verified zero inserts on replay and observed-reader isolation. [Local verification](../deployment/local-supabase-development.md#step-74-local-evidence-etl) |
| **7.5 · Official knowledge base ingestion** | 7.2 and cleared document-level rights | Locally verified and technically approved. Two cleared English EUR-Lex consolidations produced 122 cited chunks. Verified version eligibility, rollback, exact replay and reader isolation. Guidance awaiting clearance remains link-only. [Local verification](../deployment/local-supabase-development.md#step-75-local-official-knowledge-ingestion) |
| **7.6 · Multilingual embeddings and vector retrieval** | 7.5, separate embedding permission and local migration approval | Foundation complete, technically approved and locally verified. pgvector retrieves 130 vectors over 122 authorized chunks from two approved editions. Replay, access boundaries, citations and reference ranking passed. E5-small is the approved development baseline. Sinhala, Tamil and overall MRR missed their pilot targets. Multilingual quality acceptance and production model selection remain pending Phase 10 optimization. [Verification and results](../deployment/local-supabase-development.md#step-76-local-official-vector-retrieval) |
| **7.7 · Final integration and regression verification** | 7.2–7.6 implementation and review of outstanding gates | Technically approved and locally verified. Saved Bronze and Silver artifacts matched Gold records. Evidence and vector replay inserted zero rows. Local authorization checks and all 560 backend tests passed. Both CI jobs passed on `6d6afe4`, and PR #8 merged into `develop` at `91e495b`. [Final local verification](../deployment/local-supabase-development.md#step-77-final-phase-07-integration-verification) · [Pull request](https://github.com/ThevinduDha/Ceylon-Global-AI/pull/8) |

Phase 08 reuses the pilot attribute vocabulary and labeled fixtures. Phases 09–11 inherit the evidence modes, source boundaries and citation contracts. Phase 09 requires authorized observed listings for commercial evidence. Phase 10 owns multilingual knowledge retrieval quality, answerability and production model selection. Phase 11 needs jurisdiction-specific, dated evidence and separately reviewed eligibility rules. Hosted activation requires separate approval. [Later phase interfaces](phase-07-data-architecture.md#later-phase-interfaces)

## Phase 08 AI product understanding

Start with one authorized product photo, bounded structured suggestions, explicit artisan confirmation and a separate local product embedding profile. Phase 07's verified local baseline includes ten migrations on PostgreSQL 17.12 with pgvector 0.8.2, 90 WDI rows, 300 fictional listings and 900 observations, two official editions with 122 chunks and 130 knowledge vectors at 384 dimensions, 1,477 quality outcomes and ten runs. Keep these knowledge vectors and their E5-small model in the Phase 07 boundary. [Local Phase 07 baseline](../deployment/local-supabase-development.md#step-77-final-phase-07-integration-verification) · [Product AI architecture](phase-08-ai-product-architecture.md) · [Model assessment](phase-08-model-assessment.md) · [Proposed API](../api/product-ai-analysis-contract.md)

| Step | Depends on | Scope and deliverable | Verification and completion gate |
| --- | --- | --- | --- |
| **8.1 · AI architecture and model selection** | Phase 07 merged at `91e495b` | Define the owner-scoped analysis, review and embedding contracts. Compare providers and local checkpoints and define the evaluation gates. | Architecture, API contract, development model candidates and evaluation plan are technically approved at `e4a9eef`. |
| **8.2 · Product analysis database and backend** | 8.1 technical approval and authorized local migration scope | Implemented private analyses, revisioned review and atomic confirmation. Fictional responses run only in isolated tests. | Technically approved and locally verified with 153 focused tests, a rollback rehearsal and live local checks. Agree retention before enabling real-photo processing. [Local verification](../deployment/local-supabase-development.md#step-82-local-product-ai-analysis-foundation) |
| **8.3 · Image preprocessing pipeline** | 8.2 product and image contract | Reuses bounded private WebP reads and adds full decoding, deterministic vision and CLIP preparation, source and output hashes and advisory quality metrics. | Technically approved and locally verified with 103 focused tests, a read-only private Storage probe and fictional input resource measurements. [Local verification](../deployment/local-supabase-development.md#step-83-local-product-image-preprocessing) |
| **8.4 · Multimodal product analysis** | 8.2–8.3 and approved local GPU preflight | Opt-in local OpenCLIP ranking, deterministic colours and image-quality suggestions using bounded pipes and the owner-reviewed lifecycle. Technical review rejected SmolVLM and Florence-2. | The hybrid scored 5/6 categories, 5/6 patterns, 4/6 exact colour sets and 2/2 expected abstentions. Step 8.4 is technically approved and complete for local, human-reviewed development. Representative photo and held-out evaluations remain pending. [Hybrid model assessment](phase-08-model-assessment.md#step-84-hybrid-product-understanding) · [Live verification](../deployment/local-supabase-development.md#step-84-local-hybrid-adapter) |
| **8.5 · Visual and text embeddings** | 8.2–8.4, pinned model rights and resource preflight | Save paired 512-dimensional image and text embeddings of confirmed products and support owner-scoped exact cosine retrieval. | Technically approved and complete for local development. Genuine refresh and persistence, unit normalization, owner isolation, replay, staleness and compatible retrieval passed with the pinned CUDA worker. Phase 07 vectors retain their separate 384-dimensional profile. [Local verification](../deployment/local-supabase-development.md#step-85-local-product-embeddings) |
| **8.6 · Premium AI analysis interface** | 8.2 review and status contract, 8.4 and 8.5 interfaces | Complete and conditionally approved for continued local development. The protected AI Product Studio provides photo selection, disclosure, per-field review, confirmation and Product intelligence controls. [Studio architecture](phase-08-ai-product-architecture.md#artisan-atelier-interaction) | Controlled browser and genuine resource-failure verification passed. Successful genuine browser inference, confirmation and embedding generation remain unverified and are deferred to Phase 12 because of insufficient host RAM. [Local verification](../deployment/local-supabase-development.md#step-86-ai-product-studio-verification) |
| **8.7 · Evaluation, integration and merge** | 8.2–8.5 approval, Step 8.6 finalization under conditional approval, and an authorized frozen holdout | Integration received conditional technical approval for continued local development. Regression, security and preservation checks passed. The frozen fictional holdout stopped at the existing worker deadline during ML imports. [Integration and evaluation report](phase-08-final-verification.md) | PR #9 merged into `develop` at `4d4ab85`. Recognition and retrieval gates remain unmeasured. Complete the deferred model evaluation and genuine browser workflow in Phase 12. |

## Phase 09 Market Intelligence

Use the Phase 07 evidence foundation and the current owner-scoped Phase 08 product contract for batik and handmade textiles. The initial observed mode can report insufficient commercial evidence, while an explicit demonstration mode can exercise the structured workflow. Authorized commercial data, compatible market vectors and approved FX remain separate dependencies. [Architecture](phase-09-market-intelligence-architecture.md) · [Proposed API](../api/market-intelligence-contract.md) · [Phase 08 handoff](phase-08-final-verification.md#phase-09-handoff)

| Step | Depends on | Scope and approval outcome |
| --- | --- | --- |
| **9.1 · Architecture and evidence contracts** | Phase 08 PR #9 merged at `4d4ab85` | Complete and technically approved for continued implementation. Records default-deny source rights, taxonomy mappings, provisional freshness and sample thresholds, ranking, pricing, gap rules and four read-only API contracts. |
| **9.2 · Evidence filtering and retrieval** | 9.1 approved and retained Phase 07 evidence | Complete and technically approved for continued local development. Verified the restricted reader, owner-scoped availability, observed insufficient evidence and explicit fictional retrieval. [Implementation and local verification](phase-09-evidence-retrieval-verification.md) |
| **9.3 · Hybrid multimodal matching** | 9.2 eligible cohorts and approved versioned evaluation cases; separately authorized compatible vectors for vector signals | Complete and technically approved for continued local development. Verified subtype-scoped fictional ranking, explanations, missing-modality behavior, owner isolation and controlled hybrid scoring. [Matching verification](phase-09-market-matching-verification.md) |
| **9.4 · Evidence-based pricing** | 9.2 comparable offers and approved arithmetic policy | Complete and technically approved for continued local development. Verified independent Decimal cost floors, the full fictional asking-price cohort, minimum sample and coverage checks, and withholding of incompatible positioning. [Pricing verification](phase-09-pricing-verification.md) |
| **9.5 · Market gap analysis** | 9.2 coverage, 9.3 matching and 9.4 price comparability | Complete and technically approved for continued local development. Verified scoped attribute frequencies, category-level assortment, pricing compatibility and independent catalogue review. [Gap rules and verification](phase-09-gap-verification.md) |
| **9.6 · Premium Market Intelligence UI** | 9.2–9.5 approved contracts | Complete and technically approved for continued local development. The protected Artisan Atelier workspace includes explicit mode selection, provenance, partial and insufficient evidence states, localization, themes and responsive controls. [Workspace verification](phase-09-market-intelligence-architecture.md#step-96-local-verification) |
| **9.7 · Integration and evaluation** | 9.2–9.6, frozen test cases and independently authorized observed data for commercial accuracy claims | Complete and technically approved for local development. Verified cross-operation consistency, security boundaries, deterministic pricing and ranking, evidence modes, stale exclusion and controlled UI behavior. PR #10 merged into `develop` at `808635d`. Fresh provider sign-in and commercial evaluation remain open. [Final verification and Phase 10 handoff](phase-09-final-verification.md) |

## Phase 10 multilingual Export Consultant

Reuse the two English EU editions approved for internal retrieval, 122 versioned chunks, 130 E5-small vectors, the restricted pgvector reader and the frozen multilingual retrieval baseline. The current pilot presents clarification, evidence insufficiency, scope and service outcomes for batik and handmade-textile questions in English, Sinhala and Tamil. Substantive answers and edition-specific citations remain separate release goals. The seven steps separate retrieval, sufficiency, generation, security and presentation while reusing Phase 07 infrastructure. Phase 11 retains readiness and eligibility decisions. [Architecture and step acceptance](phase-10-rag-architecture.md) · [API contract](../api/export-consultant-contract.md)

| Step | Depends on | Deliverable and acceptance |
| --- | --- | --- |
| **10.1 · Architecture, model assessment and API contracts** | Phase 09 integrated and approved Phase 07 corpus | Complete and technically approved. Defines the stateless design, model candidates for future evaluation, and proposed owner-scoped query contract. |
| **10.2 · Multilingual query processing and hybrid retrieval** | 10.1 approval and pinned Phase 07 retrieval | Conditionally approved and complete for continued local development. Hybrid development Recall@5 was 18/18. Historical regression was 11/18. Against the provisional 80% per-language target, English passed at 6/6, Sinhala missed at 3/6 and Tamil missed at 2/6. [Retrieval verification](phase-10-retrieval-verification.md) |
| **10.3 · Evidence ranking, selection and abstention** | 10.2 conditional technical approval and candidate contract | Integrated within the bounded pilot. Exact reference resolution, applicability, dependency selection and controlled outcomes use the two stored EU editions. [Evidence decision verification](phase-10-evidence-verification.md) |
| **10.4 · Grounded answer generation** | 10.3 and separate approval for model/runtime tests | Substantive generation remains open. The tested isolated Qwen configuration failed the quality gate. The local pilot uses the internal deterministic provider. A pinned substantive adapter still requires native-language grounding, rights and measured resource fit. [Response provider verification](phase-10-response-provider-verification.md) |
| **10.5 · Citation validation, security and answer reliability** | 10.4C deterministic adapter. Display clearance is required for substantive delivery. | Protected FastAPI query, owner and revision rechecks, and bounded integrity checks are in the pilot. Step 10.7 later verified the genuine local password-session and browser path. General semantic claim support and substantive output remain gated. [API security verification](phase-10-api-security-verification.md) |
| **10.6 · Premium multilingual Export Consultant interface** | 10.5 wire contract and provisional localized copy | Technically approved for continued local development. Protected Artisan Atelier workspace with owner-scoped product selection, explicit revision recovery, a cancellable composer and localized outcomes. [Frontend verification](phase-10-frontend-verification.md) |
| **10.7 · Integration, evaluation and final verification** | 10.2–10.6 and approved local workflows | Genuine local sign-in, owner-scoped and general consultant queries, and restricted lexical retrieval passed. Conditionally integrated into `develop`. Independent evaluation and all outstanding release gates remain required. [Final verification and gate register](phase-10-final-verification.md) |

RAG-specific release gates cover approved source display and model use, independent multilingual evaluation, native-speaker and applicability review, validated citations and abstention, security and measured deployment feasibility. All existing Phase 12 requirements remain in force. [RAG acceptance and release gates](phase-10-rag-architecture.md#evaluation-and-release-gates)

## Phase 11 export readiness and eligibility

Start with Sri Lankan batik and handmade textiles. Use owner-scoped business and product revisions to calculate transparent preparedness scores and evidence coverage. Assess only separately reviewed, authorized market requirements. Keep the readiness score, individual requirement outcomes and action plan distinct. Execution is on demand within the existing applications. [Architecture and assessment policy](phase-11-export-readiness-architecture.md) · [Proposed API contract](../api/export-readiness-contract.md)

| Step | Deliverable and acceptance |
| --- | --- |
| **11.1 · Architecture and Assessment Strategy** | Technically approved. Defines the data mapping, provisional weights, coverage, rights, action rules and API boundaries. |
| **11.2 · Export Readiness Scoring Engine** | Technically approved. Pure deterministic scoring from existing owner facts with frozen fictional regression cases for missing data, applicability, normalization and rounding. [Scoring verification](phase-11-readiness-scoring-verification.md) |
| **11.3 · Market Eligibility Assessment** | Technically approved. Current EU pilot assessment is withheld with zero active rules. Unsupported destinations receive an explicit outside-scope outcome. [Market assessment verification](phase-11-market-eligibility-verification.md) |
| **11.4 · Gap Analysis and Action Plan** | Conditionally approved. Traceable checklist actions, protected availability and consolidated assessment are in place. Step 11.6 later verified the genuine local owner-session path. [Action plan and API verification](phase-11-action-plan-api-verification.md) |
| **11.5 · Premium Multilingual Readiness Workspace** | Approved. The protected workspace renders separate readiness, coverage, requirement and action views in English, Sinhala and Tamil with authoritative revisions and explicit refresh. [Frontend verification](phase-11-readiness-frontend-verification.md) |
| **11.6 · Final Integration and Verification** | Regression, controlled browser, four genuine destination comparisons, independent score reconciliation and preservation checks completed with the documented Auth limitations. PR #12 integrated the phase for conditional local development. [Final verification](phase-11-final-verification.md) |

The sequence retains all six steps. Establish shared types and fictional expected outcomes in 11.2. A withheld or unsupported market can remain a valid 11.3 result while individual rules await clearance. Release gates include authorized commercial market evidence, representative AI product understanding evaluation, substantive generation, integrated hybrid retrieval, EUR-Lex source rights, Sinhala and Tamil retrieval quality, native-speaker and independent review, the three unexplained historical Auth fingerprint differences, and hosted deployment and production approval. Existing Phase 09 limitations and all Phase 12 requirements remain active. [Phase 10 release-gate register](phase-10-final-verification.md#release-gate-register)

## Phase 12 full system integration and refinement

Prioritize the genuine Studio release checks and a coherent product-led local demonstration with honest fallbacks. Keep readiness separate from regulatory eligibility. Preserve ownership, authoritative revisions, human confirmation and approved publication. [System audit](phase-12-system-audit.md) · [Integration strategy and acceptance](phase-12-integration-strategy.md#eight-step-delivery-plan) · [Premium design direction](phase-12-premium-design-direction.md)

| Step | Scope |
| --- | --- |
| **12.1 · Full System Audit and Integration Strategy** | Approved. Repository and hardware audit, release-gate register, design reference and plan. |
| **12.2 · AI Product Understanding and Genuine Model Verification** | Blocked at ML imports under the existing worker deadline. Genuine owner workflow, current/stale new vectors and frozen and representative evaluations remain open. [Verification and resumption](phase-12-ai-product-understanding-verification.md) |
| **12.3 · Market Intelligence and Pricing Integration** | Product context, real availability, deterministic pricing and separately authorized commercial evidence. |
| **12.4 · Multilingual RAG and Generation Refinement** | Independent multilingual retrieval, evidence support, combined-stack verification and separate generation approval gates. |
| **12.5 · Export Readiness and Cross-Module Integration** | Product-led handoffs, revision recovery, preparation actions and approved portfolio publication. |
| **12.6 · Royal Premium UI/UX, Brand and Dashboard Refinement** | Original Sri Lankan craft editorial direction, accessible Atelier workflows and an authoritative dashboard. |
| **12.7 · Security, Performance and Data Integrity** | Auth attribution, lifecycle and resource checks, preservation and hosted readiness review. |
| **12.8 · Final End-to-End Integration and Verification** | Approved artisan journey, final regression, technical report and local-demonstration disposition. |

The local competition scope and hosted release disposition are assessed independently. Retain deterministic and clearly labeled fallbacks when the model, commercial evidence or regulatory rights remain gated. Production release requires separate approval. [Release-gate register](phase-12-system-audit.md#consolidated-release-gate-register)

## Phase 12 release-blocking AI Product Studio verification

Complete the genuine authenticated browser workflow and deferred model evaluation on a host that meets the existing resource gates. All 15 checks are mandatory for release.

Phase 12 integration verification also covers a fresh successful provider sign-in followed by an authorized request to the Market Intelligence availability operation. The Step 9.2 local owner checks supplied retained identities at the admission boundary and exercised real database connections. [Step 9.2 verification](phase-09-evidence-retrieval-verification.md#local-verification)

1. Submit genuine product analysis from the authenticated owner’s browser session.
2. Verify that the browser renders actual OpenCLIP suggestions.
3. Have the owner review the genuine suggestions.
4. Apply an explicit catalogue confirmation.
5. Verify the authoritative product revision update.
6. Refresh genuine image and text embeddings.
7. Verify both vectors persist in PostgreSQL against the confirmed revision.
8. Verify that the browser reports Current embedding status.
9. Capture screenshots from the genuine workflow.
10. Compare historical data and private Storage against their recorded preservation baselines.
11. Investigate and resolve unreliable OpenCLIP cold-start initialization.
12. Complete evaluation using the existing frozen 25-case fictional holdout without tuning against it.
13. Measure recognition, abstention, structured validity and unsupported claims.
14. Complete image-to-image and image-to-text retrieval evaluation against the frozen relevance judgments.
15. Compare measured results against the existing approved thresholds.

Representative-photo validation, multilingual OpenCLIP evaluation, CPU throughput, catalogue-scale retrieval, and native-speaker localization review are still required. Document the existing lost-analysis-ID recovery limitation. Production deployment requires separate approval.

## Technology strategy

Retain Next.js, React, strict TypeScript, Tailwind CSS and shadcn/ui in the frontend. Retain FastAPI, Python and Supabase Auth and PostgreSQL in the backend. The following additions are proposed for their relevant milestones.

| Area | Proposed addition and evaluation |
| --- | --- |
| Localization and themes | `next-intl` for the three locale catalogs, routing and formatting. `next-themes` for persistent light, dark and system preferences. |
| Typography | Geist for Latin text, Noto Sans Sinhala for Sinhala and Noto Sans Tamil for Tamil. Check glyph coverage, fallback and loading behavior. |
| Product media | Supabase Storage with private image access, scoped policies and upload validation. Enable local Storage when the feature requires it. |
| Retrieval | Supabase `pgvector` for vector retrieval. Evaluate a multilingual text embedding model for English, Sinhala and Tamil using the pilot corpus. Evaluate CLIP or a suitable alternative for image embeddings using textile examples. |
| Product vision | Evaluate a multimodal vision provider for supported inputs, structured-output accuracy, latency, cost and data handling. Keep credentials server-side and confirm suggested attributes with the user. |
| Export consultant | Use hybrid lexical and vector retrieval and grounded LLM generation over a versioned corpus. Preserve source links and citation metadata. Evaluate citation fidelity, language quality and abstention. |

Keep the existing application boundaries and select new services only when a milestone has a concrete need. Technology proposals in this roadmap do not authorize dependency installation or hosted changes.

## Phase 02 local account flow · Step 2.4

The local account flow uses an explicit development-only loopback Supabase mode, local Auth and Mailpit, isolated signup and recovery exchanges, and the approved protected-session checks. Strict hosted HTTPS remains in place. The API provides `GET /me` and retry-safe `POST /me/profile` using the restricted connection. The local runbook covers synthetic-account verification of fresh password login, logout, OTP-session denial and two-user isolation. [Local development runbook](../deployment/local-supabase-development.md) · [Auth testing strategy](authentication-testing-strategy.md)
