import { NumberField } from '@dfragon/ui'
import { SkillSprite } from '#entities/catalog'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import type { SkillDescriptions } from '#pages/character-simulator/api/useSkillDescriptions'
import type { SkillLevelDetail } from '#pages/character-simulator/model/simulator-skill-levels'
import type { SkillRateOfSkill } from '#pages/character-simulator/model/skill-rate-rows'
import { changeTone, integer, signedPercent } from './skill-rate-format'
import { SkillDescriptionHover } from './SkillDescriptionTooltip'
import { SkillUpgradeFields, type SkillUpgradePicker } from './SkillUpgradePicker'

const DANGER = 'text-fg-danger'

function levelTone({ level, originalLevel }: SkillLevelDetail['skill']): string {
  if (level > originalLevel) {
    return 'text-game-increase'
  }

  if (level < originalLevel) {
    return 'text-game-decrease'
  }

  return ''
}

function DetailRow({
  label,
  className = '',
  children
}: {
  label: string
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex min-w-0 items-center justify-between gap-2 border-b border-line py-3">
      <dt className="text-fg-muted">{label}</dt>
      <dd className={`m-0 num ${className}`}>{children}</dd>
    </div>
  )
}

export function SkillLevelEditor({
  detail,
  rate,
  upgradePicker,
  descriptions,
  onLevelChange
}: {
  detail: SkillLevelDetail
  rate: SkillRateOfSkill | null
  upgradePicker: SkillUpgradePicker | null
  descriptions: SkillDescriptions
  onLevelChange: (level: number) => void
}): React.JSX.Element {
  const { skill, icon, nextLevelSp, prerequisites } = detail
  const fixed = skill.raiseBlock === 'fixedLevel'
  const bonus = rate?.bonus ?? 0
  // 막힌 쪽 버튼을 끄도록 막힌 방향의 끝을 지금 레벨로 둔다.
  const min = skill.lowerBlock !== null ? skill.level : 0
  const max = skill.raiseBlock !== null ? skill.level : skill.levelCap
  const change = rate?.perCooldownChange ?? null

  return (
    <div className="flex flex-col gap-4 p-4 text-sm">
      <div className="flex min-w-0 items-center gap-3">
        {icon !== null ? (
          <SkillDescriptionHover
            name={skill.name}
            level={skill.appliedLevel + bonus}
            descriptions={descriptions}
          >
            <SkillSprite icon={icon.icon} dim={skill.level === 0} />
          </SkillDescriptionHover>
        ) : (
          <span aria-hidden="true" className="block size-game-icon shrink-0" />
        )}
        {/* 숫자 칸은 놓인 자리의 글자색을 따르므로 바꾼 레벨의 색은 감싼 요소가 정한다. */}
        <div className={`self-start ${levelTone(skill)}`}>
          <NumberField
            aria-label={`${skill.name} 레벨`}
            value={skill.level}
            onValueChange={onLevelChange}
            min={min}
            max={max}
            disabled={fixed}
          />
        </div>
      </div>
      {upgradePicker !== null && (
        <SkillUpgradeFields picker={upgradePicker} skillName={skill.name} />
      )}
      <dl className="m-0 flex flex-col">
        {bonus > 0 && <DetailRow label="최종 레벨">{skill.appliedLevel + bonus}</DetailRow>}
        {!fixed && <DetailRow label="습득 상한">{skill.levelCap}</DetailRow>}
        {nextLevelSp !== null && (
          <DetailRow
            label="한 레벨 SP"
            className={skill.raiseBlock === 'notEnoughSp' ? DANGER : ''}
          >
            {integer.format(nextLevelSp)}
          </DetailRow>
        )}
        {prerequisites !== null && (
          <DetailRow
            label="선행 스킬"
            className={skill.raiseBlock === 'prerequisite' ? DANGER : ''}
          >
            <span className="font-sans">{prerequisites}</span>
          </DetailRow>
        )}
        {rate !== null && (
          <DetailRow label="퍼쿨">
            {rate.perCooldown !== null ? integer.format(rate.perCooldown) : MISSING_VALUE}
          </DetailRow>
        )}
        {change !== null && change !== 0 && (
          <DetailRow label="변화" className={changeTone(change)}>
            {signedPercent.format(change)}
          </DetailRow>
        )}
      </dl>
    </div>
  )
}
