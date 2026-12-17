# Supabase integration

Supabase PostgreSQL will hold application data. Auth, Storage and pgvector are planned for later phases. The application can start and the welcome page and FastAPI liveness check can run with blank Supabase settings.

## Client boundaries

- The Next.js App Router uses the official JavaScript client through `@supabase/ssr`. `frontend/src/lib/supabase/browser.ts` provides a lazy client for Client Components. `server.ts` provides a server-only, request-scoped client with a Next.js cookie adapter. Both use the project URL and publishable key.
- FastAPI uses the official Python client through `backend/app/core/supabase.py` for approved Supabase SDK operations. Each call creates an isolated client with session persistence and automatic refresh disabled. The application profile boundary instead uses a planned FastAPI-only PostgreSQL connection with verified transaction-local ownership. Direct profile access through the Data API stays denied. [Closed profile access decision](closed-profile-access-decision.md)
- The frontend and backend call Supabase over HTTPS when a feature explicitly uses its client. `NEXT_PUBLIC_API_BASE_URL` is the separate base URL for calls to FastAPI.

## Keys, authorization and storage

- A publishable key identifies the application and can be used in a browser. Without an authenticated user, database access is governed by the `anon` role and its grants and policies.
- Secret keys are privileged and can bypass RLS. Keep them out of this integration, browser variables, repository files, logs and test fixtures. Use modern publishable keys for both clients.
- Future Auth work must verify user identity on the server before authorization, keep user-specific responses out of shared caches, and handle session refresh and cookie writes in a suitable Next.js request context. For SSR refresh responses, preserve Supabase's cache-control headers.
- Test policies with anonymous access and two distinct users to prove that each user's reads and writes are limited to their own data. For product images, design private Storage access through bucket-scoped and owner-scoped policies on `storage.objects`.

## Migration conventions

1. Put every schema change, extension change, grant and policy in a reviewed SQL migration under `supabase/migrations/`. Use UTC timestamps and descriptive snake_case filenames, for example `YYYYMMDDHHMMSS_describe_change.sql`. A migration's timestamp is unique and determines its order. Applied migrations stay immutable and fixes go in a later migration.
2. Explicitly grant only the required operations to each role. Enable RLS in the same migration that creates the profile table and keep it closed until a later reviewed migration grants runtime access. Use transaction-local verified ownership for profiles. Where an approved design uses user-authenticated PostgREST instead, use `auth.uid()` for its ownership checks. Use `USING` for row visibility and `WITH CHECK` for inserted or updated rows as applicable. Include Storage policies in migrations. Use `supabase/policies/` for supporting notes and links to the authoritative SQL.
3. Keep development seed data in `supabase/seed/` and use fictional records only. Design repeatable seeds for a local or disposable development database.
4. Use GitHub pull requests for database changes. Review privileges, ownership, migration order, and destructive operations. Rehearse on a local or staging database, verify the intended target and recovery plan, and apply only after review. Track schema and policy updates in migrations even when a dashboard offers the same change.

## Private consultation history

Migration `20261215140000_create_consultation_history.sql` adds one owner-scoped table. The server reuses the restricted transaction-local profile identity, with SELECT, DELETE and column-scoped INSERT. No route or runtime UPDATE is granted. Data API and publication roles cannot access the table. The owner and date index supports keyset pagination. The owner and submission-key constraint prevents duplicate rows while an entry exists.

The database sets a 720-hour expiry. All list and detail queries exclude expired entries, and a save purges that owner's expired entries. The local database operator can run [the expiry cleanup SQL](../../supabase/maintenance/purge_consultation_history.sql) for inactive owners. Schedule this maintenance for continued operation. There is no background purge service in the hackathon MVP, so expired rows may remain physically present until a save or maintenance pass. Owner deletion removes the row immediately and profile deletion cascades.

History stores compact predefined display codes or a generated wording variant and its hash, with exact source version, chunk, edition, digest and grant references. It contains no raw questions, source excerpts, model output drafts, product snapshots or client-provided links. The application releases the reconstructed Article 1 answer only while its separate history grant and the source checks both pass. [Rollback-only RLS verification](../../supabase/verification/verify_consultation_history.sql)

## Portfolio contact and withdrawal

Migration `20261215160000_add_portfolio_contact.sql` adds nullable structured contact to the existing private portfolio table. The owner runtime can select and update this column under the existing portfolio RLS. The publication reader continues to read only the approved projection and asset mappings. New contact values are included in the preview approval fingerprint and appear publicly after explicit approval. Existing records and contact-free projections remain valid.

Removing or replacing a saved contact value, or clearing a saved introduction, drops the current published edition inside the same revisioned transaction. Its public asset mappings cascade. The private draft and source images remain available to their owner. [Rollback-only policy check](../../supabase/verification/verify_portfolio_contact.sql)

## Mock data for UI development

The frontend developer can leave Supabase values blank and build screens with synthetic fixtures and mocked service responses. Use realistic field shapes and loading, empty and error states. Request review of interface changes from the backend developer before using real data.

[API keys](https://supabase.com/docs/guides/getting-started/api-keys) · [SSR client setup](https://supabase.com/docs/guides/auth/server-side/creating-a-client) · [Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
