export type { MainStatInput, MainStatResult } from '#domain/score/index.js'
export type {
  ScoreEngine,
  ScoreEngineDiagnostic,
  ScoreEngineOptions,
  ScoreWorker
} from './engine.js'
export { createScoreEngine } from './engine.js'
export type { ScoreLibrary } from './native.js'
export { openNativeScore } from './native.js'
export { SCORE_WARMUP_INPUT } from './warmup-input.js'
export type {
  ScoreWorkerJob,
  ScoreWorkerMessage,
  ScoreWorkerRequest
} from './worker-protocol.js'
