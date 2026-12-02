import type { CharacterSkillStyleInput, SkillStyleSampleCharacter } from '@dfragon/database'
import type { ParseCharacterSets } from '@dfragon/server-core/application/character-basic/ports.js'
import type { OathUpgradeChoices } from '#domain/ranking-stats/index.js'

export type FetchedSkillStyle =
  | { status: 'fetched'; style: CharacterSkillStyleInput }
  | { status: 'skipped' }
  | { status: 'unavailable' }

export type FetchSkillStyle = (
  character: SkillStyleSampleCharacter,
  now: () => Date
) => Promise<FetchedSkillStyle>

export type SkillStyleCollectionPorts = {
  fetchSkillStyle: FetchSkillStyle
  readConcurrency: () => number
  now: () => Date
  pause: (ms: number) => Promise<void>
  report: (code: string, details: Readonly<Record<string, string | number>>) => void
}

export type ParseOathUpgrades = (
  oath: Readonly<Record<string, unknown>>
) => OathUpgradeChoices | undefined

export type EquipmentAdoptionSnapshotPorts = {
  parseSets: ParseCharacterSets
  parseOathUpgrades: ParseOathUpgrades
  now: () => Date
}
