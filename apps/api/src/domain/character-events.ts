import type { CharacterPayloads } from '@dfragon/server-core/domain/character-detail/index.js'
import type { CharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import type { CharacterScoreObservation } from '@dfragon/server-core/domain/score/index.js'

export class CharacterFetched implements CharacterIdentity {
  constructor(
    readonly serverId: string,
    readonly characterId: string,
    // Neople 섹션 응답 그대로다. 상세 조회는 이 섹션을 검증하지 않으므로 쓰는 구독자가 검증한다.
    readonly payloads: Readonly<CharacterPayloads>,
    // 캐시가 맞았을 때는 지금이 아니라 그 섹션을 Neople에서 받은 시각이다.
    readonly fetchedAt: Date,
    // 이벤트는 점수 계산 전에 나가므로 계산이 끝나면 풀린다. 캐시한 응답을 다시 쓰면 null이다.
    readonly observation: Promise<CharacterScoreObservation | null>,
    readonly adventureObservedAt: Date
  ) {}
}
