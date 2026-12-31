import type {
  AdventureNameCheck,
  AdventureNameResult,
  CharacterSetupWarningsInput
} from '@dfragon/database'
import type { WarningSource } from '#application/character-detail/index.js'
import type { TimelineSyncRequestService } from '#application/character-timeline/index.js'
import type { CalculateScore } from '@dfragon/server-core/application/character-detail/ports.js'
import type {
  CharacterIdentity,
  CharacterPayload
} from '@dfragon/server-core/domain/character-detail/index.js'
import type { MainStatInput, MainStatResult } from '@dfragon/server-core/domain/score/index.js'

export type SeasonBackfillRequests = Pick<
  TimelineSyncRequestService,
  'requestSeasonBackfill' | 'readSeasonBackfillRunning'
>

export interface AdventureNameChecks {
  take(): Promise<AdventureNameCheck | undefined>
  finish(check: AdventureNameCheck, result: AdventureNameResult): Promise<void>
  fetchBasic(identity: CharacterIdentity, signal: AbortSignal): Promise<CharacterPayload | null>
  record(identity: CharacterIdentity, name: string, observedAt: Date): Promise<void>
}

export interface AdventureSetupWarningRefreshDependencies {
  readonly recordAdventureName?: AdventureNameChecks['record']
  readonly loadWarningSource: (
    identity: CharacterIdentity,
    signal: AbortSignal
  ) => Promise<WarningSource>
  readonly mainStat: (input: MainStatInput, signal: AbortSignal) => Promise<MainStatResult | null>
  readonly calculateScore: CalculateScore
  readonly recordSetupWarnings: (input: CharacterSetupWarningsInput) => Promise<void>
  readonly saveEquipment?: (
    identity: CharacterIdentity,
    equipment: CharacterPayload,
    fetchedAt: Date
  ) => Promise<void>
  readonly reportFailure: (
    code:
      | 'ADVENTURE_NAME_CHECK_FAILED'
      | 'CHARACTER_SETUP_WARNINGS_RECORD_FAILED'
      | 'CHARACTER_EPIC_SOUL_EQUIPMENT_RECORD_FAILED'
  ) => void
}
