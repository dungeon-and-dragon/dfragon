import { formatNumber } from '@dfragon/lib/number-format'
import { Button, ChipGroup, type ChipGroupItem } from '@dfragon/ui'
import { useState } from 'react'
import { BottomSheet } from '#shared/ui/BottomSheet'
import { EDGE_LABEL } from '#shared/ui/edge-label'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { MAX_TRIAL_LEVEL, TRIALS } from './nightmare-ranking'
import type { TrialPattern } from './ranking-rows'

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
  overlaidNames
}: {
  pattern: TrialPattern
  onChange: (pattern: TrialPattern) => void
  overlaidNames: boolean
}): React.JSX.Element[] {
  // 시트는 터치로 고르므로 큰 칩을 써서 옆 칩의 터치 영역과 겹치지 않게 한다.
  const chipSize = overlaidNames ? 'sm' : 'md'

  return TRIALS.map((trial, index) => {
    function selectLevel(choice: string): void {
      onChange(pattern.map((level, at) => (at === index ? levelOf(choice) : level)))
    }

    return (
      <div key={trial} className={overlaidNames ? 'relative' : 'flex flex-col items-start gap-2'}>
        <span aria-hidden="true" className={overlaidNames ? TRIAL_NAME : 'text-xs text-fg-subtle'}>
          {trial}
        </span>
        <SegmentedChips>
          <ChipGroup
            aria-label={trial}
            items={LEVEL_CHOICES}
            value={choiceOf(pattern[index] ?? null)}
            size={chipSize}
            onValueChange={selectLevel}
          />
        </SegmentedChips>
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
  // 시트에서 고친 단계는 확인을 눌러야 화면에 반영하고, 확인 없이 닫으면 버린다.
  const [draft, setDraft] = useState<TrialPattern>(pattern)

  function openSheet(): void {
    setDraft(pattern)
    setSheetOpen(true)
  }

  function confirmDraft(): void {
    onChange(draft)
    setSheetOpen(false)
  }

  return (
    <>
      <div className="flex flex-wrap gap-x-6 gap-y-4 pt-2 max-md:hidden">
        <TrialChips pattern={pattern} onChange={onChange} overlaidNames />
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
      <BottomSheet open={sheetOpen} title={SHEET_TITLE} onOpenChange={setSheetOpen}>
        <div className="flex flex-col gap-4 p-4">
          <TrialChips pattern={draft} onChange={setDraft} overlaidNames={false} />
          <div className="flex flex-col">
            <Button variant="primary" onClick={confirmDraft}>
              확인
            </Button>
          </div>
        </div>
      </BottomSheet>
    </>
  )
}
