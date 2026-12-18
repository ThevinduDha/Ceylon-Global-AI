-- Review and rehearse before applying to the approved staging project.
-- This changes future postgres-created objects in public only.
BEGIN;

DO $guard$
BEGIN
    IF current_database() <> 'postgres' OR current_user <> 'postgres'
       OR session_user <> 'postgres' THEN
        RAISE EXCEPTION 'Expected the approved staging migration login';
    END IF;
END
$guard$;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE ALL ON TABLES FROM anon, authenticated, service_role, authenticator;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role, authenticator;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role, authenticator;

COMMIT;
