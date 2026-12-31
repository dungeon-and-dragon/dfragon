import type { CharacterBasicInput, CharacterHistoryScore } from '@dfragon/database'
import type { CharacterScoreSource } from '#application/character-detail/index.js'
import { cardScoreCalculator } from '@dfragon/server-core/domain/character-card/index.js'
import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import { toCalculatedScore, toScoreEngineInput } from '@dfragon/server-core/domain/score/index.js'
import { calculateSetupWarnings } from '@dfragon/server-core/application/character-detail/index.js'
import type { CalculateScore } from '@dfragon/server-core/application/character-detail/ports.js'
import type { CharacterPayloads } from '@dfragon/server-core/domain/character-detail/index.js'
import type { CharacterFetched } from '#domain/character-events.js'
import { toSectionBodies } from '@dfragon/server-core/domain/character-history/index.js'
import type {
  CharacterRecordFailure,
  ParseCharacterBasic,
  ParseCharacterSets,
  ParseCharacterSkillStyle
} from '@dfragon/server-core/application/character-basic/ports.js'
import type { CharacterBasicRepository } from './repository.js'

export interface CharacterBasicDependencies {
  readonly calculateScore: CalculateScore
  readonly parseBasic: ParseCharacterBasic
  readonly parseSkillStyle: ParseCharacterSkillStyle
  readonly parseSets: ParseCharacterSets
  readonly reportFailure: (failure: CharacterRecordFailure) => void
}

export class CharacterBasicService {
  constructor(
    private readonly repository: CharacterBasicRepository,
    private readonly ports: CharacterBasicDependencies
  ) {}

  record({
    serverId,
    characterId,
    payloads,
    fetchedAt,
    observation,
    adventureObservedAt
  }: CharacterFetched): void {
    const parsedBasic = this.ports.parseBasic(payloads.basic)

    // 모험단 이름이 없는 캐릭터처럼 characters에 넣을 수 없는 응답은 저장하지 않는다.
    if (
      parsedBasic === undefined ||
      parsedBasic.serverId !== serverId ||
      parsedBasic.characterId !== characterId
    ) {
      return
    }

    const parsedSkillStyle = this.ports.parseSkillStyle(payloads.skill_style)
    const parsedSets = this.ports.parseSets(payloads)
    // 스킬 스타일, 점수, 이력 행은 characters를 참조하고 세트는 characters 행을 고치므로 기본 정보를 저장한 뒤에 저장한다.
    this.repository.recordBasic(parsedBasic, adventureObservedAt).then(
      () => {
        this.recordScoreAndHistory(parsedBasic, payloads, fetchedAt, observation).catch(() =>
          this.ports.reportFailure('CHARACTER_HISTORY_RECORD_FAILED')
        )

        if (parsedSets !== undefined) {
          this.repository
            .recordSets({ serverId, characterId, ...parsedSets, fetchedAt })
            .catch(() => this.ports.reportFailure('CHARACTER_SETS_RECORD_FAILED'))
        }

        if (parsedSkillStyle === undefined) {
          return
        }

        this.repository
          .recordSkillStyle({ serverId, characterId, ...parsedSkillStyle, fetchedAt })
          .catch(() => this.ports.reportFailure('CHARACTER_SKILL_STYLE_RECORD_FAILED'))
      },
      () => this.ports.reportFailure('CHARACTER_BASIC_RECORD_FAILED')
    )
  }

  async recordRefreshedHistory(
    { payloads, items, role, fetchedAt, adventureObservedAt }: CharacterScoreSource,
    signal: AbortSignal
  ): Promise<void> {
    const basic = this.ports.parseBasic(payloads.basic)
    if (basic === undefined) {
      throw new CharacterDetailFailure('internal')
    }

    const input = toScoreEngineInput(payloads, items)
    const result = await this.ports.calculateScore(input, cardScoreCalculator(role), signal)
    signal.throwIfAborted()
    await this.repository.recordBasic(basic, adventureObservedAt)
    await this.writeHistory(basic, payloads, fetchedAt, toCalculatedScore(result, new Date()))
  }

  // 점수 이력에 그 점수를 함께 넣으므로 이력은 점수 계산이 끝난 뒤에 저장한다.
  private async recordScoreAndHistory(
    basic: CharacterBasicInput,
    payloads: CharacterPayloads,
    fetchedAt: Date,
    observation: CharacterFetched['observation']
  ): Promise<void> {
    const { serverId, characterId, jobId, jobGrowId } = basic
    const observed = await observation
    if (observed !== null) {
      calculateSetupWarnings(observed, this.ports.calculateScore)
        .then((setup) =>
          this.repository.recordSetupWarnings({
            serverId,
            characterId,
            observedAt: fetchedAt,
            ...setup
          })
        )
        .catch(() => this.ports.reportFailure('CHARACTER_SETUP_WARNINGS_RECORD_FAILED'))
    }

    const calculated = observed?.score ?? null

    if (calculated !== null) {
      this.repository
        .recordScore({ serverId, characterId, job: { jobId, jobGrowId }, ...calculated })
        .catch(() => this.ports.reportFailure('CHARACTER_SCORE_RECORD_FAILED'))
    }

    await this.writeHistory(basic, payloads, fetchedAt, calculated)
  }

  private writeHistory(
    { serverId, characterId, ...basic }: CharacterBasicInput,
    payloads: CharacterPayloads,
    fetchedAt: Date,
    score: CharacterHistoryScore | null
  ): Promise<void> {
    return this.repository.recordHistory({
      serverId,
      characterId,
      observedAt: fetchedAt,
      basic,
      sections: toSectionBodies(payloads),
      score
    })
  }
}
