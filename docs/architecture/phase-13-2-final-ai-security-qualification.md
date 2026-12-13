# Phase 13.2 final AI and security qualification

Work started on the clean `feature/final-ai-security-qualification` branch at `1f76cce`, the merge of PR #14. The qualified FastAPI runtime is CPython 3.14.11 with Pillow 13.0.0. Phase 13.1 supplies the genuine public portfolio approval, anonymous image delivery and withdrawal evidence, the successful CI runs, and the earlier isolated inference timings. [Phase 13.1 recovery results](phase-13-1-critical-functionality-recovery.md)

**Conditionally closed with project-owner approval on December 13, 2026.** Closure covers the isolated dependency installations, E5 artifact hardening, genuine CPU compatibility regression and verified preservation. The candidate CUDA workflow and release gates carry forward to deployment qualification. The operator's final Windows sample reported 15.71 GB total RAM, about 1.22 GB available and no reported dedicated GPU memory usage. Those are operator-reported readings. The recorded worker samples already establish insufficient host RAM, so no further inference attempt ran for closure.

| Qualification area | Disposition |
| --- | --- |
| AI dependency remediation | Partial. Both approved environments passed the wheel integrity and installed dependency checks. The CPU candidate passed genuine E5 regression. CUDA execution remains gated on RAM. |
| Host resource qualification | Partial. Measured each startup stage. The Phase 13.2 Chromium stack had 2,116 MiB free against the 3,072 MiB worker entry floor. |
| CLIP worker startup | Blocked for the candidate. The post-install resource check found 1,584 MiB host RAM before dispatch. The prior-runtime Phase 13.1 results remain available. |
| Authenticated Studio and confirmation | Blocked. Combined-stack execution with a qualified worker remains pending. |
| Multimodal persistence | Partial. Retained genuine pgvector pairs, their provenance, and owner scope were verified in Phase 13.1. New signed-in confirmation, vector writes, idempotent replay and a new stale transition are pending. |
| Frozen CLIP evaluation | Blocked. Both historical copies passed byte integrity. Scoring awaits safe and reliable candidate execution. |
| Multilingual retrieval | Failed quality gate. Both bounded live regression splits completed. Sinhala, Tamil and overall historical MRR missed the release targets. |
| Application security | Partial. Focused authorization and worker tests passed, and the E5 loader rejects unreviewed artifacts. Release checks for the candidate dependencies, hosted isolation and genuine signed-in Studio remain open. |

## Dependency security and candidate

| Environment | Observed runtime |
| --- | --- |
| FastAPI | CPython 3.14.11, Pillow 13.0.0. No Torch, Transformers, NumPy or Safetensors in the qualified API environment. |
| Local CLIP worker | CPython 3.14.11, Pillow 13.0.0, official PyTorch Windows Torch 2.10.0+cu126 wheel, Transformers 4.57.6, Hub 0.36.2, Tokenizers 0.22.2, Safetensors 0.7.0 and NumPy 2.3.5. Phase 12.7C independently verified the original wheel hash. |
| Existing E5 research CLI | CPython 3.10.6, Torch 2.10.0+cpu, Transformers 4.57.6, Hub 0.36.2, Tokenizers 0.22.2, Safetensors 0.7.0 and NumPy 2.2.6. A separate runtime from the API and CUDA worker. |

| Finding | Applicability and disposition |
| --- | --- |
| Torch JIT, CVE-2025-3000 | The advisory's affected range includes Torch 2.10.0 and extends through 2.12.1. Torch 2.13.0 is the documented fixed release. CLIP and E5 run eager tensor operations against fixed local Safetensors weights. The worker entry points accept bounded prepared image data or text. [GitHub advisory](https://github.com/advisories/GHSA-rrmf-rvhw-rf47) |
| Torch exported-program loading, CVE-2026-4538 | OSV identifies Torch 2.10.0 as last affected and gives no fixed release. The cited upstream change was closed unmerged. Missing advisory entries in a later release are insufficient evidence of a fix. CLIP and E5 keep exported-program and arbitrary checkpoint loading outside their allowed inputs. A future model or compilation path needs a new applicability review. [OSV](https://osv.dev/vulnerability/PYSEC-2026-139) · [Upstream disposition](https://github.com/pytorch/pytorch/pull/176791) |
| Torch checkpoint deserialization | The earlier maintainer advisory covers versions through 2.9.1 and identifies 2.10.0 as patched. A later file-read advisory affects 2.14.0 and 2.14.1 and identifies 2.15.0 as patched. The proposed 2.13.0 is outside those affected ranges. Both model-loading paths use reviewed Safetensors bundles with remote code disabled. [Earlier advisory](https://github.com/pytorch/pytorch/security/advisories/GHSA-63cw-57p8-fm3p) · [Later advisory](https://github.com/pytorch/pytorch/security/advisories/GHSA-v32g-mr63-3j83) |
| Transformers 4.57.6 | PyPI reports six distinct recorded issues. The affected paths cover X-CLIP conversion through 5.0.0rc0, Trainer before 5.0.0rc3, attention configuration before 5.3.0, LightGlue before 5.5.0, custom generation through 5.8.1 from 4.49.0, and template saving before 5.10.0. CLIP uses the pinned model and tokenizer with explicit SDPA. E5 uses the pinned XLM-R model and tokenizer with remote code disabled. Both active artifact bundles now verify configuration and tokenizer bytes before model loading. Training, checkpoint conversion, LightGlue, arbitrary model configuration, template writes and substantive generation remain outside these paths. [X-CLIP](https://osv.dev/vulnerability/PYSEC-2025-217) · [Trainer](https://github.com/advisories/GHSA-69w3-r845-3855) · [Attention configuration](https://github.com/advisories/GHSA-29pf-2h5f-8g72) · [LightGlue](https://github.com/advisories/GHSA-fgcw-684q-jj6r) · [Generation](https://github.com/advisories/GHSA-x9r9-c232-4q39) · [Templates](https://github.com/advisories/GHSA-xrqw-3rrv-vx5w) |

The reviewed candidate is Torch 2.13.0+cu126 for CLIP and 2.13.0+cpu for E5, with Transformers 5.10.1, Hub 1.5.0, Tokenizers 0.22.2, Safetensors 0.8.0, NumPy 2.3.5 and Pillow 13.0.0. Transformers 5.10.0 is yanked. PyPI reports zero active advisories for 5.10.1, an eligible non-yanked version beyond the ranges above. Review each resolved dependency before installation. Python 3.14 has compatible Windows x64 wheels for the proposed packages. More recent Torch GPU versions need a separate CUDA and driver review. [PyPI Transformers metadata](https://pypi.org/pypi/transformers/5.10.1/json) · [PyTorch Windows and CUDA releases](https://pytorch.org/get-started/previous-versions/)

| Official Windows CPython 3.14 wheel | Download size | SHA-256 |
| --- | ---: | --- |
| Torch 2.13.0+cu126 | 2,614,891,758 bytes | `136a8383b152dadc73d8944af9a796a76ff2038d59de666660d419a381b68078` |
| Torch 2.13.0+cpu | 123,860,488 bytes | `e2e5134decf00e218da62318f3dc5df156231d367871918e91eba95ab0ad43ab` |
| Transformers 5.10.1 | 11,003,770 bytes | `ccb919ea1b77338b44d0d45d23f7472081906b1bb6ed8e5f5cf4d692d1da03d4` |
| Tokenizers 0.22.2 | 2,747,786 bytes | `c9ea31edff2968b44a88f97d784c2f16dc0729b8b143ed004699ebca91f05c48` |

The shared ML wheel closure is about 55 MB including Transformers and Tokenizers. The proposed Torch wheels and shared closure total about 2.79 GB before cache reuse and any baseline API dependencies needed in the isolated E5 verifier. The official NVIDIA toolkit table lists the installed Windows driver 560.94 for CUDA 12.6 Update 1 and Update 2. This establishes a driver-level candidate match. The new wheel still needs device, operator and output validation on the RTX 3050 Ti. Use side-by-side ignored environments and verify wheel hashes. Rollback selects the existing interpreters. [CUDA wheel catalog](https://download.pytorch.org/whl/cu126/torch/) · [CPU wheel catalog](https://download.pytorch.org/whl/cpu/torch/) · [NVIDIA CUDA 12.6 release notes](https://docs.nvidia.com/cuda/archive/12.6.3/cuda-toolkit-release-notes/index.html)

After operator approval, the installer selected 38 shared wheels from official PyPI release metadata and the two Torch wheels from PyTorch’s CPU and CUDA 12.6 catalogs. The exact lock totals 2,793,721,719 bytes and records each archive URL, size and SHA-256. PyPI reported no active findings for the 38 locked versions. Hash and byte-count verification passed for all 40 wheel files before installation. The two environments are isolated under ignored test results. The original API and inference environments remain available.

Both newly installed environments reported CPython 3.14.11 and passed `pip check`. Installed versions matched the reviewed Torch variants and the shared Transformers, Hub, Tokenizers, Safetensors, NumPy and Pillow pins. Installation used the verified wheel set offline. The CUDA wheel is installed and its package provenance is verified. Device initialization, pinned CLIP loading and runtime parity remain unverified.

Transformers 5.10.1 removes the old CLIP fast-tokenizer class name from the inspected worker-facing interface. Its image and text feature methods return model outputs with the projected embedding in `pooler_output`. The tracked worker expects tensors directly. Candidate compatibility requires a narrow adapter change and tests for closed-code suggestions, 512-dimensional paired features and parity against existing rows. The existing product embedding profile records exact model and runtime provenance. A candidate keeps writes disabled until its profile compatibility and attribution are qualified. E5 keeps its pinned 384-dimensional model, mean pooling, L2 normalization, prefixes and corpus. The CPU candidate verified actual model loading, tokenization and retrieval ranking compatibility. [Transformers v5 migration guide](https://github.com/huggingface/transformers/blob/v5.10.1/MIGRATION_GUIDE_V5.md)

The E5 loader now checks exact filenames, sizes and SHA-256 for the three metadata files and the existing weights in the pinned E5-small snapshot. The retrieved configuration and tokenizer configuration matched the upstream Git blob IDs and local bytes. The tokenizer and weights matched the upstream LFS hashes. The cache and installed packages remain local trust boundaries. Loading with local-only settings and remote code disabled reduces the reviewed surface. Those settings do not create operating-system isolation. [Pinned E5 revision](https://huggingface.co/intfloat/multilingual-e5-small/tree/614241f622f53c4eeff9890bdc4f31cfecc418b3)

## Local resources and startup

The host has an i5-12500H, 16 GB RAM, and RTX 3050 Ti with 4,096 MiB VRAM. The first free-memory sample was 2,877 MiB on the host and 3,965 MiB on the GPU. Docker reported about 394 MiB of container memory across the six required services. PostgreSQL accounted for 103.9 MiB, Auth 14.1 MiB, Kong 123.4 MiB, PostgREST 33.6 MiB, Storage 89.5 MiB and Mailpit 29.4 MiB. Windows sampled 851 MiB for WSL, 211 MiB summed for Docker Desktop and 126 MiB for its backend. Chrome's 23 processes summed to 3,641 MiB, VS Code's 15 processes to 1,621 MiB and Edge's seven processes to 396 MiB. Working-set sums can count shared pages, and the Windows WSL figure includes Linux memory. Keep the Supabase stack available and run the CPU and GPU lanes serially.

The production frontend enforces its hosted Auth boundary. Loopback admission requires development mode in the proxy, account and Supabase configuration, so the existing production build cannot replace the development server for this signed-in test. Use a single minimal Chromium process tree, one backend and one frontend, and avoid parallel test or evaluation work during inference. The Phase 13.1 Studio-enabled app sampled 3,242 MiB available before app launch, 2,678 MiB after FastAPI and Next.js started, and 2,391 MiB with Chromium open. The existing worker requires 3,072 MiB host RAM at entry and at least 2,048 MiB host and 3,072 MiB VRAM at model load.

| Phase 13.2 sequential startup stage | Available host RAM | Decrease from prior sample |
| --- | ---: | ---: |
| Existing Supabase services and development tools | 2,937 MiB | — |
| Added the qualified FastAPI process | 2,771 MiB | 166 MiB |
| Added Next.js development server and warmed the login route | 2,462 MiB | 309 MiB |
| Opened the login page in one headless Chromium instance | 2,116 MiB | 346 MiB |
| Shut down the three verification processes | 2,778 MiB | — |

These are system-wide free-memory samples. They capture startup headroom with the user's other applications open and no AI worker running. The browser sample was 956 MiB below the entry floor. The observed 821 MiB cumulative decrease supports starting with at least 4 GiB available and measuring again at the signed-in Studio page. The run sent no owner authentication or inference request.

After the CUDA installation, the isolated probe measured 1,584 MiB available host RAM and stopped before spawning a worker. The GPU reported 3,965 MiB free and driver 560.94. Since host RAM was 1,488 MiB below the existing admission floor before any added browser workload, the combined workflow and frozen evaluation remained gated. The isolated v5 adapter source parsed successfully. The tracked worker and embedding profile retain their prior runtime settings pending successful candidate parity and provenance qualification.

The Phase 13.1 scarf worker reached Torch import completion at 8.424 seconds, all imports at 18.134 seconds, model initialization 0.448 seconds after load admission, encoding at 20.893 seconds and teardown at 22.330 seconds. Paired encoding used a separate worker process and finished in 19.976 seconds, with 1,299 MiB peak host working set and 588 MiB peak GPU allocation. Neither run established a genuinely cold filesystem cache. Those timings identify import overhead ahead of model initialization. Retain per-request workers, the existing 24-second deadline, resource gates and cancellation cleanup while qualifying the candidate. [Stage traces and timings](phase-13-1-critical-functionality-recovery.md#ai-startup-and-application-workflow)

## Workflow and evaluation evidence

The signed-in Studio result, explicit review, catalogue revision update and new persisted pair remain pending. The known isolated scarf result misclassified the accessory as `textile_fabric`, suggested blue and yellow, and abstained on pattern. The earlier bag replay matched genuine stored vectors within `1.5e-8` per component. Neither isolated probe establishes the browser path. The live market route checks owner embedding state for strict hybrid matching. That route and the local corpus still lack compatible market vectors for live cosine ranking. Continue to distinguish fictional demonstration data from authorized observed evidence.

The two retained CLIP holdout copies share manifest SHA-256 `0ae573ee1185ce41f4c2e2748e16a35fdd56d86ea89f41e8d410cf3128b91e1f`. Both copies matched all 25 source PNG and 25 normalized WebP hashes, the relevance judgments, runner and generator. The six OpenCLIP artifacts at revision `1a25a446712ba5ee05982a381eed697ef9b435cf` matched. Phase 13.2 scoring has completed 0/25 analyses and 0/21 pairs. Recognition, colour, abstention, unsupported attributes, retrieval and candidate runtime metrics remain unmeasured. The fixture set is fictional and separate from representative image validation. [Frozen protocol](phase-08-final-verification.md)

## Multilingual retrieval

The existing CPU E5 evaluator completed 24 development and 24 historical regression queries serially through the restricted PostgreSQL reader over 122 authorized parent chunks. Each split has six answerable queries per language plus six outside the corpus. The controlled baseline used the existing Python 3.10 CPU environment and the strengthened artifact check. The candidate CPython 3.14.11 environment subsequently completed both splits with the pinned E5 model. Its evaluator reused the qualified API support packages for database access and loaded ML dependencies from the CPU candidate. The judgments retain SHA-256 `4198a12e7c9fe71eb6a3f6dfaa40d649ebbd7d08c2ff38f7c753a8d218f309c7`. The strengthened evaluator implementation has digest `e5dd41bfaa4d4835a818ab1961a042f26015a3251a4530c08c4f817803af907d`.

| Language | Development hybrid Recall@5 / MRR@5 | Historical hybrid Recall@5 / MRR@5 | Historical E5-only Recall@5 / MRR@5 |
| --- | --- | --- | --- |
| English | 6/6 / 0.917 | 6/6 / 0.889 | 5/6 / 0.833 |
| Sinhala | 6/6 / 0.708 | 3/6 / 0.417 | 3/6 / 0.417 |
| Tamil | 6/6 / 0.700 | 2/6 / 0.333 | 2/6 / 0.333 |
| Overall | 18/18 / 0.775 | 11/18 / 0.546 | 10/18 / 0.528 |

The live historical hit counts match Phase 10. Against the 80% Recall@5 per-language target, Sinhala and Tamil remain below threshold. Overall historical hybrid MRR@5 was below 0.65. Development cases and retained historical regression both remain separate from independent natural-language and native-speaker evaluation. The CPU worker started in 44.40 seconds for development and 12.46 seconds for the historical split, with peak working sets of 625.9 and 624.8 MiB. Warm end-to-end p50/p95 was 117.73/165.05 ms and 110.10/149.00 ms, respectively. Cache temperature and host conditions were uncontrolled, so these are measured baselines for the candidate comparison. The two EUR-Lex editions retain internal evidence rights, and substantive generation stays disabled. [Phase 10 evidence](phase-10-retrieval-verification.md#historical-held-out-regression) · [Evidence rights](phase-12-rag-generation-refinement.md#rights-and-grounding)

The candidate matched Recall@1, Recall@3, Recall@5, and MRR@5 on both splits for each language and overall across all four retrieval variants. Candidate startup was 41.52 and 20.20 seconds, peak working set was 750.7 and 750.6 MiB, and warm p50/p95 was 119.14/156.81 and 116.70/134.17 ms. The candidate passed compatibility with the retained corpus and vectors. Its memory increase was about 125 MiB in these runs. File cache conditions and concurrent download activity prevent a controlled startup performance comparison.

## Security, regressions and preservation

- Existing authentication and live ordinary-session admission precede owner-scoped DB access. Product and image association, private Storage, bounded bodies and worker output, revision consistency, explicit human confirmation, separate database roles, model pins, deadlines, cancellation, cleanup, and sanitized errors remain in place. The portfolio security evidence carries forward from Phase 13.1.
- The final focused run passed 279 backend tests, including the new case for metadata tampering and unexpected files. The two affected retrieval suites also passed all 85 tests. Ruff lint and format, Git whitespace checks and the API and existing CUDA environment dependency checks passed. Pytest reported the existing Starlette TestClient deprecation warning.
- The final read-only closure inventory matched all 4,215 row digests across 31 PostgreSQL relations, 14 applied migration versions and 56 exact Storage file digests. The starting inventory also matched the closing Phase 13.1 checkpoint. Both frozen CLIP copies and all six pinned CLIP artifacts were verified again after both installations. Migration SQL, the frontend, fixtures, manifests and the previous portfolio screenshots retain their tracked bytes. The resource and E5 runs created zero fictional database or Storage writes.

## Remaining deployment gates

Prove CUDA model and profile compatibility and qualify startup at the existing thresholds. Complete genuine signed-in review and confirmation, new pgvector persistence and replay, stale and ownership checks, and the unchanged holdout. Independent multilingual and representative image checks, market evidence integration, regulatory rights, hosted isolation and deployment require separate evidence. Phase 13.3 remains pending.

### Practical paths to complete CUDA qualification

The follow-up resource check found 1,492 MiB free host RAM and 3,965 MiB free VRAM. After the operator freed memory, Windows reported 1,143 MiB through the worker's memory function and 1,133 MiB through the independent performance counter. Three settled worker readings ranged from 1,078 to 1,088 MiB. The host remained about 1.94 GiB below the entry floor, so this follow-up launched no worker and made zero database or Storage writes.

| Path | Scope and requirements |
| --- | --- |
| Free memory on this machine | Save work and close nonessential browsers or applications. Start with at least 4 GiB free and recheck after opening the signed-in Studio page. Keep one frontend, one backend and a single minimal Chromium instance. Keep the required Supabase services running. Run the two isolated candidate cases serially before starting the application workflow. |
| Use a Windows CUDA host with more headroom | Prefer a 32 GB Windows x64 development host with a compatible CUDA 12.6 driver and at least 3,072 MiB free VRAM at load admission. Verify the same locked wheels and pinned artifacts on that host. Run the signed-in workflow on a separately authorized local stack with fictional data, or use the existing stack on this machine after freeing memory. |
| Run the frozen holdout independently | After isolated candidate analysis and paired encoding pass, run the unchanged serial holdout on a suitable Windows CUDA host using only the pinned model and frozen fictional artifacts. This can finish scoring without the app stack and complements the separate authenticated workflow. |

### Reproduce on an approved host

1. Use a Windows x64 development or separately approved qualification host with CPython 3.14.11 and a CUDA 12.6-compatible NVIDIA driver. The current GPU mutex and worker are Windows-specific. Any Linux or hosted adaptation needs separate security and runtime qualification. Use a fresh checkout of the reviewed source, and prepare the normal qualified API environment in `backend/.venv314` using the backend setup guide. [Backend setup](../../backend/README.md)
2. Copy `wheel-lock.json`, `candidate_clip.py`, and the locked CUDA and shared wheels from `backend/test-results/phase-13-2/`, keeping the same relative paths. Transfer the six verified model files under the existing commit-named OpenCLIP directory and the original `research/local/phase-08-final/` runner, generator and holdout. Retain the second historical copy for integrity comparison. The offline qualification needs no source database, Auth sessions or Storage credentials. Verify the wheel hashes against the exact approved lock and the model and holdout checks against the tracked pins and manifest.
3. From the repository root, use the verified wheels to create the isolated environment. A fresh candidate is required. Keep the normal API interpreter separate.

```powershell
$qual = (Resolve-Path 'backend/test-results/phase-13-2').Path
$apiPython = (Resolve-Path 'backend/.venv314/Scripts/python.exe').Path
$lock = Get-Content -Raw -LiteralPath (Join-Path $qual 'wheel-lock.json') | ConvertFrom-Json
$archivePaths = foreach ($entry in @(,$lock.cu126) + @($lock.shared)) {
    $wheel = Join-Path (Join-Path $qual 'wheels') $entry[0]
    if ((Get-Item -LiteralPath $wheel).Length -ne $entry[2] -or
        (Get-FileHash -LiteralPath $wheel -Algorithm SHA256).Hash.ToLowerInvariant() -ne $entry[3]) {
        throw "Wheel integrity verification failed for $($entry[0])"
    }
    $wheel
}
$candidate = Join-Path $qual 'candidate-cu126'
if (Test-Path -LiteralPath $candidate) { throw 'Choose a fresh candidate workspace' }
& $apiPython -m venv $candidate
if ($LASTEXITCODE -ne 0) { throw 'Candidate environment creation failed' }
$candidatePython = Join-Path $candidate 'Scripts/python.exe'
& $candidatePython -m pip install --no-index --no-deps @archivePaths
if ($LASTEXITCODE -ne 0) { throw 'Candidate installation failed' }
& $candidatePython -m pip check
if ($LASTEXITCODE -ne 0) { throw 'Candidate dependency checks failed' }
```

4. Measure free host RAM and VRAM using the existing probes. Start with at least 4 GiB host RAM available and retain the worker's existing 3,072 MiB host entry floor, 2,048 MiB post-import host floor, 3,072 MiB GPU load floor and 24-second deadline. Run the two offline commands serially. Save sanitized stage diagnostics and compare proposals, execution, and cleanup with Phase 13.1 evidence. Both vectors must be finite, have 512 dimensions, and pass unit normalization. Startup timing should distinguish a new process from filesystem cache state. The offline modes use the checked-in fictional scarf generator and open no database connection. Their preparation was verified during closure. CUDA execution remains unverified.

```powershell
& $apiPython (Join-Path $qual 'candidate_clip.py') offline-analysis
if ($LASTEXITCODE -ne 0) { throw 'Candidate analysis failed' }
& $apiPython (Join-Path $qual 'candidate_clip.py') offline-pair
if ($LASTEXITCODE -ne 0) { throw 'Candidate paired encoding failed' }
```

5. Before enabling the candidate for a signed-in test, review the v5 adapter and verify paired-vector parity against the retained confirmed fictional pair. On the authorized local stack, the `pair` mode reuses the local Phase 13.1 readback helper and its retained fictional bag scope. Resolve recorded runtime-profile provenance before allowing embedding writes. Use one frontend, one backend and one browser with the approved fictional session. Verify image authorization, actual structured suggestions and abstention, rejection or correction of inaccurate labels, explicit confirmation and the authoritative revision. Verify persisted pair associations, finite unit vectors, current/stale behavior, safe replay, and cross-owner denials. Demonstrate hybrid consumption only against authorized compatible market vectors when available. [Studio and embedding contract](../api/product-ai-analysis-contract.md)
6. After isolated qualification, run the original frozen harness with `& $apiPython (Join-Path $qual 'candidate_clip.py') frozen` in a fresh run directory. It selects the candidate, checks the original frozen hashes, and retains the serial stop-on-failure policy. Preserve both historical copies. Record completed case counts, measured metrics, and the exact failure stage for an interrupted run.
7. For deployment approval, re-audit the exact resolved dependencies and document why exported-program and arbitrary-checkpoint loading stay outside allowed paths. Qualify host isolation, cancellation, logging, credentials, and restricted Auth and Storage on the target. The historical multilingual regression still fails the Sinhala and Tamil Recall@5 and overall MRR@5 gates. Use an independent, native-reviewed evaluation and preserve the evidence rights restrictions. Keep `CEYLON_LOCAL_VISION_ENABLED=false` in the default application configuration. Substantive generation stays disabled; the existing deterministic response mode remains available. Hosted trials require separate approval and fictional data only.

Tracked change inventory

- `backend/app/modules/embedding_model.py`
- `backend/tests/test_knowledge_retrieval.py`
- `docs/architecture/development-roadmap.md`
- `docs/architecture/phase-13-2-final-ai-security-qualification.md`

Ignored local artifacts under `backend/test-results/phase-13-2/` include the two candidate environments, `wheel-lock.json`, verified archives in `wheels/`, `install_candidates.py`, `candidate_clip.py`, `clip-worker-v5/`, `candidate_cpu.py`, the four E5 result files, `artifact-audit.json`, the resource sampler and results, and the preserved database snapshots. Phase 13.1 contains the genuine portfolio screenshots. The signed-in Studio workflow awaits a new capture.

Suggested commit message `fix: verify E5 model metadata and record AI qualification gates`.
