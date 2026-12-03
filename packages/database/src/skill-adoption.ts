import { awakenedSql } from './awakened.js'
import type { DatabaseClient } from './client.js'
import { Prisma } from './generated/prisma/client.js'
import type { MaleCrusaderRole } from './male-crusader.js'
import type { CharacterSkillStyleInput } from './skill-style.js'
import {
  type SkillStyleSampleJob,
  type SkillStyleSampleQuery,
  skillStyleSampleSql
} from './skill-style-sample.js'

export type SkillLevelCount = [level: number, count: number]

export type SkillAdoption = {
  name: string
  learned: number
  levels: SkillLevelCount[]
}

export type SkillSelectionCount = {
  name: string
  type1: number
  type2: number
}

export type SkillChainCount = {
  skills: (string | null)[]
  count: number
}

export type JobSkillAdoptionQuery = SkillStyleSampleQuery

/** 조건을 주지 않으면 매일 덮어쓰는 집계와 같은 표본을 센다. */
export type SkillAdoptionSampleFilter = {
  activeOnly?: boolean
  /** 전직별 명성 상위 몇 명까지 표본에 넣을지다. */
  topCount?: number
  /** 이 시각부터 받은 스킬 스타일만 센다. */
  fetchedFrom?: Date
  /** 이 시각보다 이르게 받은 스킬 스타일만 센다. */
  fetchedBefore?: Date
}

export type JobSkillAdoption = {
  minFame: number | null
  sampleSize: number
  skills: SkillAdoption[]
  evolutions: SkillSelectionCount[]
  enhancements: SkillSelectionCount[]
  /** 체인 값을 받은 표본 수다. 4칸을 모두 비운 캐릭터도 센다. */
  chainSampleSize: number
  chains: SkillChainCount[]
}

const SKILL_CHAIN_TOP_COUNT = 5

function selectionCountsSql(column: 'evolutions' | 'enhancements'): Prisma.Sql {
  const selections = Prisma.raw(column)

  return Prisma.sql`
    SELECT COALESCE(jsonb_agg(jsonb_build_object('name', name, 'type1', type1, 'type2', type2) ORDER BY name), '[]'::jsonb)
    FROM (
      SELECT selection->>'name' AS name,
        count(*) FILTER (WHERE (selection->>'type')::int = 1)::int AS type1,
        count(*) FILTER (WHERE (selection->>'type')::int = 2)::int AS type2
      FROM styles CROSS JOIN jsonb_array_elements(styles.${selections}) AS selection
      GROUP BY 1
    ) counted`
}

// 칸의 순서까지 같은 체인을 한 조합으로 센다. 수가 같으면 체인 값 순으로 놓아 실행마다 순위가 바뀌지 않게 한다.
function chainCountsSql(): Prisma.Sql {
  return Prisma.sql`
    SELECT COALESCE(jsonb_agg(jsonb_build_object('skills', chain, 'count', count) ORDER BY count DESC, chain), '[]'::jsonb)
    FROM (
      SELECT chain, count(*)::int AS count
      FROM styles
      WHERE chain IS NOT NULL
        AND EXISTS (SELECT 1 FROM jsonb_array_elements(chain) AS slot WHERE slot <> 'null'::jsonb)
      GROUP BY chain
      ORDER BY count DESC, chain
      LIMIT ${SKILL_CHAIN_TOP_COUNT}
    ) counted`
}

function fetchedAtCondition({ fetchedFrom, fetchedBefore }: SkillAdoptionSampleFilter): Prisma.Sql {
  const from =
    fetchedFrom !== undefined ? Prisma.sql`AND style.fetched_at >= ${fetchedFrom}` : Prisma.empty
  const before =
    fetchedBefore !== undefined ? Prisma.sql`AND style.fetched_at < ${fetchedBefore}` : Prisma.empty

  return Prisma.sql`${from} ${before}`
}

// styles(skills, evolutions, enhancements, chain)의 스킬별 레벨 수다.
const skillLevelsSql = Prisma.sql`
    skill_levels AS (
      SELECT skill->>'name' AS name, (skill->>'level')::int AS level, count(*)::int AS count
      FROM styles CROSS JOIN jsonb_array_elements(styles.skills) AS skill
      GROUP BY 1, 2
    )`

// FROM 없는 SELECT의 열이라 styles가 비어도 한 행이 나온다.
function adoptionColumnsSql(): Prisma.Sql {
  return Prisma.sql`
      (SELECT count(*)::int FROM styles) AS "sampleSize",
      (
        SELECT COALESCE(jsonb_agg(jsonb_build_object('name', name, 'learned', learned, 'levels', levels) ORDER BY name), '[]'::jsonb)
        FROM (
          SELECT name, sum(count)::int AS learned, jsonb_agg(jsonb_build_array(level, count) ORDER BY level) AS levels
          FROM skill_levels
          GROUP BY name
        ) learned_skills
      ) AS skills,
      (${selectionCountsSql('evolutions')}) AS evolutions,
      (${selectionCountsSql('enhancements')}) AS enhancements,
      (SELECT count(*)::int FROM styles WHERE chain IS NOT NULL) AS "chainSampleSize",
      (${chainCountsSql()}) AS chains`
}

export async function readJobSkillAdoption(
  client: DatabaseClient,
  query: JobSkillAdoptionQuery,
  filter: SkillAdoptionSampleFilter = {}
): Promise<JobSkillAdoption> {
  // 전직을 바꾼 뒤 아직 다시 받지 않은 캐릭터는 예전 전직의 스킬이 남아 있어 뺀다.
  const [adoption] = await client.$queryRaw<JobSkillAdoption[]>`
    WITH sample AS (${skillStyleSampleSql(query, filter)}),
    styles AS (
      SELECT style.skills, style.evolutions, style.enhancements, style.chain
      FROM sample
      JOIN character_skill_styles style
        ON style.server_id = sample.server_id
        AND style.character_id = sample.character_id
        AND style.job_id = ${query.jobId}
        AND style.job_grow_id = ${query.jobGrowId}
        ${fetchedAtCondition(filter)}
    ),
    ${skillLevelsSql}
    SELECT
      (SELECT min(fame) FROM sample) AS "minFame",
      ${adoptionColumnsSql()}`

  return adoption
}

export type SkillAdoptionStyle = Pick<
  CharacterSkillStyleInput,
  'skills' | 'evolutions' | 'enhancements' | 'chain'
>

export async function readSkillAdoptionOfStyles(
  client: DatabaseClient,
  styles: readonly SkillAdoptionStyle[]
): Promise<Omit<JobSkillAdoption, 'minFame'>> {
  const rows = JSON.stringify(
    styles.map(({ skills, evolutions, enhancements, chain }) => ({
      skills,
      evolutions,
      enhancements,
      chain
    }))
  )
  const [adoption] = await client.$queryRaw<Omit<JobSkillAdoption, 'minFame'>[]>`
    WITH styles AS (
      SELECT style.skills, style.evolutions, style.enhancements, style.chain
      FROM jsonb_to_recordset(${rows}::jsonb)
        AS style(skills jsonb, evolutions jsonb, enhancements jsonb, chain jsonb)
    ),
    ${skillLevelsSql}
    SELECT ${adoptionColumnsSql()}`

  return adoption
}

export type JobSkillAdoptionSnapshot = JobSkillAdoptionQuery & {
  computedAt: Date
  adoption: JobSkillAdoption
}

function storedRole(role: MaleCrusaderRole | undefined): string {
  if (role === undefined) {
    return 'all'
  }

  return role
}

export async function readFamedJobGrows(client: DatabaseClient): Promise<SkillStyleSampleJob[]> {
  return client.$queryRaw<SkillStyleSampleJob[]>`
    SELECT DISTINCT "job_id" AS "jobId", "job_grow_id" AS "jobGrowId"
    FROM "characters"
    WHERE "job_id" IS NOT NULL AND "job_grow_id" IS NOT NULL AND "fame" IS NOT NULL
      AND ${awakenedSql}
    ORDER BY 1, 2`
}

export async function saveJobSkillAdoption(
  client: DatabaseClient,
  { jobId, jobGrowId, role, computedAt, adoption }: JobSkillAdoptionSnapshot
): Promise<void> {
  const key = { jobId, jobGrowId, role: storedRole(role) }
  const values = { computedAt, ...adoption }
  await client.jobSkillAdoptionSnapshot.upsert({
    where: { jobId_jobGrowId_role: key },
    create: { ...key, ...values },
    update: values
  })
}

export type SkillAdoptionDateSnapshots = {
  /** `YYYY-MM-DD` 날짜다. */
  snapshotDate: string
  snapshots: JobSkillAdoptionSnapshot[]
}

// 같은 날짜로 다시 저장하면 그 날짜의 행만 새 결과로 바꾸고, 도중에 실패하면 지난 행을 남긴다.
export async function replaceSkillAdoptionDateSnapshots(
  client: DatabaseClient,
  { snapshotDate, snapshots }: SkillAdoptionDateSnapshots
): Promise<void> {
  const date = new Date(`${snapshotDate}T00:00:00Z`)
  const rows = snapshots.map(({ jobId, jobGrowId, role, computedAt, adoption }) => {
    const stored = storedRole(role)

    return { snapshotDate: date, jobId, jobGrowId, role: stored, computedAt, ...adoption }
  })

  await client.$transaction([
    client.skillAdoptionDateSnapshot.deleteMany({ where: { snapshotDate: date } }),
    client.skillAdoptionDateSnapshot.createMany({ data: rows })
  ])
}

export type SkillAdoptionDateQuery = JobSkillAdoptionQuery & {
  /** `YYYY-MM-DD` 날짜다. */
  snapshotDate: string
}

export async function readSkillAdoptionDateSnapshot(
  client: DatabaseClient,
  { snapshotDate, jobId, jobGrowId, role }: SkillAdoptionDateQuery
): Promise<JobSkillAdoptionSnapshot | null> {
  const [row] = await client.$queryRaw<(JobSkillAdoption & { computedAt: Date })[]>`
    SELECT computed_at AS "computedAt", min_fame AS "minFame", sample_size AS "sampleSize",
      skills, evolutions, enhancements, chain_sample_size AS "chainSampleSize", chains
    FROM skill_adoption_snapshots
    WHERE snapshot_date = ${snapshotDate}::date
      AND job_id = ${jobId} AND job_grow_id = ${jobGrowId} AND role = ${storedRole(role)}`

  if (row === undefined) {
    return null
  }

  const { computedAt, ...adoption } = row

  return { jobId, jobGrowId, role, computedAt, adoption }
}

export async function deleteJobSkillAdoptionComputedBefore(
  client: DatabaseClient,
  before: Date
): Promise<number> {
  const { count } = await client.jobSkillAdoptionSnapshot.deleteMany({
    where: { computedAt: { lt: before } }
  })

  return count
}

export async function readJobSkillAdoptionSnapshot(
  client: DatabaseClient,
  { jobId, jobGrowId, role }: JobSkillAdoptionQuery
): Promise<JobSkillAdoptionSnapshot | null> {
  const [row] = await client.$queryRaw<(JobSkillAdoption & { computedAt: Date })[]>`
    SELECT computed_at AS "computedAt", min_fame AS "minFame", sample_size AS "sampleSize",
      skills, evolutions, enhancements, chain_sample_size AS "chainSampleSize", chains
    FROM job_skill_adoption
    WHERE job_id = ${jobId} AND job_grow_id = ${jobGrowId} AND role = ${storedRole(role)}`
  if (row === undefined) {
    return null
  }
  const { computedAt, ...adoption } = row

  return { jobId, jobGrowId, role, computedAt, adoption }
}
