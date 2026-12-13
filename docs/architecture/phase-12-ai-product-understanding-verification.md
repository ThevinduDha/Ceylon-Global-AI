# Phase 12.2 AI Product Understanding verification

The [Phase 12.2B recovery checkpoint](#phase-122b-runtime-recovery-checkpoint) records genuine offline analysis and paired encoding on this laptop following import profiling. Reliable cold startup and the authenticated release gates remain open.

**12 December 2026, Asia/Colombo. Blocked at cold-start initialization.** The operator recovered enough RAM to admit the pinned local OpenCLIP worker. One genuine execution attempt on a fictional development image reached the 24-second deadline during ML imports, before CUDA admission, model initialization or output. A separate import-only trace reproduced the failure boundary. Genuine authenticated inference, confirmation, new embedding persistence and the frozen evaluation remain open. The worker deadline, admission limits and model configuration are unchanged.

## Git baseline and execution scope

The checkout started on `feature/full-system-integration`. HEAD and `origin/feature/full-system-integration` both resolved to `1bab54ffe2c9683170f5c845de953597832c1453`, with ahead/behind 0/0, a clean working tree and an empty index. Reviewed the Phase 12 audit, integration plan and design direction, Phase 08 architecture and evaluation records, Studio API and local runbook. Inspected the worker, supervisor, protected routes, frozen runner and Studio client state. [System audit](phase-12-system-audit.md) · [Integration strategy](phase-12-integration-strategy.md) · [Design direction](phase-12-premium-design-direction.md) · [Phase 08 architecture](phase-08-ai-product-architecture.md) · [Product AI contract](../api/product-ai-analysis-contract.md)

## Hardware, runtime and recovery

| Check | Observed result |
| --- | --- |
| Host | Windows, i5-12500H with 16 logical processors and 16,086 MiB OS-visible RAM. Initial available RAM was 1,631 MiB, about 1,441 MiB under the 3,072 MiB entry floor. Chrome, VS Code, Next.js and the WSL VM were among the larger working sets. The process view measures working sets and may include shared memory. |
| GPU | NVIDIA RTX 3050 Ti Laptop GPU, driver 560.94, 3,958 MiB available of 4,096 MiB before the diagnostics. The internal 3,072 MiB post-CUDA gate was not reached. |
| Local stack | Ubuntu and Docker Desktop were running in WSL 2. The WSL VM working set was 819 MiB at the initial sample. Docker reported six running Supabase containers, five with a healthy status and the REST container running without a health label. Their sampled working sets totaled about 388 MiB. The restricted data and Storage boundaries were left in place. |
| Listeners | The existing FastAPI `/health` and `/openapi.json` returned 200 with five Studio path entries covering six operations. Next.js `/login` returned 200. No existing OpenCLIP worker was used. The process check after the diagnostics showed the FastAPI and Next.js processes and zero vision workers. |
| Python and model | Backend and isolated worker both use Python 3.10.6. Isolated package metadata matched the worker pins for `torch 2.10.0+cu126`, `transformers 4.57.6`, `huggingface-hub 0.36.2`, `safetensors 0.7.0` and Pillow 12.3.0. Isolated `pip check` passed. GPU discovery, the CUDA wheel and driver matched the historically verified configuration. This run did not reach PyTorch CUDA initialization. All six files in the pinned OpenCLIP revision `1a25a446712ba5ee05982a381eed697ef9b435cf` matched their expected sizes and SHA-256 values. |
| Recovery | The operator freed memory locally. The worker's own Windows memory function then reported 4,113.51 MiB free and passed the initial 3,072 MiB gate. The tool run left Docker, Ubuntu, Supabase, FastAPI and Next.js running. No model downloads, configuration edits or service restarts were needed to diagnose the failure. |

The existing worker enforces 3,072 MiB at entry, then at least 2,048 MiB host RAM and 3,072 MiB VRAM after CUDA initialization. It uses the pinned offline snapshot, one worker slot, the Windows GPU mutex and a 24-second worker deadline with child cleanup. Timing collection used the existing allowlisted stages. [Worker entry and GPU mutex](../../backend/scripts/local_vision_worker.py) · [OpenCLIP worker](../../backend/scripts/local_clip_worker.py) · [Supervisor](../../backend/app/modules/products/local_vision.py) · [Local hybrid startup](../deployment/local-supabase-development.md#step-84-local-hybrid-adapter)

## Cold-start diagnosis and performance

The development probe used the existing fictional scarf from the development evaluator, outside the frozen holdout. It prepared the image in memory and called the current hybrid adapter and supervisor once. Application services remained up. The probe was a direct worker invocation without an application request or database operations.

| Observation | Genuine development worker | Import-only trace |
| --- | --- | --- |
| Host RAM before dispatch | 4,676.14 MiB; child saw 4,664 MiB and passed | 4,779.43 MiB; child admitted |
| Free VRAM before / after | 3,958 / 3,958 MiB | 3,958 / 3,958 MiB |
| Parent spawn and input | Spawn 16 ms, stdin closed at 297 ms; worker read the request 1 ms after its own timing began | Separate isolated Python process, no model input |
| Image preparation | 50.90 ms | Outside the test |
| PyTorch import | 18,119 ms after worker timing began | Torch completed at 2,785 ms in the child; the trace reported 2,701.40 ms cumulative import time for Torch |
| Subsequent imports | The `imports` milestone was never emitted | Began the Transformers import chain; the last completed records were Transformers optional-dependency utility modules. The exact wait inside the unfinished import was not identified. |
| Deadline, exit and cleanup | `ANALYSIS_TIMEOUT`, 24,028.26 ms including supervisor return; deadline, process exit and pipe cleanup at 24,016 ms on the parent clock | 24,028.20 ms to deadline and reaping |
| Host RAM after | 3,795.19 MiB | 4,197.77 MiB |

The two Phase 08 holdout attempts also timed out during ML imports, with Torch milestones at 22,171 ms and 2,599 ms. The shorter Torch import in the new trace still left the remaining import unfinished. This locates the immediate blocker in startup imports and leaves the cause of their wall-time variation unresolved. The `-X importtime` trace changes overhead and is diagnostic rather than a production latency sample. CUDA initialization, checkpoint load, transfer, first inference, embedding generation, peak host and device usage during inference and admitted warm performance are unmeasured. The failure path verified timeout cleanup and unchanged free VRAM. Cancellation and retry handling were covered by focused automated tests; no genuine cancelled or successful recovery inference was observed. [Historical cold-start results](phase-08-final-verification.md#offline-worker-outcome)

No application or runtime policy changes were made. Another full inference run or the holdout would repeat a path that has yet to finish imports on this host. Resume with a bounded fresh-process diagnostic on a suitably provisioned Windows CUDA host, using the same Python versions, model pins, admission and timeout. Independently reproduce a completed cold start before using the frozen set. If startup still exceeds the deadline, isolate the slow dependency initialization at the file or module level. Bring any proposed persistent-worker or timeout-policy change for technical approval with admission, cancellation, bounded initialization and teardown evidence before implementation.

## Genuine workflow and evaluation disposition

- **Owner session and private photo.** Local endpoints were available. A new owner sign-in, product selection, private upload and authenticated analysis were deferred after the import failure. Resume with a dedicated test product or an explicitly approved existing test product, and a representative textile photo whose use is authorized. Confirm any accepted or corrected fields through the owner's browser action.
- **Suggestions and product state.** The diagnostic submitted the fictional development image to the actual local worker and returned no suggestions. There are no category, colour, pattern, uncertainty or review values to report. No review, confirmation, catalogue revision change, refreshed owner status or genuine workflow screenshot was produced.
- **Embeddings.** Phase 11's existing four product vector rows remain the preservation reference. This step produced no new vectors. At resumption, verify one new pair at the authoritative confirmation revision, its owner, analysis and image provenance, pinned profile, source hash, preprocessing and finite unit-normalized 512-dimensional values. Exercise current and stale behavior on the approved test product and disclose the expected change. The current UI still has no discovery path if navigation loses the analysis ID before it is received. [Embedding contract](../api/product-ai-analysis-contract.md#operations) · [Studio interaction and recovery](phase-08-ai-product-architecture.md#artisan-atelier-interaction)
- **Frozen set.** Both retained copies matched the original manifest and relevance hashes, runner and generator pins, all 25 source PNGs and 25 normalized WebPs per copy, and the 21-query relevance inventory. No frozen case was executed in Phase 12.2. The historical evaluation had zero completed analyses or embedding queries. Its metadata baseline Recall@5 of 0.9762 (41/42 relevant items at rank five) is separate evidence. Actual category, pattern, colour, abstention, unsupported attribute and claim rates, structured validity, image-to-image and image-to-text Recall@K, runtime, and resource results remain unmeasured. Representative-photo quality remains open. [Frozen holdout, thresholds and historical outcome](phase-08-final-verification.md)

## Original Studio release checks

| # | Original requirement | Method and evidence | Status |
| --- | --- | --- | --- |
| 1 | Submit genuine product analysis from the authenticated owner’s browser session. | Real Next.js/FastAPI owner and private image route. The diagnostic was a direct worker invocation and no authenticated request was submitted. | **Blocked** by cold start |
| 2 | Verify that the browser renders actual OpenCLIP suggestions. | Compare the real API response with the browser. Worker produced no output. | **Blocked** |
| 3 | Have the owner review the genuine suggestions. | Operator reviews the actual suggestion set. No suggestion set was returned. | **Blocked** |
| 4 | Apply an explicit catalogue confirmation. | Owner authorizes the existing revision-checked operation in the browser. No confirmation ran. | **Blocked** |
| 5 | Verify the authoritative product revision update. | Reconcile the response with the latest authorized product read. No workflow write occurred. | **Blocked** |
| 6 | Refresh genuine image and text embeddings. | Use the current confirmed analysis to request the paired encoding. No confirmed workflow was available. | **Blocked** |
| 7 | Verify both vectors persist in PostgreSQL against the confirmed revision. | Compare pre/post pair state via restricted reads and the provenance and numeric checks. Aggregate audit matched the old four rows. | **Blocked** |
| 8 | Verify that the browser reports Current embedding status. | Refresh the authorized Studio view and compare its revision and metadata with PostgreSQL. No genuine new pair exists. | **Blocked** |
| 9 | Capture screenshots from the genuine workflow. | Capture an approved sanitized owner workflow after model delivery. Existing controlled screenshots remain historical evidence. | **Blocked** |
| 10 | Compare historical data and private Storage against their recorded preservation baselines. | Read-only comparison of the Phase 11 final snapshot, the migration ledger, model pins and frozen assets. See the preservation scope below. Repeat around any subsequent owner workflow. | **Passed for diagnostic scope** |
| 11 | Investigate and resolve unreliable OpenCLIP cold-start initialization. | One genuine worker attempt and one import-only probe timed out at the same ML import boundary, with verified reaping. Cold-start reliability remains unresolved. | **Failed** |
| 12 | Complete evaluation using the existing frozen 25-case fictional holdout without tuning against it. | Verified the retained frozen copies and ran zero cases while cold startup remained unreliable. | **Blocked** |
| 13 | Measure recognition, abstention, structured validity and unsupported claims. | Score completed outputs against the original judgments. Zero outputs were available this step. | **Unmeasured** |
| 14 | Complete image-to-image and image-to-text retrieval evaluation against the frozen relevance judgments. | Retained the original 21 judged queries; no model queries or embeddings were scored. | **Blocked** |
| 15 | Compare measured results against the existing approved thresholds. | Retain Phase 08 thresholds, including 0.75 image-to-image and 0.65 image-to-text Recall@5, 80% category, 75% pattern, 80% colour macro F1, 85% precision and 70% recall for visible attributes, 90% unknown handling, 95% structured validity, at most 5% unsupported suggestions and zero forbidden claims. No new denominators support a quality verdict. | **Unmeasured** |

## Security, preservation and automated verification

The real Next.js and FastAPI embedding status endpoints each returned HTTP 401 and `Cache-Control: private, no-store` without a session. A synthetic UUID was used and no owner record was retrieved. Focused test coverage exercised analysis, review, stale revisions, current/stale pairs, owner boundaries, timeout and cancellation with controlled inputs. The isolated model diagnostics had no access to the application session or catalogue.

- **Backend** — 91 focused Pytest cases passed across local vision, hybrid vision, product analyses and embeddings. Ruff lint and format passed for all seven checked runtime and route files. Pytest emitted the existing Starlette TestClient/httpx deprecation warning.
- **Frontend** — 31 Vitest cases passed across Studio state and component coverage. Type generation and TypeScript checking passed. Historical controlled responsive and multilingual Studio captures remain available. These checks supply no new genuine-browser model evidence.
- **Preservation** — all 125 groups matched the Phase 11 final reference after aligning the comparison method. They cover 29 database tables, the migration files, grants, datasets, fixtures, and all 54 Storage paths and byte hashes. Counts remain 27 Auth users, 27 identities, 34 sessions, 36 refresh-token rows, 11 analyses and four product vectors. The 14 applied migration versions matched the tracked filenames. This run made no workflow mutations. An initial direct file comparison reported four fixture differences because the Windows checkout stored CRLF; the current Git blobs and LF-normalized contents match the recorded hashes. The Storage comparison matched after using the saved SHA-256 mapping of full paths to byte hashes. The previously unresolved three historical Auth fingerprints and the unattributed session and refresh-token records remain open despite matching the last Phase 11 checkpoint. [Phase 11 history](phase-11-final-verification.md#genuine-owner-verification-and-preservation)

## Decision and handoff

Retain the existing verified local flows and truthful unavailable behavior in the competition demo. A controlled Studio walkthrough can demonstrate human review if its fictional inputs and controlled responses are explicitly identified. A live Studio segment requires a successful stable cold-start check, genuine owner confirmation, verified new vector persistence and the applicable evaluation gates. Representative-photo validation, multilingual OpenCLIP, CPU and catalogue-scale performance, native-speaker review and hosted production approval remain open.

Use an approved Windows workstation with compatible CUDA and SSD storage, preferably with more sustained free RAM while the stack and browser run. About 5 GiB of available RAM is a planning target for the combined setup. The actual 3,072 MiB entry, 2,048 MiB pre-load host, 3,072 MiB pre-load VRAM and 24-second gates continue to govern execution. Qualify that host using the pinned runtime and one existing fictional development case. Once fresh-process startup is repeatable, verify an authorized owner product with a cleared photo and preserve the expected deltas. Run the original frozen runner in a fresh ignored output directory only after cold-start reliability is established. Retain both previous result directories. Step 12.3 is outside this checkpoint.

Suggested commit message `docs: record Phase 12.2 Studio cold-start blocker`

## Phase 12.2B runtime recovery checkpoint

**12 December 2026, Asia/Colombo. Genuine offline inference succeeded with the filesystem cache likely warm. Cold-start reliability remains open.** Two separate production worker processes completed analysis and paired encoding within 24 seconds. The first import-only process needed 42.56 seconds just to reach the same CLIP classes. Keep the authenticated workflow and frozen evaluation pending until the runtime is qualified with the combined stack.

### Git and host baseline

`feature/full-system-integration`, HEAD, `origin/feature/full-system-integration` and the live GitHub branch each resolved to `a096d4aea50c64033fa04b82bc684428df28673e`. That commit contains the approved Phase 12.2A report. The worktree and index started clean, with ahead/behind 0/0. The Git ancestry and live ref checks were read-only.

The Windows memory API reported 4,112 MiB available at the initial check. It reported 4,354 and 3,957 MiB before the two import probes and 4,190 and 4,229 MiB before the productive attempts. The RTX 3050 Ti Laptop GPU had 3,965 MiB free of 4,096 MiB before profiling and after both productive workers exited. The admission floors are 3,072 MiB host at entry and 2,048 MiB host plus 3,072 MiB GPU before model load. Local listener checks did not establish availability of all three Next.js, FastAPI and PostgreSQL services during this checkpoint. Treat the measurements as offline development results and measure headroom again with the full stack and browser.

### What controlled the startup time

Two serial, isolated Python processes used the existing package pins, offline environment, entry RAM gate and Windows GPU mutex. Each used `-X importtime`, a light audit counter and 12-second stack samples, with an independent 45-second diagnostic cap. The first process imported the public CLIP classes and the second used their defining modules. Both initialized the Transformers package before resolving the classes. The OS cache was allowed to operate normally, so import order and file cache state confound the timing comparison. The production worker deadline remained 24 seconds.

| Stage | Public classes, first process | Direct CLIP modules, second process |
| --- | ---: | ---: |
| Parent spawn and first Python marker | 24 ms / 110 ms | 15 ms / 113 ms |
| Dependency pin check | 81 ms | 10 ms |
| PyTorch import | 19,250 ms | 2,776 ms |
| Transformers package initializer | 20,443 ms | 1,958 ms |
| Resolve and import both CLIP classes after package initialization | 2,554 ms | 1,931 ms |
| End of imports from dispatch | 42,557 ms | 6,911 ms |
| Process exit and reaping from dispatch | 43,573 ms | 7,454 ms |
| Peak process working set | 565 MiB | 565 MiB |

- The slow PyTorch stack was in the Windows DLL loader at the 12-second sample. PyTorch self time was 14.20 seconds. NumPy's native `_multiarray_umath` import also took 1.75 seconds cumulatively. The initial Python process startup accounted for about 0.11 seconds. [Worker entry](../../backend/scripts/local_clip_worker.py)
- Transformers spent 17.16 seconds of self time in the package initializer on the slow run. Both later stack samples found it in `create_import_structure_from_path` at model source reads. Each process recorded 1,416 model-tree Python source opens during the root initializer and 2,856 by the time both classes resolved, with identical totals of 5,580 open events and 1,168 directory-enumeration events. These counts describe audit events, including repeated reads. They cannot determine how many requests reached physical storage.
- Transformers initializes its package-level lazy import map even for direct CLIP module imports. It also performs optional package discovery and dependency validation. The `import_utils` import itself took 55 ms in the slow run and 24 ms in the faster run. The wider dependency-check subtree took 3.27 and 1.32 seconds respectively. Those subtree timings include other imports. The stack and audit counts locate the largest Transformers cost in package discovery of model exports, while the exact contribution from optional probes remains unmeasured.
- Three host-wide samples taken late in the profiling window ranged from 0.05 to 17.06 MB/s of disk throughput, 0.004 to 0.197 average disk queue length and 0 to 3,318 pages input per second. This is insufficient to tie the long samples to paging, disk contention, security scanning or another host process. Available RAM remained above entry admission at the sampled points. Filesystem and DLL cache effects are plausible given the repeated source access and the faster subsequent public imports. Cache residency was unmeasured.
- CLIP needs Torch, the pinned `CLIPModel` and `CLIPTokenizerFast`, the local checkpoint and tokenizer assets, and the existing preprocessing and protocol. Calls to `from_pretrained` and class definitions bring in shared Transformers modeling, tokenization and optional utility code. The worker enters through an isolated script and reuses pure protocol, labels and Windows guard code. It imports no FastAPI routes, Supabase access or catalogue services. Worker imports are already deferred until admission. A switch to direct class imports would still execute the dominant path, and dropping contract or pin checks has no measured benefit. [Worker entry](../../backend/scripts/local_clip_worker.py) · [Shared guard](../../backend/scripts/local_vision_worker.py) · [Supervisor](../../backend/app/modules/products/local_vision.py)

### Genuine offline CUDA results

The existing hybrid adapter verified all six artifact sizes and SHA-256 hashes in 714 ms before dispatch. The in-memory fictional development scarf was prepared in 88.05 ms. The two genuine operations ran serially in separate `-I` worker processes through the existing supervisor, without import profiling. Both loaded the pinned model and tokenizer from scratch. The earlier importing and artifact verification could have warmed the OS cache. Analysis returned tentative `textile_fabric` and blue/yellow, with an unknown pattern due to insufficient evidence. The fictional label expects an accessory and geometric pattern, consistent with the known model error on this development case. The pair used canonical synthetic text for blue/yellow and returned two finite unit-normalized 512-dimensional vectors in `laion-vit-b32-paired-v1`. Image and text norms were `1.000000007078` and `0.999999937771`. The adapter schema validated both operations. This is contract compatibility evidence, with no new coordinate-level comparison against persisted vectors. [Fixture labels](../../backend/scripts/evaluate_local_vision.py) · [Pair contract](phase-08-ai-product-architecture.md#embedding-compatibility-and-matching-handoff)

| Measured stage | Analysis | Paired encoding |
| --- | ---: | ---: |
| Dispatch to stdin closure, including Python bootstrap and pipe startup | 235 ms | 266 ms |
| Torch milestone from worker timing origin | 2,870 ms | 3,607 ms |
| Transformers and CLIP imports after Torch | 3,424 ms | 3,932 ms |
| CUDA admission, thread setup and availability checks | 330 ms | 120 ms |
| Pre-load free RAM / VRAM | 3,505 / 3,292 MiB | 3,516 / 3,292 MiB |
| Model and tokenizer loading | 517 ms | 191 ms |
| Transfer to GPU and synchronize | 464 ms | 299 ms |
| Tensor and token preprocessing | 28 ms | 4 ms |
| Forward, normalization and ranking | 1,810 ms total | 178 ms image, 69 ms text, 46 ms normalization, validation and response preparation |
| Parent exit and pipe cleanup from dispatch | 10,453 ms | 9,313 ms |
| Adapter elapsed, excluding common preparation and startup hash check | **10,533.91 ms** | **9,315.66 ms** |
| Peak working set / CUDA allocated / CUDA reserved | Unmeasured by the ranking worker | **1,261 / 588 / 632 MiB** |

Both supervisor logs confirmed process exit and pipe cleanup before returning. Device headroom recovered to the 3,965 MiB pre-probe reading. Post-run available RAM was 4,229 MiB after analysis and 4,224 MiB after the pair. The subprocess timing origin starts at shared worker setup. The separate import probes provide the first-Python marker, while the genuine-worker pipe milestone includes bootstrap and I/O. The profiling and genuine attempts demonstrate why process freshness and OS filesystem cache state must be reported separately.

### Recovery options and recommendation

| Option | Evidence and expected improvement | Resources, complexity, safeguards and compatibility | Remaining uncertainty |
| --- | --- | --- | --- |
| A · Minimal imports and local preflight | Direct imports performed the same file work. Subsequent public imports and full executions completed in 6–8 seconds and 9–11 seconds respectively. A bounded preflight before the demo can use the fast condition observed here. | Use existing isolated workers, one GPU slot, the same memory floors, pinned classes and paired space. A synthetic preflight adds temporary work only. The observed pair peaked at 1,261 MiB host working set and 632 MiB CUDA reserved. | Cache lifetime and reproducibility after normal startup with the combined stack remain unverified. |
| B · Separate startup and inference budgets | The 42.56-second import path exceeded the entire 24-second worker budget before CUDA. Warm CUDA admission, loading, transfer, preparation and analysis took about 3.15 seconds after imports. Separate stage measurements can size a bounded cold path. | Moderate cross-layer change if adopted. Preserve the process, output contract, offline mode, cancellation and floors. Existing budgets include 24 seconds for the worker, up to 25 seconds for inference at the API, 35 seconds for the analysis operation and 48/56 seconds at the frontend proxy/browser. A longer worker cap requires review of all deadlines, lease expiry and cleanup. Vectors retain the same encoding path. | Cold CUDA and load times and memory under full-stack pressure remain unknown. Approval is required for a policy change. |
| C · Supervised pre-warmed inference process | Once ready, it could remove per-request imports and model loading. Current warm-cache runs already provide 9–11-second service, with pair forward at 247 ms before validation. | Highest process-management cost here. Measure idle and peak host/VRAM with the stack first. An approved design would need bounded startup readiness and health checks, single in-flight admission without an unbounded queue, failure recovery and cancellation by killing and reaping the affected process, graceful shutdown, request isolation and no request data retained across jobs. Keep private IPC, the GPU mutex, offline enforcement, revision revalidation and the exact model. A resident process carries ongoing resource and retention risk. | Idle residency and combined-stack feasibility are unmeasured. Architecture changes require approval. |
| D · Alternative local runtime | Current pinned CUDA inference has succeeded on this laptop. An alternative could reduce Python import cost, with no measured startup or resource advantage available here. | Requires approval for conversion, artifacts or dependencies and independent preprocessing, vector parity and retrieval evaluation before sharing the existing embedding profile. New runtime security, offline behavior and maintenance would require review. | Numerical parity, library startup, compatibility and resource cost are unmeasured. |

**Recommend Option A with the existing runtime.** For the next approved checkpoint, bring up the ordinary local stack and browser, record available RAM and GPU, run one bounded import-only preflight with no image or catalogue access, then use at most two fresh workers for the fictional analysis and paired encoding at the unchanged 24-second limit. Qualify this sequence from a normal operator-managed Windows startup and record the lapse between preflight and the worker requests. The preflight keeps the model out of a persistent process. If either operation times out or fails admission, stop the sequence and retain the manual catalogue and clearly labeled historical Studio demonstration as the competition fallback. An approved compatible Windows CUDA workstation is another qualification path using the same model and fixture. If the admitted stack remains short on RAM, request operator assistance.

If that qualification fails on ML imports and cold first-request service is required, seek separate approval for an offline synthetic stage-budget trial before changing application policy. Proposed diagnostic ceilings are 1 second for startup/request intake, 45 for ML imports, 2 for CUDA and admission, 4 for model/tokenizer load and transfer, 5 for preparation/forward/serialization, and a 2-second cleanup reserve inside a 60-second overall cap. These are trial limits, based on the observed 42.56-second import milestone, sub-second warm loading and under-two-second warm ranking, rather than release settings. Keep the existing resource and offline guards. Stop dispatch at any exceeded stage, terminate only the trial child, and keep capacity occupied until it is reaped. One bounded attempt can establish whether later stages fit under cold conditions and whether a production timeout proposal is warranted.

### Updated original Studio release checks

| # | Requirement | Phase 12.2B status |
| --- | --- | --- |
| 1 | Authenticated owner browser analysis | **Blocked.** Combined-stack runtime qualification, manual sign-in and an approved product/photo are pending. |
| 2 | Render genuine suggestions in the browser | **Blocked.** The offline worker returned genuine suggestions on the fictional scarf. No browser request was made. |
| 3 | Owner reviews the result | **Blocked.** Owner review is pending. |
| 4 | Explicit catalogue confirmation | **Blocked.** The owner must confirm in the browser. |
| 5 | Verify the authoritative catalogue revision | **Blocked.** The application workflow has no new write to reconcile. |
| 6 | Refresh embeddings at the confirmed revision | **Blocked.** Offline paired encoding passed with synthetic text. An owner refresh remains pending. |
| 7 | Verify both new vectors in PostgreSQL | **Blocked.** New database pairs remain pending. |
| 8 | Browser reports Current embedding status | **Blocked.** The current status must be reconciled with a new genuine pair. |
| 9 | Capture genuine workflow screenshots | **Blocked.** An authorized browser run is pending. |
| 10 | Historical data and private Storage preservation | **Passed for the Phase 12.2A diagnostic scope.** Phase 12.2B verified the local artifacts and tracked migrations. Repeat the live aggregate audit around the owner workflow. |
| 11 | Resolve OpenCLIP cold-start reliability | **Open.** Genuine cache-assisted runs passed, and the first import-only run exceeded the production deadline. |
| 12 | Run the original frozen 25-case evaluation | **Blocked.** Zero new cases. |
| 13 | Measure recognition, abstention, structured validity and unsupported claims | **Unmeasured.** Zero scored frozen outputs. |
| 14 | Measure frozen image-to-image and image-to-text retrieval | **Blocked.** Zero scored model queries. |
| 15 | Compare with the approved thresholds | **Unmeasured.** No new scoring denominators. |

The frozen 25-case holdout and 21 original judged queries remain reserved. Recognition, abstention and both model Recall@5 values remain unavailable. The historical metadata Recall@5 of 0.9762 is an independent baseline. Keep any representative authorized textile-photo validation separate. After runtime qualification, request manual sign-in without sharing credentials, select the approved product and photo, review live suggestions and wait for explicit confirmation before verifying the catalogue revision, paired vectors and Current status. [Frozen setup and thresholds](phase-08-final-verification.md) · [Owner and embedding contract](../api/product-ai-analysis-contract.md)

### Verification and approval

- **Focused checks.** 35 Pytest cases passed in 6.72 seconds. They cover bounded and sanitized errors, offline worker networking checks, timeout and cancellation reaping, artifact identity, API admission before photo access, vector validation, owner-scoped refresh and controlled persistence and rejection. One existing Starlette TestClient/httpx deprecation warning was emitted. The genuine workers exercised the positive RAM/VRAM gates. Live cancelled inference and live database isolation were outside this checkpoint.
- **Preservation.** All 14 tracked migration files were preserved. Both retained holdout copies matched the original manifest and relevance SHA-256 pins, both script pins, 25 PNGs and 25 normalized WebPs per copy. The pinned six-file model hash check passed. The offline probes used fictional bytes through pipes and accessed no private Storage, Auth or database records. Expected application mutations were zero. The Phase 12.2A 125/125 live comparison remains the latest preservation evidence. The three historical Auth fingerprints and unattributed session and refresh-token records remain open.
- **Changed file.** `docs/architecture/phase-12-ai-product-understanding-verification.md`. Runtime, frontend, dependencies and configuration had zero tracked changes. Diagnostic code ran in memory. Git staging, commits, pushes and merges were outside this checkpoint.
- **Next action.** Technical approval is pending for the combined-stack qualification sequence. The owner workflow and frozen evaluation depend on that qualification. Phase 12.3 remains pending.

Suggested commit message `docs: record Phase 12.2B CUDA recovery evidence`

## Phase 12.2C post-restart qualification

**12 December 2026, Asia/Colombo. Service recovery passed. Available host RAM blocked model qualification.** The Windows uptime counter places the boot at about 09:59. The checkout started clean on `feature/full-system-integration` at `0bd0bc6ce708cb4b17f9344d7685cb9d866dc95f`, matching the local remote-tracking ref.

| Check | Observation |
| --- | --- |
| Supabase | Docker already had all six lightweight services running. PostgreSQL, GoTrue, Kong, Mailpit and Storage reported healthy, and PostgREST reported running. Auth, Storage and Mailpit HTTP probes returned `200`. The PostgreSQL port was reachable. |
| FastAPI and Next.js | Restored the loopback services using the runbook's pinned local Storage and vision configuration and the verified local publishable key. FastAPI `/health` and `/openapi.json` returned `200`, with the five Studio paths present. Next.js `/login` returned `200`. |
| Host RAM | The initial Windows counter reported 1,854 MiB available. With the application stack running and the login page compiled, the counter reported 1,806 MiB. The worker's Windows memory function later reported 1,154 MiB, 1,918 MiB below the 3,072 MiB entry floor. |
| GPU | The RTX 3050 Ti Laptop GPU reported 3,935 MiB free of 4,096 MiB before CUDA initialization. |

The initial check stopped before browser launch and ML imports. The stack stayed running for the follow-up. [Local runbook](../deployment/local-supabase-development.md#step-84-local-hybrid-adapter)

### Combined-stack import preflight

After the operator freed memory, the worker's Windows memory function reported 3,398 MiB with the local services running. A headless Chromium instance loaded `/login` with HTTP `200`. With the page open, host RAM measured 3,151 MiB and the GPU reported 3,965 MiB free of 4,096 MiB before CUDA initialization. The first preflight child saw 3,028 MiB and exited before importing ML dependencies. Five subsequent readings with Chromium open ranged from 3,118 to 3,166 MiB.

The next preflight used a launcher limited to Python standard-library imports. The isolated child cleared the 3,072 MiB host gate at 3,142 MiB and used the existing package pins, offline environment and Windows GPU mutex. PyTorch imported in 19.484 seconds. The public `CLIPModel` and `CLIPTokenizerFast` imports had not completed at the 45-second diagnostic cap. The launcher terminated and reaped the child at 45.016 seconds. FastAPI and Next.js still returned `200`. Available RAM afterward was 3,243 MiB with Chromium still open, and free VRAM was 3,965 MiB.

The import timeout blocked both fictional CUDA worker requests. Post-CUDA admission, analysis and paired encoding were unmeasured in this combined-stack run. The existing application safeguards, including the 24-second worker limit, stayed in place. The authenticated workflow and frozen evaluation remain pending.
