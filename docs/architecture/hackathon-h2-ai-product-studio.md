# H2 · Genuine AI Product Studio and image analysis

14 December 2026, Asia/Colombo · `feature/hackathon-ai-product-studio` · baseline `a61f8c5`

**FULL PASS for the local H2 hackathon milestone.** The pinned OpenCLIP CPU runtime completed genuine offline inference and genuine authenticated Studio analysis. An ordinary signed-in owner reviewed the result, explicitly confirmed a correction, and reopened the saved analysis from the clean Studio URL. The private images and saved analysis passed owner, second-owner and anonymous access checks. The starting branch and working tree matched the expected H1 merge. [H1 environment](hackathon-h1-environment-integration.md) · [R4 runtime](functional-recovery-r4-ai-runtime.md) · [R5 owner workflow](functional-recovery-r5-ai-studio-vectors.md)

## Runtime and Studio integration

The retained checkpoint is `laion/CLIP-ViT-B-32-laion2B-s34B-b79K` at `1a25a446712ba5ee05982a381eed697ef9b435cf`. All six tracked artifact pins matched the cached files, including the 605,157,884-byte Safetensors file with SHA-256 `74813fbcdc750f235c9784c367ca1394d2a5c25eb0aac92761752ac239db7cff`. The isolated interpreter reported CPython `3.14.11`, Torch `2.13.0+cpu`, Transformers `5.10.1`, Hub `1.5.0`, Tokenizers `0.22.2`, Safetensors `0.8.0`, NumPy `2.3.5` and Pillow `13.0.0`. Its `pip check` passed.

Both existing OpenCLIP entry points required a CUDA wheel and device. Passing the retained CPU interpreter to the default worker would fail its package gate, and the v5 CUDA mode also hard-coded CUDA admission and transfers. The CPU option selects the pinned CPU wheel and device and reuses the v5 `CLIPTokenizer` and projected `pooler_output` adapter. It uses the existing pinned Safetensors loader, private image normalization and 224 px RGB CLIP preparation, prompt catalogue, normalized 512-dimensional projections, and bounded subprocess protocol. [CLIP documentation](https://huggingface.co/docs/transformers/model_doc/clip) · [Retained runtime assessment](phase-13-2-final-ai-security-qualification.md#dependency-security-and-candidate)

- The CPU worker has a Windows mutex, a 3,072 MiB entry floor and a 2,048 MiB post-import floor before weight loading. The offline command requires 4,096 MiB before artifact verification and again before dispatch. Offline CPU qualification defaults to a 120-second subprocess deadline and accepts `--timeout-seconds` from 24 through 120. Interactive subprocesses use 24 seconds. The FastAPI route caps the adapter call at 25 seconds inside the request budget. All runs use the same payload bounds, offline environment, artifact verification and cancellation cleanup.
- The existing owner-scoped Studio selects a private product photo, with upload and validation in Manage photos. It runs OpenCLIP for tentative category and pattern, derives a tentative palette from pixels, and returns an uncertainty reason or quality warning when warranted. Suggestions require owner review and explicit confirmation before catalogue updates. Materials, technique, origin, demand, pricing and compliance require evidence beyond the photo. English, Sinhala and Tamil use the existing Studio labels, with localized manual editing and matching availability guidance.
- Results use the existing protected analysis endpoints and persistence. `local-openclip-cpu-v5` identifies CPU results in saved analyses. The CPU mode registers no embedding encoder, the worker accepts only analysis in that mode, and the existing legacy profile source check rejects CPU analyses. A confirmed CPU result can update catalogue fields while matching remains unavailable. The existing `laion-vit-b32-paired-v1` rows, migrations, rights restrictions and frozen evaluation files received no edits. [Studio API and persistence contract](../api/product-ai-analysis-contract.md)

## Observed verification

| Check | Result |
| --- | --- |
| Offline deadline investigation | After a Windows restart the owner observed 4,840 MiB free in the admitted worker, Torch imported at 7.449 s, and the parent expired at 24.025 s. The last reported stage brackets the timeout within the Transformers import sequence. The original combined import marker leaves the exact import or native call unresolved for that run. The new trace distinguishes the model and tokenizer imports. In the passing run the `CLIPModel` import took 7.200 s and the tokenizer import took 2 ms. |
| Genuine offline runtime | PASS on the pinned CPU runtime with the 120-second bound and the fictional scarf. The two admission reads were 4,716 and 4,740 MiB. The worker reported 4,730 MiB at entry, 4,471 MiB before loading and 851 MiB peak working set. Checkpoint load took 332 ms, tokenizer initialization and the following check interval took 175 ms, and device placement took 13 ms. Image preparation and prompt tokenization took 47 ms in the worker. Image encoding took 256 ms, text encoding 247 ms and scoring 25 ms. The worker serialized the result at 10.470 s and the parent reaped it and closed pipes at 11.454 s. The command completed analysis in 11.506 s. It suggested `textile_fabric` and blue and yellow, abstained on pattern with `insufficient_evidence`, and reported usable image quality. This sample verifies real inference and preserves the need for owner review. Cache temperature and repeatability are unmeasured. |
| Focused backend | 110 Pytest cases passed across `test_hybrid_vision.py`, `test_local_vision.py`, `test_product_ai.py` and `test_product_embeddings.py`. Ruff lint and format passed. Pytest reported the existing Starlette TestClient/httpx deprecation warning. Coverage includes the bounded offline deadline, the interactive deadline, timeout and cancellation cleanup, timing allowlisting, memory admission, provenance, access and review behavior. |
| Focused frontend | 36 Vitest cases passed in the Studio unit and component suites. ESLint, TypeScript and the Next.js production build passed. |
| Controlled Chromium | One test passed at 375 px against the real Next.js routes with controlled Auth, product and analysis responses. It checked anonymous redirection, a selected photo, loading feedback, a recoverable failed attempt, the retry and manual edit actions, and clean-URL recovery of a reviewed CPU result with matching gated. It switched to Sinhala and Tamil and checked layout width. Auth, the image response and the saved result were fixtures. The first attempt used an incomplete image response fixture and passed after its HTTP headers matched the private image contract. The disposable frontend was stopped and the H1 listeners stayed up. |
| Live local dependencies | After the Windows reboot Docker Desktop and its engine were stopped. Starting Docker Desktop restored the six existing project containers and published ports. Auth health, Storage status and Mailpit info each returned HTTP 200. Two fresh disposable accounts confirmed through Mailpit and signed in with ordinary sessions. FastAPI created a fictional draft and stored two private WebPs, reaching product revision 3. |
| Live run admission and Chromium | The initial run deferred browser inference at 737 MiB available RAM. On 14 December, the operator resumed the same fixture after recovering 5.01 GiB of available RAM with ports 3000 and 8000 free. The runner recorded 4,829 MiB before browser and Next.js startup and 4,104 MiB after Next.js startup. The targeted CPU Studio test passed in 29.6 s with exit code 0. The Chromium run took 32.8 s and skipped two archived copies of the test. |
| Genuine authenticated inference | Both disposable owners recovered their accounts through Mailpit and signed in with ordinary sessions. The browser used the real Next.js sign-in and private photo routes, and FastAPI ran the pinned `cpu-v5` worker. The analysis POST for the second private photo returned HTTP 201 with provider `local-openclip-cpu-v5`. The saved result recorded a usable image and abstained on category, pattern and colours with `insufficient_evidence`. The live test used a fictional scarf image and made real Auth, analysis, review and confirmation requests without response interception or mocked inference. |
| Owner confirmation and persistence | The owner supplied blue and yellow for the known fictional colours and saved review revision 1. The catalogue stayed at revision 3 until explicit confirmation returned HTTP 200. The authoritative product reread showed the change from brown to blue and yellow at revision 4. The saved values record `human_confirmed` and `user_provided`. |
| Saved recovery and isolation | Reopening the clean Studio URL recovered the same confirmed analysis ID, model and confirmed revision 4. Matching was shown as unavailable and the generation button was absent. Both stored photos, the analysis recovery endpoint and the saved analysis by ID each returned HTTP 200 to the owner, 404 to the second signed-in owner and 401 to an anonymous client. Owner responses included `no-store`, and both photos had the WebP MIME type and file signature. |

The ignored local evidence includes `backend/test-results/h2/live-evidence.json`, `backend/test-results/h2/chromium.log` and screenshots of the result and confirmation dialog under `frontend/tests/products/test-results/studio/live/`. The saved analysis, browser assertions and status matrix establish the outcome without another inference run.

PR #39, GitHub Actions run #57 exposed two deadline tests that reached the Windows-only admission check on Ubuntu. The tests now mock the qualification script's platform predicate and assert the 120-second default, the explicit 90-second override and the independent 24-second interactive deadline. A regression test verifies that the CLI still rejects unsupported hosts.

## Remaining release gates

The single successful Windows CPU browser journey verifies the local workflow and its abstention and confirmation behavior. Repeatability, cold-start behavior and representative image quality still require qualification. CPU matching and pair generation remain disabled pending image and text vector parity and ranking against `laion-vit-b32-paired-v1` or approval of a separately versioned profile. CUDA qualification, fresh genuine vector persistence, the frozen holdout, independent model quality evaluation and hosted deployment and isolation keep their existing gates. Vision remains disabled by default. [R4 release gates](functional-recovery-r4-ai-runtime.md) · [R5 embedding provenance and release gates](functional-recovery-r5-ai-studio-vectors.md) · [Production qualification](phase-13-2-final-ai-security-qualification.md)

## Start and verify on an admitted host

1. Close nonessential applications or use a Windows host with more free RAM. Run the CPU preflight from `backend/`. Keep the existing app and worker environments separate. The command uses the retained CPU interpreter and commit-named model cache by default. Use `--python` and `--model-dir` for the same verified artifacts in another local checkout. Capture the host samples, stage timings and peak memory, and review actual category, pattern, colours and abstentions before enabling Studio.

   ```powershell
   .\.venv314\Scripts\python.exe -B -m scripts.qualify_clip_candidate analysis --cpu --timeout-seconds 120
   ```

2. Once offline inference succeeds, verify the established local Auth, Mailpit and private Storage services using H1. The Windows gateway and Mailpit must respond at `127.0.0.1:54321` and `127.0.0.1:54324`. Start FastAPI from the same backend terminal as the H1 process-only configuration, adding the CPU settings below. Existing credential handling still applies. Keep vision disabled in the normal startup profile.

   ```powershell
   $env:CEYLON_LOCAL_VISION_ENABLED = 'true'
   $env:CEYLON_LOCAL_VISION_RUNTIME = 'cpu-v5'
   $env:CEYLON_LOCAL_VISION_PYTHON = (Resolve-Path '.\test-results\phase-13-2\candidate-cpu\Scripts\python.exe').Path
   $env:CEYLON_LOCAL_VISION_MODEL_DIR = (Resolve-Path '..\research\local\hybrid-evaluation\cache\1a25a446712ba5ee05982a381eed697ef9b435cf').Path
   .\.venv314\Scripts\python.exe -B -m scripts.run_local_api --product-storage
   ```

3. Start or reuse the H1 frontend and measure RAM again with the signed-in Studio and one Chromium instance open. Use a disposable artisan account and a fictional textile image with an approved source. Open or create the draft, upload a valid photo in the editor, select it in Studio and analyze it. Review the actual photo and suggestions, correct or reject a faulty match, save the review and explicitly confirm. Reopen the clean Studio URL and compare the saved analysis ID and the authoritative product revision and values. Verify a private image and the analysis are denied to a second signed-in owner and to an anonymous context. Exercise a recoverable error and check the manual edit link. Use the existing `studio.spec.ts` with `CEYLON_STUDIO_RUN=cpu` and its disposable two-photo scarf fixture for the repeatable analysis, revision and recovery checks. CPU confirmation is independent of embedding generation. To resume this checkout's existing fictional fixture, use the ignored H2 runner from `backend/` in a Windows PowerShell terminal with Docker engine access. With ports 3000 and 8000 free, it recovers the two disposable logins via Mailpit, starts the app processes, runs the CPU Studio browser test, and checks the saved analysis for the owner, another owner and an anonymous client.

   ```powershell
   .\.venv314\Scripts\python.exe -B -c "import runpy; runpy.run_path('test-results/h2/verify-live.py', run_name='__main__')" --resume
   ```

4. Before enabling any CPU pair writes, establish image and text vector parity and ranking against the retained profile, or review a separately versioned compatible storage design. Keep CUDA and the frozen scorer out of this CPU demo run. [Embedding provenance and release gates](functional-recovery-r5-ai-studio-vectors.md#runtime-and-vector-provenance)

Focused commands from the corresponding application directories:

```powershell
# backend
.\.venv314\Scripts\python.exe -B -m pytest -q tests/test_hybrid_vision.py tests/test_local_vision.py tests/test_product_ai.py tests/test_product_embeddings.py
.\.venv314\Scripts\python.exe -B -m ruff check .
.\.venv314\Scripts\python.exe -B -m ruff format --check .

# frontend
npm.cmd test -- --maxWorkers=1 tests/unit/product-studio.test.ts tests/components/product-studio.test.tsx
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
# Local controlled browser harness under ignored test-results
$env:CEYLON_READINESS_BROWSER_PORT = '3101'
npm.cmd run test:e2e -- --config tests/products/test-results/h2.playwright.config.ts
# Set CEYLON_STUDIO_PRODUCT_ID, CEYLON_STUDIO_EMAIL and CEYLON_STUDIO_PASSWORD for the disposable fixture.
$env:CEYLON_PRODUCTS_BROWSER = '1'
$env:CEYLON_STUDIO_RUN = 'cpu'
npx.cmd playwright test --config playwright.products.config.ts studio.spec.ts --grep 'persists genuine analysis'
```
