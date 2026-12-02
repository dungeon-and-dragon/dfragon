import { LRUCache } from 'lru-cache'
import type { FetchSkillDetail, SkillDetail } from './ports.js'

const SKILL_CACHE_TTL_MS = 24 * 60 * 60 * 1000
const SKILL_CACHE_MAX_ITEMS = 10_000

interface SkillKey {
  readonly jobId: string
  readonly skillId: string
}

export class SkillDetailCache {
  private readonly skills: LRUCache<string, SkillDetail, SkillKey>

  constructor(fetchSkillDetail: FetchSkillDetail) {
    // lru-cache는 거부된 조회의 항목을 지우므로, 실패한 스킬은 다음 요청이 다시 받는다.
    this.skills = new LRUCache<string, SkillDetail, SkillKey>({
      max: SKILL_CACHE_MAX_ITEMS,
      ttl: SKILL_CACHE_TTL_MS,
      fetchMethod: (_key, _stale, { context }) => fetchSkillDetail(context.jobId, context.skillId)
    })
  }

  /** 하나라도 받지 못하면 null이다. */
  async load(
    jobId: string,
    skillIds: readonly string[]
  ): Promise<Record<string, SkillDetail> | null> {
    try {
      const details = await Promise.all(
        skillIds.map((skillId) =>
          this.skills.fetch(`${jobId}/${skillId}`, { context: { jobId, skillId } })
        )
      )
      const skills: Record<string, SkillDetail> = {}

      for (const [index, skillId] of skillIds.entries()) {
        const detail = details[index]

        if (detail === undefined) {
          return null
        }

        skills[skillId] = detail
      }

      return skills
    } catch {
      return null
    }
  }
}
