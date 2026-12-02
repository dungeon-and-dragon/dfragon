BEGIN;

-- 묵언의 진의에서 고른 선택지 이름을 단계 순서로 담는다. 직업 통계가 단계별 선택 비중을 센다.
ALTER TABLE "characters" ADD COLUMN     "oath_upgrade" TEXT[] DEFAULT ARRAY[]::TEXT[];

COMMIT;
