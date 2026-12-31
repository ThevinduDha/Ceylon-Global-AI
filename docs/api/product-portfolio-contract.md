# Product and portfolio API contract

**Phase 06 · Step 6.1 contract approved.** This contract defines the FastAPI and Next.js boundaries for the [product and portfolio architecture](../architecture/product-portfolio-architecture.md). The existing [account and onboarding API](business-onboarding-contract.md) supplies session admission and business state. Keep OpenAPI, Pydantic, shared TypeScript/Zod schemas and fixtures aligned as endpoints ship.

Steps 6.2–6.5 implement products, private images and portfolio drafts. Step 6.6 adds signed preview approval, immutable public editions, checked anonymous delivery and revocation. Retirement and archival maintain the private draft and withdraw an affected public edition in the source transaction. `portfolio_unpublished` reports when that operation removed a public edition. Replacement retries retain the original revocation result. [Local verification and startup](../deployment/local-supabase-development.md#step-66-public-showcase)

## Transport and admission

- All `/me/` operations require exactly one bearer header and independent FastAPI ordinary-session admission, followed by an owned display profile and completed business check. Resolve ownership from the verified identity inside the restricted transaction. Scope every child ID to its route parent and business. Missing and foreign resources share a `404` response. Check admission before returning field or resource details. [Authentication contract](authentication-contract.md)
- Use strict Pydantic request models with extra fields forbidden. Reject caller-provided identity, owner, derived publication fields, Storage paths, timestamps and revisions other than an explicit `expected_revision`. IDs use canonical lowercase nonzero UUID strings. Timestamps are UTC RFC 3339 strings and revisions are integers `1`–`2147483647`. Required fields and optional defaults are listed below.
- For JSON bodies require `application/json` and cap actual input at 32 KiB. For uploads use the bounded multipart contract below. Preserve `Cache-Control: private, no-store` on private responses, media and errors. The anonymous endpoints take no credentials and read current publication tables only. Next.js calls both API boundaries server-to-server.

## Endpoints

### Products and product images

| Operation | Input | Success |
| --- | --- | --- |
| `GET /me/products` | List query below | `200 ProductPage` |
| `POST /me/products` | `ProductInput`, `Idempotency-Key` | `201 ProductDetail` or `200` on equivalent replay |
| `GET /me/products/{product_id}` | Owned product ID | `200 ProductDetail` |
| `PUT /me/products/{product_id}` | `{product: ProductInput, expected_revision}` | `200 ProductDetail` |
| `PUT /me/products/{product_id}/status` | `{status, expected_revision}` | `200 ProductMutation` |
| `POST /me/products/{product_id}/images` | Upload multipart, `Idempotency-Key` | `201 ImageMutation` or `200` on equivalent replay |
| `GET /me/products/{product_id}/images/{image_id}` | Product and ready image IDs | `200 image/webp` |
| `PUT /me/products/{product_id}/images/{image_id}` | Replacement multipart, `Idempotency-Key` | `200 ImageMutation` with the new ready image ID |
| `PUT /me/products/{product_id}/images` | `{images: [{image_id, alt_text}], expected_revision}` | `200 ProductMutation` with the complete ordered image set |
| `DELETE /me/products/{product_id}/images/{image_id}` | `expected_revision` query parameter, empty body | `200 ProductMutation` with remaining images |

`ProductMutation` is `{product: ProductDetail, portfolio_unpublished: boolean}`. `ImageMutation` adds `image_id`. The flag indicates whether that operation revoked the published edition. On replay return the outcome flag from the original successful upload alongside the current product. No owner endpoint permanently deletes a product. Use the status operation for activation, archival and restore-to-draft. Enforce the [lifecycle rules](../architecture/product-portfolio-architecture.md#product-model-and-lifecycle).

### Next.js product editor boundary

`/products/new` and `/products/[productId]/edit` use the same independent account and business checks as the protected catalogue. After a confirmed draft save, the editor navigates to the existing product and unlocks photo management. An archived product must first be restored from its details page.

The browser submits writes to `/api/products` and its product, status and image subpaths with the same methods and payloads as the FastAPI write contract. The Next.js handlers require the configured local application origin, verify the ordinary session and account state independently, apply the request limits and validate fields before forwarding to fixed loopback FastAPI endpoints with a server-side bearer. All responses are private no-store. Only approved error codes are forwarded. An unconfirmed upstream write returns `503` with `error.code: "SERVICE_UNAVAILABLE"` and `uncertain: true`. `GET /api/products/[productId]` resolves a latest version for editor conflict recovery with the same owner-scoped detail and admission rules.

An uncertain form creation or photo upload retains the exact payload and idempotency key in the open editor for replay. A full reload, closing the tab or leaving and remounting the editor loses this in-memory retry state. After leaving an uncertain creation, inspect the catalogue for the saved draft before starting another one. A new editor generates a new key, and identical names are permitted. A stale product edit preserves the draft while showing the latest saved values. The user must explicitly accept the newer revision before saving again. Photo ordering submits the complete permutation and selecting a primary moves that photo before the others. The editor displays confirmed product state after each write. Storage normalization, reservations and reconciliation remain FastAPI responsibilities.

### Portfolio and public delivery

| Operation | Input | Success |
| --- | --- | --- |
| `GET /me/portfolio` | None | `200 Portfolio` or `404 RESOURCE_NOT_FOUND` before initialization |
| `POST /me/portfolio` | Empty body | `201 Portfolio` for initialization or `200` for the existing draft |
| `PUT /me/portfolio` | `{portfolio: PortfolioInput, expected_revision}` | `200 Portfolio` |
| `GET /me/portfolio/preview` | None | `200 PortfolioPreview` including readiness and approval proof if ready |
| `POST /me/portfolio/publish` | `{expected_revision, approval_token}` | `200 Portfolio` with current publication |
| `POST /me/portfolio/unpublish` | `{expected_revision}` | `200 Portfolio` with `publication: null` |
| `GET /public/portfolios/{slug}` | Canonical slug | `200 PublicPortfolio` for the complete current edition |
| `GET /public/portfolios/{slug}/images/{asset_id}` | Slug and opaque edition-specific asset ID | `200 image/webp` if the asset is in that current edition |

The portfolio draft update replaces its settings, complete membership and rank order atomically. The reordering operations use array order directly. Use the products list with `status=active` to browse candidates. The public endpoints use generic 404 for invalid slugs or asset IDs, unknown or revoked editions, missing source mappings and missing approved bytes for an asset request.

## Product schemas

The expanded catalogue requires `20261230100000_expand_product_craft_taxonomy.sql` before new codes are submitted. Coordinate the backend and frontend release: older application schemas reject these codes. The migration preserves all original codes and rows and changes only the two product check constraints. It is prepared and rehearsed on a disposable catalogue database, and has not been applied to the existing local or hosted database. See the [verification and rollout record](../architecture/mvp-craft-taxonomy-verification.md).

| `ProductInput` field | JSON shape |
| --- | --- |
| `name` | Required single-line text, 1–120 code points. |
| `category` | Required enum `textile_fabric`, `apparel`, `accessory`, `home_textile`, `other_textile`, `woodcraft`, `ceramics_pottery`, `jewellery`, `basketry`, `coconut_shell_craft`, `traditional_handicraft`, `other_handmade`. |
| `craft_type` | Required enum `batik`, `handloom`, `other_handmade_textile`, `wood_carving`, `pottery`, `ceramics`, `jewellery_making`, `basket_weaving`, `coconut_shell_crafting`, `traditional_handicraft`, `other_handmade`. |
| `description` | Nullable multiline text, up to 2,000 code points. |
| `materials` | Array of up to 5 distinct codes from `cotton`, `silk`, `linen`, `rayon`, `wool`, `synthetic_fibre`, `other`. |
| `colours` | Array of up to 8 distinct codes from `black`, `white`, `grey`, `brown`, `red`, `orange`, `yellow`, `green`, `blue`, `purple`, `pink`, `beige`, `multicolour`, `other`. |
| `production_technique` | Nullable enum `wax_resist`, `hand_weaving`, `hand_dyeing`, `block_printing`, `embroidery`, `other`. |
| `length`, `width`, `height` | Nullable decimal strings `0.01`–`100000.00`. `dimension_unit` is `cm` or `in` if any dimension is set and null otherwise. |
| `weight` | Nullable decimal string `0.01`–`100000.00`. `weight_unit` is `g` or `kg` if weight is set and null otherwise. |
| `selling_price`, `production_cost` | Nullable decimal strings `0.00`–`999999999.99`. `currency` is `LKR` or `USD` if either is set and null otherwise. |
| `minimum_order_quantity` | Nullable strict integer `1`–`100000`. |
| `availability` | Nullable enum `in_stock`, `made_to_order`, `unavailable`. |
| `lead_time_days` | Nullable strict integer `0`–`365`. |

Omitted optional scalars mean null and omitted arrays mean `[]`, on create and replacement. Reject null arrays, repeated codes, booleans as numbers, excess scale and invalid unit combinations. Decimal input accepts ASCII digits with at most two fractional digits, no leading zero on a multi-digit integral part, and no sign, grouping separators, whitespace or exponent. Output decimals are strings with two fractional digits. Normalize text and sort code arrays before comparison or fingerprinting. [Canonical product validation](../architecture/product-portfolio-architecture.md#product-model-and-lifecycle)

`ProductSummary` contains `id`, `name`, `category`, `craft_type`, `status`, `revision`, `created_at`, `updated_at`, and a nullable `primary_image: ProductImage`. `ProductDetail` adds the other `ProductInput` fields and `images: ProductImage[]` in ascending position order. `ProductImage` contains `id`, `position` (zero-based), `width`, `height`, `byte_size`, `content_type: "image/webp"`, `alt_text` (nullable single-line text up to 160 code points) and `created_at`. Position 0 indicates the primary. Use the private media route to deliver image bytes. Pending and retired rows never appear in product responses. Private detail includes commercial inputs for the owner editor.

### List query and pagination

`ProductPage` is `{items: ProductSummary[], next_cursor: string | null}`. Accept `limit` (integer 1–50, default 20), `cursor` (optional opaque string, at most 1 KiB), `q` (optional text up to 100 normalized code points), `status`, `category`, `craft_type` and `sort`. Reject unknown or repeated query parameters. Each filter accepts one value, and supplied filters combine with AND. `status` is `current` (default, draft and active), `draft`, `active`, `archived` or `all`.

Search name and description with case-insensitive literal substring matching under a verified deterministic UTF-8 collation. Normalize `q` like a single-line field, accept blank as absent, and escape SQL pattern characters. Use bound parameters. No stemming or machine translation in this phase. Sort by `updated_at DESC, id DESC` for `recently_updated` (default), `created_at DESC, id DESC` for `newest` or `created_at ASC, id ASC` for `oldest`. An opaque versioned cursor encodes the last sort key and fingerprint of normalized query filters and sort. Validate it strictly and scope the query to the admitted business on every request. Fetch `limit + 1` rows and issue a cursor only when more exist. Restart pagination after filter/sort changes or a write. Concurrent edits can move items between live pages.

## Image operations

- Each upload/replacement takes exactly one `file`, one decimal integer field `expected_revision`, and optionally `alt_text` in `multipart/form-data`. Blank or omitted alternative text means null. Discard the filename. Reject duplicate parts, extra fields, malformed boundaries and delegated encoding. The request cap is 9 MiB, with an 8 MiB source file cap, source dimension and frame checks and a 2 MiB stored derivative cap. Detect the format from bytes. MIME or extension claims provide no authorization or validation. [Image limits and normalization](../architecture/product-portfolio-architecture.md#private-media-and-storage)
- Append to the ready list (first image becomes primary). Replacement creates a new image ID in the same position, including at the six-image cap. Update order, primary and alternative text together using the complete ready-ID permutation with each `alt_text` explicitly present (string or null). Reject duplicates, omissions and foreign IDs. Picking a primary moves it to index 0 while preserving the relative order of other images. Deletion retires the image and compacts positions so the next remaining image becomes primary. Archived images are readable by the owner, and their edits require restoration.
- Image responses send `Content-Type: image/webp`, `X-Content-Type-Options: nosniff`, no-store cache control and no original filename or provider redirect. Use single body streaming, with no Range or conditional 304 contract in the MVP. Private delivery verifies the ready association under the parent. Public delivery checks the current edition's asset map at request time.

## Portfolio schemas and approval

`PortfolioInput` requires `{title, introduction, cover_image_id, items}`. The first three fields are nullable. Apply the canonical rules to the title (1–120 single-line code points) and introduction (1–1,500 multiline code points). `items` contains 0–12 entries `{product_id, image_id}` with unique active products and a nullable image ID. Each non-null image must be a ready image on that item. A non-null cover must match a chosen item image. The order is the array order. An incomplete but valid draft saves successfully.

`Portfolio` adds `id`, `revision`, `created_at`, `updated_at`, and nullable `publication: {slug, published_at, has_unpublished_changes}`. Compare the normalized preview candidate and approved snapshot semantically, including source image IDs and visible values, excluding opaque IDs and approval bookkeeping. The UI constructs `/showcase/{slug}` only for a published portfolio. Initialization sets nullable fields to null and items to `[]`. A concurrent or duplicate initialization preserves the existing row.

`PortfolioPreview` is `{revision, candidate, issues, approval_token, expires_at}`. `candidate` contains `title`, `introduction`, `business_name`, `cover_image` and ordered `items` (`name`, `description`, `category`, `craft_type`, `image`). Title, introduction and image slots can be null while editing. Preview images carry `product_id`, `image_id`, `width`, `height` and nullable `alt_text`, and use authorized delivery. `issues` is an array of `{code, product_id?}` with `TITLE_REQUIRED`, `INTRODUCTION_REQUIRED`, `PRODUCT_REQUIRED`, `ITEM_IMAGE_REQUIRED` and `COVER_REQUIRED`. The token and expiry are null while any issue exists. Build the preview from saved draft state. The UI shows the exact candidate and requires affirmative confirmation before submitting a token.

Ready previews issue an opaque, 75-character base64url proof with a 15-minute lifetime, authenticated with a dedicated backend signing key. It binds the portfolio and owner, draft revision, projection version and normalized candidate hash including ordered approved source image IDs. Publish takes the same business lock used by product, image, portfolio and business-name writes, checks `expected_revision`, reconstructs the candidate and verifies the proof and readiness. The transaction replaces the snapshot and mappings from that candidate and advances the portfolio revision once. Expired, wrong-scope or changed-candidate proofs require a fresh preview with no public mutation. Before the stale-revision check, an exact retry for the same current edition matches its committed token digest and the original `expected_revision`, even after expiry. After revocation or replacement a previous proof cannot republish that edition. Unpublish with a current revision is a no-op if already private. [Snapshot and revocation decisions](../architecture/product-portfolio-architecture.md#portfolio-draft-approval-and-revocation)

### Public response allowlist

`PublicPortfolio` contains `{slug, title, introduction, business_name, cover_image, items}` and optional `contact`. Each item contains `{name, description, category, craft_type, image}`. Description is nullable. `PublicImage` is `{asset_id, width, height, alt_text}`. The cover reuses an approved item asset. Only opaque edition-specific asset IDs and the public slug are used in delivery paths. The contact object contains only explicitly approved business fields. Account email, private business fields, internal IDs, prices, costs, production data, original filenames, object keys, AI metadata and consultation history stay outside the serializer. Run the same completeness check on public JSON and asset reads. Send `Cache-Control: no-store` and `X-Robots-Tag: noindex, nofollow` on public responses.

### Portfolio descriptions and contact

| Route | Request | Response |
| --- | --- | --- |
| `POST /me/portfolio/description` through `POST /api/portfolio/description` | Explicitly confirmed `{language, craft, category?, material?, confirmed: true}`. Language is `en`, `si` or `ta`. Craft, category and material use the existing product codes. | `200 {language, description}` with private, no-store headers. The response is advisory and leaves the saved draft and the publication untouched. |
| `PUT /me/portfolio` | The existing revisioned draft body supports `portfolio.contact` with `email`, `website`, `facebook` and `instagram`. Omitting contact preserves the previous values. Explicit null removes them. | The saved private draft. Preview includes these values in the approval fingerprint. A new or changed value becomes public through the ordinary approval step. |

Description generation requires an admitted ordinary owner, an existing portfolio, the local development feature flag, and a stable portfolio revision across the request. Account email, private records and regulatory evidence are outside the input contract. The offline worker chooses and emits a tightly constrained description from the selected facts. Missing resources, worker admission failure or rejected output return `503 PORTFOLIO_GENERATION_UNAVAILABLE`. The manual introduction field remains available. A concurrent draft change returns `409 PORTFOLIO_VERSION_CONFLICT`.

Contact fields accept a dedicated business email and plain HTTPS links. Facebook and Instagram require their exact platform host and a direct profile path. Credentials, ports, query strings, fragments and unsafe URL schemes are rejected, and the server never fetches submitted links. Draft contact is private. Removing or replacing a previously saved contact value, or clearing the saved introduction, withdraws the current edition and its public media mappings in the draft transaction. An owner can review and publish the revised draft afterward. Earlier contact-free editions remain readable.

Next.js renders `/showcase/{slug}` from the FastAPI projection and delivers media at `/api/public/portfolios/{slug}/images/{asset_id}`. Public requests carry no owner credentials. Next.js checks the returned WebP bytes and skips image optimization. New requests resolve the current edition. Previously downloaded copies and requests already authorized before revocation may remain available outside that boundary.

## Revisions, replay and errors

- Check `expected_revision` against the current aggregate under the business lock before applying an update. Return `409` for a stale revision even if the desired state now matches. Equivalent inputs with the current revision succeed without increasing it. Image position, alternative text, replacements, removals and status edits advance the product revision once when effective. Portfolio curation and publication share one revision. A lost response on a revisioned write is reconciled with an authorized refresh. Preserve the local draft and let the artisan compare before attempting another write.
- Creation, upload and replacement require one client-generated UUIDv4 `Idempotency-Key` header, retrying with the same key for the same logical action. Scope product keys to the business, image keys to the product. Compare a canonical request fingerprint. Product create fingerprints normalized `ProductInput`; uploads use operation, target for replacement, expected revision, canonical alternative text and the original bounded file's SHA-256 digest. Check a replay before applying new-mutation status, revision or capacity rules. Equivalent product replay returns the same product's current representation. Equivalent successful image replay returns current product and original result while that image remains associated and ready. Changed input on the same key gets `409 IDEMPOTENCY_CONFLICT`.
- Return `409 REQUEST_IN_PROGRESS` while an equivalent upload reservation remains pending, with a short `Retry-After` if known. If the reservation has definitively failed or the result is retired, return `409 REQUEST_NO_LONGER_APPLICABLE`. The caller refreshes state before creating a different request with a fresh key. A different key on a product with a live reservation also gets `409 REQUEST_IN_PROGRESS`. Persist the associated image result and revocation flag on success. A failed preflight or input validation leaves no reservation. [Storage consistency](../architecture/product-portfolio-architecture.md#image-state-and-recovery)

Use `{"error":{"code":"VALIDATION_ERROR","message":"Check the marked fields and try again.","field_errors":{"name":"Enter a product name."}}}` with optional safe `field_errors` and `request_id`. Use stable codes for locale mapping and omit raw input, stack traces, provider responses and resource existence hints. Include `WWW-Authenticate: Bearer` on protected `401` responses. Sanitize framework parse and validation failures through the existing error convention.

| HTTP | Error codes and conditions |
| --- | --- |
| `401`, `403` | `AUTH_REQUIRED` for invalid/missing/revoked authentication, `FORBIDDEN` for an ineligible session or rejected browser origin. |
| `404` | `RESOURCE_NOT_FOUND` for missing/foreign private resources or `PUBLIC_NOT_FOUND` for unavailable public slugs and assets. A temporarily unavailable public service returns `503`. |
| `409` | `PROFILE_REQUIRED`, `ONBOARDING_REQUIRED`, `PRODUCT_VERSION_CONFLICT`, `PORTFOLIO_VERSION_CONFLICT`, `INVALID_PRODUCT_TRANSITION`, `PRODUCT_NOT_EDITABLE`, `IMAGE_LIMIT_REACHED`, `PORTFOLIO_NOT_READY`, `PREVIEW_STALE`, `IDEMPOTENCY_CONFLICT`, `REQUEST_IN_PROGRESS`, `REQUEST_NO_LONGER_APPLICABLE`. |
| `413`, `415`, `422` | `PAYLOAD_TOO_LARGE` for byte limits, `UNSUPPORTED_MEDIA_TYPE` for an unsupported body or recognized image format, `VALIDATION_ERROR` for malformed input, invalid references in a selection, unsupported dimensions/frames, and corrupt files. |
| `429` | `RATE_LIMITED` when a request limit is enforced. Send `Retry-After` when available. |
| `500`, `503` | `INTERNAL_ERROR` or `SERVICE_UNAVAILABLE`. Use `503` for unavailable admission, DB or Storage dependencies and uncertain writes. After uncertainty use the documented read or idempotency path. |

## Next.js server boundary

Protected Server Components use the account loader and server-only API adapters. Share only validated data needed by the page. Client components call same-origin Route Handlers under `/api/products` and `/api/portfolio`. Map suffixes and methods to the corresponding `/me` mutations in the endpoint tables, including explicit `/publish` and `/unpublish`. Provide `GET /api/products/{productId}/images/{imageId}` for private delivery. Load list, detail, portfolio and preview JSON from Server Components through FastAPI so browser-side duplicate JSON read APIs are unnecessary. Use a bounded JSON reply with the stable error envelope for handler failures.

Each mutation handler checks the configured trusted `Origin`, method and content type, independently checks the current account state, enforces byte limits and forwards only validated data and the allowlisted idempotency header. Browser auth uses the existing cookies and the bearer remains server-side. For uploads, bound the body before buffering or multipart parsing and run FastAPI’s own independent parsing and image verification. Disable cross-origin credentials and generic path proxying. Use the same protected loader rules for media, where failures map to a sanitized image error rather than an HTML sign-in redirect. Use no-store for fetches and responses. [Current business mutation handler](../../frontend/src/app/%28application%29/settings/business/update/route.ts)

`/showcase/[slug]` renders the anonymous JSON from FastAPI and uses `GET /showcase/[slug]/images/[assetId]` to stream approved bytes. Forward neither auth cookies nor bearers to the public API. Resolve the showcase before any streaming fallback can send headers, so a missing or revoked slug renders the generic not-found page with HTTP 404. Show sanitized retry feedback for dependency failure. Use only public fields in metadata, preserve dynamic no-store behavior and keep delivery out of shared image optimization. [Next.js streaming status behavior](https://nextjs.org/docs/app/api-reference/file-conventions/loading#status-codes)
## Public artisan discovery

**GET `/public/artisans`** is anonymous. It returns `{ "items": [...], "next_page": null }` for the last page, including when no shops match. Each card contains the public slug, approved business name, up to 240 characters of the approved introduction, approved cover image metadata, up to three published product names and categories, and the edition's approved craft and category codes. Contact information stays on the approved direct showcase. A card's image is served by the existing publication image endpoint and checked against the current edition.

| Optional query | Bounds and behavior |
| --- | --- |
| `q` | Up to 80 characters. Case-insensitive substring search over approved business name, craft and category codes written with spaces. Empty selects every matching business. |
| `category`, `craft` | One value each from the existing product taxonomy. When both filters are present they apply to the same published product. |
| `page` | Integer 1–50, default 1. Up to 12 results, sorted by case-insensitive business name and then by public slug. Results reflect the current snapshot and can shift between pages as owners publish or withdraw. |

Duplicate parameters, unknown parameters and invalid values return HTTP 422. Publication reader unavailability returns HTTP 503. Responses containing directory data use `Cache-Control: no-store` and `X-Robots-Tag: noindex, nofollow`.

**POST `/me/portfolio/discovery`** accepts the strict JSON body `{ "expected_revision": 4, "discoverable": true }` and returns the current owner portfolio with `publication.discoverable`. Only the signed-in artisan's admitted business and current published edition are in scope. A missing publication or stale revision returns 409. The update shares the publication lock. Updating the same flag is idempotent at the current revision. Direct-link publication starts opted out, including each replacement edition. Opt-out removes the directory card independently of the direct showcase. Removing a source item, withdrawing an edition, or an existing privacy revocation removes that edition from both delivery paths. The Next.js owner endpoint is `POST /api/portfolio/discovery` and uses the existing authenticated, same-origin portfolio proxy.
