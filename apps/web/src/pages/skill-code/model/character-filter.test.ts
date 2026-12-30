import { expect, it } from 'vitest'
import { storyWeaponMasterCatalog } from '#entities/catalog/api/skill-window.fixture'
import { characterFilterOf } from './character-filter'

it('같은 전직 이름도 직업과 전직 번호가 지정한 카탈로그 안에서만 인정한다', () => {
  const job = {
    ...storyWeaponMasterCatalog.job,
    jobName: '프리스트(남)',
    jobId: 'priest_m',
    advancements: [
      { growtype: 2, name: '인파이터', awakeningNames: ['갓핸드'], slots: [] },
      { growtype: 1, name: '크루세이더', awakeningNames: ['홀리오더', '세인트'], slots: [] }
    ]
  }
  const catalog = { ...storyWeaponMasterCatalog, job }
  const filter = characterFilterOf({ jobId: job.jobId, growtype: 1 }, catalog)
  expect(filter?.rankingJob).toEqual({ jobName: '프리스트(남)', jobGrowName: '크루세이더' })
  const character = { jobName: job.jobName, jobGrowName: '眞 크루세이더' }
  expect(filter?.matches(character)).toBe(true)
  expect(filter?.matches({ ...character, jobName: '프리스트(여)' })).toBe(false)
  expect(filter?.matches({ ...character, jobName: null })).toBe(false)
  expect(filter?.matches({ ...character, jobGrowName: '갓핸드' })).toBe(false)
  expect(characterFilterOf({ jobId: 'priest_f', growtype: 1 }, catalog)).toBeNull()
  expect(characterFilterOf({ jobId: job.jobId, growtype: 3 }, catalog)).toBeNull()
})

it.each(['다크나이트', '크리에이터'])('%s는 자각 단계가 달라도 같은 직업만 허용한다', (jobName) => {
  const job = {
    ...storyWeaponMasterCatalog.job,
    jobName,
    jobId: jobName,
    advancements: [
      { growtype: 0, name: jobName, awakeningNames: [], slots: [] },
      { growtype: 1, name: jobName, awakeningNames: [jobName, jobName, `眞 ${jobName}`], slots: [] }
    ]
  }
  const catalog = { ...storyWeaponMasterCatalog, job }
  for (const growtype of [0, 1]) {
    const filter = characterFilterOf({ jobId: job.jobId, growtype }, catalog)
    expect(filter?.rankingJob).toEqual({ jobName, jobGrowName: jobName })
    for (const jobGrowName of [jobName, '자각1', '자각2', `眞 ${jobName}`]) {
      expect(filter?.matches({ jobName, jobGrowName })).toBe(true)
    }
    expect(filter?.matches({ jobName: '귀검사(남)', jobGrowName: '자각1' })).toBe(false)
    expect(filter?.matches({ jobName, jobGrowName: '검신' })).toBe(false)
  }
})
