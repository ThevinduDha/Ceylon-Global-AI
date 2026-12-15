BEGIN;

CREATE TABLE public.consultation_history (
    id uuid PRIMARY KEY,
    owner_profile_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
    save_id uuid NOT NULL,
    language text NOT NULL CHECK (language IN ('en', 'si', 'ta')),
    status text NOT NULL CHECK (status IN ('answered', 'clarification_required', 'insufficient_evidence', 'out_of_scope')),
    created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
    expires_at timestamptz NOT NULL DEFAULT (statement_timestamp() + interval '720 hours'),
    display jsonb NOT NULL,
    evidence_version_id uuid,
    evidence_chunk_id uuid,
    evidence_edition text,
    evidence_digest text,
    evidence_permission_revision text,
    history_grant text,
    UNIQUE (owner_profile_id, save_id),
    CHECK (expires_at = created_at + interval '720 hours'),
    CHECK (jsonb_typeof(display) = 'object' AND octet_length(display::text) <= 1024),
    CHECK (
        (status = 'answered'
            AND evidence_version_id IS NOT NULL
            AND evidence_chunk_id IS NOT NULL
            AND evidence_edition IS NOT NULL
            AND evidence_digest IS NOT NULL AND evidence_digest ~ '^[0-9a-f]{64}$'
            AND evidence_permission_revision IS NOT NULL
            AND history_grant IS NOT NULL
            AND display ?& ARRAY['variant', 'claim_digest']
            AND display - ARRAY['variant', 'claim_digest'] = '{}'::jsonb)
        OR (status <> 'answered'
            AND evidence_version_id IS NULL
            AND evidence_chunk_id IS NULL
            AND evidence_edition IS NULL
            AND evidence_digest IS NULL
            AND evidence_permission_revision IS NULL
            AND history_grant IS NULL
            AND display ?& ARRAY['target_jurisdiction', 'retrieval', 'limitations', 'clarification']
            AND display - ARRAY['target_jurisdiction', 'retrieval', 'limitations', 'clarification'] = '{}'::jsonb)
    )
);

CREATE INDEX consultation_history_owner_date_idx
    ON public.consultation_history (owner_profile_id, created_at DESC, id DESC);
CREATE INDEX consultation_history_expiry_idx ON public.consultation_history (expires_at);

ALTER TABLE public.consultation_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.consultation_history FROM PUBLIC, anon, authenticated, service_role, authenticator;
CREATE POLICY consultation_history_owned
    ON public.consultation_history TO cgai_profile_runtime
    USING (owner_profile_id::text = current_setting('cgai.profile_user_id', true))
    WITH CHECK (owner_profile_id::text = current_setting('cgai.profile_user_id', true));

GRANT SELECT, DELETE ON public.consultation_history TO cgai_profile_runtime;
GRANT INSERT (id, owner_profile_id, save_id, language, status, display, evidence_version_id,
    evidence_chunk_id, evidence_edition, evidence_digest, evidence_permission_revision, history_grant)
    ON public.consultation_history TO cgai_profile_runtime;

COMMIT;
