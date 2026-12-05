import { isRecord } from '@dfragon/lib/utils/shape-check'
import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import { type AppliedSimulation, records } from './applied-simulation.js'
import { type EnchantCardIndex, enchantCardFames } from './enchant-card-fames.js'
import { sameValue, statusFame } from './fame.js'
import { FAME_STATUS } from './fame-tables.js'

/** 캐릭터 섹션 이력의 한 행이다. 섹션 내용이 바뀐 수집에만 행이 있고, 한 번 수집한 섹션들은 시각이 같다. */
export interface SectionSnapshot {
  readonly section: string
  readonly observedAt: Date
  readonly data: unknown
}

const EQUIPMENT_SECTION = 'equipment'
const STATUS_SECTION = 'status'
// 이 섹션이 함께 바뀐 수집은 장비 밖의 명성 변화가 섞인다.
const OTHER_FAME_SECTIONS = ['avatar', 'creature', 'oath', 'mist_assimilation']

export const CARD_HISTORY_SECTIONS = [EQUIPMENT_SECTION, STATUS_SECTION, ...OTHER_FAME_SECTIONS]

// 2026-12-03 08시(UTC)부터 Neople 상태 응답의 모험가 명성이 장비 변경을 반영하지 않는다.
const FAME_STALE_SINCE = Date.parse('2026-12-03T08:00:00Z')
const MAX_COMBINATIONS = 4096

interface CardChange {
  readonly slotId: string
  readonly worn: readonly number[]
  readonly next: readonly number[]
}

function slotsOf(equipment: unknown): Map<string, CharacterPayload> {
  const items = isRecord(equipment) ? records(equipment.equipment) : []

  return new Map(
    items.flatMap((item) => {
      if (typeof item.slotId !== 'string') {
        return []
      }

      return [[item.slotId, item] as const]
    })
  )
}

function withoutEnchant(slot: CharacterPayload | undefined): unknown {
  if (slot === undefined) {
    return null
  }

  const { enchant: _enchant, ...rest } = slot

  return rest
}

function setFame(equipment: unknown): number {
  const infos = isRecord(equipment) ? records(equipment.setItemInfo) : []

  return infos.reduce((sum, info) => {
    const active = isRecord(info.active) ? info.active : {}
    const fame = records(active.status).find(({ name }) => name === FAME_STATUS)?.value

    if (typeof fame !== 'number') {
      return sum
    }

    return sum + fame
  }, 0)
}

/** 카드만 바뀐 부위의 앞뒤 명성 후보다. 다른 칸이 바뀐 부위나 표에 없는 카드가 있으면 null이다. */
function cardChanges(
  cards: EnchantCardIndex,
  before: unknown,
  after: unknown
): CardChange[] | null {
  const beforeSlots = slotsOf(before)
  const afterSlots = slotsOf(after)
  const slotIds = new Set([...beforeSlots.keys(), ...afterSlots.keys()])
  const changes: CardChange[] = []

  for (const slotId of slotIds) {
    const worn = beforeSlots.get(slotId)
    const next = afterSlots.get(slotId)

    if (sameValue(worn, next)) {
      continue
    }

    if (worn === undefined || next === undefined) {
      return null
    }

    if (!sameValue(withoutEnchant(worn), withoutEnchant(next))) {
      return null
    }

    const wornFames = enchantCardFames(cards, slotId, worn.enchant, null)
    const nextFames = enchantCardFames(cards, slotId, next.enchant, null)

    if (wornFames.length === 0 || nextFames.length === 0) {
      return null
    }

    changes.push({ slotId, worn: wornFames, next: nextFames })
  }

  if (setFame(before) !== setFame(after)) {
    return null
  }

  return changes
}

/** 바꾼 카드의 명성 조합 가운데 명성 변화와 맞는 조합에서 `slotId`의 새 카드 명성을 모은다. */
function matchingFames(changes: readonly CardChange[], fameChange: number, slotId: string) {
  const combinations = changes.reduce(
    (count, { worn, next }) => count * worn.length * next.length,
    1
  )

  if (combinations > MAX_COMBINATIONS) {
    return new Set<number>()
  }

  let partials = [{ delta: 0, target: null as number | null }]

  for (const change of changes) {
    partials = partials.flatMap((partial) =>
      change.worn.flatMap((worn) =>
        change.next.map((next) => {
          const delta = partial.delta + next - worn
          const target = change.slotId === slotId ? next : partial.target

          return { delta, target }
        })
      )
    )
  }

  return new Set(
    partials.flatMap(({ delta, target }) => {
      if (delta !== fameChange || target === null) {
        return []
      }

      return [target]
    })
  )
}

function latestBefore(rows: readonly SectionSnapshot[], at: number, inclusive: boolean) {
  return rows.findLast(({ observedAt }) => {
    const time = observedAt.getTime()

    return time < at || (inclusive && time === at)
  })
}

/**
 * 착용 카드의 명성을 캐릭터 이력으로 정한다. 그 부위 카드가 지금 마법부여로 바뀐 마지막 수집에서 카드만 바뀌었고, 바꾼 카드 명성의
 * 조합 가운데 명성 변화와 맞는 것이 지금 카드의 명성 하나로 모일 때만 그 명성이다.
 */
export function wornCardFameFromHistory(
  cards: EnchantCardIndex,
  rows: readonly SectionSnapshot[],
  slotId: string,
  enchant: unknown
): number | null {
  const equipment = rows.filter(({ section }) => section === EQUIPMENT_SECTION)
  const status = rows.filter(({ section }) => section === STATUS_SECTION)
  const index = equipment.findLastIndex((row, position) => {
    const previous = equipment[position - 1]

    return (
      previous !== undefined &&
      !sameValue(
        slotsOf(previous.data).get(slotId)?.enchant,
        slotsOf(row.data).get(slotId)?.enchant
      )
    )
  })

  const before = equipment[index - 1]
  const after = equipment[index]

  if (before === undefined || after === undefined) {
    return null
  }

  const start = before.observedAt.getTime()
  const end = after.observedAt.getTime()

  if (!sameValue(slotsOf(after.data).get(slotId)?.enchant, enchant) || end >= FAME_STALE_SINCE) {
    return null
  }

  const othersChanged = rows.some(({ section, observedAt }) => {
    const time = observedAt.getTime()

    return OTHER_FAME_SECTIONS.includes(section) && time > start && time <= end
  })

  const changes = cardChanges(cards, before.data, after.data)
  const fameBefore = statusFame(latestBefore(status, end, false)?.data)
  const fameAfter = statusFame(latestBefore(status, end, true)?.data)

  if (othersChanged || changes === null || fameBefore === null || fameAfter === null) {
    return null
  }

  const fames = matchingFames(changes, fameAfter - fameBefore, slotId)
  const [fame, ...others] = fames

  if (fame === undefined || others.length > 0) {
    return null
  }

  return fame
}

/** 카드를 바꾼 부위 가운데 착용 카드의 명성 후보가 둘 이상인 부위와 그 착용 마법부여다. */
export function ambiguousWornCards(
  cards: EnchantCardIndex,
  applied: AppliedSimulation,
  cardNames: ReadonlyMap<string, string>
): Map<string, unknown> {
  const simulated = new Map(applied.equipment.map((slot) => [slot.slotId, slot]))
  const ambiguous = new Map<string, unknown>()

  for (const [slotId, worn] of slotsOf(applied.worn.equipment)) {
    const changed =
      cardNames.has(slotId) || !sameValue(worn.enchant, simulated.get(slotId)?.enchant)

    if (changed && enchantCardFames(cards, slotId, worn.enchant, null).length > 1) {
      ambiguous.set(slotId, worn.enchant)
    }
  }

  return ambiguous
}
