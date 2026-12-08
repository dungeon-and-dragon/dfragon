import type { SkillLevelAction, SkillWindowIcon } from '#entities/catalog'
import { LoadingLine } from '#shared/ui/LoadingLine'
import { type SkillLevelCell, SkillLevelingGrid } from '#widgets/skill-window'
import type { SkillDescriptions } from '#pages/character-simulator/api/useSkillDescriptions'
import {
  type SimulatorSkillLeveling,
  skillLevelCellOf
} from '#pages/character-simulator/model/simulator-skill-levels'
import { upgradedSkillWindowOf } from '#pages/character-simulator/model/simulator-skill-upgrades'
import type { SkillRateOfSkill } from '#pages/character-simulator/model/skill-rate-rows'
import { SkillDescriptionContent } from './SkillDescriptionTooltip'
import { SkillUpgradeLists, type SkillUpgradePicker } from './SkillUpgradePicker'

type DescribedSkill = Readonly<{ skillId: number; name: string; level?: number | null }>

export type SkillLevelingStatus = 'loading' | 'error' | 'success'

export function SkillLevelingSection({
  status,
  skillLeveling,
  upgradePicker,
  ratesByName,
  descriptions,
  selectedSkillId,
  onPress
}: {
  status: SkillLevelingStatus
  skillLeveling: SimulatorSkillLeveling | null
  upgradePicker: SkillUpgradePicker | null
  ratesByName: ReadonlyMap<string, SkillRateOfSkill>
  descriptions: SkillDescriptions
  selectedSkillId: number | null
  onPress: (skillId: number, action: SkillLevelAction) => void
}): React.JSX.Element | null {
  if (status === 'loading') {
    return (
      <div aria-busy="true" className="state state-pending">
        <LoadingLine />
        <span role="status">스킬 창을 받는 중입니다.</span>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <p role="alert" className="state state-error">
        스킬 창을 받지 못했습니다.
      </p>
    )
  }

  if (skillLeveling === null) {
    return null
  }

  const { leveling, skillWindow } = skillLeveling
  const shownWindow =
    upgradePicker !== null
      ? upgradedSkillWindowOf(skillWindow, upgradePicker.upgrades)
      : skillWindow

  // 크리에이터, 다크나이트는 스킬 창 배치와 찍기 규칙의 전직이 달라 규칙에 없는 칸이 있을 수 있어, 그 칸은 바꾸지 못하게 둔다.
  function cellOf(icon: SkillWindowIcon): SkillLevelCell {
    const skill = leveling.skills.get(icon.skillId)

    if (skill === undefined) {
      const dim = !icon.learned

      return { level: icon.level, bonus: 0, tone: 'fixed', dim, locked: true }
    }

    const bonus = ratesByName.get(skill.name)?.bonus ?? 0

    return skillLevelCellOf(skill, bonus)
  }

  function finalLevelOf({ skillId, name, level }: DescribedSkill): number {
    const appliedLevel = leveling.skills.get(skillId)?.appliedLevel ?? level ?? 0
    const bonus = ratesByName.get(name)?.bonus ?? 0

    return appliedLevel + bonus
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
    <>
      <div className="p-4">
        <SkillLevelingGrid
          skillWindow={shownWindow}
          cellOf={cellOf}
          tooltipOf={tooltipOf}
          selectedSkillId={selectedSkillId}
          onPress={onPress}
        />
      </div>
      {upgradePicker !== null && (
        <SkillUpgradeLists
          picker={upgradePicker}
          finalLevelOf={finalLevelOf}
          descriptions={descriptions}
        />
      )}
    </>
  )
}
