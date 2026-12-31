BEGIN;

ALTER TABLE adventures ADD COLUMN name_observed_at TIMESTAMPTZ(3);
ALTER TABLE adventure_verifications ADD COLUMN issued_name TEXT, ADD COLUMN issued_owner TEXT;

CREATE TABLE adventure_name_checks (
    adventure_id BIGINT PRIMARY KEY REFERENCES adventure_owners(adventure_id) ON DELETE CASCADE ON UPDATE CASCADE,
    owner_version TEXT NOT NULL,
    observed_at TIMESTAMPTZ(3) NOT NULL,
    suggested_name TEXT NOT NULL,
    due_at TIMESTAMPTZ(3),
    started_at TIMESTAMPTZ(3),
    retry_after TIMESTAMPTZ(3)
);

CREATE INDEX adventure_name_checks_due_at_idx ON adventure_name_checks(due_at);

COMMIT;
