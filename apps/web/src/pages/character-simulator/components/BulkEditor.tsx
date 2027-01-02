import { ChipGroup } from '@dfragon/ui'
import { useState } from 'react'
import {
  BULK_ENCHANT_TIERS,
  BULK_ITEM_GRADES,
  type BulkChange,
  type BulkEnchantTier,
  type BulkItemGrade,
  type BulkStatus
} from '#pages/character-simulator/model/simulator-bulk'
import { Field, Fields } from './EditorFields'

export type BulkActions = Readonly<{
  statusOf: (bulk: BulkChange) => BulkStatus
  onChange: (bulk: BulkChange) => void
}>

function BulkChips<Value extends string>({
  label,
  values,
  changeOf,
  actions
}: {
  label: string
  values: readonly Value[]
  changeOf: (value: Value) => BulkChange
  actions: BulkActions
}) {
  const [preferred, setPreferred] = useState<Value | ''>('')
  const choices = values.map((value) => ({ value, status: actions.statusOf(changeOf(value)) }))
  const applied = choices.filter(({ status }) => status === 'applied')
  const selected = applied.find(({ value }) => value === preferred) ?? applied[0]

  function change(value: Value | '') {
    if (value !== '') {
      actions.onChange(changeOf(value))
      setPreferred(value)
    }
  }

  return (
    <ChipGroup
      aria-label={label}
      items={choices.map(({ value, status }) => ({
        value,
        label: value,
        disabled: status === 'unavailable'
      }))}
      value={selected?.value ?? ''}
      onValueChange={change}
    />
  )
}

export function BulkEditor({ actions }: { actions: BulkActions }): React.JSX.Element {
  const itemChange = (grade: BulkItemGrade): BulkChange => ({ kind: 'item', grade })
  const enchantChange = (tier: BulkEnchantTier): BulkChange => ({ kind: 'enchant', tier })

  return (
    <Fields>
      <Field label="장비">
        <BulkChips
          label="장비 일괄 변경"
          values={BULK_ITEM_GRADES}
          changeOf={itemChange}
          actions={actions}
        />
      </Field>
      <Field label="마법부여">
        <BulkChips
          label="마법부여 일괄 변경"
          values={BULK_ENCHANT_TIERS}
          changeOf={enchantChange}
          actions={actions}
        />
      </Field>
    </Fields>
  )
}
