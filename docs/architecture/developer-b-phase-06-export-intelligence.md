# Developer B Phase 6: portable evidence retrieval and honest intelligence

January 1, 2027. Branch `feature/devb-phase-06-export-intelligence`, following
pushed Phase 5 `23a22621`. All model integrations remain disabled.

## Actual regression and fix

The reviewed corpus loaded correctly, but the fresh demo's lexical assessment
returned `rights_unavailable`. Its document/version/chunk UUIDs derive from the
installation's source UUID; the existing retrieval pins contained original-database
UUIDs. The raw documents, editions, passage counts and text were identical.

Retrieval now resolves one unambiguous local version for each of the two reviewed
edition/official-URL pairs. For a new namespace it verifies local document/version
and chunk derivation, section ranges, complete unique ordinals and all passage
counts, then normalizes identifiers to the reviewed reference namespace to verify
the existing complete corpus hash. Content pins, protected-view permissions,
language/authority/title checks, timeouts and limits are retained. The evidence
index uses those verified local identities for provision lookup. No database ID,
record, source permission, model pin or migration was changed.

This fixes reading identical evidence on another installation. It does not grant
substantive delivery, approve another edition, enable semantic inference or qualify
new Article 1 model delivery in that namespace. The existing generated-delivery
checks remain unchanged and require separate qualification before activation.

Browser verification also found that consultant dropdown accessible names included
all option text. Destination and response-language controls now have separate
explicit labels and stable IDs. Three locale regressions cover exact names.

## Actual acceptance

- `scripts.check_demo_lexical --local-demo` selected the expected Article 1 edition,
  locator, source URL, license and text hash through the actual restricted reader.
  Retrieval mode was lexical; semantic availability was explicitly absent. No
  model or generated answer was used. The command reuses the isolated-target guard.
- All five offered markets returned 15 retained WDI observations each, with actual
  attribution. The fixture is raw Batik fabric, which is not silently reclassified
  as a scarf comparable. The existing missing-product/comparable gates withheld
  asking-price output. Country trade data was not used as craft demand or prices.
- Actual authenticated English, Sinhala and Tamil unsupported-provision requests
  returned localized predefined abstention, lexical mode, no claims, no fabricated
  citations and no model. Unsupported jurisdiction/topic returned out-of-scope.
- Supported evidence with drafting disabled returned `GENERATION_UNAVAILABLE`.
  Another owner's attached product returned 404. The real browser displayed the
  Tamil abstention and passed 375/768/1440 px overflow checks; its screenshot was
  visually reviewed.
- 640 export regression tests passed, including nine new local-namespace/corpus
  cases. Altered text with a recomputed ID, wrong IDs/ordinals, missing content,
  unknown edition/URL and ambiguous versions fail closed. Existing delivery,
  consultant, scope, owner, cancellation and quota tests remain passing.
- 44 focused frontend consultant tests passed. The ten local-target provisioning
  tests still pass after factoring the shared guard. Ruff lint/format, targeted
  ESLint and strict TypeScript passed. Backend retains the two existing dependency
  deprecation warnings.

The live harness is `node.exe tests/live/intelligence.mjs --local-demo` from
`frontend/`. Sanitized evidence is ignored under
`backend/test-results/devb-live/phase-06-intelligence.json`. Source metadata shown
by the read-only CLI is not a delivered legal answer; public substantive citations
remain governed by the existing delivery boundary.

## Remaining gates

Generated answers, current model access, semantic retrieval quality and multilingual
generation require separately authorized AI activation and evaluation. Pinned
English legal text is not proof of translated-source coverage or current legal
advice. No wider jurisdiction, pricing, marketplace eligibility or customs advice
was inferred. Hosted retrieval remains deliberately disabled until its separate
reader/grant review; no cloud setting or deployment was changed.
