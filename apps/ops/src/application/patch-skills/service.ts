import type {
  JobSkillAdoption,
  JobSkillAdoptionQuery,
  PatchSkillVisibilityChange
} from '@dfragon/database'
import {
  PATCH_SKILL_CHAIN_NAME,
  PATCH_SKILL_DATES,
  type PatchSkillVisibility,
  adoptedCountOf,
  defaultHiddenPatchSkillsOf
} from '@dfragon/lib/patch-skills'
import { OpsFailure } from '#domain/failure.js'
import type { PatchSkillRepository } from './repository.js'

export type PatchSkillRow = {
  name: string
  before: number
  after: number
  defaultShown: boolean
  shown: boolean
}

export type PatchSkillList = {
  sampleSizes: { before: number; after: number }
  skills: PatchSkillRow[]
}

type AdoptionRates = {
  sampleSize: number
  // 증감 순서가 부동소수 오차로 흔들리지 않게 0.1%p 단위 정수로 둔다.
  tenthsByName: ReadonlyMap<string, number>
}

const NO_RATES: AdoptionRates = { sampleSize: 0, tenthsByName: new Map() }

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

  return { sampleSize, tenthsByName }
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
    const [beforeAdoption, afterAdoption, visibility] = await Promise.all([
      this.repository.readAdoption({ ...query, snapshotDate: PATCH_SKILL_DATES.before }),
      this.repository.readAdoption({ ...query, snapshotDate: PATCH_SKILL_DATES.after }),
      this.repository.readVisibility({ jobId, jobGrowId })
    ])

    const before = ratesOf(beforeAdoption)
    const after = ratesOf(afterAdoption)
    const names = new Set([...before.tenthsByName.keys(), ...after.tenthsByName.keys()])
    names.delete(PATCH_SKILL_CHAIN_NAME)

    const rows = [...names].map((name) => {
      const beforeTenths = before.tenthsByName.get(name) ?? 0
      const afterTenths = after.tenthsByName.get(name) ?? 0
      const defaultShown = isDefaultShown(jobId, name)
      const shown = shownOf(name, defaultShown, visibility)

      return { name, beforeTenths, afterTenths, defaultShown, shown }
    })

    const changeOf = (row: (typeof rows)[number]) => row.afterTenths - row.beforeTenths
    const skills = rows
      .toSorted(
        (left, right) => changeOf(right) - changeOf(left) || left.name.localeCompare(right.name)
      )
      .map(({ name, beforeTenths, afterTenths, defaultShown, shown }) => {
        const beforeRate = beforeTenths / 10
        const afterRate = afterTenths / 10

        return { name, before: beforeRate, after: afterRate, defaultShown, shown }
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
}
