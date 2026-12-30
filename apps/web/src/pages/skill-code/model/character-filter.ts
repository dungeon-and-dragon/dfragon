import { skillWindowAdvancementOf } from '@dfragon/lib/skill-window'
import type { WorldBossRankingJob } from '@dfragon/lib/world-boss-rankings'
import type { DecodedSkillCode, SkillWindowCatalog } from '#entities/catalog'
import { type CharacterDisplay, formatJobName } from '#entities/character'

export type CharacterFilter = {
  rankingJob: WorldBossRankingJob
  matches: (character: Pick<CharacterDisplay, 'jobName' | 'jobGrowName'>) => boolean
}

const KOREAN_AWAKENING_PREFIX = /^진\s+/u

function advancementName(name: string): string {
  return formatJobName(name.trim().replace(KOREAN_AWAKENING_PREFIX, ''))
}

export function characterFilterOf(
  code: Pick<DecodedSkillCode, 'jobId' | 'growtype'>,
  catalog: SkillWindowCatalog | null
): CharacterFilter | null {
  const job = catalog?.job
  if (!job || job.jobId !== code.jobId) {
    return null
  }

  const selected = job.advancements.find(({ growtype }) => growtype === code.growtype)
  if (!selected) {
    return null
  }

  const names = new Set([selected.name, ...selected.awakeningNames].map(advancementName))
  const layout = skillWindowAdvancementOf(job.jobName, job.advancements, selected.name)
  // 크리에이터와 다크나이트는 같은 배치를 쓰지만 검색 응답의 자각 이름은 카탈로그에 없다.
  if (layout?.growtype === 0) {
    names.add('자각1')
    names.add('자각2')
  }

  return {
    rankingJob: { jobName: job.jobName, jobGrowName: selected.name },
    matches({ jobName, jobGrowName }) {
      if (jobName !== job.jobName || !jobGrowName?.trim()) {
        return false
      }

      return names.has(advancementName(jobGrowName))
    }
  }
}
