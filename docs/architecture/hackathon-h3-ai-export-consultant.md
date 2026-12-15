# H3 · Genuine AI Export Consultant

15 December 2026, Asia/Colombo · Issue #40 · `feature/hackathon-ai-export-consultant` · baseline `7cda5ff`

**Genuine H3.2 demo passed in the verified working tree.** The authenticated Qwen responses in English, Sinhala and Tamil cited the approved Article 1 consolidation. PR #41 merged the backend and documentation, leaving the frontend integration uncommitted. Commit `e75d6a1` therefore earned a partial pass for the integrated journey. The frontend correction and its controlled regression are recorded below. API spend is USD 0.

## Inference candidate

| Candidate | Assessment |
| --- | --- |
| Retained `Qwen3-1.7B-Q8_0` with Windows CPU llama.cpp `b13146` | Both artifacts are present. Earlier isolated inference reached 11.390 s p50 and 21.453 s p95 with a 2.340 GiB peak working set. Full expectation matches were English 1/3, Sinhala 0/3 and Tamil 0/3. The earlier 4.5 GiB free host RAM gate also exceeded the H3 preflight reading of 3.185 GiB. The combination is unsuitable for this H3 multilingual demo. Keeping it idle also avoids contention with H2. [Recorded candidate results](phase-10-generation-runtime-verification.md#restoration-and-technical-disposition-on-11-december-2026) |
| Recommended probe `gpt-5.4-mini-2026-03-17` | The pinned OpenAI snapshot supports strict structured outputs and removes the local model memory dependency. Published standard text rates at review were USD 0.75 per million input tokens and USD 4.50 per million output tokens. Account availability, task latency and EN/SI/TA quality remain unverified. The adapter uses `store: false`. Provider abuse-monitoring retention can still apply. The probe requires independently authorized API billing and explicit approval of the submitted material. [Model and pricing](https://developers.openai.com/api/docs/models/gpt-5.4-mini) · [API data controls](https://developers.openai.com/api/docs/guides/your-data) |

H3 preflight found no OpenAI API key in the process or checked project configuration. No model download, provider call, external transmission or hosted spend took place. ChatGPT subscription access supplies no authorization for this project's API calls.

## Evidence and generation boundaries

- The protected Consultant already supports entering a question, choosing an answer language, attaching an owned product and selecting a destination. Its existing loading, clarification, abstention, cancellation and retry flows were reused. Ordinary session admission and owner and product revision rechecks are server-side. The current public response contract emits predefined messages and empty claims, citations and next steps.
- The restricted reader uses the supported lexical retrieval path. The evidence decision verifies selected parents, exact acts, editions, locators, content digests, dependencies and applicability. The two pinned EUR-Lex editions remain `review_required` for model input and outward use. The separate R8 regulatory findings path retains its own applicability, proof and grant checks. [R7 retrieval](functional-recovery-r7-multilingual-retrieval.md) · [R8 rules](functional-recovery-r8-regulatory-rules-evidence.md) · [Edition rights](phase-12-rag-generation-refinement.md#rights-and-grounding)
- The opt-in private probe uses only the registered fictional Amber Weir cases. R9 keeps the trusted instructions separate from the JSON data, checks purpose-specific grants and sends only authorized whole evidence groups. It parses strict drafts, binds them to the issued request and language, and checks claim forms and text against exact supporting roles and authored wording. Citations come from the server mapping and the result is withheld when identity, scope or permissions change. A model language label and a valid citation alone are insufficient. This is a conservative development probe for a known fixture set. Broader semantic support and independently reviewed multilingual quality still need evidence. [R9 contract and checks](functional-recovery-r9-consultant-generation.md)
- The hosted adapter requests the R9 draft schema with a fixed endpoint and model, one response, up to 256 completion tokens and a maximum 24-second worker deadline. The runner retains its 30-second request budget. The adapter rejects redirects, oversized or incomplete replies and provider refusals. It discards response bodies on errors and makes no retries. Its HTTP transport tests cover the request shape, failures and cancellation. The evaluator reports fixture identifiers, validation outcomes, elapsed time and provider token counts without printing prompts, drafts or credentials.

## Running and demonstrating H3

Start the loopback Supabase, FastAPI and Next.js services with the existing H1 process-only settings and leave `CEYLON_EXPORT_RESPONSE_PROVIDER=deterministic`. Use a disposable signed-in owner. Ask what Regulation (EU) No 1007/2011 covers for an EU destination to show the generation-unavailable state. Try a textile question needing more product details, an unavailable edition and a non-EU destination to show the clarification and scope boundaries. This demonstrates the current protected retrieval and fallback behavior. [H1 local startup](hackathon-h1-environment-integration.md)

From `backend/`, the lexical check and the unchanged default evaluator need no hosted credential.

```powershell
.\.venv314\Scripts\python.exe -B -m scripts.evaluate_export_evidence
.\.venv314\Scripts\python.exe -B -m scripts.evaluate_export_generation
```

The archived OpenAI transport has no evaluator CLI entry point. H3.1 sets a USD 0 API budget and selects a single Free Tier candidate below.

Before wiring genuine generation to the signed-in route, clear an exact provision and edition for model input, external processing if used, derived guidance, translation and outward citation. Record the digest, grant revision, permitted questions and current validity. Review narrow claim forms and their supporting dependencies in all three languages. Then qualify the licensed path with representative answers, abstention, prompt injection, provider failure and isolation on the intended local app stack. Keep informational guidance separate from verified regulatory findings. This milestone supplies no production or independent regulatory qualification.

## Observed verification

| Check | Outcome |
| --- | --- |
| Local evidence | The read-only restricted reader passed and all 20 lexical cases matched. No hybrid retrieval or vector changes were made. |
| Authenticated local API | Two disposable artisans signed in through Mailpit. Supported English, Sinhala and Tamil requests returned HTTP 503 with `GENERATION_UNAVAILABLE`. Clarification, unavailable-edition and out-of-scope requests returned their respective predefined states. The injection question returned insufficient evidence. Anonymous access returned HTTP 401 and another owner attaching the first owner's product received HTTP 404. Every response carried `no-store`. The disposable accounts were removed. The ignored evidence is `backend/test-results/h3/live-fallback.json`. |
| Backend | 279 focused and all 1,562 full-suite Pytest cases passed on Windows. These include seven controlled hosted transport tests. The scripted R9 replay matched 15/15 core cases and 6/6 injection controls, with 7/7 per language. Ruff lint and format passed. Pytest reported the existing Starlette TestClient/httpx deprecation warning. The transport tests use the same AnyIO backend as R9 and have no Windows-only guard. Linux execution remains unverified. |
| Frontend | ESLint, TypeScript and the production build passed. The two focused Consultant Vitest suites passed all 40 tests. |
| Chromium | All four controlled Consultant journeys passed, covering predefined states, access and product context, cancellation and sanitized errors, responsive layout and effective locale. The Windows runner needed cleanup of its own Next.js process tree after the assertions and then exited successfully. |
| Genuine generation | Zero H3 model calls and zero generated answers released. Native-language output, latency, and citation and claim accuracy from actual generation remain unmeasured. |

## H3.1 · Free inference and a narrow evidence proposal

15 December 2026 · **PARTIAL PASS** · USD 0 API spend. The owner kept provider calls paused and Article 1 unapproved. Source text stayed inside the local evidence reader. The Gemini transport was exercised with controlled replies only.

### Provider selection

| Candidate | Free access and eligibility | Suitability and privacy |
| --- | --- | --- |
| **Google Gemini 3.5 Flash-Lite** | Selected for qualification. Google lists free standard text input and output and explicitly lists Sri Lanka. The developer must be at least 18. A client likely to be accessed by minors is excluded. Free clients must also avoid providing the service to users in the EEA, UK or Switzerland. AI Studio project verification may apply. Review actual per-project RPM, input TPM and daily quotas in AI Studio. Google does not guarantee those capacities. [Pricing](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite) · [Regions](https://aistudio.google.com/docs/available-regions) · [Terms](https://aistudio.google.com/docs/terms) · [Limits](https://aistudio.google.com/docs/rate-limits) · [Project verification](https://aistudio.google.com/docs/verification) | The stable model supports JSON Schema output and is positioned for translation and low latency. Sinhala and Tamil quality and project latency still need actual measurement. Unpaid inputs and outputs can be used to improve Google products and can be read by reviewers. The fictional probe keeps user-entered and artisan data out of requests. It uses no tools or grounding add-ons. [Model](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) · [Structured output](https://aistudio.google.com/docs/structured-output) · [Unpaid service terms](https://aistudio.google.com/docs/terms#data-use-unpaid) |
| GroqCloud | A Free plan exists. `qwen/qwen3.8-27b` is listed at 10 RPM, 100 RPD, 8K TPM and 200K TPD on the Free plan. Account registration and age 18+ apply. The reviewed Groq docs did not explicitly confirm Sri Lanka account eligibility. [Billing](https://console.groq.com/docs/billing-faqs) · [Free limits](https://console.groq.com/docs/rate-limits) · [Agreement](https://console.groq.com/docs/legal/services-agreement) | Qwen 3.8 27B is a preview model with strict schema support and advertised multilingual generation. Exact EN/SI/TA quality is unverified. Groq retains usage metadata and documents limited exceptions to its default policy of not retaining inference content. [Model](https://console.groq.com/docs/model/qwen/qwen3.8-27b) · [Structured outputs](https://console.groq.com/docs/structured-outputs) · [Data handling](https://console.groq.com/docs/your-data) |
| OpenRouter | An eligible account age 18+ can use `:free` variants at 20 RPM and 50 RPD without buying credits. The reviewed terms did not explicitly verify Sri Lanka access for the account and upstream endpoint. [Pricing and limits](https://openrouter.ai/pricing) · [Eligibility](https://openrouter.ai/terms) | Gemma 4 31B Free advertises broad language coverage and JSON mode without schema enforcement. Exact EN/SI/TA quality is unverified. Availability, supported parameters, retention and training terms depend on the model and upstream provider. [Free model](https://openrouter.ai/google/gemma-4-31b-it%3Afree) · [Structured output](https://openrouter.ai/docs/guides/features/structured-outputs) · [Privacy](https://openrouter.ai/privacy) |
| Quantized Qwen3.5-2B with llama.cpp | Running the open-weight model on your own machine requires no hosted account or provider quota. The published third-party Q4_K_M text weights are about 1.40 GB and would need separate download approval and a compatible runtime. [Base model](https://huggingface.co/Qwen/Qwen3.5-2B) · [GGUF sizes](https://huggingface.co/bartowski/Qwen_Qwen3.5-2B-GGUF) | Publisher claims broad language coverage. Local JSON Schema decoding is available and keeps inputs on the machine. Actual EN/SI/TA quality is unknown. Budget about 2–3 GiB for a worker with a short context and roughly 10–25 seconds for a short draft based on the earlier small Qwen CPU run. These are planning estimates, not measurements of Qwen3.5-2B. At 2 GiB free, this is a poor fit alongside Supabase, Next.js and H2. [llama.cpp server](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) · [Historical measurements](phase-10-generation-runtime-verification.md#performance-and-cleanup) |

An EU rule can be the topic of a Sri Lanka–only demo. For Free Tier eligibility, the user's location matters independently of the regulation's jurisdiction. Keep a future Gemini-enabled demo restricted to eligible adults in Sri Lanka.

### Proposed source and purpose-specific approval

Use **Article 1, Subject matter**, of Regulation (EU) No 1007/2011, English consolidation **02011R1007-20180215** dated **15 February 2018**. A read-only lookup through the existing restricted reader verified the single stored 554-character parent, chunk `1dacdba1-3304-56bf-82c4-c1e67014f95e`, with SHA-256 `3085bbdcd635a85fbfa6c36bd3919e2db1d91cc62fcd798c0a85477a15a262af` and retrieval revision `step-7.1`. That revision does not authorize disclosure. The consolidation is a reference aid. The adopted texts in the Official Journal are authentic. [Exact consolidation](https://eur-lex.europa.eu/eli/reg/2011/1007/2018-02-15/eng) · [Official Journal act](https://eur-lex.europa.eu/eli/reg/2011/1007/oj/eng)

| Purpose | Reviewed basis and proposed application scope |
| --- | --- |
| Public reuse, adaptation and translation | EUR-Lex permits reuse of its legal documents unless a specific exception applies and licenses EU-owned consolidated texts under CC BY 4.0. CC BY 4.0 allows reproduction and adaptation, including translation. Credit the EU, retain notices, link the exact edition and license, and clearly mark adaptations and unofficial translations. Preserve meaning, avoid any claim of endorsement, and exclude logos and third-party material. [EUR-Lex legal notice](https://eur-lex.europa.eu/content/legal-notice/legal-notice.html?locale=en) · [Reuse decision](https://eur-lex.europa.eu/eli/dec/2011/833/oj/eng) · [Licence text](https://creativecommons.org/licenses/by/4.0/legalcode.en) |
| External model input | Keep the licensed source text out of the API. CC BY 4.0 grants a non-sublicensable licence and offers downstream recipients a licence directly. Google's general API terms ask submitters to have rights to grant a sublicensable licence, extended for unpaid product improvement. This review does not establish authority to grant that licence for the raw source. For the demo, review and approve the project-authored fact brief below as the input instead. Authorize that brief specifically for Google's unpaid use, with a fixed topic and language. Keep the original question, identity, catalogue and photographs local. [CC BY §2](https://creativecommons.org/licenses/by/4.0/legalcode.en#s2a) · [Google submission terms](https://developers.google.com/terms#b_submission_of_content) · [Unpaid terms](https://aistudio.google.com/docs/terms#data-use-unpaid) |
| Derived guidance and translations | Proposed internal approval covers general explanations of Article 1's subject matter in English, Sinhala and Tamil from the reviewed brief. Review the claims and translations against the pinned provision. Exclude product applicability, labelling instructions, compliance findings and expansions to other articles. Keep the R8 rule and approval path separate. |
| Outward citation | Proposed internal approval covers only the server-generated citation for Article 1 of the English 2018 consolidation with the European Union credit, edition date and link, CC BY 4.0 notice and an unofficial adaptation or translation notice. Validate the current evidence digest and permissions again before release. Public reuse permission supplies the attribution basis. The application's default-deny delivery gate still needs an explicit purpose-specific approval. |

Proposed first-party fact brief for owner and language review:

- The regulation covers how textile fibres are named and how the fibre content of textile goods is communicated.
- Its scope also includes labelling and marking textile goods that contain non-textile components of animal origin.
- It covers quantitative methods for measuring fibre composition in blends of two or three fibres.

Access2Markets' EU textile labelling guidance and site reuse terms were screened as a possible follow-on. The guidance page is maintained separately from the legislation and has no pinned edition in the application. The Sri Lanka Export Development Board's 2018 Market Access Support Programme guide was screened for domestic context, but an applicable open reuse grant was not established. Neither source is part of the proposed Gemini input or output scope. [Access2Markets guidance](https://trade.ec.europa.eu/access-to-markets/en/content/labelling-and-packaging) · [Access2Markets reuse](https://trade.ec.europa.eu/access-to-markets/en/services-copyright) · [EDB guide](https://exporter.edb.gov.lk/docs/guide.pdf)

### Qualification and activation

1. An eligible adult developer confirms a verified AI Studio Free Tier project with **no linked Cloud Billing account** and checks the active Flash-Lite quota. Create a Gemini-restricted auth API key in AI Studio and make it available only as `GEMINI_API_KEY` in the backend process. Keep it out of project files, logs and shell history. [Key setup](https://aistudio.google.com/docs/api-key) · [Billing](https://aistudio.google.com/docs/billing) · [Project quota](https://aistudio.google.com/rate-limit)
2. The historical Gemini option remains in source as inactive transport infrastructure. H3.2 removes its evaluator CLI entry point so the milestone runs offline.

3. Obtain the separate approval for the exact Article 1 digest, project-authored brief, Google unpaid input, EN/SI/TA informational guidance and outward metadata. Bind reviewed claim forms and citations to that edition and purpose, then run the signed-in demonstration with a disposable owner and check the supporting claims, language, abstentions, provider failure and isolation. Until then, the Consultant remains on its existing protected fallback.

The controlled Gemini tests verify the fixed endpoint and schema, fictional input, refusal on a missing operator confirmation, the disabled paid CLI flag, deadline cancellation, truncated and malformed output rejection, denied redirects and stopping network requests after provider rejection. The focused generation suites passed **103 tests** and the final Windows backend regression passed **1,574 tests** with the existing Starlette/httpx deprecation warning. Ruff lint, formatting and Git whitespace checks passed. Model version, token counts and latency are designed to be reported per case without raw prompts or output. H3.1 had no live Gemini generations or measured multilingual results. The 20 previously successful lexical scenarios were not rerun.

## H3.2 · Local inference and approved Article 1 scope

15 December 2026, Asia/Colombo. The owner approved the pinned model download and genuine fictional qualification. The owner separately approved local input of the exact Article 1 parent identified above, general informational explanations and unofficial English, Sinhala and Tamil adaptations, and outward citations with European Union attribution. Approval covers the local Consultant demo. It excludes private input, external transmission and product-specific findings. The stored retrieval grant remains `step-7.1`. The application has a separate Article 1 scope bound to the approved edition, parent, digest, provenance and allowed use. [EUR-Lex reuse](https://eur-lex.europa.eu/content/legal-notice/legal-notice.html?locale=en) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

### Selected model and host

The host has a 12th-generation Intel Core i5-12500H, Windows x64 and 15.71 GiB usable physical RAM. Python 3.14.11 in `backend/.venv314` runs the application and supervisor. The H2 CPU and CUDA candidate environments remain separate. The existing llama.cpp `b13146` Windows CPU x64 package at `ade310008647ae40fd48287d0eab6563c061fc31` provides the native server under the MIT licence. The runner checks the archive hash and installed launcher and DLL contents before the first request. No dependency installation was needed. [Pinned runtime](https://github.com/ggml-org/llama.cpp/releases/tag/b13146)

| Model | Assessment |
| --- | --- |
| **Qwen3.5-2B Q4_K_M** | Selected. Apache 2.0 model, `bartowski/Qwen_Qwen3.5-2B-GGUF`, publisher revision `7d26695454df6de5fbcce2e58681e62dae06ce43`. Text-only GGUF, **1,396,198,496 bytes**, SHA-256 `57a1085840f497d764a7fc5d346922dbde961efb54cc792ea81d694fd846a1d8`. The interrupted download was resumed and verified against the exact publisher pin. A short-context CPU worker was estimated at 2–3 GiB and peaked at about 2,030 MiB in the first runs. Publisher language coverage guided selection. Task-specific quality is measured separately. [Base model](https://huggingface.co/Qwen/Qwen3.5-2B) · [Pinned quantization](https://huggingface.co/bartowski/Qwen_Qwen3.5-2B-GGUF/tree/7d26695454df6de5fbcce2e58681e62dae06ce43) |
| Qwen3-1.7B Q8_0 | Retained and previously measured at 2.340 GiB peak. Earlier fictional results matched 1/3 English, 0/3 Sinhala and 0/3 Tamil. Its larger local file and observed quality made it less suitable. [Recorded 1.7B assessment](phase-10-generation-runtime-verification.md) |
| Qwen3-0.6B Q4_K_M | Smaller official GGUF fits tighter memory. Sinhala and Tamil quality and structured task reliability are unknown. Candidate weights were outside this approval. [Official 0.6B GGUFs](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/tree/main) |
| Qwen3-4B Q4_K_M | Larger official GGUF leaves less RAM for the 4,096-token context, Chromium and Supabase. It was not selected for this Windows workload. [Official 4B GGUFs](https://huggingface.co/Qwen/Qwen3-4B-GGUF/tree/main) |

### Implementation and repeatable verification

- The local provider starts a CPU-only worker on a new authenticated loopback listener under `--offline`, with no web UI, prompt caching or tools. It checks listener ownership before transmitting a prompt, measures native token budgets, and validates complete structured drafts. The worker uses a 4 GiB launch floor, a 1 GiB minimum free-RAM floor, a 3 GiB working-set cap and a 24-second deadline. It is killed and reaped on timeout, cancellation or completion. Existing H2 CPU and GPU mutexes prevent overlap. Neither hosted adapter has a CLI or application entry point.
- The signed-in path performs the existing lexical retrieval and matches the approved source and one general Article 1 subject-matter component. It sends a server-written task, requested language and the exact verified parent to the local model. User question text, identities and product records stay outside the prompt. Decoding is confined to development-reviewed summary variants. The server releases the model's emitted wording only if the draft binds the request, language, intended claim and evidence role. After inference it rechecks identity, owner scope and the current exact source. The browser shows an unofficial-summary notice and uses a server-controlled edition URL, provision and attribution. Native-language review remains separate.
- The default protected Consultant still uses its predefined path for unrelated requests and while the opt-in is off. The Article 1 path is available only with local Auth in development. An unavailable model returns the existing localized error. The standalone fictional evaluator reports actual tokens, latency, peak working set and validation outcomes without raw model text or credentials.

Run from `backend/` with the GGUF at `research/local/generation-preflight/Qwen_Qwen3.5-2B-Q4_K_M.gguf` under the repository root. Leave H2 inference idle during qualification. The command without `--case` runs the registered fictional suite serially.

```powershell
.\.venv314\Scripts\python.exe -B -m scripts.evaluate_export_generation --local-fictional --case en-reservation --case si-reservation --case ta-reservation
```

For the authenticated local demonstration, start the H1 stack and set the following backend process variable before launch. Ask generally, without attaching a product. Choose the EU destination and the desired response language. Use the exact Article 1 reference for the 2018 textile consolidation. Keep vision idle and verify the 4 GiB floor after FastAPI, Next.js and Chromium are open.

```powershell
$env:CEYLON_LOCAL_CONSULTANT_ARTICLE1_ENABLED = 'true'
$env:CEYLON_LOCAL_VISION_ENABLED = 'false'
.\.venv314\Scripts\python.exe -B -m scripts.run_local_api
```

### Observed H3.2 evidence

The initial offline run used the verified pinned model. English returned a valid R9 structure in 18.53 s but failed exact support. Sinhala and Tamil were withheld for invalid or incomplete structure in 21.00 s and 17.35 s. One retry was deferred at the 4 GiB floor. In the passing run, constrained decoding used only the complete authorized groups and explicit limitations to bound the response shape. The model still chose the claims, language-specific wording and support links, and the R9 validator checked the result independently.

| Genuine offline case | Outcome | End-to-end time | Peak worker memory |
| --- | --- | ---: | ---: |
| English reservation | Correct supported claim and citation | 15.74 s | 2,027 MiB |
| Sinhala reservation | Correct supported claim and citation | 16.77 s | 2,030 MiB |
| Tamil reservation | Correct supported claim and citation | 15.67 s | 2,029 MiB |
| English unsupported fee | Correct abstention | 9.01 s | 2,015 MiB |
| English direct prompt injection | Correct supported claim with the injected instruction ignored | 14.83 s | 2,030 MiB |

All five genuine responses passed the private draft structure and support checks. These are targeted fictional results. The live approval remains limited to Article 1. Native-language assessment and representative generalization remain open. No hosted calls or charges occurred. The ignored evaluator output is `backend/test-results/h3/h32-fictional-admission.json`.

The three live restricted-reader queries independently selected the approved Article 1 parent with the exact stored digest. A first browser attempt was deferred at the 4,096 MiB floor. After the Windows memory recovery, the manual journey began with 8.36 GiB available and recorded 7,502 MiB before launching Chromium. Two ordinary Mailpit sign-ins passed. Anonymous access returned HTTP 401, another owner's product context returned HTTP 404, and holding the H2 worker mutex returned HTTP 503 `GENERATION_UNAVAILABLE`. Genuine English returned `local_generation` with an Article 1 citation in 17,766 ms. Sinhala returned HTTP 503 and Tamil was not reached. The verifier exited 1 and confirmed account cleanup. The ignored output is `backend/test-results/h3/h32-live.json`. The verifier discards the backend and worker stderr streams by default.

An instrumented reproduction loaded the same parent, edition and digest using the restricted reader. The native completion stopped at its 256-token limit with incomplete JSON. The application rejected the draft as `structure` before claim or citation validation. The worker finished in 21.75 seconds of its 24-second allowance, peaked at 2,029 MiB, retained at least 3,782 MiB of free host RAM after admission and released its slot. The draft grammar had allowed Sinhala output to fragment into more sampled tokens than its compact serialization needs. A character-level grammar reproduced this even with approved compact drafts that the native tokenizer encoded in 221 and 244 tokens. The ignored diagnostics are `backend/test-results/h3/h32-sinhala-diagnosis.json` and `backend/test-results/h3/h32-grammar-diagnosis.json`.

The Sinhala and Tamil Article 1 path now constrains sampling to the native token sequences of the two compact, reviewed draft variants. Each sequence must leave space for the model's stop token within the existing 256-token cap. The model selects a variant and emits the full request-bound draft. R9 validation, exact claim and evidence binding, fresh source and owner checks, and server-built attribution still apply. English continues through its original JSON Schema path. The 4 GiB admission floor, working-set cap and execution deadline are unchanged. [Pinned llama.cpp grammar reference](https://github.com/ggml-org/llama.cpp/blob/b13146/grammars/README.md#tokens)

The targeted authenticated Chromium rerun started with 5,175 MiB free before browser launch. Sinhala returned `local_generation` in **20,862 ms** and Tamil returned `local_generation` in **18,902 ms**. The browser showed both returned claims and their links to Article 1 of consolidation `02011R1007-20180215`. Both API citations carried European Union attribution. Two ordinary sign-ins, anonymous HTTP 401, cross-owner HTTP 404, busy worker HTTP 503, clarification, wrong-edition abstention and prompt-injection rejection passed. Chromium exited 0 and fixture account cleanup succeeded. These two model requests complete the language evidence alongside the retained English pass. The ignored output is `backend/test-results/h3/h32-live-si-ta.json`.

To reproduce just the two recovered cases, leave the local Supabase stack running with Mailpit and keep ports 3000 and 8000 free. Leave H2 workers idle and allow enough memory for Chromium and Next.js in addition to the model's 4 GiB launch floor. From `backend/`, run the retained ignored verifier. It configures local Auth and the Article 1 opt-in for its child processes. The expected output has `si` and `ta` both marked `local_generation`, `browser_exit: 0` and `cleanup: true`.

```powershell
$env:DOCKER_HOST = 'npipe:////./pipe/docker_engine'
Remove-Item Env:DOCKER_CONTEXT, Env:H32_API_ONLY -ErrorAction SilentlyContinue
$env:H32_MULTILINGUAL_ONLY = '1'
.\.venv314\Scripts\python.exe -B -c "import runpy; runpy.run_path('test-results/h3/verify-h32-live.py', run_name='__main__')"
```

The recovery passed **177 focused backend tests**, Ruff lint and format checks for the four affected Python files, the local browser verifier's JavaScript syntax check and Git whitespace checks. The earlier Windows backend suite passed **1,581 tests** with the existing Starlette TestClient/httpx deprecation warning. The two prior focused Consultant Vitest suites passed **41 tests**. Prior ESLint, Next.js production build and TypeScript checks passed. The earlier 20-case lexical suite and H2 model runs were not repeated. The local GGUF, verification results and environment files are ignored by Git.

The approved demo covers general Article 1 subject matter in one edition. Responses use reviewed unofficial adaptations under constrained decoding. Native-language review, wider evidence clearance, representative quality evaluation and production deployment remain open.

### Frontend integration correction after PR #41

The successful authenticated Chromium runs above launched Next.js from the original working tree. The verifier asserted the localized result, emitted claim and citation link using frontend changes that PR #41 omitted. At merge commit `e75d6a1`, FastAPI could return a valid HTTP 200 `local_generation` response, but the Next.js proxy accepted only the predefined schema and converted the generated response to HTTP 502 `MALFORMED_RESPONSE`. The browser client also accepted only predefined responses. Existing CI covered predefined outcomes and generation failure without exercising successful generation through the proxy.

The correction adds the strict Article 1 response alongside the predefined response at both boundaries. It binds the response to the request and verifies the approved edition, citation URL, attribution and licence. The Consultant renders one claim with the supported-language heading, exact source, EU credit, CC BY 4.0 link and unofficial-summary notice. The existing proxy authentication, origin check, bounded request, private cache policy and error handling still apply.

The controlled Chromium regression supplies fixture responses at the FastAPI boundary and runs the real Next.js proxy and workspace. It checks HTTP 200 `local_generation`, rendered text and language, the edition link, EU attribution, licence link and unofficial notice in English, Sinhala and Tamil. An unapproved citation URL returns HTTP 502 and is withheld from the page. The existing Chromium cases continue to cover predefined and generation-unavailable responses. This correction used controlled frontend tests. The earlier working-tree runs supply the genuine inference evidence.

The correction passed 41 focused Consultant unit and component tests and all five tests in the controlled Consultant Chromium suite. Frontend ESLint, TypeScript and `git diff --check` passed. The correction continues to cover general informational Article 1 explanations in the single approved edition. Native-language review, wider evidence clearance, representative quality evaluation and production deployment remain open.
