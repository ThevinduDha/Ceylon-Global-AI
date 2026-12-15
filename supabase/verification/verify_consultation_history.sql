BEGIN;

DO $verify$
DECLARE
    role_name text;
BEGIN
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.consultation_history'::regclass) THEN
        RAISE EXCEPTION 'Consultation history RLS is missing';
    END IF;
    FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role','authenticator','cgai_publication_reader'] LOOP
        IF has_any_column_privilege(role_name, 'public.consultation_history', 'SELECT,INSERT,UPDATE,REFERENCES')
            OR has_table_privilege(role_name, 'public.consultation_history', 'DELETE,TRUNCATE,TRIGGER') THEN
            RAISE EXCEPTION 'Unexpected history grants for %', role_name;
        END IF;
    END LOOP;
    IF has_column_privilege('cgai_profile_runtime', 'public.consultation_history', 'expires_at', 'INSERT')
        OR has_any_column_privilege('cgai_profile_runtime', 'public.consultation_history', 'UPDATE')
        OR NOT has_table_privilege('cgai_profile_runtime', 'public.consultation_history', 'DELETE') THEN
        RAISE EXCEPTION 'Unexpected history runtime grants';
    END IF;
END
$verify$;

INSERT INTO auth.users (id)
VALUES ('31ea6860-68d2-468b-b149-584fde5ccb5b'), ('a972e658-8900-4d36-912c-efa2cb844a95');
INSERT INTO public.profiles (id, full_name)
VALUES ('31ea6860-68d2-468b-b149-584fde5ccb5b', 'History fixture A'),
       ('a972e658-8900-4d36-912c-efa2cb844a95', 'History fixture B');

SET LOCAL ROLE cgai_profile_runtime;
DO $verify$
DECLARE
    owner_a constant uuid := '31ea6860-68d2-468b-b149-584fde5ccb5b';
    owner_b constant uuid := 'a972e658-8900-4d36-912c-efa2cb844a95';
    history_id constant uuid := 'a40d18c1-c234-4f03-b688-80b65554a11a';
    save_key constant uuid := '25b117bc-3261-4f40-8105-74680a1ad370';
    display constant jsonb := '{"target_jurisdiction":"EU","retrieval":{"mode":"none","policy_version":"export-retrieval-v2"},"limitations":[],"clarification":[]}';
BEGIN
    PERFORM set_config('cgai.profile_user_id', owner_a::text, true);
    INSERT INTO public.consultation_history (id, owner_profile_id, save_id, language, status, display)
    VALUES (history_id, owner_a, save_key, 'si', 'insufficient_evidence', display);
    INSERT INTO public.consultation_history (id, owner_profile_id, save_id, language, status, display)
    VALUES (gen_random_uuid(), owner_a, save_key, 'si', 'insufficient_evidence', display)
    ON CONFLICT (owner_profile_id, save_id) DO NOTHING;
    IF FOUND OR NOT EXISTS (
        SELECT FROM public.consultation_history h
        WHERE h.id = history_id AND h.language = 'si' AND h.expires_at - h.created_at = interval '720 hours'
    ) THEN
        RAISE EXCEPTION 'History save, locale, retention or deduplication failed';
    END IF;
    BEGIN
        INSERT INTO public.consultation_history (id, owner_profile_id, save_id, language, status, display)
        VALUES (gen_random_uuid(), owner_b, gen_random_uuid(), 'en', 'insufficient_evidence', display);
        RAISE EXCEPTION 'Cross-owner INSERT succeeded';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
    PERFORM set_config('cgai.profile_user_id', owner_b::text, true);
    IF EXISTS (SELECT FROM public.consultation_history WHERE id = history_id) THEN
        RAISE EXCEPTION 'Cross-owner SELECT succeeded';
    END IF;
    DELETE FROM public.consultation_history WHERE id = history_id;
    IF FOUND THEN
        RAISE EXCEPTION 'Cross-owner DELETE succeeded';
    END IF;
    PERFORM set_config('cgai.profile_user_id', '', true);
    IF EXISTS (SELECT FROM public.consultation_history) THEN
        RAISE EXCEPTION 'History leaked without a bound identity';
    END IF;
    PERFORM set_config('cgai.profile_user_id', owner_a::text, true);
    DELETE FROM public.consultation_history WHERE id = history_id;
    IF NOT FOUND OR EXISTS (SELECT FROM public.consultation_history WHERE id = history_id) THEN
        RAISE EXCEPTION 'Owner DELETE failed';
    END IF;
END
$verify$;

ROLLBACK;
