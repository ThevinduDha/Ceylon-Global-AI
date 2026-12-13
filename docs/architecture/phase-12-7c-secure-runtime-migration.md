# Phase 12.7C secure runtime migration

Started on the clean `feature/full-system-integration` branch at `f9ce85b`. The Windows x64 API startup now uses CPython 3.14.11 and Pillow 13.0.0. The GPU candidate is a separate offline development environment. Linux execution and production rollout require their own verification and approval. [Phase 12.7B qualification](phase-12-7b-runtime-security-qualification.md)

## Installed Windows environments

| Role | Executable from the repository root | Runtime |
| --- | --- | --- |
| Local API | `backend/.venv314/Scripts/python.exe` | CPython 3.14.11 x64, Pillow 13.0.0, pip 26.3. All 51 installed wheel versions and SHA-256 digests match the Phase 12.7B qualification. |
| Offline GPU candidate | `research/local/runtime-qualification/vision314/.venv/Scripts/python.exe` | CPython 3.14.11 x64, Pillow 13.0.0, Torch 2.10.0+cu126, Transformers 4.57.6, Safetensors 0.7.0, Hub 0.36.2, Tokenizers 0.22.2, NumPy 2.3.5, Filelock 4.5.2, Setuptools 84.2.1 and pip 26.3. |
| Legacy API | `backend/.venv/Scripts/python.exe` | CPython 3.10.6, Pillow 12.3.0. Retained for controlled local rollback. |
| Legacy vision | `research/local/vision-preflight/.venv/Scripts/python.exe` | CPython 3.10.6, Pillow 12.3.0, Torch 2.10.0+cu126. Retained for historical reproducibility. |

The backend `.python-version` declares 3.14.11 for CI and deployment. Pillow is the only changed direct dependency in the backend manifests. The development manifest inherits the runtime pin. Ruff retains the existing source syntax target for the retained rollback revision. Switching its lint target to `py314` would introduce 67 lint diagnostics and formatting changes in 39 files. The current Ruff target continues to check the source on the new interpreter. The optional CPU embedding manifest belongs to the separate research environment.

## API startup and compatibility

From `backend/` in PowerShell, use the documented selector-loop runner. The vision flag is process-scoped and defaults to false.

```powershell
$env:CEYLON_LOCAL_VISION_ENABLED = 'false'
.\.venv314\Scripts\python.exe -m scripts.run_local_api
```

For the approved local catalogue setup, append `--product-storage` after following the existing local Auth and Storage setup. The qualification started the actual API runner on loopback without authenticated requests. The process reported the new executable path, Python 3.14.11 and Pillow 13.0.0. HTTP returned 200 for health and OpenAPI and 401 for an anonymous catalogue request. The 144,249-byte response matched Phase 12.7B on all 28 paths and 36 operations.

Pillow 13.0.0 and libwebp 1.6.0 in the AI environment reproduced the four extra image hashes and all 25 expected WebP, dimension, vision and CLIP preparation results when running the existing preprocessing code with the backend's other libraries. Both retained sets of 25 source PNGs and 25 stored WebPs matched their historical file hashes. The focused API tests exercise metadata removal. These checks compare bytes before model execution.

The focused API, upload, preprocessing, AI, worker and export contract run passed all 247 tests. The only warning was the existing Starlette TestClient/httpx deprecation. The candidate API and GPU environments each passed `pip check`. Ruff lint and formatting passed across 156 files. The 1,342-test Windows regression result from Phase 12.7B applies to the identical Windows backend dependency set.

| OpenAPI encoding | SHA-256 |
| --- | --- |
| Exact HTTP body | `8490d213b6a24c7bfbb7676b46fb2e7255e7bd4f1b3560651cdfdbe7ee46e11d` |
| Canonical sorted-key JSON | `d437e00863edece85158d99fad908150124efa2b76f3b790bdb5798f069a70a5` |

## CUDA provenance and compatibility

PyTorch's official CUDA 12.6 index lists `torch-2.10.0+cu126-cp314-cp314-win_amd64.whl`. The available cached CUDA wheel was for CPython 3.10. The downloaded wheel matched the index and HTTP length at exactly **2,610,239,337 bytes** and the index SHA-256 `ef8d62917bf7886929f6b3d8fbab372f8ac660b61cca47c19e0354c23fb860cf`. The wheel metadata also matched its separately published SHA-256. The RTX 3050 Ti Laptop GPU reported driver 560.94 and CUDA 12.6, with 3,965 MiB free of 4,096 MiB before the probe. Workspace space was 21.86 GiB before download and 15.26 GiB after installation. NumPy 2.3.5 supplies the Windows 3.14 wheel missing from the old 2.2.6 pin. The existing pinned Transformers, Safetensors, Hub, and Tokenizers packages installed from PyPI. No NVIDIA driver, global CUDA toolkit, or model installation was needed. [Official PyTorch wheel index](https://download.pytorch.org/whl/cu126/torch/) · [NVIDIA CUDA driver compatibility](https://docs.nvidia.com/cuda/archive/12.9.0/pdf/CUDA_Toolkit_Release_Notes.pdf#page=13)

The initial 2,775 MiB host RAM reading failed the existing 3,072 MiB entry gate. During a later admitted probe, Torch imported in 28.627 seconds, CUDA reported 3,292 MiB free at load admission, and synchronized FP16 tensor execution passed. This probe was reaped at its separate 45-second diagnostic limit before reaching the CLIP class import marker. The production worker continues to use its existing 24-second timeout.

In the controlled application lifespan, startup verified all six files against the pinned OpenCLIP revision `1a25a446712ba5ee05982a381eed697ef9b435cf` and selected the explicit candidate executable. Candidate worker runs used an ignored copy of the existing worker scripts with a single Pillow pin adjustment. The cancellation probe reaped a real candidate child and released the worker slot. The first fictional analysis and paired encoding workers entered with 3,408 and 3,480 MiB of free host RAM. Both finished importing Torch and timed out during the remaining imports at about 24 seconds. An earlier harness call passed the hybrid image to the embedding method. Its boundary rejected that object before spawning a worker, and the next call used the existing CLIP RGB input contract.

The initial candidate install had skipped bytecode compilation. After compiling the candidate packages as a normal wheel install does, two separate workers completed offline requests within the existing deadline. The filesystem cache was likely warm after installation and the earlier probes. Compilation emitted a Python 3.14 warning in SymPy's bundled test helper. The production inference path did not run that helper.

| Probe | Verified outcome |
| --- | --- |
| Fictional scarf analysis | 9.56 seconds through the application adapter. CLIP and its tokenizer loaded the pinned snapshot and the response passed the application schema. Colours were tentative blue and yellow. The tentative `textile_fabric` category repeated the known error on an accessory fixture, and pattern abstained. |
| Paired encoding | 8.22 seconds. The `laion-vit-b32-paired-v1` response contained finite image and text vectors of 512 elements each. Their norms were 0.9999999719 and 1.0000000236. Peak GPU allocation was 588 MiB, with 632 MiB reserved. |

The observations confirm bounded offline inference and the output structure. Cold startup under the combined stack, recognition and retrieval evaluation, vector parity against persisted rows, and the authenticated Studio workflow remain open. No full evaluation or persistence was run. The worker logs remain in the ignored candidate directory.

### Select the patched worker for approved local use

The shared worker package guard now requires Pillow 13.0.0. The tracked scripts matched the candidate scripts used for both successful probes. A fresh controlled application startup checked the pins against the explicit Python 3.14.11 environment, spawned that interpreter with the tracked CLIP worker, and verified cancellation and cleanup. Free VRAM returned to 3,965 MiB. The example below uses the verified worker and existing model snapshot after completing the approved local Auth and Storage setup. Run it from `backend/` in a dedicated PowerShell process.

```powershell
$research = (Resolve-Path '../research/local').Path
$env:CEYLON_LOCAL_VISION_PYTHON = Join-Path $research 'runtime-qualification/vision314/.venv/Scripts/python.exe'
$env:CEYLON_LOCAL_VISION_MODEL_DIR = Join-Path $research 'hybrid-evaluation/cache/1a25a446712ba5ee05982a381eed697ef9b435cf'
$env:CEYLON_LOCAL_VISION_ENABLED = 'true'
.\.venv314\Scripts\python.exe -m scripts.run_local_api --product-storage
```

Keep the flag false for ordinary API startup and production configuration. The worker remains restricted to the existing local development mode. Clear the process override or restart with the flag false to return to API-only mode.

## Dependency security and release scope

Pillow 13.0.0 contains the reported upstream fixes and is installed in the new API environment and the isolated GPU candidate. The legacy API and vision environments retain the affected 12.3.0 build and are outside the release configuration. PyPI returned zero non-withdrawn advisory entries across the 52 installed backend versions checked, including bootstrap pip. The same lookup covered 27 GPU candidate versions and flagged Transformers 4.57.6 and the upstream Torch 2.10.0 version of the CUDA wheel. The GPU candidate uses Filelock 4.5.2. Its predecessor 4.1.0 appeared in the advisory data. [Pillow security release notes](https://pillow.readthedocs.io/en/stable/releasenotes/13.0.0.html) · [Filelock advisory](https://github.com/advisories/GHSA-2g95-wg33-c5x2)

The offline OpenCLIP path resolves a local hash-verified model and tokenizer, uses Safetensors with remote code disabled, and forbids Python network access. It uses eager CLIP inference, without Torch JIT or exported Torch programs, Transformers training, LightGlue, custom generation or chat template writes. Those boundaries limit exposure for this probe. GPU release still requires an applicability decision on the exact CUDA build and remaining Transformers findings, or an approved patched dependency set. Substantive generation remains disabled. [Torch JIT advisory](https://osv.dev/vulnerability/GHSA-rrmf-rvhw-rf47) · [Torch export advisory](https://osv.dev/vulnerability/PYSEC-2026-139) · [Transformers advisory records](https://pypi.org/pypi/transformers/4.57.6/json)

## Linux CI, deployment and rollback

The backend job reads `backend/.python-version` and retains the dependency cache keyed by both requirements files. The GitHub Actions catalog provided 3.14.11 Linux x64 builds for Ubuntu 22.04, 24.04 and 26.04. A Windows-hosted binary dry run selected 51 Linux-target wheels, including CPython 3.14 Pillow, Pydantic Core and Psycopg Binary. This resolver used Windows environment markers. It selected newer transitive versions of Annotated Doc, Cryptography, Idna, Multidict, OpenTelemetry API, Pycparser and Starlette.

The existing Ubuntu WSL environment had Python 3.14.4. An isolated environment under `backend/test-results/phase-12-7b/backend314-linux/.venv` installed 49 Linux wheels with the overlapping versions constrained to the qualified Windows set. Linux markers omitted Colorama and Tzdata. `pip check`, all 247 focused tests, the exact OpenAPI response bytes, and all historical and fictional image comparisons passed. It observed Pillow 13.0.0, libwebp 1.6.0 and binary libpq 18.6. This run qualifies the tested Linux package composition on 3.14.4. GitHub-hosted CI and deployment verification on the pinned 3.14.11 remain open. [GitHub Actions Python runtime catalog](https://github.com/actions/python-versions) · [CI instructions](../deployment/ci-workflow.md)

There is no checked-in backend service image or hosted deployment manifest. For a separately approved deployment, create a service environment from CPython 3.14.11, install `backend/requirements.txt`, and invoke that environment's executable explicitly from `backend/`. An example command after the production environment and trusted ingress are configured is `/opt/ceylon/backend-venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000`. Set `CEYLON_ENVIRONMENT=production` and `CEYLON_LOCAL_VISION_ENABLED=false`. Verify the deployed runtime, health, OpenAPI bytes, authorized and denied requests, and image handling before promotion. Historic Auth attribution and the hosted control review remain open. [Hosted controls](phase-12-7-security-performance-integrity.md#findings-and-disposition)

For a local rollback, stop the new API process and use the prior dependency revision with `backend/.venv/Scripts/python.exe` in the previously approved development scope. Keep the legacy Pillow build out of all production image processing. Retain both environments. A future GPU cutover or rollback selects the worker executable explicitly through `CEYLON_LOCAL_VISION_PYTHON` and requires the corresponding approved worker code and offline model configuration.

## Preservation

The API and image checks used existing application code, synthetic inputs and read-only fixture comparisons. Ten original interpreter and venv file hashes matched the preserved snapshot. The 14 migrations, application records, Storage objects, model files, model revisions, historical evaluation fixtures and Lotus Bloom frontend were outside the write scope. Phase 12.7 supplies the last live data and Storage checkpoint. [Read-only preservation evidence](phase-12-7-security-performance-integrity.md#data-preservation-and-historical-auth-attribution)

## Technical approval

The local Windows API and bounded offline GPU results are ready for technical review. The next release checks are the new GitHub Actions backend job on Python 3.14.11 and a repeatable clean worker start with the approved local stack within the current limits. Resolve the remaining GPU dependency advisory applicability and hosted security controls before release. Phase 12.8 retains the full authenticated and evaluation workflows.

Suggested commit message `build: migrate backend to Python 3.14 and patched Pillow`.
