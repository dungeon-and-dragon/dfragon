// 공용 스킬은 배울 수 있는 전직보다 강화할 수 있는 전직이 적다.
// 전직별 공격 스킬과 실제 강화 선택을 대조했다. 회복 스킬과 블러드러스트에는 실제 선택도 반영했다.
const FIGHTER = { 넨탄: ['넨마스터'], 질풍각: ['스트라이커'] }
const GUNNER = { 'M-3 화염방사기': ['런처'], 'G-14 파열류탄': ['스핏파이어'] }

type EnhancementJobs = Readonly<Record<string, readonly string[]>>

const SHARED_SKILLS: Readonly<Record<string, EnhancementJobs>> = {
  '귀검사(남)': {
    단공참: ['웨펀마스터'],
    '고어 크로스': ['버서커'],
    '달빛 베기': ['소울브링어'],
    '파동검 지열': ['아수라'],
    블러드러스트: ['버서커', '소울브링어']
  },
  '귀검사(여)': { 연환격: ['소드마스터'] },
  '격투가(남)': { ...FIGHTER, '헬터 스켈터': ['스트리트파이터'] },
  '격투가(여)': FIGHTER,
  '거너(남)': { ...GUNNER, 마하킥: ['레인저'] },
  '거너(여)': { ...GUNNER, '니들 소배트': ['레인저'] },
  '마법사(남)': { 빙백검: ['빙결사'] },
  '마법사(여)': { 낙화장: ['배틀메이지'] },
  '프리스트(남)': { 낙봉추: ['퇴마사'], 승천진: ['퇴마사'], '슬로우 힐': ['크루세이더'] },
  '프리스트(여)': {
    '치유의 기도': ['크루세이더', '미스트리스'],
    날벼락부: ['무녀'],
    '컷 인 대쉬': ['미스트리스']
  },
  도적: {
    '다이빙 애로우': ['로그'],
    날다람쥐: ['쿠노이치'],
    이레이저: ['섀도우댄서'],
    '커스 스피어': ['사령술사']
  },
  나이트: { '무장 해제': ['엘븐나이트'] },
  마창사: { '서라운드 브레이크': ['듀얼리스트'], '앵클 컷': ['뱅가드'] },
  총검사: { '로망 대시': ['요원'], '코어 실드': ['스페셜리스트'] }
}

export function allowsSkillEnhancement(
  jobName: string,
  advancement: string,
  skillName: string
): boolean {
  const jobs = SHARED_SKILLS[jobName]?.[skillName]

  return jobs === undefined || jobs.includes(advancement)
}
