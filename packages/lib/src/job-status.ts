import { MALE_CRUSADER_JOB } from './dnf-male-crusader.js'
import { RANKING_JOBS } from './ranking-jobs.js'

type CritType = 'physical' | 'magical'
export type JobStatus = Readonly<{
  role: 'dealer' | 'buffer'
  mainStat: readonly ('힘' | '지능' | '체력' | '정신력')[]
  attackType: readonly (CritType | 'independent')[]
  critType: readonly CritType[]
}>

const physical: JobStatus = {
  role: 'dealer',
  mainStat: ['힘'],
  attackType: ['physical'],
  critType: ['physical']
}
const magical: JobStatus = {
  role: 'dealer',
  mainStat: ['지능'],
  attackType: ['magical'],
  critType: ['magical']
}
const conversion: JobStatus = {
  role: 'dealer',
  mainStat: ['힘', '지능'],
  attackType: ['physical', 'magical'],
  critType: ['physical', 'magical']
}
const fixedPhysical: JobStatus = { ...physical, attackType: ['independent'] }
const fixedMagical: JobStatus = { ...magical, attackType: ['independent'] }
const fixedConversion: JobStatus = { ...conversion, attackType: ['independent'] }
const intelligenceBuffer: JobStatus = { ...fixedMagical, role: 'buffer' }
const crusader: JobStatus = { ...intelligenceBuffer, mainStat: ['체력', '정신력'] }

// 공식 캐릭터 정보의 공격 타입과 데미지 타입을 따른다. 같은 전직명에서 유형이 갈리는 경우만 직업명으로 나눈다.
const profiles: Readonly<Record<string, JobStatus>> = {
  웨펀마스터: physical,
  소울브링어: magical,
  버서커: fixedPhysical,
  아수라: fixedMagical,
  검귀: physical,
  소드마스터: physical,
  다크템플러: magical,
  데몬슬레이어: physical,
  베가본드: physical,
  블레이드: fixedPhysical,
  넨마스터: magical,
  스트라이커: physical,
  스트리트파이터: conversion,
  그래플러: physical,
  레인저: physical,
  런처: physical,
  메카닉: magical,
  스핏파이어: conversion,
  어썰트: physical,
  패러메딕: { ...fixedPhysical, role: 'buffer', mainStat: ['정신력'] },
  '엘레멘탈 바머': magical,
  빙결사: magical,
  '블러드 메이지': physical,
  '스위프트 마스터': physical,
  디멘션워커: fixedMagical,
  엘레멘탈마스터: magical,
  소환사: magical,
  배틀메이지: conversion,
  마도학자: fixedMagical,
  인챈트리스: intelligenceBuffer,
  크루세이더: intelligenceBuffer,
  인파이터: physical,
  퇴마사: conversion,
  어벤저: magical,
  이단심판관: physical,
  무녀: magical,
  미스트리스: magical,
  로그: physical,
  사령술사: magical,
  쿠노이치: magical,
  섀도우댄서: physical,
  엘븐나이트: physical,
  카오스: fixedMagical,
  팔라딘: physical,
  드래곤나이트: fixedPhysical,
  뱅가드: physical,
  듀얼리스트: physical,
  '드래고니안 랜서': magical,
  '다크 랜서': magical,
  히트맨: physical,
  요원: physical,
  '트러블 슈터': physical,
  스페셜리스트: magical,
  뮤즈: { ...intelligenceBuffer, mainStat: ['정신력'] },
  트래블러: physical,
  헌터: physical,
  비질란테: magical,
  키메라: fixedPhysical,
  브레이커: physical,
  크리에이터: fixedMagical,
  다크나이트: conversion
}

function profileOf(job: string, grow: string) {
  if (job === '격투가(여)' && grow === '그래플러') {
    return fixedPhysical
  }

  if (job === '거너(여)' && grow === '스핏파이어') {
    return fixedConversion
  }

  if (job === '프리스트(남)' && grow === '크루세이더') {
    return crusader
  }

  return profiles[grow]
}

const byJob = new Map(
  RANKING_JOBS.map((job) => {
    const grows = new Map(
      job.grows
        .filter((grow) => grow.role !== 'dealer')
        .map((grow) => [grow.jobGrowId, profileOf(job.name, grow.name)])
    )

    return [job.jobId, grows]
  })
)

export function jobStatusOf(
  jobId: string,
  jobGrowId: string,
  role?: 'dealer' | 'buffer' | null
): JobStatus | null {
  if (
    jobId === MALE_CRUSADER_JOB.jobId &&
    jobGrowId === MALE_CRUSADER_JOB.jobGrowId &&
    role === 'dealer'
  ) {
    return fixedMagical
  }

  const profile = byJob.get(jobId)?.get(jobGrowId) ?? null

  return profile
}
