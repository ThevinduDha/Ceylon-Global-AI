# Developer B Phase 7: actor UI acceptance

January 1, 2027. Branch `feature/devb-phase-07-ui-acceptance`, following pushed
Phase 6 `c2ab9a80`. Existing layouts, tokens, controls and typography were reused.

## Actual browser acceptance

The opt-in `node.exe tests/live/ui.mjs --local-demo` run passed against actual
authenticated local services and retained synthetic records:

- Artisan catalogue, Buyer orders and Operator evidence screens in English,
  Sinhala and Tamil, light and dark themes, at 375/768/1440/1920 px: **72 viewport
  combinations** passed horizontal-overflow checks.
- Actual language/theme menus operated by keyboard; selections survived reload.
  System theme followed emulated dark and light OS preferences for all actors.
- Skip links showed focus and moved focus to main content using Enter. Reduced
  motion was emulated and recognized; existing global reduced-motion CSS remains.
- The real Buyer's empty saved collection displayed its expected empty state.
  No uncaught page errors occurred in the complete successful matrix.
- Representative Tamil mobile/light catalogue, English desktop/dark orders and
  Sinhala mobile/dark evidence screenshots were visually reviewed. Synthetic
  names and retained source identifiers remain intentionally untranslated.

Screenshots and sanitized results remain ignored in
`backend/test-results/devb-live/ui/` and `phase-07-ui.json`. This is targeted UI and
keyboard evidence, not a formal whole-site accessibility certification.

## Verification refinements

An immediate resize measurement briefly saw the Operator chart at 543 px during
a change to 375 px. A direct diagnostic measured 375 px after two animation frames,
with no remaining overflow. The shared harness now waits for ResizeObserver-backed
charts to commit before measuring; the assertion and numeric width limit remain.
No application CSS or chart behavior was changed to hide an overflow.

Ubuntu CI review also identified that the local provisioning tests inherited
Windows `LOCALAPPDATA` and a modified PATH from their host. The mocked fixture now
supplies its own directory and restores PATH. All ten tests passed with the real
`LOCALAPPDATA` absent; no Docker command ran in those unit tests.

The current frontend production build, including strict TypeScript, passed before
this browser matrix. The complete frontend unit/component suite passed **423 tests
across 43 files**, with one intentional hosted-only skip. It includes existing
loading, empty, error, retry, success and authentication/validation state coverage.
The serial run took about nine minutes on this machine with the development server
stopped to avoid compilation contention. Full frontend ESLint and the changed
backend fixture's Ruff lint/format checks passed.

## Observed runtime limitation

One fresh sign-in returned 503 during a rerun. Supabase services were healthy; API
liveness took about 0.3 seconds, while a cold frontend sign-in page took about
8 seconds and the 8 GB machine had roughly 0.9 GB free memory. The subsequent
warmed serial matrix passed completely. Some media requests also reached existing
safe unavailable states under load. These observations do not establish reliable
cold-start or concurrent-load performance. Authentication deadlines, rate limits,
session checks and other security controls were not weakened to make tests pass.

No cloud deployment, database deletion, AI activation or shared-design rewrite
occurred. Existing loading/empty/error/success components and simulation disclosures
remain; full regression evidence is kept separate from real-service observations.
