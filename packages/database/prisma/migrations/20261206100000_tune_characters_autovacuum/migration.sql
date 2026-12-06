BEGIN;

-- 캐릭터 목록 수집이 명성을 계속 고쳐 기본값(테이블의 20%)으로는 autovacuum이 늦게 돌고,
-- 그동안 visibility map이 비어 명성 index-only scan이 heap을 다시 읽는다.
-- 1%가 바뀌면 돌게 해 랭킹 count와 첫 페이지가 heap을 덜 읽게 한다.
ALTER TABLE "characters" SET (autovacuum_vacuum_scale_factor = 0.01);

COMMIT;
