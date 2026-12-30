import { formatNumber } from '@dfragon/lib/number-format'
import { useDataTable } from '@dfragon/ui'
import type { ReactNode } from 'react'
import { formatFewSamplesMessage } from '#entities/ranking'
import type { LoadedResult } from '#shared/lib/useLoadedResult'
import {
  type EquipmentPatchBoard,
  type EquipmentPatchRow,
  type EquipmentPatchTable,
  type LevelPatchGroup,
  type OathUpgradePatchGroup
} from './equipment-patch-board'
import { ItemLabel } from './ItemRowBars'
import type { PatchSample } from './patch-samples'
import {
  PATCH_COLUMNS,
  PATCH_HEADING,
  RateHeading,
  RateRow,
  SampleNote,
  ShareBar
} from './PatchParts'
import { formatChange, TREND_BAR, TREND_TEXT } from './patch-change'
import { FULL_SHARE, formatShare } from './set-stats-bars'

const EQUIPMENT_FAILED = '장비 통계를 받지 못했습니다.'
const NO_AFTER = '패치 후 통계가 아직 없습니다.'
const ROW = 'box-border border-b border-line px-4'

export type EquipmentPatchView = Readonly<{
  board: EquipmentPatchBoard
  samples: readonly PatchSample[]
}>

function barShare(value: number, max: number): number {
  if (max <= 0) {
    return 0
  }

  return (value / max) * FULL_SHARE
}

function SetName({ row }: { row: EquipmentPatchRow }): React.JSX.Element {
  return <span className="block truncate">{row.name}</span>
}

function WeaponName({ row }: { row: EquipmentPatchRow }): React.JSX.Element {
  if (row.itemId === null) {
    return <SetName row={row} />
  }

  return <ItemLabel itemId={row.itemId} name={row.name} />
}

function renderSetName(row: EquipmentPatchRow): ReactNode {
  return <SetName row={row} />
}

function renderWeaponName(row: EquipmentPatchRow): ReactNode {
  return <WeaponName row={row} />
}

function PatchTable({
  heading,
  nameHeading,
  table: { rows, max },
  renderName
}: {
  heading: string
  nameHeading: string
  table: EquipmentPatchTable
  renderName: (row: EquipmentPatchRow) => ReactNode
}): React.JSX.Element | null {
  const table = useDataTable({
    data: rows,
    getRowId: (row) => row.key,
    columns: [
      {
        id: 'name',
        header: (
          <th scope="col" className="text-left">
            {nameHeading}
          </th>
        ),
        cell: (row) => (
          <th scope="row" className="text-left font-normal">
            {renderName(row)}
          </th>
        )
      },
      {
        id: 'share',
        header: (
          <th scope="col" className="max-sm:hidden">
            <span className="sr-only">막대</span>
          </th>
        ),
        cell: (row) => (
          <td className="w-[200px] max-sm:hidden">
            <span className="flex flex-col gap-[3px]">
              <ShareBar share={barShare(row.before, max)} fill={TREND_BAR.flat} />
              <ShareBar share={barShare(row.after, max)} fill={TREND_BAR[row.change.trend]} />
            </span>
          </td>
        )
      },
      {
        id: 'before',
        header: (
          <th scope="col" className="w-[80px] text-right">
            패치 전
          </th>
        ),
        cell: (row) => <td className="num text-right text-fg-muted">{formatShare(row.before)}</td>
      },
      {
        id: 'after',
        header: (
          <th scope="col" className="w-[80px] text-right">
            패치 후
          </th>
        ),
        cell: (row) => <td className="num text-right">{formatShare(row.after)}</td>
      },
      {
        id: 'change',
        header: (
          <th scope="col" className="w-[88px] text-right">
            증감
          </th>
        ),
        cell: (row) => (
          <td className={`num text-right ${TREND_TEXT[row.change.trend]}`}>
            {formatChange(row.change)}
          </td>
        )
      }
    ]
  })

  if (rows.length === 0) {
    return null
  }

  return (
    <section aria-label={heading} className="min-w-0">
      <h2 className={PATCH_HEADING}>{heading}</h2>
      <table className="table max-sm:table-fixed">
        <thead>{table.header}</thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.id}>{row.cells}</tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function LevelSection({
  groups
}: {
  groups: readonly LevelPatchGroup[]
}): React.JSX.Element | null {
  if (groups.length === 0) {
    return null
  }

  return (
    <section aria-label="플래티넘 레벨">
      <RateHeading heading="플래티넘 레벨" />
      {groups.map(({ slotId, name, levels }) => (
        <div key={slotId}>
          <h3 className={`label m-0 flex min-h-[32px] items-center ${ROW}`}>{name}</h3>
          <ol className="m-0 list-none p-0">
            {levels.map(({ level, rate }) => (
              <li key={level} className={`flex min-h-[36px] flex-col justify-center py-2 ${ROW}`}>
                <RateRow
                  label={<span className="num">{`${formatNumber(level)}Lv`}</span>}
                  rate={rate}
                />
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  )
}

function OathUpgradeSection({
  groups
}: {
  groups: readonly OathUpgradePatchGroup[]
}): React.JSX.Element | null {
  if (groups.length === 0) {
    return null
  }

  return (
    <section aria-label="묵언의 진의">
      <RateHeading heading="묵언의 진의" />
      {groups.map(({ key, steps }) => (
        <ol key={key} className="m-0 list-none p-0">
          {steps.map(({ step, name, choices }) => (
            <li key={step} className={`flex flex-col gap-2 py-2 ${ROW}`}>
              <span>{name}</span>
              <span className="flex flex-col gap-2">
                {choices.map(({ key: choice, name: choiceName, rate }) => (
                  <RateRow
                    key={choice}
                    className="pl-4"
                    label={<span className="truncate text-fg-muted">{choiceName}</span>}
                    rate={rate}
                  />
                ))}
              </span>
            </li>
          ))}
        </ol>
      ))}
    </section>
  )
}

function LoadingColumns(): React.JSX.Element {
  return (
    <div aria-busy="true" className="@container">
      <div aria-hidden="true" className={PATCH_COLUMNS}>
        <div className="min-w-0">
          <section className="min-w-0">
            <h2 className={PATCH_HEADING}>장비 세트</h2>
            <div className="p-4">
              <span className="skeleton h-[480px]" />
            </div>
          </section>
        </div>
        <div className="min-w-0">
          <section>
            <h2 className={PATCH_HEADING}>플래티넘 레벨</h2>
            <span className="skeleton h-[280px]" />
          </section>
        </div>
      </div>
    </div>
  )
}

export function EquipmentPatchBody({
  result
}: {
  result: LoadedResult<EquipmentPatchView>
}): React.JSX.Element {
  switch (result.status) {
    case 'loading':
      return <LoadingColumns />
    case 'error':
      return (
        <p role="alert" className="section state state-error">
          {EQUIPMENT_FAILED}
        </p>
      )
    case 'success': {
      const { board, samples } = result.value
      switch (board.status) {
        case 'no-after':
          return <p className="section state">{NO_AFTER}</p>
        case 'few-samples':
          return <p className="section state">{formatFewSamplesMessage()}</p>
        case 'rates':
          return (
            <>
              <div className="@container">
                <div className={PATCH_COLUMNS}>
                  <div className="min-w-0">
                    <PatchTable
                      heading="장비 세트"
                      nameHeading="세트"
                      table={board.equipmentSets}
                      renderName={renderSetName}
                    />
                    <PatchTable
                      heading="서약"
                      nameHeading="서약"
                      table={board.oathSets}
                      renderName={renderSetName}
                    />
                    <PatchTable
                      heading="무기"
                      nameHeading="무기"
                      table={board.weapons}
                      renderName={renderWeaponName}
                    />
                  </div>
                  <div className="min-w-0">
                    <LevelSection groups={board.levels} />
                    <OathUpgradeSection groups={board.oathUpgrades} />
                  </div>
                </div>
              </div>
              <SampleNote samples={samples} />
            </>
          )
      }
    }
  }
}
