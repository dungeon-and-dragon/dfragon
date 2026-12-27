import { useState } from 'react'
import { createOpsClient } from '#ops-api/ops-client'
import { OpsClientContext } from '#ops-app/ops-queries'
import { OpsScreen } from '#ops-app/OpsScreen'
import type { OpsPageId } from '#ops-app/pages'
import { FakeOpsApi, job, labCandidate, type RunBody, run } from '#ops-testing/fake-ops-api'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { SquircleVariantCard, usePortalVariantSync, VariantToolbar } from './SquircleScope'
import {
  SCREEN_FILTER_ITEMS,
  type ScreenFilter,
  type SquircleVariant,
  variantsForScreenFilter
} from './squircle-variants'

const MINUTE_MS = 60_000

function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * MINUTE_MS).toISOString()
}

function minutesLater(minutes: number): string {
  return minutesAgo(-minutes)
}

function finishedRun(id: number, status: 'succeeded' | 'failed' | 'interrupted', endedAgo: number) {
  const requestedAt = minutesAgo(endedAgo + 3)
  const startedAt = minutesAgo(endedAgo + 3)
  const finishedAt = minutesAgo(endedAgo)
  const summary = status === 'succeeded' ? { processed: 18_402, skipped: 12 } : null
  const error = status === 'failed' ? [{ name: 'NeopleRequestError', code: 'API_ERROR' }] : null

  return run({ id, status, requestedAt, startedAt, finishedAt, summary, error })
}

const CHARACTER_PATH = '/df/servers/{serverId}/characters/{characterId}'
const TIMELINE_API = { group: '캐릭터 타임라인', endpoints: [`${CHARACTER_PATH}/timeline`] }

function createOpsApi(): FakeOpsApi {
  const api = new FakeOpsApi()
  const statsLastRun = finishedRun(10, 'succeeded', 120)
  const statsFailedRun = finishedRun(9, 'failed', 1_560)
  const interruptedRun = finishedRun(8, 'interrupted', 3_000)
  const timelineLastRun = finishedRun(20, 'failed', 40)
  const seasonLastRun = finishedRun(30, 'interrupted', 300)
  const statsNextRunAt = minutesLater(540)
  const timelineNextRunAt = minutesLater(12)
  const activeRequestedAt = minutesAgo(6)
  const activeRun = run({
    id: 21,
    status: 'running',
    requestedAt: activeRequestedAt,
    startedAt: activeRequestedAt,
    finishedAt: null,
    progress: { done: 6_120, total: 9_870 }
  })
  const statsRuns: RunBody[] = [
    statsLastRun,
    statsFailedRun,
    { ...interruptedRun, progress: { done: 3_400, total: 9_870 } }
  ]
  const oldestQueuedAt = minutesAgo(318)
  const internalFailedAt = minutesAgo(4)
  const notFoundFailedAt = minutesAgo(52)

  api.workerSeenAt = minutesAgo(1)
  api.jobs = [
    job({
      name: 'stats',
      displayName: '통계',
      description: '직업별 통계를 다시 계산한다',
      nextRunAt: statsNextRunAt,
      lastFinishedRun: statsLastRun
    }),
    job({
      name: 'timeline-backfill',
      displayName: '타임라인 백필',
      schedule: '*/30 * * * *',
      neopleApi: TIMELINE_API,
      nextRunAt: timelineNextRunAt,
      activeRun,
      lastFinishedRun: timelineLastRun
    }),
    job({
      name: 'season-backfill',
      displayName: '옛 시즌 백필',
      neopleApi: TIMELINE_API,
      paused: true,
      nextRunAt: null,
      lastFinishedRun: seasonLastRun
    })
  ]
  api.runs = { stats: statsRuns, 'timeline-backfill': [timelineLastRun] }
  api.collection = {
    waiting: 18_402,
    oldestQueuedAt,
    failures: [
      { failure: 'neople-internal', count: 41, lastAttemptedAt: internalFailedAt },
      { failure: 'character-not-found', count: 7, lastAttemptedAt: notFoundFailedAt }
    ]
  }

  return api
}

const TITLE_OPTIONS = [
  { name: '공격력 증폭', value: '20%' },
  { name: '모든 속성 강화', value: '10' },
  { name: '힘', value: '100' },
  { name: '지능', value: '100' }
]
const TITLE_BUFF = ['50레벨 액티브 스킬 Lv +2', '1~95레벨 모든 스킬 Lv +1']

function createLabCandidatesApi(): FakeOpsApi {
  const api = new FakeOpsApi()
  const checkedAt = minutesAgo(12)
  const wearCountedAt = minutesAgo(600)
  const previousCheckedAt = minutesAgo(1_440)
  const excludedAt = minutesAgo(5)
  const previous = (unitPrice: number) => ({
    itemId: 'synthetic-item',
    unitPrice,
    checkedAt: previousCheckedAt
  })
  const platinumPreviousPrice = previous(2_063_000_000)
  const titlePreviousPrice = previous(1_254_000_000)
  const guardianOptions = TITLE_OPTIONS.slice(0, 2)
  const guardianBuff = TITLE_BUFF.slice(0, 1)

  api.workerSeenAt = minutesAgo(1)
  api.labCandidates = [
    labCandidate({
      itemName: '합성 칭호 플래티넘[80Lv]',
      fame: 1123,
      availableLevel: 1,
      itemTypeDetail: '칭호',
      options: TITLE_OPTIONS,
      buffLines: TITLE_BUFF,
      description: '<합성 왕국>',
      unitPrice: 2_150_000_000,
      previousPrice: platinumPreviousPrice,
      checkedAt,
      wearCount: 1284,
      wearCountedAt,
      recommendedTier: '종결',
      hasIcon: true,
      iconUpdatedAt: checkedAt
    }),
    labCandidate({
      itemName: '합성 칭호',
      fame: 1123,
      options: TITLE_OPTIONS,
      buffLines: TITLE_BUFF,
      unitPrice: 1_240_000_000,
      previousPrice: titlePreviousPrice,
      checkedAt,
      wearCount: 6902,
      wearCountedAt,
      recommendedTier: '종결',
      hasIcon: true,
      iconUpdatedAt: checkedAt
    }),
    labCandidate({
      itemName: '합성 딜러 상의 카드',
      kind: 'ENCHANT',
      itemRarity: '레전더리',
      categories: ['JACKET', 'PANTS'],
      roles: ['dealer'],
      fame: 232,
      availableLevel: 1,
      itemTypeDetail: '전문직업 재료',
      card: {
        slots: ['상의', '하의'],
        enchants: [
          {
            upgrade: 0,
            status: [
              { name: '최종 데미지 증가', value: '3%' },
              { name: '힘', value: '90' }
            ]
          }
        ]
      },
      unitPrice: 4_800_000,
      checkedAt,
      recommendedTier: '종결',
      hasIcon: true,
      iconUpdatedAt: checkedAt
    }),
    labCandidate({
      itemName: '합성 수호자 칭호',
      fame: 849,
      options: guardianOptions,
      buffLines: guardianBuff,
      unitPrice: null,
      checkedAt,
      wearCount: 412,
      wearCountedAt,
      recommendedTier: '준종결',
      badge: '매물 없음',
      hasIcon: false,
      iconUpdatedAt: null
    })
  ]
  api.labItems = [
    {
      category: 'TITLE',
      role: 'all',
      tier: '종결',
      items: [
        { itemName: '합성 칭호 플래티넘[80Lv]', cost: null },
        { itemName: '합성 칭호', cost: null }
      ]
    }
  ]
  api.labCandidateExclusions = [{ itemName: '합성 검색 없는 칭호', excludedAt }]

  return api
}

function OpsPreview({ page }: { page: OpsPageId }): React.JSX.Element {
  const [client] = useState(() => {
    const api = page === 'lab-candidates' ? createLabCandidatesApi() : createOpsApi()
    const base = createOpsClient('http://ops.story/api/', api.fetch)

    return {
      ...base,
      labCandidateIconUrl: () => './boards/auction2697/diregie.png'
    }
  })

  return (
    <div className="squircle3048-ops-frame">
      <TestQueryClient>
        <OpsClientContext value={client}>
          <OpsScreen page={page} />
        </OpsClientContext>
      </TestQueryClient>
    </div>
  )
}

export function OpsComparisonBoard({
  page,
  title,
  initialFilter = 'all'
}: {
  page: OpsPageId
  title: string
  initialFilter?: ScreenFilter
}): React.JSX.Element {
  const [filter, setFilter] = useState<ScreenFilter>(initialFilter)
  const [hoveredVariant, setHoveredVariant] = useState<SquircleVariant | null>(null)
  const visibleVariants = variantsForScreenFilter(filter)
  const activePortalVariant = visibleVariants.length === 1 ? visibleVariants[0] : hoveredVariant

  usePortalVariantSync(activePortalVariant)

  return (
    <div className="squircle3048-board">
      <VariantToolbar
        title={title}
        ariaLabel="비교 대상"
        items={SCREEN_FILTER_ITEMS}
        value={filter}
        onValueChange={setFilter}
      />
      <div className="squircle3048-stack">
        {visibleVariants.map((variant) => (
          <SquircleVariantCard key={variant.id} variant={variant} onActivate={setHoveredVariant}>
            <OpsPreview page={page} />
          </SquircleVariantCard>
        ))}
      </div>
    </div>
  )
}
