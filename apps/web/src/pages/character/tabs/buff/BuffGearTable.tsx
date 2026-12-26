import { TableScroll, useDataTable } from '@dfragon/ui'
import {
  avatarSlotLabel,
  type CharacterDetailView,
  signedEnchantValue,
  toItemView
} from '#entities/character'
import { AvatarItem, Emblems } from '#pages/character/tabs/avatar/AvatarTable'
import { avatarClasses } from '#pages/character/tabs/avatar/avatar-classes'
import { itemTableClasses } from '#pages/character/tabs/equipment/item-classes'
import { ItemCell } from '#pages/character/tabs/equipment/item-parts'

type Buff = CharacterDetailView['buff']
type BuffEquipment = NonNullable<Buff['equipment']>['equipment'][number]
type BuffAvatar = NonNullable<Buff['avatar']>['avatar'][number]
type BuffCreature = NonNullable<Buff['creature']>['creature'][number]

type BuffGearRow = { key: string; slotName: string | null } & (
  | { kind: 'equipment'; item: BuffEquipment }
  | { kind: 'avatar'; item: BuffAvatar }
  | { kind: 'creature'; item: BuffCreature }
)

const { slot: slotCell } = itemTableClasses

export function BuffGearTable({
  equipment,
  avatars,
  creatures
}: {
  equipment: readonly BuffEquipment[]
  avatars: readonly BuffAvatar[]
  creatures: readonly BuffCreature[]
}): React.JSX.Element {
  const rows = [
    ...equipment.map<BuffGearRow>((item, index) => {
      const key = `equipment-${item.slotId ?? index}`

      return { kind: 'equipment', key, slotName: item.slotName, item }
    }),
    ...avatars.map<BuffGearRow>((item, index) => {
      const key = `avatar-${item.slotId ?? index}`
      const slotName = avatarSlotLabel(item.slotName)

      return { kind: 'avatar', key, slotName, item }
    }),
    ...creatures.map<BuffGearRow>((item, index) => {
      const key = `creature-${item.itemId ?? index}`

      return { kind: 'creature', key, slotName: '크리쳐', item }
    })
  ]

  const table = useDataTable({
    data: rows,
    getRowId: (row) => row.key,
    columns: [
      {
        id: 'slot',
        header: (
          <th scope="col" className={`${avatarClasses.slotColumn} max-sm:hidden`}>
            부위
          </th>
        ),
        cell: ({ slotName }) => <td className={`${slotCell} max-sm:hidden`}>{slotName}</td>
      },
      {
        id: 'item',
        header: <th scope="col">아이템</th>,
        cell: (row) => (
          <td>
            {row.kind === 'avatar' ? (
              <AvatarItem avatar={row.item} cloneIconSpace={false} />
            ) : (
              <ItemCell item={toItemView(row.item)} tune={null} />
            )}
          </td>
        )
      },
      {
        id: 'option',
        header: (
          <th scope="col" className={avatarClasses.optionColumn}>
            옵션
          </th>
        ),
        cell: (row) => (
          <td>
            {row.kind === 'avatar' && row.item.optionAbility}
            {row.kind === 'equipment' && <BuffEnchant enchant={row.item.enchant} />}
          </td>
        )
      },
      {
        id: 'emblem',
        header: (
          <th scope="col" className={avatarClasses.emblemColumn}>
            엠블렘
          </th>
        ),
        cell: (row) => <td>{row.kind === 'avatar' && <Emblems emblems={row.item.emblems} />}</td>
      }
    ]
  })

  return (
    <TableScroll>
      <table className="table table-wrap min-w-[800px] max-sm:min-w-0">
        <thead>{table.header}</thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.id}>{row.cells}</tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  )
}

function BuffEnchant({ enchant }: { enchant: BuffEquipment['enchant'] }): React.JSX.Element | null {
  const skillLines = (enchant?.reinforceSkill ?? []).flatMap(({ skills }) =>
    skills.flatMap(({ name, value }) =>
      name != null && value != null ? [`${name} 스킬Lv ${signedEnchantValue(value)}`] : []
    )
  )
  const statusLines = (enchant?.status ?? []).flatMap(({ name, value }) =>
    name != null && value != null ? [`${name} ${signedEnchantValue(value)}`] : []
  )
  const lines = [...skillLines, ...statusLines]

  if (lines.length === 0) {
    return null
  }

  return (
    <span className={avatarClasses.stack}>
      {lines.map((line, index) => (
        <span key={index}>{line}</span>
      ))}
    </span>
  )
}
