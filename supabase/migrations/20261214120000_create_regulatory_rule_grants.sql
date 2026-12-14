SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

CREATE ROLE cgai_regulatory_reader NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
    NOREPLICATION NOBYPASSRLS;
CREATE ROLE cgai_regulatory_grant_admin NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
    NOREPLICATION NOBYPASSRLS;

CREATE SCHEMA regulatory_evidence;
REVOKE ALL ON SCHEMA regulatory_evidence FROM PUBLIC, anon, authenticated, service_role, authenticator;

CREATE TABLE regulatory_evidence.rule_grants (
    grant_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    grant_revision evidence.identifier NOT NULL,
    rule_id text NOT NULL CHECK (rule_id ~ '^[a-z][a-z0-9_]{0,63}$'),
    rule_version evidence.identifier NOT NULL,
    rule_definition_sha256 evidence.sha256 NOT NULL,
    review_reference evidence.identifier NOT NULL,
    approval_reference evidence.identifier NOT NULL,
    version_id uuid NOT NULL REFERENCES evidence.knowledge_document_versions (id),
    locator text NOT NULL CHECK (locator ~ '^(Article [1-9][0-9]*[a-z]?|ANNEX( [IVXLCDM]+)?)$' AND length(locator) <= 80),
    source_permission_revision evidence.identifier NOT NULL,
    parent_group_sha256 evidence.sha256 NOT NULL,
    reference_url evidence.web_url,
    permissions text[] NOT NULL CHECK (
        array_ndims(permissions) = 1 AND array_position(permissions, NULL) IS NULL
        AND permissions @> ARRAY['assessment', 'derived_findings', 'requirement_metadata']
        AND permissions <@ ARRAY[
            'assessment', 'derived_findings', 'requirement_metadata', 'citation_metadata',
            'locator', 'reference_url', 'official_id', 'rule_version', 'applicable_from',
            'supporting_sources', 'evidence_keys'
        ]
        AND cardinality(permissions) BETWEEN 3 AND 11
        AND (
            NOT permissions && ARRAY['locator', 'reference_url', 'official_id', 'supporting_sources']
            OR permissions @> ARRAY['citation_metadata']
        )
        AND (NOT permissions @> ARRAY['reference_url'] OR reference_url IS NOT NULL)
    ),
    approved_at evidence.utc_time NOT NULL,
    valid_from evidence.utc_time NOT NULL,
    valid_until evidence.utc_time NOT NULL,
    revoked_at evidence.utc_time,
    CHECK (approved_at <= valid_from AND valid_from < valid_until),
    CHECK (review_reference <> approval_reference),
    CHECK (revoked_at IS NULL OR revoked_at >= approved_at),
    UNIQUE (rule_id, rule_version, version_id, locator, grant_revision)
);

CREATE UNIQUE INDEX regulatory_one_unrevoked_grant
    ON regulatory_evidence.rule_grants (rule_id, rule_version, version_id, locator)
    WHERE revoked_at IS NULL;

ALTER TABLE regulatory_evidence.rule_grants ENABLE ROW LEVEL SECURITY;
CREATE POLICY regulatory_admin_read ON regulatory_evidence.rule_grants
    FOR SELECT TO cgai_regulatory_grant_admin USING (true);
CREATE POLICY regulatory_admin_add ON regulatory_evidence.rule_grants
    FOR INSERT TO cgai_regulatory_grant_admin WITH CHECK (revoked_at IS NULL);
CREATE POLICY regulatory_admin_revoke ON regulatory_evidence.rule_grants
    FOR UPDATE TO cgai_regulatory_grant_admin
    USING (revoked_at IS NULL)
    WITH CHECK (revoked_at IS NOT NULL AND revoked_at <= statement_timestamp());

CREATE VIEW regulatory_evidence.current_rule_grants WITH (security_barrier = true) AS
SELECT g.grant_id, g.grant_revision::text, g.rule_id, g.rule_version::text,
    g.review_reference::text, g.approval_reference::text, g.rule_definition_sha256::text,
    s.code::text AS source_key, d.official_id::text, v.edition::text, g.version_id,
    g.locator, g.source_permission_revision::text, g.parent_group_sha256::text,
    g.reference_url::text, g.permissions, g.valid_from, g.valid_until
FROM regulatory_evidence.rule_grants AS g
JOIN evidence.knowledge_document_versions AS v ON v.id = g.version_id
JOIN evidence.knowledge_documents AS d ON d.id = v.document_id
JOIN evidence.data_sources AS s ON s.id = v.source_id
WHERE g.revoked_at IS NULL AND g.valid_from <= statement_timestamp()
    AND g.valid_until > statement_timestamp()
    AND NOT v.is_synthetic AND d.jurisdiction = 'EU' AND d.language = 'en'
    AND v.status = 'active' AND v.extraction_status = 'ready' AND v.permission_status = 'permitted'
    AND s.kind = 'knowledge' AND s.active AND s.authorization_status = 'verified'
    AND s.can_collect AND s.can_retain
    AND (s.permission_expires_at IS NULL OR s.permission_expires_at > statement_timestamp())
    AND g.source_permission_revision = v.permission_revision
    AND v.permission_revision = s.permission_revision
    AND g.parent_group_sha256 = (
        SELECT encode(sha256(convert_to(string_agg(
            c.id::text || ':' || c.content_sha256, E'\n' ORDER BY c.id
        ), 'UTF8')), 'hex')
        FROM evidence.knowledge_chunks AS c
        WHERE c.version_id = v.id AND split_part(c.section, ' · ', 1) = g.locator
    );

REVOKE ALL ON ALL TABLES IN SCHEMA regulatory_evidence
    FROM PUBLIC, anon, authenticated, service_role, authenticator;
GRANT USAGE ON SCHEMA regulatory_evidence TO cgai_regulatory_reader, cgai_regulatory_grant_admin;
GRANT SELECT ON regulatory_evidence.current_rule_grants TO cgai_regulatory_reader;
GRANT SELECT, INSERT, UPDATE (revoked_at) ON regulatory_evidence.rule_grants TO cgai_regulatory_grant_admin;
-- Provision cgai_regulatory_login separately as an inheriting member of the reader only.
