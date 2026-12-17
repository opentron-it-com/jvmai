ALTER TABLE connector_states
    ADD COLUMN IF NOT EXISTS pending_oauth_state VARCHAR(128);

ALTER TABLE connector_states
    ADD COLUMN IF NOT EXISTS pending_oauth_expires_at TIMESTAMP;
