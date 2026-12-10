# Step 10.2 multilingual retrieval verification

Step 10.2 is conditionally technically approved and complete for continued local development. Multilingual release approval remains pending. Step 10.3 is ready to begin using the typed candidate contract.

## Implementation

The internal `ExportQuery` → `QueryPlan` → `ExportRetriever` path returns ranked candidates for the two reviewed English EU editions of Regulations 1007/2011 and 2023/988. The plan retains the exact original question in request memory, a separate NFC and whitespace-normalized string, and the additive lexical string. Requests accept 1–2,000 Unicode code points, reject whitespace-only and joiner-only input, surrogate code points and unsafe controls, and retain Sinhala and Tamil combining marks, zero-width joiners and non-joiners, punctuation, identifiers, numbers, units, categories, negation and exceptions. The semantic encoder checks the 512-token limit including the E5 prefix. An over-limit embedding request returns a typed input limit outcome.

The script heuristic reports Latin, Sinhala, Tamil, mixed, ambiguous or unsupported input. A Latin signal alone supplies no language identification. The response-language preference overrides inference. Single-language Sinhala or Tamil signals, including alongside Latin, provide the default when unambiguous. Unresolved cases use English as the default and retain their script outcome. The jurisdiction field admits explicit two-letter codes and limits retrieval to `EU`. Textual jurisdiction conflicts and applicability are deferred to Step 10.3.

`eur-lex-export-terms-v1` includes 16 working Sinhala and Tamil phrase mappings for fibre composition, pure cotton, textile labelling, the EU, contact details, general product safety, safety assessment and accident reporting. Each mapping identifies the development information need that supplied the phrase. The English aliases use vocabulary from the approved editions. They are exact phrase triggers with additive domain terms, including related terms such as postal and electronic addresses. They do not imply a legal interpretation. Unqualified or uncertain terms have no mapping. Whole-phrase Unicode matching adds at most four distinct English aliases to the lexical representation. These mappings have implementation review only and still require native-speaker review. The direct semantic query receives no aliases or automatic translation. The optional semantic expansion experiment requires a reviewed query variant and was not run.

### Candidate identity and rights

- The loopback `cgai_retrieval_login` reads edition metadata from `evidence.current_knowledge_evidence` in a read-only, repeatable-read transaction. The projection checks current rights, applicability dates, active and ready status, analysis permission, and permission revision. Before scoring, the adapter rejects unexpected EU editions and binds both allowed version UUIDs, edition labels and act URLs on the passage read. It verifies the Phase 07 parent counts and identity/content digests for both editions. SQL uses bound parameters and caps the row count and per-parent byte size.
- The semantic channel reuses `PgSearch`, CPU `intfloat/multilingual-e5-small` at `614241f622f53c4eeff9890bdc4f31cfecc418b3`, the original normalized question with the `query: ` prefix and 384-dimensional unit vectors. The existing pgvector function independently checks current embedding rights and complete compatible segment coverage. It returns the highest-ranked segment for each parent, with a lower segment ordinal breaking an exact segment tie. The adapter verifies membership, model and input revision, span fingerprint, attribution, section, edition link, license and embedding permission revision.
- Lexical retrieval uses the existing Unicode tokenizer and an IDF ranker over approved titles, act and edition identifiers, locators and parent text. It adds four score points per exact recognized reference in those labels. A reference and its individual tokens may both contribute. The channel returns up to 12 positive matches. The historical lexical comparison uses the original title/section/text scorer, without added aliases or reference scoring.
- Equal-weight reciprocal rank fusion uses one-based ranks and `k = 60`. It credits each `(version_id, chunk_id)` once per channel, with no contribution from a missing rank. The best component rank and then ascending version and chunk UUIDs break ties. The result holds at most 24 parents, both component ranks and scores, and the winning semantic span where present. Cosine, term and fusion scores have different scales. Each represents ranking, never confidence or legal applicability.
- The result exposes hybrid, semantic, lexical or unavailable mode with controlled reason codes. A failed channel can degrade only after common source and corpus verification. An empty lexical match list is a successful channel result. Missing semantic coverage is an unavailable channel when the verified corpus is present. Cancellation, an exhausted overall deadline, common rights failure or an unsupported explicit jurisdiction returns no candidates.

The operator starts one CPU worker from the existing offline cache. The per-request gate accepts one in-flight retrieval per retriever, without a queue. The warmed path uses a four-second absolute budget, transaction and statement timeouts, and reserves time to return verified lexical candidates if embedding fails. A cancelled or timed-out embedding worker is terminated before reuse. The operator warm-up has a separate 90-second cap. A standalone cold diagnostic took about 55 seconds, including a separate cache validation, while the first 24-second startup attempt stopped before any scoring. Startup and normal health remain independent of worker readiness. The local CLI measures no API-wide admission, production throughput or whole-host resource envelope.

## Development comparison and freeze

The frozen Phase 07 evaluation provides six answerable queries and two out-of-corpus queries per language in each split. It uses the official act identifier and article or other source locator as the relevance identity. The existing Recall@1, Recall@3, Recall@5 and MRR@5 implementations are reused. Distinct chunks from one article can occupy separate ranking positions, and the recall numerator credits the article once. Multiple segments of one chunk never occupy multiple positions.

Development with 24 real local queries used fixed channels of 12 candidates and equal RRF. Each language cell shows successful queries out of six. Every answerable need in this fixture has one relevant locator.

| Method | English | Sinhala | Tamil | Overall Recall@5 | Overall MRR@5 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Direct E5 | 6/6 | 4/6 | 3/6 | 13/18, 72.2% | 0.495 |
| Historical lexical | 5/6 | 0/6 | 0/6 | 5/18, 27.8% | 0.157 |
| Terminology-assisted lexical | 6/6 | 4/6 | 4/6 | 14/18, 77.8% | 0.468 |
| Hybrid RRF | 6/6 | 6/6 | 6/6 | 18/18, 100% | 0.775 |

Hybrid RRF was selected on development because it retained English Recall@5 and MRR@5, improved Sinhala and Tamil Recall@5, and had the highest overall MRR@5. The selected and frozen configuration is `export-retrieval-v1`, terminology `eur-lex-export-terms-v1`, 12 parents per channel, equal RRF with `k = 60`, fixed exact-reference scoring, no semantic expansion and the pinned E5 profile. The Git/LF fixture digest is `4198a12e7c9fe71eb6a3f6dfaa40d649ebbd7d08c2ff38f7c753a8d218f309c7`. The implementation manifest SHA-256, recorded before the historical held-out run, is `1b1eb6f8f5b4a777a67f457ba4887242258accd155ec5683734d64d679134ae2`. It covers the LF-normalized files listed in the runner’s `IMPLEMENTATION` manifest and the fixture digest.

From `backend/`, run the approved local benchmark with the existing cache and retrieval role:

```powershell
.\.venv\Scripts\python.exe -m scripts.evaluate_export_retrieval development
.\.venv\Scripts\python.exe -m scripts.evaluate_export_retrieval digest
.\.venv\Scripts\python.exe -m scripts.evaluate_export_retrieval held-out --freeze 1b1eb6f8f5b4a777a67f457ba4887242258accd155ec5683734d64d679134ae2
```

The development mixed Sinhala–English replay returned 19 distinct parents with identical order and fused scores for both normalized-equivalent requests. Twelve semantic winners included one second segment. The first fused locator was Article 20 of the textile regulation, although the query included Article 9. The literal reference is a ranking signal and requires a separate reference and applicability check before selecting evidence.

## Historical held-out regression

The existing 24-query historical split ran once after freezing. It had 18 answerable queries and six out-of-corpus queries. The implementation digest matched the development run, and the historical direct E5 and lexical figures reproduced. This split is a historical regression. The independent final evaluation remains a release requirement.

| Method | English Recall@5 / MRR@5 | Sinhala Recall@5 / MRR@5 | Tamil Recall@5 / MRR@5 | Overall Recall@5 | Overall MRR@5 |
| --- | --- | --- | --- | ---: | ---: |
| Direct E5 | 5/6, 83.3% / 0.833 | 3/6, 50.0% / 0.417 | 2/6, 33.3% / 0.333 | 10/18, 55.6% | 0.528 |
| Historical lexical | 5/6, 83.3% / 0.722 | 0/6, 0% / 0.000 | 0/6, 0% / 0.000 | 5/18, 27.8% | 0.241 |
| Terminology-assisted lexical | 5/6, 83.3% / 0.722 | 0/6, 0% / 0.000 | 0/6, 0% / 0.000 | 5/18, 27.8% | 0.241 |
| Hybrid RRF | 6/6, 100% / 0.875 | 3/6, 50.0% / 0.417 | 2/6, 33.3% / 0.333 | 11/18, 61.1% | 0.542 |

Against direct E5, hybrid improved English by 16.7 percentage points and overall Recall@5 by 5.6 points. Sinhala and Tamil were unchanged. Overall MRR@5 improved by 0.014. Hybrid and E5 each had overall Recall@1 of 9/18 and Recall@3 of 10/18 on this split. The provisional release target remains at least 80% Recall@5 per language. English passed at 6/6, Sinhala missed at 3/6 and Tamil missed at 2/6. The glossary’s development gains did not carry over to the historical Sinhala and Tamil questions. The gap between the development and historical results raises a concern about possible development-set overfitting. Its cause is unverified. Hybrid selection is supported by the development comparison. Generalization requires an independent final evaluation.

### Out-of-corpus behavior

Each split has six out-of-corpus questions. Candidate counts below describe complete rankings before slicing to five for the benchmark. The overlap counts are distinct top-five locators shared with answerable rankings. Empty rankings have no score.

| Split and method | Candidate count × queries | Out-of-corpus first score | Out-of-corpus pooled top-five scores | Answerable first score | Shared top-five locators |
| --- | --- | --- | --- | --- | ---: |
| Development E5 | 12 × 6 | 0.803885–0.815124 | 0.785165–0.815124 | 0.794500–0.879661 | 11/15 |
| Development historical lexical | 0 × 4, 5 × 2 | 4.901641–7.242961 | 1.005748–7.242961 | 6.132396–13.386695 | 3/10 |
| Development assisted lexical | 0 × 4, 12 × 2 | 4.901641–7.242961 | 1.005748–7.242961 | 3.048247–13.386695 | 3/10 |
| Development hybrid | 12 × 4, 21 × 1, 24 × 1 | 0.016393–0.030118 | 0.015385–0.030118 | 0.030679–0.032787 | 10/16 |
| Historical E5 | 12 × 6 | 0.796606–0.818312 | 0.784112–0.818312 | 0.821227–0.911191 | 8/14 |
| Historical lexical | 0 × 4, 5 × 2 | 5.143677–10.678300 | 1.247783–10.678300 | 10.345927–16.764464 | 6/8 |
| Historical assisted lexical | 0 × 4, 12 × 2 | 5.143677–10.678300 | 1.247783–10.678300 | 10.345927–16.764464 | 5/7 |
| Historical hybrid | 12 × 4, 21 × 1, 24 × 1 | 0.016393–0.029958 | 0.015385–0.029958 | 0.016393–0.032787 | 11/18 |

Both channels found candidate evidence on some out-of-corpus questions. Hybrid returned candidates for all six historical out-of-corpus questions. Eleven of their 18 distinct top-five locators also appeared in answerable rankings, and the first-score ranges overlapped. Use independent scope and evidence checks in Step 10.3. This experiment establishes no score threshold or abstention accuracy.

## Local measurements and security

Both runs used Python 3.10.6, CPU PyTorch 2.10.0+cpu, Transformers 4.57.6, Tokenizers 0.22.2, Safetensors 0.7.0, huggingface-hub 0.36.2 and NumPy 2.2.6. CPU inference, pgvector search and the lexical and fusion paths used the actual local corpus and pinned E5 weights. Each column uses 24 sequential requests from its split, including six out-of-corpus requests. Windows worker peak working set came from the OS process counters. The end-to-end measurement covers the admitted retrieval call with an open loopback connection and a warmed model. The semantic database phase includes verifying the returned provenance. Cold-worker figures measure a new worker starting against the existing on-disk cache, once per split. The development mixed replay adds two requests outside the timing distributions.

| Stage | Development p50 / p95 | Historical p50 / p95 |
| --- | ---: | ---: |
| Rights and corpus snapshot | 10.73 / 13.67 ms | 9.92 / 17.63 ms |
| Query embedding and worker IPC | 29.72 / 43.92 ms | 30.45 / 53.45 ms |
| Semantic DB lookup and result checks | 20.03 / 40.49 ms | 35.55 / 49.24 ms |
| Lexical ranking | 34.78 / 53.48 ms | 33.06 / 38.11 ms |
| Fusion | 0.17 / 0.36 ms | 0.11 / 0.19 ms |
| End-to-end warm retrieval | 100.77 / 148.40 ms | 118.63 / 152.93 ms |
| Cold worker startup | 13.68 s | 12.43 s |
| Peak worker working set | 625.3 MiB | 625.4 MiB |

The restricted retrieval login had SELECT on the protected projection and EXECUTE on the bounded search function. It lacked read access to raw chunks and vectors and write access to raw chunks. The anonymous, authenticated and market reader roles lacked access to both retrieval entry points and the checked raw tables. The runtime used the restricted reader throughout. A direct local check with the worker absent returned 12 verified EU candidates in lexical mode. With an explicit US jurisdiction it returned zero candidates. Controlled tests exercised unexpected sources, editions and hashes, incompatible embedding payloads, SQL parameter handling, deadlines, sanitized errors and degradation. The application exposes no retrieval route and processes no owner context at this step.

Public quotation, public display and external model processing each require separately verified rights. Generation latency and concurrent model feasibility remain unmeasured.

The focused suite passed 48 tests and the affected retrieval and ingestion suites passed 103 tests including those 48. The full backend suite passed all 926 tests with one Starlette TestClient deprecation warning. Ruff lint, Ruff format verification and dependency consistency checks passed. Inference-disabled Uvicorn returned HTTP 200 for health and OpenAPI with 25 paths and 33 operations. Frontend files were unchanged.

## Preservation and Step 10.3 handoff

The existing read-only audit matched 107 historical fingerprints, 14 supplemental comparisons and 54 Storage files. Local counts were 14 migrations, 300 fictional market listings, 900 fictional observations, 90 WDI observations with 89 numeric and one missing, four historical product vectors, 122 knowledge chunks, 130 knowledge vectors and two approved editions. The textile and general product safety editions retained 43/48 and 79/82 parents/segments respectively. Both frozen evaluation fixtures and the existing Phase 09 limitations and 15 Phase 12 requirements were preserved.

The typed contract is ready for Step 10.3. Its implementation is pending.

- Resolve exact article references against the regulatory document identity and edition. The mixed Sinhala–English replay ranked Article 20 first despite the explicit Article 9 reference. Treat rank as candidate order and verify the requested locator independently.
- Assess jurisdiction, regulatory scope, product applicability, exact references, exceptions, evidence completeness and conflicts. Establish when to ask for clarification or abstain, including when retrieval is degraded. Similarity and RRF scores alone cannot establish answerability.
- Gather new native-reviewed Sinhala and Tamil development cases to assess terminology coverage and ranking. Keep the frozen historical judgments for regression and derive future terminology mappings from the new development cases.

Separate gates remain for independent final evaluation, native-speaker review, citation delivery rights, grounded generation and model selection, resource and hosted feasibility, and genuine authenticated integration. [Phase 10 release gates](phase-10-rag-architecture.md#evaluation-and-release-gates)
