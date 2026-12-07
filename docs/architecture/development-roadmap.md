# Ceylon Global AI development roadmap

**Phase 04 implementation is complete and locally verified. GitHub integration into `develop` is pending.** Phase 03 was integrated at `6222ed0` through PR #4. Developer A is the primary solo developer using VS Code and Codex. Teammate contributions are optional and independently scoped. Every milestone can be completed by Developer A. Preserve and reuse the existing implementations, interfaces, migrations and tests. Group related work into milestones with a working outcome and relevant tests. [Contributor instructions](../../AGENTS.md)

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
| Public website and auth UI complete locally | Steps 4.1–4.5 deliver the approved navigation, five-image hero, planned capability previews, editorial sections and redesigned existing authentication and account interfaces. GitHub review and CI are pending. |
| Pending product features | Dashboard, business onboarding, product management, portfolio, and the AI and export capabilities in Phases 05–13. |
| Deferred hosted infrastructure | Hosted migration, backup and isolated restore validation are postponed. The hosted read-only inventory completed. VHDX detachment confirmation remains pending and does not block unrelated local software development. |
| Unverified production assumptions | Confirm hosted OTP and session behavior, signing key rotation, exact-bearer liveness, restricted-role connectivity and effective grants on the deployment network, Linux runtime behavior, and end-to-end authorization before release. A successful local run or administrative preflight supplies evidence for its own environment. |

Preserve the approved auth design. Signup and recovery OTP sessions stay isolated and cannot grant protected access. Require a fresh password login, verified signed password-origin evidence and current provider liveness for the exact bearer. Next.js and FastAPI enforce admission independently. FastAPI authorizes before acquiring a restricted profile connection and binds the verified UUID inside the transaction. Keep owner-bound RLS and direct profile Data API denial in place. [Auth architecture](authentication-architecture.md) · [API contract](../api/authentication-contract.md) · [Ordinary-session admission](ordinary-session-admission-decision.md) · [Restricted roles](restricted-database-access-decision.md) · [Runtime grants and RLS](profile-runtime-access-decision.md) · [OTP and security verification](authentication-security-verification.md) · [Hosted preflight and recovery](../deployment/hosted-supabase-migration-readiness.md)

## Master roadmap

| Phase | Milestone | Acceptance outcome |
| --- | --- | --- |
| **01 · Completed** | Project foundation | Preserve the repository, landing page, UI components, API skeleton and test tooling. |
| **02 · Local foundation** | Repository recovery and essential authentication integration | Preserve the completed checkpoint. Connect existing forms, ordinary-session guards and restricted profile endpoints against local Supabase. Prove one complete account flow and denial paths. |
| **03 · Completed** | Premium design system, internationalization and themes | Reusable visual foundations verified and integrated into `develop`. |
| **04 · Complete locally** | Professional public website and authentication UI | The approved landing page and authentication UI passed local verification across languages and themes. Integration into `develop` is pending. |
| **05 · Next planned** | Dashboard and business onboarding | Deliver a protected workspace and resumable onboarding with server-owned completion state. |
| **06** | Product management and digital portfolio | Support owner-scoped CRUD, private product images, portfolio preview and explicit publication of selected fields. |
| **07** | Data engineering, market datasets and knowledge base | Prepare versioned datasets and authoritative sources with provenance, usage rights, update dates and evaluation fixtures. |
| **08** | AI product understanding and computer vision | Produce structured product attributes from images and let artisans verify or correct suggestions. Evaluate vision on pilot samples. |
| **09** | Hybrid multimodal market matching, pricing intelligence and product gap analysis | Combine text and image evidence. Explain matches, calculate pricing from explicit inputs, and qualify gaps by dataset coverage. |
| **10** | Multilingual RAG AI export consultant | Answer in English, Sinhala and Tamil with verifiable citations, source dates and an abstention path. Evaluate retrieval and answer quality in each language. |
| **11** | Export readiness and marketplace eligibility | Use versioned rules, cite requirements, explain outcomes and keep readiness distinct from marketplace eligibility. |
| **12** | Complete website and AI integration | Connect portfolio, assessment, market findings and consultant recommendations in one coherent workflow with permissions and informed user control over private inputs. |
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

Final local verification at `db7aa77` passed ESLint, TypeScript, the Next.js production build, Git whitespace checks, 50 Vitest tests and 78 Chromium Playwright cases. The 21 intentional project skips are documented in the design system. Live `develop` at `6222ed0` was an ancestor of the feature branch when checked. GitHub review and CI, including the standard backend checks, remain pending. [Final verification notes](design-system.md#phase-04-final-local-verification)

Release work remains open for Firefox and WebKit coverage, native-speaker Sinhala and Tamil review, hands-on assistive-technology testing, and production field performance. Restrict or remove `/design-system` and `/auth-preview` before deployment. Hosted Supabase migration and recovery preparation remain deferred. [Design system verification](design-system.md) · [Hosted migration readiness](../deployment/hosted-supabase-migration-readiness.md)

Phase 05 can reuse the workspace layout and state components, the signed-in account flow, and FastAPI’s existing profile endpoints. Define business onboarding and its server-owned progression separately from profile presence. Enforce ordinary-session admission at both application boundaries and resolve dashboard access from verified onboarding state.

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
