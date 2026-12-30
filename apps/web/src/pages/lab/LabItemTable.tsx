import { numberFormatter } from '@dfragon/lib/number-format'
import { ItemIcon, itemRarityOfGrade, rarityTextClasses } from '#entities/character'
import { goldText } from '#shared/lib/gold-text'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { Tooltip, TableScroll, useDataTable } from '@dfragon/ui'
import { ItemDetailTooltip, ItemTooltip } from '#widgets/item-tooltip'
import type { LabCurrencyCost, LabItem } from './api/useLabItems'
import { CATEGORY_NAMES, type EnchantRole, type LabCategoryRows } from './lab-tables'

// 위 행과 합친 칸 아래의 행에서는 이 칸이 행의 첫 칸이 되어 표의 첫 칸 여백(16px)을 받으므로 다른 칸의 여백으로 되돌린다.
const MERGED_ROW_CELL = 'pl-3'
// 표의 마지막 행만 밑줄을 지우므로, 마지막 부위를 합친 칸은 앞 행에 있어 밑줄이 홀로 남는다.
const LAST_ROW_CELL = 'border-b-0'
const WIDE_ONLY = 'max-sm:hidden'

const integer = numberFormatter()

function integerText(value: number | null): string {
  if (value === null) {
    return MISSING_VALUE
  }

  return integer.format(value)
}

export function LabItemTable({
  categoryLabel,
  itemLabel,
  rows,
  role,
  withFame = false,
  tierOnNarrow = true
}: {
  categoryLabel: string
  itemLabel: string
  rows: readonly LabCategoryRows[]
  role?: EnchantRole
  withFame?: boolean
  tierOnNarrow?: boolean
}): React.JSX.Element {
  const tierClass = tierOnNarrow ? '' : WIDE_ONLY
  const itemRows = rows.flatMap(({ category, tiers }, categoryIndex) => {
    const categoryRowCount = tiers.reduce((sum, { items }) => sum + items.length, 0)
    const categoryCellBorder = categoryIndex === rows.length - 1 ? LAST_ROW_CELL : ''

    return tiers.flatMap(({ tier, items }, tierIndex) =>
      items.map(({ item, others }, itemIndex) => {
        const categorySpan = tierIndex === 0 && itemIndex === 0 ? categoryRowCount : 0
        const tierSpan = itemIndex === 0 ? items.length : 0

        return { category, tier, item, others, categorySpan, tierSpan, categoryCellBorder }
      })
    )
  })

  const table = useDataTable({
    data: itemRows,
    getRowId: ({ category, tier, item }) => `${category}:${tier}:${item.itemName}`,
    columns: [
      {
        id: 'category',
        col: <col className="w-[120px] max-sm:w-[80px]" />,
        header: (
          <th scope="col" className="text-center">
            {categoryLabel}
          </th>
        ),
        // 한 tbody 안의 scope="rowgroup"은 뒤 부위의 행까지 덮으므로 합친 행만 덮는 row로 둔다.
        cell: ({ category, categorySpan, categoryCellBorder }) => {
          if (categorySpan === 0) {
            return false
          }

          return (
            <th
              scope="row"
              rowSpan={categorySpan}
              className={`text-center font-semibold ${categoryCellBorder}`}
            >
              {CATEGORY_NAMES[category]}
            </th>
          )
        }
      },
      {
        id: 'tier',
        col: <col className={`w-[120px] max-sm:w-[72px] ${tierClass}`} />,
        header: (
          <th scope="col" className={`text-center ${tierClass}`}>
            등급
          </th>
        ),
        cell: ({ tier, tierSpan }) => {
          if (tierSpan === 0) {
            return false
          }

          return (
            <td
              rowSpan={tierSpan}
              className={`${MERGED_ROW_CELL} text-center text-fg-muted ${tierClass}`}
            >
              {tier}
            </td>
          )
        }
      },
      {
        id: 'item',
        header: <th scope="col">{itemLabel}</th>,
        cell: ({ item, others }) => (
          <td className={MERGED_ROW_CELL}>
            <LabItemName item={item} others={others} role={role} />
          </td>
        )
      },
      withFame && {
        id: 'fame',
        col: <col className={`w-[100px] ${WIDE_ONLY}`} />,
        header: (
          <th scope="col" className={`table-num ${WIDE_ONLY}`}>
            명성
          </th>
        ),
        cell: ({ item }) => <td className={`table-num ${WIDE_ONLY}`}>{integerText(item.fame)}</td>
      },
      {
        id: 'price',
        col: <col className="w-[160px] max-sm:w-[128px]" />,
        header: (
          <th scope="col" className="table-num">
            최저가
          </th>
        ),
        cell: ({ item }) => (
          <td className="table-num font-semibold">
            <LabItemPrice item={item} />
          </td>
        )
      }
    ]
  })

  return (
    <TableScroll>
      <table className="table table-fixed table-wide max-sm:min-w-0">
        {table.colgroup}
        <thead>{table.header}</thead>
        <tbody>
          {table.rows.map(({ id, cells }) => (
            <tr key={id}>{cells}</tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  )
}

function SamePerformanceItems({ others }: { others: readonly LabItem[] }): React.ReactNode {
  if (others.length === 0) {
    return null
  }

  return (
    <div className="tooltip-card-section tooltip-card-rule">
      <p className="tooltip-card-label m-0">동일한 성능의 아이템</p>
      <ul className="m-0 grid list-none grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 p-0">
        {others.map((other) => {
          const rarity = itemRarityOfGrade(other.itemRarity)

          return (
            <li key={other.itemName} className="col-span-3 grid grid-cols-subgrid items-center">
              <ItemIcon itemId={other.itemId} src={other.iconUrl} rarity={rarity} size="sm" />
              <span className={`truncate ${rarityTextClasses[rarity ?? 'unknown']}`}>
                {other.itemName}
              </span>
              <span className="text-right text-fg tabular-nums">
                <LabItemPrice item={other} />
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function LabItemName({
  item,
  others,
  role
}: {
  item: LabItem
  others: readonly LabItem[]
  role: EnchantRole | undefined
}): React.JSX.Element {
  const rarity = itemRarityOfGrade(item.itemRarity)
  const nameClassName = rarityTextClasses[rarity ?? 'unknown']
  const name = (
    <div className="inline-flex max-w-full items-center gap-3 align-middle">
      <ItemIcon itemId={item.itemId} src={item.iconUrl} rarity={rarity} />
      <span className={`min-w-0 truncate font-semibold ${nameClassName}`}>{item.itemName}</span>
    </div>
  )

  const footer = <SamePerformanceItems others={others} />

  if (item.itemId !== null) {
    return (
      <ItemTooltip itemId={item.itemId} role={role} footer={footer}>
        {name}
      </ItemTooltip>
    )
  }

  if (item.tooltip === null) {
    if (others.length === 0) {
      return name
    }

    return (
      <Tooltip.Root>
        <Tooltip.Trigger delay={0} closeDelay={0} render={name} />
        <Tooltip.Popup side="right" align="start" sideOffset={8}>
          <div className="tooltip-item">{footer}</div>
        </Tooltip.Popup>
      </Tooltip.Root>
    )
  }

  const detail = {
    name: item.itemName,
    rarity: item.itemRarity,
    itemType: null,
    ...item.tooltip,
    status: [],
    explain: item.description,
    flavorText: null
  }

  return (
    <ItemDetailTooltip item={detail} role={role} footer={footer}>
      {name}
    </ItemDetailTooltip>
  )
}

// 재화는 Neople 아이템 정보가 없어 운영 화면에서 넣은 이름과 설명을 아이템 정보 tooltip과 같은 모양의 상자로 보인다.
function CurrencyTooltip({ cost }: { cost: LabCurrencyCost }): React.JSX.Element {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        delay={0}
        closeDelay={0}
        render={
          <img src={cost.iconUrl} alt={cost.currencyName} className="size-[24px] rounded-icon" />
        }
      />
      <Tooltip.Popup side="left" align="start" sideOffset={8}>
        <div className="tooltip-item">
          <div className="item-card">
            <b className="item-card-name">{cost.currencyName}</b>
            {cost.description !== null && (
              <p className="tooltip-card-section whitespace-pre-line">{cost.description}</p>
            )}
          </div>
        </div>
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}

function CurrencyCost({ cost }: { cost: LabCurrencyCost }): React.JSX.Element {
  return (
    <span className="inline-flex items-center gap-1 align-middle">
      {integer.format(cost.count)}
      <CurrencyTooltip cost={cost} />
    </span>
  )
}

function LabItemPrice({ item }: { item: LabItem }): React.JSX.Element {
  if (item.cost !== null) {
    return <CurrencyCost cost={item.cost} />
  }

  if (item.unitPrice !== null) {
    return <>{goldText(item.unitPrice)}</>
  }

  if (!item.lastSale) {
    return <>{MISSING_VALUE}</>
  }

  const { unitPrice, soldDate } = item.lastSale
  const [, month, day] = soldDate.split('-')

  return (
    <span className="text-fg-muted">
      {goldText(unitPrice)}{' '}
      <time dateTime={soldDate} className="block text-xs font-normal">
        ({integer.format(Number(month))}/{integer.format(Number(day))} 거래)
      </time>
    </span>
  )
}
