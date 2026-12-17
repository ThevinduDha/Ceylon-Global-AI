CREATE TABLE public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
    full_name text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    -- Accept only canonical input. Keep the original code points and internal spacing.
    CONSTRAINT profiles_full_name_canonical_check CHECK (
        pg_catalog.char_length(full_name) BETWEEN 1 AND 100
        AND full_name COLLATE pg_catalog."C" = pg_catalog.btrim(
            full_name,
            U&'\0009\000A\000B\000C\000D\0020\0085\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000'
        )
    )
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Remove implicit object grants, including table operations outside RLS.
REVOKE ALL PRIVILEGES ON TABLE public.profiles
    FROM PUBLIC, anon, authenticated, service_role, authenticator;
