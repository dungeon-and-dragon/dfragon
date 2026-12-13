import { awakenedSql } from './awakened.js'
import type { CharacterScoreKind } from './character-score.js'
import type { DatabaseClient } from './client.js'
import { Prisma } from './generated/prisma/client.js'
import type { TimelineCharacter } from './timeline.js'

export type ContentClearKind = 'raid' | 'challenge' | 'legion'

export type ContentClearInput = {
  contentId: string
  kind: ContentClearKind
  serverId: string
  characterId: string
  clearedAt: Date
  weekStart: Date
  ratio: number | null
}

export type ClearPopulationJob = {
  jobId: string | null
  jobGrowId: string | null
  jobName: string | null
  jobGrowName: string | null
  count: number
}

export type ContentClearPopulationInput = {
  contentId: string
  weekStart: Date
  population: number
  adventurePopulation: number
  minFame: number | null
  jobs: readonly ClearPopulationJob[]
  collectedAt: Date
  closed: boolean
}

export type ClearPopulationCharacter = {
  serverId: string
  characterId: string
  maxFame: number
  jobId: string | null
  jobGrowId: string | null
  jobName: string | null
  jobGrowName: string | null
}

function toColumns(clears: readonly ContentClearInput[]) {
  return {
    contentIds: clears.map(({ contentId }) => contentId),
    serverIds: clears.map(({ serverId }) => serverId),
    characterIds: clears.map(({ characterId }) => characterId),
    weekStarts: clears.map(({ weekStart }) => weekStart),
    clearedAts: clears.map(({ clearedAt }) => clearedAt),
    ratios: clears.map(({ ratio }) => ratio)
  }
}

// 점수는 지금 점수와 같은 종류, 엔진 버전의 이력 가운데 최고치를 쓴다. 클리어 뒤 장비를 갈아 낀 상태로 계산한 점수가
// 클리어 점수에 남지 않게 하고, 엔진 버전이 다른 점수는 기준이 달라 섞지 않는다.
function bestScoreJoinSql(character: string, score: string): Prisma.Sql {
  const characterAlias = Prisma.raw(character)
  const scoreAlias = Prisma.raw(score)

  return Prisma.sql`
    LEFT JOIN LATERAL (
      SELECT max(history.score) AS score
      FROM "character_score_history" AS history
      JOIN "score_engines" AS history_engine ON history_engine.id = history.engine_id
      WHERE history.server_id = ${characterAlias}.server_id
        AND history.character_id = ${characterAlias}.character_id
        AND history.kind = ${scoreAlias}.kind
        AND history_engine.package = ${scoreAlias}.engine_package
        AND history_engine.rules_rev = ${scoreAlias}.engine_rules_rev
        AND history_engine.bundle_id = ${scoreAlias}.engine_bundle_id
        AND history.approximate_source IS NOT DISTINCT FROM ${scoreAlias}.approximate_source
    ) AS best_score ON TRUE`
}

// 점수 구간은 클리어할 때의 장비를 찾으려고 엔진 버전과 근사 방식에 상관없이 같은 종류 이력의 최고치를 쓴다.
// 클리어 뒤 장비를 바꾼 캐릭터는 엔진 버전이 바뀌거나 근사값으로 덮이면 같은 기준의 이력에 예전 점수가 남지 않는다.
function bestScoreOfKindJoinSql(character: string, score: string): Prisma.Sql {
  const characterAlias = Prisma.raw(character)
  const scoreAlias = Prisma.raw(score)

  return Prisma.sql`
    LEFT JOIN LATERAL (
      SELECT max(history.score) AS score
      FROM "character_score_history" AS history
      WHERE history.server_id = ${characterAlias}.server_id
        AND history.character_id = ${characterAlias}.character_id
        AND history.kind = ${scoreAlias}.kind
    ) AS best_score ON TRUE`
}

// 클리어를 처음 저장할 때만 그 시점 캐릭터의 최고 명성과 점수를 복사한다. 아래 ON CONFLICT 갱신은 이 칸을 바꾸지 않아,
// 그 뒤 명성이나 점수가 바뀌거나 같은 기록을 다시 저장해도 복사한 값은 그대로이고, 비어 있던 지난 행도 채우지 않는다.
const snapshotColumns = Prisma.sql`
  "max_fame", "score", "score_kind", "score_engine_package", "score_engine_rules_rev", "score_engine_bundle_id"`
const snapshotValues = Prisma.sql`
  copied_character.max_fame, GREATEST(copied_score.score, best_score.score), copied_score.kind,
  copied_score.engine_package, copied_score.engine_rules_rev, copied_score.engine_bundle_id`
const snapshotJoins = Prisma.sql`
  LEFT JOIN "characters" AS copied_character
    ON copied_character.server_id = clear.server_id AND copied_character.character_id = clear.character_id
  LEFT JOIN "character_scores" AS copied_score
    ON copied_score.server_id = clear.server_id AND copied_score.character_id = clear.character_id
  ${bestScoreJoinSql('clear', 'copied_score')}`

// 한 INSERT 안에서 같은 행을 두 번 고치면 PostgreSQL이 거절하므로 DISTINCT ON으로 가장 이른 클리어만 남긴다.
// 이미 있는 행도 더 이른 클리어가 들어올 때만 바꿔, 같은 기록을 어떤 순서로 다시 저장해도 결과가 같다.
async function recordWeeklyClears(
  client: DatabaseClient,
  clears: readonly ContentClearInput[]
): Promise<void> {
  const { contentIds, serverIds, characterIds, weekStarts, clearedAts, ratios } = toColumns(clears)
  const kinds = clears.map(({ kind }) => kind)

  await client.$executeRaw`
    INSERT INTO "content_clears"
      ("content_id", "kind", "server_id", "character_id", "week_start", "cleared_at", "ratio", ${snapshotColumns})
    SELECT
      clear.content_id, clear.kind, clear.server_id, clear.character_id, clear.week_start, clear.cleared_at,
      clear.ratio, ${snapshotValues}
    FROM (
      SELECT DISTINCT ON (content_id, server_id, character_id, week_start) *
      FROM unnest(
        ${contentIds}::text[], ${kinds}::text[], ${serverIds}::text[], ${characterIds}::text[],
        ${weekStarts}::timestamptz[], ${clearedAts}::timestamptz[], ${ratios}::int[]
      ) AS clear(content_id, kind, server_id, character_id, week_start, cleared_at, ratio)
      ORDER BY content_id, server_id, character_id, week_start, cleared_at
    ) AS clear
    ${snapshotJoins}
    ON CONFLICT ("content_id", "server_id", "character_id", "week_start") DO UPDATE SET
      "cleared_at" = EXCLUDED."cleared_at",
      "ratio" = EXCLUDED."ratio"
    WHERE "content_clears"."cleared_at" > EXCLUDED."cleared_at"`
}

async function recordChallengeClears(
  client: DatabaseClient,
  clears: readonly ContentClearInput[]
): Promise<void> {
  const { contentIds, serverIds, characterIds, weekStarts, clearedAts, ratios } = toColumns(clears)

  await client.$executeRaw`
    INSERT INTO "content_clears"
      ("content_id", "kind", "server_id", "character_id", "week_start", "cleared_at", "ratio", ${snapshotColumns})
    SELECT
      clear.content_id, 'challenge', clear.server_id, clear.character_id, clear.week_start, clear.cleared_at,
      clear.ratio, ${snapshotValues}
    FROM (
      SELECT DISTINCT ON (content_id, server_id, character_id) *
      FROM unnest(
        ${contentIds}::text[], ${serverIds}::text[], ${characterIds}::text[],
        ${weekStarts}::timestamptz[], ${clearedAts}::timestamptz[], ${ratios}::int[]
      ) AS clear(content_id, server_id, character_id, week_start, cleared_at, ratio)
      ORDER BY content_id, server_id, character_id, cleared_at
    ) AS clear
    ${snapshotJoins}
    ON CONFLICT ("content_id", "server_id", "character_id") WHERE "kind" = 'challenge' DO UPDATE SET
      "week_start" = EXCLUDED."week_start",
      "cleared_at" = EXCLUDED."cleared_at",
      "ratio" = EXCLUDED."ratio"
    WHERE "content_clears"."cleared_at" > EXCLUDED."cleared_at"`
}

export async function recordContentClears(
  client: DatabaseClient,
  clears: readonly ContentClearInput[]
): Promise<void> {
  const weekly = clears.filter(({ kind }) => kind !== 'challenge')
  const challenges = clears.filter(({ kind }) => kind === 'challenge')
  if (weekly.length > 0) {
    await recordWeeklyClears(client, weekly)
  }

  if (challenges.length > 0) {
    await recordChallengeClears(client, challenges)
  }
}

export type LegionClearWeek = {
  contentId: string
  name: string
  weekStart: Date
  copySnapshot: boolean
}

const emptySnapshotValues = Prisma.sql`NULL, NULL, NULL, NULL, NULL, NULL`

// 레기온 클리어는 clear_records에 이미 있어 Neople을 다시 부르지 않고 그 주 기록에서 캐릭터마다 가장 이른 클리어를 옮긴다.
export async function recordLegionContentClears(
  client: DatabaseClient,
  { contentId, name, weekStart, copySnapshot }: LegionClearWeek
): Promise<void> {
  const values = copySnapshot ? snapshotValues : emptySnapshotValues
  const joins = copySnapshot ? snapshotJoins : Prisma.empty

  await client.$executeRaw`
    INSERT INTO "content_clears"
      ("content_id", "kind", "server_id", "character_id", "week_start", "cleared_at", "ratio", ${snapshotColumns})
    SELECT
      ${contentId}, 'legion', clear.server_id, clear.character_id, clear.week_start, clear.cleared_at,
      NULL, ${values}
    FROM (
      SELECT DISTINCT ON (server_id, character_id) server_id, character_id, week_start, cleared_at
      FROM "clear_records"
      WHERE kind = 'legion' AND name = ${name} AND week_start = ${weekStart}
      ORDER BY server_id, character_id, cleared_at
    ) AS clear
    ${joins}
    ON CONFLICT ("content_id", "server_id", "character_id", "week_start") DO UPDATE SET
      "cleared_at" = EXCLUDED."cleared_at"
    WHERE "content_clears"."cleared_at" > EXCLUDED."cleared_at"`
}

// 새로 쌓인 주는 통계에 없어 planner가 그 주를 한 행으로 보고, 이전 주 EXISTS가 pkey 대신 주 index를 훑어 끝나지 않는다.
// 수억 행 table이라 autoanalyze가 한참 뒤에 돌아, 마감한 주를 집계하기 전에 통계를 다시 모은다.
export async function analyzeContentClears(client: DatabaseClient): Promise<void> {
  await client.$executeRaw`ANALYZE "content_clears"`
}

// 마감한 주의 분모는 나중에 다시 저장해도 바뀌지 않는다.
export async function recordContentClearPopulation(
  client: DatabaseClient,
  population: ContentClearPopulationInput
): Promise<void> {
  const {
    contentId,
    weekStart,
    population: size,
    adventurePopulation,
    minFame,
    jobs,
    collectedAt,
    closed
  } = population

  await client.$executeRaw`
    INSERT INTO "content_clear_populations"
      ("content_id", "week_start", "population", "adventure_population", "min_fame", "jobs",
       "collected_at", "closed")
    VALUES (
      ${contentId}, ${weekStart}, ${size}, ${adventurePopulation}, ${minFame},
      ${JSON.stringify(jobs)}::jsonb, ${collectedAt}, ${closed}
    )
    ON CONFLICT ("content_id", "week_start") DO UPDATE SET
      "population" = EXCLUDED."population",
      "adventure_population" = EXCLUDED."adventure_population",
      "min_fame" = EXCLUDED."min_fame",
      "jobs" = EXCLUDED."jobs",
      "collected_at" = EXCLUDED."collected_at",
      "closed" = EXCLUDED."closed"
    WHERE NOT "content_clear_populations"."closed"`
}

export type ContentClearCollectionProgress = {
  startedAt: Date
  done: number
}

// 수집이 끝나기 전까지만 행이 있어, 다시 시작한 수집이 같은 시작 시각과 처리한 캐릭터 수로 이어 받는다.
export async function readContentClearCollection(
  client: DatabaseClient
): Promise<ContentClearCollectionProgress | undefined> {
  const progress = await client.contentClearCollection.findFirst({
    orderBy: { startedAt: 'asc' },
    select: { startedAt: true, done: true }
  })

  if (progress === null) {
    return undefined
  }

  return progress
}

export async function startContentClearCollection(
  client: DatabaseClient,
  startedAt: Date
): Promise<void> {
  await client.contentClearCollection.create({ data: { startedAt } })
}

export async function recordContentClearCollectionProgress(
  client: DatabaseClient,
  progress: ContentClearCollectionProgress
): Promise<void> {
  const { startedAt, done } = progress
  await client.contentClearCollection.update({ where: { startedAt }, data: { done } })
}

export async function finishContentClearCollection(
  client: DatabaseClient,
  startedAt: Date
): Promise<void> {
  await client.contentClearCollection.deleteMany({ where: { startedAt } })
}

export type PopulationActivity = 'active-only' | 'include-inactive'

// 최고 명성 index로 하한 이상만 읽는다. 같은 최고 명성은 서버, 캐릭터 순이라 다시 읽어도 순서가 같다.
export function readClearPopulation(
  client: DatabaseClient,
  minMaxFame: number,
  activity: PopulationActivity
): Promise<ClearPopulationCharacter[]> {
  const activeOnly =
    activity === 'active-only' ? Prisma.sql`AND inactive_since IS NULL` : Prisma.empty

  return client.$queryRaw<ClearPopulationCharacter[]>`
    SELECT
      server_id AS "serverId",
      character_id AS "characterId",
      max_fame AS "maxFame",
      job_id AS "jobId",
      job_grow_id AS "jobGrowId",
      job_name AS "jobName",
      job_grow_name AS "jobGrowName"
    FROM characters
    WHERE max_fame >= ${minMaxFame} ${activeOnly}
    ORDER BY max_fame DESC, server_id, character_id`
}

export type ClearPopulationSelection = {
  minMaxFame: number
  activity: PopulationActivity
}

export type ClearPopulationPage = {
  after: TimelineCharacter | undefined
  skip: number
  limit: number
}

// 眞 각성 전 캐릭터는 클리어 집계에 드러내지 않으므로 클리어도 모으지 않는다.
function populationWhereSql({ minMaxFame, activity }: ClearPopulationSelection): Prisma.Sql {
  const activeOnly =
    activity === 'active-only' ? Prisma.sql`AND inactive_since IS NULL` : Prisma.empty

  return Prisma.sql`max_fame >= ${minMaxFame} AND ${awakenedSql} ${activeOnly}`
}

// 수집이 도는 동안 최고 명성이 올라도 읽는 위치가 바뀌지 않게 서버, 캐릭터 순으로 읽는다.
export function readClearPopulationPage(
  client: DatabaseClient,
  selection: ClearPopulationSelection,
  { after, skip, limit }: ClearPopulationPage
): Promise<TimelineCharacter[]> {
  const afterSql =
    after !== undefined
      ? Prisma.sql`AND (server_id, character_id) > (${after.serverId}, ${after.characterId})`
      : Prisma.empty

  return client.$queryRaw<TimelineCharacter[]>`
    SELECT server_id AS "serverId", character_id AS "characterId"
    FROM characters
    WHERE ${populationWhereSql(selection)} ${afterSql}
    ORDER BY server_id, character_id
    OFFSET ${skip}
    LIMIT ${limit}`
}

export async function countClearPopulation(
  client: DatabaseClient,
  selection: ClearPopulationSelection
): Promise<number> {
  const [row] = await client.$queryRaw<{ count: number }[]>`
    SELECT count(*)::int AS count FROM characters WHERE ${populationWhereSql(selection)}`

  if (row === undefined) {
    return 0
  }

  return row.count
}

export function readClearPopulationJobs(
  client: DatabaseClient,
  minMaxFame: number
): Promise<ClearPopulationJob[]> {
  return client.$queryRaw<ClearPopulationJob[]>`
    SELECT
      job_id AS "jobId",
      job_grow_id AS "jobGrowId",
      min(job_name) AS "jobName",
      min(job_grow_name) AS "jobGrowName",
      count(*)::int AS count
    FROM characters
    WHERE max_fame >= ${minMaxFame} AND ${awakenedSql}
    GROUP BY job_id, job_grow_id`
}

// 클리어 모험단 분포와 같이 모험단 이름으로 센다.
export async function countClearPopulationAdventures(
  client: DatabaseClient,
  minMaxFame: number
): Promise<number> {
  const [row] = await client.$queryRaw<{ count: number }[]>`
    SELECT count(DISTINCT a.name)::int AS count
    FROM adventures a
    WHERE a.id IN (
      SELECT adventure_id FROM characters WHERE max_fame >= ${minMaxFame} AND ${awakenedSql}
    )`

  if (row === undefined) {
    return 0
  }

  return row.count
}

export type StoredClearPopulation = {
  contentId: string
  weekStart: Date
  population: number
  adventurePopulation: number | null
  minFame: number | null
  jobs: ClearPopulationJob[]
  collectedAt: Date
  closed: boolean
}

export type ClearWeekRatioCount = {
  contentId: string
  weekStart: Date
  ratio: number | null
  cleared: number
}

export type ClearAdventureSize = {
  characters: number
  adventures: number
}

export type ClearWeekSelection = {
  contentId: string
  kind: ContentClearKind
  weekStart: Date
}

// 수집은 클리어 기록을 다 저장한 뒤 분모를 저장하므로, 분모의 마지막 수집 시각이 바뀌면 집계가 바뀐 것이다.
export async function readContentClearCollectedAt(client: DatabaseClient): Promise<Date | null> {
  const [row] = await client.$queryRaw<{ collectedAt: Date | null }[]>`
    SELECT max(collected_at) AS "collectedAt" FROM content_clear_populations`

  if (row === undefined) {
    return null
  }

  return row.collectedAt
}

export function readContentClearPopulations(
  client: DatabaseClient
): Promise<StoredClearPopulation[]> {
  return client.$queryRaw<StoredClearPopulation[]>`
    SELECT
      content_id AS "contentId",
      week_start AS "weekStart",
      population,
      adventure_population AS "adventurePopulation",
      min_fame AS "minFame",
      jobs,
      collected_at AS "collectedAt",
      closed
    FROM content_clear_populations
    ORDER BY content_id, week_start`
}

// 챌린지는 캐릭터당 처음 깬 주의 한 행이라 주별 수는 그 주에 새로 깬 수다.
export function readContentClearWeekRatioCounts(
  client: DatabaseClient
): Promise<ClearWeekRatioCount[]> {
  return client.$queryRaw<ClearWeekRatioCount[]>`
    SELECT
      content_id AS "contentId",
      week_start AS "weekStart",
      ratio,
      count(*)::int AS cleared
    FROM content_clears
    GROUP BY content_id, week_start, ratio
    ORDER BY content_id, week_start, ratio NULLS FIRST`
}

// 레이드는 그 주에 깬 캐릭터, 챌린지는 출시부터 그 주 끝까지 깬 캐릭터를 센다.
function selectedClearsSql({ contentId, kind, weekStart }: ClearWeekSelection): Prisma.Sql {
  const week =
    kind === 'challenge'
      ? Prisma.sql`clear.week_start <= ${weekStart}`
      : Prisma.sql`clear.week_start = ${weekStart}`

  return Prisma.sql`clear.content_id = ${contentId} AND ${week}`
}

// 캐릭터 행이 없는 클리어는 혼자인 모험단으로 세어 분포의 캐릭터 합이 클리어 수와 같게 한다.
export function readContentClearAdventureSizes(
  client: DatabaseClient,
  selection: ClearWeekSelection
): Promise<ClearAdventureSize[]> {
  return client.$queryRaw<ClearAdventureSize[]>`
    SELECT characters, count(*)::int AS adventures
    FROM (
      SELECT count(*)::int AS characters
      FROM content_clears clear
      LEFT JOIN characters c
        ON c.server_id = clear.server_id AND c.character_id = clear.character_id
      LEFT JOIN adventures a ON a.id = c.adventure_id
      WHERE ${selectedClearsSql(selection)}
      GROUP BY coalesce('adventure/' || a.name, 'character/' || clear.server_id || '/' || clear.character_id)
    ) adventure
    GROUP BY characters
    ORDER BY characters`
}

export type ClearFameQuantiles = {
  characters: number
  quantiles: number[] | null
  max: number | null
}

export type ClearFameSample = ClearFameQuantiles & { contentId: string }

export type ClearJobFameSample = ClearFameSample & {
  jobId: string | null
  jobGrowId: string | null
  jobName: string | null
  jobGrowName: string | null
  cleared: number
}

export type ClearTimeCount = {
  weekday: number
  hour: number
  cleared: number
}

// 모든 컨텐츠를 한 주로 고른다. 레이드는 그 주에 깬 캐릭터, 챌린지는 출시부터 그 주 끝까지 깬 캐릭터다.
function weekClearsSql(weekStart: Date): Prisma.Sql {
  return Prisma.sql`(
    (clear.kind = 'raid' AND clear.week_start = ${weekStart})
    OR (clear.kind = 'challenge' AND clear.week_start <= ${weekStart})
  )`
}

// 클리어할 때 복사한 명성을 먼저 쓰고, 복사 칸이 생기기 전에 저장한 행은 캐릭터의 지금 최고 명성을 쓴다.
const clearFameSql = Prisma.sql`coalesce(clear.max_fame, c.max_fame)`

// quantiles는 5%, 25%, 50%, 75%, 95% 순이다. percentile_disc는 저장된 명성 가운데 하나를 고르고,
// 명성이 없는 캐릭터는 분위수와 characters에서 빠진다.
const fameSampleColumnsSql = fameSampleColumns(Prisma.sql`TRUE`)

function fameSampleColumns(included: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`
  count(${clearFameSql}) FILTER (WHERE ${included})::int AS characters,
  percentile_disc(ARRAY[0.05, 0.25, 0.5, 0.75, 0.95]) WITHIN GROUP (ORDER BY ${clearFameSql})
    FILTER (WHERE ${included}) AS quantiles,
  max(${clearFameSql}) FILTER (WHERE ${included}) AS max`
}

export function readContentClearFames(
  client: DatabaseClient,
  weekStart: Date
): Promise<ClearFameSample[]> {
  return client.$queryRaw<ClearFameSample[]>`
    SELECT clear.content_id AS "contentId", ${fameSampleColumnsSql}
    FROM content_clears clear
    LEFT JOIN characters c
      ON c.server_id = clear.server_id AND c.character_id = clear.character_id
    WHERE ${weekClearsSql(weekStart)}
    GROUP BY clear.content_id`
}

function readJobFames(
  client: DatabaseClient,
  where: Prisma.Sql,
  minFame: number | undefined = undefined
): Promise<ClearJobFameSample[]> {
  const included =
    minFame !== undefined ? Prisma.sql`${clearFameSql} >= ${minFame}` : Prisma.sql`TRUE`

  return client.$queryRaw<ClearJobFameSample[]>`
    SELECT
      clear.content_id AS "contentId",
      c.job_id AS "jobId",
      c.job_grow_id AS "jobGrowId",
      c.job_name AS "jobName",
      c.job_grow_name AS "jobGrowName",
      count(*)::int AS cleared,
      ${fameSampleColumns(included)}
    FROM content_clears clear
    LEFT JOIN characters c
      ON c.server_id = clear.server_id AND c.character_id = clear.character_id
    WHERE ${where}
    GROUP BY clear.content_id, c.job_id, c.job_grow_id, c.job_name, c.job_grow_name`
}

export function readContentClearJobFames(
  client: DatabaseClient,
  weekStart: Date
): Promise<ClearJobFameSample[]> {
  return readJobFames(client, weekClearsSql(weekStart))
}

export function readSelectedContentClearJobFames(
  client: DatabaseClient,
  selection: ClearWeekSelection,
  minFame?: number
): Promise<ClearJobFameSample[]> {
  return readJobFames(client, selectedClearsSql(selection), minFame)
}

function readClearTimes(client: DatabaseClient, where: Prisma.Sql): Promise<ClearTimeCount[]> {
  return client.$queryRaw<ClearTimeCount[]>`
    SELECT
      extract(isodow FROM clear.cleared_at AT TIME ZONE 'Asia/Seoul')::int AS weekday,
      extract(hour FROM clear.cleared_at AT TIME ZONE 'Asia/Seoul')::int AS hour,
      count(*)::int AS cleared
    FROM content_clears clear
    WHERE ${where}
    GROUP BY 1, 2`
}

export function readContentClearRaidTimes(
  client: DatabaseClient,
  weekStart: Date
): Promise<ClearTimeCount[]> {
  return readClearTimes(client, Prisma.sql`clear.kind = 'raid' AND clear.week_start = ${weekStart}`)
}

export function readSelectedContentClearTimes(
  client: DatabaseClient,
  selection: ClearWeekSelection
): Promise<ClearTimeCount[]> {
  return readClearTimes(client, selectedClearsSql(selection))
}

export type ClearFirstWeekCount = {
  weekStart: Date
  characters: number
}

export type ClearFameBandCount = {
  fame: number
  population: number
  cleared: number
}

export type ClearWeekComparison = {
  contentId: string
  weekStart: Date
  previousWeekStart: Date
}

export type ClearWeekGroup = 'both' | 'left' | 'returned' | 'first'

export type ClearWeekGroupSample = ClearFameQuantiles & {
  group: ClearWeekGroup
  cleared: number
}

export type ClearWeekMoveSelection = {
  hardContentId: string
  normalContentId: string
  raidName: string
  matchingModeNames: readonly string[]
  weekStart: Date
  previousWeekStart: Date
}

export type ClearWeekMoveFrom = 'hard' | 'normal' | 'matching' | 'returned' | 'first'

export type ClearWeekMoveTo = 'hard' | 'normal' | 'matching' | 'left'

export type ClearWeekMoveCount = {
  from: ClearWeekMoveFrom
  to: ClearWeekMoveTo
  characters: number
}

export type ClearStreakCount = {
  weeks: number
  characters: number
}

export function readContentClearFirstWeeks(
  client: DatabaseClient,
  contentId: string
): Promise<ClearFirstWeekCount[]> {
  return client.$queryRaw<ClearFirstWeekCount[]>`
    SELECT first_week AS "weekStart", count(*)::int AS characters
    FROM (
      SELECT min(week_start) AS first_week
      FROM content_clears
      WHERE content_id = ${contentId}
      GROUP BY server_id, character_id
    ) first_clear
    GROUP BY first_week
    ORDER BY first_week`
}

// 명성 구간의 캐릭터 수는 지난 주를 골라도 저장된 스냅샷이 없어 지금 최고 명성으로 센다.
// 클리어 수도 같은 기준으로 세야 구간의 클리어율이 분모를 넘지 않는다.
export function readContentClearFameBands(
  client: DatabaseClient,
  selection: ClearWeekSelection,
  minFame: number
): Promise<ClearFameBandCount[]> {
  return client.$queryRaw<ClearFameBandCount[]>`
    WITH population AS (
      SELECT (max_fame / 2000) * 2000 AS fame, count(*)::int AS population
      FROM characters
      WHERE max_fame >= ${minFame} AND ${awakenedSql}
      GROUP BY 1
    ),
    cleared AS (
      SELECT (c.max_fame / 2000) * 2000 AS fame, count(*)::int AS cleared
      FROM content_clears clear
      JOIN characters c
        ON c.server_id = clear.server_id AND c.character_id = clear.character_id
      WHERE ${selectedClearsSql(selection)} AND c.max_fame IS NOT NULL
      GROUP BY 1
    )
    SELECT
      fame,
      coalesce(population.population, 0) AS population,
      coalesce(cleared.cleared, 0) AS cleared
    FROM population
    FULL JOIN cleared USING (fame)
    ORDER BY fame`
}

const snapshotColumnsSql = Prisma.sql`
  server_id, character_id, max_fame, score_kind, score,
  score_engine_package, score_engine_rules_rev, score_engine_bundle_id`

// 이탈은 지난주에만, 복귀는 이번 주에만 깼고 지난주 전에 깬 적이 있는 캐릭터, 첫 클리어는 이번 주가 처음인 캐릭터다.
// 이탈은 지난주 행의 명성과 점수를, 나머지는 이번 주 행의 명성과 점수를 쓴다.
function weekGroupsSql({
  contentId,
  weekStart,
  previousWeekStart
}: ClearWeekComparison): Prisma.Sql {
  const pickSql = (column: string) =>
    Prisma.sql`CASE WHEN current_week.server_id IS NULL
      THEN previous_week.${Prisma.raw(column)} ELSE current_week.${Prisma.raw(column)} END
      AS ${Prisma.raw(column)}`

  return Prisma.sql`
    current_week AS (
      SELECT ${snapshotColumnsSql}
      FROM content_clears
      WHERE content_id = ${contentId} AND week_start = ${weekStart}
    ),
    previous_week AS (
      SELECT ${snapshotColumnsSql}
      FROM content_clears
      WHERE content_id = ${contentId} AND week_start = ${previousWeekStart}
    ),
    grouped AS (
      SELECT
        server_id,
        character_id,
        CASE
          WHEN current_week.server_id IS NULL THEN 'left'
          WHEN previous_week.server_id IS NOT NULL THEN 'both'
          WHEN EXISTS (
            SELECT 1
            FROM content_clears earlier
            WHERE earlier.content_id = ${contentId}
              AND earlier.server_id = current_week.server_id
              AND earlier.character_id = current_week.character_id
              AND earlier.week_start < ${previousWeekStart}
          ) THEN 'returned'
          ELSE 'first'
        END AS "group",
        ${pickSql('max_fame')},
        ${pickSql('score_kind')},
        ${pickSql('score')},
        ${pickSql('score_engine_package')},
        ${pickSql('score_engine_rules_rev')},
        ${pickSql('score_engine_bundle_id')}
      FROM current_week
      FULL JOIN previous_week USING (server_id, character_id)
    )`
}

export function readContentClearWeekGroups(
  client: DatabaseClient,
  comparison: ClearWeekComparison
): Promise<ClearWeekGroupSample[]> {
  return client.$queryRaw<ClearWeekGroupSample[]>`
    WITH ${weekGroupsSql(comparison)}
    SELECT clear."group", count(*)::int AS cleared, ${fameSampleColumnsSql}
    FROM grouped clear
    LEFT JOIN characters c
      ON c.server_id = clear.server_id AND c.character_id = clear.character_id
    GROUP BY clear."group"`
}

// 한 주에 여러 단계를 깬 캐릭터는 하드, 일반, 싱글/매칭 순으로 앞 단계 하나로 센다. 두 주 모두 깨지 않은 캐릭터는 세지 않는다.
// 하드와 일반은 컨텐츠 클리어로, 컨텐츠가 없는 싱글/매칭은 레이드 클리어 기록의 modeName으로 읽는다.
export function readContentClearWeekMoves(
  client: DatabaseClient,
  {
    hardContentId,
    normalContentId,
    raidName,
    matchingModeNames,
    weekStart,
    previousWeekStart
  }: ClearWeekMoveSelection
): Promise<ClearWeekMoveCount[]> {
  const matchingRecordsSql = Prisma.sql`
    SELECT server_id, character_id, week_start
    FROM clear_records
    WHERE kind = 'raid' AND name = ${raidName} AND mode_name = ANY(${matchingModeNames}::text[])`

  const stageWeekSql = (week: Date) => Prisma.sql`
    SELECT server_id, character_id, max(stage_rank) AS stage_rank
    FROM (
      SELECT server_id, character_id, CASE WHEN content_id = ${hardContentId} THEN 3 ELSE 2 END AS stage_rank
      FROM content_clears
      WHERE content_id IN (${hardContentId}, ${normalContentId}) AND week_start = ${week}
      UNION ALL
      SELECT server_id, character_id, 1 AS stage_rank
      FROM (${matchingRecordsSql}) matching
      WHERE week_start = ${week}
    ) stage
    GROUP BY server_id, character_id`

  const stageOfSql = (week: string) => Prisma.sql`
    CASE ${Prisma.raw(week)}.stage_rank WHEN 3 THEN 'hard' WHEN 2 THEN 'normal' ELSE 'matching' END`

  return client.$queryRaw<ClearWeekMoveCount[]>`
    WITH current_week AS (${stageWeekSql(weekStart)}),
    previous_week AS (${stageWeekSql(previousWeekStart)}),
    moves AS (
      SELECT
        CASE
          WHEN previous_week.server_id IS NOT NULL THEN ${stageOfSql('previous_week')}
          WHEN EXISTS (
            SELECT 1
            FROM content_clears earlier
            WHERE earlier.content_id IN (${hardContentId}, ${normalContentId})
              AND earlier.server_id = current_week.server_id
              AND earlier.character_id = current_week.character_id
              AND earlier.week_start < ${previousWeekStart}
          ) OR EXISTS (
            SELECT 1
            FROM (${matchingRecordsSql}) earlier
            WHERE earlier.server_id = current_week.server_id
              AND earlier.character_id = current_week.character_id
              AND earlier.week_start < ${previousWeekStart}
          ) THEN 'returned'
          ELSE 'first'
        END AS "from",
        CASE
          WHEN current_week.server_id IS NULL THEN 'left'
          ELSE ${stageOfSql('current_week')}
        END AS "to"
      FROM current_week
      FULL JOIN previous_week USING (server_id, character_id)
    )
    SELECT "from", "to", count(*)::int AS characters
    FROM moves
    GROUP BY "from", "to"`
}

// 이번 주부터 거슬러 n번째 기록이 정확히 n-1주 전이면 그 n주는 끊기지 않고 이어진다.
export function readContentClearStreaks(
  client: DatabaseClient,
  { contentId, weekStart }: Pick<ClearWeekSelection, 'contentId' | 'weekStart'>
): Promise<ClearStreakCount[]> {
  return client.$queryRaw<ClearStreakCount[]>`
    WITH current_week AS (
      SELECT server_id, character_id
      FROM content_clears
      WHERE content_id = ${contentId} AND week_start = ${weekStart}
    ),
    history AS (
      SELECT
        clear.server_id,
        clear.character_id,
        clear.week_start,
        row_number() OVER (
          PARTITION BY clear.server_id, clear.character_id ORDER BY clear.week_start DESC
        ) AS position
      FROM content_clears clear
      JOIN current_week USING (server_id, character_id)
      WHERE clear.content_id = ${contentId} AND clear.week_start <= ${weekStart}
    ),
    streak AS (
      SELECT count(*) FILTER (
        WHERE week_start = ${weekStart}::timestamptz - (position - 1) * interval '7 days'
      )::int AS weeks
      FROM history
      GROUP BY server_id, character_id
    )
    SELECT weeks, count(*)::int AS characters
    FROM streak
    GROUP BY weeks
    ORDER BY weeks`
}

export type ClearScoreSample = ClearFameQuantiles & { kind: CharacterScoreKind }

export type ClearContentScoreSample = ClearScoreSample & { contentId: string }

export type ClearJobScoreSample = ClearContentScoreSample & {
  jobId: string | null
  jobGrowId: string | null
}

export type ClearWeekGroupScoreSample = ClearScoreSample & { group: ClearWeekGroup }

export type ClearScoreBandCount = {
  kind: CharacterScoreKind
  score: number
  population: number
  cleared: number
}

// 점수는 클리어할 때 복사한 값만 쓴다. 엔진 버전마다 같은 장비의 점수가 달라지므로, 고른 행 가운데
// 가장 많은 버전(package, rules, bundle이 모두 같은 것)의 행만 남긴다. 같은 수면 버전 이름 순으로 앞의 것이다.
// 챌린지는 출시부터의 누적이라 여러 주에 걸쳐 엔진이 바뀌므로 버전을 가리지 않고 모두 남긴다(소유자 결정 2026-12-01).
// 버전은 챌린지가 아닌 행으로만 고른다.
function versionedScoresSql(
  columns: Prisma.Sql,
  from: Prisma.Sql,
  where: Prisma.Sql,
  allEngines: Prisma.Sql = Prisma.sql`clear.kind = 'challenge'`
): Prisma.Sql {
  return Prisma.sql`
    scored AS (
      SELECT
        ${columns},
        clear.score_kind AS kind,
        clear.score,
        clear.score_engine_package AS engine_package,
        clear.score_engine_rules_rev AS engine_rules_rev,
        clear.score_engine_bundle_id AS engine_bundle_id,
        (${allEngines}) AS all_engines
      FROM ${from}
      WHERE ${where} AND clear.score IS NOT NULL
    ),
    engine AS (
      SELECT engine_package, engine_rules_rev, engine_bundle_id
      FROM scored
      WHERE NOT all_engines
      GROUP BY engine_package, engine_rules_rev, engine_bundle_id
      ORDER BY count(*) DESC, engine_package, engine_rules_rev, engine_bundle_id
      LIMIT 1
    ),
    versioned AS (
      SELECT scored.*
      FROM scored
      WHERE all_engines
        OR (engine_package, engine_rules_rev, engine_bundle_id) IN (
          SELECT engine_package, engine_rules_rev, engine_bundle_id FROM engine
        )
    )`
}

const scoreSampleColumnsSql = Prisma.sql`
  count(*)::int AS characters,
  percentile_disc(ARRAY[0.05, 0.25, 0.5, 0.75, 0.95]) WITHIN GROUP (ORDER BY versioned.score) AS quantiles,
  max(versioned.score) AS max`

export function readContentClearScores(
  client: DatabaseClient,
  weekStart: Date
): Promise<ClearContentScoreSample[]> {
  return client.$queryRaw<ClearContentScoreSample[]>`
    WITH ${versionedScoresSql(
      Prisma.sql`clear.content_id`,
      Prisma.sql`content_clears clear`,
      weekClearsSql(weekStart)
    )}
    SELECT versioned.content_id AS "contentId", versioned.kind, ${scoreSampleColumnsSql}
    FROM versioned
    GROUP BY versioned.content_id, versioned.kind`
}

function readJobScores(
  client: DatabaseClient,
  where: Prisma.Sql,
  minEquipmentScore: number | undefined = undefined
): Promise<ClearJobScoreSample[]> {
  const included =
    minEquipmentScore !== undefined
      ? Prisma.sql`(versioned.kind <> 'equipment' OR versioned.score >= ${minEquipmentScore})`
      : Prisma.sql`TRUE`

  return client.$queryRaw<ClearJobScoreSample[]>`
    WITH ${versionedScoresSql(
      Prisma.sql`clear.content_id, c.job_id, c.job_grow_id`,
      Prisma.sql`content_clears clear
        LEFT JOIN characters c
          ON c.server_id = clear.server_id AND c.character_id = clear.character_id`,
      where
    )}
    SELECT
      versioned.content_id AS "contentId",
      versioned.job_id AS "jobId",
      versioned.job_grow_id AS "jobGrowId",
      versioned.kind,
      ${scoreSampleColumnsSql}
    FROM versioned
    WHERE ${included}
    GROUP BY versioned.content_id, versioned.job_id, versioned.job_grow_id, versioned.kind`
}

export function readContentClearJobScores(
  client: DatabaseClient,
  weekStart: Date
): Promise<ClearJobScoreSample[]> {
  return readJobScores(client, weekClearsSql(weekStart))
}

// 엔진 버전은 거르기 전 행으로 고르고, 장비 점수 분포에서만 minEquipmentScore 아래 클리어를 뺀다.
export function readSelectedContentClearJobScores(
  client: DatabaseClient,
  selection: ClearWeekSelection,
  minEquipmentScore?: number
): Promise<ClearJobScoreSample[]> {
  return readJobScores(client, selectedClearsSql(selection), minEquipmentScore)
}

export function readContentClearWeekGroupScores(
  client: DatabaseClient,
  comparison: ClearWeekComparison
): Promise<ClearWeekGroupScoreSample[]> {
  return client.$queryRaw<ClearWeekGroupScoreSample[]>`
    WITH ${weekGroupsSql(comparison)},
    ${versionedScoresSql(
      Prisma.sql`clear."group"`,
      Prisma.sql`grouped clear`,
      Prisma.sql`TRUE`,
      Prisma.sql`FALSE`
    )}
    SELECT versioned."group", versioned.kind, ${scoreSampleColumnsSql}
    FROM versioned
    GROUP BY versioned."group", versioned.kind`
}

// 구간 폭은 캐릭터가 몰린 점수대를 웹이 잘게 나눠 그릴 수 있게 좁게 둔다. 사람이 적은 구간은 웹이 묶는다.
const SCORE_BAND_WIDTHS: Readonly<Record<CharacterScoreKind, number>> = {
  equipment: 10_000,
  buff: 5_000
}

// 구간별 캐릭터 수는 분모 기준 명성 이상인 캐릭터를 엔진 버전과 상관없이 지금 점수와 같은 종류 이력의 최고치로 센다.
// 클리어 수도 이 분모 캐릭터 가운데 클리어한 캐릭터만 같은 구간으로 센다.
// 클리어 때 복사한 점수로 따로 세면 그 뒤 점수 구간이 달라진 캐릭터가 분자에만 남아 클리어율이 100%를 넘는다.
export function readContentClearScoreBands(
  client: DatabaseClient,
  selection: ClearWeekSelection,
  minFame: number
): Promise<ClearScoreBandCount[]> {
  return client.$queryRaw<ClearScoreBandCount[]>`
    WITH width AS (
      SELECT *
      FROM unnest(
        ${Object.keys(SCORE_BAND_WIDTHS)}::text[],
        ${Object.values(SCORE_BAND_WIDTHS)}::int[]
      ) AS width(kind, size)
    ),
    cleared_character AS (
      SELECT DISTINCT clear.server_id, clear.character_id
      FROM content_clears clear
      WHERE ${selectedClearsSql(selection)}
    )
    SELECT
      stored.kind,
      (GREATEST(stored.score, best_score.score) / width.size) * width.size AS score,
      count(*)::int AS population,
      count(cleared_character.character_id)::int AS cleared
    FROM character_scores stored
    JOIN characters c ON c.server_id = stored.server_id AND c.character_id = stored.character_id
    JOIN width ON width.kind = stored.kind
    ${bestScoreOfKindJoinSql('stored', 'stored')}
    LEFT JOIN cleared_character
      ON cleared_character.server_id = stored.server_id
      AND cleared_character.character_id = stored.character_id
    WHERE c.max_fame >= ${minFame} AND ${awakenedSql}
    GROUP BY 1, 2
    ORDER BY 1, 2`
}
