// 마지막 패치(2026-12-03 점검 시작) 시각이다. 패치 뒤 다시 받기 job이 이 시각보다 이르게 받은 캐릭터를 다시 받는다.
// 다음 패치 때 이 값만 바꾼다.
export const LAST_PATCH_STARTED_AT = '2026-12-03T05:00:00+09:00'
// 마지막 패치의 KST 날짜다. 패치 뒤 채택률을 이 날짜 키 하나로 저장한다.
// 위 시각이 +09:00으로 적혀 있어 앞 10자가 KST 날짜다.
export const LAST_PATCH_DATE = LAST_PATCH_STARTED_AT.slice(0, 10)
