# Business onboarding and application architecture

**Phase 05 · Approved architecture.** Step 5.3 supplies the local data layer. Step 5.4 connects the protected onboarding form. Step 5.5 adds the guarded dashboard and state-based navigation. See the [business API contract](../api/business-onboarding-contract.md) and [Phase 05 roadmap](development-roadmap.md#phase-05-application-dashboard-and-business-onboarding).

## Existing boundaries

Next.js serves the public site, authenticates protected navigation, and forwards the exact admitted bearer to FastAPI over the server-side account integration. Supabase Auth owns credentials, email verification and sessions. FastAPI independently verifies the bearer and ordinary-session admission before obtaining the restricted PostgreSQL connection. `GET /me` reads the display profile and business in one owner-scoped query and derives onboarding status from that snapshot. `POST /me/profile` provisions a display profile on demand. The existing account view consumes the original response fields. [Next.js account integration](../../frontend/src/features/auth/server/account.ts) · [FastAPI profile routes](../../backend/app/api/routes/profile.py) · [Ordinary-session admission](ordinary-session-admission-decision.md) · [Profile grants and policies](profile-runtime-access-decision.md)

Phase 05 adds business data within the existing Next.js and FastAPI applications. Use the explicit local development mode and existing loopback Auth and database configuration. Hosted activation, production signing and provider behavior, and hosted restricted-role connectivity remain separately gated. [Local development](../deployment/local-supabase-development.md) · [Hosted readiness](../deployment/hosted-supabase-migration-readiness.md)

## Journey and route admission

1. Register through `/register`. Use the existing signup code flow or `/verify-email` as appropriate. Successful verification sends the user to `/login` for fresh password sign-in. The isolated signup exchange leaves no admitted application session.
2. Reuse the login callback and the existing signed password-origin, confirmed-email and exact-bearer liveness checks. Fresh password login reads `GET /me` and returns a fixed destination based on the result. Each protected request verifies admission and reads its own account snapshot.
3. If the display profile is missing, route to the existing `/account` setup and reuse `POST /me/profile`. After successful provisioning, continue to `/onboarding`. If provisioning discovers a profile already exists, the onboarding route resolves the current business state normally.
4. Enter the business basics and optionally add information about sales and goals. Save once. After successful completion, navigate to `/dashboard`, which verifies the saved state server-side. Completed users can edit at `/settings/business` and access their preferences and account details independently.
5. Reuse the existing logout intent and local-scope provider sign-out. On acknowledged logout, clear private workspace state and navigate to `/login`. If provider sign-out fails, follow the existing cookie-clearing and localized failure behavior and move out of the private workspace to a public sign-in surface with a generic unconfirmed sign-out notice. Browser back or an open tab cannot grant continued access on a new protected request. Clear stale private views when sign-out is observed or a protected navigation rejects the session.

| Server-resolved state | `/dashboard` and `/settings/business` | `/onboarding` | `/settings` | `/account` |
| --- | --- | --- | --- | --- |
| Missing, invalid, expired beyond refresh or revoked session | Redirect to `/login` | Redirect to `/login` | Redirect to `/login` | Redirect to `/login` |
| Unverified account, signup-only, recovery-only or otherwise inadmissible session | Redirect to `/login` | Redirect to `/login` | Redirect to `/login` | Redirect to `/login` |
| Verified ordinary session with no display profile | Redirect to `/account` | Redirect to `/account` | Redirect to `/account` | Show initial profile setup |
| Display profile present, business row absent | Redirect to `/onboarding` | Show onboarding | Show preferences and account link | Show account details and onboarding link |
| Business row present | Show dashboard or business editor | Redirect to `/dashboard` | Show preferences and account link | Show account details and dashboard link |
| Auth, FastAPI or required DB lookup unavailable, or response inconsistent | Show localized retry state | Show localized retry state | Show localized retry state | Show localized retry state |

The public `/login`, `/register`, `/verify-email`, `/forgot-password` and `/reset-password` keep their existing behavior. Credential failures use the existing account-neutral messages. Recovery stays within its isolated exchange and returns the user to fresh login. The public login page stays usable after a protected redirect. Redirects use fixed internal paths, and errors or unknown state stop navigation on the requested route without private content. [Authentication UI handoff](../requirements/authentication-ui-contract.md) · [Existing Auth callback](../../frontend/src/app/auth/callback/route.ts)

## What to ask during onboarding

In Step 5.5, fresh login routes to `/account`, `/onboarding`, or `/dashboard` according to the authoritative state in the table above. Display profile creation reads `GET /me` before continuing to onboarding or the dashboard. The onboarding form opens the dashboard only after the write adapter confirms the saved answers via `GET /me`. Direct visits use the same state gates. Admitted users can still visit `/account`. An authentication or backend outage shows a localized retry state on the dashboard without revealing any account data.

The compact onboarding header reuses the existing brand, language, appearance and account controls. The client form uses React Hook Form and Zod, keeps both sections in memory, and retains answers during section and language changes. Province is displayed from the selected district. The wizard uses the approved sales experience code to cover local and international sales. The form's same-origin write adapter is `POST /onboarding/complete`. [Business write contract](../api/business-onboarding-contract.md#complete-onboarding)

Use two short sections within one form on `/onboarding`. **Business basics** collects the five required answers. **Sales and goals** is skippable and makes future guidance more relevant. Show an accessible “Step 1 of 2” or “Step 2 of 2” and a final save action. Keep back navigation within the form and preserve its values across language and theme changes. Use the same field labels and values in the business editor.

| Answer | Collection | Purpose |
| --- | --- | --- |
| Business or brand name (`name`) | Required, 1–100 Unicode code points after trimming | Identifies the workspace and supplies the display name for a future portfolio. An artisan can use a trading or workshop name. |
| Business type (`business_type`) | Required, one code | Distinguishes an individual maker from a group or small business for guidance in Phases 10 and 11. This is self-described and conveys no legal status or access rights. |
| Primary operating district (`district_code`) | Required, one Sri Lankan district code | Supports coarse regional context in Phases 09–11. A province selector can narrow the district options. The API derives the province from the district. |
| Current stage (`business_stage`) | Required, one code | Tailors next actions and the level of advice in Phases 09–11. Options accommodate someone who has started making but has yet to sell. |
| Primary craft (`primary_craft`) | Required, one code | Helps Phase 06 suggest relevant product attributes and Phases 08–10 establish pilot scope. Choose batik for batik products and handmade textiles for other textile crafts. |
| Sales channels (`sales_channels`) | Optional, up to five distinct codes | Helps Phase 09 understand how products currently reach buyers and Phase 10 tailor guidance. Empty means no channels supplied. |
| Market experience (`market_experience`) | Optional, one code or null | Records whether the business has sold locally, internationally, both, or is new to selling. Phases 09–11 can use this as user-provided context. |
| Objectives (`objectives`) | Optional, up to three distinct codes | Captures development goals and areas where guidance is wanted. Supports relevant next actions in Phase 05 and advice in Phases 09–11. |

Collect product types and materials per product in Phase 06. Defer years of experience, production capacity and target countries until a feature needs them and can define their units or context. Capacity varies by product, order size and lead time. An artisan can ask for help choosing export markets with no country preference. Keep precise addresses, national identity numbers, bank details, private financial records, and additional personal contact information out of this form.

### Business labels

Use the following draft labels in `en`, `si`, and `ta`. Use the codes in storage and API requests, and resolve labels in the existing `next-intl` catalogs. Review Sinhala and Tamil terminology with native speakers during 5.4. Keep the underlying codes stable when labels change.

| Field | Code | English | Sinhala | Tamil |
| --- | --- | --- | --- | --- |
| Business type | `individual_maker` | Individual artisan | තනි ශිල්පියෙක් | தனிக் கைவினைஞர் |
| | `artisan_group` | Artisan group or cooperative | ශිල්පී කණ්ඩායමක් හෝ සමූපකාරයක් | கைவினைக் குழு அல்லது கூட்டுறவு |
| | `small_business` | Small business or workshop | කුඩා ව්‍යාපාරයක් හෝ වැඩපොළක් | சிறு வணிகம் அல்லது பட்டறை |
| Stage | `starting` | Getting started | ආරම්භක අදියර | தொடக்க நிலை |
| | `selling` | Already selling | දැනට අලෙවි කරමින් | ஏற்கெனவே விற்பனை செய்கிறோம் |
| | `growing` | Growing the business | ව්‍යාපාරය වර්ධනය කරමින් | வணிகத்தை வளர்க்கிறோம் |
| Craft | `batik` | Batik | බතික් | பட்டிக் |
| | `handmade_textiles` | Handmade textiles | අතින් නිමවන රෙදිපිළි | கையால் தயாரிக்கும் துணிகள் |
| | `other_craft` | Other craft | වෙනත් අත්කමක් | பிற கைவினை |
| Sales channels | `direct_in_person` | Direct in-person sales | මුහුණට මුහුණ සෘජු අලෙවිය | நேரடி விற்பனை |
| | `markets_fairs` | Markets and fairs | වෙළෙඳපොළ හා ප්‍රදර්ශන | சந்தைகள் மற்றும் கண்காட்சிகள் |
| | `retail_wholesale` | Retail shops or wholesale | සිල්ලර වෙළෙඳසල් හෝ තොග අලෙවිය | சில்லறைக் கடைகள் அல்லது மொத்த விற்பனை |
| | `social_messaging` | Social media or messaging | සමාජ මාධ්‍ය හෝ පණිවිඩ සේවා | சமூக ஊடகம் அல்லது செய்திச் சேவைகள் |
| | `online_store_marketplace` | Online shop or marketplace | මාර්ගගත වෙළෙඳසලක් හෝ වෙළෙඳපොළක් | இணையக் கடை அல்லது இணையச் சந்தை |
| Market experience | `none` | No sales yet | තවම අලෙවියක් නැත | இன்னும் விற்பனை செய்யவில்லை |
| | `local_only` | Sri Lanka only | ශ්‍රී ලංකාවේ පමණි | இலங்கையில் மட்டும் |
| | `international_only` | Outside Sri Lanka only | ශ්‍රී ලංකාවෙන් පිටත පමණි | இலங்கைக்கு வெளியே மட்டும் |
| | `both` | Sri Lanka and overseas | ශ්‍රී ලංකාවේ සහ විදේශවල | இலங்கையிலும் வெளிநாடுகளிலும் |
| Objectives | `build_portfolio` | Build a product portfolio | නිෂ්පාදන එකතුවක් සකස් කිරීම | தயாரிப்புத் தொகுப்பை உருவாக்குதல் |
| | `grow_local_sales` | Grow local sales | දේශීය අලෙවිය වැඩි කිරීම | உள்ளூர் விற்பனையை அதிகரித்தல் |
| | `find_export_markets` | Find export markets | අපනයන වෙළෙඳපොළ සොයා ගැනීම | ஏற்றுமதிச் சந்தைகளைக் கண்டறிதல் |
| | `understand_export_requirements` | Understand export requirements | අපනයන අවශ්‍යතා තේරුම් ගැනීම | ஏற்றுமதித் தேவைகளைப் புரிந்துகொள்ளுதல் |
| | `improve_pricing` | Improve pricing | මිල නියම කිරීම වැඩිදියුණු කිරීම | விலை நிர்ணயத்தை மேம்படுத்துதல் |
| | `improve_product_offer` | Improve the product range | නිෂ්පාදන පරාසය වැඩිදියුණු කිරීම | தயாரிப்பு வகைகளை மேம்படுத்துதல் |

`other_craft` supports the workspace and future category growth. Phase 05 makes no claim of AI coverage for it. Use small allowlists and coordinated schema and catalog changes to add codes when needed. Localize field names, instructions, validation, status, navigation and accessibility text through the same locale catalogs. The district labels use Department of Census and Statistics spellings. Native-language review of the interface remains open. [Census of Population and Housing 2024 trilingual reports](https://www.statistics.gov.lk/Population/StaticalInformation/CPH2024/) · [Statistical Pocket Book, Sinhala and Tamil](https://www.statistics.gov.lk/Publication/PocketBook2025Si_Ta)

| Derived province code | Accepted district codes |
| --- | --- |
| `western` | `colombo`, `gampaha`, `kalutara` |
| `central` | `kandy`, `matale`, `nuwara_eliya` |
| `southern` | `galle`, `matara`, `hambantota` |
| `northern` | `jaffna`, `kilinochchi`, `mannar`, `vavuniya`, `mullaitivu` |
| `eastern` | `batticaloa`, `ampara`, `trincomalee` |
| `north_western` | `kurunegala`, `puttalam` |
| `north_central` | `anuradhapura`, `polonnaruwa` |
| `uva` | `badulla`, `moneragala` |
| `sabaragamuwa` | `ratnapura`, `kegalle` |

## Proposed PostgreSQL model

One business per display profile is sufficient for this pilot. Use a separate `public.business_profiles` table with an independent UUID business key and a unique owner FK. The key makes future product and portfolio relations stable. The owner constraint can evolve when multiple businesses are needed. Keep business data separate from the existing minimal `public.profiles` identity record.

The forward migration `20261207185000_create_business_profiles.sql` is applied locally. It creates the table, enables RLS, assigns only the reviewed column privileges, and maintains edit metadata through an invoker trigger. [Migration](../../supabase/migrations/20261207185000_create_business_profiles.sql) · [Local catalog verification](../../supabase/verification/verify_business_profiles.sql)

```mermaid
erDiagram
    AUTH_USERS ||--o| PROFILES : "owns display profile"
    PROFILES ||--o| BUSINESS_PROFILES : "owns business profile"
    AUTH_USERS {
        uuid id PK
    }
    PROFILES {
        uuid id PK, FK
        text full_name
        timestamptz created_at
        timestamptz updated_at
    }
    BUSINESS_PROFILES {
        uuid id PK
        uuid owner_profile_id FK, UK
        text name
        text business_type
        text district_code
        text business_stage
        text primary_craft
        text_array sales_channels
        text market_experience
        text_array objectives
        timestamptz onboarding_completed_at
        timestamptz created_at
        timestamptz updated_at
        integer revision
    }
```

| Column | Type and nullability | Proposed database rule |
| --- | --- | --- |
| `id` | `uuid NOT NULL` | Primary key, generated by PostgreSQL with `gen_random_uuid()`. |
| `owner_profile_id` | `uuid NOT NULL` | Unique FK to `public.profiles(id) ON DELETE CASCADE`. The owner UUID must match the verified transaction identity. |
| `name` | `text NOT NULL` | Canonical form and length enforced using the display profile's explicit edge whitespace set and code-point count. PostgreSQL rejects NUL and invalid text. |
| `business_type`, `district_code`, `business_stage`, `primary_craft` | `text NOT NULL` each | Separate membership checks against the documented code lists. Province is derived by the API. |
| `sales_channels`, `objectives` | `text[] NOT NULL` each | Default empty. Check empty or one-dimensional with lower bound 1, no null elements, allowed codes only, and at most five and three elements respectively. The API rejects duplicates and stores sorted values. |
| `market_experience` | Nullable `text` | Default null. Check membership when provided. |
| `onboarding_completed_at`, `created_at`, `updated_at` | `timestamptz NOT NULL` each | Same database statement timestamp at insert. Check completion time equals creation time and update time is at least creation time. Completion and creation time are immutable through runtime access. |
| `revision` | `integer NOT NULL` | Starts at 1. Check positive. A row-level invoker `BEFORE UPDATE` trigger changes only the two edit metadata fields in the pending row when a business value changes. It increments the revision by 1 and sets `updated_at` to the greater of its prior value and the database clock. Equivalent saves leave both stable. |

Use the primary-key and owner-unique indexes. The latter serves the FK, admitted-owner lookups and create conflict handling. Names can repeat. Secondary indexes for location, craft, or objectives require a later query that needs them. [Canonical text convention](authentication-data-model.md#canonical-full-name) · [PostgreSQL row trigger behavior](https://www.postgresql.org/docs/17/plpgsql-trigger.html)

Keep the row private and available to its owner across sessions. A trusted account deletion would cascade from `auth.users` to `profiles` to the business. Phase 05 ordinary operations have no delete capability. Confirm retention, backup and deletion effects before enabling an account deletion workflow or adding dependent records and Storage objects. [Existing account deletion boundary](authentication-data-model.md#creation-and-update)

### Completion and editing

An absent business row is `not_started`. A committed row with its database-generated completion timestamp is `complete`. Incomplete form values stay in the current tab's form state. Hard refresh or leaving the route before saving starts the form over. Explain this before submission. After successful commit, refresh, later sign-in and another device all resolve the saved state. Keep form values out of persistent browser storage and authenticated responses out of shared caches.

Validate the entire form before writing. In one explicit transaction, verify the display profile exists and insert one valid business row with database-owned completion metadata. Respond after commit. A repeated canonical payload may return the committed row. A different competing payload gets a conflict and goes through the business editor if the user wishes to change the result. A failed write rolls back and leaves no partial record. After an unclear network outcome, use the read contract and the completion retry rules. Preserve in-memory input on recoverable validation or service failures.

The editor validates the same required fields, replaces the editable values atomically, and checks the loaded revision before overwriting a newer edit. It preserves the row identity and completion metadata. Adding optional information later never changes admission. [Write and retry semantics](../api/business-onboarding-contract.md#complete-onboarding)

## Database runtime security

Reuse `cgai_profile_login`, its inherited `cgai_profile_runtime` capability, the existing bounded Psycopg pool, and `cgai.profile_user_id` for the local pilot. Business operations sit in the same FastAPI trust boundary and use the same admitted subject as the `profiles` join. A separate login and pool would isolate business grants but would require another credential, connection budget and lookup path. Explicitly review the added business capability for the existing login in 5.3. Revisit separation when a different process or privilege policy needs business access.

| Principal or operation | Verified local business-table scope |
| --- | --- |
| Owner and reviewed infrastructure | Migration authority and existing provider infrastructure exceptions, reviewed at rollout. The application login owns no objects and has no `BYPASSRLS`, admin authority or role-assumption path. |
| Runtime `SELECT` | Column grants on the documented columns for owner filtering, join, response, contention and `RETURNING`. RLS `USING` matches `owner_profile_id` to the transaction identity. Read the display profile using its existing grants. |
| Runtime `INSERT` | Column grants only on `owner_profile_id` and the eight business inputs. RLS `WITH CHECK` requires an owner match. Defaults supply the business UUID, completion timestamp, other timestamps and revision. |
| Runtime `UPDATE` | Column grants only on the eight business inputs. RLS `USING` and `WITH CHECK` enforce ownership before and after the update. The trigger maintains edit metadata with no broad execution or table grants. |
| `PUBLIC`, `anon`, `authenticated`, `service_role`, `authenticator` | Revoke implicit table and column access in the creation migration and verify effective denial. The new table has no policy for these roles and no exposed view or RPC access path. |

Keep RLS enabled from table creation. Keep table-level mutation grants, `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`, `MAINTAIN`, grant options, schema creation and Auth-schema access outside the runtime scope. Create constraints and the update trigger under the reviewed migration owner. Review routine ACLs, fully qualify application database objects, and avoid privileged routine execution by the API. Preserve the current `profiles` grants, policies, role attributes and memberships. The Phase 05 role change is confined to the new business table. [Restricted runtime design](restricted-database-access-decision.md) · [Existing profile migration](../../supabase/migrations/20261206143030_grant_profile_runtime_access.sql)

Authorize before pool acquisition. Use the verified nonzero UUID from signed `sub` and the matching live provider user. Bind it using the existing parameterized transaction-local setting and use the same transaction for all operation SQL. Policies validate the canonical context before casting. Missing, empty, malformed and zero context denies access. Add the verified owner to queries as well as applying RLS. Preserve the transaction and connection cleanup checks, commit or roll back before return, discard contaminated or cancelled connections, and verify state on physical connection reuse. Keep statement and lock timeouts bounded. Map service and SQL errors to sanitized responses. [Current transaction wrapper](../../backend/app/core/profile_database.py)

## Application structure and experience

Use a pathless `frontend/src/app/(application)/` route group for the four protected paths, including the existing `/account` URL. Share presentation in `frontend/src/features/workspace/` and the request-local server loader in that feature's server code. Put forms, response and input schemas, business labels and server adapters in `frontend/src/features/business/`. Keep dashboard and settings screens in `frontend/src/features/dashboard/` and `frontend/src/features/settings/` if their logic grows beyond the route composition. Keep auth session handling in `features/auth/` and reusable UI in `components/`.

- Each protected page invokes the common server loader and its route-specific gate before rendering. A shared layout can mount static presentation. User and business data come from the admitted page boundary. In one render, pass the loaded record down or deduplicate the loader within that request. Use one aggregate API read and skip protected prefetches that trigger speculative Auth and database calls. Fresh protected requests recheck liveness. Extend the existing `proxy.ts` matcher to the protected URLs for cookie refresh transport and private headers. Treat layouts, proxies, and client navigation controls as presentation or transport.
- Keep shell rendering, navigation links, identity, dashboard summaries, metadata and access decisions server-side. Use small client components for the mobile navigation dialog, preference controls, and React Hook Form with Zod for onboarding and editing. Reuse the existing same-origin architecture with a dedicated business mutation Route Handler. Check Origin and content type, bound the JSON body, check the server session, and forward only the approved payload to FastAPI. FastAPI still authorizes independently. Use private no-store handling for authenticated responses and re-read business state through the guarded route after saves. Validate the returned account and profile IDs against the Next.js admission result before rendering.
- Compose `PageShell`, `PageHeader`, `LoadingState`, `EmptyState`, `ErrorState`, `StatCard` when it represents a real value, and existing labeled controls. Keep `<main>` singular. Render locale and appearance via the existing switchers, `ceylon-locale` and the light, dark and system theme provider. Pass only the needed message namespaces to interactive clients. Reuse the established Latin, Sinhala and Tamil type stacks. [Design system](design-system.md)
- Use an opaque desktop sidebar for Dashboard, Business profile and Settings, with a compact header for the workspace title, signed-in display name, language and appearance. Use a keyboard-operable mobile dialog menu with focus containment, Escape and trigger focus restoration. Mark the active link with text and `aria-current`, provide a skip link and keep touch targets and contrast usable. Use jade and emerald surfaces, craft gold for selected accents and focus where appropriate, fine rules, and generous content spacing. Show a simpler header during onboarding and initial profile setup, with preferences and a sign-out action.
- Keep `/settings` focused on working appearance and language controls, account details navigation and logout. `/account` retains display-profile setup and shows the existing name after setup. Use the existing public recovery path for password recovery. Editing the authentication profile name, verified email changes, signed-in password changes and account deletion require dedicated contracts and permissions.

### Dashboard content

Lead with the saved business name and a concise profile summary showing type, craft, district and stage. Show completed setup and any selected objectives. Offer “Edit business profile” and a relevant action to fill an omitted optional section. If showing optional profile detail, count answered groups out of the three optional groups using nonempty arrays and a non-null market experience. Keep that count independent of onboarding status or export readiness. Use a localized empty state for future product management and clearly labeled informational previews of AI features with no inactive controls pretending to run them.

The dashboard uses the verified display name and the committed business from one aggregate account read. It shows saved essentials and the derived province, includes sales details when provided, and displays the selected objectives or an empty state. English, Sinhala and Tamil reuse onboarding vocabulary. Overview, Account, and Settings are active in the workspace navigation. Planned capabilities do not have links.

Step 5.6 implements the settings routes in the access matrix above. General settings uses the existing locale and appearance preferences and links to account details. The editor uses the same field controls and vocabulary as onboarding. It captures the revision from the loaded snapshot and replaces the editable representation through the same-origin update adapter. A successful save resets the editor to authoritative values. The dashboard reads those values on its next guarded request. Explicit Cancel and loading the latest saved version after a conflict ask before discarding a draft. Reload or tab closure can trigger the browser’s unsaved-change prompt. Workspace links use normal navigation, so save or use Cancel before leaving through the sidebar.

## Future module relationships

| Phase | How the business record helps |
| --- | --- |
| 06 · Products and digital portfolio | Future product rows reference `business_profiles.id`. Keep product attributes and media with the product and check ownership through the business. A separate publication decision selects which portfolio fields and assets can be public. |
| 07 · Data engineering and knowledge base | Use craft and coarse geography as future mapping inputs to versioned datasets. Record independent source provenance and data rights. Private business profiles are user context with their own access rules. |
| 08 · AI product understanding | Read the primary craft as an optional context hint. Attach structured suggestions to a product or analysis run with model/version metadata and user correction. |
| 09 · Market matching, pricing and gaps | Use craft, stage, sales channels, experience and objectives as context. Let users supply missing product, target-market, cost and logistics inputs when needed. Store later analyses with evidence and calculation inputs. |
| 10 · Multilingual RAG and consultant | Use admitted business context and the chosen explanation locale. Keep retrieved source citations and dates attached to the answers and support abstention when evidence is insufficient. |
| 11 · Export readiness and eligibility | Provide business context for separate, versioned readiness and eligibility rules. Capture evidence and additional inputs in the later assessment workflow. |

The profile contains user-provided facts. AI suggestions, assessments and external evidence belong to the future modules' own records and access rules.

## Verification plan

| Layer | Focused acceptance checks |
| --- | --- |
| Backend Pytest and contract fixtures | Reuse the existing ASGI transport and admission fixtures. Verify schema limits, enum/district coverage, Unicode parity, duplicate lists, unknown and server-owned fields, sanitized errors and response shape. Assert denial before pool checkout for invalid, unverified, signup and recovery sessions. Check missing display profile, unopened business, completed state, replay, changed duplicate, concurrent conflict, stale edit, and transaction failure. Verify existing profile creation and reads after making `GET /me` additive. |
| Local PostgreSQL and Data API | After the approved migration, use two synthetic ordinary identities. Check both cross-user directions for reads, inserts and updates, missing/invalid identity, immutable IDs and metadata, constraint enforcement, role/grant inventory, and denial of direct Data API reads and writes for anonymous, ordinary and recovery callers. Confirm continued profile denial and exact grants. Use separate physical connections for concurrency, test physical reuse across owners after commit and rollback, and verify that cancelled connections are discarded. Confirm no residual owner context and preserve fixture cleanup evidence. |
| Vitest and Testing Library | Use typed synthetic inputs and injected data at the testing boundary. Verify both form sections, optional skip, retained values, pending and duplicate-submit behavior, field focus and error summaries, stale-edit recovery, the route decision table, localized labels and option coverage, empty states and mobile navigation interactions. |
| Playwright and local acceptance | Keep the production-build CI suite credential-free. Use synthetic browser coverage for responsive layout and UI states plus a separate local run with the supported development Auth stack for real guard and cookie behavior. Check direct URLs, email verification and fresh login handoff, no-profile fallback, incomplete/completed redirects, refresh and retries, settings and edits, logout and revoked/recovery denial, and safe service failure. Cover English, Sinhala and Tamil, light, dark and system behavior, the existing phone/tablet/desktop widths plus a laptop breakpoint, and keyboard, focus, zoom/reflow, contrast, reduced motion and accessible form errors. Keep Auth material out of traces and reports. |

Retain the existing GitHub Actions jobs and use the [repository testing strategy](testing-strategy.md) for test placement. Use the prior [authentication evidence](authentication-security-verification.md) for unchanged provider experiments. Recheck the boundaries exercised by new routes, grants and pooling behavior. Record mocked and local live results separately. Hosted verification stays a later release activity.

## Review decisions and open checks

- Atomic submission keeps setup small and consistent across tabs. It costs unsaved form input on reload. Add server-owned draft persistence only if pilot testing shows the two-section flow needs it.
- One unique owner keeps queries and RLS simple. Teams, multiple businesses, invitations and roles inside a business are outside the pilot. Independently keyed business rows leave a place for future products.
- Shared restricted runtime access avoids a second connection pool. Approval and local effective-grant evidence for business columns are required before activation. Existing hosted approval gates still apply.
- Confirm the proposed vocabulary and local scripts with artisans and native-language reviewers during interface validation. Add target markets, production capacity, or other fields with the feature that has a concrete use for them. Confirm hosted retention and deletion rules before exposing destructive account operations.
