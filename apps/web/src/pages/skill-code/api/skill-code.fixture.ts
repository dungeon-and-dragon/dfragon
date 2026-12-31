import type { DecodedSkillCode, SkillWindowCatalog } from '#entities/catalog'
import { storyWeaponMasterCatalog } from '#entities/catalog/api/skill-window.fixture'

export const skillIds = [1, 2, 3, 4, 5]
export const skillCodeCatalog: SkillWindowCatalog = {
  ...storyWeaponMasterCatalog,
  totalSp: 150,
  job: {
    ...storyWeaponMasterCatalog.job,
    advancements: [
      {
        growtype: 1,
        name: '웨펀마스터',
        awakeningNames: ['검성', '검신', '眞 웨펀마스터'],
        slots: skillIds.map((skillId) => ({ skillId, col: skillId, row: 0, nextSkills: [] })),
        baseLevels: {},
        levelCaps: { 1: 60, 2: 60, 3: 60, 4: 60, 5: 60 }
      }
    ]
  }
}

export function decodedSkillCode(
  level: number,
  overrides: Partial<DecodedSkillCode> = {}
): DecodedSkillCode {
  const picks = skillIds.map((skillId) => ({ skillId, type: 1 as const }))

  return {
    version: 6,
    jobCode: 1,
    jobId: skillCodeCatalog.job.jobId,
    growtype: 1,
    awakening: 3,
    level: 115,
    totalSp: 150,
    hasMasterContract: true,
    isArena: false,
    skills: [
      { id: 1, level },
      { id: 2, level: 9 }
    ],
    evolutions: picks,
    enhancements: picks,
    quickSlots: Array(14).fill(null),
    chains: null,
    ...overrides
  }
}
