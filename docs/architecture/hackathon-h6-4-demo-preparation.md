# H6.4 demo preparation

**FULL PASS for H6.4 preparation, issue #47.** The local demo package is ready for review and H6.5 rehearsal. H6.3 remains an accepted technical **PARTIAL PASS** because the intermittent Studio cold-start timeout persists. H6.4 did not requalify the runtime or certify production.

## Deliverables

| File | Purpose |
| --- | --- |
| [README](../../README.md) | Current audiences, implemented features, architecture, setup, model and evidence boundaries, privacy and local milestone status |
| [Windows launcher](../../backend/scripts/start_hackathon_demo.ps1) | Tracked loopback launcher with a lightweight model-file check and separate API and frontend modes. It uses the existing checkout-verified key and Storage helpers. |
| [Startup and recovery runbook](../deployment/hackathon-demo-runbook.md) | Windows startup, required ports, Mailpit, secret names, model locations, sequential inference, Studio rehearsal and safe restart |
| [Judge walkthrough](../demo/hackathon-walkthrough.md) | Repeatable fictional fixture recipe, timed three-actor script, presentation outline, data and AI transparency, and clearly labelled retained backup material |
| [Development roadmap](development-roadmap.md#h1h6-hackathon-completion-sprint) | H6 progression and release boundaries |
| This report | H6.4 decision, verification and H6.5 handoff |

The recipe uses Indigo Loom Studio and the Indigo Tide Batik Scarf. The project-owned synthetic textile image has a geometric motif, so the demo describes what the image actually shows. The manual setup reuses only a verified dedicated account, product, image and draft. The generated PNG lives under ignored `backend/test-results/h6-4/`. H6.4 did not provision a new account, upload a private image or publish an edition. The operator can prepare the fixture during the scheduled rehearsal using the recipe.

## Verification

| Check | H6.4 observation |
| --- | --- |
| Git preflight | `feature/hackathon-final-integration` started clean at `1b414b8`, matching GitHub and its local tracking ref. The original H3 backup stash was present. |
| Tracked launcher | PowerShell parser and `-Mode Check` passed. The pinned interpreter, Studio model files and Qwen model/runtime files were present. API and frontend health checks used the existing services. Startup modes were reviewed against the retained H6 launcher and were not used to restart those services. |
| Local stack | Next.js login and public directory, FastAPI health, Supabase Auth and Storage health, and Mailpit returned HTTP 200. Anonymous FastAPI `/me` returned HTTP 401. The local Auth readiness check and Mailpit configuration check passed. |
| Demo fixture inputs | Existing backend contracts accepted the fictional business, product, optional contact and confirmed portfolio drafting inputs. The deterministic generator produced the 840 × 630 PNG, and the existing private upload image processor normalized it to a WebP in memory. |
| WDI operator commands | Source permission read succeeded. The acquisition dry run reported zero external requests. Retained quality validation accepted 90 observations, reported one missing value warning, and returned `persistent_changes: false`. |
| Fictional marketplace and EUR-Lex | Synthetic dry run reported 300 listings, 900 observations and zero external requests. The regulatory source command returned the cleared textile edition and the retrieval dry run reported zero external requests. |
| Repository checks | 32 local Markdown links and their anchors, the launcher parser, the tracked launcher preflight, whitespace and credential-literal checks passed. Git reported an LF-to-CRLF normalization warning for README. |

Existing H1–H6.3 verification covers the connected owner and visitor flow, consent and withdrawal, fresh genuine Studio and portfolio generation, Consultant citations and private history, manual Studio fallback and zero residual disposable fixtures and workers. H6.4 reused those results and did not start model inference, refresh external sources or apply migrations. [H4 actor verification](hackathon-h4-feature-api-actor-completion.md#h44-final-functional-and-actor-verification) · [H6.3 measurements and acceptance](hackathon-h6-3-demo-stability.md)

## H6.5 handoff

H6.5 can proceed after review. Use the prepared stack to run the full timed rehearsal with the dedicated fictional fixture. Run the genuine Studio pre-demo rehearsal, use the same running stack for the show, keep the manual editor ready and identify any retained footage or screenshots as prior evidence. Provisioning an unprepared host, repeatable cold starts, broader language and model qualification, and hosted rollout remain separate work.

At handoff, the branch remains at `1b414b8`, the six deliverables are unstaged, and the original H3 stash is intact.
