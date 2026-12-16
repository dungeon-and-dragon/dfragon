import { StateMessage } from '#shared/ui/StateMessage'
import type { SkillLevelAction, SkillWindowIcon } from '#entities/catalog'
import { type SkillLevelCell, SkillLevelingGrid } from '#widgets/skill-window'
import type { SkillDescriptions } from '#pages/character-simulator/api/useSkillDescriptions'
import {
  type SimulatorSkillLeveling,
  skillLevelCellOf
} from '#pages/character-simulator/model/simulator-skill-levels'
import {
  type SimulatorSkillUpgrades,
  upgradedSkillWindowOf
} from '#pages/character-simulator/model/simulator-skill-upgrades'
import { SkillDescriptionContent } from './SkillDescriptionTooltip'

export type SkillLevelingStatus = 'loading' | 'error' | 'success'

export function SkillLevelingSection({
  status,
  skillLeveling,
  upgrades,
  finalLevelOf,
  descriptions,
  selectedSkillId,
  onPress
}: {
  status: SkillLevelingStatus
  skillLeveling: SimulatorSkillLeveling | null
  upgrades: SimulatorSkillUpgrades | null
  finalLevelOf: (icon: SkillWindowIcon) => number
  descriptions: SkillDescriptions
  selectedSkillId: number | null
  onPress: (skillId: number, action: SkillLevelAction) => void
}): React.JSX.Element | null {
  if (status === 'loading') {
    return <StateMessage kind="pending">스킬 창을 받는 중입니다.</StateMessage>
  }

  if (status === 'error') {
    return <StateMessage kind="error">스킬 창을 받지 못했습니다.</StateMessage>
  }

  if (skillLeveling === null) {
    return null
  }

  const { leveling, skillWindow } = skillLeveling
  const shownWindow = upgrades !== null ? upgradedSkillWindowOf(skillWindow, upgrades) : skillWindow

  // 크리에이터, 다크나이트는 스킬 창 배치와 찍기 규칙의 전직이 달라 규칙에 없는 칸이 있을 수 있어, 그 칸은 바꾸지 못하게 둔다.
  function cellOf(icon: SkillWindowIcon): SkillLevelCell {
    const skill = leveling.skills.get(icon.skillId)

    if (skill === undefined) {
      const dim = !icon.learned

      return { level: icon.level, dim, locked: true }
    }

    return skillLevelCellOf(skill)
  }

  function tooltipOf(icon: SkillWindowIcon): React.JSX.Element {
    return (
      <SkillDescriptionContent
        name={icon.name}
        level={finalLevelOf(icon)}
        descriptions={descriptions}
      />
    )
  }

  return (
    <div className="p-4">
      <SkillLevelingGrid
        skillWindow={shownWindow}
        cellOf={cellOf}
        tooltipOf={tooltipOf}
        selectedSkillId={selectedSkillId}
        onPress={onPress}
      />
    </div>
  )
}
