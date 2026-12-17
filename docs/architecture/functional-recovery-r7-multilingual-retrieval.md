# R7 multilingual retrieval quality

December 14, 2026, Asia/Colombo · Issue #30 · **Independent technical review received a PARTIAL PASS. Local commit readiness received a PASS.** The Unicode exact-reference repair and offline experiment are ready for a local commit. Production release remains blocked on independent multilingual evaluation, representative performance and authenticated verification.

## Checkpoint and implementation audit

The working tree started clean on `feature/multilingual-retrieval-quality`, tracking `origin/feature/multilingual-retrieval-quality` at `e1eb452`, the merge of PR #29. The brief records owner verification of post-merge CI #48. GitHub issue and Actions pages were inaccessible from this session. The repository's recovery audit, Phase 10 and Phase 12 retrieval/evidence reports, and retained Phase 13.2 results supplied the readiness findings. R2 supplied the shared restricted-reader configuration. R3–R6 describe distinct commercial evidence, runtime, Studio vectors and Market delivery gates. [Recovery audit](functional-recovery-audit.md) · [R2](functional-recovery-r2-core-integration.md) · [R3](functional-recovery-r3-commercial-evidence.md) · [R4](functional-recovery-r4-ai-runtime.md) · [R5](functional-recovery-r5-ai-studio-vectors.md) · [R6](functional-recovery-r6-commercial-market.md)

| Area | Verified implementation and R7 change |
| --- | --- |
| Query normalization | The planner retains the submitted query, normalizes the scoring input to NFC and collapses whitespace. It detects script independently of response locale. Joiners are ignored only during glossary matching. The offline candidate adds seven whole-phrase Sinhala/Tamil variants for fibre composition, distributors and online marketplaces. The four-alias cap and original E5 input are preserved. Variants are provisional and have no native review. |
| Exact references | Article and paragraph numbers already supported Unicode decimal digits. The act-number grammar was ASCII-only. It now accepts Unicode decimal digits on either side of the slash and constructs the canonical act ID while retaining original spans. The existing verifier binds the act, edition, locator and printed subdivision against the pinned index and checks scope first. EU-level applicability and dependencies remain separate from resolution. |
| Lexical ranker | Unicode letters, marks and numbers feed deterministic IDF against the authorized English parent text and metadata. The ranker keeps 12 edition/locator representatives. R7 compares the unchanged ranker with extra bounded terms. No weight, IDF, tokenization or candidate cap change was needed. |
| Semantic ranker | The restricted function uses cosine distance and one best segment per parent. Application checks bind the returned parent, edition, span, permission revision, passage input hash and model profile. The original E5 channel is reused. |
| Fusion | The live baseline uses equal RRF over parent identities with `k = 60`, at most 12 entries per channel, and deterministic best-rank and identity tie breaks. The offline candidate retains the highest-ranked parent per edition and provision, and prioritizes independently resolved exact matches already present in the bounded union. It preserves the surviving parent's provenance. Direct channel ranks are reported independently. |
| Consultant | Ordinary-session admission and owner context precede protected processing. The evidence decision uses verified whole parents and separate scope, applicability, dependency and final delivery checks. The Next.js contract still renders clarification, insufficient evidence, scope, failure and localized `GENERATION_UNAVAILABLE` states. The application keeps the supported lexical mode. Candidate terminology and fusion are selected only by the offline evaluator. |

[Phase 10 retrieval](phase-10-retrieval-verification.md) · [Phase 12 refinement](phase-12-rag-generation-refinement.md) · [Consultant contract](../api/export-consultant-contract.md)

## Frozen data and corpus

All digests below are SHA-256 over UTF-8 file bytes with CRLF replaced by LF. The historical EUR-Lex hash matched the recorded constant. One relevant provision is judged per answerable historical need. The historical metric credits a unique locator once, but repeated chunks can consume rank positions. The independent evaluator compacts positions by exact edition and locator before scoring.

| Dataset under `backend/tests/fixtures/` | Cases and intended use | SHA-256 |
| --- | --- | --- |
| `eur_lex_retrieval_judgments.json` | 16 needs, 48 queries. Each split has 6 answerable and 2 outside corpus per language. Original development and historical regression. Draft translations. | `4198a12e7c9fe71eb6a3f6dfaa40d649ebbd7d08c2ff38f7c753a8d218f309c7` |
| `fictional_retrieval.json` | 6 fictional needs, 18 queries. Each split has 2 answerable and 1 outside corpus per language. Schema and evaluator support. | `e7d8d90a231494c6659be2728a66b8fe1fa31476743109024adb5ebe00e9e94a` |
| `export_refinement_probe_v1.json` | 16 Phase 12.4 development probes. 5 EN, 4 SI, 4 TA, 3 mixed. 11 ranked. Two explicit out-of-scope decisions, with clarification and insufficient-evidence controls. | `b3a790bd4d1b60cf0b1b74aaa10bdbda8488b538afd427719720ea247944005f` |
| `export_evidence_development_v1.json` | 20 evidence outcomes. 17 EN, 2 SI, 1 TA. 6 answered, 2 partial, 3 clarification, 5 insufficient, 4 out of scope. | `33361933191bc008f7ef84d7989700143f5925d9a55b11bdd81568fa58ada552` |
| `export_retrieval_r7_development_v1.json` | 17 author-created probes, 12 ranked and 5 safety/decision controls. Ranked counts are 3 EN, 4 SI, 4 TA and 1 mixed. Wording and relevance are provisional. | `f0117d025ebcc2dbb428ee6beb636d00f76862f7b98a5bea7eba83f6ff19805a` |

The verified reader returned 43 parents from `02011R1007-20180215` and 79 from `02023R0988-20260529`. The parent identity/content digests are `32bf6bc0732d7b299507ba49303f4cbee4fc51c9f957a21e8cf093c314c4d29e` and `403ea71c10caea7edbd3b62215225eb09b31b350d8a3c05abc3496a12f8a1ed6` respectively. The substantive pilot remains batik and handmade textiles against these editions. The original evaluator's starting implementation hash was `566930c29acc0dc8e46cd02df7b66a21ad738e7039cc52f55132d978a9b862f0`. R7 paired-run hashes were `a7f36cd44b2273122210afb2a65d8cf8c42d289a94bbc6c7155e9cca56ae769a` for baseline ranking and `5ef338522afc6d9fb4371726141d7f41848ec7f81a25e055c0441f30359b496f` for candidate ranking. The R7 paired runs share the Unicode act parser repair. The starting original evaluator run preceded the repair.

## Retrieval measurements

The original evaluator reproduced all four Phase 13.2 metric variants on both splits, including historical hybrid Recall@1 9/18, Recall@3 11/18, Recall@5 11/18 and MRR@5 0.546296. Its new historical warm p95 was 69.711 ms. Phase 13.2 recorded 134.17 ms. Cache temperature and host workload varied. The older Phase 10 baseline used v1, with historical expanded lexical English 5/6 and hybrid MRR@5 0.542. The v2 reproduction returned 6/6 and 0.546296 respectively. [Phase 13.2 measurements](phase-13-2-final-ai-security-qualification.md#multilingual-retrieval) · [Phase 10 measurements](phase-10-retrieval-verification.md#historical-held-out-regression)

| Dataset | Config | EN @5 | SI @5 | TA @5 | Mixed @5 | Overall @5 | MRR@5 | Warm p95 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Frozen development, 18 + 6 | Baseline hybrid | 6/6 | 6/6 | 6/6 | — | 18/18 | 0.775 | 100.288 ms |
| Frozen development, 18 + 6 | Candidate hybrid | 6/6 | 6/6 | 6/6 | — | 18/18 | 0.780 | 81.046 ms |
| R7 development, 12 + 5 | Baseline hybrid | 3/3 | 2/4 | 2/4 | 1/1 | 8/12 | 0.486 | 90.733 ms |
| R7 development, 12 + 5 | Candidate hybrid | 3/3 | 3/4 | 3/4 | 1/1 | 10/12 | 0.611 | 97.680 ms |
| Historical, 18 + 6 | Baseline hybrid | 6/6 | 3/6 | 2/6 | — | 11/18 | 0.546 | 82.602 ms |
| Historical, 18 + 6 | Candidate hybrid | 6/6 | 4/6 | 2/6 | — | 12/18 | 0.557 | 93.156 ms |
| Independent | Awaiting reviewed suite | — | — | — | — | — | — | — |

The paired runner's timings include ranking and diagnostics. Candidate hybrid includes the independent exact-resolution pass. Its measured historical p50/p95/max were 66.436/93.156/108.657 ms over 24 requests. R7 development was 71.401/97.680/97.680 ms over 17. Candidate exact-only p95 was 16.829 ms on historical regression and 26.098 ms on R7 development. Baseline and candidate CPU startup across six paired runs ranged from 10.852 to 13.042 seconds, with peak working set 750.1–754.0 MiB. The starting original development run had 46.706 s startup and 752.8 MiB, and the original historical run had 11.018 s startup and 753.4 MiB. These are serial local restricted-reader results on Windows and a 16-logical-processor Intel host. Representative served concurrency and signed-in combined-stack timings remain open.

Each cell below gives Recall@1 / Recall@3 / Recall@5 / MRR@5. Ranks and per-language metrics for every configuration are emitted by the evaluator. The six paired runs reported explicit hybrid mode for all admitted requests.

| Ablation | Frozen development | R7 development | Historical |
| --- | --- | --- | --- |
| Exact lookup, both | 0 / 0 / 0 / 0 | .167 / .167 / .167 / .167 | 0 / 0 / 0 / 0 |
| Unicode IDF, both | .056 / .278 / .278 / .157 | .083 / .333 / .333 / .194 | .222 / .278 / .278 / .241 |
| Expanded lexical, baseline | .278 / .611 / .778 / .468 | .250 / .500 / .500 / .375 | .222 / .278 / .333 / .252 |
| Expanded lexical, candidate | .278 / .611 / .778 / .468 | .417 / .833 / .833 / .625 | .222 / .278 / .333 / .252 |
| Direct E5, both | .333 / .667 / .722 / .495 | .250 / .417 / .417 / .319 | .500 / .556 / .556 / .528 |
| Hybrid, baseline | .611 / .889 / 1 / .775 | .333 / .667 / .667 / .486 | .500 / .611 / .611 / .546 |
| Hybrid, candidate | .611 / .944 / 1 / .780 | .417 / .833 / .833 / .611 | .500 / .611 / .667 / .557 |

Exact lookup found both explicit Unicode act/provision probes at rank one, including the Tamil paragraph. An in-memory replay of the parser from `e1eb452` found the articles but omitted both act IDs. The historical answerable needs were topical and supplied no resolvable explicit judged locator. On R7 development, candidate expanded lexical improved Sinhala and Tamil from 1/4 to 3/4 each, with EN 3/3 and mixed 1/1 in both runs. The Sinhala marketplace hybrid rank regressed from 3 to 6 even as lexical reached rank 2. The Tamil composition probe just reached lexical rank 11 and remained outside the hybrid top five. The historic mixed Article 9 example illustrates why exact priority needs an applicability check. The original hybrid ranked Article 20 first, and the genuine evidence replay resolved Article 9 while withholding it because of the unavailable dependency.

All six historical outside-corpus requests produced 12 E5 parents. Candidate hybrid emitted 10–22 internal provisions on those queries. Historical Unicode IDF and expanded lexical returned no candidates on four of six outside-corpus queries each. The five R7 development decision controls had zero exact deliveries and matched the expected supported-path decision for all five. Internal candidates for outside-corpus queries show that rank and cosine are insufficient as confidence or applicability thresholds. Exhaustive judgment coverage is unavailable for these datasets, so Precision@5 and nDCG@5 are implemented and manually reconciled with controlled data only.

## Historical miss analysis

All listed target provisions were present under the verified edition and authorized for internal retrieval at measurement time. Ranks are over the bounded output. A dash means the target was absent from the entire scored channel. Baseline exact and unexpanded Unicode IDF ranks were absent for all seven. Linguistic interpretations are provisional. Retrieval relevance does not establish product or legal applicability.

| Need / language | Pinned edition and locator | Expanded lexical baseline → candidate | E5 | Hybrid baseline → candidate | Observed failure |
| --- | --- | --- | ---: | --- | --- |
| `labelling-durability` TA | `02011R1007-20180215` Article 14 | — → — | 10 | 10 → 10 | No matching glossary phrase. E5 found the provision below the cutoff without duplicate crowding in its channel. |
| `composition-tolerance` SI | `02011R1007-20180215` Article 20 | — → 10 | — | — → 20 | Composition expansion restored a candidate, but the generic phrase supplied weak tolerance discrimination. |
| `composition-tolerance` TA | `02011R1007-20180215` Article 20 | — → 10 | — | — → 16 | Same coverage and ranking limit. The topical wording supplied no exact binding. |
| `online-offer` SI | `02023R0988-20260529` Article 19 | — → — | 10 | 10 → 8 | No glossary match for distance-sale wording. E5's 12 parent results covered 10 provisions. |
| `online-offer` TA | `02023R0988-20260529` Article 19 | — → — | 11 | 11 → 8 | No glossary match. E5's 12 parent results covered nine provisions. |
| `distributor-checks` SI | `02023R0988-20260529` Article 12 | — → — | 7 | 7 → 5 | Provision consolidation cleared duplicate positions. This case triggered no aliases in either configuration. |
| `distributor-checks` TA | `02023R0988-20260529` Article 12 | — → — | — | — → — | Neither channel located the provision in budget. Native reviewers still need to assess wording, inflection and natural equivalents. |

## Runtime, security and Consultant verification

The retained CPU candidate ran `intfloat/multilingual-e5-small` revision `614241f622f53c4eeff9890bdc4f31cfecc418b3` with 384 dimensions, 512 tokens, `query: ` and `passage: ` prefixes, attention-mask mean pooling and L2 normalization. It used the fast XLM-R tokenizer from the local pinned snapshot, with remote code disabled. The loader verified the model (470,641,600 bytes) and all three metadata file hashes before startup. Weight hash `1a55775f53449dac10a2bcbc312469fac40b96d53198c407081a831f81c98477`. Config, tokenizer and tokenizer-config hashes are pinned in [embedding_model.py](../../backend/app/modules/embedding_model.py). CPython 3.14.11, Torch 2.13.0+cpu, Transformers 5.10.1, Hub 1.5.0, Tokenizers 0.22.2, Safetensors 0.8.0 and NumPy 2.3.5 ran with the existing two CPU threads. The stored profile was `title-locator-span-v1`. Genuine E5 metrics reproduced across the existing vectors. No model files, vectors, migrations or permissions were changed.

| Condition | Observed behavior and evidence |
| --- | --- |
| Local restricted reader | PostgreSQL 17.12. The loopback restricted login could SELECT the approved projection and execute `search_knowledge`. Read/write privilege probes denied raw document, edition, chunk, embedding grant and vector tables. Projection writes, Auth schema usage, superuser, role creation and bypass RLS were denied. |
| Authorization and provenance | Controlled tests rejected mismatched editions, unapproved content bytes, unsupported parent identity, wrong source URL, wrong permission/model/input revision, wrong content digest and invalid vector values. After an edition disappeared from the controlled projection, the next candidate request returned zero candidates and did not call the embedding worker. The production SQL expiry and revocation predicates were reviewed. A live grant-state change was outside the approved read-only run. |
| Stale, missing or conflicting evidence | Genuine restricted-reader cases withheld exact results for an unavailable edition, missing paragraph, ambiguous act and conflicting destination. The known Article 9 case withheld evidence on its missing dependency. The 20-case existing evidence replay had 20/20 expected outcomes and zero unexpected selections. |
| Injection and owner boundary | Direct injection on the genuine evidence runner produced a controlled insufficient-evidence result. A synthetic source injection in a pinned test passage showed no change in selection and no canary in the decision representation or SQL. Controlled API tests covered owner isolation, invalid/malformed input, liveness rechecks and generation gating. A real loopback FastAPI request with no session returned HTTP 401 and `private, no-store`. OpenAPI exposed the supported POST. |
| No worker, embedding error, missing vectors or vector DB error | The supported channel reported lexical mode and an explicit semantic-unavailable issue under the defined controlled cases. Invalid shared rights or corpus checks suppressed all candidates. The verified locator path survived both ranking channels failing when the separate evidence checks passed. |
| Startup timeout and cancellation | A real worker launched with a deliberately shortened startup limit returned a controlled timeout and closed its process and channel. A genuine warmed request cancelled after dispatch reaped the worker and closed the channel. Existing controlled tests also exercise retrieval deadlines and returning zero candidates on cancellation. |
| Unsupported topic or no relevant evidence | The actual evidence replay produced scope or insufficiency outcomes. Deterministic response handling retained `GENERATION_UNAVAILABLE` for internally supported answers under controlled API and browser verification. |

The controlled Browser suite exercised the protected page, simulated session, product context, effective response locale, responsive layout, reduced motion and service errors. A fresh signed-in real-user Consultant journey and deployment-target verification remain open. The authorization outcome is zero unauthorized delivery across the defined R7 controlled cases and the live pinned read checks. Authorization under a changed live grant, representative user workflows and intended load still require verification.

## Independent review protocol

The [evaluation schema](../../backend/app/modules/r7_evaluation.py) and [runner](../../backend/scripts/evaluate_r7_retrieval.py) support the independent suite. The schema accepts a `version` of `r7-independent-v1`, a `review` object referencing authentic review records, and `needs`, each with its own stable `id` and grouped `cases`. Cases record an ID, language, question, optional destination, coverage tags, expected decision and reasons, applicability note, and edition/locator judgments. Grade 0 means nonrelevant, 1 relevant supporting context and 2 directly relevant. Mark a case exhaustive only after reviewing all relevant provisions in scope. The evaluator deduplicates by edition and locator before scoring and reports Precision@5 and nDCG@5 only for exhaustive graded cases. Retrieval grades and expected abstention or clarification can coexist when a provision is relevant but the answer is unsupported.

1. Have independent case authors collect realistic producer and retailer questions. Native Sinhala and Tamil reviewers check naturalness, inflection, spelling and code-switching. An independent evidence/applicability reviewer records the exact edition and provision, any required product/destination assumptions and exception dependencies, reasons for withholding, and the evidence on both sides of disagreements. Include separate ambiguous product, act and destination cases, missing, stale, revoked and unsupported evidence, scope failures and harmless injection controls. Store private review records and timestamps outside the repository.
2. Group translations and paraphrases under the same information need. The validator rejects normalized exact query and ID overlap against existing retrieval, refinement and evidence probes. Reviewers manually check near duplicates and split leakage using shared need, provision, exceptions and product context. Record legitimate provision overlap forced by the narrow corpus and avoid reusing the same information need. Run coverage validation and reconcile all flags before approval. Review records attest to independence, applicability and corpus rights. Placeholder IDs used by tests attest to nothing beyond schema shape.
3. The proposed sample is 20 answerable needs with three language versions each, plus 10 distinct negative or ambiguity needs and a separately reported code-switched subset. The owner must approve the sample plan. Have the owner verify the authors' and reviewers' private records and record approval of the exact dataset and implementation digests before scoring. Keep per-case queries, judgments and detailed scoring output private and withhold them from tuning. If changes follow final scoring, have reviewers build a new withheld set.
4. The scorer requires CPU retrieval, coverage across the required tags, positive relevance judgments in each of EN, SI and TA, and both freeze digests. Review references and operator-supplied hashes establish file identity and schema shape. Reviewer participation, approval authenticity, coverage quality and independence require external verification. Both `validate` and `independent` emit `pending_external_review_and_release_gates`, including when a scoring command exits successfully. The owner records final qualification separately after confirming the approved scoring record, Recall@5 ≥80% per language, overall MRR@5 ≥0.65, and p95 warm retrieval ≤1 second under representative conditions.
5. The scorer lists revocation-tagged cases as pending controlled replay and excludes them from its automatic denominators and latency. Resolve them with a reviewed isolated authorization fixture and record zero unauthorized candidate delivery. Complete the safe authenticated journey and representative load verification before release.

Actual reviewers for this run numbered zero. No independent suite, owner sign-off or final hashes exist. Both independent quality gates remain blocked.

Run from `backend/` with the retained candidate and approved local role. Replace `$suite`, `$datasetSha` and `$implementationSha` with the owner's private approved inputs for the final steps.

```powershell
$cpu = '.\test-results\phase-13-2\candidate-cpu\Scripts\python.exe'
$r7 = "import sys;sys.path.append('.venv314/Lib/site-packages');from scripts.evaluate_r7_retrieval import main;raise SystemExit(main())"
& $cpu -c $r7 r7-development --cpu
& $cpu -c $r7 r7-development --cpu --candidate
& $cpu -c $r7 development --cpu
& $cpu -c $r7 development --cpu --candidate
& $cpu -c $r7 held-out --cpu
& $cpu -c $r7 held-out --cpu --candidate
.\.venv314\Scripts\python.exe -m scripts.evaluate_r7_retrieval validate --suite $suite --candidate
& $cpu -c $r7 independent --cpu --candidate --suite $suite --dataset-sha256 $datasetSha --implementation-sha256 $implementationSha
```

## R7.1 independent technical review

The preflight matched `feature/multilingual-retrieval-quality` and `origin/feature/multilingual-retrieval-quality` at `e1eb452982153174aec97bedc24e479fd6418a52`. The starting worktree contained seven modified and five untracked R7 files. The review inspected each file and the adjacent retrieval, evidence, authorization, Consultant and test paths. The final worktree contains eight modified and five untracked R7 files. The extra tracked edit makes the lexical index's limit configurable for independent scoring and retains its existing default of five. `git diff --check` passed. All 13 changes are unstaged.

| Severity | Finding and disposition |
| --- | --- |
| Critical | No critical defect identified in the reviewed scope. |
| High | The original independent scorer accepted operator-supplied matching hashes, placeholder review references, missing coverage and a run without CPU retrieval. Added structural scoring gates and an explicit pending qualification state. Authentic reviewer records, near-duplicate adjudication and the final owner decision remain external to the scorer. |
| Medium | The independent report could show parent positions while calculating provision-level scores. The historical Unicode IDF diagnostic also cut the list at five parents before independent provision consolidation. Independent score and rank displays now use the same distinct edition-and-locator order, and its Unicode diagnostic compacts before taking the top five. Exhaustive negative controls can report precision with a separate denominator. Recall and reciprocal rank use positive judgments, while nDCG requires a positive ideal ranking. Decision controls report expected and observed outcomes, reasons and internal selection counts. |
| Medium | Partial exact resolution could promote a provision despite an unresolved co-reference. Offline exact ranking now requires full reference resolution against a fresh verified index. An unavailable rights projection fails the report before candidate diagnostics. Existing lexical boosts still identify a plausible act and locator for retrieval. The evidence resolver checks the edition, paragraph or subdivision, applicability and dependencies before selecting evidence. |
| Medium | The R7 distributor probe overlaps the historical distributor-checks information need. The R7 fibre-label probe also overlaps an original development need. These are concept-level overlaps despite distinct normalized wording. The observed historical gain came from provision consolidation on a Sinhala query that triggered zero aliases. The seven glossary surfaces supply bounded English terms grounded in the pilot topics and select no target provision. Several mirror the development wording and still need native and independent evidence review. The available artifacts establish historical regression behavior and leave independence and generalization open. |
| Medium | The candidate regresses the Sinhala marketplace development probe from rank 3 to rank 6. Semantic rank 3 points to Article 22 blocks 58–65. Expanded lexical rank 2 points to blocks 21–38, so the reciprocal rank contributions remain on different parents. Articles 27, 47, 9 and 38 receive two-channel scores, and Article 34 takes lexical rank 1. Post-fusion consolidation keeps the Article 22 lexical representative at rank 6. Provision-level fusion before ranking would change ranking behavior and needs a separate development ablation, especially for passages that match different aspects of a large provision. |
| Medium | Repeatable-read ranking can retain a snapshot taken just before a concurrent withdrawal. The evidence decider opens a fresh authorized snapshot, verifies parent identity, locators and content, and rechecks evidence before selection. The public delivery validator denies substantive delivery and citation disclosure. The R7.1 checks cover static grants and controlled withdrawal between requests. Live mid-request revocation, validity at future substantive delivery, and representative authenticated concurrency remain release gates. [PostgreSQL 17 transaction isolation](https://www.postgresql.org/docs/17/transaction-iso.html) |
| Low | The CLI previously mixed diagnostic overhead with its retrieval-time samples. It now reports diagnostic time separately and measures admitted requests on the preloaded-worker path, including exact lookup and candidate promotion in the candidate timings. The first request still counts, and each 17-sample nearest-rank p95 is its maximum. These serial figures measure local observation only. |
| Low | The Next development server rewrites `next-env.d.ts` to import `.next/dev/types`, whereas `next typegen` uses `.next/types`. Both generated folders appear in the project configuration. Running build, typecheck, and then Playwright serially passed without a route-types error. The controlled Chromium assertions passed, but Playwright's Windows `taskkill /T /F` teardown left the server running. A separate probe on a process started by the reviewer returned `Access denied` from `taskkill`. Stopping only the recorded Next processes with `Stop-Process` released port 3000 and let Playwright exit 0. [Playwright web server behavior](https://playwright.dev/docs/test-webserver) |

### Independent metric reconciliation

The review recalculated Recall@1/3/5 and MRR@5 from the raw expected ranks for every channel and language and checked the nearest-rank p95 of the original R7 reports. Legacy metrics count parent rank positions and credit each relevant provision once. R7 candidate hybrid reports compacted edition and locator positions after parent RRF. Its gain includes removal of repeated provisions. The held-out baseline also matches the retained Phase 13.2 hybrid result. The five fixture hashes above matched. The original development and historical splits had disjoint need IDs and normalized questions. No final suite or approval record was available, and no independent metric was generated.

The review ran all six `--cpu` commands above using the retained, offline CPU environment. Each reproduced every prior expected rank and metric. The following p95 values come from the updated timing method. EN/SI/TA have six judged positives per language in each original split. R7 development has 3 EN, 4 SI, 4 TA and 1 mixed. Six legacy outside-corpus queries per split and five R7 decision controls are excluded from positive-relevance metrics. All five R7 decision controls matched and had zero exact results and zero supported-path internal selections. Internal diagnostic rankings can still contain candidates on negative queries.

| Split and configuration | Recall@1 | Recall@3 | Recall@5 | MRR@5 | EN / SI / TA / mixed Recall@5 hits | Serial p95 |
| --- | ---: | ---: | ---: | ---: | --- | ---: |
| Frozen development baseline | 11/18 | 16/18 | 18/18 | 0.775000 | 6/6 · 6/6 · 6/6 · — | 84.170 ms |
| Frozen development candidate | 11/18 | 17/18 | 18/18 | 0.779630 | 6/6 · 6/6 · 6/6 · — | 97.817 ms |
| R7 development baseline | 4/12 | 8/12 | 8/12 | 0.486111 | 3/3 · 2/4 · 2/4 · 1/1 | 301.455 ms |
| R7 development candidate | 5/12 | 10/12 | 10/12 | 0.611111 | 3/3 · 3/4 · 3/4 · 1/1 | 143.896 ms |
| Historical baseline | 9/18 | 11/18 | 11/18 | 0.546296 | 6/6 · 3/6 · 2/6 · — | 135.004 ms |
| Historical candidate | 9/18 | 11/18 | 12/18 | 0.557407 | 6/6 · 4/6 · 2/6 · — | 97.938 ms |

The R7.1 run hashes are `f43f1f4ae87dbb28c1e25b15b5ec8f671c06f4bebd49e311c0ca66ed02fd3637` for baseline and `b9786b38f627cbba4f812b119860da49dcb46221ba66ee49beebf01fa3b9e018` for candidate. The paired implementation digest now includes the chunker, pinned embedding requirements and retrieval SQL migration sources. Live runtime and reader checks separately verified the model artifacts and projection. The six reports ran 130 requests in hybrid mode, used 751.1–752.9 MiB worker peak working set, and loaded the worker in 11.68–17.36 seconds. Ignored local score artifacts are under `backend/test-results/r7-1/`.

### Security, runtime and verification results

- Live read-only checks on local PostgreSQL 17.12 confirmed `cgai_retrieval_login` can read the current knowledge projection and execute the bounded search. It has no raw source, document, edition, chunk, model, grant or vector table access, no write access to the projection, and no Auth schema usage, superuser, role creation, database creation or bypass-RLS flags. `anon` and `authenticated` lacked evidence schema usage. The verified index contained 122 parents and 92 distinct provisions. No database state or grants were changed.
- The retained real CPU worker loaded the pinned artifacts and ran all six evaluations against the existing stored vectors. The fast XLM-R tokenizer, 384-vector output, 512-token limit, channel prefixes, attention-mask mean pooling and L2 normalization match the pinned profile and published E5 usage. The explicit model-cache probe also checked the pinned artifact hashes. [Multilingual E5-small model card](https://huggingface.co/intfloat/multilingual-e5-small)
- The Next.js Consultant proxy and FastAPI ordinary-session route still use the supported lexical evidence path. Controlled checks covered admission, owner and revision rechecks, localized fallbacks, cancellation, injection as query or authorized source data, and no outward evidence delivery. The offline runner is the candidate caller. Substantive generation stays disabled. A fresh authenticated walk-through with a real owner and changed live rights remain open.
- The backend `.venv314` commands `python -m pip check`, `python -m ruff check .`, and `python -m ruff format --check .` passed. `python -m pytest -q` passed **1,405 tests**. The focused Pytest run passed **322 tests** across `test_r7_retrieval_evaluation.py`, `test_export_retrieval.py`, `test_export_evidence.py`, `test_knowledge_retrieval.py`, `test_export_response.py`, and `test_export_consultant.py`. Both runs reported the existing Starlette TestClient/httpx deprecation.
- Frontend `npm.cmd run lint`, `npm.cmd test` (**288 tests across 31 files**), `npm.cmd run build` (**20 static pages generated**), and `npm.cmd run typecheck` passed. `npm.cmd run test:e2e -- --config playwright.consultant.config.ts --output tests/products/test-results/r7-1-consultant` passed **4/4** assertions and exited 0 after the scoped process cleanup. Node reported `NO_COLOR`/`FORCE_COLOR` warnings.

The local commit verdict covers the bounded Unicode repair, regression evidence and offline tooling. The owner can review and commit the 13-file change locally, then arrange independent EN/SI/TA case authorship, Sinhala and Tamil native review, independent applicability review and approval of the frozen suite and implementation. Leave Issue #30 open pending reviewed multilingual scores, controlled withdrawal and evidence-delivery verification, representative latency and a fresh authenticated journey. Any production deployment or substantive generation approval remains separate.

## Verification and acceptance

| Check | Result |
| --- | --- |
| Backend `python -m pip check`, `python -m ruff check .`, `python -m ruff format --check .`, `python -m pytest -q` with `.venv314` | Dependency, lint and 165-file format checks passed. Pytest passed 1,400 tests with one existing Starlette TestClient/httpx deprecation warning. |
| Original `candidate_cpu.py development` and `held-out --freeze 566930c29acc0dc8e46cd02df7b66a21ad738e7039cc52f55132d978a9b862f0` under the retained CPU candidate | 24 + 24 live queries, reproduced all four Phase 13.2 variants. |
| `python -m scripts.evaluate_export_refinement` and `--live`, `python -m scripts.evaluate_export_evidence` | Both 11-case lexical evaluations ran. All 8 labeled live refinement decisions and all 20 live evidence cases matched. |
| Frontend `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build`, `npm.cmd run typecheck` | Passed. Vitest 288/288 over 31 files, production generated 20/20 static pages. The initial parallel typecheck hit missing transient Next dev route types and the retry passed. |
| Frontend `npm.cmd run test:e2e -- --config playwright.consultant.config.ts` | 4/4 controlled Chromium tests passed. The spawned Next dev process hung during shutdown and was stopped before Playwright exited successfully. |

| R7 criterion | Status and evidence |
| --- | --- |
| Frozen historical split, existing datasets, vectors and artifacts preserved | Passed. Verified historical LF digest and unchanged tracked fixtures. Reused the two pinned parent sets and retained model and vector profile. |
| Historical baseline reproduced, discrepancies documented | Passed. All original ablations reproduced Phase 13.2. Older v1 score and timing differences are recorded above. |
| Per-query historical misses analyzed | Partial. All seven ranked and attributed with provisional linguistic interpretation. Native reconciliation is open. |
| Reviewer participation accurately recorded | Passed. Zero independent reviewers participated. |
| Exact, lexical, E5 and hybrid ablations | Passed locally. Both the original runner and the six R7 paired runs used real E5 and the restricted reader. |
| Measured failure modes addressed using development cases | Partial. Local-digit act IDs repaired. Local-language lexical quality and one Sinhala historical miss improved under the offline configuration. Other Tamil/Sinhala misses remain. |
| Independent EN/SI/TA infrastructure | Local scoring checks passed. External reviewer verification, controlled replay and qualification remain pending. |
| Final suite genuinely reviewed and frozen | Blocked pending independent reviewers and owner approval. |
| Answerable, ambiguous, out-of-scope, stale and revoked cases | Verified in existing and R7 development controls plus a controlled withdrawal replay. Independent coverage is pending. |
| Recall@5 ≥80% per language, MRR@5 ≥0.65 overall | Blocked on independent evaluation. Historical and R7 development results do not meet both thresholds. |
| Warm retrieval p95 ≤1 second | Passed in serial local runs. Intended load and authenticated combined-stack performance remain unmeasured. |
| Zero unauthorized delivery | Passed in defined controlled cases and the observed pinned-reader checks. Live grant changes and fresh signed-in workflow remain open. |
| Source editions, model revision, case counts and vector compatibility | Passed locally with genuine CPU E5 and the existing restricted pgvector function. |
| Evidence sufficiency and fallback | Passed for supplied live evidence and controlled failure cases. The public generation gate remains closed. |
| Outstanding release gates documented | Passed. See the protocol and roadmap. Keep R8 regulatory rule recovery and R9 substantive generation separate. |

Technical review should begin with Unicode act handling, the historical per-query report, and approval of the independent sample plan. The remaining release decisions require native-language and evidence review, the frozen independent scorecard, representative performance, authenticated workflow evidence and separate deployment approval.

## Change inventory

| Path | Purpose |
| --- | --- |
| `backend/app/modules/export_query.py` | Bounded, versioned offline terminology variants |
| `backend/app/modules/export_references.py` | Canonical act identifiers from Unicode decimals |
| `backend/app/modules/export_retrieval.py` | Explicit planner selection for paired evaluation |
| `backend/app/modules/r7_evaluation.py` | Independent judgments, validation and provision metrics |
| `backend/app/modules/retrieval_evaluation.py` | Preserve legacy lexical ranking limits and allow full ordering for independent provision compaction |
| `backend/scripts/evaluate_r7_retrieval.py` | Restricted-reader ablations, per-case ranks, freeze verification and timings |
| `backend/tests/fixtures/export_retrieval_r7_development_v1.json` | Author-created R7 development probes |
| `backend/tests/test_export_evidence.py` | Controlled source injection regression |
| `backend/tests/test_export_retrieval.py` | Projected source withdrawal and semantic fallback tests |
| `backend/tests/test_r7_retrieval_evaluation.py` | Unicode, glossary, fusion, judgments, metric and digest regressions |
| `docs/architecture/development-roadmap.md` and `docs/architecture/functional-recovery-audit.md` | R7 status and release gates |
| `docs/architecture/functional-recovery-r7-multilingual-retrieval.md` | Evaluation and technical review record |
