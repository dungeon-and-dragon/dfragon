import { ChipGroup } from '@dfragon/ui'
import { type ReactNode, useState } from 'react'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import {
  BULK_ENCHANT_TIERS,
  BULK_ITEM_GRADES,
  type BulkChange,
  type BulkEnchantTier,
  type BulkItemGrade,
  type BulkStatus
} from '#pages/character-simulator/model/simulator-bulk'

export type BulkActions = Readonly<{
  statusOf: (bulk: BulkChange) => BulkStatus
  onChange: (bulk: BulkChange) => void
}>

function BulkChips<Value extends string>({
  label,
  values,
  changeOf,
  actions,
  segmented
}: {
  label: string
  values: readonly Value[]
  changeOf: (value: Value) => BulkChange
  actions: BulkActions
  segmented: boolean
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

  const buttons = (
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

  if (segmented) {
    return <SegmentedChips>{buttons}</SegmentedChips>
  }

  return buttons
}

export function BulkEditor({
  actions,
  redesigned = false,
  closeButton
}: {
  actions: BulkActions
  redesigned?: boolean
  closeButton?: ReactNode
}): React.JSX.Element {
  const row = redesigned ? 'flex flex-wrap items-center gap-3' : 'flex min-w-0 flex-col gap-2'
  const label = redesigned ? 'w-[72px] text-xs font-medium text-fg-subtle' : 'label'
  const itemChange = (grade: BulkItemGrade): BulkChange => ({ kind: 'item', grade })
  const enchantChange = (tier: BulkEnchantTier): BulkChange => ({ kind: 'enchant', tier })

  return (
    <div className={redesigned ? 'flex flex-col gap-3 p-4' : 'flex flex-col gap-4 p-4 md:p-3'}>
      <div className={row}>
        <span className={label}>{redesigned ? '장비 등급' : '장비'}</span>
        <BulkChips
          label="장비 일괄 변경"
          values={BULK_ITEM_GRADES}
          changeOf={itemChange}
          actions={actions}
          segmented={redesigned}
        />
        {closeButton && <div className="ms-auto shrink-0">{closeButton}</div>}
      </div>
      <div className={row}>
        <span className={label}>마법부여</span>
        <BulkChips
          label="마법부여 일괄 변경"
          values={BULK_ENCHANT_TIERS}
          changeOf={enchantChange}
          actions={actions}
          segmented={redesigned}
        />
      </div>
    </div>
  )
}
