# Step 9.3 market matching

Step 9.3 is complete and technically approved for continued local development. The approval covers `market-ranking-v1`, controlled hybrid scoring, the owner-scoped `POST /matches` operation and the frozen fictional evaluation. The operation reuses `cgai_market_reader` and required no new migration.

FastAPI admits the ordinary session, resolves the owner's completed business and current product revision, and requires a category-compatible subtype before using the Step 9.2 reader. The subtype comes from explicit query scope or an eligible current confirmation. The engine scores the typed retrieval cohort after source rights, mode, taxonomy, subtype, market, freshness, currency and offer-basis checks. Before responding, it rechecks the owner snapshot and the evidence used by the retrieval. The endpoint uses separate private product and read-only commercial database connections. [API contract](../api/market-intelligence-contract.md#market-matches) · [Step 9.2 reader](phase-09-evidence-retrieval-verification.md)

## Ranking policy

| Field | Artisan value | Evidence value and comparison |
| --- | --- | --- |
| Production technique | Authoritative catalogue `production_technique` | Exact equality with the evidence `craft_technique` code in the catalogue technique vocabulary |
| Pattern | Human-confirmed pattern for the current revision and ready image | Exact equality after mapping recognized confirmed labels to lowercase evidence codes |
| Colours | Authoritative catalogue colour codes | Jaccard similarity, the size of the intersection divided by the size of the union |
| Materials | Authoritative catalogue material codes | Jaccard similarity over the approved code sets |

`market-ranking-v1` averages the comparable field scores with equal weight and requires two comparable fields. Category and subtype establish eligibility. Missing and incompatible values contribute no field score. Known differences contribute zero. Explanations include exact, partial and differing outcomes, unknown artisan and candidate values, incompatible vocabulary, compared values, coverage and weights. Groups with fewer than two comparable fields are unscored and show rows by recency and listing UUID.

Qualified groups use the exact set of compared fields and available modalities. The structured signal is required for a score. More available modalities appear first, followed by more comparable structured fields. Same-size groups use a stable field and modality order. Quoted and unpriced sections within an identical field and modality group are ordered by their first item's relevance key. Scores are comparable within the same field and modality set. Within a group, sort by score rounded to eight decimal places, then descending observation timestamp, then ascending listing UUID. The default display limit is 10 and the maximum is 25 across groups. The approved Step 9.2 cohort limits and distinct counts remain independent of display.

For compatible signals the score is the sum of weighted normalized similarities divided by the sum of the weights of the available signals. Provisional full weights are 0.40 structured, 0.35 text and 0.25 visual. Map dot-product cosine over unit-checked vectors from `[-1, 1]` to `[0, 1]` using `(cosine + 1) / 2`. Validate the Phase 08 pinned OpenCLIP profile, revision, weight identity, text and preprocessing versions, runtime and normalization, modality, owner product and revision, market observation lineage, source revision and rights, finite values and 512 dimensions. The unit norm tolerance is 0.0001, as in the Phase 08 database constraint. Image similarity additionally requires image processing rights. Raw cosine stays internal. The current reader has no approved commercial vectors. Default requests use structured-only matching and report missing modalities. Strict hybrid requests check current product metadata and require both eligible commercial signals. Controlled tests cover hybrid scoring with mathematical vectors only.

## Frozen fictional evaluation

The four query briefs, 48 distinct candidate identities and judgments were frozen before implementing the scorer. The two development cohorts and two held-out cohorts are disjoint. A mock buyer brief requires the accent colour and prefers a motif. Grade 0 means the required colour is absent, grade 1 means the colour is present and grade 2 means both criteria are met. Technique and material can contribute to matching and play no role in those judgments. The fixtures are single-source generated data with limited variation, and the grading shares attributes with the relevance score. The evaluation measures behavior on these briefs. [Frozen judgments](../../backend/tests/fixtures/market_matching_evaluation.json) · [Read-only runner](../../backend/scripts/evaluate_market_matching.py)

Run `python -m scripts.evaluate_market_matching` from the backend environment with the existing loopback reader provisioned. The runner checks each cohort's identity and snapshot digest, then compares the top five from structured ranking with the top five ordered by most recent observation and ascending listing UUID. Recall divides relevant hits by all relevant listings in that cohort. Precision divides hits by five. MRR is the reciprocal rank of the first relevant result, or zero for a miss. nDCG divides discounted gain by ideal discounted gain using gain `2^grade - 1` and discount `log2(rank + 1)`. Aggregates are query macro averages. A brief with zero relevant candidates is reported and omitted from the metric averages. All four cases had relevant candidates.

| Case | Eligible / relevant | Structured Recall / Precision / MRR / nDCG @5 | Baseline Recall / Precision / MRR / nDCG @5 |
| --- | ---: | --- | --- |
| Development, USA blue bag | 12 / 4 | .750 / .600 / 1.000 / .926 | .250 / .200 / 1.000 / .172 |
| Development, AUS red scarf | 18 / 4 | .750 / .600 / 1.000 / .852 | .500 / .400 / .333 / .194 |
| Holdout, GBR brown cushion | 9 / 4 | 1.000 / .800 / 1.000 / 1.000 | .500 / .400 / .250 / .179 |
| Holdout, DEU green table textile | 9 / 1 | 1.000 / .200 / 1.000 / 1.000 | .000 / .000 / .000 / .000 |
| Development mean | 2 queries | .750 / .600 / 1.000 / .889 | .375 / .300 / .667 / .183 |
| Holdout mean | 2 queries | 1.000 / .500 / 1.000 / 1.000 | .250 / .200 / .125 / .090 |
| Overall mean | 4 queries | .875 / .550 / 1.000 / .945 | .313 / .250 / .396 / .136 |

There were zero out-of-cohort, duplicate or wrong-scope results. The scores are provisional and the two held-out queries provide limited evidence. Commercial relevance and real multimodal retrieval remain unmeasured.

## Live results and preservation

The retained fictional owner product was revision 3. For USA, USD, `each` and `textile_bag`, observed mode returned HTTP 200 with `insufficient_evidence`, `no_authorized_evidence` and zero results. Explicit demo mode returned HTTP 200 with 12 eligible listings and 12 price comparables. The default response displayed 10 and a limit of 25 displayed all 12. Repeated rankings matched. The top three were fictional bag 0191 at 0.50, 0181 at 0.50 and 0196 at 0.25. Scores used confirmed pattern and catalogue colours, with unknown technique and materials disclosed. Text and visual modalities were unavailable. The strict live request returned `409 EMBEDDINGS_REQUIRED`.

Real admission rejected missing and malformed bearer credentials. Positive and cross-owner cases used retained identities at the admission boundary with real owner-scoped connections. The owner received 200, the other owner received 404, and a stale revision received 409. Fresh successful provider sign-in and genuine browser integration remain Phase 12 verification work. Ordinary Uvicorn startup with inference disabled returned HTTP 200 for health and OpenAPI, with 23 paths and 31 operations. The full backend suite passed 778 tests including 54 matching tests, with one existing Starlette TestClient deprecation warning.

PostgreSQL retained 14 migrations, 300 fictional listings, 900 fictional observations, 90 WDI observations with 89 numeric and one missing value, four product vectors and 130 knowledge vectors. The 107 historical and 14 supplemental fingerprints cover private data, source permissions, 54 Storage files, frozen evaluation files, existing environments and cleanup manifests. This step added a sanitized fictional judgment fixture.

Step 9.4 is ready to begin. Use the full Step 9.2 price-comparable cohort and preserve the requested mode, currency, unit, distinct listing identity, latest eligible observation, exact Decimal asking price, provenance and freshness. Matching eligibility and price comparability are separate. The verified demo scope retained 12 price comparables at the default matching display limit of 10. Apply the approved independent cost-floor formulas and require at least five distinct eligible listings for quartiles. Observed evidence, FX, authorized commercial embeddings and production approval remain separate gates. [Approved independent pricing formulas](phase-09-market-intelligence-architecture.md#deterministic-pricing) · [Phase 09 and Phase 12 requirements](development-roadmap.md#phase-09-market-intelligence)
