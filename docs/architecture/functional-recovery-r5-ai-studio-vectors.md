# R5 — AI Product Studio and multimodal vector recovery

GitHub Issue #26 · December 13, 2026, Asia/Colombo · Conditionally approved for local integration.

The owner approved local integration subject to final changed-file reconciliation, which is recorded below. The branch `feature/ai-studio-vector-recovery` started clean at `d6b294f`, the merge of PR #25. Current owned analyses can now be recovered without their original ID or an existing embedding pair. Genuine CUDA v5 inference, new genuine model-vector persistence and production AI qualification remain pending. Keep Issue #26 open until its outstanding acceptance criteria are satisfied. Vision remains disabled by default and substantive regulatory generation remains disabled. [R4 qualification evidence](functional-recovery-r4-ai-runtime.md) · [Phase 13.2 baseline](phase-13-2-final-ai-security-qualification.md)

## Studio and embedding changes

- The owner can reopen Studio from a product link after losing an analysis or confirmation response. The collection GET returns one eligible result or null. It binds the current product to the admitted business and to a ready image on that product, compares the base or confirmed catalogue revision, checks the active model and preparation profile when configured, and excludes failed attempts and expired leases. The newest creation timestamp wins, with descending UUID as a deterministic tie-breaker. Archived products return an empty result. The only database operation on a recovery GET is a read under the existing owner transaction and lock.
- Studio loads the recovery result on visits without a supplied analysis ID. It restores the source photograph, saved decisions and review state. If catalogue and recovery snapshots disagree, it withholds the result and lets the owner check again. An unavailable lookup can be retried through the existing localized status control. Explicit analysis links keep their existing behavior. A same-tab uncertain write can still replay its original idempotency key.
- Suggestions and saved reviews remain provisional. Explicit confirmation applies only accepted and corrected fields under the existing revision checks. Rejecting a field preserves its catalogue value. Uncertain fields remain available for correction. An already confirmed recovery result has no review or confirmation action. The authoritative product response and fresh embedding status drive the confirmed browser state.
- Embedding status now reads the catalogue revision and vector metadata under the same owner lock used by writes. The proxy also verifies that a successful embedding response matches the requested confirmed revision as well as the product and analysis IDs. The existing repository revalidates private source bytes and CLIP preparation, constructs text from supported human-confirmed catalogue codes, validates both finite unit vectors and inserts the pair in a single statement after acquiring the write lock. The invoker view requires both modalities for the current revision and a ready owner image. [Studio API](../api/product-ai-analysis-contract.md) · [Phase 8 architecture](phase-08-ai-product-architecture.md)

The existing schema, indexes, grants, private Storage path, ordinary-session admission and RLS support this recovery. All 14 historical migrations are byte-identical. Analysis IDs, model metadata and suggestions in the response follow the existing safe contract. Request and confirmation keys, image paths, input hashes, raw vectors and provider details remain server-side.

## Runtime and vector provenance

The same RTX 3050 Ti Laptop GPU and driver 560.94 reported 3,965 MiB free of 4,096 MiB. Two samples with the existing development workload showed 3,408 MiB and 3,182 MiB free on the host. R4 attempted the same CUDA v5 runtime with 3,968 MiB host RAM before dispatch and passed worker entry admission. It hit the 24-second deadline before Torch import completed. The R5 samples offer less headroom and no evidence of improved DLL startup. No candidate inference or frozen scoring was repeated.

The six pinned model files at revision `1a25a446712ba5ee05982a381eed697ef9b435cf`, all 40 local locked wheel archives, and both frozen copies passed integrity checks. Installed metadata verified CPython 3.14.11, Torch 2.13.0+cu126, Transformers 5.10.1, Hugging Face Hub 1.5.0, Tokenizers 0.22.2, Safetensors 0.8.0, NumPy 2.3.5 and Pillow 13.0.0. The candidate passed `pip check`. These checks qualify local artifact and package consistency. Device initialization, completed inference and v5 output parity still require measurement. [R4 startup trace and prerequisites](functional-recovery-r4-ai-runtime.md#reproduce-on-an-approved-host)

The stored `laion-vit-b32-paired-v1` space records the legacy Torch/Transformers runtime, the model revision and weight hash, CLIP 224 px RGB image preparation, `confirmed-catalogue-en-v1` text rendering and `l2-fp32-v1` normalization. The CUDA v5 adapter runs only in the offline qualifier. The historical legacy-runtime readback remains compatibility evidence for that older runtime. The v5 pipeline still needs genuine vectors for both projections and a predeclared comparison of visual and text vector agreement and ranking. Incompatible output requires a separately approved storage profile before writes. [Historical pair readback](phase-13-1-critical-functionality-recovery.md#ai-startup-and-application-workflow)

## Verification and preservation

| Verification | Result |
| --- | --- |
| Static and automated | Ruff lint and format, backend and candidate `pip check`, ESLint, TypeScript, Windows production build and Git whitespace checks passed. Focused Pytest passed 190 cases and Vitest passed 36. Pytest emitted the existing Starlette TestClient deprecation warning. |
| Genuine local authentication and media, controlled analysis | One focused Chromium scenario passed on the loopback Next.js, FastAPI, Supabase Auth, PostgreSQL and private Storage stack. The test deliberately lost the successful analysis and confirmation responses, reopened the clean product Studio URL, recovered the photo and saved review, required explicit confirmation, and independently read one revision increment and only the reviewed colour change. It exercised the real unavailable encoder response with status still Missing. A separate live check verified owner access, anonymous denial and other-owner denial for private media and recovery, and other-owner denial for embedding status. The analyzer supplied fixed suggestions for the dedicated fictional product. |
| Studio interaction | Chromium verified recovery in English, Sinhala and Tamil across 375, 768, 1,024 and 1,440 px layouts, light, dark and system preferences, and reduced motion. Controlled component tests exercised processing, uncertainty after a lost response, retry and recovery, correction, confirmation, and current and stale vector states. |
| Actual PostgreSQL, controlled vector input | The production repository methods used the restricted role on a fictional product inside a transaction that always rolled back. They verified current recovery and confirmation replay, readback of both 512-D finite unit vectors and exact profile, source image, analysis, hashes and confirmed revision, idempotent pair reuse, Missing/Current/Stale, stale revision rejection and owner isolation. A preinserted text row forced the second row of the paired insert to conflict. PostgreSQL rolled back the visual insert and kept the incomplete pair out of the current view. The outer rollback removed all provisional rows and test vectors. |
| Concurrent operations | A controlled concurrent refresh exercised the worker-slot conflict and a single persist call. Two separate live restricted connections reproduced the owner-lock timeout and a successful embedding status read after release. |
| Genuine inference and production | CUDA v5 did not run. New genuine vectors, genuine workflow screenshots, independent model quality, combined-stack inference performance and production qualification remain open. |

The starting database inventory matched R4. The final comparison covered all 31 relations and verified that every pre-existing row digest remained present. The 14 applied ledger entries and all 56 pre-existing private file path and content hashes matched. The four historical product vector rows matched exactly. The retained additions are two fictional owners and their profile and business rows, one fictional product, two controlled analyses from the first Chromium run and its passing rerun, two image rows and private files, and the new Auth session and audit activity. The rerun reused the same fictional owners, product and image objects. Fixture identities and inventory evidence are recorded in ignored `backend/test-results/r5-studio/`. Local fixture credentials were held in memory. The checked-in change contains no credentials or private product data.

File hashes before and after matched for all 14 migration files, the pinned model bundle and both frozen copies, including both sets of 25 PNG inputs and 25 WebPs, relevance judgments, generator, scorer and retained evaluation output. The 40 wheel archives matched their lock at both checkpoints. The existing asset, worker, default activation and regulatory generation settings retain their baseline values.

## Studio release gate register

The [roadmap checklist](development-roadmap.md#phase-12-release-blocking-ai-product-studio-verification) supplies all 15 release requirements. The [Phase 12 history](phase-12-ai-product-understanding-verification.md#original-studio-release-checks) and [Phase 8 frozen protocol](phase-08-final-verification.md#independent-fictional-technical-holdout) retain their original results and thresholds.

| # | Release gate | Status and evidence | Remaining blocker, action and completion criterion |
| --- | --- | --- | --- |
| 1 | Authenticated browser analysis | **Blocked for genuine inference.** An ordinary local owner submitted the controlled analysis through the real browser and private image route. The R4 model stopped during Torch startup. | On an admitted host, submit an actual photo analysis from an ordinary local owner session and obtain the persisted result for the authorized private image. |
| 2 | Browser renders OpenCLIP suggestions | **Blocked.** R4 emitted no usable candidate output. Phase 13.1 recorded an isolated legacy result with a category error. | Run the candidate successfully and compare the structured browser suggestions, confidence and abstentions against the actual response. |
| 3 | Owner reviews genuine suggestions | **Blocked for genuine inference.** Controlled review covers saved choices, rejection and correction. | Have the owner inspect actual candidate suggestions, document any correction or rejection, and verify the saved decisions. |
| 4 | Explicit catalogue confirmation | **Blocked for the genuine end-to-end flow.** The signed-in browser explicitly confirmed the controlled result and reopened it after losing the response. | Confirm a genuinely inferred and reviewed result as the owner. Verify cancelled or repeated actions produce no additional update. |
| 5 | Authoritative revision update | **Blocked for the genuine end-to-end flow.** A second owner read verified the controlled confirmation increment and preserved unrelated artisan fields. | Read the authoritative revision and intended fields through a second owner request. Compare existing fields, reviewed changes and stale conflicts. |
| 6 | Generate genuine image and text embeddings | **Blocked.** No successful CUDA v5 pair exists. The historical legacy pair replay predates R5. | Establish startup and preprocessing parity, then obtain two finite L2-normalized 512-dimensional model outputs for a current owner confirmation. |
| 7 | Persist both vectors in PostgreSQL | **Blocked for new genuine vectors.** An actual local PostgreSQL transaction verified controlled pair persistence and rollback. Prior genuine rows are historical evidence. | Under the qualified profile, persist exactly one visual and text pair for the fictional product and verify ownership, source hashes, provenance, atomicity and equivalent replay. |
| 8 | Browser shows Current | **Blocked for a new genuine pair.** Controlled tests exercise Current and Outdated states. | Compare the new pair's live browser status with a restricted PostgreSQL read, then show Outdated after an authorized input revision change. |
| 9 | Screenshots of genuine workflow | **Blocked.** Candidate outputs and genuine new vectors are unavailable. | Capture sanitized images of the actual owner analysis, review, confirmation and current pair status on the approved fictional product. |
| 10 | Historical data and private Storage preservation | **Passed for R5 scope.** Every pre-existing database digest and all 56 existing private file hashes matched. The 14 ledger entries matched and the fictional additions were recorded. | Repeat around the genuine run. Require all baseline data and Storage to match and reconcile only the authorized fictional additions. |
| 11 | Reliable OpenCLIP cold startup | **Unresolved.** R4 reproduced the startup timeout. R5 found no materially improved headroom. | On an authorized host meeting the existing floors, run three fresh processes and a warm-cache repeat. Complete imports, inference and cleanup inside the unchanged bounds, including cancellation and combined-stack measurements. |
| 12 | Frozen 25-case evaluation | **Blocked.** Both retained copies passed integrity checks. R5 scored 0/25. | After startup qualification, score all 25 cases with the original data, runner and thresholds. Preserve both frozen copies. |
| 13 | Recognition, abstention, schema and unsupported claims | **Unmeasured.** No candidate results were available to score. | Record category, pattern, colour, visible-attribute precision and recall, correct unknown handling, structured validity and unsupported/forbidden claims on the complete frozen run. |
| 14 | Image-to-image and image-to-text retrieval | **Blocked.** No candidate pair was available for ranking. R5 scored 0/21 retrieval queries. | Run both modalities for all 21 frozen queries against the existing judgments. Compare the measured rankings with the original metadata baseline. |
| 15 | Compare measurements with approved thresholds | **Unmeasured.** Historical and controlled checks cannot supply the candidate's measured rates. | Require category ≥80%, pattern ≥75%, colour macro F1 ≥80%, visible-attribute macro precision/recall ≥85%/70%, correct unknown ≥90%, structured validity ≥95%, unsupported visible/tentative claims ≤5%, zero forbidden factual claims, and Recall@5 ≥0.75 image-to-image and ≥0.65 image-to-text. Verify operating targets and complete representative and native-speaker review before activation. |

The operating targets include hosted analysis p95 ≤15 seconds, warm CPU embedding p95 ≤5 seconds, peak embedding working set ≤2 GiB and mean hosted cost ≤USD 0.02 per successful analysis including attributable retries. Those measures, catalogue-scale retrieval and representative English, Sinhala and Tamil quality remain open. [Original limits and quality gates](phase-08-ai-product-architecture.md#evaluation-and-provisional-gates)

## Issue #26 review and R6 prerequisites

| Acceptance area | R5 disposition |
| --- | --- |
| Existing Studio, contracts and runtime evidence reviewed | Complete for the scoped implementation. The R4 candidate's startup, output compatibility and deployment gates carry forward. |
| Secure lost-ID recovery and explicit owner workflow | Implemented with existing persistence and admission. The signed-in browser, private photo, saved review and explicit confirmation passed with controlled suggestions. Recovery needs no migration. |
| Image/text vector integration and restricted pgvector | The live rollback-only fixture verified the existing production profile and pair write path. Genuine inference, fresh model-vector generation and new persistent model rows remain blocked. |
| Frontend and fallback behavior | Focused Playwright and Vitest passed. The Royal Navy and Lotus Bloom components, EN/SI/TA messages and existing appearance preferences serve the recovered workflow. |
| Evidence, preservation and all release gates | Evaluated above. Production activation and genuinely inferred Studio delivery remain open. |

R6 structured Market verification requires a reviewed, rights-cleared commercial cohort and freshness, units and FX policies. The hybrid portion additionally needs a qualified, current Studio pair and an authorized compatible evidence-vector feed, independent ranking judgments and a verified strict-mode fallback. Track outstanding CUDA and Studio release work under R4/R5 until it satisfies the existing gates. [R6 acceptance criteria](functional-recovery-audit.md#prioritized-recovery-and-acceptance)

Suggested commit message `feat: recover current AI Product Studio analyses`. The changes are unstaged for manual Git operations.

## Changed files

Git reports 21 modified tracked files and one untracked technical report. The index is empty. Three additional edited files under `backend/test-results/r5-studio/` account for the editor's count of 25. Git ignores `browser.py`, `inventory.py` and `pg_pair.py` through the `test-results/` rule. They are local verification helpers. That directory also retains the local fixture manifest, Chromium log and before-and-after snapshots.

- `backend/app/api/routes/product_ai.py`
- `backend/app/api/routes/product_embeddings.py`
- `backend/app/modules/products/analysis.py`
- `backend/app/schemas/product_ai.py`
- `backend/tests/test_product_ai.py`
- `backend/tests/test_product_embeddings.py`
- `backend/tests/test_products.py`
- `docs/api/product-ai-analysis-contract.md`
- `docs/architecture/development-roadmap.md`
- `docs/architecture/functional-recovery-audit.md`
- `docs/architecture/functional-recovery-r5-ai-studio-vectors.md`
- `frontend/src/app/(application)/products/[productId]/studio/page.tsx`
- `frontend/src/app/api/products/[productId]/ai-analyses/route.ts`
- `frontend/src/features/products/studio/product-studio.tsx`
- `frontend/src/features/products/studio/server/studio-api.ts`
- `frontend/src/features/products/studio/studio-client.ts`
- `frontend/src/features/products/studio/studio-contract.ts`
- `frontend/src/features/products/studio/studio-workflow.ts`
- `frontend/src/features/products/studio/use-product-studio.ts`
- `frontend/tests/components/product-studio.test.tsx`
- `frontend/tests/products/studio.spec.ts`
- `frontend/tests/unit/product-studio.test.ts`
