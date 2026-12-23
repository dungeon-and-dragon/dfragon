import type { ClearName, WeeklyCharacter } from '#entities/adventure-guild'

export const SAMPLE_ADVENTURES = [
  { name: '모험단1', color: 'bg-chart-1' },
  { name: '모험단2', color: 'bg-chart-3' }
] as const

export const SAMPLE_COLUMNS = [
  { clear: { kind: 'raid', name: '무너진 성자 미카엘라' }, label: '미카엘라' },
  { clear: { kind: 'raid', name: '디레지에 레이드' }, label: '디레지에' },
  { clear: { kind: 'legion', name: '미의 여신 베누스' }, label: '베누스' }
] as const satisfies readonly { clear: ClearName; label: string }[]

const SERVERS = ['cain', 'bakal', 'diregie', 'casillas', 'hilder'] as const
const JOBS = [
  ['귀검사(남)', '眞 웨펀마스터'],
  ['귀검사(남)', '眞 버서커'],
  ['거너(여)', '眞 레인저'],
  ['프리스트(남)', '眞 크루세이더'],
  ['마법사(여)', '眞 인챈트리스']
] as const

export type SampleCharacter = Pick<
  WeeklyCharacter,
  | 'serverId'
  | 'characterId'
  | 'characterName'
  | 'adventureName'
  | 'level'
  | 'jobName'
  | 'jobGrowName'
  | 'role'
  | 'fame'
  | 'score'
> & { weekly: boolean; visible: boolean; cleared: readonly boolean[] }

export const SAMPLE_CHARACTERS = Array.from({ length: 8 }, (_, index): SampleCharacter => {
  const [jobName, jobGrowName] = JOBS[index % JOBS.length]!
  const buffer = jobGrowName === '眞 크루세이더' || index === 4

  const adventure = SAMPLE_ADVENTURES[index < 5 ? 0 : 1]
  const level = index === 5 ? 114 : 115
  const role = buffer ? 'buffer' : 'dealer'
  const calculator = buffer ? 'buff' : 'equipment'
  const value = buffer ? 4_120_000 - index * 1700 : 1_388_832 - index * 613
  const score: SampleCharacter['score'] =
    index === 5 ? null : { calculator, value, approximate: null }
  const weekly = index !== 2 && index !== 6
  const visible = index !== 1 && index !== 6

  return {
    serverId: SERVERS[index % SERVERS.length]!,
    characterId: `sample-${index + 1}`,
    characterName: `캐릭터${index + 1}`,
    adventureName: adventure.name,
    level,
    jobName,
    jobGrowName,
    role,
    fame: 136_647 - index * 37,
    score,
    weekly,
    visible,
    cleared: [index % 3 !== 2, index % 2 === 0, index < 5]
  }
})
