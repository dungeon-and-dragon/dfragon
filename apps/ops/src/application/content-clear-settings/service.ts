import type { ContentClearSettingChange } from '@dfragon/database'
import {
  CLEAR_CONTENT_CATALOG,
  type ClearContentCatalogEntry
} from '@dfragon/lib/content-clear-catalog'
import { OpsFailure } from '#domain/failure.js'
import type { ContentClearSettingRepository } from './repository.js'

export type ContentClearSettingSummary = ClearContentCatalogEntry & {
  shown: boolean
  scoreBandMinPopulation: number
  // 운영 화면의 이전 버전은 이 필드들이 있어야 설정 목록 응답을 읽을 수 있다.
  collected: false
  live: false
}

export class ContentClearSettingService {
  constructor(private readonly repository: ContentClearSettingRepository) {}

  async readSettings(): Promise<ContentClearSettingSummary[]> {
    const settings = await this.repository.readSettings()

    return CLEAR_CONTENT_CATALOG.map((content) => {
      const setting = settings.find(({ contentId }) => contentId === content.id)
      const shown = setting?.shown ?? true
      const scoreBandMinPopulation = setting?.scoreBandMinPopulation ?? 0

      return { ...content, shown, scoreBandMinPopulation, collected: false, live: false }
    })
  }

  async change(change: ContentClearSettingChange): Promise<void> {
    if (!CLEAR_CONTENT_CATALOG.some(({ id }) => id === change.contentId)) {
      throw new OpsFailure('contentClearNotFound')
    }

    await this.repository.change(change)
  }
}
