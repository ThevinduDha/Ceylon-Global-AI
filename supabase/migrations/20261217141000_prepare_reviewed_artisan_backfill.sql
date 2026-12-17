SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

-- No backfill runs during migration application. A reviewed manifest is supplied separately.
CREATE FUNCTION app_access.legacy_artisan_candidates()
RETURNS SETOF uuid LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp AS $$
    SELECT u.id FROM public.business_profiles b
    JOIN public.profiles p ON p.id = b.owner_profile_id
    JOIN auth.users u ON u.id = p.id
    WHERE u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
      AND u.is_anonymous IS FALSE AND u.is_sso_user IS FALSE
      AND (u.banned_until IS NULL OR u.banned_until <= statement_timestamp())
      AND nullif(btrim(u.encrypted_password), '') IS NOT NULL
      AND u.email IS NOT NULL
      AND EXISTS (SELECT FROM auth.identities i WHERE i.user_id = u.id AND i.provider = 'email')
      AND NOT EXISTS (SELECT FROM auth.users other WHERE other.id <> u.id AND lower(other.email) = lower(u.email))
    ORDER BY u.id
$$;

CREATE FUNCTION app_access.apply_legacy_artisans(p_manifest uuid[])
RETURNS integer LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE expected uuid[]; reviewed uuid[]; subject uuid;
BEGIN
    LOCK TABLE auth.users, auth.identities, public.profiles, public.business_profiles IN SHARE MODE;
    SELECT array_agg(id ORDER BY id) INTO expected FROM app_access.legacy_artisan_candidates() AS c(id);
    SELECT array_agg(id ORDER BY id) INTO reviewed FROM unnest(p_manifest) AS m(id);
    IF expected IS NULL OR reviewed IS DISTINCT FROM expected THEN
        RAISE EXCEPTION 'Legacy artisan manifest differs from current candidates';
    END IF;
    FOREACH subject IN ARRAY reviewed LOOP
        IF NOT app_access.assign_reviewed_actor(subject, 'artisan', 'legacy') THEN
            RAISE EXCEPTION 'Legacy artisan assignment conflicts with an existing role';
        END IF;
    END LOOP;
    RETURN cardinality(reviewed);
END;
$$;

REVOKE ALL ON FUNCTION app_access.legacy_artisan_candidates(),
    app_access.apply_legacy_artisans(uuid[]) FROM PUBLIC, anon, authenticated, service_role, authenticator;
