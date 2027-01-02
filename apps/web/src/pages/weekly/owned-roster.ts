import { AccountRequestError, type OwnedAdventure } from '#entities/account'
import type { AdventureRosterRow, RosterColumn } from './AdventureRosterTable'
import { characterKey } from './api/owned-management'
import type { AdventureGroup } from './api/useOwnedManagement'
import { rosterClearColumns } from './roster-filter'

export const ADVENTURE_COLORS = {
  blue: 'bg-chart-1',
  green: 'bg-chart-3',
  yellow: 'bg-chart-4',
  pink: 'bg-chart-5',
  purple: 'bg-chart-7',
  gray: 'bg-chart-base'
} satisfies Record<OwnedAdventure['color'], string>

export function requiresVerification(group: AdventureGroup): boolean {
  return (
    group.adventure.needsVerification ||
    [group.rosterError, group.weeklyError].some(
      (error) =>
        error instanceof AccountRequestError && error.code === 'ADVENTURE_REVERIFICATION_REQUIRED'
    )
  )
}

export function rosterRows(group: AdventureGroup): AdventureRosterRow[] {
  const { adventure, roster, weekly } = group
  if (!roster || requiresVerification(group)) {
    return []
  }
  const weeklyByCharacter = new Map(
    weekly?.characters.map((character) => [characterKey(character), character])
  )
  const adventureColor = ADVENTURE_COLORS[adventure.color]

  return roster.characters.map((character) => {
    const weeklyCharacter = weeklyByCharacter.get(characterKey(character))
    const weeklyClears = weeklyCharacter?.weeklyClears ?? null
    const setupWarnings = weeklyCharacter?.setupWarnings ?? []

    return {
      ...character,
      adventureId: adventure.adventureId,
      adventureName: adventure.adventureName,
      adventureColor,
      weeklyClears,
      setupWarnings
    }
  })
}

export function orderedRosterRows(
  groups: readonly AdventureGroup[]
): readonly AdventureRosterRow[] {
  const rosters = groups.map((group) => ({ group, rows: rosterRows(group) }))
  const ranked = rosters
    .flatMap(({ rows }) => rows)
    .toSorted((left, right) => (right.fame ?? -1) - (left.fame ?? -1))

  // 통합 목록의 기본 명성 순에서 모험단별 위치를 정하고, 같은 모험단끼리 저장 순서를 적용한다.
  const ordered = new Map<string, ArrayIterator<AdventureRosterRow>>()
  for (const { group, rows } of rosters) {
    if (group.roster?.customOrder) {
      ordered.set(group.adventure.adventureId, rows.values())
    }
  }

  return ranked.map((row) => ordered.get(row.adventureId)?.next().value ?? row)
}

export function rosterColumns(groups: readonly AdventureGroup[]): RosterColumn[] {
  return rosterClearColumns(groups.flatMap((group) => group.weekly?.clearNames ?? []))
}
