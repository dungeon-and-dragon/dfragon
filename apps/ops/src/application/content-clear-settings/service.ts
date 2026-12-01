import type { ContentClearSettingChange } from '@dfragon/database'
import {
  CLEAR_CONTENT_CATALOG,
  type ClearContentCatalogEntry
} from '@dfragon/lib/content-clear-catalog'
import { OpsFailure } from '#domain/failure.js'
import type { ContentClearSettingRepository } from './repository.js'

export type ContentClearSettingSummary = ClearContentCatalogEntry & {
  collected: boolean
  shown: boolean
  scoreBandMinPopulation: number
  live: boolean
}

export class ContentClearSettingService {
  constructor(private readonly repository: ContentClearSettingRepository) {}

  // 설정 행이 없는 컨텐츠는 수집과 노출이 켜져 있고, 점수 구간을 묶지 않고, 실시간 집계가 꺼진 것으로 본다.
  async readSettings(): Promise<ContentClearSettingSummary[]> {
    const settings = await this.repository.readSettings()

    return CLEAR_CONTENT_CATALOG.map((content) => {
      const setting = settings.find(({ contentId }) => contentId === content.id)
      const collected = setting?.collected ?? true
      const shown = setting?.shown ?? true
      const scoreBandMinPopulation = setting?.scoreBandMinPopulation ?? 0
      const live = setting?.live ?? false

      return { ...content, collected, shown, scoreBandMinPopulation, live }
    })
  }

  async change(change: ContentClearSettingChange): Promise<void> {
    const content = CLEAR_CONTENT_CATALOG.find(({ id }) => id === change.contentId)

    if (content === undefined) {
      throw new OpsFailure('contentClearNotFound')
    }

    // 레이드는 지난주 대비와 주 사이 이동을 덜 끝난 주로 계산하게 되고, 레기온은 밤 수집이 받지 않아 챌린지만 켠다.
    if (change.live === true && content.kind !== 'challenge') {
      throw new OpsFailure('request')
    }

    await this.repository.change(change)
  }
}
