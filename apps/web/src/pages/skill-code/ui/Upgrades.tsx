import { formatNumber } from '@dfragon/lib/number-format'
import { StatusChip } from '@dfragon/ui'
import {
  type SkillMarks,
  SkillSprite,
  type SkillUpgradeChange,
  skillMarkOf
} from '#entities/catalog'
import {
  ENHANCEMENT_LABELS,
  SkillUpgradeSections,
  type SkillAdoptionSource
} from '#widgets/skill-window'
import type { SkillView } from '#pages/skill-code/model/skill-view'
import { CODE_COLORS, CODE_NAMES } from './code-sides'

function UnavailableSection({
  title,
  message
}: {
  title: string
  message: string
}): React.JSX.Element {
  return (
    <section aria-label={title}>
      <h2 className="section-title">{title}</h2>
      <div className="flex items-center border-b border-line px-4 py-3">
        <StatusChip tone="warning">{message}</StatusChip>
      </div>
    </section>
  )
}

function UpgradeDiffSection({
  title,
  kind,
  treeA,
  treeB,
  changes
}: {
  title: string
  kind: keyof SkillMarks
  treeA: SkillView
  treeB: SkillView
  changes: readonly SkillUpgradeChange[]
}): React.JSX.Element {
  const columns = [
    { side: 'a', tree: treeA, tone: `bg-danger-weak ${CODE_COLORS.a}` },
    { side: 'b', tree: treeB, tone: `bg-inset ${CODE_COLORS.b}` }
  ] as const

  return (
    <section aria-label={title}>
      <h2 className="section-title">{title}</h2>
      <div className="grid grid-cols-2 divide-x divide-line">
        {columns.map(({ side, tree, tone }) => (
          <div key={side}>
            <ul aria-label={CODE_NAMES[side]} className="m-0 list-none p-0">
              {(kind === 'evolution' ? tree.upgrades.evolutions : tree.upgrades.enhancements).map(
                (skill) => {
                  const picked = skill.picked
                  if (picked === null) {
                    return null
                  }

                  const changed = changes.some(({ skillId }) => skillId === skill.skillId)
                  const choice =
                    kind === 'evolution'
                      ? skill.evolutionNames?.[picked - 1]
                      : ENHANCEMENT_LABELS[picked]

                  return (
                    <li
                      key={skill.skillId}
                      className={`flex items-center gap-2 border-b border-line px-3 py-2 ${changed ? tone : ''}`}
                    >
                      <span className="relative size-game-icon shrink-0 select-none">
                        <SkillSprite icon={skill.icon} label={skill.name} />
                      </span>
                      <div className="flex min-w-0 flex-col gap-1">
                        <div className="flex items-baseline gap-2 font-medium">
                          <span className="break-keep">{skill.name}</span>
                          {skill.requiredLevel !== null && (
                            <span
                              className={`shrink-0 text-2xs whitespace-nowrap select-none ${changed ? '' : 'text-fg-subtle'}`}
                            >
                              {`${formatNumber(skill.requiredLevel)}레벨`}
                            </span>
                          )}
                        </div>
                        <div
                          className={`flex items-center gap-1 text-xs ${changed ? 'font-semibold' : 'text-fg-muted'}`}
                        >
                          <img
                            src={skillMarkOf(tree.grid.marks, kind, picked)}
                            alt=""
                            draggable={false}
                            className="size-4 shrink-0 [image-rendering:pixelated]"
                          />
                          <span>{choice}</span>
                        </div>
                      </div>
                    </li>
                  )
                }
              )}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}

export function Upgrades({
  kind,
  active,
  before,
  changes,
  source
}: {
  kind: keyof SkillMarks
  active: SkillView
  before: SkillView | null
  changes: readonly SkillUpgradeChange[] | null
  source: SkillAdoptionSource
}): React.JSX.Element {
  const title = kind === 'evolution' ? '스킬 개화' : '스킬 강화'
  const section = kind === 'evolution' ? 'evolutions' : 'enhancements'
  if (active.tree.unavailableReason === 'awakening') {
    return <UnavailableSection title={title} message="진 각성 전, 비교 불가" />
  }

  if (before) {
    if (!changes) {
      return <UnavailableSection title={title} message="구버전 코드, 비교 불가" />
    }

    return (
      <UpgradeDiffSection
        title={title}
        kind={kind}
        treeA={before}
        treeB={active}
        changes={changes}
      />
    )
  }

  if (active.tree[section] === null) {
    return <UnavailableSection title={title} message="구버전 코드, 정보 없음" />
  }

  return <SkillUpgradeSections board={active.upgrades} source={source} kind={kind} />
}
