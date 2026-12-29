import { ChipGroup, TextField, TextFieldNumericInput } from '@dfragon/ui'
import type { KeyboardEvent } from 'react'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { MAX_RANGE_DIGITS } from './search-range'

const RANGE_INPUT =
  'w-[112px] min-w-0 max-[600px]:flex-1 max-[600px]:[&_.field-box]:px-1 max-[600px]:[&_.field-box]:text-xs'
const CRITERIA = [
  { value: 'fame', label: '명성' },
  { value: 'score', label: '점수' }
] as const

export type SearchCriterion = (typeof CRITERIA)[number]['value']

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
            <TextFieldNumericInput
              aria-label={`최저 ${label}`}
              min={0}
              filterNonDigits
              maxDigits={MAX_RANGE_DIGITS}
              autoComplete="off"
              value={fromText}
              onValueChange={onFromTextChange}
              onKeyDown={handleKeyDown}
            />
          </TextField>
        </div>
        <span aria-hidden="true" className="text-fg-muted">
          ~
        </span>
        <div className={RANGE_INPUT}>
          <TextField size="sm" invalid={invalid}>
            <TextFieldNumericInput
              aria-label={`최대 ${label}`}
              min={0}
              filterNonDigits
              maxDigits={MAX_RANGE_DIGITS}
              autoComplete="off"
              value={toText}
              onValueChange={onToTextChange}
              onKeyDown={handleKeyDown}
            />
          </TextField>
        </div>
      </div>
    </div>
  )
}
