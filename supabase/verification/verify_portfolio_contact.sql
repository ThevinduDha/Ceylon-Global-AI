BEGIN;

DO $verify$
DECLARE
    principal text;
BEGIN
    FOREACH principal IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'authenticator', 'cgai_publication_login']
    LOOP
        IF has_column_privilege(principal, 'public.portfolios', 'contact', 'SELECT,INSERT,UPDATE') THEN
            RAISE EXCEPTION 'Unexpected private contact grant for %', principal;
        END IF;
    END LOOP;
    IF NOT has_column_privilege('cgai_profile_runtime', 'public.portfolios', 'contact', 'SELECT')
        OR NOT has_column_privilege('cgai_profile_runtime', 'public.portfolios', 'contact', 'UPDATE')
        OR has_column_privilege('cgai_profile_runtime', 'public.portfolios', 'contact', 'INSERT') THEN
        RAISE EXCEPTION 'Unexpected owner runtime contact grants';
    END IF;
END
$verify$;

INSERT INTO auth.users (id) VALUES
    ('578a72c1-716b-481a-9e1d-165ab7162c00'), ('fd51f3bc-2c9a-443d-87d8-1a072c08f0ef');
INSERT INTO public.profiles (id, full_name) VALUES
    ('578a72c1-716b-481a-9e1d-165ab7162c00', 'Contact fixture A'),
    ('fd51f3bc-2c9a-443d-87d8-1a072c08f0ef', 'Contact fixture B');
INSERT INTO public.business_profiles (id, owner_profile_id, name, business_type, district_code, business_stage, primary_craft)
VALUES ('84b5e067-171b-4f6b-9455-5cd6fba05d0a', '578a72c1-716b-481a-9e1d-165ab7162c00',
    'Contact fixture studio', 'individual_maker', 'galle', 'selling', 'batik');
INSERT INTO public.portfolios (id, business_id, title, introduction)
VALUES ('85332e30-f8c6-4fe8-b98b-5f6b37788b13', '84b5e067-171b-4f6b-9455-5cd6fba05d0a', 'Fixture', 'Batik textiles.');
INSERT INTO public.portfolio_publications (portfolio_id, business_id, slug, projection_version,
    projection, candidate_fingerprint, approved_revision, approval_digest, asset_count)
SELECT id, business_id, slug, 1, '{}'::jsonb, decode(repeat('a', 64), 'hex'), 1, decode(repeat('b', 64), 'hex'), 1
FROM public.portfolios WHERE id = '85332e30-f8c6-4fe8-b98b-5f6b37788b13';

SET LOCAL ROLE cgai_profile_runtime;
DO $verify$
DECLARE
    draft_id constant uuid := '85332e30-f8c6-4fe8-b98b-5f6b37788b13';
BEGIN
    PERFORM set_config('cgai.profile_user_id', 'fd51f3bc-2c9a-443d-87d8-1a072c08f0ef', true);
    UPDATE public.portfolios SET contact = '{"email":"other@example.test"}', revision = revision + 1
    WHERE id = draft_id;
    IF FOUND OR EXISTS (SELECT contact FROM public.portfolios WHERE id = draft_id) THEN
        RAISE EXCEPTION 'Foreign contact was accessible';
    END IF;

    PERFORM set_config('cgai.profile_user_id', '578a72c1-716b-481a-9e1d-165ab7162c00', true);
    BEGIN
        UPDATE public.portfolios SET contact = '{"email":42}', revision = revision + 1
        WHERE id = draft_id;
        RAISE EXCEPTION 'Invalid contact JSON was persisted';
    EXCEPTION WHEN check_violation THEN
        NULL;
    END;

    UPDATE public.portfolios SET contact = '{"email":"contact@example.test"}', revision = revision + 1
    WHERE id = draft_id;
    IF NOT FOUND OR NOT EXISTS (SELECT id FROM public.portfolios WHERE id = draft_id AND revision = 2)
        OR NOT EXISTS (SELECT portfolio_id FROM public.portfolio_publications WHERE portfolio_id = draft_id) THEN
        RAISE EXCEPTION 'Adding private contact changed the existing publication';
    END IF;
    UPDATE public.portfolios SET contact = NULL, revision = revision + 1 WHERE id = draft_id;
    IF NOT FOUND OR EXISTS (SELECT portfolio_id FROM public.portfolio_publications WHERE portfolio_id = draft_id) THEN
        RAISE EXCEPTION 'Removing contact did not revoke publication';
    END IF;
END
$verify$;

ROLLBACK;
