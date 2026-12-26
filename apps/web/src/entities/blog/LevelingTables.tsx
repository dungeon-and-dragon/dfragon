import { DataTable, type TableColumn, useDataTable } from '@dfragon/ui'
import type { ReactNode } from 'react'
import { type Guide, guides, levels, resale, tuningTotal } from './leveling-builds'
import { EstimatedGold, GuideIcon, PriceStatus, ResaleGold } from './LevelingPrices'

const quantityFormat = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 })
const recipeColumn = '제조법 (요구 레벨)'

function GuideTable({
  title,
  columns,
  rows
}: {
  title: string
  columns: string[]
  rows: ReactNode[][]
}) {
  const tableColumns = columns.map<TableColumn<ReactNode[]>>((label, index) => ({
    id: label,
    header: (
      <th scope="col">
        {label === recipeColumn ? <span className="block text-left">{label}</span> : label}
      </th>
    ),
    cell: (row) => {
      if (index === 0) {
        return <th scope="row">{row[index]}</th>
      }

      return <td>{row[index]}</td>
    }
  }))

  const table = useDataTable<ReactNode[]>({
    data: rows,
    getRowId: (_, index) => String(index),
    columns: tableColumns
  })

  return (
    <div className="blog-table">
      <h3>{title}</h3>
      <div className="table-scroll">
        <DataTable table={table} aria-label={title} />
      </div>
    </div>
  )
}

export function LevelTable({ disjointer = false }: { disjointer?: boolean }) {
  const columns = ['전문직업 레벨', '최소 캐릭터 레벨', '진입 숙련도']
  const lastLevel = levels[levels.length - 1]
  const master = ['만렙', lastLevel.character, '1,195']
  const rows: ReactNode[][] = levels.map(
    ({ level, character, mastery, tuning, repair, durability }) => {
      const common = [level, character, quantityFormat.format(mastery)]

      if (disjointer) {
        return [...common, quantityFormat.format(tuning), quantityFormat.format(repair), durability]
      }

      return common
    }
  )

  if (disjointer) {
    columns.push('튜닝비', '완전 수리비', '최대 내구도')
    rows.push([...master, '없음', quantityFormat.format(lastLevel.repair), lastLevel.durability])
  } else {
    rows.push(master)
  }

  return (
    <GuideTable
      title={disjointer ? '해체기 관리 비용 (골드)' : '네 직업 공통 숙련도'}
      columns={columns}
      rows={rows}
    />
  )
}

function summaryRows({ name, plans }: Guide, prefix = '') {
  return plans.map(({ label, checkpoint, master }) => [
    name,
    prefix + label,
    <EstimatedGold key="master" budget={master} />,
    <EstimatedGold key="checkpoint" budget={checkpoint} />,
    quantityFormat.format(master.fee),
    quantityFormat.format(master.attempts),
    master.days ? master.days + '일' : '없음'
  ])
}

export function Summary() {
  const [alchemist, dolls, enchanter] = guides
  const rows: ReactNode[][] = [
    ...summaryRows(alchemist),
    ...summaryRows(dolls),
    [
      enchanter.name,
      '무색 마력의 산물 되팔기',
      <ResaleGold key="master" budget={resale.master} display="summary" />,
      <ResaleGold key="checkpoint" budget={resale.checkpoint} display="summary" />,
      quantityFormat.format(resale.master.fee),
      quantityFormat.format(resale.master.attempts),
      '없음'
    ],
    ...summaryRows(enchanter, '커먼 보주, ')
  ]
  const tuning = quantityFormat.format(tuningTotal)
  rows.push(['해체가', '튜닝만', tuning, tuning, '없음', '장비별 상이', '없음'])

  return (
    <>
      <PriceStatus />
      <GuideTable
        title="전문직업별 예상 비용 (골드)"
        columns={['직업', '육성 경로', '1 → 만렙', '1 → 11', '학습비', '기대 시도', '교환 기간']}
        rows={rows}
      />
      <p>
        ‘1 → 11’은 같은 경로로 11레벨에 처음 도달할 때까지 드는 금액입니다. 학습비와 기대 시도 횟수,
        교환 기간은 만렙 기준입니다. 해체가 비용에는 수리비와 해체할 장비값이 포함되지 않았습니다.
      </p>
    </>
  )
}

function GuideItem({ name, itemKey, level }: { name: string; itemKey?: string; level?: number }) {
  return (
    <span className="flex items-center gap-2 text-left">
      <GuideIcon name={name} itemKey={itemKey} />
      {name}
      {level !== undefined && ' (' + level + ')'}
    </span>
  )
}

export function ResaleGuide() {
  const { product, magicCrystal, master, checkpoint } = resale
  const budgets = [master, checkpoint]

  return (
    <GuideTable
      title="무색 마력의 산물 되팔기"
      columns={['항목', '1 → 만렙', '1 → 11']}
      rows={[
        [
          <GuideItem key="product" {...product} />,
          ...budgets.map((budget) => quantityFormat.format(budget.attempts))
        ],
        [
          <GuideItem key="crystal" {...magicCrystal} />,
          ...budgets.map((budget) => quantityFormat.format(budget.attempts))
        ],
        [
          <GuideItem key="cubes" name="무색 큐브 조각" />,
          ...budgets.map((budget) => quantityFormat.format(budget.cubes))
        ],
        [
          '초기 총지출 (골드)',
          ...budgets.map((budget) => (
            <ResaleGold key={budget.attempts} budget={budget} display="initial" />
          ))
        ],
        [
          '전량 판매 후 순지출 (골드)',
          ...budgets.map((budget) => (
            <ResaleGold key={budget.attempts} budget={budget} display="net" />
          ))
        ]
      ]}
    />
  )
}

export function CraftGuide({ guide, name = guide.name }: { guide: Guide; name?: string }) {
  const { plans } = guide
  const shared = plans[0].steps === plans[1].steps

  return (
    <>
      <GuideTable
        title={name + ' 누적 비용 (골드)'}
        columns={[
          '조달 방법',
          '1 → 만렙',
          '1 → 11',
          '1 → 만렙 시도',
          '1 → 11 시도',
          '1 → 만렙 무색 큐브 조각'
        ]}
        rows={plans.map(({ label, master, checkpoint }) => [
          label,
          <EstimatedGold key="master" budget={master} />,
          <EstimatedGold key="checkpoint" budget={checkpoint} />,
          quantityFormat.format(master.attempts),
          quantityFormat.format(checkpoint.attempts),
          quantityFormat.format(master.cubes)
        ])}
      />
      {plans.map(({ label, steps }, index) => {
        if (shared && index === 1) {
          return null
        }

        const title = shared ? name + ' 제작 순서' : name + ' 제작 순서, ' + label

        return (
          <GuideTable
            key={label}
            title={title}
            columns={['레벨', '숙련도 구간', recipeColumn, '성공률', '성공 횟수', '기대 시도']}
            rows={steps.map(({ level, recipe, end, chance, successes, attempts }, i) => [
              level,
              quantityFormat.format(steps[i - 1]?.end ?? 0) + ' → ' + quantityFormat.format(end),
              <GuideItem
                key="recipe"
                name={recipe.name}
                itemKey={recipe.iconItemKey}
                level={recipe.level}
              />,
              chance + '%',
              successes,
              quantityFormat.format(attempts)
            ])}
          />
        )
      })}
      <GuideTable
        title={name + ' 만렙까지 필요한 재료'}
        columns={['재료', '경매장 경로', '교환 경로', '교환 1개당 무색 큐브 조각']}
        rows={[...new Set(plans.flatMap(({ master }) => [...master.quantities.keys()]))].map(
          (item) => [
            <GuideItem key="material" name={item.name} itemKey={item.itemKey} />,
            ...plans.map(({ master }) => quantityFormat.format(master.quantities.get(item) ?? 0)),
            item.cubeCost ?? '구매'
          ]
        )}
      />
    </>
  )
}
