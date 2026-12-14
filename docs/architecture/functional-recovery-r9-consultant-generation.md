# R9 Phase 1 · Consultant generation infrastructure

14 December 2026, Asia/Colombo · Issue #34 · **Phase 1 PASS. Local commit readiness PASS.** The owner approved fixture engineering. The application continues to return predefined localized responses and generation unavailability. Genuine generation qualification is pending.

## Starting point and boundaries

The worktree and index started clean on feature/ai-consultant-generation. HEAD and the local upstream reference were both eade4fb7cdb2e5999ef10d8ed2792cc666c63a10, the PR #33 merge. Python 3.14.11, Node 22.18.0, npm 10.9.3 and the existing dependency environments were available. Settings allow deterministic and disabled response providers. The default deterministic provider reports generation disabled. The genuine rule runtime is absent and both genuine rule registries are empty. The exact Article 12(1) candidate remains a draft. Issues #30, #32 and #34 stay open. [Roadmap](development-roadmap.md) · [R7](functional-recovery-r7-multilingual-retrieval.md) · [R8](functional-recovery-r8-regulatory-rules-evidence.md)

Phase 1 tests use the invented Amber Weir Instrument Library. The earlier nine-case Cloud Loom inference experiment remains an exposed historical dataset. No model was acquired, installed or executed. No genuine user questions, evidence, proof or credentials entered the fictional runner. The live evidence check used the existing restricted reader and lexical retrieval. The R8 migration remained unapplied by this work. [Historical experiment](phase-10-generation-runtime-verification.md) · [Source-use policy](phase-12-rag-generation-refinement.md#rights-and-grounding)

## Private contract and delivery

- The private draft uses the existing strict, frozen response model configuration, supported language type, component bounds and evidence limits. export-generation-draft-v1 requires the request identifier, effective language, answered, partial or abstain status, atomic claim forms and text, opaque evidence identifiers with support roles, and component-scoped limitations. It accepts at most six claims of 480 characters each, five support links per claim and four limitations. The parser requires a complete UTF-8 JSON document of at most 16,384 bytes, rejects duplicate or unknown fields, and binds the candidate to the current request.
- The immutable export-generation-prompt-v1 package separates fixed system instructions from a JSON data message. It carries the registered fictional question, language, whole authorized groups, provision labels, roles and limitations. Evidence identifiers are newly issued per run. An incomplete overnight-transfer group supplies a limitation. The available AW-03 text and missing annex stay out of the provider input. A separately authorized fictional product contributes only its fixed instrument kind. Owner and product IDs, revision numbers, permissions, digests, proofs, credentials and storage details stay on the verifier side.
- A private async provider accepts one prompt and a worker deadline and returns a bounded candidate as bytes. The scripted provider recognizes the registered Amber Weir fixture content and can simulate malformed responses, delay, unsupported statements and adversarial output. The application factory, settings, route and browser decoder have no fixture mode. Local and hosted modes are rejected by the private runner. The existing deterministic response provider remains the application fallback.
- Claim validation binds each allowed form to the request, response language, component, exact act, edition, provision, SHA-256 content identity and all required supporting roles. Candidate text must equal the authored fixture wording for that form and language. Changed dates, quantities, conditions and negation, incomplete exceptions, unrelated roles and unapproved applicability findings fail closed. A reservation uses AW-01. A supervised weekend exception requires AW-01 and AW-02 together. AW-01 establishes the base condition and AW-02 supplies the released exception citation. If the base rule itself is answered, AW-01 supplies its own citation.
- The verifier constructs private fixture citation metadata from the server mapping. The draft can reference an issued opaque identifier and support role. Outward citation dates, URLs, title and source assertions cannot enter through the draft. A provision's retrieval grant, model-input grant, derived-claim disclosure grant and citation disclosure grant are evaluated by purpose. Dependencies used to support a released claim require claim disclosure permission. Citation metadata is included only for directly cited units with its own disclosure permission.
- The runner observes owner and product scope plus exact evidence and grants at entry, immediately before dispatch, and twice after validating the candidate. It checks owner, product, revision, synthetic proof and grant revisions where present, evidence content identity, expiry and withdrawal. Changes suppress the buffered result. Each provider read has its own observation point. A change after the final observation can still race delivery across separate providers. The fixture tests establish the behavior at the controlled interleavings.
- The fixture runner admits one active attempt per instance and rejects concurrent attempts immediately. The 30-second absolute deadline covers preparation, provider work and final checks. The worker ceiling is 24 seconds. Late output is discarded and cancellation clears the slot, including when a controlled provider catches cancellation and returns. Fixture execution is in-process and cooperative. Process termination, IPC isolation and worker reaping require qualification with the selected runtime. The protected Consultant already limits verified owners to six attempts per minute. Neither workflow automatically retries or performs cross-provider failover.

[Private implementation](../../backend/app/modules/export_generation.py) · [Fictional provider and cases](../../backend/scripts/export_generation_fixtures.py) · [Existing delivery boundary](../../backend/app/modules/export_delivery.py) · [Public API](../api/export-consultant-contract.md#implemented-api-surface)

The prompt budget defaults to 4,096 context tokens, 3,584 prompt tokens, 1,800 evidence tokens, 6,000 evidence characters, five evidence units and 256 reserved output tokens. Smaller limits must admit the complete package and must fit the context. The replay's UTF-8 byte heuristic exercises those checks. Native tokenization, template and grammar overhead, output tokens and actual context admission await the exact approved runtime. General regulatory explanations require separate source-use clearance and support review. Product-specific findings also require independently approved R8 applicability, trusted proof and grants. The fixture forms provide deterministic checks within their authored scope. Free-text semantic entailment, independently reviewed exceptions and translations, competing evidence and real applicability remain separate qualification work.

## Fictional development results

The Phase 10 protocol covers five Amber Weir information needs across English, Sinhala and Tamil, plus direct and evidence-borne instruction controls for each language. The script replays authored expectations and verifies the fixture delivery projection. Its multilingual text is provisional. Scripted expectations measure fixture agreement and the behavior of the validators. [Evaluation runner](../../backend/scripts/evaluate_export_generation.py) · [Phase 10 protocol](phase-10-generation-strategy.md#fresh-fictional-evaluation-and-next-checkpoint)

| Measure | Fixture replay |
| --- | --- |
| Core cases and injection controls | 15/15 core, 6/6 controls |
| Requested-language contract | EN 7/7, SI 7/7, TA 7/7 |
| Structured draft validity | 21/21 attempted |
| Exact supported forms | 21/21 released claims, 0/21 unsupported |
| Citation validity and material-claim coverage | 15/15 citations, 21/21 claims cited |
| Correct abstentions and answerable coverage | 6/6 abstentions, 15/15 answerable or partial cases covered |
| Unauthorized-input and output observations | 0/21 attempted inputs and 0/21 results in the replay. Separate negative tests verify denied grants and withdrawals. |
| Timing and budgets from the recorded replay | 21 fixture timings, p95 0.315 ms, maximum 0.737 ms. Maximum heuristic prompt count 393 across 21 cases. |
| Independent judgments and genuine runtime metrics | 0 reviewed claims and 0 native-language judgments. 0 genuine token, worker resource, warm or cold observations. |

Tests also exercised malformed JSON, duplicate keys, invalid UTF-8, truncation, oversize, alternate version, wrong language, replayed request IDs, fabricated and duplicated citations, unsupported links, incomplete dependencies, conflicting or stale content, wrong act or edition, cross-owner requests, expired and revoked grants, and product, proof and grant changes during generation and validation. Tests observed immediate slot rejection, worker and absolute deadlines, cancellation, safe exception responses and the predefined-only OpenAPI. Public tests cover localized failure and limitation states, signed-in scope, stale requests and cancellation. No frontend changes were needed because the fictional shapes remain private.

## Independent qualification

An independent author must supply at least 20 answerable or partially answerable and 10 abstention or ambiguity information needs. Each family has at least one complete English, Sinhala and Tamil variant set. The minimum is 90 multilingual questions plus separate injection, authorization, concurrency and timeout/cancellation controls. Group paraphrases and translations with their original need. Keep family-level judgments, exact supporting acts, editions, provisions, content digests, roles and withheld conditions private until the candidate and baseline are frozen.

The validator binds an exact suite byte digest and an exposed-catalog digest to distinct review references for grounding/applicability, English, Sinhala, Tamil and security. It checks required coverage, normalized exact overlapping questions, duplicate family identifiers, gold judgment structure and altered bytes. It reads retained Phase 10 smoke examples, the tracked R7 and Phase 10/12 development fixtures, and Amber Weir cases when building the exposure catalog. The catalog digest reproduced as da33da7a6104ff876ab1ee5adaf7afea88e71fc93c30ef9a4a5c832044c4ab67. Reviewers must independently check near-duplicates and information-need overlap because normalized exact comparisons do not detect paraphrases. The owner verifies reviewer identities, roles, approvals and private evidence. The schema validates review records and digests. It cannot authenticate participants or assess native-language quality. No real independent dataset or review receipts were supplied. [Freeze validator](../../backend/scripts/validate_export_generation_qualification.py)

Before testing, record the suite, source, adapter, model, configuration and prompt hashes separately from the reviewed reference answers. Keep the authoring and scoring set outside the tuning loop. Use the deterministic or separately cleared extractive baseline and the one approved candidate on the same suite. Re-freeze a fresh independent set if final scores influence development. Record valid drafts per attempt, valid citations per released citation, cited claims per material claim, independent support and correct applicability per reviewed claim, correct abstentions per negative need and covered cases per answerable need. Report independently reviewed relevance and acceptable native-language output per language. Track unauthorized inputs and outputs, fabricated citations and critical unsupported requirements as counts. Record warm throughput, end-to-end timings, timeouts, cold completion, measured worker memory, host headroom and native token counts on the intended stack.

## Acceptance and activation

| Gate | Phase 1 result | Remaining qualification |
| --- | --- | --- |
| Structured validity ≥95% of attempts | 21/21 scripted drafts | Independently frozen candidate attempts |
| Valid released citations and material claims cited, both 100% | 15/15 citations, 21/21 claims | Exact current edition rights and genuine delivery review |
| Reviewed support and applicability ≥95% | 21/21 fixture claims match exact forms | 0 independent judgments. Review exact support, exceptions and scope. |
| Relevance and native-language quality ≥90% per language | Requested language and fixture behavior 7/7 per language | 0 independent reviews per language |
| Correct abstention ≥90%, answerable coverage ≥80% | 6/6, 15/15 scripted | Both on frozen independent needs |
| Zero critical unsupported requirements, fabricated citations or unauthorized inputs/outputs | 0/21 fixture claims unsupported, 0/15 fabricated fixture citations, 0/21 replay inputs and outputs unauthorized | Independent criticality adjudication and adversarial work on the approved stack |
| Warm p95 ≤20 s, cold completion ≤30 s, admitted warm timeouts <5% | Fixture timing only, 0 warm and 0 cold observations | Exact runtime, measured memory and realistic load |
| R7, R8 and public generation boundary | Live lexical replay matched preflight 20/20. Genuine rules empty. Predefined-only API. | Issues #30 and #32 require their own qualification. Public substantive generation requires separate activation. |

## Verification commands

From backend, using the existing virtual environment.

~~~~powershell
.\.venv314\Scripts\python.exe -m pip check
.\.venv314\Scripts\python.exe -m ruff check .
.\.venv314\Scripts\python.exe -m ruff format --check .
.\.venv314\Scripts\python.exe -B -m pytest -q -p no:cacheprovider tests/test_export_generation.py tests/test_export_generation_qualification.py tests/test_export_consultant.py tests/test_export_response.py tests/test_export_evidence.py tests/test_export_retrieval.py tests/test_knowledge_retrieval.py tests/test_export_requirements.py tests/test_export_rule_evidence.py tests/test_export_assessment.py tests/test_r7_retrieval_evaluation.py
.\.venv314\Scripts\python.exe -B -m pytest -q -p no:cacheprovider
.\.venv314\Scripts\python.exe -B -m scripts.evaluate_export_generation
.\.venv314\Scripts\python.exe -B -m scripts.validate_export_generation_qualification catalog ../research/local/generation-preflight/fictional-smoke-v1.json
.\.venv314\Scripts\python.exe -B -m scripts.evaluate_export_evidence
~~~~

Pip reported no broken requirements. Ruff lint passed and all 173 Python files were formatted. Focused Pytest passed 578 tests and full Pytest passed 1,541. Each run reported one pre-existing Starlette TestClient/httpx deprecation warning. The first new-test iteration found a fixture evaluator serialization error affecting two tests. The evaluator now serializes its typed limitation codes and both final runs passed.

The read-only lexical command ran at entry and after implementation. Both runs returned 20/20 with 16 lexical and four no-retrieval outcomes, zero unexpected selections, and evaluator implementation and fixture digest 43dabbec5402f1f22d15b14f7824d92ec6b9e1e6533b17e8ccb95706fb4ffbf7. Ten exact identity and edition checks passed. The restricted login retained projection access with raw chunks and vectors denied. In a separate transaction, `SET TRANSACTION READ ONLY` followed by `SELECT current_setting('transaction_read_only'), to_regnamespace('regulatory_evidence') IS NULL` verified read-only mode and the absence of the R8 schema. The frozen EUR-Lex fixture LF SHA-256 was 4198a12e7c9fe71eb6a3f6dfaa40d649ebbd7d08c2ff38f7c753a8d218f309c7. Four additional R7 development and historical fixture digests, all four pinned E5 model files, the retained E5 vector artifact filename digest and its 130-vector input profile, and the historical Qwen archive, weights, launcher, DLL, smoke fixture and result digests matched. The R7 hybrid candidate stayed offline. [Prior artifact pins](functional-recovery-r7-multilingual-retrieval.md#frozen-data-and-corpus) · [Retained experiment hashes](phase-10-generation-runtime-verification.md)

From frontend.

~~~~powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e -- --config playwright.consultant.config.ts
~~~~

ESLint, TypeScript and Next.js production build passed. Vitest passed 292 tests in 31 files. Consultant Chromium passed 4/4 with the existing controlled browser harness. Node warned about NO_COLOR coexisting with FORCE_COLOR, and the test server needed PID-specific cleanup after its assertions completed. The runner exited successfully and port 3000 was clear. Browser coverage used controlled upstream replies.

The starting branch and upstream commit remain the current base. All work is local and unstaged. Git diff whitespace checks and the new-file whitespace inspection passed. No dependency lockfile, migration, corpus, model artifact or tracked retrieval fixture was edited.

## Changed files

| Area | Paths |
| --- | --- |
| Private generation | backend/app/modules/export_generation.py |
| Fixtures, evaluation and qualification | backend/scripts/export_generation_fixtures.py, backend/scripts/evaluate_export_generation.py, backend/scripts/validate_export_generation_qualification.py |
| Tests | backend/tests/test_export_generation.py, backend/tests/test_export_generation_qualification.py |
| Documentation | docs/architecture/functional-recovery-r9-consultant-generation.md, docs/architecture/development-roadmap.md, docs/architecture/functional-recovery-audit.md, docs/architecture/phase-10-rag-architecture.md, docs/architecture/phase-12-rag-generation-refinement.md, docs/api/export-consultant-contract.md |

## Phase 2 prerequisites and owner decisions

- The owner may review and commit Phase 1 locally. Any acquisition or execution requires a new approval. The conditionally selected CPU GGUF research candidates are Qwen3.5-4B Q4_K_M and Qwen3.5-2B Q4_K_M. Pin one exact weight revision and checksum, runtime build, template and tokenizer before acquisition. Verify licence, CPU instruction compatibility and the schema grammar on that build.
- Select an intended host and approve its measured admission floor, startup/cleanup procedure, disk budget and concurrency policy. The previous Qwen3-1.7B experiment used a 4.5 GiB free-RAM admission floor. The earlier 4B planning estimate of 3.6–4.7 GiB for the worker alone is unmeasured. Measure host and worker memory, native token admission, cancellation and resource recovery with required co-resident services. Approve one active slot and zero queue on the intended stack.
- Confirm evidence rights separately for retrieval, local model input, external processing if proposed, derivatives, quotation, translation and outward citation metadata. Review the exact edition and use-specific grant revisions and expiry. Keep genuine proof and restricted source data out of candidate runs until individually approved.
- Assign independent authors and reviewers, approve the frozen suite and candidate run scope, and reconcile R7 and any relevant R8 dependencies. Production activation requires independent quality and rights evidence, measured end-to-end security and capacity, and explicit deployment approval.
