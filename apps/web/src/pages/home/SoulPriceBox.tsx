import { useDataTable } from '@dfragon/ui'
import { StateMessage } from '#shared/ui/StateMessage'
import { ItemIcon, itemRarityOfGrade } from '#entities/character'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { ListBox } from '#shared/ui/ListBox'
import { type SoulPrice, useSoulPrices } from './api/useSoulPrices'

const NAME = '소울 결정 가격'
const SKELETON_COUNT = 6
const LOADING_ROWS = Array.from({ length: SKELETON_COUNT }, () => null)
const integer = new Intl.NumberFormat('ko-KR')

function goldOf(value: number | null): string {
  if (value === null) {
    return MISSING_VALUE
  }

  return integer.format(value)
}

function goldPerRevelation({ unitPrice, revelationCount }: SoulPrice): number | null {
  if (unitPrice === null) {
    return null
  }

  return Math.round(unitPrice / revelationCount)
}

export function SoulPriceBox({ heading = 'h2' }: { heading?: 'h1' | 'h2' }): React.JSX.Element {
  return (
    <div className="min-w-0 flex-[1_1_400px]">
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
      return (
        <div aria-busy="true">
          <SoulPriceTable rows={LOADING_ROWS} />
        </div>
      )
    case 'error':
      return <StateMessage kind="error">{result.message}</StateMessage>
    case 'success':
      return <SoulPriceTable rows={result.value} />
  }
}

function SoulPriceTable({ rows }: { rows: readonly (SoulPrice | null)[] }): React.JSX.Element {
  const table = useDataTable({
    data: rows,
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
            {crystal !== null ? (
              <span title={crystal.itemName} className="inline-block align-middle">
                <ItemIcon itemId={crystal.itemId} rarity={itemRarityOfGrade(crystal.itemRarity)} />
              </span>
            ) : (
              <span className="skeleton inline-block size-game-icon align-middle" />
            )}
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
            계시 환산
          </th>
        ),
        cell: (crystal) =>
          crystal !== null ? (
            <td className="table-num font-semibold">{goldOf(goldPerRevelation(crystal))}</td>
          ) : (
            <td className="table-num">
              <span className="skeleton-text ml-auto w-[56px]" />
            </td>
          )
      }
    ]
  })

  return (
    <div className="table-scroll">
      <table className="table">
        <thead>{table.header}</thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.id} aria-hidden={row.original === null || undefined}>
              {row.cells}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
