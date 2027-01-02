import type { ScoreCalculator } from './input.js'
import type { StatusAnalysis } from './status-analysis.js'

export class ScoreEngineOverloadedError extends Error {
  constructor() {
    super('Score engine pending request limit reached')
    this.name = 'ScoreEngineOverloadedError'
  }
}

export type ScoreMainStat = '힘' | '지능' | '체력' | '정신력'

export type MainStatResult =
  | Readonly<{ mainStat: ScoreMainStat }>
  | Readonly<{ needs: 'status' | 'full' }>

export interface ScoreExplanation {
  readonly factors: readonly Readonly<Record<string, unknown>>[]
  readonly steps: readonly Readonly<Record<string, unknown>>[]
}

export interface ScoreOutcome {
  solo_score?: number
  score: number | null
  skipped: { kind: string; message: string } | null
  approximate_score: number | null
  approximate_source: string | null
  warning: string | null
  explanation?: ScoreExplanation | undefined
}

/** 입력에 `simulation`이 있을 때만 온다. 최상위 칸은 그대로 원본 점수다. */
export interface ScoreSimulationResult extends ScoreOutcome {
  display: { buff30: number | null; buff50: number | null }
}

export interface ScoreEngineResult extends ScoreOutcome {
  statusAnalysis?: StatusAnalysis
  calculator: ScoreCalculator
  versions: { package: string; rules_rev: string; bundle_id: string }
  display: {
    role: 'dealer' | 'buffer'
    switchingLevel: number | null
    buff30: number | null
    buff50: number | null
    mainStat?: ScoreMainStat
  }
  simulation?: ScoreSimulationResult
}
