import { Prisma } from './generated/prisma/client.js'

const AWAKENED_JOB_GROW_PREFIX = '眞'
const AWAKENED_JOB_GROW_PATTERN = `${AWAKENED_JOB_GROW_PREFIX}%`

// 통계는 眞 각성을 마친 캐릭터만 센다. 전직하지 않았거나 전직 이름을 받지 않은 캐릭터도 이 조건에서 빠진다.
export const awakenedSql = Prisma.sql`job_grow_name LIKE ${AWAKENED_JOB_GROW_PATTERN}`

export const awakenedWhere = {
  jobGrowName: { startsWith: AWAKENED_JOB_GROW_PREFIX }
} satisfies Prisma.CharacterWhereInput
