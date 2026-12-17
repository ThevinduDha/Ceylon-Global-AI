-- Step 7.6 proposal. This migration grants no source or document embedding rights.
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
        WHERE e.extname = 'vector' AND n.nspname = 'extensions'
    ) THEN
        RAISE EXCEPTION 'pgvector must be in the extensions schema';
    END IF;
END $$;

CREATE TABLE evidence.knowledge_embedding_permissions (
    version_id uuid NOT NULL REFERENCES evidence.knowledge_document_versions,
    revision evidence.identifier NOT NULL,
    source_revision evidence.identifier NOT NULL,
    document_sha256 evidence.sha256 NOT NULL,
    chunks_sha256 evidence.sha256 NOT NULL,
    edition_url evidence.web_url NOT NULL,
    policy_url evidence.web_url NOT NULL,
    license_url evidence.web_url NOT NULL,
    attribution evidence.label NOT NULL,
    retention_rule evidence.label NOT NULL,
    approved_at evidence.utc_time NOT NULL,
    expires_at evidence.utc_time,
    revoked_at evidence.utc_time,
    PRIMARY KEY (version_id, revision),
    CHECK (expires_at IS NULL OR expires_at > approved_at),
    CHECK (revoked_at IS NULL OR revoked_at >= approved_at)
);

CREATE TABLE evidence.knowledge_embedding_models (
    model_id evidence.identifier NOT NULL,
    model_revision text NOT NULL CHECK (model_revision ~ '^[0-9a-f]{40}$'),
    input_version evidence.identifier NOT NULL,
    dimension integer NOT NULL CHECK (dimension BETWEEN 1 AND 2048),
    max_tokens integer NOT NULL CHECK (max_tokens BETWEEN 1 AND 8192),
    license evidence.label NOT NULL,
    pooling text NOT NULL CHECK (pooling = 'attention-mask-mean'),
    normalization text NOT NULL CHECK (normalization = 'l2'),
    query_prefix text NOT NULL CHECK (length(query_prefix) <= 32),
    passage_prefix text NOT NULL CHECK (length(passage_prefix) <= 32),
    PRIMARY KEY (model_id, model_revision, input_version),
    UNIQUE (model_id, model_revision, input_version, dimension)
);

ALTER TABLE evidence.knowledge_chunks ADD UNIQUE (version_id, id);

CREATE TABLE evidence.knowledge_embeddings (
    version_id uuid NOT NULL,
    chunk_id uuid NOT NULL,
    permission_revision evidence.identifier NOT NULL,
    model_id evidence.identifier NOT NULL,
    model_revision text NOT NULL,
    input_version evidence.identifier NOT NULL,
    dimension integer NOT NULL,
    segment integer NOT NULL CHECK (segment >= 0),
    start_char integer NOT NULL CHECK (start_char >= 0),
    end_char integer NOT NULL CHECK (end_char > start_char),
    input_sha256 evidence.sha256 NOT NULL,
    chunk_sha256 evidence.sha256 NOT NULL,
    embedding extensions.vector NOT NULL,
    generated_at evidence.utc_time NOT NULL,
    artifact_sha256 evidence.sha256 NOT NULL,
    generation_id uuid NOT NULL,
    runtime evidence.json_object NOT NULL,
    PRIMARY KEY (model_id, model_revision, input_version, chunk_id, permission_revision, segment),
    FOREIGN KEY (version_id, chunk_id) REFERENCES evidence.knowledge_chunks (version_id, id),
    FOREIGN KEY (version_id, permission_revision) REFERENCES evidence.knowledge_embedding_permissions (version_id, revision),
    FOREIGN KEY (model_id, model_revision, input_version, dimension)
        REFERENCES evidence.knowledge_embedding_models (model_id, model_revision, input_version, dimension),
    CHECK (extensions.vector_dims(embedding) = dimension),
    CHECK (abs(extensions.vector_norm(embedding) - 1) <= 0.0001)
);
CREATE INDEX knowledge_embeddings_version_chunk_idx ON evidence.knowledge_embeddings (version_id, chunk_id);

-- One current authorization per edition. A new review revokes the old grant before insertion.
CREATE UNIQUE INDEX knowledge_embedding_one_unrevoked_idx
    ON evidence.knowledge_embedding_permissions (version_id) WHERE revoked_at IS NULL;

CREATE VIEW evidence.embedding_eligible_chunks WITH (security_barrier = true) AS
SELECT k.*, d.official_id, p.edition_url, c.content_sha256 AS chunk_sha256,
    v.content_sha256 AS document_sha256, p.chunks_sha256,
    v.status AS document_status, v.permission_status AS document_permission_status,
    p.revision AS embedding_permission_revision, p.attribution AS embedding_attribution,
    p.license_url
FROM evidence.current_knowledge_evidence k
JOIN evidence.knowledge_chunks c ON c.id = k.chunk_id
JOIN evidence.knowledge_document_versions v ON v.id = k.version_id
JOIN evidence.knowledge_documents d ON d.id = k.document_id
JOIN evidence.data_sources s ON s.id = d.source_id
JOIN evidence.knowledge_embedding_permissions p ON p.version_id = v.id
WHERE s.can_embed
    AND p.source_revision = s.permission_revision
    AND p.policy_url = s.authorization_reference
    AND p.document_sha256 = v.content_sha256
    AND p.revoked_at IS NULL
    AND p.approved_at <= statement_timestamp()
    AND (p.expires_at IS NULL OR p.expires_at > statement_timestamp())
    AND p.chunks_sha256 = (
        SELECT encode(sha256(convert_to(string_agg(
            member.id::text || ':' || member.content_sha256, E'\n' ORDER BY member.id
        ), 'UTF8')), 'hex')
        FROM evidence.knowledge_chunks member WHERE member.version_id = v.id
    );

CREATE FUNCTION evidence.check_knowledge_embedding()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM evidence.embedding_eligible_chunks k
        WHERE k.chunk_id = NEW.chunk_id AND k.version_id = NEW.version_id
            AND k.chunk_sha256 = NEW.chunk_sha256
            AND k.embedding_permission_revision = NEW.permission_revision
            AND NEW.end_char <= char_length(k.text_content)
    ) THEN
        RAISE EXCEPTION 'Knowledge chunk is not eligible for this embedding'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER check_knowledge_embedding BEFORE INSERT ON evidence.knowledge_embeddings
    FOR EACH ROW EXECUTE FUNCTION evidence.check_knowledge_embedding();

ALTER TABLE evidence.knowledge_embeddings ENABLE ROW LEVEL SECURITY;
CREATE POLICY embedding_writer_current_scope ON evidence.knowledge_embeddings
    FOR ALL TO cgai_evidence_writer USING (
        EXISTS (
            SELECT 1 FROM evidence.embedding_eligible_chunks k
            WHERE k.chunk_id = knowledge_embeddings.chunk_id
                AND k.version_id = knowledge_embeddings.version_id
                AND k.embedding_permission_revision = knowledge_embeddings.permission_revision
        )
    );

CREATE FUNCTION evidence.search_knowledge(
    requested_model text, requested_revision text, requested_input text,
    query_values text, top_k integer, allowed_jurisdiction text DEFAULT NULL
)
RETURNS TABLE (
    chunk_id uuid, version_id uuid, document_id uuid, edition text, title text,
    passage text, section text, page_number integer, source_url text,
    language text, jurisdiction text, issuing_authority text, attribution text,
    license_url text, permission_revision text, model_revision text,
    input_version text, input_sha256 text, segment integer, cosine_similarity double precision
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    requested_dimension integer;
    query_vector extensions.vector;
BEGIN
    SELECT m.dimension INTO requested_dimension
    FROM evidence.knowledge_embedding_models m
    WHERE (m.model_id, m.model_revision, m.input_version) =
        (requested_model, requested_revision, requested_input);
    IF top_k IS NULL OR top_k NOT BETWEEN 1 AND 20 OR requested_dimension IS NULL
        OR query_values IS NULL OR length(query_values) > 65536 THEN
        RAISE EXCEPTION 'Invalid retrieval model, query vector or result limit' USING ERRCODE = '22023';
    END IF;
    query_vector := query_values::extensions.vector;
    IF extensions.vector_dims(query_vector) <> requested_dimension
        OR abs(extensions.vector_norm(query_vector) - 1) > 0.0001 THEN
        RAISE EXCEPTION 'Invalid retrieval model, query vector or result limit' USING ERRCODE = '22023';
    END IF;
    RETURN QUERY
    WITH eligible AS MATERIALIZED (
        SELECT k.* FROM evidence.embedding_eligible_chunks k
        WHERE allowed_jurisdiction IS NULL OR k.jurisdiction = allowed_jurisdiction
    ), spans AS MATERIALIZED (
        SELECT e.*, lag(e.end_char, 1, 0) OVER chunk_segments AS prior_end,
            row_number() OVER chunk_segments - 1 AS expected_segment
        FROM eligible k JOIN evidence.knowledge_embeddings e
            ON e.chunk_id = k.chunk_id AND e.version_id = k.version_id
            AND e.chunk_sha256 = k.chunk_sha256
            AND e.permission_revision = k.embedding_permission_revision
        WHERE (e.model_id, e.model_revision, e.input_version, e.dimension) =
            (requested_model, requested_revision, requested_input, requested_dimension)
        WINDOW chunk_segments AS (PARTITION BY e.chunk_id ORDER BY e.segment)
    ), complete AS (
        SELECT s.chunk_id FROM spans s JOIN eligible k ON k.chunk_id = s.chunk_id
        GROUP BY s.chunk_id, k.text_content
        HAVING bool_and(s.prior_end = s.start_char AND s.expected_segment = s.segment)
            AND max(s.end_char) = char_length(k.text_content)
    ), scored AS MATERIALIZED (
        SELECT s.*, s.embedding OPERATOR(extensions.<=>) query_vector AS distance
        FROM spans s JOIN complete c ON c.chunk_id = s.chunk_id
        WHERE (SELECT count(*) FROM complete) = (SELECT count(*) FROM eligible)
    ), winners AS (
        SELECT DISTINCT ON (s.chunk_id) s.* FROM scored s
        ORDER BY s.chunk_id, s.distance, s.segment
    )
    SELECT k.chunk_id, k.version_id, k.document_id, k.edition::text, k.title::text,
        substr(k.text_content, w.start_char + 1, w.end_char - w.start_char),
        k.section::text, k.page_number, k.edition_url::text,
        k.language::text, k.jurisdiction::text, k.issuing_authority::text,
        k.embedding_attribution::text, k.license_url::text,
        w.permission_revision::text, w.model_revision, w.input_version::text,
        w.input_sha256::text, w.segment, greatest(-1.0, least(1.0, 1.0 - w.distance))
    FROM winners w JOIN eligible k ON k.chunk_id = w.chunk_id
    ORDER BY w.distance, w.chunk_id LIMIT top_k;
END $$;

REVOKE ALL ON evidence.knowledge_embedding_permissions, evidence.knowledge_embedding_models,
    evidence.knowledge_embeddings, evidence.embedding_eligible_chunks
    FROM PUBLIC, anon, authenticated, service_role, authenticator;
REVOKE ALL ON FUNCTION evidence.check_knowledge_embedding(),
    evidence.search_knowledge(text, text, text, text, integer, text)
    FROM PUBLIC, anon, authenticated, service_role, authenticator;
GRANT SELECT ON evidence.embedding_eligible_chunks TO cgai_evidence_writer;
GRANT SELECT, INSERT ON evidence.knowledge_embedding_models,
    evidence.knowledge_embeddings TO cgai_evidence_writer;
GRANT EXECUTE ON FUNCTION evidence.search_knowledge(text, text, text, text, integer, text)
    TO cgai_evidence_reader;
