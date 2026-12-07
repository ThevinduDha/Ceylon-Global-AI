# Ceylon Global AI development roadmap

**Current phase · Phase 02, Repository recovery and essential authentication integration.** Developer A is the primary solo developer using VS Code and Codex. Teammate contributions are optional and independently scoped. Every milestone can be completed by Developer A. Preserve and reuse the existing implementations, interfaces, migrations and tests. Group related work into milestones with a working outcome and relevant tests. [Contributor instructions](../../AGENTS.md)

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
| Implemented, integration pending | The auth preview includes reusable login, signup, verification, resend and recovery forms with synthetic callbacks. The local restricted database pool and transaction wrapper exist. The browser session flow, protected navigation, FastAPI admission and profile endpoints still need to be wired together. |
| Pending product features | Premium multilingual and themed UI, dashboard, business onboarding, product management, portfolio and the AI and export capabilities in Phases 03–13. |
| Deferred hosted infrastructure | Hosted migration, backup and isolated restore validation are postponed. The hosted read-only inventory completed. VHDX detachment confirmation remains pending and does not block unrelated local software development. |
| Unverified production assumptions | Confirm hosted OTP and session behavior, signing key rotation, exact-bearer liveness, restricted-role connectivity and effective grants on the deployment network, Linux runtime behavior, and end-to-end authorization before release. A successful local run or administrative preflight supplies evidence for its own environment. |

Preserve the approved auth design. Signup and recovery OTP sessions stay isolated and cannot grant protected access. Require a fresh password login, verified signed password-origin evidence and current provider liveness for the exact bearer. Next.js and FastAPI enforce admission independently. FastAPI authorizes before acquiring a restricted profile connection and binds the verified UUID inside the transaction. Keep owner-bound RLS and direct profile Data API denial in place. [Auth architecture](authentication-architecture.md) · [API contract](../api/authentication-contract.md) · [Ordinary-session admission](ordinary-session-admission-decision.md) · [Restricted roles](restricted-database-access-decision.md) · [Runtime grants and RLS](profile-runtime-access-decision.md) · [OTP and security verification](authentication-security-verification.md) · [Hosted preflight and recovery](../deployment/hosted-supabase-migration-readiness.md)

## Master roadmap

| Phase | Milestone | Acceptance outcome |
| --- | --- | --- |
| **01 · Completed** | Project foundation | Preserve the repository, landing page, UI components, API skeleton and test tooling. |
| **02 · Current** | Repository recovery and essential authentication integration | Preserve the completed checkpoint. Connect existing forms, ordinary-session guards and restricted profile endpoints against local Supabase. Prove one complete account flow and denial paths. |
| **03** | Premium design system, internationalization and themes | Extend the existing components with craft-inspired branding, script-appropriate typography, the three locale catalogs, persistent themes and responsive accessibility checks. |
| **04** | Professional public website and authentication UI | Refine the landing page and real auth routes across languages, themes and viewport sizes. Connect public entry points and handle all approved auth states. |
| **05** | Dashboard and business onboarding | Deliver a protected workspace and resumable onboarding with server-owned completion state. |
| **06** | Product management and digital portfolio | Support owner-scoped CRUD, private product images, portfolio preview and explicit publication of selected fields. |
| **07** | Data engineering, market datasets and knowledge base | Prepare versioned datasets and authoritative sources with provenance, usage rights, update dates and evaluation fixtures. |
| **08** | AI product understanding and computer vision | Produce structured product attributes from images and let artisans verify or correct suggestions. Evaluate vision on pilot samples. |
| **09** | Hybrid multimodal market matching, pricing intelligence and product gap analysis | Combine text and image evidence. Explain matches, calculate pricing from explicit inputs, and qualify gaps by dataset coverage. |
| **10** | Multilingual RAG AI export consultant | Answer in English, Sinhala and Tamil with verifiable citations, source dates and an abstention path. Evaluate retrieval and answer quality in each language. |
| **11** | Export readiness and marketplace eligibility | Use versioned rules, cite requirements, explain outcomes and keep readiness distinct from marketplace eligibility. |
| **12** | Complete website and AI integration | Connect portfolio, assessment, market findings and consultant recommendations in one coherent workflow with permissions and informed user control over private inputs. |
| **13** | Testing, optimization, deployment and competition preparation | Run release checks for security, accessibility, multilingual quality, performance and AI evaluations. Rehearse hosted migration and recovery under separate approval. Document deployment, monitoring and rollback. Prepare a repeatable demo using approved data. |

Low-risk AI research can begin early using synthetic or approved samples. Evaluate dataset licenses and coverage, assemble authoritative export sources, and design test cases without making later AI dependencies prerequisites for the local account milestone. Run focused tests with each milestone and retain the existing CI workflow. [Testing strategy](testing-strategy.md) · [CI workflow](../deployment/ci-workflow.md)

## Phase 04 landing page design requirements

- Rebalance the hero and widen the desktop composition. Use strong typography and an immersive photographic hero with smooth, accessible slideshow transitions. Source authentic Sri Lankan craftsmanship photography with documented usage rights.
- Replace repetitive feature cards with varied editorial and product-led sections. Use photography and a clear narrative to explain the platform's AI capabilities.
- Build professional navigation with language and appearance controls. Verify English, Sinhala, and Tamil and both resolved themes from mobile through wide desktop.
- Use purposeful scroll reveals and microinteractions. Verify keyboard access, reduced motion, layout stability, and performance on lower-powered devices. Avoid generic layouts, excessive gradients, glow, and continuous decorative motion.

Phase 03 establishes multilingual support and reusable slideshow components before the full landing page redesign.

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

## Phase 02 next milestone · Step 2.4

Implement a local account flow over the preserved foundation. Add an explicit development-only loopback Supabase mode while preserving strict hosted HTTPS, connect the existing auth forms to local Auth and Mailpit, and implement isolated signup and recovery exchanges and the approved protected-session checks. Add `GET /me` and retry-safe `POST /me/profile` using the restricted connection. Introduce the locale and theme conventions for the touched interfaces, with broader visual refinement in Phases 03 and 04. Verify the flow with synthetic accounts, including fresh password login, logout, OTP-session denial and two-user isolation. [Local development runbook](../deployment/local-supabase-development.md) · [Auth testing strategy](authentication-testing-strategy.md)
