import type { MainStatInput, ScoreCalculator, ScoreEngineInput } from '#domain/score/index.js'

export type ScoreWorkerData = Readonly<{ path: string }>
export type ScoreWorkerRequest = Readonly<{
  id: number
  input: ScoreEngineInput
  calculator: ScoreCalculator
}>
export type MainStatWorkerRequest = Readonly<{
  id: number
  input: MainStatInput
  calculator: 'main_stat'
}>
export type ScoreWorkerJob = ScoreWorkerRequest | MainStatWorkerRequest
export type ScoreWorkerMessage =
  | Readonly<{ kind: 'unavailable' }>
  | Readonly<{ kind: 'result'; id: number; text: string | null }>
