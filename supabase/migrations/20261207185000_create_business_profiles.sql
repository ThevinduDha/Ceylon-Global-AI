-- Business data follows the existing profile transaction identity.
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

CREATE TABLE public.business_profiles (
    id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
    owner_profile_id uuid NOT NULL UNIQUE REFERENCES public.profiles (id) ON DELETE CASCADE,
    name text COLLATE pg_catalog."C" NOT NULL,
    business_type text COLLATE pg_catalog."C" NOT NULL,
    district_code text COLLATE pg_catalog."C" NOT NULL,
    business_stage text COLLATE pg_catalog."C" NOT NULL,
    primary_craft text COLLATE pg_catalog."C" NOT NULL,
    sales_channels text[] COLLATE pg_catalog."C" NOT NULL DEFAULT '{}',
    market_experience text COLLATE pg_catalog."C",
    objectives text[] COLLATE pg_catalog."C" NOT NULL DEFAULT '{}',
    onboarding_completed_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
    created_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.statement_timestamp(),
    revision integer NOT NULL DEFAULT 1,
    CONSTRAINT business_name_canonical CHECK (
        pg_catalog.char_length(name) BETWEEN 1 AND 100
        AND name = pg_catalog.btrim(
            name,
            U&'\0009\000A\000B\000C\000D\0020\0085\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000'
        )
    ),
    CONSTRAINT business_type_valid CHECK (
        business_type IN ('individual_maker', 'artisan_group', 'small_business')
    ),
    CONSTRAINT business_district_valid CHECK (
        district_code IN (
            'colombo', 'gampaha', 'kalutara',
            'kandy', 'matale', 'nuwara_eliya',
            'galle', 'matara', 'hambantota',
            'jaffna', 'kilinochchi', 'mannar', 'vavuniya', 'mullaitivu',
            'batticaloa', 'ampara', 'trincomalee',
            'kurunegala', 'puttalam', 'anuradhapura', 'polonnaruwa',
            'badulla', 'moneragala', 'ratnapura', 'kegalle'
        )
    ),
    CONSTRAINT business_stage_valid CHECK (business_stage IN ('starting', 'selling', 'growing')),
    CONSTRAINT business_craft_valid CHECK (primary_craft IN ('batik', 'handmade_textiles', 'other_craft')),
    CONSTRAINT business_sales_channels_valid CHECK (CASE
        WHEN pg_catalog.cardinality(sales_channels) = 0 THEN true
        WHEN pg_catalog.array_ndims(sales_channels) = 1 AND pg_catalog.array_lower(sales_channels, 1) = 1
        THEN pg_catalog.cardinality(sales_channels) <= 5
             AND pg_catalog.array_position(sales_channels, NULL) IS NULL
             AND sales_channels <@ ARRAY[
                 'direct_in_person', 'markets_fairs', 'retail_wholesale',
                 'social_messaging', 'online_store_marketplace'
             ]::text[]
        ELSE false
    END),
    CONSTRAINT business_market_experience_valid CHECK (
        market_experience IN ('none', 'local_only', 'international_only', 'both')
    ),
    CONSTRAINT business_objectives_valid CHECK (CASE
        WHEN pg_catalog.cardinality(objectives) = 0 THEN true
        WHEN pg_catalog.array_ndims(objectives) = 1 AND pg_catalog.array_lower(objectives, 1) = 1
        THEN pg_catalog.cardinality(objectives) <= 3
             AND pg_catalog.array_position(objectives, NULL) IS NULL
             AND objectives <@ ARRAY[
                 'build_portfolio', 'grow_local_sales', 'find_export_markets',
                 'understand_export_requirements', 'improve_pricing', 'improve_product_offer'
             ]::text[]
        ELSE false
    END),
    CONSTRAINT business_timestamps_valid CHECK (
        onboarding_completed_at = created_at AND updated_at >= created_at
    ),
    CONSTRAINT business_revision_positive CHECK (revision > 0)
);

ALTER TABLE public.business_profiles ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE public.business_profiles
    FROM PUBLIC, anon, authenticated, service_role, authenticator;

CREATE FUNCTION public.advance_business_profile_revision()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, pg_temp
AS $revision$
BEGIN
    NEW.revision := OLD.revision + 1;
    NEW.updated_at := GREATEST(OLD.updated_at, pg_catalog.clock_timestamp());
    RETURN NEW;
END;
$revision$;

REVOKE ALL PRIVILEGES ON FUNCTION public.advance_business_profile_revision()
    FROM PUBLIC, anon, authenticated, service_role, authenticator;

CREATE TRIGGER business_profiles_revision
    BEFORE UPDATE ON public.business_profiles
    FOR EACH ROW
    WHEN (
        ROW(OLD.name, OLD.business_type, OLD.district_code, OLD.business_stage,
            OLD.primary_craft, OLD.sales_channels, OLD.market_experience, OLD.objectives)
        IS DISTINCT FROM
        ROW(NEW.name, NEW.business_type, NEW.district_code, NEW.business_stage,
            NEW.primary_craft, NEW.sales_channels, NEW.market_experience, NEW.objectives)
    )
    EXECUTE FUNCTION public.advance_business_profile_revision();

CREATE POLICY business_profiles_runtime_select_own ON public.business_profiles
    FOR SELECT TO cgai_profile_runtime
    USING (owner_profile_id = CASE
    WHEN pg_catalog.current_setting('cgai.profile_user_id', true)
             COLLATE pg_catalog."C"
             ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         AND pg_catalog.current_setting('cgai.profile_user_id', true)
             COLLATE pg_catalog."C" <> '00000000-0000-0000-0000-000000000000'
    THEN pg_catalog.current_setting('cgai.profile_user_id', true)::pg_catalog.uuid
    ELSE NULL::pg_catalog.uuid
END);

CREATE POLICY business_profiles_runtime_insert_own ON public.business_profiles
    FOR INSERT TO cgai_profile_runtime
    WITH CHECK (owner_profile_id = CASE
    WHEN pg_catalog.current_setting('cgai.profile_user_id', true)
             COLLATE pg_catalog."C"
             ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         AND pg_catalog.current_setting('cgai.profile_user_id', true)
             COLLATE pg_catalog."C" <> '00000000-0000-0000-0000-000000000000'
    THEN pg_catalog.current_setting('cgai.profile_user_id', true)::pg_catalog.uuid
    ELSE NULL::pg_catalog.uuid
END);

CREATE POLICY business_profiles_runtime_update_own ON public.business_profiles
    FOR UPDATE TO cgai_profile_runtime
    USING (owner_profile_id = CASE
    WHEN pg_catalog.current_setting('cgai.profile_user_id', true)
             COLLATE pg_catalog."C"
             ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         AND pg_catalog.current_setting('cgai.profile_user_id', true)
             COLLATE pg_catalog."C" <> '00000000-0000-0000-0000-000000000000'
    THEN pg_catalog.current_setting('cgai.profile_user_id', true)::pg_catalog.uuid
    ELSE NULL::pg_catalog.uuid
END)
    WITH CHECK (owner_profile_id = CASE
    WHEN pg_catalog.current_setting('cgai.profile_user_id', true)
             COLLATE pg_catalog."C"
             ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         AND pg_catalog.current_setting('cgai.profile_user_id', true)
             COLLATE pg_catalog."C" <> '00000000-0000-0000-0000-000000000000'
    THEN pg_catalog.current_setting('cgai.profile_user_id', true)::pg_catalog.uuid
    ELSE NULL::pg_catalog.uuid
END);

GRANT SELECT (
    id, owner_profile_id, name, business_type, district_code, business_stage, primary_craft,
    sales_channels, market_experience, objectives, onboarding_completed_at, created_at, updated_at, revision
) ON public.business_profiles TO cgai_profile_runtime;

GRANT INSERT (
    owner_profile_id, name, business_type, district_code, business_stage, primary_craft,
    sales_channels, market_experience, objectives
) ON public.business_profiles TO cgai_profile_runtime;

GRANT UPDATE (
    name, business_type, district_code, business_stage, primary_craft,
    sales_channels, market_experience, objectives
) ON public.business_profiles TO cgai_profile_runtime;
