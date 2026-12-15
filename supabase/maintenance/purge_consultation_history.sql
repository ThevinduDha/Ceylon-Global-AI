-- Run as the local database maintenance owner. History reads already exclude expired rows.
DELETE FROM public.consultation_history WHERE expires_at <= statement_timestamp();
