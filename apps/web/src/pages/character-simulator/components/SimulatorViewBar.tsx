import { Button, ChipGroup } from '@dfragon/ui'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { integer } from './skill-rate-format'

export type SimulatorView = 'equipment' | 'skill'

const VIEW_ITEMS = [
  { value: 'equipment', label: '장비' },
  { value: 'skill', label: '스킬' }
] as const satisfies readonly { value: SimulatorView; label: string }[]

export type SkillPoints = Readonly<{ remaining: number; total: number }>

export function SimulatorViewBar({
  view,
  onViewChange,
  skillPoints,
  skillChanged,
  onSkillReset
}: {
  view: SimulatorView
  onViewChange: (view: SimulatorView) => void
  skillPoints: SkillPoints | null
  skillChanged: boolean
  onSkillReset: () => void
}): React.JSX.Element {
  return (
    <div className="section-title justify-between max-md:flex-wrap md:gap-4">
      <SegmentedChips>
        <ChipGroup aria-label="보기" items={VIEW_ITEMS} value={view} onValueChange={onViewChange} />
      </SegmentedChips>
      {view === 'skill' && skillPoints !== null && (
        <div className="flex min-w-0 items-center gap-2 md:gap-4">
          <span className="flex items-baseline gap-2 whitespace-nowrap">
            <span className="text-sm text-fg-muted">남은 SP</span>
            <span className="num text-sm font-semibold text-fg">
              {integer.format(skillPoints.remaining)}
            </span>
            <span className="num text-sm text-fg-subtle">{`/ ${integer.format(skillPoints.total)}`}</span>
          </span>
          <Button size="sm" disabled={!skillChanged} onClick={onSkillReset}>
            초기화
          </Button>
        </div>
      )}
    </div>
  )
}
