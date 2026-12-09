SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, pg_temp;

-- Keep unconstrained numeric storage so excess scale is rejected instead of rounded.
ALTER TABLE evidence.trade_indicator_observations
    DROP CONSTRAINT trade_indicator_observations_observed_value_check,
    ADD CONSTRAINT trade_indicator_observations_observed_value_check
        CHECK (
            observed_value BETWEEN -999999999999999999 AND 999999999999999999
            AND scale(observed_value) <= 18
        );
