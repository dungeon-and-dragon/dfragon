import { Tooltip } from '@dfragon/ui'
import type { ReactElement } from 'react'
import { EVOLUTION_NUMERALS, type EvolutionBranch } from '#entities/catalog/model/skill-window'
import { GameText } from './GameText'

export function EvolutionBranchTooltip({
  branch,
  children
}: {
  branch: EvolutionBranch
  children: ReactElement
}): React.JSX.Element {
  return (
    // 설명 창이 아래 갈래를 덮으므로, 마우스가 설명 창으로 옮겨 가면 닫아 다른 갈래를 볼 수 있게 한다.
    <Tooltip.Root disableHoverablePopup>
      <Tooltip.Trigger delay={0} closeDelay={0} render={children} />
      <Tooltip.Popup side="bottom" align="end">
        <span className="tooltip-card flex w-[340px] flex-col leading-relaxed">
          <b className="tooltip-card-head">{`${EVOLUTION_NUMERALS[branch.type]} ${branch.name}`}</b>
          <GameText lines={branch.basicExplain} className="tooltip-card-section text-fg-muted" />
          <GameText lines={branch.explain} className="tooltip-card-section" />
        </span>
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}
