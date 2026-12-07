-- Local rollout starts with both roles disabled. The operator provisions credentials later.
DO $roles$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_catalog.pg_roles
        WHERE rolname IN ('cgai_profile_login', 'cgai_profile_runtime')
    ) THEN
        RAISE EXCEPTION 'Restricted profile role names already exist. Review the local role inventory.';
    END IF;

    CREATE ROLE cgai_profile_login
        NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION
        CONNECTION LIMIT 4;
    CREATE ROLE cgai_profile_runtime
        NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;

    GRANT cgai_profile_runtime TO cgai_profile_login
        WITH INHERIT TRUE, SET FALSE, ADMIN FALSE;
END
$roles$;
