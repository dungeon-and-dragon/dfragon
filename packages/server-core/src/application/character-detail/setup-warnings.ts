import {
  buffCreatureReplacementInput,
  type CharacterScoreObservation,
  type SetupWarning,
  setupWarnings
} from '#domain/score/index.js'
import type { CalculateScore } from './ports.js'

// 응답을 보낸 뒤에도 저장하는 작업이므로 HTTP 연결 종료와 무관하게 비교를 끝낸다.
const backgroundSignal = AbortSignal.any([])

export async function calculateSetupWarnings(
  { input, result, missingItems }: CharacterScoreObservation,
  calculateScore: CalculateScore
): Promise<{ warnings: SetupWarning[]; complete: boolean }> {
  if (missingItems) {
    const warnings = setupWarnings(input, null)

    return { warnings, complete: false }
  }

  const replacement = buffCreatureReplacementInput(input, result)
  if (replacement === null) {
    const warnings = setupWarnings(input, result)
    const complete = result?.score != null

    return { warnings, complete }
  }

  // 교체 계산이 실패해도 원래 세팅에서 확인한 경고는 남긴다.
  const changed = await calculateScore(replacement, 'buff', backgroundSignal).catch(() => null)

  const warnings = setupWarnings(input, result, changed)
  const complete = changed?.score != null

  return { warnings, complete }
}
