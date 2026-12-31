import { formatNumber } from '@dfragon/lib/number-format'
import {
  BottomSheet,
  Button,
  ChipGroup,
  type ChipGroupItem,
  IconButton,
  RefreshIcon
} from '@dfragon/ui'
import { useState } from 'react'
import { EDGE_LABEL } from '#shared/ui/edge-label'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { MAX_TRIAL_LEVEL, TRIALS } from './nightmare-ranking'
import type { TrialPattern } from './ranking-rows'
import './trial-filter.css'

const ANY = 'any'
const ANY_LABEL = '전체'
const SHEET_TITLE = '시련'
const LEVEL_CHOICES: readonly ChipGroupItem<string>[] = [
  { value: ANY, label: ANY_LABEL },
  ...Array.from({ length: MAX_TRIAL_LEVEL + 1 }, (_, level) => {
    const value = String(level)
    const label = formatNumber(level)

    return { value, label }
  })
]
const TRIAL_NAME = `${EDGE_LABEL} -top-2 left-2`
const NARROW_BUTTON = 'select select-sm relative min-w-0 flex-1 justify-center px-2'

function choiceOf(level: number | null): string {
  if (level === null) {
    return ANY
  }

  return String(level)
}

function levelOf(choice: string): number | null {
  if (choice === ANY) {
    return null
  }

  return Number(choice)
}

function levelLabelOf(level: number | null): string {
  if (level === null) {
    return ANY_LABEL
  }

  return formatNumber(level)
}

function TrialChips({
  pattern,
  onChange,
  sheet = false
}: {
  pattern: TrialPattern
  onChange: (pattern: TrialPattern) => void
  sheet?: boolean
}): React.JSX.Element[] {
  return TRIALS.map((trial, index) => {
    function selectLevel(choice: string): void {
      onChange(pattern.map((level, at) => (at === index ? levelOf(choice) : level)))
    }

    const chips = (
      <ChipGroup
        aria-label={trial}
        items={LEVEL_CHOICES}
        value={choiceOf(pattern[index] ?? null)}
        size={sheet ? 'md' : 'sm'}
        onValueChange={selectLevel}
      />
    )

    if (sheet) {
      return (
        <div key={trial} className="trial-sheet-row">
          <span aria-hidden="true" className="text-sm font-semibold">
            {trial}
          </span>
          {chips}
        </div>
      )
    }

    return (
      <div key={trial} className="relative">
        <span aria-hidden="true" className={TRIAL_NAME}>
          {trial}
        </span>
        <SegmentedChips>{chips}</SegmentedChips>
      </div>
    )
  })
}

export function TrialFilter({
  pattern,
  onChange
}: {
  pattern: TrialPattern
  onChange: (pattern: TrialPattern) => void
}): React.JSX.Element {
  const [sheetOpen, setSheetOpen] = useState(false)
  const [draft, setDraft] = useState<TrialPattern>(pattern)

  function openSheet(): void {
    setDraft(pattern)
    setSheetOpen(true)
  }

  function resetDraft(): void {
    setDraft(TRIALS.map(() => null))
  }

  function confirmDraft(): void {
    onChange(draft)
    setSheetOpen(false)
  }

  return (
    <>
      <div className="flex flex-wrap gap-x-6 gap-y-4 pt-2 max-md:hidden">
        <TrialChips pattern={pattern} onChange={onChange} />
      </div>
      <div className="flex gap-2 pt-2 md:hidden">
        {TRIALS.map((trial, index) => {
          const levelLabel = levelLabelOf(pattern[index] ?? null)

          return (
            <button
              key={trial}
              type="button"
              aria-label={`${trial} ${levelLabel}`}
              className={NARROW_BUTTON}
              data-filter-active={pattern[index] != null}
              onClick={openSheet}
            >
              <span aria-hidden="true" className={TRIAL_NAME}>
                {trial}
              </span>
              <span className="select-value">{levelLabel}</span>
            </button>
          )
        })}
      </div>
      <BottomSheet
        open={sheetOpen}
        title={SHEET_TITLE}
        onOpenChange={setSheetOpen}
        titleActions={
          <IconButton
            type="button"
            aria-label="초기화"
            icon={<RefreshIcon strokeLinecap="round" strokeLinejoin="round" />}
            onClick={resetDraft}
          />
        }
        footer={
          <Button type="button" variant="primary" size="lg" onClick={confirmDraft}>
            확인
          </Button>
        }
      >
        <div className="grid gap-3">
          <TrialChips pattern={draft} onChange={setDraft} sheet />
        </div>
      </BottomSheet>
    </>
  )
}
