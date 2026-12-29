import { formatNumber, numberFormatter } from '@dfragon/lib/number-format'
import { TableScroll, useDataTable } from '@dfragon/ui'
import { StateMessage } from '#shared/ui/StateMessage'
import { ItemIcon, itemRarityOfGrade, rarityTextOfName } from '#entities/character'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { ListBox } from '#shared/ui/ListBox'
import { type SoulPrice, useSoulPrices } from './api/useSoulPrices'

const NAME = '소울 결정 가격'
const REVELATIONS_PER_HELL_RUN = 49
const SKELETON_COUNT = 6
const LOADING_ROWS = Array.from({ length: SKELETON_COUNT }, () => null)
const integer = numberFormatter()

function goldOf(value: number | null): string {
  if (value === null) {
    return MISSING_VALUE
  }

  return integer.format(value)
}

function goldForRevelations(
  { unitPrice, revelationCount }: SoulPrice,
  count: number
): number | null {
  if (unitPrice === null) {
    return null
  }

  return Math.round((unitPrice * count) / revelationCount)
}

export function SoulPriceBox({ heading = 'h2' }: { heading?: 'h1' | 'h2' }): React.JSX.Element {
  return (
    <div className="min-w-0 flex-[1_1_400px] max-sm:-mx-4">
      <ListBox name={NAME} heading={heading}>
        <SoulPrices />
      </ListBox>
    </div>
  )
}

function SoulPrices(): React.JSX.Element {
  const result = useSoulPrices()

  switch (result.status) {
    case 'loading':
      return <SoulPriceTable />
    case 'error':
      return <StateMessage kind="error">{result.message}</StateMessage>
    case 'success':
      return <SoulPriceTable rows={result.value} />
  }
}

function SoulPriceTable({ rows }: { rows?: readonly SoulPrice[] }): React.JSX.Element {
  const table = useDataTable<SoulPrice | null>({
    data: rows ?? LOADING_ROWS,
    getRowId: (row, index) => {
      const id = row?.itemName

      if (id == null) {
        return String(index)
      }

      return id
    },
    columns: [
      {
        id: 'crystal',
        header: <th scope="col" />,
        cell: (crystal) => (
          <td>
            <span className="flex items-center gap-2 whitespace-normal max-sm:gap-1">
              {crystal !== null ? (
                <>
                  <ItemIcon
                    itemId={crystal.itemId}
                    rarity={itemRarityOfGrade(crystal.itemRarity)}
                  />
                  <span
                    className={
                      crystal.itemRarity !== null ? rarityTextOfName(crystal.itemRarity) : undefined
                    }
                  >
                    {crystal.itemName}
                  </span>
                </>
              ) : (
                <>
                  <span className="skeleton size-game-icon rounded-icon" />
                  <span className="skeleton-text w-[80px] max-sm:w-12" />
                </>
              )}
            </span>
          </td>
        )
      },
      {
        id: 'price',
        header: (
          <th scope="col" className="table-num">
            가격
          </th>
        ),
        cell: (crystal) => (
          <td className="table-num">
            {crystal !== null ? (
              goldOf(crystal.unitPrice)
            ) : (
              <span className="skeleton-text ml-auto w-[64px]" />
            )}
          </td>
        )
      },
      {
        id: 'revelation',
        header: (
          <th scope="col" className="table-num">
            1개당 가격
          </th>
        ),
        cell: (crystal) => (
          <td className="table-num font-semibold">
            {crystal !== null ? (
              goldOf(goldForRevelations(crystal, 1))
            ) : (
              <span className="skeleton-text ml-auto w-[40px]" />
            )}
          </td>
        )
      },
      {
        id: 'hellRun',
        header: (
          <th scope="col" className="table-num">
            헬 1판당 가격 ({formatNumber(REVELATIONS_PER_HELL_RUN)}개)
          </th>
        ),
        cell: (crystal) => (
          <td className="table-num">
            {crystal !== null ? (
              goldOf(goldForRevelations(crystal, REVELATIONS_PER_HELL_RUN))
            ) : (
              <span className="skeleton-text ml-auto w-[48px]" />
            )}
          </td>
        )
      }
    ]
  })

  return (
    <TableScroll>
      <table
        aria-busy={rows === undefined}
        className="table max-sm:text-xs max-sm:[&_:is(th,td):not(:first-child)]:pl-1 max-sm:[&_:is(th,td):not(:last-child)]:pr-1"
      >
        <thead>{table.header}</thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.id} aria-hidden={row.original === null || undefined}>
              {row.cells}
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  )
}
