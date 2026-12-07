import type {
  ContentClearInput,
  ContentClearKind,
  ContentClearSetting,
  TimelineCharacter
} from '@dfragon/database'
import { z } from 'zod'
import { toRaidStageLabel } from '#domain/raid-stage.js'
import {
  RAID_CLEAR_CODES,
  toClear,
  toTimelineClearData,
  type TimelineRow
} from '#domain/character-timeline/index.js'
import { startOfResetWeek } from '#domain/seoul-time.js'

const BOX_ACQUISITION_CODE = 504

// 클리어 기록은 toClear의 이름(레이드는 raidName)과 활동 집계의 단계 라벨이 모두 같아야 맞는다.
// 단계가 null이면 modeName이 없는 기록이다.
export type ClearRecordRule = {
  type: 'clear'
  codes: readonly number[]
  name: string
  stage: string | null
}

export type ItemAcquisitionRule = {
  type: 'item'
  code: number
  itemId: string
}

export type ClearContentRule = ClearRecordRule | ItemAcquisitionRule

// 그래프 구간만 바꾸고 클리어 수와 분모는 그대로 센다. 장비 점수는 오름차순 경계 equipmentScoreFolds의
// 첫 경계 아래를 0부터의 막대 하나로, 경계 사이를 그 경계부터의 막대 하나로 묶고, 마지막 경계부터는 그대로 둔다.
export type ClearBandChart = {
  fame: number
  equipmentScoreFolds: readonly number[]
}

export type ClearJobDistributionFloor = {
  fame: number
  equipmentScore: number
}

export type ClearContent = {
  id: string
  kind: ContentClearKind
  name: string
  releasedAt: Date
  entryFame: number
  bandChart?: ClearBandChart
  jobDistributionFloor?: ClearJobDistributionFloor
  rule: ClearContentRule
}

export type ContentClearMatch = {
  content: ClearContent
  ratio: number | null
}

function raidClear(raidName: string, stage: string | null): ClearRecordRule {
  return { type: 'clear', codes: RAID_CLEAR_CODES, name: raidName, stage }
}

// 클리어 뒤 사냥 장비로 바꾼 캐릭터가 낮은 구간을 채워서 소유자가 정한 값이다(2026-11-30, 2026-12-01).
// 두 번째 미션도 같은 값을 쓴다(2026-12-08).
const NIGHTMARE_BAND_CHART: ClearBandChart = {
  fame: 118_000,
  equipmentScoreFolds: [400_000, 500_000]
}

// 클리어 뒤 사냥 장비로 바꾼 캐릭터가 전직별 분포를 아래로 끌어내려 소유자가 정한 값이다(2026-12-01).
const NIGHTMARE_JOB_DISTRIBUTION_FLOOR: ClearJobDistributionFloor = {
  fame: 119_414,
  equipmentScore: 200_000
}

// 출시일은 공식 업데이트 공지와 운영 DB의 첫 클리어 시각이 같은 날이다(2026-11-10). 업데이트는 06:00(KST) 초기화에 열린다.
// 입장 명성은 공식 게임 가이드의 채널 입장 명성이며 일반과 하드가 같다(2026-11-10).
export const CLEAR_CONTENTS: readonly ClearContent[] = [
  {
    id: 'nabel-normal',
    kind: 'raid',
    name: '만들어진 신 나벨 (일반)',
    releasedAt: new Date('2025-04-17T06:00:00+09:00'),
    entryFame: 47_684,
    rule: raidClear('만들어진 신 나벨', '일반')
  },
  {
    id: 'nabel-hard',
    kind: 'raid',
    name: '만들어진 신 나벨 (하드)',
    releasedAt: new Date('2025-04-17T06:00:00+09:00'),
    entryFame: 47_684,
    rule: raidClear('만들어진 신 나벨', '하드')
  },
  {
    id: 'inae-twilight',
    kind: 'raid',
    name: '이내 황혼전',
    releasedAt: new Date('2025-08-21T06:00:00+09:00'),
    entryFame: 72_688,
    rule: raidClear('이내 황혼전', null)
  },
  {
    id: 'diregie-normal',
    kind: 'raid',
    name: '디레지에 레이드 (일반)',
    releasedAt: new Date('2025-12-04T06:00:00+09:00'),
    entryFame: 63_257,
    rule: raidClear('디레지에 레이드', '일반')
  },
  {
    id: 'diregie-hard',
    kind: 'raid',
    name: '디레지에 레이드 (하드)',
    releasedAt: new Date('2026-02-05T06:00:00+09:00'),
    entryFame: 63_257,
    rule: raidClear('디레지에 레이드', '하드')
  },
  {
    id: 'michaela-normal',
    kind: 'raid',
    name: '무너진 성자 미카엘라 (일반)',
    releasedAt: new Date('2026-08-06T06:00:00+09:00'),
    entryFame: 104_292,
    rule: raidClear('무너진 성자 미카엘라', '일반')
  },
  {
    id: 'michaela-hard',
    kind: 'raid',
    name: '무너진 성자 미카엘라 (하드)',
    releasedAt: new Date('2026-08-06T06:00:00+09:00'),
    entryFame: 104_292,
    rule: raidClear('무너진 성자 미카엘라', '하드')
  },
  // 챌린지 클리어는 클리어 기록으로 남지 않고 미션마다 다른 보상 칭호를 상자에서 얻은 기록으로만 남는다.
  // 첫 미션의 칭호는 "황혼의 악연을 끊은 자", 두 번째 미션의 칭호는 "검은 공포를 거둔 자"다.
  {
    id: 'engraved-nightmare-1',
    kind: 'challenge',
    name: '각인된 악몽 "죽음을 딛고 선 자"',
    releasedAt: new Date('2026-11-05T06:00:00+09:00'),
    entryFame: 119_414,
    bandChart: NIGHTMARE_BAND_CHART,
    jobDistributionFloor: NIGHTMARE_JOB_DISTRIBUTION_FLOOR,
    rule: { type: 'item', code: BOX_ACQUISITION_CODE, itemId: '070577c19e70e3ea723bbc924b111a12' }
  },
  {
    id: 'engraved-nightmare-2',
    kind: 'challenge',
    name: '각인된 악몽 "공포의 기사 아스타로스"',
    releasedAt: new Date('2026-12-03T06:00:00+09:00'),
    entryFame: 119_414,
    bandChart: NIGHTMARE_BAND_CHART,
    jobDistributionFloor: NIGHTMARE_JOB_DISTRIBUTION_FLOOR,
    rule: { type: 'item', code: BOX_ACQUISITION_CODE, itemId: 'bfec5c6671e2a19abf406843adb18ef5' }
  }
]

export type ClearContentSwitch = 'collected' | 'shown'

// 설정 행이 없는 컨텐츠는 켜진 것으로 본다.
export function filterClearContents(
  contents: readonly ClearContent[],
  settings: readonly ContentClearSetting[],
  key: ClearContentSwitch
): ClearContent[] {
  const turnedOff = new Set(
    settings.filter((setting) => !setting[key]).map(({ contentId }) => contentId)
  )

  return contents.filter(({ id }) => !turnedOff.has(id))
}

// 실시간 집계는 수집, 노출과 달리 설정 행이 없으면 꺼진 것으로 본다.
export function filterLiveClearContents(
  contents: readonly ClearContent[],
  settings: readonly ContentClearSetting[]
): ClearContent[] {
  const live = new Set(
    settings
      .filter((setting) => setting.live && setting.collected)
      .map(({ contentId }) => contentId)
  )

  return contents.filter(({ id }) => live.has(id))
}

// 배율을 올려 깬 기록에만 data.ratio가 있다.
const ratioData = z.object({ ratio: z.number().int().nullable().catch(null) })
const raidNameData = z.object({ raidName: z.string().nullable().catch(null) })
const itemData = z.object({ itemId: z.string() })

function matchesClearRecord(rule: ClearRecordRule, row: TimelineRow): boolean {
  if (!rule.codes.includes(row.code)) {
    return false
  }
  const { raidName } = raidNameData.parse(row.data)

  return toClear({ ...row, raidName, data: toTimelineClearData(row.code, row.data) }).some(
    (clear) => clear.name === rule.name && toRaidStageLabel(clear) === rule.stage
  )
}

function matchesItemAcquisition(rule: ItemAcquisitionRule, row: TimelineRow): boolean {
  return row.code === rule.code && itemData.safeParse(row.data).data?.itemId === rule.itemId
}

function matchesRule(rule: ClearContentRule, row: TimelineRow): boolean {
  if (rule.type === 'clear') {
    return matchesClearRecord(rule, row)
  }

  return matchesItemAcquisition(rule, row)
}

export function findContentClear(
  row: TimelineRow,
  contents: readonly ClearContent[] = CLEAR_CONTENTS
): ContentClearMatch | undefined {
  const content = contents.find(({ rule }) => matchesRule(rule, row))
  if (content === undefined) {
    return undefined
  }
  const { ratio } = ratioData.parse(row.data)

  return { content, ratio }
}

export function toContentClearInput(
  character: TimelineCharacter,
  row: TimelineRow,
  contents: readonly ClearContent[] = CLEAR_CONTENTS
): ContentClearInput | undefined {
  const match = findContentClear(row, contents)
  if (match === undefined) {
    return undefined
  }
  const { content, ratio } = match
  const weekStart = startOfResetWeek(row.occurredAt)

  return {
    contentId: content.id,
    kind: content.kind,
    serverId: character.serverId,
    characterId: character.characterId,
    clearedAt: row.occurredAt,
    weekStart,
    ratio
  }
}

// 같은 레이드의 일반과 하드는 한 묶음이다.
function seriesOf({ id, rule }: ClearContent): string {
  if (rule.type === 'clear') {
    return `clear/${rule.name}`
  }

  return `content/${id}`
}

// 종류마다 첫 출시일이 가장 늦은 묶음이 최신이다.
export function toLatestContents(
  contents: readonly ClearContent[] = CLEAR_CONTENTS
): ClearContent[] {
  const seriesReleases = new Map<string, number>()
  for (const content of contents) {
    const series = seriesOf(content)
    const releasedAt = content.releasedAt.getTime()
    seriesReleases.set(series, Math.min(seriesReleases.get(series) ?? releasedAt, releasedAt))
  }
  const latestReleases = new Map<ContentClearKind, number>()
  for (const content of contents) {
    const firstReleasedAt = seriesReleases.get(seriesOf(content)) ?? 0
    latestReleases.set(
      content.kind,
      Math.max(latestReleases.get(content.kind) ?? firstReleasedAt, firstReleasedAt)
    )
  }

  return contents.filter(
    (content) => seriesReleases.get(seriesOf(content)) === latestReleases.get(content.kind)
  )
}

// 지난 컨텐츠도 그 입장 명성부터 세야 하므로 모든 컨텐츠에 입장할 수 있는 캐릭터를 받는다.
export function toCollectionMinFame(contents: readonly ClearContent[] = CLEAR_CONTENTS): number {
  return Math.min(...contents.map(({ entryFame }) => entryFame))
}

// 점수 계산 대상은 클리어 수집 하한과 달리 종류별 최신 컨텐츠에 입장할 수 있는 캐릭터까지다.
export function toLatestContentsMinFame(
  contents: readonly ClearContent[] = CLEAR_CONTENTS
): number {
  return toCollectionMinFame(toLatestContents(contents))
}

// 입장 명성이 수집 하한보다 낮은 컨텐츠는 하한 아래 캐릭터의 클리어를 받지 않아 하한부터 센다.
export function toPopulationMinFame(content: ClearContent, collectionMinFame: number): number {
  return Math.max(content.entryFame, collectionMinFame)
}

// 지난 주의 점수는 클리어 뒤에 계산한 값이라 그 주 장비를 보여 주지 못해, 각인된 악몽 1주차부터만 점수 통계를 낸다.
const SCORE_STATS_FROM = new Date('2026-11-05T06:00:00+09:00')

export function hasScoreStats(weekStart: Date): boolean {
  return weekStart >= SCORE_STATS_FROM
}

export type ClearStagePair = {
  hard: ClearContent
  normal: ClearContent
}

// 이내 황혼전처럼 단계 라벨이 없는 레이드와 챌린지는 짝이 없다.
export function findStagePair(
  content: ClearContent,
  contents: readonly ClearContent[] = CLEAR_CONTENTS
): ClearStagePair | undefined {
  const series = contents.filter((candidate) => seriesOf(candidate) === seriesOf(content))
  const stageOf = (stage: string) =>
    series.find(({ rule }) => rule.type === 'clear' && rule.stage === stage)

  const hard = stageOf('하드')
  const normal = stageOf('일반')

  if (hard === undefined || normal === undefined) {
    return undefined
  }

  return { hard, normal }
}
