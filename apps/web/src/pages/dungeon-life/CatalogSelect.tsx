import { Select } from '@dfragon/ui'

export function CatalogSelect({
  label,
  items,
  value,
  onChange
}: {
  label: string
  items: { value: string; label: string }[]
  value: string
  onChange: (value: string) => void
}) {
  function select(next: string | null) {
    if (next !== null) {
      onChange(next)
    }
  }

  return (
    <Select.Root items={items} value={value} onValueChange={select}>
      <Select.Trigger size="sm" aria-label={label} data-filter-active={value !== ''}>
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
  )
}
