# Payment simulation contract

This extends the existing single-product sandbox marketplace. It moves no money, collects no card details and calls no payment provider. Existing PayHere sandbox routes and provider-order behavior remain available. Real payments remain outside the MVP.

## Configuration and identity

`CEYLON_PAYMENT_SIMULATION_ENABLED` defaults to `false`. Simulation is effective only when that flag is true and `CEYLON_PAYHERE_SANDBOX_ENABLED` is false. The two modes cannot operate simultaneously through these API routes. No merchant credentials or payment database password are required for simulation. Existing buyer database credentials, admitted sessions, role checks and transaction-local ownership remain required.

The migration `20261231100000_add_payment_simulation.sql` adds `marketplace.orders.payment_mode`, constrained to `provider` or `simulation`. Existing orders default to `provider`; new simulated orders are explicitly marked. All order projections include this field. The frontend and backend default an absent field to `provider` for compatibility with older projections and fixtures. `sandbox` remains true for both modes. No simulation identifiers are passed off as provider references.

## HTTP behavior

| Endpoint | Behavior |
| --- | --- |
| `POST /me/buyer/marketplace/orders` | Existing `Purchase` payload and server-side price, revision, minimum quantity, stock and request-key validation. With simulation enabled, creates an explicitly simulated pending order. Returns existing `{order, checkout}` shape, with `checkout: null` for simulated orders. |
| `POST /me/buyer/marketplace/orders/{reference}/simulation` | Admitted active buyer only. Body is exactly `{outcome: "success" \| "failed" \| "cancelled"}`. Returns `200 Order`. No client amount, currency, payment status, provider reference or owner identifier is accepted. |
| `GET /me/buyer/marketplace/orders` | Existing orders plus `provider_enabled` and `simulation_enabled`. Pending simulations can be resumed in My Orders while simulation is enabled. |
| `GET /me/artisan/marketplace/orders` | Same immutable order snapshot, amount, reference, mode and saved statuses for the owning artisan. |
| `GET /me/operator/marketplace` | Existing counts, verified totals and recent orders, plus `simulation_enabled`. Each recent order retains its explicit payment mode. |

All protected responses retain private, no-store behavior. The Next.js `POST /api/marketplace?action=simulate&id={reference}` proxy checks the request Origin, admits the session, validates the UUID and forwards only to the fixed buyer endpoint. Credentials stay on the server.

Invalid outcomes or extra body fields return `422`. Unadmitted or wrong-role callers receive existing `401`/`403` responses. Disabled simulation returns `503` after actor admission. Missing, foreign, provider-origin or conflicting terminal orders return the same `409 MARKETPLACE_CONFLICT`, without revealing ownership. Database failures retain sanitized `503` responses.

## State transitions and retry behavior

| Pending simulation outcome | Saved payment status | Saved order status | Reservation |
| --- | --- | --- | --- |
| `success` | `verified` | `placed` | Retained |
| `failed` | `failed` | `cancelled` | Released once for the same approved asset/revision |
| `cancelled` | `cancelled` | `cancelled` | Released once for the same approved asset/revision |

`verified` is the existing internal sandbox status; every simulated order is visibly labelled as a simulation and never a real payment. Existing artisan processing/fulfilment rules apply only after the success outcome.

The database locks the selected order before changing it. An exact terminal retry returns the saved projection without changing timestamps, stock or status. A different terminal outcome conflicts. Creation keeps the existing buyer-scoped request key and serializes retries. A provider order cannot be converted to simulation by reusing its key, and provider callbacks cannot settle simulated orders. Changing the simulation mode later does not convert existing orders.

After an uncertain UI response, only the same outcome can be retried in that component; reloading My Orders retrieves authoritative state. There is no automatic retry or switch to another outcome. Existing pending-order reservation behavior is retained; automatic expiration and abandoned-order cleanup are separate work.

## Database boundary and rollout

New security-definer functions use a fixed `pg_catalog, pg_temp` search path, require the buyer session login and active buyer identity, and expose no direct order-table access. Only `cgai_buyer_login` receives execution rights. Simulation completion never uses `cgai_payment_login`. Existing RLS and owner projections remain in effect; the provider notification function adds an origin-mode guard.

The migration is prepared and tested on a fresh disposable Docker database only. It has not been applied to the existing local database or any cloud project. Review the target migration history and apply transactionally through the existing migration process before enabling the flag. Coordinate backend/frontend versions. A five-second lock timeout can reject a busy target; schedule an appropriate window. Disable the simulation flag before a rollback, preserve saved orders and review compatibility before returning to older provider-only code. Do not relabel simulated orders as provider orders.

See the [verification record](../architecture/mvp-payment-simulation-verification.md). Hosted rollout, native-speaker review and a live authenticated demo on an approved target remain separate acceptance steps.
