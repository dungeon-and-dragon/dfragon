import type { EnchantRole } from '@dfragon/lib/enchant-options'
import { formatNumber } from '@dfragon/lib/number-format'
import type { ReactNode } from 'react'

export type ItemDetailStatus = Readonly<{ name: string; value: string }>

export type ItemDetailCardOption = Readonly<{
  name: string
  value: string
  emphasized: boolean
}>

export type ItemDetailCardOptions = Readonly<{
  slots: readonly string[]
  rows: readonly ItemDetailCardOption[]
}>

export type ItemDetail = Readonly<{
  name: string
  rarity: string | null
  availableLevel: number | null
  typeDetail: string | null
  fame: number | null
  status: readonly ItemDetailStatus[]
  explain: string | null
  flavorText: string | null
}>

export type ItemDetailCardProps = Readonly<{
  item: ItemDetail
  icon?: ReactNode
  card: ItemDetailCardOptions | null
  role?: EnchantRole
  buffs?: readonly string[]
}>

const RARITY_BY_NAME: Readonly<Record<string, string>> = {
  커먼: 'common',
  언커먼: 'uncommon',
  레어: 'rare',
  유니크: 'unique',
  에픽: 'epic',
  레전더리: 'legendary',
  크로니클: 'chronicle',
  태초: 'primordial',
  신화: 'mythic'
}

function emphasis(emphasized: boolean): '' | undefined {
  if (!emphasized) {
    return undefined
  }

  return ''
}

function Field({ name, children }: { name: string; children: ReactNode }): React.JSX.Element {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  )
}

const HIDDEN_CARD_OPTION_NAMES = new Set(['모험가 명성', '내구도'])

const HIDDEN_STATUS_NAMES = new Set([
  '모험가 명성',
  '내구도',
  '물리 방어력',
  '마법 방어력',
  '모든 상태 이상 내성',
  '물리 피해 감소',
  '마법 피해 감소',
  '적중률',
  '회피율',
  '마을 이동 속도 증가',
  'HP MAX',
  'MP MAX',
  'HP 1분당 회복',
  'MP 1분당 회복',
  '인벤토리 무게 한도',
  '무게',
  '항마력'
])

const HIDDEN_STATUS_NAMES_BY_ROLE: Readonly<Record<EnchantRole, ReadonlySet<string>>> = {
  dealer: new Set(['버프력']),
  buffer: new Set(['공격력 증가', '최종 데미지 증가'])
}

const HIDDEN_AURA_CREATURE_STATUS_NAMES_BY_ROLE: Readonly<
  Record<EnchantRole, ReadonlySet<string>>
> = {
  dealer: new Set(['버프력 증폭']),
  buffer: new Set([
    '모든 속성 강화',
    '공격력 증폭',
    '크리티컬',
    '물리 크리티컬 히트',
    '마법 크리티컬 히트'
  ])
}

type StatusGroup = Readonly<{
  label: string
  scope: readonly string[]
  memberSets: readonly (readonly string[])[]
}>

const STATUS_GROUPS: readonly StatusGroup[] = [
  {
    label: '공격력',
    scope: ['물리 공격력', '마법 공격력', '독립 공격력'],
    memberSets: [['물리 공격력', '마법 공격력', '독립 공격력']]
  },
  {
    label: '스탯',
    scope: ['힘', '지능', '체력', '정신력'],
    memberSets: [
      ['힘', '지능', '체력', '정신력'],
      ['힘', '지능']
    ]
  },
  {
    label: '크리티컬',
    scope: ['물리 크리티컬 히트', '마법 크리티컬 히트'],
    memberSets: [['물리 크리티컬 히트', '마법 크리티컬 히트']]
  },
  {
    label: '모든 속도',
    scope: ['공격속도', '이동속도', '캐스트속도'],
    memberSets: [['공격속도', '이동속도', '캐스트속도']]
  }
]

function isVisibleCardOption({ name }: ItemDetailStatus): boolean {
  return !HIDDEN_CARD_OPTION_NAMES.has(name)
}

function matchesGroup(
  rows: readonly ItemDetailStatus[],
  matchedIndices: readonly number[],
  memberSets: readonly (readonly string[])[]
): boolean {
  if (matchedIndices.length === 0) {
    return false
  }

  const firstValue = rows[matchedIndices[0]].value

  if (!matchedIndices.every((index) => rows[index].value === firstValue)) {
    return false
  }

  const matchedNames = new Set(matchedIndices.map((index) => rows[index].name))

  return memberSets.some(
    (members) =>
      matchedIndices.length === members.length &&
      matchedNames.size === members.length &&
      members.every((member) => matchedNames.has(member))
  )
}

function compactItemDetailStatus(rows: readonly ItemDetailStatus[]): readonly ItemDetailStatus[] {
  const replacementByIndex = new Map<number, ItemDetailStatus>()
  const omittedIndices = new Set<number>()

  for (const group of STATUS_GROUPS) {
    const scopeNames = new Set(group.scope)
    const matchedIndices: number[] = []

    for (const [index, row] of rows.entries()) {
      if (scopeNames.has(row.name)) {
        matchedIndices.push(index)
      }
    }

    if (!matchesGroup(rows, matchedIndices, group.memberSets)) {
      continue
    }

    const [firstIndex, ...restIndices] = matchedIndices
    replacementByIndex.set(firstIndex, { name: group.label, value: rows[firstIndex].value })

    for (const index of restIndices) {
      omittedIndices.add(index)
    }
  }

  const compacted: ItemDetailStatus[] = []

  for (const [index, row] of rows.entries()) {
    if (omittedIndices.has(index)) {
      continue
    }

    compacted.push(replacementByIndex.get(index) ?? row)
  }

  return compacted
}

function buildStatusRows(
  rows: readonly ItemDetailStatus[],
  typeDetail: string | null,
  role: EnchantRole | undefined
): readonly (ItemDetailStatus & Readonly<{ key: string }>)[] {
  const roleHiddenNames = role !== undefined ? HIDDEN_STATUS_NAMES_BY_ROLE[role] : undefined
  const auraCreatureHiddenNames =
    role !== undefined && (typeDetail === '오라' || typeDetail === '크리쳐')
      ? HIDDEN_AURA_CREATURE_STATUS_NAMES_BY_ROLE[role]
      : undefined
  const visible = rows.filter(
    ({ name }) =>
      !HIDDEN_STATUS_NAMES.has(name) &&
      !roleHiddenNames?.has(name) &&
      !auraCreatureHiddenNames?.has(name)
  )
  const seenKeys = new Map<string, number>()

  return compactItemDetailStatus(visible).map((entry) => {
    const baseKey = `${entry.name}\0${entry.value}`
    const occurrence = seenKeys.get(baseKey) ?? 0
    seenKeys.set(baseKey, occurrence + 1)
    const key = occurrence === 0 ? baseKey : `${baseKey}\0${occurrence}`

    return {
      ...entry,
      key
    }
  })
}

function CardOptions({ card }: { card: ItemDetailCardOptions }): React.JSX.Element {
  return (
    <div className="tooltip-card-section">
      <p data-card-slots="" className="item-card-slots">
        {card.slots.join(', ')}
      </p>
      <div className="item-card-options">
        {card.rows.filter(isVisibleCardOption).map(({ name, value, emphasized }) => (
          <div key={name} data-card-option="" className="item-card-option">
            <span data-emphasized={emphasis(emphasized)} className="item-card-option-name">
              {name}
            </span>
            <span data-emphasized={emphasis(emphasized)} className="item-card-option-value num">
              {formatNumber(value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function ItemDetailCard({
  item,
  icon,
  card,
  role,
  buffs = []
}: ItemDetailCardProps): React.JSX.Element {
  const status = buildStatusRows(item.status, item.typeDetail, role)
  const rarity = item.rarity !== null ? RARITY_BY_NAME[item.rarity] : undefined

  return (
    <div className="item-card">
      <div className="tooltip-card-head item-card-head">
        {icon}
        <b data-rarity={rarity} className="item-card-name">
          {item.name}
        </b>
      </div>
      <dl className="tooltip-card-fields">
        {item.rarity !== null && (
          <Field name="등급">
            <span data-rarity={rarity} className="item-card-rarity">
              {item.rarity}
            </span>
          </Field>
        )}
        {item.typeDetail !== null && <Field name="종류">{item.typeDetail}</Field>}
        {item.availableLevel !== null && (
          <Field name="레벨제한">
            <span className="num">{formatNumber(item.availableLevel)}</span>
          </Field>
        )}
      </dl>
      {status.length > 0 && (
        <ul className="tooltip-card-section item-card-status">
          {status.map(({ key, name, value }) => (
            <li key={key} className="tooltip-card-row">
              <span>{name}</span>
              <span className="num shrink-0">{formatNumber(value)}</span>
            </li>
          ))}
        </ul>
      )}
      {card !== null && <CardOptions card={card} />}
      {buffs.length > 0 && (
        <ul data-buff-lines="" className="tooltip-card-section item-card-status">
          {buffs.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {(item.explain !== null || item.flavorText !== null) && (
        <div className="tooltip-card-section">
          {item.explain !== null && <p className="item-card-explain">{item.explain}</p>}
          {item.flavorText !== null && <p className="item-card-flavor">{item.flavorText}</p>}
        </div>
      )}
    </div>
  )
}
