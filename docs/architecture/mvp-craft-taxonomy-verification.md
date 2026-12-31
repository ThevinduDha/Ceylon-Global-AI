# MVP craft catalogue expansion

Date: 2026-12-30. Branch: `feature/mvp-craft-taxonomy`, based on the existing integrated marketplace baseline `10cda5a`. This is an isolated worktree; the previously running application and other feature worktrees are preserved. Changes were verified on this feature branch; no deployment was performed.

## Scope and behavior

The manual product catalogue now supports 12 categories and 11 crafts. All five original categories and three original crafts remain valid. New codes have English, Sinhala and Tamil labels.

| New categories | New crafts |
| --- | --- |
| `woodcraft` | `wood_carving` |
| `ceramics_pottery` | `pottery`, `ceramics` |
| `jewellery` | `jewellery_making` |
| `basketry` | `basket_weaving` |
| `coconut_shell_craft` | `coconut_shell_crafting` |
| `traditional_handicraft` | `traditional_handicraft` |
| `other_handmade` | `other_handmade` |

The existing product editor, API inputs and responses, catalogue filters, public portfolio, marketplace and human review contracts reuse the expanded vocabulary. Catalogue summary validation accepts up to 36 category/status groups instead of 15. Optional portfolio-description wording covers every new category and craft in all three languages, using only the existing owner-confirmed inputs. This does not enable a description provider or claim a model result.

Materials and production techniques retain their existing optional vocabulary, including `other`; broader material recognition and vocabulary design remain separate work. Business onboarding retains its existing `other_craft` option. No new model, dataset, evidence coverage or export eligibility is claimed.

Automatic analysis and embedding generation require both an original textile category and an original textile craft. Unsupported new requests return the documented `ANALYSIS_OUTSIDE_PILOT` error; the Studio disables generation and offers manual editing. Authorized history and analysis replay behavior remain intact. The fixed five-letter image-model protocol and export-consultant textile scope remain unchanged. Export evidence vocabularies and readiness scope are preserved.

## Verification

- Backend: 377 focused tests passed across taxonomy, products, analysis, embeddings, hybrid/local vision, portfolio descriptions, export readiness and export consultant suites. Two existing dependency deprecation warnings concern OpenTelemetry logs and Starlette/httpx.
- Frontend: 82 focused tests passed across seven unit/component files, including actual product-form submission using translated woodcraft options in all three languages and disabled automatic analysis for unsupported crafts.
- Ruff lint and format checks passed for all 205 backend Python files. Frontend ESLint and strict TypeScript checks passed. Production build passed.
- Generated OpenAPI response schemas expose all 12 category and 11 craft codes. Product input JSON schema agrees; existing request-envelope routes preserve their current OpenAPI shape.
- Three controlled Chromium marketplace scenarios passed at 375, 768 and 1440 pixels, covering gallery controls, language changes and light theme. These use synthetic service responses, not live database writes, and do not establish a full native-language/detail/theme matrix or persistence of new crafts. Playwright emitted existing `NO_COLOR`/`FORCE_COLOR` warnings.
- The repeatable migration rehearsal passed on fresh disconnected Docker resources: transaction rollback restored the old constraints; forward application preserved the original rows and security catalogue snapshots; every added code was accepted; unknown codes were rejected; restricted-role reads returned 30 rows for the seeded owner, one for the second owner and zero without an identity. The rehearsal removed only its own containers and network.

Rehearse with the repository backend Python environment:

```powershell
python -m scripts.rehearse_craft_taxonomy --disposable
```

The rehearsal applies the first five catalogue foundation migrations and the new taxonomy migration. It is not a full staging-chain rehearsal, a live hosted test or an end-to-end application write against the existing database.

## Rollout and remaining checks

`supabase/migrations/20261230100000_expand_product_craft_taxonomy.sql` is prepared only. It has not been applied to the existing local database or a cloud project. It expands two check constraints, validates both, sets a five-second lock timeout and contains no data mutation or grant/policy changes. Apply it transactionally through the existing approved migration process after reviewing the target and current migration history. A busy database can reject the lock attempt; retry in an appropriate maintenance window.

Coordinate application versions before enabling new writes. Apply the reviewed migration, release matching backend/frontend contracts together, then smoke-test authenticated create/edit/filter/publication and owner isolation on the intended test target. Returning to an older application after new codes have been saved requires a separate data-aware plan; do not silently relabel or delete those products.

Native-speaker review of the new translations and live end-to-end persistence checks on an approved target remain pending. The new feature is not yet visible in the original running local application. No production credentials, SSL settings, cloud configuration, payments or existing database contents were changed.
