# Phase 12.7 security, performance and data integrity

Phase 12.7 started from the clean `feature/full-system-integration` worktree at `b65f1cd`. This pass hardened the photo decoder boundary, disabled non-development traceback responses, and added browser safety headers. It compared the existing local database and Storage against Phase 11's final snapshot using read-only queries. The results support technical review and continued local development. Hosted release and the genuine combined AI workflow remain gated. [System audit](phase-12-system-audit.md) · [Phase 11 baseline](phase-11-final-verification.md#genuine-owner-verification-and-preservation)

## Findings and disposition

| Severity | Evidence | Disposition |
| --- | --- | --- |
| High | The installed direct Pillow 12.3.0 dependency has published advisories. The upstream 13.0.0 security release requires Python 3.11 or later. The current backend uses Python 3.10.6. Advisory applicability varies across formats and operations. | Release gate. Qualify a supported Python and Pillow pair with normalized image output, Storage and worker regression checks. Keep release upload and inference approval within the existing deployment boundaries. [Pillow 13.0.0 release notes](https://pillow.readthedocs.io/en/stable/releasenotes/13.0.0.html) |
| Medium | The upload preflight called Pillow without restricting its decoder, then rejected unsupported image formats after opening them. | Corrected. Both input opens use only JPEG, PNG and WebP. Common unsupported signatures still return 415 without a decoder. Unrecognized or corrupt input returns 422. Regression tests use ordinary generated BMP, GIF and TIFF images and assert that Pillow receives no open call for them. The change reduces decoder exposure while the dependency gate remains. |
| Medium | FastAPI accepted debug mode in any environment. Starlette can render a traceback for an unexpected error in debug mode. | Corrected. Debug responses require the development environment and the debug setting. Controlled production and staging regressions assert the generic HTTP 500 response. Set the environment explicitly in deployment because the repository's local default is development. [Starlette exceptions](https://starlette.dev/exceptions/) |
| Medium | Baseline Next.js responses lacked explicit browser MIME and referrer controls, and account and workspace pages lacked a frame policy. | Corrected. Responses use `nosniff` and `strict-origin-when-cross-origin`. Account and workspace document paths disallow framing with CSP `frame-ancestors`. Framework identification was removed. Existing rendering, public portfolio cache directives and private `no-store` behavior are preserved. [OWASP HTTP headers](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html) |
| Medium | The three historical Auth fingerprint differences and the later unassigned session and refresh-token addition have no complete attribution. Current stored aggregates match the latest historical checkpoint. | Remains open. Preserve the original baselines. Use contemporaneous operator logs and sanitized provider audit timings if available. A matching later baseline confirms stability from that checkpoint and provides no attribution for earlier changes. |
| Medium | Hosted TLS, proxy trust, hard request and connection deadlines, distributed quotas, production authorization, signing rotation and Storage boundaries depend on a deployment that has yet to be approved and qualified. | Unverified deployment gate. Keep FastAPI on a private service boundary, enforce HTTPS and trusted proxy settings at ingress, and qualify rate limits, timeouts, cookie behavior, origin handling, logs and public docs exposure against the intended topology. |
| Low | The production build exposes the fictional `/auth-preview` and `/design-system` specimens. Their behavior is covered by approved preview tests. | Explicitly restrict or remove the specimens at hosted rollout. The Phase 12.6 review routes `/design-system/brand` and `/design-system/workspace` retain their development guards. |

This review found no confirmed Critical application defect. It did not test adversarial payloads against live data or establish exploitability for each dependency notice.

## Architecture and access review

| Boundary | Evidence and scope |
| --- | --- |
| Auth and session lifecycle | Next.js account transport and FastAPI independently check signed ES256 evidence, explicit issuer and audience, time bounds, password-origin authentication, and provider liveness for the exact bearer. Signup and recovery OTP sessions use transient clients. Protected reads and mutations keep the existing admission and logout contracts. Controlled tests cover anonymous, expired, malformed, unauthorized and revoked outcomes. No live password or OTP session was created in this pass. [Admission decision](ordinary-session-admission-decision.md) · [Historical provider evidence](authentication-security-verification.md) |
| Next.js and FastAPI | Browser mutations check the expected local origin before forwarding. Existing private responses set `no-store`. The API uses explicit origin allowlists, schema checks, bounded JSON or multipart streams, and sanitized domain errors. Query inputs reach PostgreSQL via bound parameters. React renders the relevant catalogue and consultant content as text. Process-local Auth and consultant/readiness quotas and bounded workers do not establish a multi-instance deployment control. |
| Business, products and private AI | Profile runtime identity is transaction-scoped. RLS, parent keys and existing revision checks scope business, product, image, analysis and embedding reads. A live read-only restricted login targeting an authorized fictional product saw counts of 1 business, 1 product, 1 image, 1 analysis and 2 embeddings as owner, and zero for all five as another fictional owner. Controlled suites cover stale requests and the remaining module HTTP boundaries. [Database boundary](restricted-database-access-decision.md) |
| Portfolio and Storage | The private catalogue bucket remained private. Uploads enforce byte, shape and frame limits, normalize pixels to WebP, discard source metadata and reserve immutable keys before finalization. Private delivery requires the owner and ready image. Public reads resolve approved projection and asset mappings through a separate role. The direct publication login was unavailable because this run had no local password for it. The live file and catalogue comparisons and controlled public projection tests passed within their respective scopes. [Local Storage and publication](../deployment/local-supabase-development.md#step-66-public-showcase) |
| Market, pricing and retrieval | The live market reader had column access to its observed projection and lacked column access to the sampled Auth, product, embedding, publication and knowledge-vector tables. The retrieval login likewise lacked access to those sampled private relations and the market-only projection. Migrations scope retrieval to reviewed projections and functions. Pricing and readiness use existing authorized inputs and revision responses. Commercial evidence and substantive delivery restrictions remain in force. [Market integration](phase-12-market-intelligence-integration.md) · [Consultant evidence](phase-12-rag-generation-refinement.md) |
| AI and resource controls | Lifecycle and code review covered offline pinned workers, subprocess deadlines and cleanup, memory admission, bounded pipes and request slots, restricted vector access, source permissions, deterministic abstention and explicit confirmation. Product analysis work occurs outside the owner database transaction. Disabled substantive generation remains disabled. No workers, model downloads, inference or frozen evaluations ran. [AI runtime evidence](phase-12-ai-product-understanding-verification.md) |

The 14 migration files were reviewed for least-privilege grants, private schemas and search paths, owner RLS, scoped vector operations, parent references and uniqueness, revision and idempotency constraints, and indexes supporting owner pagination and evidence retrieval. The live migration ledger matched all filenames. The database catalogue confirmed that the publication reader has projected edition and asset columns without product, Auth or private embedding access. The retrieval login can execute the scoped knowledge search without direct vector reads. The market reader has its projection without access to the underlying observation table. No new migration was needed for the confirmed fixes.

## Dependency and secret review

- The npm registry audit reported zero findings for the current lockfile, including development dependencies.
- PyPI installed-version advisory metadata returned results for 73 of 74 installed distributions. It flagged Pillow 12.3.0, a direct runtime dependency. It also flagged Transformers 4.57.6, a direct dependency of the optional local ML environment, and Filelock 4.1.0, a transitive dependency in the installed environment. Pip 22.2.1 and Setuptools 63.2.0 are packaging tools and had findings. No direct development package finding was returned. The installed Torch distribution returned no matching PyPI record, so its advisory status is unverified. Duplicate advisory aliases are present in the metadata. No upgrades were applied. [PyPI Pillow](https://pypi.org/project/Pillow/12.3.0/) · [PyPI Transformers](https://pypi.org/project/transformers/4.57.6/) · [PyPI Filelock](https://pypi.org/project/filelock/4.1.0/)
- The current tracked text scan found zero matches for the checked PEM private-key, Supabase secret and common vendor key patterns. Real environment files are ignored and the frontend configuration validates a publishable key. The scan covered the current checkout and selected patterns. Hosted secret inventory, repository-history scanning and deployment log redaction remain deployment checks.

## Data preservation and historical Auth attribution

A repeatable-read, read-only database comparison matched all 29 relation fingerprints from Phase 11's final checkpoint. Coverage included the Auth tables, business and product data, image and publication records, AI analyses and product embeddings, World Bank and synthetic market data, and knowledge documents and embeddings. The running local Storage file inventory matched all 54 historical full-path SHA-256 identifiers and file digests. Repository checks verified unchanged migration, data and evaluation fixture paths. No genuine records, metadata, blobs or baseline artifacts were edited.

| Auth group | Phase 11 before | Interim | Phase 11 final | Phase 12.7 |
| --- | ---: | ---: | ---: | ---: |
| Users | 27 | 27 | 27 | 27 |
| Identities | 27 | 27 | 27 | 27 |
| Sessions | 31 | 33 | 34 | 34 |
| Refresh tokens | 31 | 35 | 36 | 36 |

The current digests matched all four Phase 11 final digests. Current aggregate checks found zero session references to missing users and zero linked refresh-token rows referencing a missing session. None of the 709 retained Auth audit rows carried a `session_id` or `refresh_token_id` in the top-level payload or its traits, so this evidence cannot link events to the extra rows by those identifiers. The earlier user fingerprint remained different even after excluding the known timestamps, while a known resumed sign-in explained part of the later Auth activity. The remaining earlier differences and the additional session and refresh-token row remain unattributed. [Phase 10 history](phase-10-final-verification.md#data-and-repository-preservation) · [Phase 11 history](phase-11-final-verification.md#genuine-owner-verification-and-preservation)

## Performance

The production lab used loopback `next build` and `next start`, local Chromium at DPR 1, English, reduced motion and fresh browser contexts after one route warm-up. Each median uses three unthrottled navigations per route and viewport. LCP and CLS came from the browser observers. The interaction sample measures pointer-down to the second animation frame on the appearance control. JS transfer includes the response overhead reported by Resource Timing. These measurements describe the local public build.

| Route and viewport | LCP before → after | CLS before → after | Appearance interaction before → after | JS transfer before and after |
| --- | ---: | ---: | ---: | ---: |
| Landing, 1440px | 128 → 136ms | 0 → 0 | 32 → 30ms | 234,537 B, 11 files |
| Landing, 375px | 120 → 108ms | 0 → 0 | 31 → 32ms | 234,537 B, 11 files |
| Login, 1440px | 124 → 140ms | 0 → 0 | 43 → 49ms | 280,113 B, 12 files |
| Login, 375px | 84 → 76ms | 0 → 0 | 43 → 37ms | 280,113 B, 12 files |

Each sampled page transferred one 29,700-byte font. Landing image transfer was 114,930 bytes at 1440px and 29,126 bytes at 375px. Desktop login transferred 70,440 image bytes, and mobile login requested no illustration. The cinematic lead was an eager, high-priority LCP image at both widths. The responsive source sizing accounts for the object-cover crop. Chromium also verified normal-motion playback still advances at the three-second boundary. These sample sizes and local conditions do not establish field Core Web Vitals or a speed improvement. No frontend performance optimization was warranted by these measurements.

The previous private photo warning came from the controlled development browser. The shared photo component uses eager loading for the main product gallery image and lazy loading elsewhere unless a caller opts in. Dashboard thumbnails and portfolio composition use private owner URLs. The normal production build does not admit the local development fixture session, so it could not confirm a production LCP issue on protected pages. Image priorities were preserved. Confirm the LCP element and resource waterfall on an approved authenticated deployment before tuning individual surfaces.

### Backend

Five read-only `EXPLAIN ANALYZE` executions through the restricted profile login measured a representative ordered 20-row catalogue query. The plan returned two fixture rows. Median planning was 0.280ms and median execution was 0.270ms. The execution range was 0.224–0.685ms. The local pools bound connections, waiters and connection, query and lock waits. Product keyset pagination and SQL-side projections bound common reads. Portfolio composition uses bounded product lookups, and the integrated dashboard loads page, portfolio and selected-product reads without per-catalogue-item fan-out. No backend tuning was justified by the small fixture result. Full API latency, serialization under concurrency and production-cardinality query plans remain unqualified.

## Verification and Phase 12.8 prerequisites

| Check | Result |
| --- | --- |
| Backend Pytest | 1,337 passed in the broad controlled run. The final focused image, publication, profile and health/API rerun passed all 120 tests after the upload hardening. Both reported the existing Starlette TestClient/httpx deprecation warning. |
| Frontend Vitest | 98 tests passed in six focused Auth, business and export contract suites. |
| Playwright | Seven focused production-build Chromium cases passed. Coverage included safety headers, private route fail-closed behavior, controlled Auth callbacks, Lotus Bloom and three-second hero timing. |
| Static and build checks | Ruff lint and format, pip dependency consistency, ESLint, TypeScript, Next.js production build and Git whitespace checks passed. |
| Genuine local read-only evidence | Supabase gateway health, catalogue grants, restricted owner visibility, query plan, migration ledger, 29 relation fingerprints and 54 Storage byte digests. Loopback FastAPI returned 200 from health and 401 for anonymous account, catalogue and portfolio reads. |

Before Phase 12.8, confirm a supported runtime and review applicable advisories for the actual image and worker environment. Reuse the healthy local volumes and the current read-only checkpoint. Obtain approval for a designated owner or authorized fixtures and measure the genuine authenticated journey, restricted publication-reader use, product image LCP, AI cold start, cancellation, confirmation and embedding persistence. Keep the independent evaluation, evidence rights and historical Auth attribution gates open where evidence is missing. Hosted deployment and the associated controls require their existing separate approval.

## Changed files

```text
backend/app/main.py
backend/app/modules/products/processing.py
backend/tests/test_health.py
backend/tests/test_products.py
docs/architecture/development-roadmap.md
docs/architecture/phase-12-7-security-performance-integrity.md
frontend/next.config.ts
frontend/tests/e2e/foundation.spec.ts
```

Suggested commit message `fix: harden image decoding and production response boundaries`.
