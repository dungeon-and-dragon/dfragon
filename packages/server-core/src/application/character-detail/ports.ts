import type { CharacterIdentity } from '#domain/character-identity.js'
import type {
  CharacterDetailSection,
  CharacterPayload,
  CharacterPayloads
} from '#domain/character-detail/index.js'
import type {
  CharacterScoreObservation,
  ScoreCalculator,
  ScoreEngineInput,
  ScoreEngineResult
} from '#domain/score/index.js'
import type { RecordNeopleStage } from './neople-stages.js'

export type FetchCharacterDetails = (
  identity: CharacterIdentity,
  signal: AbortSignal,
  recordStage: RecordNeopleStage
) => Promise<CharacterPayloads>

export type FetchCharacterSection = (
  identity: CharacterIdentity,
  section: CharacterDetailSection,
  signal: AbortSignal
) => Promise<CharacterPayload>

export type CalculateScore = (
  input: ScoreEngineInput,
  calculator: ScoreCalculator,
  signal: AbortSignal
) => Promise<ScoreEngineResult | null>

export type PublishCharacterFetched = (
  identity: CharacterIdentity,
  payloads: CharacterPayloads,
  fetchedAt: Date,
  observation: Promise<CharacterScoreObservation | null>,
  adventureObservedAt: Date
) => void
