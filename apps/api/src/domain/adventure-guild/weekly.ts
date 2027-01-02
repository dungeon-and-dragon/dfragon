import type {
  CharacterEquipmentSet,
  CharacterOathSet,
  StoredWeeklyCharacter,
  TimelineCharacter
} from '@dfragon/database'
import { type CharacterRow, toCharacterRow } from '#domain/character-row.js'
import { parseSetupWarnings, type SetupWarning } from '@dfragon/server-core/domain/score/index.js'
import type { TimelineClear } from '@dfragon/server-core/domain/character-timeline/index.js'

type WeeklyClearRecord = { serverId: string; characterId: string; clears: TimelineClear[] }

// 열 이름은 Neople 타임라인의 raidName, regionName과 글자까지 같아야 클리어로 센다.
const PUBLIC_WEEKLY_CLEAR_NAMES: readonly ClearName[] = [
  { kind: 'raid', name: '디레지에 레이드' },
  { kind: 'raid', name: '무너진 성자 미카엘라' },
  { kind: 'legion', name: '아포칼립스' }
]
const OWNED_WEEKLY_CLEAR_NAMES: readonly ClearName[] = [
  ...PUBLIC_WEEKLY_CLEAR_NAMES,
  { kind: 'raid', name: '만들어진 신 나벨' },
  { kind: 'legion', name: '베누스' }
]

export type ClearName = Pick<TimelineClear, 'kind' | 'name'>
export type WeeklyClearScope = 'owned' | 'public'

export type WeeklyCharacter = CharacterRow & {
  equipmentSet: CharacterEquipmentSet | null
  oathSet: CharacterOathSet | null
  setupWarnings: SetupWarning[]
  weeklyClears: ClearName[]
}

export type AdventureWeeklyClears = {
  clearNames: ClearName[]
  characters: WeeklyCharacter[]
}

function characterKey({ serverId, characterId }: TimelineCharacter): string {
  return `${serverId}/${characterId}`
}

export function toAdventureWeeklyClears(
  characters: readonly StoredWeeklyCharacter[],
  events: readonly WeeklyClearRecord[],
  weekStart: Date,
  scope: WeeklyClearScope
): AdventureWeeklyClears {
  const clearNames = [...(scope === 'owned' ? OWNED_WEEKLY_CLEAR_NAMES : PUBLIC_WEEKLY_CLEAR_NAMES)]
  const weeklyClears = new Map<string, TimelineClear[]>()
  for (const event of events) {
    const character = characterKey(event)
    for (const clear of event.clears) {
      if (clear.occurredAt >= weekStart) {
        weeklyClears.set(character, [...(weeklyClears.get(character) ?? []), clear])
      }
    }
  }

  const weeklyCharacters = characters.map(
    ({ equipmentSet, oathSet, setupWarnings, ...character }) => {
      const clears = weeklyClears.get(characterKey(character)) ?? []
      const characterClears = clearNames.filter((clearName) =>
        clears.some(({ kind, name }) => kind === clearName.kind && name === clearName.name)
      )

      const row = toCharacterRow(character)
      const warnings = parseSetupWarnings(setupWarnings, row)

      return {
        ...row,
        equipmentSet,
        oathSet,
        setupWarnings: warnings,
        weeklyClears: characterClears
      }
    }
  )

  return { clearNames, characters: weeklyCharacters }
}
