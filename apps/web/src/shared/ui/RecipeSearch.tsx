import { SearchIcon, TextField, TextFieldInput } from '@dfragon/ui'
import type { ChangeEvent, Ref } from 'react'

export function RecipeSearch({
  className,
  inputRef,
  onChange,
  placeholder = '이름 검색',
  value
}: {
  className: string
  inputRef?: Ref<HTMLInputElement>
  onChange: (value: string) => void
  placeholder?: string
  value: string
}) {
  function change(event: ChangeEvent<HTMLInputElement>) {
    onChange(event.currentTarget.value)
  }

  return (
    <div className={`relative min-w-0 [&_.field-box]:pl-0 [&_input]:pl-8 ${className}`}>
      <TextField size="sm">
        <TextFieldInput
          ref={inputRef}
          type="search"
          aria-label="이름 검색"
          placeholder={placeholder}
          value={value}
          onChange={change}
        />
      </TextField>
      <SearchIcon className="pointer-events-none absolute top-2 left-2 size-icon-sm text-fg-muted" />
    </div>
  )
}
