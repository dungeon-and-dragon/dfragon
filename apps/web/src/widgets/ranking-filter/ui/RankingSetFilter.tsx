import { Select } from '@dfragon/ui'
import type { FameRankingSetFilter } from '#entities/ranking'
import type { SetChoices, SetSelection } from '#widgets/ranking-filter/lib/ranking-sets'

const ALL = 'all'

function SetSelect({
  label,
  allLabel,
  choices: { options, selectedLabel },
  value,
  disabled = false,
  onChange
}: {
  label: string
  allLabel: string
  choices: SetSelection
  value: string | undefined
  disabled?: boolean
  onChange: (value: string | undefined) => void
}): React.JSX.Element {
  const items = [{ value: ALL, label: allLabel }, ...options]

  function handleValueChange(next: string | null): void {
    if (next == null) {
      return
    }

    onChange(next === ALL ? undefined : next)
  }

  return (
    <Select.Root
      value={value ?? ALL}
      onValueChange={handleValueChange}
      items={items}
      disabled={disabled}
    >
      <Select.Trigger size="sm" aria-label={label} data-filter-active={value !== undefined}>
        <Select.Value>{selectedLabel ?? allLabel}</Select.Value>
      </Select.Trigger>
      <Select.Popup aria-label={label} sheet>
        {items.map((item) => (
          <Select.Item key={item.value} value={item.value}>
            <Select.ItemText>{item.label}</Select.ItemText>
          </Select.Item>
        ))}
      </Select.Popup>
    </Select.Root>
  )
}

export function RankingSetFilter({
  choices,
  filter,
  onChange
}: {
  choices: SetChoices
  filter: FameRankingSetFilter
  onChange: (filter: FameRankingSetFilter) => void
}): React.JSX.Element {
  const { equipmentSetId, oathSetId, oathSetOption } = filter
  const oathValue = oathSetId !== undefined ? String(oathSetId) : undefined

  function changeEquipment(next: string | undefined): void {
    onChange({ ...filter, equipmentSetId: next })
  }

  // 선택지는 서약 세트에 딸리므로 서약 세트를 바꾸면 선택지를 지운다.
  function changeOath(next: string | undefined): void {
    const nextOathSetId = next !== undefined ? Number(next) : undefined

    onChange({ equipmentSetId, oathSetId: nextOathSetId, oathSetOption: undefined })
  }

  function changeOption(next: string | undefined): void {
    onChange({ ...filter, oathSetOption: next })
  }

  return (
    <div className="flex flex-wrap gap-2">
      <SetSelect
        label="장비 세트"
        allLabel="장비 세트 전체"
        choices={choices.equipment}
        value={equipmentSetId}
        onChange={changeEquipment}
      />
      <SetSelect
        label="서약 세트"
        allLabel="서약 세트 전체"
        choices={choices.oath}
        value={oathValue}
        onChange={changeOath}
      />
      <SetSelect
        label="서약 선택지"
        allLabel="선택지 전체"
        choices={choices.oathOption}
        value={oathSetOption}
        disabled={oathSetId === undefined}
        onChange={changeOption}
      />
    </div>
  )
}
