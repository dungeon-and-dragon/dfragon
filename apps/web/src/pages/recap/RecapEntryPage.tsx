import { ArrowRightIcon, Button, TextField, TextFieldInput } from '@dfragon/ui'
import { type ChangeEvent, type FormEvent, useState } from 'react'
import { RecapFrame } from './RecapFrame'
import { RecapBackdrop } from './RecapBackdrop'

export function RecapEntryPage({
  onStart
}: {
  onStart: (adventureName: string) => void
}): React.JSX.Element {
  const [name, setName] = useState('')
  const adventureName = name.trim()

  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    setName(event.target.value)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    if (adventureName !== '') {
      onStart(adventureName)
    }
  }

  return (
    <RecapFrame>
      <RecapBackdrop />
      <div className="relative z-10 flex flex-col justify-between gap-6 px-6 py-8">
        <header className="flex flex-col gap-2 pt-6">
          <p className="m-0 text-xs font-medium text-fg-muted tabular-nums">시즌 10, 시즌 11</p>
          <h1 className="m-0 text-display font-bold tracking-display text-on-image">
            중천, 천해천
          </h1>
          <p className="m-0 text-base font-medium text-fg-muted">모험단 시즌 기록</p>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3 pb-2">
          <TextField size="lg">
            <TextFieldInput
              aria-label="모험단 이름"
              placeholder="모험단 이름"
              autoComplete="off"
              spellCheck={false}
              value={name}
              onChange={handleChange}
            />
          </TextField>
          <Button type="submit" variant="primary" size="lg" disabled={adventureName === ''}>
            시작
            <ArrowRightIcon className="size-icon-sm" />
          </Button>
        </form>
      </div>
    </RecapFrame>
  )
}
