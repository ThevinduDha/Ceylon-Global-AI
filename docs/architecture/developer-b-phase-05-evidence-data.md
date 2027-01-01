# Developer B Phase 5: bounded observed evidence

January 1, 2027. Branch `feature/devb-phase-05-evidence-data`, after pushed Phase 4
`857c772f`. Reused the existing source registry, acquisition, quality, provenance,
restricted database and Operator projection implementations.

## Changes and actual data

The isolated demo had no ingestion login and no retained evidence. Added the
opt-in `scripts.prepare_demo_ingestion --local-demo` command, following the existing
documented provisioning procedure. It verifies exact local configuration, Docker
project ownership, running state and port binding before SQL. It refuses existing
roles or secret files, creates only a restricted login inheriting the existing
writer capability, and saves its random secret to ignored `.env.ingestion`.
No public/API actor receives ingestion privileges. Ten tests cover rejected hosted,
ambiguous and incorrect targets, existing-state preservation and capability scope.

The existing bounded pipelines then acquired and loaded:

| Dataset | Actual retained result |
| --- | --- |
| World Bank WDI | Three approved indicators, six approved countries, 2021–2025: 90 observations, 89 supplied values and one explicit missing value/warning. Three successful HTTPS requests. |
| EU textile consolidation `02011R1007-20180215` | One reviewed English document, 43 eligible chunks, retained section locators/citations. Existing Annex I/VIII exclusions remain quarantined. |
| EU product-safety consolidation `02023R0988-20260529` | One reviewed English document, 79 eligible chunks and retained locators/citations. |

All three rollback-only replay checks passed with zero inserts. The versioned
[manifest](../data/developer-b-mvp-evidence-v1.json) records scope, editions, source
URLs, attribution, timestamps, raw/Silver hashes and limits. Raw/processed files
remain in ignored `data/`, per the repository's dataset policy. No corpus content
or generated credentials were added to Git. The frontend harness now also rejects
ambiguous hosted-mode configuration before local writes.

[World Bank terms](https://data.worldbank.org/summary-terms-of-use) were rechecked;
indicator-specific attribution and conditions remain applicable. EU acquisition
used the individually reviewed pinned editions from the existing document catalog,
with EU/EUR-Lex attribution and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
No pending/restricted marketplace, Comtrade, EDB or whole-page Access2Markets source
was ingested. The public legal-notice page presented a browser challenge during
the review; it was not bypassed. The already authorized official publication API
delivered both pinned editions with their expected structure and provenance.

## Reproduction

From `backend/`, after the guarded one-time local login preparation:

```powershell
.\.venv314\Scripts\python.exe -m scripts.ingest_evidence world-bank --start-year 2021 --end-year 2025
.\.venv314\Scripts\python.exe -m scripts.etl_evidence run <raw-run-id>
.\.venv314\Scripts\python.exe -m scripts.ingest_knowledge retrieve eu-textiles
.\.venv314\Scripts\python.exe -m scripts.ingest_knowledge process eu-textiles <raw-run-id>
.\.venv314\Scripts\python.exe -m scripts.ingest_knowledge load eu-textiles <raw-run-id>
```

Repeat the reviewed knowledge sequence for `eu-product-safety`; use each command's
actual run ID. Preserve existing artifacts and use the corresponding `replay`
commands for idempotency checks. The manifest identifies this specific retained
capture; later WDI revisions may have different hashes. Do not change permissions
or model flags merely to make another document or retrieval mode succeed.

## Verification and limits

89 focused ingestion/ETL/knowledge/provisioning tests passed. Real local loading
and rollback-only replay passed independently of those mocked tests. Operator API
and browser acceptance check the actual retained counts, source eligibility,
successful observed runs and quality display. Generated evidence stays ignored in
`backend/test-results/devb-live/phase-05-evidence.json`.

Live role metadata confirmed LOGIN enabled, superuser/BYPASSRLS false, exactly one
`cgai_evidence_writer` membership with ADMIN/SET false and INHERIT true, and no
SELECT on private profiles. Ruff lint/format and the changed harness's ESLint
passed. Raw corpus acquisition used verified HTTPS without changing TLS settings.

No model embeddings were generated: AI remains disabled. Stored passages are not
proof of semantic retrieval, legal currency, compliance or translated-source
coverage. WDI is annual country-level context, never craft-specific demand or
bilateral trade. Pricing still requires appropriate authorized market evidence;
no marketplace price observations were invented or loaded as real data. Cloud,
original local databases, existing records and migrations remain unchanged.
