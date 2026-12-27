\set ON_ERROR_STOP on
BEGIN;

DO $$
BEGIN
  IF current_database() <> 'dfragon_neople_budget' THEN
    RAISE EXCEPTION 'Neople budget requires its own database';
  END IF;
END
$$;

CREATE SCHEMA neople_budget;
REVOKE ALL ON SCHEMA neople_budget FROM PUBLIC;

CREATE TABLE neople_budget.policy (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  starts_per_second integer NOT NULL CHECK (starts_per_second BETWEEN 1 AND 1000),
  max_in_flight integer NOT NULL CHECK (max_in_flight BETWEEN 1 AND 1024),
  next_start timestamptz NOT NULL DEFAULT '-infinity',
  blocked_until timestamptz NOT NULL DEFAULT '-infinity',
  key_rejected boolean NOT NULL DEFAULT false
);

INSERT INTO neople_budget.policy (starts_per_second, max_in_flight)
VALUES (:'starts_per_second'::integer, :'max_in_flight'::integer);

CREATE TABLE neople_budget.lease (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  holder name NOT NULL DEFAULT session_user,
  expires_at timestamptz NOT NULL,
  started_at timestamptz,
  dispatched boolean NOT NULL DEFAULT false CHECK (NOT dispatched OR started_at IS NOT NULL)
);

-- DB가 커밋한 뒤 응답만 끊겨도 재전송이 운영자 복구를 무효화하지 않게 한다.
CREATE TABLE neople_budget.signal_receipt (
  holder name NOT NULL DEFAULT session_user,
  event_id uuid NOT NULL,
  PRIMARY KEY (holder, event_id)
);

-- 모든 함수가 같은 행을 먼저 잠그고 잠금 대기가 끝난 뒤 DB 시각을 읽는다.
CREATE FUNCTION neople_budget.acquire()
RETURNS TABLE (decision text, token uuid, wait_ms integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  limits neople_budget.policy;
  observed_at timestamptz;
BEGIN
  SELECT * INTO STRICT limits FROM neople_budget.policy FOR UPDATE;
  observed_at := clock_timestamp();
  DELETE FROM neople_budget.lease WHERE expires_at <= observed_at;

  IF limits.key_rejected THEN
    decision := 'keyRejected';
  ELSIF limits.blocked_until > observed_at THEN
    decision := 'rateLimited';
  ELSIF limits.next_start > observed_at THEN
    decision := 'wait';
    wait_ms := ceil(extract(epoch FROM limits.next_start - observed_at) * 1000);
  ELSIF EXISTS (SELECT FROM neople_budget.lease WHERE NOT dispatched)
      OR (SELECT count(*) FROM neople_budget.lease) >= limits.max_in_flight THEN
    decision := 'wait';
    wait_ms := 10;
  ELSE
    -- REPEATABLE READ에서 이전 스냅샷으로 두 번째 허가를 내지 않도록 정책 행도 갱신한다.
    UPDATE neople_budget.policy SET next_start = observed_at;
    INSERT INTO neople_budget.lease (expires_at)
    VALUES (observed_at + interval '30 seconds') RETURNING id INTO token;
    decision := 'granted';
  END IF;
  RETURN NEXT;
END
$$;

CREATE FUNCTION neople_budget.record(lease_id uuid, event text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  limits neople_budget.policy;
  observed_at timestamptz;
  active neople_budget.lease;
BEGIN
  SELECT * INTO STRICT limits FROM neople_budget.policy FOR UPDATE;
  observed_at := clock_timestamp();
  SELECT * INTO active FROM neople_budget.lease
    WHERE id = lease_id AND holder = session_user AND expires_at > observed_at;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  CASE event
    WHEN 'confirm' THEN
      IF active.started_at IS NOT NULL OR limits.key_rejected OR limits.blocked_until > observed_at THEN
        RETURN false;
      END IF;
      UPDATE neople_budget.lease SET started_at = observed_at WHERE id = lease_id;
      UPDATE neople_budget.policy SET next_start =
        observed_at + interval '1 millisecond' * ceil(1000.0 / limits.starts_per_second);
    WHEN 'dispatched' THEN
      IF active.started_at IS NULL OR active.dispatched THEN
        RETURN false;
      END IF;
      -- 확정 응답이 늦어져도 실제 fetch 간격이 좁아지지 않도록 전송 직후에 다시 잰다.
      UPDATE neople_budget.lease SET dispatched = true WHERE id = lease_id;
      UPDATE neople_budget.policy SET next_start = greatest(next_start,
        observed_at + interval '1 millisecond' * ceil(1000.0 / limits.starts_per_second));
    WHEN 'release' THEN
      DELETE FROM neople_budget.lease WHERE id = lease_id;
    ELSE
      RAISE EXCEPTION 'Invalid Neople lease event';
  END CASE;
  RETURN true;
END
$$;

-- 중단 신호는 lease 만료 후에도 복구한 클라이언트가 다시 보낼 수 있다.
CREATE FUNCTION neople_budget.report(signal_id uuid, reason text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  limits neople_budget.policy;
BEGIN
  SELECT * INTO STRICT limits FROM neople_budget.policy FOR UPDATE;
  INSERT INTO neople_budget.signal_receipt(event_id) VALUES (signal_id) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN
    RETURN true;
  END IF;

  CASE reason
    WHEN 'rateLimited' THEN
      UPDATE neople_budget.policy SET blocked_until =
        greatest(blocked_until, clock_timestamp() + interval '60 seconds');
    WHEN 'keyRejected' THEN
      UPDATE neople_budget.policy SET key_rejected = true;
    ELSE
      RAISE EXCEPTION 'Invalid Neople stop reason';
  END CASE;
  RETURN true;
END
$$;

CREATE FUNCTION neople_budget.recover_key() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  PERFORM 1 FROM neople_budget.policy FOR UPDATE;
  IF EXISTS (SELECT FROM neople_budget.lease WHERE expires_at > clock_timestamp()) THEN
    RAISE EXCEPTION 'Neople requests still in flight';
  END IF;
  UPDATE neople_budget.policy SET key_rejected = false;
END
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA neople_budget FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA neople_budget FROM PUBLIC;
GRANT USAGE ON SCHEMA neople_budget TO neople_budget_api, neople_budget_dev,
  neople_budget_worker, neople_budget_operator;
GRANT EXECUTE ON FUNCTION neople_budget.acquire(), neople_budget.record(uuid, text),
  neople_budget.report(uuid, text)
  TO neople_budget_api, neople_budget_dev, neople_budget_worker;
GRANT EXECUTE ON FUNCTION neople_budget.recover_key() TO neople_budget_operator;

COMMIT;
