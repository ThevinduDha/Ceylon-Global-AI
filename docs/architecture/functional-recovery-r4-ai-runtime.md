# R4 — AI inference and dependency compatibility recovery

GitHub Issue #24 · December 13, 2026, Asia/Colombo · Conditionally approved for local integration.

The conditional approval covers local integration of the offline qualification tooling. Genuine AI inference qualification and production deployment remain gated. Keep Issue #24 open until its outstanding acceptance criteria are satisfied. Vision is disabled by default. Substantive regulatory generation remains disabled.

The branch `feature/ai-runtime-recovery` started clean at `29d982a`. R4 adds an explicit offline qualification entry point for the reviewed Windows CUDA candidate. One genuine fictional request started the candidate worker and passed host entry admission, then timed out before the Torch import-complete marker. The supervisor reaped the worker and closed its pipes. [Phase 13.2 baseline](phase-13-2-final-ai-security-qualification.md)

## Candidate implementation and security

- The offline harness selects Torch `2.13.0+cu126` with Transformers `5.10.1` on CPython `3.14.11`. It reuses local image normalization, snapshot validation, the 224 px RGB CLIP input, the existing prompt catalogue and deterministic colour extraction. The v5 path uses `CLIPTokenizer` and the projected `pooler_output` from the installed image and text feature methods. Source inspection confirmed where v5 applies both projections. Actual tokenizer and tensor parity require a successful model run. [Image preprocessing and model decisions](phase-08-model-assessment.md) · [Transformers 5.10.1 release metadata](https://pypi.org/pypi/transformers/5.10.1/json)
- The candidate path requires an explicit offline command and seven exact worker package pins. It verifies the local pinned model and uses Windows GPU admission and locking, the existing isolated subprocess, bounded request and response, offline library flags and environment allowlist. The 3,072 MiB child entry floor, 2,048 MiB post-import host floor, 3,072 MiB load VRAM floor and 24-second deadline still apply. The API worker command has no candidate switch, and the standard pair validator rejects candidate-tagged output. Candidate vectors have no route to pgvector. The frozen runner uses the original nominal space identifier for scoring and records the candidate runtime and both preprocessing versions in its new output directory. Score completion and embedding-space compatibility are separate gates. [Worker security and release gates](phase-12-ai-product-understanding-verification.md#security-preservation-and-automated-verification)
- All 40 retained wheel sizes and SHA-256 hashes matched the Phase 13.2 lock. Both candidate interpreters reported CPython 3.14.11 and the expected Torch build, Transformers 5.10.1, Hub 1.5.0, Tokenizers 0.22.2, Safetensors 0.8.0, NumPy 2.3.5 and Pillow 13.0.0. All six CLIP artifacts matched the checked-in sizes and SHA-256 hashes at model revision `1a25a446712ba5ee05982a381eed697ef9b435cf`. [Wheel and model provenance](phase-13-2-final-ai-security-qualification.md#dependency-security-and-candidate)
- Torch 2.13.0 addresses the reviewed JIT advisory. The exported-program advisory has no verified fixed version in the cited record. The bounded worker uses eager execution, verified local Safetensors, local-only loads and remote code disabled. Keep arbitrary checkpoints and exported-program loading outside the approved data path. Recheck the complete dependency closure and target isolation and egress before approving deployment. Offline library flags guide library behavior. An infrastructure-level egress control requires verification on the selected host. [Torch JIT advisory](https://github.com/advisories/GHSA-rrmf-rvhw-rf47) · [Exported-program advisory](https://osv.dev/vulnerability/PYSEC-2026-139)

## Genuine execution and diagnosis

| Stage | Observation |
| --- | --- |
| Host and input | RTX 3050 Ti Laptop GPU, driver 560.94, 4,096 MiB total VRAM. Before dispatch, 3,968 MiB host RAM and 3,965 MiB VRAM were free. The harness normalized the existing fictional scarf and submitted the prepared input to a new isolated worker. Filesystem cache state was unmeasured. |
| Admission | Child received the input at 1 ms, measured 3,954 MiB free host RAM and passed host admission at 3 ms. |
| Timeout and cleanup | Parent deadline at 24.001 s, process exit at 24.010 s, stdout closed at 24.015 s and cleanup finished at 24.017 s. The API-side adapter reported `ANALYSIS_TIMEOUT`. The trace ended between host admission and the completed Torch import marker. The stage evidence leaves the exact native call and the effects of disk activity or caching unresolved for this attempt. |
| Predictions and vectors | The worker emitted no structured analysis or vector results. Transformers loading, CUDA admission and initialization, model load, encoding, peak ML usage and post-run VRAM recovery could not be measured on this attempt. Further inference on this host stopped at the first timeout. |

Earlier results explain the two independent failure modes. Phase 13.2 CUDA preflight saw 1,584 MiB free host RAM, then 1,078–1,492 MiB in later readings, and stopped before starting inference. Earlier combined application and Chromium startup left 2,391 MiB, below the child entry floor. When earlier workers did enter, sampling placed a slow Torch import in the Windows DLL loader. Python startup accounted for about 0.11 s and one native NumPy import took 1.75 s. Another historical preflight reached Torch import completion at 19.484 s while the remaining Transformers imports exceeded that diagnostic probe’s 45-second cap. These observations locate a startup cost. They leave paging, disk contention and scanner activity unresolved as causal explanations. [Phase 12 diagnosis](phase-12-ai-product-understanding-verification.md#what-controlled-the-startup-time) · [Combined-stack preflight](phase-12-ai-product-understanding-verification.md#combined-stack-import-preflight) · [Phase 13.2 observations](phase-13-2-final-ai-security-qualification.md#local-resources-and-startup)

The older Torch 2.10.0 CUDA runtime completed an isolated scarf request in 22.375 s, including 18.134 s for imports, 0.448 s for model and tokenizer setup after load admission and 0.550 s for transfer. It misclassified the scarf as `textile_fabric`, tentatively proposed blue and yellow and abstained on pattern with `insufficient_evidence`. The earlier fictional bag pair completed in 19.976 s, with about 1,299 MiB peak host working set and 588 MiB peak allocated VRAM. Its visual and text values reproduced the retained vectors within approximately `1.44e-8` and `4.72e-9` maximum absolute differences. Those observations establish a historical baseline for native inference and cleanup. The newer candidate has yet to demonstrate those behaviors. [Phase 13.1 timings and retained pair](phase-13-1-critical-functionality-recovery.md#ai-startup-and-application-workflow)

## Runtime alternatives

| Option | Compatibility, performance and resources | Cost, integration and disposition |
| --- | --- | --- |
| Existing Windows CUDA worker and older pins | Exact verified model and retained vector baseline. Historical isolated inference succeeded, with variable import time and known misclassification. The laptop also missed the combined-stack host floor. Torch 2.10.0 falls in the reviewed JIT advisory’s affected range. | Existing local host, $0 incremental. Useful historical comparison for the demo. Dependency risk, startup variance and open quality gates preclude production selection. [Historical results](phase-13-1-critical-functionality-recovery.md#ai-startup-and-application-workflow) |
| Existing Windows Torch 2.13 candidates | CUDA can reuse the exact verified model and v5 adapter. This attempt met hardware entry checks and timed out. Compatibility, peaks and encoding time are open. The CPU candidate reproduced both E5 retrieval splits with about 751 MiB peak and 20–42 s startup. CPU E5 is a text-retrieval model, and CPU CLIP performance and parity are separate evaluations. | $0 incremental with retained environments. Reuse the CUDA candidate for the next supported offline test on a suitable host. Keep the independent historical Sinhala, Tamil and overall MRR retrieval gaps open. [CUDA and CPU evidence](phase-13-2-final-ai-security-qualification.md#multilingual-retrieval) |
| Optimized PyTorch CPU CLIP | Start with the existing CPU candidate, reviewed Safetensors and exact FP32 preprocessing and tokenize/encode behavior. Measure controlled thread counts, peak host memory, startup, warm pair p95 and vector parity before any quantization. No VRAM required. CPU memory and deadline feasibility are unmeasured. | $0 incremental on owned hardware. An alternate worker needs reviewed CPU admission, isolation, cancellation and exact-pair validation. CPU CLIP is a fallback benchmark after a CUDA host measurement. Demo and release suitability depend on latency and parity. |
| ONNX Runtime CPU or CUDA | No reviewed ONNX graph exists. An export must preserve both projections, tokenizer and image transforms, normalization and aggregation, then pass score and vector checks. CPU needs no VRAM. CUDA provider builds require matching driver, CUDA and cuDNN. Current default GPU builds use CUDA 13 and published CUDA 12.8 builds have separate requirements. Latency and resource gains remain unmeasured. | Local runtime can be tested without rental after approval of export tooling and artifacts. Review licenses, hashes, operator/fallback behavior and graph loading. CPU quantization needs a separate parity check. Higher integration cost than the existing CUDA path. [ONNX Runtime CUDA matrix](https://onnxruntime.ai/docs/execution-providers/CUDA-ExecutionProvider) · [NVIDIA release notes](https://docs.nvidia.com/cuda/cuda-toolkit-release-notes/) |
| Higher-memory Windows or Linux host | Prefer a Windows x64 host with 32 GB RAM available as installed capacity, passing free-memory checks under load, and a reviewed CUDA 12.6-compatible driver. It can reuse this worker and its pinned artifacts. Linux requires exact-platform wheels, a port of host admission and the cross-process GPU lock, and requalification of isolation, cancellation, cleanup, parity and latency. Linux performance is unmeasured. | $0 incremental on authorized existing hardware. Windows gives the most direct competition qualification and least integration work. Linux may suit production after qualifying the runtime and deployment boundaries. [Phase 13.2 host handoff](phase-13-2-final-ai-security-qualification.md#practical-paths-to-complete-cuda-qualification) |
| Free cloud GPU | Colab GPU assignment, availability, quotas and lifetime vary. The Linux image needs compatible exact dependencies and a port to qualify the same worker. Memory, cold starts, throughput and embedding parity need measurement. | $0 where eligible. Requires approval for account and terms review, model and fixture rights, transfer and privacy. Test material must be authorized and fictional. Suitable for offline experiments if approved. Unpredictable sessions are unsuitable for the live demo or serving production. [Colab usage and limits](https://research.google.com/colaboratory/faq.html) |
| Affordable hosted GPU | Runpod or Modal can provide larger GPU memory. Exact versions, pinned artifacts, resource admission, warm/scale-to-zero startup, p95, vector parity, security, private networking and cleanup require a Linux qualification. | Indicative USD compute estimates for 10 billed hours were about $2.70 for a Runpod A5000 Pod, $7.50 for a Flex 24 GB-class worker, or $8.53 for Modal L4 with one physical core and 8 GiB. Storage, idle, startup, retries and egress can add cost. Requires provider, budget, region, privacy and deployment approval. Keep hosted inference out of the competition critical path. [Runpod Pod prices](https://www.runpod.io/pricing) · [Runpod serverless pricing](https://docs.runpod.io/serverless/pricing) · [Modal pricing](https://modal.com/pricing) |

## Frozen evaluation and authenticated integration

| Gate | R4 status |
| --- | --- |
| Frozen artifacts | Both retained copies matched manifest SHA-256 `0ae573ee1185ce41f4c2e2748e16a35fdd56d86ea89f41e8d410cf3128b91e1f`, the 25 PNG and 25 WebP hashes per copy, relevance judgments, generator and runner. The candidate runner checks the manifest and runner before executing. |
| Candidate analysis, 0/25 | Frozen execution was withheld after the scarf timeout. Category ≥80%, pattern ≥75%, colour macro F1 ≥80%, visible-attribute macro precision/recall ≥85%/70%, correct unknown handling ≥90%, zero forbidden factual claims, unsupported visible claims ≤5% and schema validity ≥95% are all unmeasured for the candidate. |
| Candidate retrieval, 0/21 pairs | Image-to-image Recall@5 ≥0.75 and image-to-text Recall@5 ≥0.65 are unmeasured. Compare both with the frozen category and colour baseline. The technical inputs are fictional. Representative, authorized artisan photos and native review are separate release evidence. |
| Runtime | One genuine timeout and cleanup were observed. Successful latency, peak inference RAM and VRAM, post-run recovery and cancellation under combined-stack load are open. Original targets also include hosted end-to-end p95 ≤15 s, warm CPU embedding p95 ≤5 s, peak embedding working set ≤2 GiB and mean hosted cost ≤$0.02 per successful analysis including attributable retries. |
| Authenticated Studio and pgvector | The genuine browser workflow was withheld at the runtime gate. New suggestions, human review, confirmation, authoritative revision, fresh pair persistence and current UI state remain open. Existing embeddings matched the preservation baseline. Controlled regressions cover image ownership, stale revisions, worker cancellation and timeout handling. Genuine ownership, cancellation, resource rejection and failure recovery under the combined stack still need signed-in verification. |

The frozen policy and representative validation targets remain in force. [Original model gates](phase-08-ai-product-architecture.md#evaluation-and-provisional-gates) · [Frozen protocol](phase-08-final-verification.md#independent-fictional-technical-holdout) · [Studio release checks](development-roadmap.md#phase-12-release-blocking-ai-product-studio-verification)

## Reproduce on an approved host

1. Use a Windows x64 CUDA host with sufficient headroom, preferably 32 GB installed RAM. Use the existing verified CPython 3.14.11 API and separate candidate environments, exact wheel lock, pinned model and frozen copies. Recheck wheel/model digests, dependency advisories and `pip check`. Confirm at least 4 GiB available for offline qualification and plan for 4–5 GiB before opening the full stack so the worker’s fixed floors can still hold. Run each mode serially and stop at the first resource rejection or timeout. Record the stage and separately diagnose changes before retrying. [Existing artifact and environment runbook](phase-13-2-final-ai-security-qualification.md#reproduce-on-an-approved-host)

   From `backend/` in PowerShell, run the following. For an authorized artifact location different from the project defaults, pass `--python` and `--model-dir` to each invocation. The harness runs without API or DB access.

   ```powershell
   $r4Python = '.\.venv314\Scripts\python.exe'
   & $r4Python -B -m scripts.qualify_clip_candidate analysis
   if ($LASTEXITCODE -ne 0) { throw 'Candidate analysis failed' }
   & $r4Python -B -m scripts.qualify_clip_candidate pair
   if ($LASTEXITCODE -ne 0) { throw 'Candidate pair failed' }
   ```

2. Require finite 512-dimensional unit vectors, valid structured analysis, and three independent fresh-process starts plus a repeat with a warm filesystem cache. Capture cache conditions, host/VRAM available before and after, stage and total latency, p50/p95, peak usage and cleanup. Review category, pattern, colour, confidence and abstention for the scarf. Determine the admissible tolerance before scoring, compare both vectors for the retained fictional bag against the stored baseline, and measure ranking compatibility in both retrieval modes. Resolve the runtime provenance before activating writes. Any incompatible output requires an approved versioned profile and storage decision. [Retained pair evidence](phase-13-1-critical-functionality-recovery.md#ai-startup-and-application-workflow)

   On the authorized local Supabase stack, use the retained Phase 13.1 read-only helper with the R4 adapter in place of its legacy runtime. Review the retained helper and verify it targets the authorized fictional fixture and local project before running. The helper checks the exact prepared image and canonical description and prints only norms, cosine and maximum differences. Run the following from `backend/` in PowerShell.

   ```powershell
   @'
   import asyncio
   import logging
   import os
   import runpy
   from scripts.qualify_clip_candidate import CANDIDATE, QualificationVision, resources

   host_mib, gpu_mib = resources()
   if host_mib < 4096 or gpu_mib < 3072:
       raise SystemExit("Offline qualification headroom is below the planned minimum.")
   os.environ["DOCKER_HOST"] = "npipe:////./pipe/docker_engine"
   os.environ.pop("DOCKER_CONTEXT", None)
   logging.basicConfig(level=logging.WARNING)
   logging.getLogger("app.vision.timing").setLevel(logging.DEBUG)
   check = runpy.run_path("test-results/phase-13-1/pair_readback.py")["confirmed_pair"]
   check.__globals__["configured_runtime"] = lambda settings: QualificationVision(
       CANDIDATE.resolve(strict=True), settings.local_vision_model_dir
   )
   with asyncio.Runner(loop_factory=asyncio.SelectorEventLoop) as runner:
       raise SystemExit(runner.run(check()))
   '@ | & $r4Python -B -
   if ($LASTEXITCODE -ne 0) { throw 'Retained pair comparison failed' }
   ```

3. After isolated qualification, run `& $r4Python -B -m scripts.qualify_clip_candidate frozen` from `backend/`. A fresh ignored `research/local/r4-candidate-holdout-*` directory receives the candidate provenance, sanitized timing, metrics and any completed vectors. The unchanged scorer stops on the first failure. Require 25/25 valid analyses and 21/21 valid pairs and compare the report with every original quality gate. Record runtime measurements and use a separately approved representative artisan and locale evaluation before a release claim.
4. Request separate approval for a local application path and signed-in fictional fixture only after runtime and vector provenance are reviewed. Capture the read-only inventory around that trial and measure headroom with one frontend, one backend and one browser. Use ordinary local sign-in and two fictional owners. Exercise authorized image selection, actual suggestions and review, revision and one authorized vector pair with current/stale status. Verify cancellation, low-resource rejection, bounded recovery, retries without duplicate writes and cross-owner denial. Use manual sign-in on the local page if required and enter credentials only there. Preserve existing products, portfolios and vectors. Hosted access, spending, cloud trials, a new runtime port and production activation each require approval. [Studio API and persistence contract](../api/product-ai-analysis-contract.md)

## Verification, preservation and Issue #24

- The focused checks covered 122 distinct cases across the hybrid and local vision workers, preprocessing, Studio and embeddings. Ruff lint and format checks, API and candidate `pip check` and Git whitespace passed. Pytest reported the existing Starlette TestClient/httpx deprecation warning. R4 leaves the frontend and its API contract unchanged, and reuses the R2 TypeScript, ESLint and Windows production-build evidence. [R2 verification](functional-recovery-r2-core-integration.md)
- Local before-and-after row digests matched for 31 relations, including Auth, product, AI, commercial evidence and Storage metadata. All 14 migration ledger entries and all 56 Storage file name/content hashes matched. There were zero added, removed or changed rows or files in those inventories. Existing environments, weights and fixtures were reused, and the pinned artifacts and both frozen copies were reverified. The snapshots are confined to the ignored `backend/test-results/r4-ai-runtime/` directory. No credentials or sensitive values are part of this change.

| Issue #24 requirement | Status |
| --- | --- |
| Review current evidence, alternatives, compatibility and dependency security | Completed for the scoped candidate decision. Target-host security and egress verification remain open. |
| Complete genuine CLIP inference | Offline adapter implemented and controlled contract checks passed. One genuine startup timed out before completed Torch import. Successful inference and cleanup after successful encoding remain open. |
| Verify candidate predictions | Category, pattern, colour, confidence, abstention and structured output from a completed candidate run remain unverified. |
| Establish embedding compatibility and parity | Offline paired path and validation implemented. Genuine candidate vectors, similarity and parity with the existing space are pending. |
| Complete frozen evaluation | Integrity verified. All candidate scoring and representative validation remain pending. |
| Verify the authenticated AI Product Studio workflow | Genuine sign-in, suggestions, review, confirmation and authoritative revision verification remain gated on runtime, quality and provenance. |
| Verify new pgvector persistence | A new image/text pair, its stored provenance and revision, and current/stale status in the frontend remain unverified. |
| Preserve existing functionality, data and qualification evidence | Scoped backend regressions, file integrity and local before/after comparisons passed. |
| Qualify the production AI runtime | Production AI runtime qualification and deployment approval remain open. Keep vision disabled by default and substantive regulatory generation disabled. R5 remains pending. |

For the competition, use verified catalogue, portfolio and scoped Market or readiness workflows with their existing availability labels. Demonstrate Studio review only with clearly labeled controlled examples or the recorded historical fictional run and its observed classification error. A live Studio segment depends on reproducible candidate startup, quality, honest review and signed-in persistence on the approved host.

## Changed files

- `backend/app/modules/products/hybrid_vision.py`
- `backend/scripts/local_clip_worker.py`
- `backend/scripts/product_clip_protocol.py`
- `backend/scripts/qualify_clip_candidate.py`
- `backend/tests/test_hybrid_vision.py`
- `docs/architecture/development-roadmap.md`
- `docs/architecture/functional-recovery-audit.md`
- `docs/architecture/functional-recovery-r4-ai-runtime.md`
