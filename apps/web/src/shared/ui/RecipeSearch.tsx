import { SearchIcon, TextField, TextFieldInput } from '@dfragon/ui'
import type { ChangeEvent, Ref } from 'react'

export function RecipeSearch({
  className,
  inputRef,
  label = '이름 검색',
  onChange,
  placeholder = '이름 검색',
  size = 'sm',
  value
}: {
  className?: string
  inputRef?: Ref<HTMLInputElement>
  label?: string
  onChange: (value: string) => void
  placeholder?: string
  size?: 'sm' | 'lg'
  value: string
}) {
  function change(event: ChangeEvent<HTMLInputElement>) {
    onChange(event.currentTarget.value)
  }

  const inputPadding = size === 'lg' ? '[&_input]:pl-12' : '[&_input]:pl-8'
  const iconSize = size === 'lg' ? 'left-4 size-icon-lg' : 'left-2 size-icon-sm'

  return (
    <div className={`relative min-w-0 [&_.field-box]:pl-0 ${inputPadding} ${className ?? ''}`}>
      <TextField size={size}>
        <TextFieldInput
          ref={inputRef}
          type="search"
          aria-label={label}
          placeholder={placeholder}
          value={value}
          onChange={change}
        />
      </TextField>
      <SearchIcon
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-fg-muted ${iconSize}`}
      />
    </div>
  )
}
