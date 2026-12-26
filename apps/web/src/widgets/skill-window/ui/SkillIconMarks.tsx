import { type SkillMarks, skillMarkOf, type UpgradeType } from '#entities/catalog'
import { ENHANCEMENT_MARK, EVOLUTION_MARK } from './skill-classes'

export function SkillIconMarks({
  marks,
  evolution,
  enhancement
}: {
  marks: SkillMarks
  evolution: UpgradeType | null
  enhancement: UpgradeType | null
}): React.JSX.Element {
  return (
    <>
      {evolution !== null && (
        <img
          src={skillMarkOf(marks, 'evolution', evolution)}
          alt=""
          draggable={false}
          data-skill-evolution=""
          className={EVOLUTION_MARK}
        />
      )}
      {enhancement !== null && (
        <img
          src={skillMarkOf(marks, 'enhancement', enhancement)}
          alt=""
          draggable={false}
          data-skill-enhancement=""
          className={ENHANCEMENT_MARK}
        />
      )}
    </>
  )
}
