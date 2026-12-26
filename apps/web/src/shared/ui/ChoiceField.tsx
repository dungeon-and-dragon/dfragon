import { ChipGroup, type ChipGroupItem, Select } from '@dfragon/ui'
import { SegmentedChips } from './SegmentedChips'

type ChoiceFieldProps = {
  label: string
  labelId?: string
  filterActive?: boolean
  items: readonly ChipGroupItem<string>[]
  value: string
  onValueChange: (value: string) => void
}

export function ChoiceField({
  label,
  labelId,
  filterActive,
  items,
  value,
  onValueChange
}: ChoiceFieldProps): React.JSX.Element {
  return (
    <>
      <div className="max-md:hidden">
        <SegmentedChips>
          <ChipGroup
            {...(labelId !== undefined ? { 'aria-labelledby': labelId } : { 'aria-label': label })}
            items={items}
            value={value}
            onValueChange={onValueChange}
          />
        </SegmentedChips>
      </div>
      <ChoiceSelect
        filterActive={filterActive}
        label={label}
        items={items}
        value={value}
        onValueChange={onValueChange}
      />
    </>
  )
}

function ChoiceSelect({
  label,
  filterActive,
  items,
  value,
  onValueChange
}: Omit<ChoiceFieldProps, 'labelId'>): React.JSX.Element {
  function handleSelect(next: string | null): void {
    if (next != null) {
      onValueChange(next)
    }
  }

  return (
    <div className="md:hidden">
      <Select.Root value={value} onValueChange={handleSelect} items={items}>
        <Select.Trigger size="sm" aria-label={label} data-filter-active={filterActive}>
          <Select.Value />
        </Select.Trigger>
        <Select.Popup aria-label={label}>
          {items.map((item) => (
            <Select.Item key={item.value} value={item.value}>
              <Select.ItemText>{item.label}</Select.ItemText>
            </Select.Item>
          ))}
        </Select.Popup>
      </Select.Root>
    </div>
  )
}
