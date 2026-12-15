BEGIN;

DO $verify$
BEGIN
    IF NOT has_column_privilege('cgai_publication_login', 'public.portfolio_publications', 'discoverable', 'SELECT')
        OR has_column_privilege('cgai_publication_login', 'public.portfolio_publications', 'discoverable', 'UPDATE')
        OR has_any_column_privilege('cgai_publication_login', 'public.portfolios', 'SELECT')
        OR has_any_column_privilege('cgai_publication_login', 'public.products', 'SELECT')
        OR has_column_privilege('anon', 'public.portfolio_publications', 'discoverable', 'SELECT')
        OR has_column_privilege('authenticated', 'public.portfolio_publications', 'discoverable', 'UPDATE')
        OR has_column_privilege('cgai_profile_runtime', 'public.portfolio_publications', 'projection', 'UPDATE')
    THEN RAISE EXCEPTION 'Discovery grants exceed the approved boundary'; END IF;
END
$verify$;

INSERT INTO auth.users (id) VALUES
    ('578a72c1-716b-481a-9e1d-165ab7162c00'), ('fd51f3bc-2c9a-443d-87d8-1a072c08f0ef');
INSERT INTO public.profiles (id, full_name) VALUES
    ('578a72c1-716b-481a-9e1d-165ab7162c00', 'Discovery fixture A'),
    ('fd51f3bc-2c9a-443d-87d8-1a072c08f0ef', 'Discovery fixture B');
INSERT INTO public.business_profiles (id, owner_profile_id, name, business_type, district_code, business_stage, primary_craft)
VALUES ('84b5e067-171b-4f6b-9455-5cd6fba05d0a', '578a72c1-716b-481a-9e1d-165ab7162c00',
    'Discovery fixture studio', 'individual_maker', 'galle', 'selling', 'batik');
INSERT INTO public.portfolios (id, business_id, title, introduction)
VALUES ('85332e30-f8c6-4fe8-b98b-5f6b37788b13', '84b5e067-171b-4f6b-9455-5cd6fba05d0a', 'Fixture', 'Batik textiles.');
INSERT INTO public.portfolio_publications (portfolio_id, business_id, slug, projection_version,
    projection, candidate_fingerprint, approved_revision, approval_digest, asset_count)
SELECT id, business_id, slug, 1, '{}'::jsonb, decode(repeat('a', 64), 'hex'), 1, decode(repeat('b', 64), 'hex'), 1
FROM public.portfolios WHERE id = '85332e30-f8c6-4fe8-b98b-5f6b37788b13';

SET LOCAL ROLE cgai_profile_runtime;
DO $verify$
DECLARE
    fixture constant uuid := '85332e30-f8c6-4fe8-b98b-5f6b37788b13';
BEGIN
    PERFORM set_config('cgai.profile_user_id', 'fd51f3bc-2c9a-443d-87d8-1a072c08f0ef', true);
    UPDATE public.portfolio_publications SET discoverable = true WHERE portfolio_id = fixture;
    IF FOUND THEN RAISE EXCEPTION 'Foreign owner changed discovery'; END IF;

    PERFORM set_config('cgai.profile_user_id', '578a72c1-716b-481a-9e1d-165ab7162c00', true);
    IF NOT EXISTS (SELECT FROM public.portfolio_publications WHERE portfolio_id = fixture AND NOT discoverable)
    THEN RAISE EXCEPTION 'Publication did not start as direct-link only'; END IF;
    UPDATE public.portfolio_publications SET discoverable = true WHERE portfolio_id = fixture;
    IF NOT FOUND THEN RAISE EXCEPTION 'Owner could not opt in'; END IF;
END
$verify$;

SET LOCAL ROLE cgai_publication_reader;
DO $verify$
BEGIN
    IF NOT EXISTS (SELECT FROM public.portfolio_publications
        WHERE portfolio_id = '85332e30-f8c6-4fe8-b98b-5f6b37788b13' AND discoverable)
    THEN RAISE EXCEPTION 'Reader cannot see the opted-in edition'; END IF;
END
$verify$;

SET LOCAL ROLE cgai_profile_runtime;
DO $verify$
DECLARE
    fixture constant uuid := '85332e30-f8c6-4fe8-b98b-5f6b37788b13';
BEGIN
    UPDATE public.portfolio_publications SET discoverable = false WHERE portfolio_id = fixture;
    IF NOT EXISTS (SELECT FROM public.portfolio_publications WHERE portfolio_id = fixture AND NOT discoverable)
    THEN RAISE EXCEPTION 'Opt-out removed the direct-link edition'; END IF;
    UPDATE public.portfolio_publications SET discoverable = true WHERE portfolio_id = fixture;
    DELETE FROM public.portfolio_publications WHERE portfolio_id = fixture;
    IF EXISTS (SELECT FROM public.portfolio_publications WHERE portfolio_id = fixture)
    THEN RAISE EXCEPTION 'Withdrawal did not remove discovery'; END IF;
END
$verify$;

ROLLBACK;
