import { AccountRequestError, type OwnedAdventure } from '#entities/account'
import type { ClearName } from '#entities/adventure-guild'
import type { SortDirection } from '#shared/ui/SortableHeading'
import type { AdventureRosterRow, RosterColumn } from './AdventureRosterTable'
import { characterKey } from './api/owned-management'
import type { AdventureGroup } from './api/useOwnedManagement'
import type { OwnedRosterSort } from './owned-preferences'

export const ADVENTURE_COLORS = {
  blue: { label: '파랑', style: 'bg-chart-1' },
  green: { label: '초록', style: 'bg-chart-3' },
  yellow: { label: '노랑', style: 'bg-chart-4' },
  pink: { label: '분홍', style: 'bg-chart-5' },
  purple: { label: '보라', style: 'bg-chart-7' },
  gray: { label: '회색', style: 'bg-chart-base' }
} satisfies Record<OwnedAdventure['color'], { label: string; style: string }>

const SHORT_NAMES: Readonly<Record<string, string | undefined>> = {
  '무너진 성자 미카엘라': '미카엘라',
  '디레지에 레이드': '디레지에',
  '미의 여신 베누스': '베누스'
}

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
  const done = new Map(
    weekly?.characters.map((character) => [characterKey(character), character.weeklyClears])
  )
  const adventureName = adventure.alias ?? adventure.adventureName
  const adventureColor = ADVENTURE_COLORS[adventure.color].style

  return roster.characters.map((character) => {
    const weeklyClears = done.get(characterKey(character)) ?? null

    return {
      ...character,
      adventureId: adventure.adventureId,
      adventureName,
      adventureColor,
      weeklyClears
    }
  })
}

export function sortRosterByFame(
  rows: readonly AdventureRosterRow[],
  direction: SortDirection
): AdventureRosterRow[] {
  return rows.toSorted((left, right) => {
    if (direction === 'ascending') {
      return (left.fame ?? Infinity) - (right.fame ?? Infinity)
    }

    return (right.fame ?? -1) - (left.fame ?? -1)
  })
}

export function orderedRosterRows(
  groups: readonly AdventureGroup[],
  sort: OwnedRosterSort
): readonly AdventureRosterRow[] {
  const rosters = groups.map((group) => ({ group, rows: rosterRows(group) }))
  const ranked = sortRosterByFame(
    rosters.flatMap(({ rows }) => rows),
    sort === 'ascending' ? 'ascending' : 'descending'
  )
  if (sort !== 'default') {
    return ranked
  }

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
  const indexed = new Map<string, ClearName>()
  for (const group of groups) {
    for (const clear of group.weekly?.clearNames ?? []) {
      indexed.set(`${clear.kind}/${clear.name}`, clear)
    }
  }

  return Array.from(indexed.values(), (clear) => {
    const label = SHORT_NAMES[clear.name] ?? clear.name

    return { clear, label }
  })
}
