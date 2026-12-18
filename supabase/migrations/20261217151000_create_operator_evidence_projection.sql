SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

CREATE ROLE cgai_operator_login LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT CONNECT ON DATABASE postgres TO cgai_operator_login;
GRANT USAGE ON SCHEMA app_access TO cgai_operator_login;
GRANT cgai_actor_guard_owner TO postgres WITH SET FALSE, INHERIT TRUE;
GRANT EXECUTE ON FUNCTION app_access.require_dashboard_actor(text, boolean) TO cgai_operator_login;
REVOKE cgai_actor_guard_owner FROM postgres GRANTED BY postgres;
CREATE SCHEMA operations;
REVOKE ALL ON SCHEMA operations FROM PUBLIC, anon, authenticated, service_role, authenticator;
GRANT USAGE ON SCHEMA operations TO cgai_operator_login;
GRANT EXECUTE ON FUNCTION evidence.source_allows(evidence.data_sources, text) TO cgai_operator_login;

CREATE VIEW operations.sources WITH (security_barrier = true) AS
SELECT s.code, s.name, s.kind, s.authorization_status AS permission,
       s.active AND s.authorization_status = 'verified' AND s.can_collect AND s.can_retain
           AND s.can_analyze AND (s.permission_expires_at IS NULL OR s.permission_expires_at > statement_timestamp()) AS eligible,
       latest.completed_at AS last_completed
FROM evidence.data_sources s
LEFT JOIN LATERAL (SELECT max(r.completed_at) AS completed_at FROM evidence.ingestion_runs r
                   WHERE r.source_id = s.id AND r.status = 'succeeded') latest ON true;

CREATE VIEW operations.ingestion WITH (security_barrier = true) AS
SELECT s.code AS source, r.run_type AS kind, r.status, r.is_synthetic AS synthetic, r.started_at,
       r.accepted_count AS accepted, r.rejected_count AS rejected, r.quarantined_count AS quarantined
FROM evidence.ingestion_runs r JOIN evidence.data_sources s ON s.id = r.source_id;

CREATE VIEW operations.quality WITH (security_barrier = true) AS
SELECT q.outcome, r.is_synthetic AS synthetic, count(*) AS count
FROM evidence.data_quality_results q JOIN evidence.ingestion_runs r ON r.id = q.run_id
GROUP BY q.outcome, r.is_synthetic;

CREATE VIEW operations.market WITH (security_barrier = true) AS
SELECT is_synthetic AS synthetic, count(*) AS observations,
       count(*) FILTER (WHERE category IS NOT NULL AND asking_price IS NOT NULL AND currency IS NOT NULL) AS complete
FROM evidence.market_observations GROUP BY is_synthetic;

CREATE VIEW operations.knowledge WITH (security_barrier = true) AS
SELECT jurisdiction, language, count(DISTINCT document_id) AS documents, count(*) AS chunks
FROM evidence.current_knowledge_evidence GROUP BY jurisdiction, language;

CREATE VIEW operations.trade WITH (security_barrier = true) AS
SELECT count(*) AS rows, count(observed_value) AS available, max(retrieved_at) AS last_retrieved
FROM evidence.current_trade_evidence;

GRANT SELECT ON operations.sources, operations.ingestion, operations.quality,
    operations.market, operations.knowledge, operations.trade TO cgai_operator_login;
