import { isRecord } from '@dfragon/lib/utils/shape-check'
import { records } from './applied-simulation.js'
import { FAME_STATUS } from './fame-tables.js'

/**
 * 마법부여 카드, 보주 명성 표의 한 행이다. 한 행은 카드 하나의 강화 단계이고, Neople 아이템 DB에 있는 카드만 이름이 있다. 옵션은
 * Neople `enchant` 응답과 같은 이름과 표기이고 스킬 강화는 스킬 레벨만 둔다. 표는 소유자가 따로 준비한 스킬 계산 모듈이 준다.
 */
export interface EnchantCardRow {
  readonly name: string | null
  readonly slots: readonly string[]
  readonly status: readonly Readonly<{ name: string; value: string | number }>[]
  readonly skillLevels: readonly number[]
  readonly fame: number | null
}

// 무기 카드는 보조무기에도 바른다.
const SLOT_ALIASES: Readonly<Record<string, string>> = { SUPPORT_WEAPON: 'WEAPON' }

type CardStatus = Readonly<{ name?: unknown; value?: unknown }>

function valueKey(value: unknown): string {
  const text = String(value).replace('%', '')
  const number = Number(text)

  if (text === '' || Number.isNaN(number)) {
    return text
  }

  return String(number)
}

function enchantKey(slotId: string, status: readonly CardStatus[], skillLevels: number[]): string {
  const statusKey = status
    .filter(({ name }) => name !== FAME_STATUS)
    .map(({ name, value }) => `${name}:${valueKey(value)}`)
    .sort()
    .join(';')
  const skillKey = skillLevels.toSorted((left, right) => left - right).join(',')

  return `${slotId}|${statusKey}|${skillKey}`
}

/** 부위와 옵션으로 찾는 카드 명성 표다. 표가 비면 옵션이 있는 카드는 모두 모르는 카드다. */
export type EnchantCardIndex = ReadonlyMap<string, readonly EnchantCardRow[]>

export function indexEnchantCards(table: readonly EnchantCardRow[]): EnchantCardIndex {
  const rows = new Map<string, EnchantCardRow[]>()

  for (const row of table) {
    for (const slotId of row.slots) {
      const key = enchantKey(slotId, row.status, [...row.skillLevels])
      rows.set(key, [...(rows.get(key) ?? []), row])
    }
  }

  return rows
}

function skillLevelsOf(enchant: Readonly<Record<string, unknown>>): number[] {
  return records(enchant.reinforceSkill).flatMap((job) =>
    records(job.skills).flatMap(({ value }) => {
      const level = Number(value)

      if (value === null || value === '' || Number.isNaN(level)) {
        return []
      }

      return [level]
    })
  )
}

function rowsOf(
  cards: EnchantCardIndex,
  slotId: string,
  enchant: Readonly<Record<string, unknown>>
): readonly EnchantCardRow[] {
  const status = records(enchant.status).filter(({ name }) => name !== FAME_STATUS)
  const skillLevels = skillLevelsOf(enchant)
  const cardSlotId = SLOT_ALIASES[slotId] ?? slotId

  const rows = cards.get(enchantKey(cardSlotId, status, skillLevels))

  if (rows === undefined) {
    return []
  }

  return rows
}

function hasOptions(enchant: Readonly<Record<string, unknown>>): boolean {
  const status = records(enchant.status).filter(({ name }) => name !== FAME_STATUS)

  return status.length > 0 || skillLevelsOf(enchant).length > 0
}

function hasExplain(enchant: Readonly<Record<string, unknown>>): boolean {
  return typeof enchant.explain === 'string' && enchant.explain !== ''
}

// 게임 데이터에서 이름을 찾지 못한 카드는 이름 없는 행이라, 고른 카드 이름의 행이 없으면 이름 없는 행에서 찾는다.
function rowsForCard(rows: readonly EnchantCardRow[], cardName: string | null) {
  if (cardName === null) {
    return rows
  }

  const named = rows.filter(({ name }) => name === cardName)

  if (named.length > 0) {
    return named
  }

  return rows.filter(({ name }) => name === null)
}

function candidatesOf(rows: readonly EnchantCardRow[], cardName: string | null): number[] {
  const cardRows = rowsForCard(rows, cardName)
  const fames = new Set(cardRows.map(({ fame }) => fame))

  if (fames.has(null)) {
    return []
  }

  return [...fames].filter((fame) => fame !== null)
}

/**
 * 부위의 마법부여(Neople `enchant` 모양)가 될 수 있는 카드 명성의 후보다. `cardName`은 실험실 선택지에서 고른 카드 이름이다. 카드가
 * 없는 부위는 0 하나이고, 표에 없는 카드나 명성을 모르는 카드가 섞이면 빈 목록이다.
 */
export function enchantCardFames(
  cards: EnchantCardIndex,
  slotId: string,
  enchant: unknown,
  cardName: string | null
): number[] {
  if (!isRecord(enchant)) {
    return [0]
  }

  if (hasOptions(enchant)) {
    return candidatesOf(rowsOf(cards, slotId, enchant), cardName)
  }

  // 특수 효과 설명만 있는 칭호 카드는 표에 없다.
  if (hasExplain(enchant)) {
    return []
  }

  return [0]
}

/** 경매 보주 비교에서는 현재 카드의 명성이 여러 개면 가장 높은 값으로 교체 이득을 계산한다. */
export function enchantCardFame(
  cards: EnchantCardIndex,
  slotId: string,
  enchant: unknown,
  cardName: string | null,
  wornFallback: 'unknown' | 'maximum' = 'unknown'
): number | null {
  const candidates = enchantCardFames(cards, slotId, enchant, cardName)

  if (candidates.length === 1) {
    return candidates[0]!
  }

  if (cardName === null && wornFallback === 'maximum' && candidates.length > 1) {
    return Math.max(...candidates)
  }

  return null
}
