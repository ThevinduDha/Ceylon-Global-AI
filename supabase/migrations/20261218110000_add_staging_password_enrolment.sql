-- Record password-only demonstration enrolment without claiming email ownership.
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

ALTER TABLE app_access.enrolment_intents ADD COLUMN proof_mode text NOT NULL DEFAULT 'email_otp'
    CHECK (proof_mode IN ('email_otp', 'password_unverified'));
ALTER TABLE app_access.actor_role_events DROP CONSTRAINT actor_role_events_reason_check;
ALTER TABLE app_access.actor_role_events ADD CONSTRAINT actor_role_events_reason_check
    CHECK (reason IN ('signup', 'signup_password_unverified', 'legacy', 'trusted_provision', 'demo_provision', 'status_change'));
ALTER POLICY actor_audit_enrol ON app_access.actor_role_events
    WITH CHECK (reason IN ('signup', 'signup_password_unverified'));
GRANT SELECT (proof_mode), INSERT (proof_mode) ON app_access.enrolment_intents TO cgai_actor_enrol_owner;

GRANT cgai_actor_enrol_owner TO postgres WITH SET TRUE, INHERIT TRUE;
GRANT CREATE ON SCHEMA app_access TO cgai_actor_enrol_owner;

CREATE FUNCTION app_access.reserve_password_enrolment(p_email text, p_role text, p_handle bytea, p_marker bytea)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE result text;
BEGIN
    UPDATE app_access.enrolment_intents SET state = 'expired'
    WHERE email = p_email AND state IN ('open', 'bound') AND expires_at <= statement_timestamp();
    INSERT INTO app_access.enrolment_intents (email, role, continuation_sha256, marker_sha256, proof_mode)
    VALUES (p_email, p_role, p_handle, p_marker, 'password_unverified') ON CONFLICT DO NOTHING;
    SELECT state INTO result FROM app_access.enrolment_intents
    WHERE continuation_sha256 = p_handle AND email = p_email
      AND role = p_role AND proof_mode = 'password_unverified'
      AND state IN ('open', 'bound', 'consumed') AND expires_at > statement_timestamp();
    RETURN result;
END;
$$;

-- Existing OTP intents and the original signature retain their previous behavior.
CREATE OR REPLACE FUNCTION app_access.reserve_enrolment(p_email text, p_role text, p_handle bytea, p_marker bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    UPDATE app_access.enrolment_intents SET state = 'expired'
    WHERE email = p_email AND state IN ('open', 'bound') AND expires_at <= statement_timestamp();
    INSERT INTO app_access.enrolment_intents (email, role, continuation_sha256, marker_sha256)
    VALUES (p_email, p_role, p_handle, p_marker) ON CONFLICT DO NOTHING;
    RETURN FOUND OR EXISTS (SELECT FROM app_access.enrolment_intents WHERE continuation_sha256 = p_handle
        AND email = p_email AND role = p_role AND proof_mode = 'email_otp'
        AND state = 'open' AND expires_at > statement_timestamp());
END;
$$;

CREATE FUNCTION app_access.finalize_enrolment(p_handle bytea, p_id uuid, p_expected_role text, p_mode text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE intent_id uuid; intent_role text; intent_state text;
BEGIN
    IF p_mode IS NULL OR p_mode NOT IN ('email_otp', 'password_unverified') THEN RETURN false; END IF;
    SELECT i.id, i.role, i.state INTO intent_id, intent_role, intent_state
    FROM app_access.enrolment_intents i
    WHERE i.continuation_sha256 = p_handle AND i.auth_user_id = p_id AND i.proof_mode = p_mode
      AND i.state IN ('bound','consumed') AND i.expires_at > statement_timestamp()
      AND (p_expected_role IS NULL OR i.role = p_expected_role)
      AND app_access.auth_actor_eligible(p_id, i.email, p_mode = 'password_unverified')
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
    VALUES (p_id, intent_role, 'active', 1,
        CASE WHEN p_mode = 'email_otp' THEN 'signup' ELSE 'signup_password_unverified' END);
    UPDATE app_access.enrolment_intents SET state = 'consumed', consumed_at = statement_timestamp() WHERE id = intent_id;
    RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION app_access.finalize_enrolment(p_handle bytea, p_id uuid, p_expected_role text)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
    SELECT app_access.finalize_enrolment(p_handle, p_id, p_expected_role, 'email_otp');
$$;

ALTER FUNCTION app_access.reserve_password_enrolment(text,text,bytea,bytea) OWNER TO cgai_actor_enrol_owner;
ALTER FUNCTION app_access.finalize_enrolment(bytea,uuid,text,text) OWNER TO cgai_actor_enrol_owner;
REVOKE ALL ON FUNCTION app_access.reserve_password_enrolment(text,text,bytea,bytea),
    app_access.finalize_enrolment(bytea,uuid,text,text) FROM PUBLIC, anon, authenticated, service_role, authenticator;
GRANT EXECUTE ON FUNCTION app_access.reserve_password_enrolment(text,text,bytea,bytea),
    app_access.finalize_enrolment(bytea,uuid,text,text) TO cgai_actor_enrol_login;
REVOKE CREATE ON SCHEMA app_access FROM cgai_actor_enrol_owner;
REVOKE cgai_actor_enrol_owner FROM postgres GRANTED BY postgres;
