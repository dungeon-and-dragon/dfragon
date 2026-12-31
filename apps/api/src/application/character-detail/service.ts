import {
  projectCharacterCard,
  cardScoreCalculator,
  withCardScore,
  withEquipmentScore
} from '@dfragon/server-core/domain/character-card/index.js'
import type { CatalogDetail } from '@dfragon/server-core/domain/character-catalog/index.js'
import {
  projectCharacterDetails,
  projectCharacterFreshness,
  type CharacterDetailSection,
  type CharacterIdentity,
  type CharacterPayload,
  type CharacterPayloads,
  type FetchedCharacterPayloads
} from '@dfragon/server-core/domain/character-detail/index.js'
import type { CharacterRole } from '@dfragon/server-core/domain/character-role.js'
import {
  CharacterDetailFailure,
  characterDetailFailure
} from '@dfragon/server-core/domain/character-failure.js'
import {
  type CharacterScoreObservation,
  toCalculatedScore,
  toScoreEngineInput
} from '@dfragon/server-core/domain/score/index.js'
import {
  enrichCharacterDetails,
  hasUnavailableItemDetail
} from '@dfragon/server-core/application/character-catalog/index.js'
import type { CharacterCatalog } from '@dfragon/server-core/application/character-catalog/ports.js'
import {
  type LoadCharacter,
  type ReadStoredPayloads,
  createCharacterCache
} from './character-cache.js'
import {
  type NeopleStageTimings,
  elapsedMs
} from '@dfragon/server-core/application/character-detail/index.js'
import type {
  CalculateScore,
  PublishCharacterFetched,
  FetchCharacterDetails,
  FetchCharacterSection
} from '@dfragon/server-core/application/character-detail/ports.js'
import { createWarningSectionCache } from './warning-section-cache.js'

export interface CharacterDetailResponse {
  body: Buffer<ArrayBuffer>
  reused: boolean
}

export interface CharacterScoreSource {
  adventureObservedAt: Date
  fetchedAt: Date
  /** 캐시 항목이 가진 원문 객체 그대로라 같은 항목이면 같은 객체다. 항목에 묶은 값의 key로 쓰고 바꾸지 않는다. */
  payloads: CharacterPayloads
  role: CharacterRole | null
  items: ReadonlyMap<string, CatalogDetail>
  missingItems: boolean
}

export interface WarningSource {
  adventureObservedAt: Date
  fetchedAt: Date
  load: (section: CharacterDetailSection) => Promise<CharacterPayload>
  full: () => Promise<CharacterScoreSource>
}

export interface CharacterDetailDependencies {
  fetchDetails: FetchCharacterDetails
  fetchSection?: FetchCharacterSection
  catalog: CharacterCatalog
  calculateScore: CalculateScore
  onDetailViewed?: (identity: CharacterIdentity) => Promise<void>
  publishCharacterFetched?: PublishCharacterFetched
  readStoredDetail?: ReadStoredCharacterDetail
  readStoredPayloads?: ReadStoredPayloads
  readFreshStoredPayloads?: ReadStoredPayloads
}

export type ReadStoredCharacterDetail = (
  identity: CharacterIdentity,
  signal: AbortSignal
) => Promise<object | null>

type CharacterCache = ReturnType<typeof createCharacterCache>
type WarningSectionCache = ReturnType<typeof createWarningSectionCache>

const unrecordedTimings: NeopleStageTimings = {
  record: () => undefined,
  markShared: () => undefined
}

export class CharacterDetailService {
  private readonly shutdown = new AbortController()
  private readonly active = new Set<Promise<unknown>>()
  private readonly characters: CharacterCache
  private readonly warningSections: WarningSectionCache | undefined
  // Keyed by the cached character object, a body lives exactly as long as that cache entry: an expired,
  // evicted or refreshed entry takes its body with it.
  private readonly bodies = new WeakMap<FetchedCharacterPayloads, Buffer<ArrayBuffer>>()
  private readonly avatarViews = new WeakMap<FetchedCharacterPayloads, { avatar: unknown }>()

  constructor(private readonly ports: CharacterDetailDependencies) {
    this.characters = createCharacterCache(async (identity, fetchSignal, recordStage) => {
      fetchSignal.throwIfAborted()
      const adventureObservedAt = new Date()
      const payloads = await this.ports.fetchDetails(identity, fetchSignal, recordStage)
      const fetchedAt = new Date()

      return { payloads, fetchedAt, adventureObservedAt }
    }, this.ports.readFreshStoredPayloads)
    this.warningSections = ports.fetchSection && createWarningSectionCache(ports.fetchSection)
  }

  get(
    identity: CharacterIdentity,
    signal: AbortSignal,
    timings: NeopleStageTimings
  ): Promise<CharacterDetailResponse> {
    return this.track(this.respond(identity, signal, timings, this.characters.get))
  }

  refresh(
    identity: CharacterIdentity,
    signal: AbortSignal,
    timings: NeopleStageTimings
  ): Promise<CharacterDetailResponse> {
    return this.track(this.respond(identity, signal, timings, this.characters.refresh))
  }

  /** 상세 조회와 같은 캐시의 원문으로 점수 입력 재료만 돌려주며, 상세 본문을 저장하거나 조회를 알리지 않는다. */
  scoreSource(
    identity: CharacterIdentity,
    signal: AbortSignal,
    timings: NeopleStageTimings
  ): Promise<CharacterScoreSource> {
    return this.track(this.loadScoreSource(identity, signal, timings, this.characters.get))
  }

  refreshScoreSource(
    identity: CharacterIdentity,
    signal: AbortSignal,
    timings: NeopleStageTimings
  ): Promise<CharacterScoreSource> {
    return this.track(this.loadScoreSource(identity, signal, timings, this.characters.refresh))
  }

  warningSource(identity: CharacterIdentity, requestSignal: AbortSignal): Promise<WarningSource> {
    const signal = AbortSignal.any([requestSignal, this.shutdown.signal])

    return this.track(this.loadWarningSource(identity, signal))
  }

  async recentBasic(identity: CharacterIdentity, signal: AbortSignal) {
    const recent = await this.characters.recentLive(identity, signal, unrecordedTimings)
    if (recent !== undefined) {
      const { payloads, fetchedAt, adventureObservedAt = fetchedAt } = recent.character

      return { basic: payloads.basic, observedAt: adventureObservedAt }
    }
  }

  async avatarSource(identity: CharacterIdentity, requestSignal: AbortSignal): Promise<unknown> {
    const signal = AbortSignal.any([requestSignal, this.shutdown.signal])
    signal.throwIfAborted()
    const cached = this.characters.getCached(identity)

    if (cached !== undefined) {
      const view = this.avatarViews.get(cached)

      return (view ?? cached.payloads.avatar).avatar
    }

    if (this.warningSections === undefined) {
      throw new CharacterDetailFailure('unavailable')
    }

    const { avatar } = await this.track(
      this.warningSections.source(identity, signal).load('avatar')
    )

    return avatar
  }

  storedScoreSource(identity: CharacterIdentity, requestSignal: AbortSignal) {
    const signal = AbortSignal.any([requestSignal, this.shutdown.signal])

    return this.track(this.loadStoredScoreSource(identity, signal))
  }

  async close(): Promise<void> {
    this.shutdown.abort()
    await Promise.allSettled([
      ...this.active,
      this.characters.close(),
      this.warningSections?.close(),
      this.ports.catalog.close()
    ])
  }

  private async buildResponse(
    identity: CharacterIdentity,
    character: FetchedCharacterPayloads,
    signal: AbortSignal,
    timings: NeopleStageTimings
  ): Promise<{ response: CharacterDetailResponse; observation: CharacterScoreObservation | null }> {
    signal.throwIfAborted()
    const reusable = this.bodies.get(character)

    if (reusable !== undefined) {
      return { response: { body: reusable, reused: true }, observation: null }
    }

    const { payloads, fetchedAt } = character
    const projected = projectCharacterDetails(identity, payloads, fetchedAt)
    const freshness = projectCharacterFreshness(fetchedAt)
    const catalogStartedAt = performance.now()
    const { details, items } = await enrichCharacterDetails(projected, this.ports.catalog, signal)
    timings.record('catalog', elapsedMs(catalogStartedAt))
    signal.throwIfAborted()
    this.avatarViews.set(character, { avatar: details.avatar })
    const unscored = projectCharacterCard(projected)
    const input = toScoreEngineInput(payloads, items)
    const [result, equipmentResult] = await Promise.all([
      this.ports.calculateScore(
        { ...input, statusAnalysis: true },
        cardScoreCalculator(unscored.role),
        signal
      ),
      unscored.role === 'buffer' ? this.ports.calculateScore(input, 'equipment', signal) : null
    ])
    const score = toCalculatedScore(result, new Date())
    const card = withEquipmentScore(withCardScore(unscored, result), equipmentResult)
    // Plain JSON.stringify output with no replacer, spaces or HTML escaping, so the stored bytes match what a
    // JSON response sends.
    const body = Buffer.from(
      JSON.stringify({ ...details, freshness, card, statusAnalysis: result?.statusAnalysis })
    )

    // An unavailable item stays out of the stored body so the next request looks it up again.
    const missingItems = hasUnavailableItemDetail(details)
    if (!this.bodies.has(character) && !missingItems) {
      this.bodies.set(character, body)
    }

    return {
      response: { body, reused: false },
      observation: { input, result, score, missingItems }
    }
  }

  private async respond(
    identity: CharacterIdentity,
    requestSignal: AbortSignal,
    timings: NeopleStageTimings,
    loadCharacter: LoadCharacter
  ): Promise<CharacterDetailResponse> {
    const signal = AbortSignal.any([requestSignal, this.shutdown.signal])
    const response = await this.loadResponse(identity, signal, timings, loadCharacter)
    if (!signal.aborted) {
      await this.ports.onDetailViewed?.(identity)
    }

    return response
  }

  private async loadResponse(
    identity: CharacterIdentity,
    signal: AbortSignal,
    timings: NeopleStageTimings,
    loadCharacter: LoadCharacter
  ): Promise<CharacterDetailResponse> {
    try {
      if (signal.aborted) {
        throw new CharacterDetailFailure('internal')
      }

      const { character, source } = await loadCharacter(identity, signal, timings)
      const built = this.buildResponse(identity, character, signal, timings)
      if (source === 'stored') {
        return (await built).response
      }

      const observation = built.then(
        (value) => value.observation,
        () => null
      )

      // 받은 뒤에 내서, 존재하지 않는 캐릭터 ID로 구독자가 기록을 만들지 않게 한다.
      this.ports.publishCharacterFetched?.(
        identity,
        character.payloads,
        character.fetchedAt,
        observation,
        character.adventureObservedAt ?? character.fetchedAt
      )

      return (await built).response
    } catch (error) {
      const failure = characterDetailFailure(error)

      if (failure.kind !== 'unavailable') {
        throw failure
      }

      return this.respondStored(identity, signal, failure)
    }
  }

  private async respondStored(
    identity: CharacterIdentity,
    signal: AbortSignal,
    failure: CharacterDetailFailure
  ): Promise<CharacterDetailResponse> {
    let stored: object | null = null

    try {
      stored = (await this.ports.readStoredDetail?.(identity, signal)) ?? null
    } catch {
      // DB도 읽지 못하면 저장소 오류 대신 Neople 점검 응답을 그대로 준다.
    }

    if (stored === null) {
      throw failure
    }

    const body = Buffer.from(JSON.stringify(stored))

    return { body, reused: false }
  }

  private async loadScoreSource(
    identity: CharacterIdentity,
    requestSignal: AbortSignal,
    timings: NeopleStageTimings,
    loadCharacter: LoadCharacter
  ): Promise<CharacterScoreSource> {
    const signal = AbortSignal.any([requestSignal, this.shutdown.signal])

    try {
      if (signal.aborted) {
        throw new CharacterDetailFailure('internal')
      }

      const { character } = await loadCharacter(identity, signal, timings)

      return await this.projectScoreSource(identity, character, signal)
    } catch (error) {
      throw characterDetailFailure(error)
    }
  }

  private async loadStoredScoreSource(identity: CharacterIdentity, signal: AbortSignal) {
    signal.throwIfAborted()
    const character = await this.ports.readStoredPayloads?.(identity)
    if (character == null) {
      return null
    }

    signal.throwIfAborted()
    const { payloads, fetchedAt } = character
    const projected = projectCharacterDetails(identity, payloads, fetchedAt)
    const { role } = projectCharacterCard(projected)

    return {
      payloads,
      fetchedAt,
      role,
      loadItems: () => this.track(this.loadStoredItems(projected, signal))
    }
  }

  private async loadStoredItems(
    projected: ReturnType<typeof projectCharacterDetails>,
    signal: AbortSignal
  ) {
    signal.throwIfAborted()
    const { items } = await enrichCharacterDetails(projected, this.ports.catalog, signal)
    signal.throwIfAborted()

    return items
  }

  private async loadWarningSource(
    identity: CharacterIdentity,
    signal: AbortSignal
  ): Promise<WarningSource> {
    try {
      const recent = this.characters.recentLive(identity, signal, unrecordedTimings)
      let sections: ReturnType<WarningSectionCache['source']>
      if (recent === undefined && this.warningSections !== undefined) {
        sections = this.warningSections.source(identity, signal)
      } else {
        const { character } = await (recent ??
          this.characters.refresh(identity, signal, unrecordedTimings))
        sections = {
          fetchedAt: character.fetchedAt,
          adventureObservedAt: character.adventureObservedAt ?? character.fetchedAt,
          load: async (section) => {
            signal.throwIfAborted()

            return character.payloads[section]
          },
          loadAll: async () => character
        }
      }

      let full: Promise<CharacterScoreSource> | undefined

      return {
        fetchedAt: sections.fetchedAt,
        adventureObservedAt: sections.adventureObservedAt,
        load: sections.load,
        full: () => {
          full ??= this.track(
            sections
              .loadAll()
              .then((character) => this.projectScoreSource(identity, character, signal))
          )

          return full
        }
      }
    } catch (error) {
      throw characterDetailFailure(error)
    }
  }

  private async projectScoreSource(
    identity: CharacterIdentity,
    { payloads, fetchedAt, adventureObservedAt = fetchedAt }: FetchedCharacterPayloads,
    signal: AbortSignal
  ): Promise<CharacterScoreSource> {
    signal.throwIfAborted()
    const projected = projectCharacterDetails(identity, payloads, fetchedAt)
    const { details, items } = await enrichCharacterDetails(projected, this.ports.catalog, signal)
    signal.throwIfAborted()
    const { role } = projectCharacterCard(projected)
    const missingItems = hasUnavailableItemDetail(details)

    return { payloads, role, items, fetchedAt, adventureObservedAt, missingItems }
  }

  private track<T>(operation: Promise<T>): Promise<T> {
    this.active.add(operation)
    operation.finally(() => this.active.delete(operation)).catch(() => undefined)

    return operation
  }
}
