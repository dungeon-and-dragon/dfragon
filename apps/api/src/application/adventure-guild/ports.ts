import type { CharacterSetupWarningsInput } from '@dfragon/database'
import type { CharacterScoreSource } from '#application/character-detail/index.js'
import type { TimelineSyncRequestService } from '#application/character-timeline/index.js'
import type { CalculateScore } from '@dfragon/server-core/application/character-detail/ports.js'
import type { CharacterIdentity } from '@dfragon/server-core/domain/character-detail/index.js'

export type SeasonBackfillRequests = Pick<
  TimelineSyncRequestService,
  'requestSeasonBackfill' | 'readSeasonBackfillRunning'
>

export interface AdventureSetupWarningRefreshDependencies {
  readonly loadScoreSource: (
    identity: CharacterIdentity,
    signal: AbortSignal
  ) => Promise<CharacterScoreSource>
  readonly calculateScore: CalculateScore
  readonly recordSetupWarnings: (input: CharacterSetupWarningsInput) => Promise<void>
  readonly reportFailure: (code: 'CHARACTER_SETUP_WARNINGS_RECORD_FAILED') => void
}
