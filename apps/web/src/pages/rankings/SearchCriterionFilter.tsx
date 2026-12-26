import { ChipGroup, TextField, TextFieldInput } from '@dfragon/ui'
import type { ChangeEvent, KeyboardEvent } from 'react'
import type { ScoreSort } from '#entities/ranking'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { MAX_RANGE_DIGITS } from './search-range'

const RANGE_INPUT = 'w-[112px] min-w-[88px]'
const FAME = 'fame'
const LABEL = '검색 기준'
const CRITERIA = [
  { value: FAME, label: '명성' },
  { value: 'equipmentScore', label: '장비 점수' },
  { value: 'buffScore', label: '버프 점수' }
] as const

type CriterionValue = (typeof CRITERIA)[number]['value']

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

function sortOf(value: CriterionValue): ScoreSort | undefined {
  if (value === FAME) {
    return undefined
  }

  return value
}

export function SearchCriterionFilter({
  sort,
  fromText,
  toText,
  invalid,
  onSortChange,
  onFromTextChange,
  onToTextChange,
  onSubmit
}: {
  sort: ScoreSort | undefined
  fromText: string
  toText: string
  invalid: boolean
  onSortChange: (sort: ScoreSort | undefined) => void
  onFromTextChange: (text: string) => void
  onToTextChange: (text: string) => void
  onSubmit: () => void
}): React.JSX.Element {
  const criterion = CRITERIA.find(({ value }) => value === (sort ?? FAME)) ?? CRITERIA[0]

  function handleCriterionChange(value: CriterionValue): void {
    if (value === criterion.value) {
      return
    }

    onSortChange(sortOf(value))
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
    <div className="flex min-w-0 flex-wrap items-center gap-2 max-[600px]:flex-col max-[600px]:items-start max-[600px]:self-stretch">
      <SegmentedChips variant="underline">
        <ChipGroup
          aria-label={LABEL}
          items={CRITERIA}
          value={criterion.value}
          onValueChange={handleCriterionChange}
        />
      </SegmentedChips>
      <div className="flex max-w-full items-center gap-2">
        <div className={RANGE_INPUT}>
          <TextField size="sm" invalid={invalid}>
            <TextFieldInput
              aria-label={`최저 ${criterion.label}`}
              inputMode="numeric"
              autoComplete="off"
              value={groupedOf(fromText)}
              onChange={handleFromChange}
              onKeyDown={handleKeyDown}
            />
          </TextField>
        </div>
        <span className="text-fg-muted">~</span>
        <div className={RANGE_INPUT}>
          <TextField size="sm" invalid={invalid}>
            <TextFieldInput
              aria-label={`최대 ${criterion.label}`}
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
