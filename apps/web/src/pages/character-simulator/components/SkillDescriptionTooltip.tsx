import { Tooltip } from '@dfragon/ui'
import type { SkillDescriptions } from '#pages/character-simulator/api/useSkillDescriptions'
import { skillDescriptionAt } from '#pages/character-simulator/model/skill-description'
import { SKILL_TOOLTIP } from '#widgets/skill-window'

// 설명 창은 스크롤할 수 없어, 긴 설명은 낮은 창에서도 다 보이게 단을 나눈다.
const COLUMN_LINES = 24
// 한 단에 들어가는 한글 글자 수의 어림값이다.
const LINE_CHARACTERS = 28

function lineCount(text: string | null): number {
  if (text === null) {
    return 0
  }

  return text
    .split('\n')
    .reduce((lines, line) => lines + Math.max(1, Math.ceil(line.length / LINE_CHARACTERS)), 0)
}

function widthOf(lines: number): string {
  if (lines > COLUMN_LINES * 2) {
    return 'w-[960px]'
  }

  if (lines > COLUMN_LINES) {
    return 'w-[640px]'
  }

  return 'w-[340px]'
}

function Field({
  name,
  value,
  numeric = true
}: {
  name: string
  value: string
  numeric?: boolean
}): React.JSX.Element {
  return (
    <span className="block">
      <span className="block text-2xs text-fg-muted">{name}</span>
      <span className={`block ${numeric ? 'num' : ''}`}>{value}</span>
    </span>
  )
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
  const width = widthOf(lineCount(description) + lineCount(effect))

  return (
    <span className={`tooltip-card block leading-relaxed ${width}`}>
      <span className="tooltip-card-head">
        <b className="font-semibold">{name}</b>
        {shown !== null && <span className="tooltip-card-head-value">{`Lv ${shown.level}`}</span>}
      </span>
      <span className="tooltip-card-fields">
        <Field name="종류" value={skill.kind === 'active' ? '액티브' : '패시브'} numeric={false} />
        {shown !== null && shown.cooldown !== null && (
          <Field name="기본 쿨타임" value={shown.cooldown} />
        )}
        {shown !== null && shown.mp !== null && <Field name="MP" value={shown.mp} />}
      </span>
      <span className="tooltip-card-section block columns-[280px] gap-4">
        {description !== null && (
          <span className="mb-2 block whitespace-pre-line text-fg-muted">{description}</span>
        )}
        {effect !== null && <span className="block whitespace-pre-line">{effect}</span>}
      </span>
    </span>
  )
}

export function SkillIconHover({
  content,
  children
}: {
  content: React.ReactNode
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
      {/*
       * 좌우 어느 쪽에도 다 들어가지 않는 넓은 설명 창은 sticky가 아이콘을 덮어서라도 화면 안으로 옮긴다.
       * align이 center면 반대쪽으로 뒤집기 전에 옮겨 짧은 설명도 아이콘을 덮으므로 start를 쓴다.
       */}
      <Tooltip.Popup side="left" align="start" sticky>
        {content}
      </Tooltip.Popup>
    </Tooltip.Root>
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
  const content = <SkillDescriptionContent name={name} level={level} descriptions={descriptions} />

  return <SkillIconHover content={content}>{children}</SkillIconHover>
}
