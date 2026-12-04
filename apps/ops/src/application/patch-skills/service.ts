import type {
  JobSkillAdoption,
  JobSkillAdoptionQuery,
  PatchSkillVisibilityChange,
  SkillLevelCap
} from '@dfragon/database'
import {
  PATCH_SKILL_CHAIN_NAME,
  PATCH_SKILL_DATES,
  type PatchSkillVisibility,
  adoptedCountOf,
  defaultHiddenPatchSkillsOf
} from '@dfragon/lib/patch-skills'
import { OpsFailure } from '#domain/failure.js'
import type { PatchSkillKey, PatchSkillRepository } from './repository.js'

export type PatchSkillRow = {
  name: string
  before: number
  after: number
  defaultShown: boolean
  shown: boolean
  highestLevel: number
  levelCap: number | null
}

export type SkillLevelCapRequest = PatchSkillKey & { maxLevel: number | null }

export type PatchSkillList = {
  sampleSizes: { before: number; after: number }
  skills: PatchSkillRow[]
}

type AdoptionRates = {
  sampleSize: number
  // 증감 순서가 부동소수 오차로 흔들리지 않게 0.1%p 단위 정수로 둔다.
  tenthsByName: ReadonlyMap<string, number>
  highestLevelByName: ReadonlyMap<string, number>
}

const NO_RATES: AdoptionRates = {
  sampleSize: 0,
  tenthsByName: new Map(),
  highestLevelByName: new Map()
}

function ratesOf(adoption: JobSkillAdoption | null): AdoptionRates {
  if (adoption === null || adoption.sampleSize === 0) {
    return NO_RATES
  }

  const { sampleSize, skills } = adoption
  const tenthsByName = new Map(
    skills.map(({ name, levels }) => [
      name,
      Math.round((adoptedCountOf(levels) / sampleSize) * 1000)
    ])
  )
  const highestLevelByName = new Map(
    skills.map(({ name, levels }) => [name, Math.max(0, ...levels.map(([level]) => level))])
  )

  return { sampleSize, tenthsByName, highestLevelByName }
}

function levelCapsByName(caps: readonly SkillLevelCap[]): ReadonlyMap<string, number> {
  return new Map(caps.map(({ skillName, maxLevel }) => [skillName, maxLevel]))
}

function shownOf(name: string, defaultShown: boolean, visibility: PatchSkillVisibility): boolean {
  if (visibility.shown.includes(name)) {
    return true
  }

  if (visibility.hidden.includes(name)) {
    return false
  }

  return defaultShown
}

function isDefaultShown(jobId: string, skillName: string): boolean {
  return !defaultHiddenPatchSkillsOf(jobId).has(skillName)
}

export class PatchSkillService {
  constructor(private readonly repository: PatchSkillRepository) {}

  async readSkills(query: JobSkillAdoptionQuery): Promise<PatchSkillList> {
    const { jobId, jobGrowId } = query
    const [beforeAdoption, afterAdoption, visibility, caps] = await Promise.all([
      this.repository.readAdoption({ ...query, snapshotDate: PATCH_SKILL_DATES.before }),
      this.repository.readAdoption({ ...query, snapshotDate: PATCH_SKILL_DATES.after }),
      this.repository.readVisibility({ jobId, jobGrowId }),
      this.repository.readLevelCaps({ jobId, jobGrowId })
    ])

    const before = ratesOf(beforeAdoption)
    const after = ratesOf(afterAdoption)
    const levelCaps = levelCapsByName(caps)
    const names = new Set([...before.tenthsByName.keys(), ...after.tenthsByName.keys()])
    names.delete(PATCH_SKILL_CHAIN_NAME)

    const rows = [...names].map((name) => {
      const beforeTenths = before.tenthsByName.get(name) ?? 0
      const afterTenths = after.tenthsByName.get(name) ?? 0
      const defaultShown = isDefaultShown(jobId, name)
      const shown = shownOf(name, defaultShown, visibility)
      const highestLevel = after.highestLevelByName.get(name) ?? 0
      const levelCap = levelCaps.get(name) ?? null

      return { name, beforeTenths, afterTenths, defaultShown, shown, highestLevel, levelCap }
    })

    const changeOf = (row: (typeof rows)[number]) => row.afterTenths - row.beforeTenths
    const skills = rows
      .toSorted(
        (left, right) => changeOf(right) - changeOf(left) || left.name.localeCompare(right.name)
      )
      .map(({ beforeTenths, afterTenths, ...row }) => {
        const beforeRate = beforeTenths / 10
        const afterRate = afterTenths / 10

        return { ...row, before: beforeRate, after: afterRate }
      })

    const sampleSizes = { before: before.sampleSize, after: after.sampleSize }

    return { sampleSizes, skills }
  }

  // 기본값과 같게 고르면 행을 지워, 기본 숨김 기준이 바뀌어도 고른 적 없는 스킬은 새 기준을 따르게 한다.
  async changeVisibility(change: PatchSkillVisibilityChange): Promise<void> {
    const { jobId, jobGrowId, skillName, shown } = change

    if (skillName === PATCH_SKILL_CHAIN_NAME) {
      throw new OpsFailure('request')
    }

    if (shown === isDefaultShown(jobId, skillName)) {
      await this.repository.resetVisibility({ jobId, jobGrowId, skillName })

      return
    }

    await this.repository.setVisibility(change)
  }

  async changeLevelCap({ maxLevel, ...skill }: SkillLevelCapRequest): Promise<void> {
    if (maxLevel === null) {
      await this.repository.resetLevelCap(skill)

      return
    }

    await this.repository.setLevelCap({ ...skill, maxLevel })
  }
}
