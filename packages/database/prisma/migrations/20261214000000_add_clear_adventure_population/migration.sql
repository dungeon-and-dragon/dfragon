-- 이미 저장한 주는 그때의 모험단 수를 다시 셀 수 없어 비워 둔다.
ALTER TABLE "content_clear_populations" ADD COLUMN "adventure_population" INTEGER;
