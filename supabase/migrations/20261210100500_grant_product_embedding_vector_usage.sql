SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

-- Allow qualified pgvector types and operators in the restricted product runtime.
GRANT USAGE ON SCHEMA extensions TO cgai_profile_runtime;
