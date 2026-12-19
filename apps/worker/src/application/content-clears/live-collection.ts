import type { ClearPopulationSelection } from '@dfragon/database'
import { splitTimelineRanges } from '@dfragon/server-core/domain/character-timeline/index.js'
import {
  CLEAR_CONTENTS,
  filterLiveClearContents,
  toCollectionMinFame,
  toPopulationMinFame
} from '@dfragon/server-core/domain/content-clears/index.js'
import { startOfResetWeek } from '@dfragon/server-core/domain/seoul-time.js'
import { recordCollectedInputs, toCollectedInputs } from './collected-inputs.js'
import type { ClearCollectionPorts } from './ports.js'
import { collectPopulation } from './population-collection.js'
import type { ClearCollectionRepository } from './repository.js'

export type ClearLiveCollectionRepository = Pick<
  ClearCollectionRepository,
  | 'readSettings'
  | 'countPopulation'
  | 'readPopulationPage'
  | 'readPopulationJobs'
  | 'countPopulationAdventures'
  | 'recordClears'
  | 'recordRecords'
  | 'recordActivities'
  | 'recordPopulation'
>

export type ClearLiveCollectionSummary = {
  startedAt: string
  contents: number
  characters: number
  requests: number
  clears: number
  records: number
  skipped: number
}

/**
 * 진행 중인 주를 그 주 시작부터 실행 시각까지 받아 분모를 마감하지 않은 채 저장한다. 그 주는 목요일 클리어 기록 수집이 끝까지 받아 마감한다.
 * 주마다 도는 수집의 진행 위치 행과 섞이지 않게 진행 위치를 저장하지 않으며, 끊긴 실행은 다음 날 실행이 처음부터 다시 받는다.
 */
export class ClearLiveCollectionService {
  constructor(
    private readonly repository: ClearLiveCollectionRepository,
    private readonly ports: ClearCollectionPorts
  ) {}

  async collect(
    reportProgress: (done: number, total: number) => void
  ): Promise<ClearLiveCollectionSummary> {
    const { createFetchTimeline, readConcurrency, now, pause, report } = this.ports
    const startedAt = now()
    const startedAtIso = startedAt.toISOString()
    const settings = await this.repository.readSettings()
    const contents = filterLiveClearContents(CLEAR_CONTENTS, settings).filter(
      ({ releasedAt }) => releasedAt <= startedAt
    )
    const counts = { characters: 0, requests: 0, clears: 0, records: 0, skipped: 0 }
    const summary = () => ({
      startedAt: startedAtIso,
      contents: contents.length,
      ...counts
    })

    if (contents.length === 0) {
      return summary()
    }

    const weekStart = startOfResetWeek(startedAt)
    const weekStartIso = weekStart.toISOString()
    const ranges = splitTimelineRanges(weekStart, startedAt)
    // 분모 기준 명성은 주마다 도는 수집과 같게 정해, 목요일 마감이 같은 기준으로 덮어쓴다.
    const collectionMinFame = toCollectionMinFame(CLEAR_CONTENTS)
    const targets = contents.map((content) => ({
      content,
      minFame: toPopulationMinFame(content, collectionMinFame)
    }))

    // 진행 중인 주는 최근 30일 안이라 비활성 캐릭터의 타임라인은 비어 있다.
    const requested: ClearPopulationSelection = {
      minMaxFame: Math.min(...targets.map(({ minFame }) => minFame)),
      activity: 'active-only'
    }

    counts.characters = await this.repository.countPopulation(requested)
    const fetchTimeline = createFetchTimeline(() => {
      counts.requests++
    })

    const contentIds = contents.map(({ id }) => id).join(',')

    report('CONTENT_CLEAR_LIVE_COLLECTION_STARTED', {
      startedAt: startedAtIso,
      weekStart: weekStartIso,
      contents: contentIds,
      minFame: requested.minMaxFame,
      characters: counts.characters
    })

    counts.skipped = await collectPopulation({
      total: counts.characters,
      readPage: (page) => this.repository.readPopulationPage(requested, page),
      resumedAt: 0,
      rangesOf: () => ranges,
      fetchTimeline,
      isKeyUnavailable: this.ports.isKeyUnavailable,
      readConcurrency,
      pause,
      report,
      reportProgress,
      events: {
        unavailable: 'CONTENT_CLEAR_LIVE_NEOPLE_UNAVAILABLE',
        skipped: 'CONTENT_CLEAR_LIVE_CHARACTER_SKIPPED'
      },
      recordGroup: async (collected) => {
        const inputs = toCollectedInputs(
          collected,
          contents,
          now(),
          (clear) => clear.weekStart.getTime() === weekStart.getTime()
        )

        await recordCollectedInputs(this.repository, inputs)
        counts.clears += inputs.clears.length
        counts.records += inputs.records.length
      },
      recordProgress: async () => {}
    })

    const collectedAt = now()
    const adventuresByMinFame = new Map<number, number>()

    for (const { content, minFame } of targets) {
      const jobs = await this.repository.readPopulationJobs(minFame)
      const population = jobs.reduce((sum, { count }) => sum + count, 0)
      const adventurePopulation =
        adventuresByMinFame.get(minFame) ??
        (await this.repository.countPopulationAdventures(minFame))
      adventuresByMinFame.set(minFame, adventurePopulation)

      await this.repository.recordPopulation({
        contentId: content.id,
        weekStart,
        population,
        adventurePopulation,
        minFame,
        jobs,
        collectedAt,
        closed: false
      })
    }

    report('CONTENT_CLEAR_LIVE_COLLECTION_DONE', summary())

    return summary()
  }
}
