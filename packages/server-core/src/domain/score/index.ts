export type { CalculatedScore, CharacterScoreObservation } from './calculated.js'
export { toCalculatedScore } from './calculated.js'
export type { ScoreCalculator, ScoreEngineInput, ScoreSimulationInput } from './input.js'
export { toScoreEngineInput } from './input.js'
export { ScoreEngineOverloadedError } from './result.js'
export type {
  ScoreEngineResult,
  ScoreExplanation,
  ScoreMainStat,
  ScoreOutcome,
  ScoreSimulationResult
} from './result.js'
export type { SetupWarning } from './setup-warnings.js'
export {
  buffCreatureReplacementInput,
  parseSetupWarnings,
  setupWarnings
} from './setup-warnings.js'
