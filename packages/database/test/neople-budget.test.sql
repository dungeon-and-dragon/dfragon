\set ON_ERROR_STOP on
BEGIN;
-- 설치 직후의 로컬 테스트 DB에서만 실행한다.
DO $$
BEGIN
  IF current_database() <> 'dfragon_neople_budget' OR EXISTS (SELECT FROM neople_budget.lease) THEN
    RAISE EXCEPTION 'Expected an empty test database';
  END IF;
END
$$;
UPDATE neople_budget.policy SET starts_per_second = 10, max_in_flight = 2;
SET LOCAL SESSION AUTHORIZATION neople_budget_api;
SELECT token AS first FROM neople_budget.acquire() \gset
SELECT neople_budget.record(:'first', 'confirm') AS confirmed \gset
\if :confirmed
\else
  DO $$ BEGIN RAISE EXCEPTION 'First grant refused'; END $$;
\endif
SELECT neople_budget.record(:'first', 'started') AS started \gset
RESET SESSION AUTHORIZATION;
DO $$
BEGIN
  ASSERT (SELECT next_start > '-infinity' FROM neople_budget.policy);
  ASSERT (SELECT started FROM neople_budget.lease);
  ASSERT NOT has_table_privilege('neople_budget_dev', 'neople_budget.policy', 'UPDATE');
  ASSERT NOT has_table_privilege('neople_budget_api', 'neople_budget.lease', 'DELETE');
  ASSERT NOT has_function_privilege('neople_budget_worker', 'neople_budget.recover_key()', 'EXECUTE');
  ASSERT NOT has_function_privilege('neople_budget_operator', 'neople_budget.acquire()', 'EXECUTE');
END
$$;
UPDATE neople_budget.policy SET next_start = '-infinity';
SET LOCAL SESSION AUTHORIZATION neople_budget_dev;
SELECT token AS second FROM neople_budget.acquire() \gset
SELECT neople_budget.record(:'first', 'release') AS other_released \gset
\if :other_released
  DO $$ BEGIN RAISE EXCEPTION 'Released another service lease'; END $$;
\endif
SET LOCAL SESSION AUTHORIZATION neople_budget_worker;
DO $$
BEGIN
  ASSERT (SELECT decision = 'wait' FROM neople_budget.acquire());
END
$$;
SET LOCAL SESSION AUTHORIZATION neople_budget_api;
SELECT neople_budget.record(:'first', 'rateLimited');
SET LOCAL SESSION AUTHORIZATION neople_budget_dev;
SELECT neople_budget.record(:'second', 'confirm') AS allowed \gset
\if :allowed
  DO $$ BEGIN RAISE EXCEPTION 'Confirmed during cooldown'; END $$;
\endif
SELECT neople_budget.record(:'second', 'release');
SELECT neople_budget.record(:'second', 'release') AS repeated \gset
\if :repeated
  DO $$ BEGIN RAISE EXCEPTION 'Released a lease twice'; END $$;
\endif
SET LOCAL SESSION AUTHORIZATION neople_budget_worker;
DO $$
BEGIN
  ASSERT (SELECT decision = 'rateLimited' FROM neople_budget.acquire());
END
$$;
SET LOCAL SESSION AUTHORIZATION neople_budget_api;
SELECT neople_budget.record(:'first', 'keyRejected');
RESET SESSION AUTHORIZATION;
UPDATE neople_budget.lease SET expires_at = clock_timestamp() - interval '1 second';
UPDATE neople_budget.policy SET blocked_until = clock_timestamp() - interval '1 minute';
SET LOCAL SESSION AUTHORIZATION neople_budget_worker;
DO $$
BEGIN
  ASSERT (SELECT decision = 'keyRejected' FROM neople_budget.acquire());
END
$$;
SET LOCAL SESSION AUTHORIZATION neople_budget_operator;
SELECT neople_budget.recover_key();
SET LOCAL SESSION AUTHORIZATION neople_budget_dev;
DO $$
BEGIN
  ASSERT (SELECT decision = 'granted' FROM neople_budget.acquire());
END
$$;
RESET SESSION AUTHORIZATION;
DO $$
BEGIN
  ASSERT (SELECT count(*) = 1 FROM neople_budget.lease);
END
$$;
ROLLBACK;
