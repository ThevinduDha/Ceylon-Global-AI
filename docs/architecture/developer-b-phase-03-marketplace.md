# Developer B Phase 3: marketplace completion

January 1, 2027. Branch `feature/devb-phase-03-marketplace`, following the pushed
Phase 2 commit `2a1c63d2`. Existing application/payment logic was retained; this
milestone closes the current integrated build's real-service acceptance gap.

## Changes and actual results

Added `npm.cmd run test:live-marketplace -- --local-demo`, using the same guarded
isolated demo and private fictional fixtures as Phase 2. The real workflow passed:

- Uploaded a clearly labelled fictional 400 px image through the owner API,
  activated its tea and herbal products, previewed/published its portfolio,
  enabled discovery and explicitly approved the current commercial offers.
- Buyer registration automatically signed in; two Buyers exercised actual local
  authentication. Browser checkout created tea success, failed and cancelled
  orders plus an herbal success order. No provider payment was made.
- Tea quantity two produced LKR 1800.00 with a pack snapshot. Herbal quantity one
  produced LKR 750.00 with bottle and 100 ml snapshots. These are fixture prices,
  not market valuations or real revenue.
- Identical placement returned the same reference; repeated identical completion
  returned the same persisted order. Conflicting terminal outcomes and another
  Buyer's completion returned 409. No provider reference was fabricated.
- Tea stock moved from 10 to 8 for the successful reservation. Failed/cancelled
  attempts temporarily reserved two more and each released them once, returning
  to 8. The made-to-order herbal order did not consume tea stock.
- Buyer, Artisan and Operator API projections agreed on all four orders, totals
  and payment statuses. Another Buyer could not see them. Skipping processing or
  fulfilling a failed order returned 409; sequential processing then fulfilled
  succeeded for the verified simulation.
- Actual Buyer, Artisan and Operator screens displayed the matching references.
  Checkout and order workspaces passed overflow checks at 375, 768 and 1440 px.
- The owning Buyer downloaded English, Sinhala and Tamil confirmation PDFs.
  A4, native text, embedded glyphs and text bounds passed; the Tamil page was
  visually reviewed, including the simulation disclaimer and selling unit.

The first run's one-pixel SQL fixture was correctly rejected by upload validation;
the browser harness now supplies a valid explicitly fictional image. A later
herbal navigation temporarily displayed unavailable content on this constrained
local machine; a fresh read confirmed the form and the complete serial rerun
passed. Earlier publication assets become unavailable after fixture republication,
as required by the existing media withdrawal contract. Neither behavior was
worked around by weakening validation, access checks or timeouts.

## Verification and scope

55 backend marketplace/simulation/multi-craft tests and 17 frontend checkout/money
tests passed. Backend emitted the two existing dependency deprecation warnings.
The new harness passed ESLint. Application source and dependencies did not change;
the Phase 2 production build remains the applicable build evidence. Ignored local
evidence: `backend/test-results/devb-live/phase-03-marketplace.json`, screenshots
and three order PDFs. Synthetic records remain; no reset or deletion occurred.

Genuine PayHere transactions, hosted performance and deployment remain separate
gates. Simulation is explicitly labelled throughout; it proves neither merchant
authorization nor real payment settlement. No cloud setting, original database,
AI flag or paid service changed.
