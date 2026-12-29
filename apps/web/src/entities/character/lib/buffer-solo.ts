import type { CharacterDetailView } from '#entities/character/model/character-detail-view'
import { RANKING_JOBS } from './ranking-jobs'

const skillsByJob = new Map([
  ['프리스트(남)', { solo: '수호의 은총', aura: '신념의 오라', awakening: '아포칼립스' }],
  ['프리스트(여)', { solo: '빛의 은총', aura: '신실한 열정', awakening: '크럭스 오브 빅토리아' }],
  ['마법사(여)', { solo: '어둠에 피는 장미', aura: '소악마', awakening: '마리오네트' }],
  ['아처', { solo: '센세이션', aura: '유명세', awakening: '온 더 스테이지' }],
  [
    '거너(여)',
    { solo: 'apius::전장정보();', aura: 'apius::대응체계();', awakening: 'tactics::지역거부();' }
  ]
])

// 다섯 버퍼가 공유하는 1차 각성 패시브와 각성기의 레벨별 모든 속도 증가량(%p).
const auraSpeed = [
  4.2, 4.6, 5, 5.4, 5.8, 6.3, 6.7, 7.1, 7.5, 7.9, 8.3, 8.8, 9.2, 9.6, 10, 10.4, 10.8, 11.3, 11.7,
  12.1, 12.5, 12.9, 13.3, 13.8, 14.2, 14.6, 15, 15.4, 15.8, 16.3, 16.7, 17.1, 17.5, 17.9, 18.3,
  18.8, 19.2, 19.6, 20, 20.4, 20.8, 21.3, 21.7, 22.1, 22.5, 22.9, 23.3, 23.8, 24.2, 24.6
]
const awakeningSpeed = [
  5, 6.4, 7.6, 9, 10.3, 11.6, 12.9, 14.2, 15.5, 16.9, 18.2, 19.5, 20.8, 22.1, 23.4, 24.8, 26.1,
  27.4, 28.7, 30, 31.3, 32.7, 34, 35.3, 36.6, 37.9, 39.2, 40.5, 41.9, 43.2, 44.5, 45.8, 47.1, 48.4,
  49.8, 51.1, 52.4, 53.7, 55, 56.3, 57.6, 58.9, 60.2, 61.5, 62.8, 64.1, 65.4, 66.7, 68, 69.3
]

const PARTY_AURA_LEVEL = 28
const PARTY_AWAKENING_LEVEL = 37
export const partySpeedBonus = {
  normal: auraSpeed[PARTY_AURA_LEVEL - 1],
  awakening: awakeningSpeed[PARTY_AWAKENING_LEVEL - 1]
}

function learnedLevel(
  skills: readonly { name: string | null; level: number | null }[],
  name: string
) {
  const level = skills.find((skill) => skill.name === name)?.level

  if (level == null || !Number.isInteger(level) || level <= 0) {
    return null
  }

  return level
}

export function bufferSoloEffects(
  jobId: string | null,
  skillStyle: CharacterDetailView['skillStyle']
) {
  const job = RANKING_JOBS.find((candidate) => candidate.jobId === jobId)
  const skills = job && skillsByJob.get(job.name)
  const style = skillStyle?.style

  if (!skills || !style) {
    return { hasCooldownReduction: false, speedBonus: { normal: null, awakening: null } }
  }

  const hasCooldownReduction = learnedLevel(style.passive, skills.solo) != null
  const aura = learnedLevel(style.passive, skills.aura)
  const awakening = learnedLevel(style.active, skills.awakening)
  const normal = aura != null ? (auraSpeed[aura - 1] ?? null) : null
  const extra = awakening != null ? (awakeningSpeed[awakening - 1] ?? null) : null

  return { hasCooldownReduction, speedBonus: { normal, awakening: extra } }
}
