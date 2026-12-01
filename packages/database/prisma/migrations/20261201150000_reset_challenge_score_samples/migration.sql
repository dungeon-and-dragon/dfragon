-- 챌린지 점수 분포가 엔진 버전을 가리지 않게 바뀌어, 각인된 악몽 상세와 출시 주부터의 전체 개요 저장 집계를 지우면 worker job이 다시 채운다.
DELETE FROM "content_clear_week_samples" WHERE "content_id" = 'engraved-nightmare-1';
DELETE FROM "content_clear_overview_samples" WHERE "week_start" >= '2026-11-04 21:00:00+00';
