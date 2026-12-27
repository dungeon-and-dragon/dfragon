import { isNonblankString } from '@dfragon/lib/utils/shape-check'
import { cardScoreCalculator } from '@dfragon/server-core/domain/character-card/index.js'
import type {
  CharacterDetailSection,
  CharacterPayload
} from '@dfragon/server-core/domain/character-detail/index.js'
import {
  amplificationWarnings,
  awakeningCooldownWarnings,
  buffCreatureReplacementInput,
  buffCreatureWarnings,
  equipmentAmplifications,
  identifyCreature,
  isCrusaderBuffStat,
  type MainStatInput,
  missingEnchantWarnings,
  registeredBuffCreature,
  type ScoreEngineInput,
  type ScoreEngineResult,
  type ScoreMainStat,
  type SetupWarning,
  setupWarningRole,
  toScoreEngineInput
} from '@dfragon/server-core/domain/score/index.js'
import type { WarningSource } from '#application/character-detail/index.js'
import type { AdventureSetupWarningRefreshDependencies } from './ports.js'

type WarningRole = MainStatInput['role']
type CharacterJob = Pick<MainStatInput, 'jobName' | 'jobGrowName'>
type WarningCheck = SetupWarning[] | null
type FullScore = { input: ScoreEngineInput; result: ScoreEngineResult | null }
type WarningChecks = Record<SetupWarning['kind'], WarningCheck>

function characterJob(
  equipment: CharacterPayload,
  status?: CharacterPayload | null,
  basic?: CharacterPayload | null
): CharacterJob | null {
  const headers = [equipment, status, basic]
  const jobName = headers.map((header) => header?.jobName).find(isNonblankString)
  const jobGrowName = headers.map((header) => header?.jobGrowName).find(isNonblankString)
  if (jobName === undefined || jobGrowName === undefined) {
    return null
  }

  return { jobName, jobGrowName }
}

export class CharacterSetupWarningChecks {
  private status: Promise<CharacterPayload | null> | undefined
  private fullScore: Promise<FullScore> | undefined
  private failed = false

  constructor(
    private readonly source: WarningSource,
    private readonly ports: Pick<
      AdventureSetupWarningRefreshDependencies,
      'calculateScore' | 'mainStat'
    >,
    private readonly signal: AbortSignal
  ) {}

  async check(): Promise<{ checks: WarningChecks; failed: boolean }> {
    this.signal.throwIfAborted()
    const equipmentPayload = await this.source.load('equipment')
    const { equipment } = equipmentPayload
    const missingEnchant = Array.isArray(equipment) ? missingEnchantWarnings(equipment) : null
    const job = await this.loadJob(equipmentPayload)
    const knownRole = job !== null ? setupWarningRole(job, null) : null
    const skill =
      job !== null && knownRole !== 'dealer'
        ? this.load('skill_style').then((payload) => payload?.skill)
        : Promise.resolve(null)
    const role =
      job !== null && knownRole === null
        ? skill.then((skill) => setupWarningRole(job, skill))
        : Promise.resolve(knownRole)
    const [amplification, buffCreature, awakeningCooldown] = await Promise.all([
      this.checkAmplification(equipment, job, role).catch(() => this.markFailure()),
      role.then((resolved) => this.checkBuffCreature(resolved)).catch(() => this.markFailure()),
      role.then(async (resolved) => {
        if (resolved === 'dealer') {
          return []
        }

        if (resolved === 'buffer') {
          return awakeningCooldownWarnings(job?.jobName, await skill)
        }

        return null
      })
    ])

    return {
      checks: { amplification, missingEnchant, buffCreature, awakeningCooldown },
      failed: this.failed
    }
  }

  private markFailure(): null {
    this.failed = true

    return null
  }

  private async load(section: CharacterDetailSection): Promise<CharacterPayload | null> {
    try {
      this.signal.throwIfAborted()

      return await this.source.load(section)
    } catch {
      return this.markFailure()
    }
  }

  private loadStatus(): Promise<CharacterPayload | null> {
    this.status ??= this.load('status')

    return this.status
  }

  private async loadJob(equipment: CharacterPayload): Promise<CharacterJob | null> {
    const equipped = characterJob(equipment)
    if (equipped !== null) {
      return equipped
    }
    const status = await this.loadStatus()
    const statusJob = characterJob(equipment, status)
    if (statusJob !== null) {
      return statusJob
    }

    return characterJob(equipment, status, await this.load('basic'))
  }

  private async checkAmplification(
    equipment: unknown,
    job: CharacterJob | null,
    resolvedRole: Promise<WarningRole | null>
  ): Promise<WarningCheck> {
    if (!Array.isArray(equipment)) {
      return null
    }
    const amplifications = equipmentAmplifications(equipment)
    if (amplifications.length === 0) {
      return []
    }
    const role = await resolvedRole
    if (job === null || role === null) {
      return null
    }

    if (
      amplifications.every(({ actualStat }) => isCrusaderBuffStat(job.jobName, role, actualStat))
    ) {
      return []
    }
    const mainStat = await this.loadMainStat({ ...job, role })
    if (mainStat === undefined) {
      return null
    }

    return amplificationWarnings(amplifications, mainStat, job.jobName, role)
  }

  private async loadMainStat(input: MainStatInput): Promise<ScoreMainStat | undefined> {
    this.signal.throwIfAborted()
    const initial = await this.ports.mainStat(input, this.signal)
    const stat =
      initial !== null && 'needs' in initial && initial.needs === 'status'
        ? await this.mainStatWithStatus(input)
        : initial
    if (stat === null) {
      return undefined
    }

    if ('mainStat' in stat) {
      return stat.mainStat
    }

    if (stat.needs === 'full') {
      const { result } = await this.loadFullScore(input.role)

      return result?.display.mainStat
    }

    return undefined
  }

  private async mainStatWithStatus(input: MainStatInput) {
    const payload = await this.loadStatus()
    if (!Array.isArray(payload?.status)) {
      return null
    }
    this.signal.throwIfAborted()

    return this.ports.mainStat({ ...input, status: payload.status }, this.signal)
  }

  private async checkBuffCreature(role: WarningRole | null): Promise<WarningCheck> {
    if (role === null) {
      return null
    }

    if (role === 'dealer') {
      return []
    }
    const registration = await this.load('buff_creature')
    const registered = registeredBuffCreature(registration?.skill)
    if (registered === undefined) {
      return null
    }

    if (registered === null) {
      return []
    }
    const creature = await this.load('creature')
    const equipped = identifyCreature(creature?.creature)
    if (equipped === undefined) {
      return null
    }

    if (equipped === null || equipped.itemId === registered.itemId) {
      return []
    }
    const { input, result } = await this.loadFullScore(role)
    const replacement = buffCreatureReplacementInput(input, result)
    if (replacement === null) {
      return null
    }
    this.signal.throwIfAborted()
    const changed = await this.ports.calculateScore(replacement, 'buff', this.signal)

    return buffCreatureWarnings(result, changed)
  }

  private loadFullScore(role: WarningRole): Promise<FullScore> {
    this.fullScore ??= this.calculateFullScore(role)

    return this.fullScore
  }

  private async calculateFullScore(role: WarningRole): Promise<FullScore> {
    this.signal.throwIfAborted()
    const { payloads, items, missingItems } = await this.source.full()
    this.signal.throwIfAborted()
    const input = toScoreEngineInput(payloads, items)
    const result = missingItems
      ? null
      : await this.ports.calculateScore(input, cardScoreCalculator(role), this.signal)

    return { input, result }
  }
}
