import { sortBy } from 'remeda'
import type { StoredCharacterSearchRow } from '@dfragon/database'
import { NEOPLE_SERVER_NAMES } from '@dfragon/server-core/domain/neople-servers.js'
import { NeopleSearchFailure } from '@dfragon/server-core/domain/character-search/index.js'
import type {
  CharacterCandidatesWithAdventureResult,
  CharacterImageCandidate,
  CharacterSearchRow,
  CharacterSearchResult,
  NeopleCharacterSearchInput,
  NeopleCharacterSearchResult
} from '#domain/character-search/index.js'
import { toCharacterRowScore } from '#domain/character-row.js'
import { type CandidateSource, createCandidateCache } from './candidate-cache.js'
import type { CharacterImageUrl, SearchCharacters } from './ports.js'
import type { CharacterCandidateCacheStore, CharacterSearchRepository } from './repository.js'

export interface CharacterCandidatesResponse {
  result: CharacterCandidatesWithAdventureResult
  source: CandidateSource
}

const nameCollator = new Intl.Collator('ko')

export class CharacterSearchService {
  private readonly candidateCache: ReturnType<typeof createCandidateCache>
  private closed = false

  constructor(
    private readonly repository: CharacterSearchRepository,
    private readonly searchCharacters: SearchCharacters,
    private readonly characterImageUrl: CharacterImageUrl,
    candidateStore?: CharacterCandidateCacheStore
  ) {
    this.candidateCache = createCandidateCache(candidateStore)
  }

  async search(
    input: NeopleCharacterSearchInput,
    signal?: AbortSignal
  ): Promise<CharacterSearchResult> {
    this.assertOpen()
    signal?.throwIfAborted()

    // 후보 검색은 캡처한 게임 화면의 서버를 고르는 데 쓰여, 일부만 저장된 동명 캐릭터로 서버를 잘못 고르지 않게 일반 검색만 대신 답한다.
    const active = await this.loadRows(input, signal).then(
      async (rows) => {
        const candidates = await this.activeCandidates(rows)

        return candidates.active
      },
      (error: unknown) => this.loadStoredRows(input, error)
    )

    const rows = active.toSorted((left, right) =>
      nameCollator.compare(left.characterName, right.characterName)
    )

    return this.withScores(rows.slice(0, input.limit))
  }

  async candidates(
    input: NeopleCharacterSearchInput,
    signal?: AbortSignal
  ): Promise<CharacterCandidatesResponse> {
    this.assertOpen()

    // 키는 요청 이름 그대로다. Neople match는 대소문자를 무시하지만 후보에는 요청 이름과 정확히 같은 이름만 남는다.

    const { rows: candidates, source } = await this.candidateCache.get(
      input.characterName,
      (sharedSignal) => this.loadCandidates(input, sharedSignal),
      signal
    )

    const { active, names } = await this.activeCandidates(this.withImageUrls(candidates))
    const rows = active.map((row) => {
      const adventureName = names.get(`${row.serverId}/${row.characterId}`)?.adventureName ?? null

      return { ...row, adventureName }
    })

    return { result: { rows }, source }
  }

  async close(): Promise<void> {
    this.closed = true
    this.candidateCache.close()
  }

  private assertOpen(): void {
    if (this.closed) {
      throw new NeopleSearchFailure('internal')
    }
  }

  private async searchNeople(
    input: NeopleCharacterSearchInput,
    signal?: AbortSignal
  ): Promise<NeopleCharacterSearchResult> {
    try {
      return await this.searchCharacters(input, signal)
    } catch (error) {
      if (error instanceof NeopleSearchFailure) {
        throw error
      }
      throw new NeopleSearchFailure('internal', { cause: error })
    }
  }

  private async loadRows(
    input: NeopleCharacterSearchInput,
    signal?: AbortSignal
  ): Promise<CharacterImageCandidate[]> {
    const result = await this.searchNeople(input, signal)

    return this.withImageUrls(result.rows)
  }

  private withImageUrls(rows: CharacterSearchRow[]): CharacterImageCandidate[] {
    return rows.map((candidate) => {
      const imageUrl = this.characterImageUrl(candidate)

      return { ...candidate, imageUrl }
    })
  }

  private async loadCandidates(
    input: NeopleCharacterSearchInput,
    signal: AbortSignal
  ): Promise<CharacterSearchRow[]> {
    const { rows } = await this.searchNeople(input, signal)

    return sortBy(rows, [(row) => row.fame === null, 'asc'], [(row) => row.fame ?? 0, 'desc'])
  }

  private async loadStoredRows(
    input: NeopleCharacterSearchInput,
    error: unknown
  ): Promise<CharacterImageCandidate[]> {
    if (!(error instanceof NeopleSearchFailure) || error.kind !== 'unavailable') {
      throw error
    }

    let stored: StoredCharacterSearchRow[]

    try {
      stored = await this.repository.searchCharacters(input)
    } catch {
      // DB도 읽지 못하면 저장소 오류 대신 Neople 점검 응답을 그대로 준다.
      throw error
    }

    if (stored.length === 0) {
      throw error
    }

    return stored.map((row): CharacterImageCandidate => {
      const serverName = NEOPLE_SERVER_NAMES.get(row.serverId) ?? null
      const imageUrl = this.characterImageUrl(row)

      return { ...row, serverName, imageUrl }
    })
  }

  // 캐시된 후보에도 모험단명과 제거 상태를 매번 다시 적용한다.
  private async activeCandidates(rows: CharacterImageCandidate[]) {
    const stored = rows.length > 0 ? await this.repository.readAdventureNames(rows) : []
    const names = new Map(stored.map((row) => [`${row.serverId}/${row.characterId}`, row]))
    const active = rows.filter((row) => !names.get(`${row.serverId}/${row.characterId}`)?.removed)

    return { active, names }
  }

  private async withScores(rows: CharacterImageCandidate[]): Promise<CharacterSearchResult> {
    const stored = rows.length > 0 ? await this.repository.readCharacterScores(rows) : []
    const scores = new Map(
      stored.map(({ serverId, characterId, ...score }) => [`${serverId}/${characterId}`, score])
    )

    const scored = rows.map((row) => {
      const score = toCharacterRowScore(scores.get(`${row.serverId}/${row.characterId}`) ?? null)

      return { ...row, score }
    })

    return { rows: scored }
  }
}

export const emptyCharacterSearchRepository: CharacterSearchRepository = {
  readAdventureNames: async () => [],
  readCharacterScores: async () => [],
  searchCharacters: async () => []
}
