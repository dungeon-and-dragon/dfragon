import { Chip } from '@dfragon/ui'
import {
  platinumLevelText,
  type SimulatorPlatinum
} from '#pages/character-simulator/model/simulator-platinum'

// 바꾼 레벨을 다시 누르면 고르지 않은 상태로 돌아가므로, 빈 선택을 막는 ChipGroup 대신 Chip을 직접 묶는다.
export function PlatinumLevelSelect({
  label,
  platinum,
  onChange
}: {
  label: string
  platinum: SimulatorPlatinum
  onChange: (level: number | null) => void
}): React.JSX.Element {
  return (
    <div className="chip-group" role="group" aria-label={label}>
      {platinum.levels.map((level) => {
        function changePressed(pressed: boolean): void {
          onChange(pressed ? level : null)
        }

        return (
          <Chip key={level} pressed={platinum.value === level} onPressedChange={changePressed}>
            {platinumLevelText(level)}
          </Chip>
        )
      })}
    </div>
  )
}
