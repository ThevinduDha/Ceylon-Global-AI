\set ON_ERROR_STOP on
BEGIN;

DO $verify$
DECLARE
    principal name;
BEGIN
    FOREACH principal IN ARRAY ARRAY['anon','authenticated','authenticator','service_role',
        'cgai_publication_login','cgai_evidence_writer','cgai_evidence_reader']::name[] LOOP
        IF has_schema_privilege(principal, 'product_ai', 'USAGE')
            OR has_any_column_privilege(principal, 'product_ai.analyses', 'SELECT,INSERT,UPDATE,REFERENCES')
            OR has_table_privilege(principal, 'product_ai.analyses', 'DELETE,TRUNCATE,TRIGGER') THEN
            RAISE EXCEPTION 'Unexpected product AI access for %', principal;
        END IF;
    END LOOP;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'product_ai.analyses'::regclass)
        OR (SELECT count(*) FROM pg_policy WHERE polrelid = 'product_ai.analyses'::regclass
            AND polroles = ARRAY['cgai_profile_runtime'::regrole::oid]
            AND polqual IS NOT NULL AND polwithcheck IS NOT NULL) <> 1
        OR NOT has_table_privilege('cgai_profile_login', 'product_ai.analyses', 'SELECT')
        OR NOT has_column_privilege('cgai_profile_login', 'product_ai.analyses', 'state', 'UPDATE')
        OR has_column_privilege('cgai_profile_login', 'product_ai.analyses', 'image_sha256', 'UPDATE')
        OR has_table_privilege('cgai_profile_login', 'product_ai.analyses', 'DELETE,TRUNCATE,TRIGGER')
        OR has_schema_privilege('cgai_profile_login', 'evidence', 'USAGE')
        OR pg_has_role('cgai_profile_login', 'cgai_profile_runtime', 'SET') THEN
        RAISE EXCEPTION 'Unexpected product AI runtime envelope';
    END IF;
END $verify$;

INSERT INTO auth.users (id) VALUES ('82000000-0000-4000-8000-000000000001'), ('82000000-0000-4000-8000-000000000002');
INSERT INTO public.profiles (id, full_name) VALUES
    ('82000000-0000-4000-8000-000000000001', 'Step 8.2 fictional owner A'),
    ('82000000-0000-4000-8000-000000000002', 'Step 8.2 fictional owner B');
INSERT INTO public.business_profiles (id, owner_profile_id, name, business_type, district_code, business_stage, primary_craft) VALUES
    ('82000000-0000-4000-8000-000000000011','82000000-0000-4000-8000-000000000001','Fictional business A','individual_maker','colombo','starting','batik'),
    ('82000000-0000-4000-8000-000000000012','82000000-0000-4000-8000-000000000002','Fictional business B','individual_maker','colombo','starting','batik');
INSERT INTO public.products (id,business_id,create_key,create_fingerprint,name,category,craft_type,materials,colours,production_cost,currency) VALUES
    ('82000000-0000-4000-8000-000000000021','82000000-0000-4000-8000-000000000011',gen_random_uuid(),decode(repeat('a1',32),'hex'),'Fictional product A','apparel','batik','{}','{}',123,'LKR'),
    ('82000000-0000-4000-8000-000000000022','82000000-0000-4000-8000-000000000012',gen_random_uuid(),decode(repeat('a2',32),'hex'),'Fictional product B','apparel','batik','{}','{}',456,'LKR'),
    ('82000000-0000-4000-8000-000000000023','82000000-0000-4000-8000-000000000011',gen_random_uuid(),decode(repeat('a3',32),'hex'),'Fictional other product A','apparel','batik','{}','{}',789,'LKR');
INSERT INTO public.product_images (id,business_id,product_id,upload_key,request_fingerprint,reservation_revision,width,height,byte_size,state,position) VALUES
    ('82000000-0000-4000-8000-000000000031','82000000-0000-4000-8000-000000000011','82000000-0000-4000-8000-000000000021',gen_random_uuid(),decode(repeat('b1',32),'hex'),1,400,400,300,'ready',0),
    ('82000000-0000-4000-8000-000000000032','82000000-0000-4000-8000-000000000012','82000000-0000-4000-8000-000000000022',gen_random_uuid(),decode(repeat('b2',32),'hex'),1,400,400,300,'ready',0),
    ('82000000-0000-4000-8000-000000000033','82000000-0000-4000-8000-000000000011','82000000-0000-4000-8000-000000000023',gen_random_uuid(),decode(repeat('b3',32),'hex'),1,400,400,300,'ready',0);

SET LOCAL ROLE cgai_profile_runtime;
SELECT set_config('cgai.profile_user_id','82000000-0000-4000-8000-000000000001',true) AS actor \gset

INSERT INTO product_ai.analyses (business_id,product_id,image_id,base_revision,image_sha256,request_key,request_fingerprint,
    locale,processing_notice_version,external_processing_accepted,model) VALUES (
    '82000000-0000-4000-8000-000000000011','82000000-0000-4000-8000-000000000021','82000000-0000-4000-8000-000000000031',1,
    decode(repeat('c1',32),'hex'),'82000000-0000-4000-8000-000000000041',decode(repeat('c2',32),'hex'),'en','fixture-v1',false,
    '{"provider":"fictional","model_id":"fixture","model_revision":"v1","prompt_version":"v1","schema_version":"v1","preprocessing_version":"v1"}');

DO $verify$
BEGIN
    IF (SELECT count(*) FROM product_ai.analyses) <> 1 THEN
        RAISE EXCEPTION 'The owner cannot read the analysis';
    END IF;
    BEGIN
        UPDATE product_ai.analyses SET review_decisions = '{"colours":{"action":"reject"}}', review_revision = 1;
        RAISE EXCEPTION 'Running analysis accepted review';
    EXCEPTION WHEN check_violation THEN NULL; END;
    BEGIN
        INSERT INTO product_ai.analyses (business_id,product_id,image_id,base_revision,image_sha256,request_key,request_fingerprint,
            locale,processing_notice_version,external_processing_accepted,model)
        SELECT business_id,product_id,image_id,base_revision,image_sha256,gen_random_uuid(),request_fingerprint,
            locale,processing_notice_version,external_processing_accepted,model FROM product_ai.analyses;
        RAISE EXCEPTION 'Duplicate running claim was accepted';
    EXCEPTION WHEN unique_violation THEN NULL; END;
END $verify$;

UPDATE product_ai.analyses SET state = 'succeeded', completed_at = clock_timestamp(), suggestions = '{}';
UPDATE product_ai.analyses SET review_decisions = '{"colours":{"action":"reject"}}', review_revision = 1;

DO $verify$
DECLARE
    alternate uuid;
BEGIN
    FOREACH alternate IN ARRAY ARRAY['82000000-0000-4000-8000-000000000032','82000000-0000-4000-8000-000000000033']::uuid[] LOOP
        BEGIN
            INSERT INTO product_ai.analyses (business_id,product_id,image_id,base_revision,image_sha256,request_key,request_fingerprint,
                locale,processing_notice_version,external_processing_accepted,model)
            SELECT business_id,product_id,alternate,base_revision,image_sha256,gen_random_uuid(),request_fingerprint,
                locale,processing_notice_version,external_processing_accepted,model FROM product_ai.analyses;
            RAISE EXCEPTION 'Invalid image association was accepted';
        EXCEPTION WHEN foreign_key_violation THEN NULL; END;
    END LOOP;
    BEGIN
        INSERT INTO product_ai.analyses (business_id,product_id,image_id,base_revision,image_sha256,request_key,request_fingerprint,
            locale,processing_notice_version,external_processing_accepted,model)
        SELECT business_id,product_id,image_id,base_revision + 1,image_sha256,gen_random_uuid(),request_fingerprint,
            locale,processing_notice_version,external_processing_accepted,model FROM product_ai.analyses;
        RAISE EXCEPTION 'Wrong product revision was accepted';
    EXCEPTION WHEN check_violation THEN NULL; END;
    BEGIN
        UPDATE public.products SET category='accessory', revision=2 WHERE id='82000000-0000-4000-8000-000000000021';
        UPDATE product_ai.analyses SET confirmed_at=clock_timestamp(), confirmed_revision=1,
            confirmed_values='{}', confirm_key=gen_random_uuid(), confirm_fingerprint=decode(repeat('c3',32),'hex');
        RAISE EXCEPTION 'Confirmation with a stale revision was accepted';
    EXCEPTION WHEN check_violation THEN NULL; END;
    IF NOT EXISTS (SELECT FROM public.products WHERE id='82000000-0000-4000-8000-000000000021'
                   AND revision=1 AND category='apparel' AND production_cost=123) THEN
        RAISE EXCEPTION 'Failed confirmation did not roll back product changes';
    END IF;
END $verify$;

UPDATE public.products SET category='accessory', revision=2 WHERE id='82000000-0000-4000-8000-000000000021';
UPDATE product_ai.analyses SET confirmed_at=clock_timestamp(), confirmed_revision=2,
    confirmed_values='{}', confirm_key=gen_random_uuid(), confirm_fingerprint=decode(repeat('c3',32),'hex');

DO $verify$
BEGIN
    IF NOT EXISTS (SELECT FROM product_ai.analyses WHERE confirmed_revision=2) THEN
        RAISE EXCEPTION 'Expected confirmed owner row';
    END IF;
    BEGIN
        UPDATE product_ai.analyses SET review_revision=2;
        RAISE EXCEPTION 'Confirmed analysis remained mutable';
    EXCEPTION WHEN check_violation THEN NULL; END;
END $verify$;

SELECT set_config('cgai.profile_user_id','82000000-0000-4000-8000-000000000002',true) AS actor \gset
DO $verify$
BEGIN
    IF EXISTS (SELECT FROM product_ai.analyses) THEN
        RAISE EXCEPTION 'Another owner reached the analysis';
    END IF;
    UPDATE product_ai.analyses SET review_revision=2;
    IF FOUND THEN RAISE EXCEPTION 'Another owner updated the analysis'; END IF;
    BEGIN
        INSERT INTO product_ai.analyses (business_id,product_id,image_id,base_revision,image_sha256,request_key,request_fingerprint,
            locale,processing_notice_version,external_processing_accepted,model)
        VALUES ('82000000-0000-4000-8000-000000000011','82000000-0000-4000-8000-000000000021','82000000-0000-4000-8000-000000000031',2,
            decode(repeat('c1',32),'hex'),gen_random_uuid(),decode(repeat('c2',32),'hex'),'en','fixture-v1',false,
            '{"provider":"fictional","model_id":"fixture","model_revision":"v1","prompt_version":"v1","schema_version":"v1","preprocessing_version":"v1"}');
        RAISE EXCEPTION 'Another owner inserted into the business';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $verify$;

RESET ROLE;
ROLLBACK;
\echo Verified product AI effective privileges, ownership, associations, lifecycle and rollback.
