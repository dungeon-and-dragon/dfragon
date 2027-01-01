import { Chip, NumberField } from '@dfragon/ui'
import { useState } from 'react'
import {
  BULK_ITEM_GRADES,
  type BulkChange,
  type BulkStatus,
  highestReinforceOf
} from '#pages/character-simulator/model/simulator-bulk'
import {
  REINFORCE_LIMIT,
  type SimulatorChanges,
  type SimulatorRow
} from '#pages/character-simulator/model/simulator-draft'
import { Field, Fields } from './EditorFields'

const SIGNED: Intl.NumberFormatOptions = { signDisplay: 'always' }

export type BulkActions = Readonly<{
  statusOf: (bulk: BulkChange) => BulkStatus
  onChange: (bulk: BulkChange) => void
}>

function BulkChip({
  bulk,
  actions,
  children
}: {
  bulk: BulkChange
  actions: BulkActions
  children: React.ReactNode
}): React.JSX.Element {
  const status = actions.statusOf(bulk)

  // 부위마다 바꾸기 전 값이 달라 켜진 버튼을 다시 눌러도 되돌리지 않는다.
  function changePressed(pressed: boolean): void {
    if (pressed) {
      actions.onChange(bulk)
    }
  }

  return (
    <Chip
      pressed={status === 'applied'}
      disabled={status === 'unavailable'}
      onPressedChange={changePressed}
    >
      {children}
    </Chip>
  )
}

function BulkChips({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="chip-group" role="group" aria-label={label}>
      {children}
    </div>
  )
}

export function OathBulkControl({ actions }: { actions: BulkActions }) {
  return (
    <BulkChips label="서약 일괄 변경">
      <BulkChip bulk={{ kind: 'bestOath' }} actions={actions}>
        종결
      </BulkChip>
    </BulkChips>
  )
}

export function BulkEditor({
  selectedOnly = false,
  rows,
  changes,
  actions
}: {
  selectedOnly?: boolean
  rows: readonly SimulatorRow[]
  changes: SimulatorChanges
  actions: BulkActions
}): React.JSX.Element {
  const [reinforce, setReinforce] = useState(() => highestReinforceOf(rows, changes, selectedOnly))

  return (
    <Fields>
      <Field label="장비">
        <BulkChips label="장비 일괄 변경">
          {BULK_ITEM_GRADES.map((grade) => (
            <BulkChip key={grade} bulk={{ kind: 'item', grade }} actions={actions}>
              {grade}
            </BulkChip>
          ))}
        </BulkChips>
      </Field>
      <Field label="조율">
        <BulkChips label="조율 일괄 변경">
          <BulkChip bulk={{ kind: 'fullTune' }} actions={actions}>
            풀조율
          </BulkChip>
        </BulkChips>
      </Field>
      <Field label="강화, 증폭">
        <div className="flex flex-wrap items-center gap-3">
          <NumberField
            aria-label="일괄 변경 수치"
            value={reinforce}
            onValueChange={setReinforce}
            min={0}
            max={REINFORCE_LIMIT}
            format={SIGNED}
          />
          <BulkChips label="강화, 증폭 일괄 변경">
            <BulkChip bulk={{ kind: 'reinforce', reinforce, amplified: false }} actions={actions}>
              강화
            </BulkChip>
            <BulkChip bulk={{ kind: 'reinforce', reinforce, amplified: true }} actions={actions}>
              증폭
            </BulkChip>
          </BulkChips>
        </div>
      </Field>
      <Field label="마법부여">
        <BulkChips label="마법부여 일괄 변경">
          <BulkChip bulk={{ kind: 'bestEnchant' }} actions={actions}>
            종결
          </BulkChip>
        </BulkChips>
      </Field>
      {!selectedOnly && (
        <Field label="서약">
          <OathBulkControl actions={actions} />
        </Field>
      )}
    </Fields>
  )
}
