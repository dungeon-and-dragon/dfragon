import { formatNumber } from '@dfragon/lib/number-format'
import { TableScroll, useDataTable } from '@dfragon/ui'
import type { ReactNode } from 'react'
import {
  enhancementTextClasses,
  formatCount,
  ItemIcon,
  ItemName,
  type ItemView,
  tuneNumeral
} from '#entities/character'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import {
  draftOf,
  enchantLabelsOf,
  EMPTY_SLOT_NAME,
  equipmentSetNameOf,
  FULL_POTENCY,
  resolvedItemsOf,
  type SimulatorChanges,
  type SimulatorRow,
  slotItemChoiceOf,
  variantChoiceOf
} from '#pages/character-simulator/model/simulator-draft'
import { avatarPresetNameOf } from '#pages/character-simulator/model/simulator-avatar'
import { upgradeOf } from '#pages/character-simulator/model/simulator-oath-upgrade'
import {
  platinumLevelText,
  type SimulatorPlatinum,
  type SimulatorPlatinums
} from '#pages/character-simulator/model/simulator-platinum'
import { switchingTextOf } from '#pages/character-simulator/model/simulator-switching'
import { useOathIconOf } from '#pages/character-simulator/model/useOathIconOf'
import {
  crystalDraftOf,
  crystalItemOf,
  oathBodyItemOf,
  oathSetNameOf,
  type SimulatorOathBody
} from '#pages/character-simulator/model/simulator-oath'
import type { SetPointView } from '#pages/character-simulator/model/simulator-set-points'
import type { SimulatorTarget } from '#pages/character-simulator/model/simulator-target'
import { EnchantText } from './SlotControls'

const SLOT = 'text-xs whitespace-nowrap text-fg-subtle'
const PICK =
  'flex w-full min-w-0 cursor-pointer items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-signal'

type SelectTarget = (key: string) => void

type LabelTableRow = {
  key: string
  label: string
  content: ReactNode
}

type EquipmentTableRow = LabelTableRow & {
  reinforcement?: ReactNode
  enchantment?: ReactNode
}

function getRowId(row: LabelTableRow): string {
  return row.key
}

export function EquipmentList({
  rows,
  targets,
  changes,
  platinums,
  setPoint,
  selectedKey,
  onSelect
}: {
  rows: readonly SimulatorRow[]
  targets: readonly SimulatorTarget[]
  changes: SimulatorChanges
  platinums: SimulatorPlatinums
  setPoint: SetPointView | null
  selectedKey: string | undefined
  onSelect: SelectTarget
}): React.JSX.Element {
  const resolved = resolvedItemsOf(rows, changes)
  const data = targets.flatMap((target): EquipmentTableRow[] => {
    const { key } = target

    switch (target.kind) {
      case 'equipmentSet':
        return [
          {
            key,
            label: '세트',
            content: (
              <SetText
                name={equipmentSetNameOf(target.equipmentSet, changes) ?? EMPTY_SLOT_NAME}
                setPoint={setPoint}
              />
            )
          }
        ]
      case 'equipment': {
        const { slot } = target
        const draft = draftOf(slot, changes)
        const exalted = variantChoiceOf(slot, draft.variantId)?.exalted === true
        const enhancement = draft.amplified ? 'amplify' : 'enhance'
        const shown = resolved[slot.slotId] ?? slot

        return [
          {
            key,
            label: slot.slotName ?? slot.slotId,
            content: (
              <ItemText
                item={shown}
                tune={tuneNumeral(draft.tune)}
                potency={exalted ? draft.potency : null}
              />
            ),
            reinforcement:
              draft.reinforce > 0 ? (
                <span
                  className={`num ${enhancementTextClasses[enhancement]}`}
                >{`+${formatNumber(draft.reinforce)}`}</span>
              ) : (
                <span className="text-fg-subtle">{MISSING_VALUE}</span>
              ),
            enchantment: <EnchantText options={enchantLabelsOf(slot, draft.enchantId)} />
          }
        ]
      }
      case 'slotItem': {
        const { slotItem } = target
        const chosenId = slotItemChoiceOf(slotItem, changes)
        const chosen = slotItem.choices.find(({ id }) => id === chosenId)
        const item: ItemView =
          chosen !== undefined
            ? { itemId: chosen.itemId, itemName: chosen.name, rarity: chosen.rarity }
            : slotItem

        const platinum = slotItem.category !== 'aura' ? platinums[slotItem.category] : null

        return [
          {
            key,
            label: slotItem.slotName,
            content: <ItemText item={item} platinumLevel={platinum?.value ?? null} />
          }
        ]
      }
      default:
        return []
    }
  })

  const table = useDataTable({
    data,
    getRowId,
    columns: [
      {
        id: 'slot',
        header: (
          <th scope="col" className="w-[80px] max-sm:hidden">
            부위
          </th>
        ),
        cell: (row) => <td className={`${SLOT} max-sm:hidden`}>{row.label}</td>
      },
      {
        id: 'equipment',
        header: <th scope="col">장비</th>,
        cell: (row) => (
          <td>
            <PickButton selected={row.key === selectedKey}>{row.content}</PickButton>
          </td>
        )
      },
      {
        id: 'reinforcement',
        header: (
          <th scope="col" className="w-[88px]">
            강화, 증폭
          </th>
        ),
        cell: (row) => (
          <td className={row.reinforcement === undefined ? undefined : 'whitespace-nowrap'}>
            {row.reinforcement}
          </td>
        )
      },
      {
        id: 'enchantment',
        header: (
          <th scope="col" className="w-[240px] max-sm:hidden">
            마법부여
          </th>
        ),
        cell: (row) => (
          <td className={row.enchantment === undefined ? 'max-sm:hidden' : 'text-xs max-sm:hidden'}>
            {row.enchantment}
          </td>
        )
      }
    ]
  })

  return (
    <TableScroll>
      <table className="table table-wrap table-fixed sm:min-w-[600px]">
        <thead>{table.header}</thead>
        <tbody>
          {table.rows.map((row) => (
            <PickRow
              key={row.id}
              target={row.id}
              selected={row.id === selectedKey}
              onSelect={onSelect}
            >
              {row.cells}
            </PickRow>
          ))}
        </tbody>
      </table>
    </TableScroll>
  )
}

// 줄 어디를 눌러도 고르도록 click은 줄이 받는다. 버튼은 키보드와 보조 기술이 누르는 곳이고, 그 click도 줄로 올라간다.
function PickRow({
  target,
  selected,
  onSelect,
  children
}: {
  target: string
  selected: boolean
  onSelect: SelectTarget
  children: React.ReactNode
}): React.JSX.Element {
  function select(): void {
    onSelect(target)
  }

  return (
    <tr aria-selected={selected} className="cursor-pointer" onClick={select}>
      {children}
    </tr>
  )
}

function PickButton({
  selected,
  children
}: {
  selected: boolean
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <button type="button" aria-pressed={selected} className={PICK}>
      {children}
    </button>
  )
}

export function SetText({
  name,
  setPoint
}: {
  name: string
  setPoint: SetPointView | null
}): React.JSX.Element {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-2">
      <ItemName name={name} rarity={setPoint?.rarity ?? null} weight="normal" />
      {setPoint !== null && (
        <span className="num text-xs text-fg-subtle">{formatCount(setPoint.point)}</span>
      )}
    </span>
  )
}

export function ItemText({
  item,
  icon = null,
  tune = null,
  platinumLevel = null,
  potency = null
}: {
  item: ItemView
  icon?: string | null
  tune?: string | null
  platinumLevel?: number | null
  potency?: number | null
}): React.JSX.Element {
  return (
    <>
      <ItemIcon itemId={item.itemId} src={icon} rarity={item.rarity} />
      <span className="flex min-w-0 flex-wrap items-center gap-2">
        <ItemName name={item.itemName} rarity={item.rarity} weight="normal" />
        {tune !== null && <span className="label">{tune}</span>}
        {platinumLevel !== null && (
          <span className="label">{platinumLevelText(platinumLevel)}</span>
        )}
        {/* 캐릭터 상세 화면처럼 정밀도가 다 찬 100%는 보이지 않는다. */}
        {potency !== null && potency !== FULL_POTENCY && (
          <span className="num text-xs text-game-precision">{`${formatNumber(potency)}%`}</span>
        )}
      </span>
    </>
  )
}

export function OathList({
  targets,
  changes,
  setPoint,
  selectedKey,
  onSelect
}: {
  targets: readonly SimulatorTarget[]
  changes: SimulatorChanges
  setPoint: SetPointView | null
  selectedKey: string | undefined
  onSelect: SelectTarget
}): React.JSX.Element {
  const rows = targets.flatMap((target): LabelTableRow[] => {
    const { key } = target

    switch (target.kind) {
      case 'oathSet':
        return [
          {
            key,
            label: '세트',
            content: (
              <SetText name={oathSetNameOf(target.oath) ?? EMPTY_SLOT_NAME} setPoint={setPoint} />
            )
          }
        ]
      case 'oathBody':
        return [
          {
            key,
            label: '서약',
            content: <OathBodyText body={target.body} changes={changes} />
          }
        ]
      case 'crystal': {
        const { crystal } = target
        const { tune } = crystalDraftOf(crystal, changes.oath)
        const label = `결정 ${formatNumber(crystal.slotNo + 1)}`

        return [
          {
            key,
            label,
            content: (
              <ItemText item={crystalItemOf(crystal, changes.oath)} tune={tuneNumeral(tune)} />
            )
          }
        ]
      }
      default:
        return []
    }
  })

  return <LabelTable rows={rows} selectedKey={selectedKey} onSelect={onSelect} />
}

function avatarTextOf(changes: SimulatorChanges, weaponAvatar: SimulatorPlatinum | null): string {
  const name = avatarPresetNameOf(changes.avatarPreset)
  const level = weaponAvatar?.value ?? null

  if (level === null) {
    return name
  }

  return `${name}, 레어 무기 아바타 ${platinumLevelText(level)}`
}

export function EtcList({
  targets,
  changes,
  weaponAvatar,
  selectedKey,
  onSelect
}: {
  targets: readonly SimulatorTarget[]
  changes: SimulatorChanges
  weaponAvatar: SimulatorPlatinum | null
  selectedKey: string | undefined
  onSelect: SelectTarget
}): React.JSX.Element {
  const rows = targets
    .flatMap((target): LabelTableRow[] => {
      const { key } = target

      switch (target.kind) {
        case 'avatar': {
          const content = avatarTextOf(changes, weaponAvatar)

          return [{ key, label: '아바타', content }]
        }
        case 'switching': {
          const content = switchingTextOf(
            target.switching,
            changes.buffLevel,
            changes.switchingEquipment
          )

          return [{ key, label: '스위칭', content }]
        }
        case 'oathUpgrade': {
          const level = upgradeOf(target.upgrade, changes.oath.upgrade).length
          const content = level > 0 ? `${formatNumber(level)}단계` : MISSING_VALUE

          return [
            {
              key,
              label: target.upgrade.title,
              content
            }
          ]
        }
        default:
          return []
      }
    })
    .map((row) => ({ ...row, content: <span className="min-w-0">{row.content}</span> }))

  return <LabelTable rows={rows} selectedKey={selectedKey} onSelect={onSelect} />
}

function LabelTable({
  rows,
  selectedKey,
  onSelect
}: {
  rows: readonly LabelTableRow[]
  selectedKey: string | undefined
  onSelect: SelectTarget
}): React.JSX.Element {
  const table = useDataTable({
    data: rows,
    getRowId,
    columns: [
      {
        id: 'label',
        // "묵언의 진의"처럼 칸보다 긴 줄 이름은 말줄임하지 않고 두 줄로 둔다.
        cell: (row) => (
          <td className="w-[80px] text-xs text-fg-subtle max-sm:hidden">{row.label}</td>
        )
      },
      {
        id: 'item',
        cell: (row) => (
          <td>
            <PickButton selected={row.key === selectedKey}>{row.content}</PickButton>
          </td>
        )
      }
    ]
  })

  return (
    <table className="table table-wrap table-fixed">
      <tbody>
        {table.rows.map((row) => (
          <PickRow
            key={row.id}
            target={row.id}
            selected={row.id === selectedKey}
            onSelect={onSelect}
          >
            {row.cells}
          </PickRow>
        ))}
      </tbody>
    </table>
  )
}

function OathBodyText({
  body,
  changes
}: {
  body: SimulatorOathBody
  changes: SimulatorChanges
}): React.JSX.Element {
  const iconOf = useOathIconOf()
  const item = oathBodyItemOf(body, changes.oath)

  return <ItemText item={item} icon={iconOf(item)} />
}
