# Phase 12.7B Python runtime and Pillow security qualification

Work started on the clean `feature/full-system-integration` branch at `6899dc1`. The Phase 12.7 decoder allowlist and local preservation evidence were the baseline. The first pass qualified Pillow 13.0.0 on the installed Python 3.12.3. On 13 December 2026 the user approved a side-by-side per-user installation of standard 64-bit CPython **3.14.11** for backend qualification with **Pillow 13.0.0**. Switching the active backend and downloading the CUDA wheel require separate approval. [Phase 12.7 findings](phase-12-7-security-performance-integrity.md) · [CPython 3.14.11](https://www.python.org/downloads/release/python-31411/)

**Disposition for technical review.** The isolated Windows x64 API environment passed compatibility and regression checks on Python 3.14.11 with Pillow 13.0.0. Active and hosted runtime promotion, Linux CI, and GPU worker qualification remain open.

## Original environment inventory

| Environment | Observed interpreter and packages |
| --- | --- |
| Windows launcher and default command | `python` resolves to Python 3.10.6 x64 at `C:/Program Files/Python310/python.exe`. In the installation user's context, the existing launcher selects CPython 3.12.3 x64 from the user-local `Python312` directory. That interpreter uses OpenSSL 3.0.13. The restricted shell's original launcher inventory only displayed the system-wide Python 3.10.6. |
| Active backend `backend/.venv` | Python 3.10.6, Pillow 12.3.0, libwebp 1.6.0, FastAPI 0.162.5, Pydantic 2.14.4, Supabase and Supabase Auth 2.33.0, Psycopg and Psycopg Binary 3.3.9 with libpq 18.4, and Psycopg Pool 3.3.3. The environment also carries the optional CPU stack with Torch 2.10.0+cpu, Transformers 4.57.6, Safetensors 0.7.0, NumPy 2.2.6, Hub 0.36.2 and Tokenizers 0.22.2. |
| Isolated vision `research/local/vision-preflight/.venv` | Python 3.10.6, Pillow 12.3.0, Torch 2.10.0+cu126, Transformers 4.57.6, Safetensors 0.7.0, NumPy 2.2.6, Hub 0.36.2 and Tokenizers 0.22.2. Versions were read from installed distribution metadata. |
| Existing external ONNX environment | `onnxenv/Scripts/python.exe` runs Python 3.10.6 with ONNX Runtime 1.16.3 and NumPy 2.2.6. It is outside the backend and vision qualification paths. |
| CI and dependency declarations | GitHub Actions selects Python 3.10 on Ubuntu. Backend Ruff targets `py310`. The runtime and development requirements use explicit direct pins. The optional embedding requirements pin Transformers, Hub, Tokenizers, Safetensors and NumPy, with Torch provisioned separately. Pandas and scikit-learn are outside those manifests and the inspected active application environments. |

Preflight observed 4.50 GiB of 15.71 GiB host RAM free, 22.13 GiB of workspace disk free and roughly 3.86 GiB VRAM free in the first GPU sample. The RTX 3050 Ti Laptop GPU and NVIDIA driver 560.94 reported CUDA 12.6 capability. NVIDIA documents 560.94 as the Windows Toolkit driver level for CUDA 12.6 Update 1 and Update 2. The metadata and driver checks did not initialize a model or establish CUDA compatibility in a new process. [NVIDIA compatibility table](https://docs.nvidia.com/cuda/archive/12.9.0/pdf/CUDA_Toolkit_Release_Notes.pdf#page=13) · [Existing worker evidence](phase-12-ai-product-understanding-verification.md)

## Pillow security findings

The upstream advisories below include the installed 12.3.0 release. Pillow 13.0.0 is the fixed version listed for each. PyPI reported 13.0.0 as the current stable release, no advisory records on that version at the time of the check, and only 12.3.0 in the 12.3 series. Upstream Pillow 13 requires Python 3.11 or newer. There was no maintained upstream wheel found that carries these fixes for Python 3.10. Downstream vendor patches for other platforms do not qualify the repository's Windows wheels. [Pillow release history and metadata](https://pypi.org/project/Pillow/) · [Pillow 13 security notes](https://pillow.readthedocs.io/en/stable/releasenotes/13.0.0.html)

| Advisory | Affected versions | Application relevance |
| --- | --- | --- |
| CVE-2026-96643 | 11.0.0 through 12.3.0 | PNG EXIF parsing can consume excessive time. PNG is allowed, and upload normalization reads EXIF for orientation before stripping metadata. [Upstream advisory](https://github.com/python-pillow/Pillow/security/advisories/GHSA-g4qv-2jxx-769h) |
| CVE-2026-112403 | Through 12.3.0 per upstream | JPEG decoding with a particular decoder scaling path can corrupt memory. JPEG is allowed. The current code loads source pixels before orientation and resizing, so reachability of this specific path was not established during the review. [Upstream advisory](https://github.com/python-pillow/Pillow/security/advisories/GHSA-8g5g-8vmr-9782) |
| CVE-2026-112398 | Through 12.3.0 per upstream | The FlashPix decoder is affected. The upload parser no longer dispatches that decoder because it admits only JPEG, PNG and WebP. [Upstream advisory](https://github.com/python-pillow/Pillow/security/advisories/GHSA-5x8w-8jj5-q52h) |
| CVE-2026-96638 | 9.1.0 through 12.3.0 | BMP decoder memory amplification. The Phase 12.7 format gate rejects BMP before decoder dispatch. [Upstream advisory](https://github.com/python-pillow/Pillow/security/advisories/GHSA-24rc-8hj2-v98c) |

Pillow is used for product upload decoding, orientation and WebP normalization, stored photo preprocessing for Product Studio and image embeddings, colour extraction, and the vision worker's prepared-WebP decoding. The CLIP worker receives RGB bytes from parent preprocessing and shares the vision worker's package checks. The allowlist and byte and pixel limits remain defense in depth. The security review used upstream advisory metadata and benign fixtures.

## Candidate selection and dependency evidence

Python 3.12 is compatible with the existing NumPy and Torch pins and the patched Pillow wheel. The installed 3.12.3 is suitable for a local compatibility comparison. It misses the later 3.12 security fixes. Python.org's 3.12.16 and 3.13.18 security releases are source-only. Selecting an older binary installer or introducing a local Windows compiler toolchain would leave additional release work. The maintained 3.14.11 release has an official x64 installer and the current backend pins have compatible wheel metadata. This selects the smallest currently patched candidate with an official standard Windows x64 installer for this qualification. [Python 3.12.16](https://www.python.org/downloads/release/python-31216/) · [Python 3.13.18](https://www.python.org/downloads/release/python-31318/) · [Python 3.14.11](https://www.python.org/downloads/release/python-31411/)

| Component | Windows compatibility evidence |
| --- | --- |
| FastAPI 0.162.5, Pydantic 2.14.4, Psycopg 3.3.9 and Supabase SDK 2.33.0 | Existing direct pins installed on 3.12. A wheel-only pip dry run resolved all 51 backend and development packages for 3.14 x64 at the same versions. The plan selected native Windows 3.14 wheels for Pillow, Psycopg Binary and Pydantic Core 2.50.5. |
| NumPy 2.2.6 | Exact existing pin has a Windows 3.12 wheel and lacks a Windows 3.14 wheel. NumPy 2.3.5 is the proposed 3.14 optional-ML compatibility pin. Its x64 wheel and metadata were verified. [NumPy 2.3.5 files](https://pypi.org/project/numpy/2.3.5/#files) |
| Pandas and scikit-learn | Pandas 2.3.3, scikit-learn 1.8.0 and SciPy 1.17.0 have Windows x64 wheels for both candidates. They were checked as optional interoperability evidence and remain outside application requirements. [Pandas files](https://pypi.org/project/pandas/2.3.3/#files) · [scikit-learn files](https://pypi.org/project/scikit-learn/1.8.0/#files) |
| Torch and CUDA | The official index publishes the pinned Torch 2.10.0+cu126 for 3.12 and 3.14 x64. Published sizes are 2,589,881,452 and 2,610,239,337 bytes respectively. The cached CUDA wheel is tagged for 3.10. A candidate CUDA install needs separate approval for the download and a new resource check. [Official PyTorch wheel index](https://download.pytorch.org/whl/cu126/torch/) |
| Transformers and Safetensors | Transformers 4.57.6, Hub 0.36.2, Tokenizers 0.22.2 and Safetensors 0.7.0 have compatible wheel metadata for both candidates. Transformers 4.57.6 still had published advisory entries and needs the separate applicability review before worker rollout. Wheel availability does not prove model startup. [Transformers package](https://pypi.org/project/transformers/4.57.6/) · [Safetensors files](https://pypi.org/project/safetensors/0.7.0/#files) |

## Approved Windows installation

| Check | Result |
| --- | --- |
| Official Windows x64 executable | `python-3.14.11-amd64.exe`, 33,396,784 bytes. Its SHA-256 matched Python.org's published `6151191bc5710e215e92edd214056313415330105e563c8028b78054539dabae`. Windows Authenticode returned `Valid` with `CN=Python Software Foundation, O=Python Software Foundation, L=Beaverton, S=Oregon, C=US`. The Windows package version was `3.14.11150.0`. |
| Per-user runtime files | The verified bootstrapper completed `/layout /quiet /norestart` with exit 0. The four release MSIs (`core`, `exe`, `lib`, `dev`) came from the official 3.14.11 x64 release directory and each had a valid PSF Authenticode signature. Windows Installer extracted them to `C:/Users/3ddev/AppData/Local/Programs/Python/Python314` with `/a /qn /norestart`, four exit codes of 0. The interpreter reported CPython 3.14.11 AMD64, build `28de0e3`, OpenSSL 3.5.10 and bundled pip 26.3. |
| Default interpreter and environment preservation | The administrative image leaves Python 3.14 unregistered and requires its explicit executable path. All 28 before and after observations matched in the installation user's context, including user and machine PATH and PATHEXT, launcher defaults and configuration, the original executables, and venv configuration and executable hashes. The saved installer-user snapshots show `python` selecting 3.10.6 and `py` selecting 3.12.3. In the restricted qualification shell both commands selected 3.10.6. |

CPython 3.14 is in upstream bugfix support. The ignored directory `backend/test-results/phase-12-7b/` contains the installer, per-MSI verification hashes and MSI logs, and the two identical environment preservation snapshots. On resumption the installer and four MSI hashes and PSF signatures were verified against the saved evidence, and the original runtime and venv file hashes still matched. [Official installer and checksum](https://www.python.org/downloads/release/python-31411/) · [CPython support status](https://devguide.python.org/versions/) · [Windows launcher selection](https://docs.python.org/3.14/using/windows.html#customizing-default-python-versions) · [MSI administrative installation](https://learn.microsoft.com/en-us/windows/win32/msi/administrative-installation)

## Reused Python 3.12 backend and image results

The compatibility environment is `backend/test-results/phase-12-7b/backend312/.venv`. Its inputs, resolved package inventory, Windows 3.14 wheel resolution and read-only hash comparison helper are ignored test artifacts. The first pip resolution selected seven newer transitive packages. The final run constrained those packages to the existing backend's versions. Of 52 candidate distributions, 50 matched the old environment exactly, and the two version differences were Pillow 12.3.0 → 13.0.0 and the interpreter's bootstrap pip 22.2.1 → 24.0. The API-only environment excludes optional CPU inference dependencies. No repository manifests or CI declarations changed. The bootstrap pip version is qualification tooling and needs separate advisory review before promotion.

The backend imported with AI disabled. The in-process app and a loopback Uvicorn process loading the existing application settings both returned 200 from health, 200 from OpenAPI and 401 for an anonymous catalogue request. All 28 OpenAPI paths and the canonical schema SHA-256 matched Python 3.10.6. Pillow 13.0.0 reported libwebp 1.6.0 and Psycopg used the same binary libpq 18.4.

| Evidence | Baseline and candidate result |
| --- | --- |
| Existing image and AI preprocessing regression tests | JPEG, PNG and WebP, unsupported-format rejection, corruption, size/pixel bounds, metadata stripping, dimensions, revision/source hashing and bounded hybrid preprocessing passed. |
| Historical holdout preservation | All 25 PNGs and 25 stored WebPs in each retained copy matched the original manifest. The copies were read only. |
| Historical byte compatibility | All 25 re-normalized WebP hashes, 25 dimensions, 25 vision prepared hashes and 25 CLIP input hashes matched the existing manifest on both runtimes. |
| Additional fictional uploads | Four orientation/alpha samples spanning JPEG, PNG and WebP produced the same normalized SHA-256 with each runtime. |

| Verification | Result |
| --- | --- |
| Legacy Python 3.10.6/Pillow 12.3.0 baseline | `pip check` passed. The 129 focused product, preprocessing, analysis, embedding and health tests passed. |
| Final constrained Python 3.12.3/Pillow 13.0.0 candidate | `pip check` passed. All 1,340 backend tests passed. Both baseline and final candidate runs emitted the existing Starlette TestClient/httpx deprecation warning. |
| Candidate lint and format | Ruff lint passed and all 156 files met the repository formatter. |

## Final Python 3.14.11 backend qualification

Resumption recovered five modified tracked files and this untracked report on `feature/full-system-integration` at `6899dc1`, with an empty index. The existing `backend/test-results/phase-12-7b/backend314/.venv` ran CPython 3.14.11 x64, OpenSSL 3.5.10, Pillow 13.0.0, libwebp 1.6.0 and Psycopg Binary with libpq 18.4. Its stored installation report matched 51 wheels to the pinned resolution URLs and SHA-256 digests. Of 52 installed distributions, 50 shared exact versions with the active backend. Pillow moved from 12.3.0 to 13.0.0 and bootstrap pip moved from 22.2.1 to 26.3. The optional inference packages were outside this environment. The saved first-pass run had 1,340 passing tests and two warnings.

Python 3.14 supplied new default phrases for HTTP 413 and 422. The saved schema diff showed exactly five affected response descriptions on export consultant query, export assessment and readiness availability. The interrupted change recovered the historical text but changed JSON field order on the readiness routes. The final route metadata replaces the generated descriptions in place with `Request Entity Too Large` and `Unprocessable Entity`. Regression assertions cover the five descriptions and their published field order.

The verifier's Python 3.14 `SyntaxWarning` came from a `return` inside its final cleanup block. The script now returns the accumulated exit status after cleanup. Mocked test cases cover successful cleanup, failed cleanup, logging restoration and sanitized failure output. A direct compile of the verifier and the final suite ran with `SyntaxWarning` treated as an error. [PEP 765](https://peps.python.org/pep-0765/)

| Verification | Result |
| --- | --- |
| In-process HTTP smoke | Both runtimes returned 200 for health and OpenAPI and 401 for anonymous catalogue access. Each schema contained 28 paths and 36 operations. The comparison used identical controlled settings, then the same local settings with vision disabled. |
| Canonical OpenAPI SHA-256 | Both runtimes matched the historical `d437e00863edece85158d99fad908150124efa2b76f3b790bdb5798f069a70a5` using sorted-key JSON. |
| OpenAPI HTTP response body SHA-256 | Both runtimes matched all 144,249 bytes from the clean `6899dc1` application on Python 3.10.6. The body hash was `8490d213b6a24c7bfbb7676b46fb2e7255e7bd4f1b3560651cdfdbe7ee46e11d`. |
| Historical image files | All 25 source PNGs and all 25 stored WebPs in each of the two retained holdout copies matched the manifest. |
| Historical normalization and preprocessing | On each runtime, 25/25 normalized WebP hashes, image dimensions, vision-prepared hashes and CLIP input hashes matched the historical manifest in each category. All four extra fictional JPEG, PNG and WebP samples produced their baseline normalized hashes. |
| Focused regressions | 243 passed on Python 3.10.6 and 243 passed on Python 3.14.11 across the export assessment, consultant, response and profile verifier suites. |
| Final backend suite | 1,342 passed on Python 3.14.11. The existing Starlette TestClient/httpx deprecation warning was the only warning in the final focused and full runs. |
| Static and dependency checks | Ruff lint passed, all 156 files met Ruff formatting, and `pip check` passed on both runtimes. Git whitespace checks passed with an empty index and HEAD at `6899dc1`. |

The sampled byte matches support preserving existing Storage objects, image fingerprints, analyses and embeddings at promotion. If a later dependency or runtime changes those bytes, investigate and version the affected normalization or preprocessing contract before generating new persisted vectors.

## AI boundary and preservation

The active backend and GPU worker still use Pillow 12.3.0. The GPU worker enforces exact package versions and the CLIP worker shares that gate. A patched GPU runtime needs a coordinated package-pin change after isolated validation. Review the Transformers and Filelock advisories and determine advisory coverage for the exact Torch CUDA build before qualifying the worker. Historical Phase 12.2 GPU inference evidence applies to the original environment. Phase 12.7B covered parent-side preprocessing, package metadata and driver inventory without candidate CUDA initialization, model downloads or inference. The reserved holdout was used for byte comparison only. The genuine authenticated Studio and embedding workflow, reliable cold start and frozen and representative evaluations retain their release gates. [Model and worker qualification history](phase-12-ai-product-understanding-verification.md) · [Phase 12.7 dependency review](phase-12-7-security-performance-integrity.md#dependency-and-secret-review)

The active backend, vision and external ONNX environments stayed in place. The 14 SQL migrations, versioned evaluation fixtures, model pins and repository data match HEAD. In-process and mocked checks used no live database, Storage, Auth or model-volume write path. Phase 12.7 supplies the retained live preservation checkpoint. Historical Auth attribution and hosted controls remain open. [Phase 12.7 live evidence](phase-12-7-security-performance-integrity.md#data-preservation-and-historical-auth-attribution)

## Migration and rollback after approval

1. Approve the Windows API result and the promotion change separately. Change the Pillow pin in `backend/requirements.txt` to 13.0.0 and retain the other direct backend pins. Reproduce the resolved Windows versions from the qualification evidence, resolve binary wheels for Linux, and review advisory status for the exact runtime, application transitive dependencies and bootstrap pip before promotion. Use the explicit executable of a side-by-side service environment. Align the supported Python declaration, Ruff target, backend README and deployment and CI guides with the approved runtime.
2. Set the backend job in `.github/workflows/ci.yml` to Python 3.14.11 after confirming the runner provides the patch version. Keep the pip cache keyed to both requirements files. Run the existing dependency, Ruff and Pytest checks on Ubuntu and repeat the Windows checks with the promotion dependencies. Verify the OpenAPI and fixture bytes on the deployment platform before switching the API process.
3. For a separately approved deployment, run the candidate service with explicit environment and ingress settings. Verify health, the schema, anonymous denial, authorized account and catalogue access, and image handling in the approved staging scope. Switch the API process only after those checks. Roll back by repointing to the prior explicit interpreter and dependency revision within the previously approved local scope. Retain both environments and the stored data. [Hosted controls](phase-12-7-security-performance-integrity.md#findings-and-disposition)
4. Keep the CUDA download and GPU runtime promotion separately gated. Recheck disk, RAM and VRAM before qualifying a new isolated worker. Resolve the 3.14 CUDA wheel and compatible NumPy pin, complete the worker advisory review, and verify the existing pinned artifacts. Test worker startup and offline model execution within the existing resource bounds before coordinating worker assertions and optional embedding pins.

## Changed files

```text
backend/app/api/protected.py
backend/app/api/routes/export_assessment.py
backend/app/api/routes/export_consultant.py
backend/scripts/verify_local_profile_runtime_access.py
backend/tests/test_export_response.py
backend/tests/test_verify_local_profile_runtime_access.py
docs/architecture/development-roadmap.md
docs/architecture/phase-12-7b-runtime-security-qualification.md
```

Suggested commit message `fix: preserve OpenAPI and qualify Python 3.14 backend`.
