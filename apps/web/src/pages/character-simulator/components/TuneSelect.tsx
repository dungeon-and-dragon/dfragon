import { Chip } from '@dfragon/ui'
import { tuneNumeral } from '#entities/character'
import { SegmentedChips } from '#shared/ui/SegmentedChips'

const NO_TUNE = 0

// 켜진 단계를 다시 누르면 조율하지 않은 0단계로 돌아가므로, 빈 선택을 막는 ChipGroup 대신 Chip을 직접 묶는다.
export function TuneSelect({
  includeZero = false,
  segmented = false,
  label,
  tune,
  maxTune,
  onChange,
  completion
}: {
  includeZero?: boolean
  segmented?: boolean
  label: string
  tune: number
  maxTune: number
  onChange: (tune: number) => void
  completion?: { selected: boolean; select: () => void } | undefined
}): React.JSX.Element {
  const levels = Array.from({ length: maxTune }, (_, index) => index + 1)

  if (includeZero) {
    levels.unshift(NO_TUNE)
  }
  function selectCompletion(pressed: boolean): void {
    if (pressed) {
      completion?.select()
    }
  }

  const buttons = (
    <div className="chip-group" role="group" aria-label={label}>
      {levels.map((level) => {
        function changePressed(pressed: boolean): void {
          const next = pressed ? level : NO_TUNE
          onChange(next)
        }

        return (
          <Chip
            key={level}
            pressed={!completion?.selected && tune === level}
            onPressedChange={changePressed}
          >
            {tuneNumeral(level) ?? '0'}
          </Chip>
        )
      })}
      {completion && (
        <Chip pressed={completion.selected} onPressedChange={selectCompletion}>
          완료
        </Chip>
      )}
    </div>
  )

  if (segmented) {
    return <SegmentedChips>{buttons}</SegmentedChips>
  }

  return buttons
}
