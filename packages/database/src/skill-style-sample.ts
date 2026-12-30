import { SKILL_STYLE_SAMPLE_MIN_FAME, SKILL_STYLE_SAMPLE_TOP_COUNT } from '@dfragon/lib'
import { activeAdventureCharacter, storedDealerSkillLearnedSql } from './adventure-guild.js'
import { awakenedSql } from './awakened.js'
import { Prisma } from './generated/prisma/client.js'
import { type MaleCrusaderRole, maleCrusaderRoleSql } from './male-crusader.js'

export type SkillStyleSampleJob = {
  jobId: string
  jobGrowId: string
}

export type SkillStyleSampleQuery = SkillStyleSampleJob & {
  role?: MaleCrusaderRole
}

// 역할을 고르면 그 역할로 판정된 캐릭터끼리 순위를 매겨, 역할마다 상위 표본을 따로 채운다.
// 명성 하한 이상인 캐릭터끼리만 순위를 매겨, 상위 표본을 채우지 못한 전직도 하한보다 낮은 캐릭터로 채우지 않는다.
// 활성 캐릭터만 고르면 순위를 매긴 뒤에 비활성 캐릭터를 빼, 순위 밖의 활성 캐릭터가 대신 들어오지 않게 한다.
export function skillStyleSampleSql(
  { jobId, jobGrowId, role }: SkillStyleSampleQuery,
  {
    activeOnly = false,
    topCount = SKILL_STYLE_SAMPLE_TOP_COUNT,
    minFame = SKILL_STYLE_SAMPLE_MIN_FAME
  }: { activeOnly?: boolean; topCount?: number; minFame?: number } = {}
): Prisma.Sql {
  const roleCondition =
    role !== undefined
      ? Prisma.sql`AND ${maleCrusaderRoleSql(storedDealerSkillLearnedSql, role)}`
      : Prisma.empty
  const activeCondition = activeOnly ? Prisma.sql`AND "inactive_since" IS NULL` : Prisma.empty

  return Prisma.sql`
    SELECT "server_id", "character_id", "fame"
    FROM (
      SELECT c.server_id, c.character_id, c.fame, c.inactive_since,
        rank() OVER (ORDER BY c.fame DESC) AS "fame_rank"
      FROM "characters" c
      WHERE c.job_id = ${jobId} AND c.job_grow_id = ${jobGrowId}
        AND c.fame >= ${minFame} AND ${awakenedSql} AND ${activeAdventureCharacter}
        ${roleCondition}
    ) AS "ranked"
    WHERE "fame_rank" <= ${topCount}
      ${activeCondition}`
}
