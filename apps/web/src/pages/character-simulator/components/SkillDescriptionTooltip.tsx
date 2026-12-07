import { Tooltip } from '@dfragon/ui'
import type { SkillDescriptions } from '#pages/character-simulator/api/useSkillDescriptions'
import { skillDescriptionAt } from '#pages/character-simulator/model/skill-description'
import { SKILL_TOOLTIP } from '#widgets/skill-window'

// 설명과 수치가 모두 긴 스킬은 한 열로 두면 창 높이를 넘어 두 열로 나눈다.
const ONE_COLUMN_LINES = 24

function lineCount(text: string | null): number {
  if (text === null) {
    return 0
  }

  return text.split('\n').length
}

export function SkillDescriptionContent({
  name,
  level,
  descriptions
}: {
  name: string
  level: number
  descriptions: SkillDescriptions
}): React.JSX.Element {
  const skill = descriptions.get(name)

  if (skill === undefined) {
    return <span className={SKILL_TOOLTIP}>{name}</span>
  }

  const { description } = skill
  const shown = skillDescriptionAt(skill, level)
  const effect = shown?.effect ?? null
  const wide =
    description !== null &&
    effect !== null &&
    lineCount(description) + lineCount(effect) > ONE_COLUMN_LINES

  return (
    <span
      className={`flex flex-col gap-2 py-1 text-xs leading-relaxed break-keep whitespace-normal ${wide ? 'w-[640px]' : 'w-[340px]'}`}
    >
      <span className="flex items-baseline justify-between gap-4">
        <b className="text-sm font-semibold">{name}</b>
        {shown !== null && <span className="num">{`Lv ${shown.level}`}</span>}
      </span>
      <span className="flex flex-wrap gap-x-3 text-fg-muted">
        <span>{skill.kind === 'active' ? '액티브' : '패시브'}</span>
        {shown !== null && shown.cooldown !== null && (
          <span>{`기본 쿨타임 ${shown.cooldown}`}</span>
        )}
        {shown !== null && shown.mp !== null && <span>{`MP ${shown.mp}`}</span>}
      </span>
      <span
        className={
          wide ? 'grid grid-cols-2 gap-x-4 gap-y-2 max-sm:grid-cols-1' : 'flex flex-col gap-2'
        }
      >
        {description !== null && (
          <span className="whitespace-pre-line text-fg-muted">{description}</span>
        )}
        {effect !== null && <span className="whitespace-pre-line">{effect}</span>}
      </span>
    </span>
  )
}

export function SkillDescriptionHover({
  name,
  level,
  descriptions,
  children
}: {
  name: string
  level: number
  descriptions: SkillDescriptions
  children: React.ReactNode
}): React.JSX.Element {
  return (
    // 설명 창이 옆 스킬을 덮으므로, 마우스가 설명 창으로 옮겨 가면 닫아 다른 스킬을 볼 수 있게 한다.
    <Tooltip.Root disableHoverablePopup>
      <Tooltip.Trigger
        delay={0}
        closeDelay={0}
        render={<span className="relative block shrink-0" />}
      >
        {children}
      </Tooltip.Trigger>
      <Tooltip.Popup side="left">
        <SkillDescriptionContent name={name} level={level} descriptions={descriptions} />
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}
