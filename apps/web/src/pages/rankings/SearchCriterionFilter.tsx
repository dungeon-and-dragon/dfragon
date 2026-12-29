import { ChipGroup, TextField, TextFieldInput } from '@dfragon/ui'
import type { ChangeEvent, KeyboardEvent } from 'react'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { MAX_RANGE_DIGITS } from './search-range'

const RANGE_INPUT =
  'w-[112px] min-w-0 max-[600px]:flex-1 max-[600px]:[&_.field-box]:px-1 max-[600px]:[&_.field-box]:text-xs'
const CRITERIA = [
  { value: 'fame', label: '명성' },
  { value: 'score', label: '점수' }
] as const

export type SearchCriterion = (typeof CRITERIA)[number]['value']

const GROUPED = new Intl.NumberFormat('en-US')
const NON_DIGIT_PATTERN = /\D/g
const LEADING_ZEROS_PATTERN = /^0+(?=\d)/

function digitsOf(text: string): string {
  return text
    .replace(NON_DIGIT_PATTERN, '')
    .replace(LEADING_ZEROS_PATTERN, '')
    .slice(0, MAX_RANGE_DIGITS)
}

function groupedOf(digits: string): string {
  if (digits === '') {
    return ''
  }

  return GROUPED.format(Number(digits))
}

export function SearchCriterionFilter({
  criterion,
  fromText,
  toText,
  invalid,
  onCriterionChange,
  onFromTextChange,
  onToTextChange,
  onSubmit
}: {
  criterion: SearchCriterion
  fromText: string
  toText: string
  invalid: boolean
  onCriterionChange: (criterion: SearchCriterion) => void
  onFromTextChange: (text: string) => void
  onToTextChange: (text: string) => void
  onSubmit: () => void
}): React.JSX.Element {
  const label = criterion === 'fame' ? '명성' : '점수'

  function handleCriterionChange(value: SearchCriterion): void {
    if (value !== criterion) {
      onCriterionChange(value)
    }
  }

  function handleFromChange(event: ChangeEvent<HTMLInputElement>): void {
    onFromTextChange(digitsOf(event.target.value))
  }

  function handleToChange(event: ChangeEvent<HTMLInputElement>): void {
    onToTextChange(digitsOf(event.target.value))
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      onSubmit()
    }
  }

  return (
    <div className="flex min-w-0 items-center gap-2 max-[600px]:self-stretch max-[600px]:[&_.chip-segmented]:shrink-0 max-[600px]:[&_.chip]:px-2">
      <SegmentedChips variant="underline">
        <ChipGroup
          aria-label="검색 기준"
          items={CRITERIA}
          value={criterion}
          onValueChange={handleCriterionChange}
        />
      </SegmentedChips>
      <div className="flex min-w-0 items-center gap-2 max-[600px]:flex-1 max-[600px]:gap-1">
        <div className={RANGE_INPUT}>
          <TextField size="sm" invalid={invalid}>
            <TextFieldInput
              aria-label={`최저 ${label}`}
              inputMode="numeric"
              autoComplete="off"
              value={groupedOf(fromText)}
              onChange={handleFromChange}
              onKeyDown={handleKeyDown}
            />
          </TextField>
        </div>
        <span aria-hidden="true" className="text-fg-muted">
          ~
        </span>
        <div className={RANGE_INPUT}>
          <TextField size="sm" invalid={invalid}>
            <TextFieldInput
              aria-label={`최대 ${label}`}
              inputMode="numeric"
              autoComplete="off"
              value={groupedOf(toText)}
              onChange={handleToChange}
              onKeyDown={handleKeyDown}
            />
          </TextField>
        </div>
      </div>
    </div>
  )
}
