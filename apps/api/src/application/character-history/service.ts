import { projectCharacterCard } from '@dfragon/server-core/domain/character-card/index.js'
import {
  CHARACTER_CACHE_TTL_MS,
  type FetchedCharacterPayloads,
  characterDetailSections,
  projectCharacterDetails,
  projectCharacterFreshness
} from '@dfragon/server-core/domain/character-detail/index.js'
import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import {
  CHANGE_SECTIONS,
  type CharacterHistory,
  projectCharacterChanges,
  projectCharacterHistory,
  projectHistoryScore,
  projectNameChanges
} from '#domain/character-history/index.js'
import {
  restoreCharacterPayloads,
  toCharacterHeader
} from '@dfragon/server-core/domain/character-history/index.js'
import type { CharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import { enrichCharacterDetails } from '@dfragon/server-core/application/character-catalog/index.js'
import type { CharacterCatalog } from '@dfragon/server-core/application/character-catalog/ports.js'
import type { StoredCharacterHistorySnapshot } from '@dfragon/database'
import type { CharacterHistoryRepository } from './repository.js'

// 이력은 바뀐 행만 쌓으므로, 마지막으로 확인된 시각은 기본 정보의 lastSeenAt까지 봐야 한다.
function latestFetchedAt({ observedAt, basic }: StoredCharacterHistorySnapshot): Date {
  const timestamp = Math.max(observedAt.getTime(), basic.lastSeenAt.getTime())

  return new Date(timestamp)
}

export class CharacterHistoryService {
  constructor(
    private readonly repository: CharacterHistoryRepository,
    private readonly catalog: CharacterCatalog
  ) {}

  // 저장한 값만 읽고 타임라인 동기화를 걸거나 기다리지 않는다.
  async readHistory(character: CharacterIdentity): Promise<CharacterHistory> {
    const [stored, events, sections] = await Promise.all([
      this.repository.readHistory(character),
      this.repository.readNameChangeEvents(character),
      this.repository.readSections(character, CHANGE_SECTIONS)
    ])

    const nameChanges = projectNameChanges(events)
    const firstObservedAt = stored.basics[0]?.observedAt ?? null
    const changes = projectCharacterChanges(firstObservedAt, sections)
    const skillCodeOnlyTimes = new Set(
      sections
        .filter(({ skillCodeOnly }) => skillCodeOnly)
        .map(({ observedAt }) => observedAt.getTime())
    )
    const sectionChanges = stored.sectionChanges.filter(
      ({ section, observedAt }) =>
        section !== 'skill_style' || !skillCodeOnlyTimes.has(observedAt.getTime())
    )

    return projectCharacterHistory({ ...stored, sectionChanges }, nameChanges, changes)
  }

  /** 그 시각의 상세를 지금 상세 조회와 같은 투영, 공용 아이템 상세 연결로 만들고, 점수는 다시 계산하지 않는다. */
  async readSnapshot(character: CharacterIdentity, at: Date, signal: AbortSignal) {
    const snapshot = await this.repository.readSnapshot(character, at)

    if (snapshot === null) {
      throw new CharacterDetailFailure('notFound')
    }

    return this.projectSnapshot(character, snapshot, snapshot.observedAt, signal)
  }

  /** 가장 최근에 저장한 상세이고, 없으면 null이다. 캐릭터 섹션은 Neople에서 다시 받지 않는다. */
  async readLatestSnapshot(character: CharacterIdentity, signal: AbortSignal) {
    const snapshot = await this.repository.readSnapshot(character, new Date())

    if (snapshot === null) {
      return null
    }

    const fetchedAt = latestFetchedAt(snapshot)

    return this.projectSnapshot(character, snapshot, fetchedAt, signal)
  }

  async readFreshStoredPayloads(
    character: CharacterIdentity
  ): Promise<FetchedCharacterPayloads | null> {
    const snapshot = await this.repository.readSnapshot(character, new Date())
    if (snapshot === null) {
      return null
    }

    // 이전 값을 유지한 관측도 lastSeenAt을 갱신하므로 실제 값이 기록된 시각을 사용한다.
    const fetchedAt = snapshot.observedAt
    if (Date.now() - fetchedAt.getTime() >= CHARACTER_CACHE_TTL_MS) {
      return null
    }

    return this.restoreCompletePayloads(character, snapshot, fetchedAt)
  }

  async readLatestPayloads(character: CharacterIdentity): Promise<FetchedCharacterPayloads | null> {
    const snapshot = await this.repository.readSnapshot(character, new Date())
    if (snapshot === null) {
      return null
    }

    return this.restoreCompletePayloads(character, snapshot, latestFetchedAt(snapshot))
  }

  async readLatestCard(character: CharacterIdentity) {
    const snapshot = await this.repository.readSnapshot(character, new Date())
    if (snapshot === null) {
      return null
    }

    const projected = this.projectStoredDetails(character, snapshot)
    const card = this.projectStoredCard(projected, snapshot.score)

    return { character: projected.character, card }
  }

  private restoreCompletePayloads(
    character: CharacterIdentity,
    { basic, sections }: StoredCharacterHistorySnapshot,
    fetchedAt: Date
  ): FetchedCharacterPayloads | null {
    const complete = characterDetailSections.every(
      (section) => section === 'basic' || Object.hasOwn(sections, section)
    )
    if (!complete || !Array.isArray(sections.equipment?.equipment)) {
      return null
    }

    const header = toCharacterHeader(character, basic)
    const payloads = restoreCharacterPayloads(header, sections)

    return { payloads, fetchedAt }
  }

  private projectStoredDetails(
    character: CharacterIdentity,
    { observedAt, basic, sections }: StoredCharacterHistorySnapshot
  ) {
    const header = toCharacterHeader(character, basic)
    const payloads = restoreCharacterPayloads(header, sections)

    return projectCharacterDetails(character, payloads, observedAt)
  }

  private projectStoredCard(
    projected: ReturnType<typeof projectCharacterDetails>,
    score: StoredCharacterHistorySnapshot['score']
  ) {
    const unscored = projectCharacterCard(projected)
    const cardScore = score !== null ? projectHistoryScore(score) : null

    return { ...unscored, score: cardScore }
  }

  private async projectSnapshot(
    character: CharacterIdentity,
    snapshot: StoredCharacterHistorySnapshot,
    fetchedAt: Date,
    signal: AbortSignal
  ) {
    const projected = this.projectStoredDetails(character, snapshot)
    const { details } = await enrichCharacterDetails(projected, this.catalog, signal)
    const freshness = projectCharacterFreshness(fetchedAt)
    const card = this.projectStoredCard(projected, snapshot.score)

    return { ...details, freshness, card }
  }

  /** 고른 섹션의 이력 행을 시각 순서로 읽는다. */
  readSections(character: CharacterIdentity, sections: readonly string[]) {
    return this.repository.readSections(character, sections)
  }
}
