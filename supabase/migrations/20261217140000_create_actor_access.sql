SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

DO $auth_permissions$
BEGIN
    IF current_user <> 'postgres'
       OR NOT EXISTS (SELECT FROM pg_roles WHERE rolname = current_user AND (rolbypassrls OR rolsuper))
       OR NOT has_schema_privilege(current_user, 'auth', 'USAGE')
       OR EXISTS (
           SELECT FROM unnest(ARRAY['id', 'email', 'email_confirmed_at', 'deleted_at', 'banned_until',
                                    'is_anonymous', 'is_sso_user', 'encrypted_password']) AS required(column_name)
           WHERE NOT has_column_privilege(current_user, 'auth.users', required.column_name, 'SELECT')
       ) THEN
        RAISE EXCEPTION 'Migration role lacks the required Auth eligibility access';
    END IF;
END
$auth_permissions$;

CREATE ROLE cgai_actor_lookup_login LOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE cgai_actor_enrol_login LOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE cgai_actor_enrol_owner NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE cgai_actor_bind_owner NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE cgai_actor_maintenance_owner NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE cgai_actor_guard_owner NOLOGIN NOINHERIT NOBYPASSRLS;
CREATE ROLE cgai_actor_maintenance NOLOGIN NOINHERIT NOBYPASSRLS;

CREATE SCHEMA app_access;
REVOKE ALL ON SCHEMA app_access FROM PUBLIC, anon, authenticated, service_role, authenticator;
ALTER DEFAULT PRIVILEGES IN SCHEMA app_access REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

CREATE TABLE app_access.actor_accounts (
    auth_user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    role text NOT NULL CHECK (role IN ('artisan', 'buyer', 'operator')),
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'revoked')),
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    CHECK (updated_at >= created_at)
);

CREATE TABLE app_access.enrolment_intents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    continuation_sha256 bytea NOT NULL UNIQUE CHECK (octet_length(continuation_sha256) = 32),
    marker_sha256 bytea NOT NULL UNIQUE CHECK (octet_length(marker_sha256) = 32),
    email text NOT NULL CHECK (email = lower(btrim(email)) AND length(email) BETWEEN 3 AND 254),
    role text NOT NULL CHECK (role IN ('artisan', 'buyer')),
    state text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'bound', 'consumed', 'expired')),
    auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
    created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    expires_at timestamptz NOT NULL DEFAULT (statement_timestamp() + interval '30 minutes'),
    consumed_at timestamptz,
    CHECK (expires_at > created_at),
    CHECK (state <> 'open' OR auth_user_id IS NULL),
    CHECK (state NOT IN ('bound', 'consumed') OR auth_user_id IS NOT NULL),
    CHECK ((state = 'consumed') = (consumed_at IS NOT NULL))
);
CREATE UNIQUE INDEX enrolment_open_email ON app_access.enrolment_intents (email)
    WHERE state IN ('open', 'bound');
CREATE INDEX enrolment_expiry ON app_access.enrolment_intents (expires_at)
    WHERE state IN ('open', 'bound');

CREATE TABLE app_access.actor_role_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id uuid NOT NULL,
    performed_by name NOT NULL DEFAULT session_user,
    previous_status text,
    status text NOT NULL CHECK (status IN ('active', 'suspended', 'revoked')),
    role text NOT NULL CHECK (role IN ('artisan', 'buyer', 'operator')),
    revision integer NOT NULL CHECK (revision > 0),
    reason text NOT NULL CHECK (reason IN ('signup', 'legacy', 'trusted_provision', 'demo_provision', 'status_change')),
    occurred_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    UNIQUE (auth_user_id, revision)
);

REVOKE ALL ON ALL TABLES IN SCHEMA app_access FROM PUBLIC, anon, authenticated, service_role, authenticator;
ALTER TABLE app_access.actor_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_access.actor_accounts FORCE ROW LEVEL SECURITY;
ALTER TABLE app_access.enrolment_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_access.enrolment_intents FORCE ROW LEVEL SECURITY;
ALTER TABLE app_access.actor_role_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_access.actor_role_events FORCE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA app_access TO cgai_actor_lookup_login, cgai_actor_enrol_login,
    cgai_actor_enrol_owner, cgai_actor_bind_owner, cgai_actor_maintenance_owner,
    cgai_actor_guard_owner, cgai_actor_maintenance, cgai_profile_login;
GRANT SELECT (auth_user_id, role, status, revision) ON app_access.actor_accounts
    TO cgai_actor_lookup_login, cgai_actor_guard_owner, cgai_actor_enrol_owner, cgai_actor_maintenance_owner;
-- Row locking needs UPDATE privilege on at least one column. RLS grants no UPDATE policy to the guard.
GRANT UPDATE (revision) ON app_access.actor_accounts TO cgai_actor_guard_owner;
GRANT INSERT (auth_user_id, role) ON app_access.actor_accounts
    TO cgai_actor_enrol_owner, cgai_actor_maintenance_owner;
GRANT UPDATE (status, revision, updated_at) ON app_access.actor_accounts TO cgai_actor_maintenance_owner;
GRANT SELECT (id, continuation_sha256, email, role, state, auth_user_id, expires_at)
    ON app_access.enrolment_intents TO cgai_actor_enrol_owner;
GRANT INSERT (continuation_sha256, marker_sha256, email, role)
    ON app_access.enrolment_intents TO cgai_actor_enrol_owner;
GRANT UPDATE (state, consumed_at) ON app_access.enrolment_intents TO cgai_actor_enrol_owner;
GRANT SELECT (email, marker_sha256, state, expires_at) ON app_access.enrolment_intents TO cgai_actor_bind_owner;
GRANT UPDATE (state, auth_user_id) ON app_access.enrolment_intents TO cgai_actor_bind_owner;
GRANT INSERT (auth_user_id, previous_status, status, role, revision, reason)
    ON app_access.actor_role_events TO cgai_actor_enrol_owner, cgai_actor_maintenance_owner;
GRANT SELECT ON app_access.actor_role_events TO cgai_actor_maintenance;
-- Preserve the Auth owner's policies and return only an eligibility decision.
-- The migration role needs existing read access to these Auth columns.
CREATE FUNCTION app_access.auth_actor_eligible(p_id uuid, p_email text, p_password_required boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT EXISTS (
        SELECT FROM auth.users u WHERE u.id = p_id
          AND (p_email IS NULL OR lower(u.email) = p_email)
          AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
          AND u.is_anonymous IS FALSE AND u.is_sso_user IS FALSE
          AND (u.banned_until IS NULL OR u.banned_until <= statement_timestamp())
          AND (NOT p_password_required OR nullif(btrim(u.encrypted_password), '') IS NOT NULL)
    )
$$;

CREATE POLICY actor_lookup_own ON app_access.actor_accounts FOR SELECT TO cgai_actor_lookup_login
    USING (auth_user_id::text = current_setting('cgai.profile_user_id', true));
CREATE POLICY actor_guard_own ON app_access.actor_accounts FOR SELECT TO cgai_actor_guard_owner
    USING (auth_user_id::text = current_setting('cgai.profile_user_id', true));
-- FOR SHARE checks UPDATE RLS as well. WITH CHECK false prevents actual updates.
CREATE POLICY actor_guard_lock ON app_access.actor_accounts FOR UPDATE TO cgai_actor_guard_owner
    USING (auth_user_id::text = current_setting('cgai.profile_user_id', true)) WITH CHECK (false);
CREATE POLICY actor_admin_read ON app_access.actor_accounts FOR SELECT
    TO cgai_actor_enrol_owner, cgai_actor_maintenance_owner USING (true);
CREATE POLICY actor_enrol_insert ON app_access.actor_accounts FOR INSERT TO cgai_actor_enrol_owner
    WITH CHECK (role IN ('artisan', 'buyer') AND status = 'active');
CREATE POLICY actor_maint_insert ON app_access.actor_accounts FOR INSERT TO cgai_actor_maintenance_owner
    WITH CHECK (status = 'active');
CREATE POLICY actor_maint_update ON app_access.actor_accounts FOR UPDATE TO cgai_actor_maintenance_owner
    USING (true) WITH CHECK (true);
CREATE POLICY enrol_read ON app_access.enrolment_intents FOR SELECT TO cgai_actor_enrol_owner USING (true);
CREATE POLICY enrol_insert ON app_access.enrolment_intents FOR INSERT TO cgai_actor_enrol_owner
    WITH CHECK (state = 'open');
CREATE POLICY enrol_finish ON app_access.enrolment_intents FOR UPDATE TO cgai_actor_enrol_owner
    USING (true) WITH CHECK (state IN ('consumed', 'expired'));
CREATE POLICY enrol_bind_read ON app_access.enrolment_intents FOR SELECT TO cgai_actor_bind_owner
    USING (true);
CREATE POLICY enrol_bind_write ON app_access.enrolment_intents FOR UPDATE TO cgai_actor_bind_owner
    USING (state = 'open') WITH CHECK (state = 'bound');
CREATE POLICY actor_audit_enrol ON app_access.actor_role_events FOR INSERT TO cgai_actor_enrol_owner
    WITH CHECK (reason = 'signup');
CREATE POLICY actor_audit_maintenance ON app_access.actor_role_events FOR INSERT TO cgai_actor_maintenance_owner
    WITH CHECK (reason IN ('legacy', 'trusted_provision', 'demo_provision', 'status_change'));
CREATE POLICY actor_audit_review ON app_access.actor_role_events FOR SELECT TO cgai_actor_maintenance USING (true);

CREATE FUNCTION app_access.reserve_enrolment(p_email text, p_role text, p_handle bytea, p_marker bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    UPDATE app_access.enrolment_intents SET state = 'expired'
    WHERE email = p_email AND state IN ('open', 'bound') AND expires_at <= statement_timestamp();
    INSERT INTO app_access.enrolment_intents (email, role, continuation_sha256, marker_sha256)
    VALUES (p_email, p_role, p_handle, p_marker) ON CONFLICT DO NOTHING;
    RETURN FOUND OR EXISTS (
        SELECT FROM app_access.enrolment_intents WHERE continuation_sha256 = p_handle
        AND email = p_email AND role = p_role AND state = 'open' AND expires_at > statement_timestamp()
    );
END;
$$;

CREATE FUNCTION app_access.bind_auth_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE marker text := NEW.raw_user_meta_data ->> '_cgai_enrolment';
BEGIN
    IF NOT coalesce(NEW.raw_user_meta_data ? '_cgai_enrolment', false) THEN RETURN NEW; END IF;
    NEW.raw_user_meta_data := NEW.raw_user_meta_data - '_cgai_enrolment';
    IF TG_OP = 'INSERT' AND marker COLLATE "C" ~ '^[0-9a-f]{64}$' THEN
        UPDATE app_access.enrolment_intents SET state = 'bound', auth_user_id = NEW.id
        WHERE marker_sha256 = sha256(convert_to(marker, 'UTF8')) AND email = lower(NEW.email)
          AND state = 'open' AND expires_at > statement_timestamp()
          AND NEW.is_anonymous IS NOT TRUE AND NEW.is_sso_user IS NOT TRUE;
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION app_access.finalize_enrolment(p_handle bytea, p_id uuid, p_expected_role text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE intent_id uuid; intent_role text; intent_state text;
BEGIN
    SELECT i.id, i.role, i.state INTO intent_id, intent_role, intent_state
    FROM app_access.enrolment_intents i
    WHERE i.continuation_sha256 = p_handle AND i.auth_user_id = p_id
      AND i.state IN ('bound','consumed') AND i.expires_at > statement_timestamp()
      AND (p_expected_role IS NULL OR i.role = p_expected_role)
      AND app_access.auth_actor_eligible(p_id, i.email, false)
    FOR UPDATE OF i;
    IF NOT FOUND THEN RETURN false; END IF;
    IF intent_state = 'consumed' THEN
        RETURN EXISTS (SELECT FROM app_access.actor_accounts
                       WHERE auth_user_id = p_id AND role = intent_role AND status = 'active');
    END IF;
    INSERT INTO app_access.actor_accounts (auth_user_id, role) VALUES (p_id, intent_role)
    ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN RETURN false; END IF;
    INSERT INTO app_access.actor_role_events (auth_user_id, role, status, revision, reason)
    VALUES (p_id, intent_role, 'active', 1, 'signup');
    UPDATE app_access.enrolment_intents SET state = 'consumed', consumed_at = statement_timestamp() WHERE id = intent_id;
    RETURN true;
END;
$$;

CREATE FUNCTION app_access.require_active_artisan(p_lock boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    IF p_lock THEN
        PERFORM 1 FROM app_access.actor_accounts WHERE role = 'artisan' AND status = 'active' FOR SHARE;
        RETURN FOUND;
    END IF;
    RETURN EXISTS (SELECT FROM app_access.actor_accounts WHERE role = 'artisan' AND status = 'active');
END;
$$;

CREATE FUNCTION app_access.assign_reviewed_actor(p_id uuid, p_role text, p_reason text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    IF p_reason IS NULL OR p_reason NOT IN ('legacy','trusted_provision','demo_provision')
       OR (p_reason = 'legacy' AND p_role <> 'artisan')
       OR NOT app_access.auth_actor_eligible(p_id, NULL, true) THEN RETURN false; END IF;
    INSERT INTO app_access.actor_accounts (auth_user_id, role) VALUES (p_id, p_role) ON CONFLICT DO NOTHING;
    IF FOUND THEN
        INSERT INTO app_access.actor_role_events (auth_user_id, role, status, revision, reason)
        VALUES (p_id, p_role, 'active', 1, p_reason);
        RETURN true;
    END IF;
    RETURN EXISTS (SELECT FROM app_access.actor_accounts
                   WHERE auth_user_id = p_id AND role = p_role AND status = 'active');
END;
$$;

CREATE FUNCTION app_access.set_actor_status(p_id uuid, p_status text, p_revision integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE old_status text; old_role text;
BEGIN
    SELECT status, role INTO old_status, old_role FROM app_access.actor_accounts
    WHERE auth_user_id = p_id AND revision = p_revision FOR UPDATE;
    IF NOT FOUND OR p_status IS NULL OR old_status = 'revoked' THEN RETURN false; END IF;
    IF old_status = p_status THEN RETURN true; END IF;
    UPDATE app_access.actor_accounts SET status = p_status, revision = p_revision + 1,
       updated_at = statement_timestamp() WHERE auth_user_id = p_id;
    INSERT INTO app_access.actor_role_events (auth_user_id, previous_status, status, role, revision, reason)
    VALUES (p_id, old_status, p_status, old_role, p_revision + 1, 'status_change');
    RETURN true;
END;
$$;

-- A non-superuser role creator receives ADMIN without SET or INHERIT by
-- default. Scope the extra membership and schema CREATE to this transaction.
GRANT cgai_actor_enrol_owner, cgai_actor_bind_owner, cgai_actor_guard_owner, cgai_actor_maintenance_owner
    TO postgres WITH SET TRUE, INHERIT TRUE;
GRANT CREATE ON SCHEMA app_access
    TO cgai_actor_enrol_owner, cgai_actor_bind_owner, cgai_actor_guard_owner, cgai_actor_maintenance_owner;
ALTER FUNCTION app_access.reserve_enrolment(text,text,bytea,bytea) OWNER TO cgai_actor_enrol_owner;
ALTER FUNCTION app_access.finalize_enrolment(bytea,uuid,text) OWNER TO cgai_actor_enrol_owner;
ALTER FUNCTION app_access.bind_auth_insert() OWNER TO cgai_actor_bind_owner;
ALTER FUNCTION app_access.require_active_artisan(boolean) OWNER TO cgai_actor_guard_owner;
ALTER FUNCTION app_access.assign_reviewed_actor(uuid,text,text) OWNER TO cgai_actor_maintenance_owner;
ALTER FUNCTION app_access.set_actor_status(uuid,text,integer) OWNER TO cgai_actor_maintenance_owner;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app_access FROM PUBLIC, anon, authenticated, service_role, authenticator;
GRANT EXECUTE ON FUNCTION app_access.auth_actor_eligible(uuid,text,boolean)
    TO cgai_actor_enrol_owner, cgai_actor_maintenance_owner;
GRANT EXECUTE ON FUNCTION app_access.reserve_enrolment(text,text,bytea,bytea),
    app_access.finalize_enrolment(bytea,uuid,text) TO cgai_actor_enrol_login;
GRANT EXECUTE ON FUNCTION app_access.require_active_artisan(boolean) TO cgai_profile_login;
GRANT EXECUTE ON FUNCTION app_access.assign_reviewed_actor(uuid,text,text),
    app_access.set_actor_status(uuid,text,integer) TO cgai_actor_maintenance;

CREATE TRIGGER cgai_bind_enrolment BEFORE INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION app_access.bind_auth_insert();
-- GoTrue can persist its in-memory signup metadata again during confirmation.
-- Strip the reserved key on metadata updates without ever binding an existing row.
CREATE TRIGGER cgai_strip_enrolment_marker BEFORE UPDATE OF raw_user_meta_data ON auth.users
FOR EACH ROW EXECUTE FUNCTION app_access.bind_auth_insert();

REVOKE CREATE ON SCHEMA app_access
    FROM cgai_actor_enrol_owner, cgai_actor_bind_owner, cgai_actor_guard_owner, cgai_actor_maintenance_owner;
REVOKE cgai_actor_enrol_owner, cgai_actor_bind_owner, cgai_actor_guard_owner, cgai_actor_maintenance_owner
    FROM postgres GRANTED BY postgres;
