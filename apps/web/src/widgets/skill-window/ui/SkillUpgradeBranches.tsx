import {
  type EnhancementBranch,
  type EnhancementRow,
  type EvolutionBranch,
  EvolutionBranchTooltip,
  type EvolutionRow,
  type SkillMarks,
  skillMarkOf,
  type UpgradeType
} from '#entities/catalog'
import { ENHANCEMENT_LABELS } from '#widgets/skill-window/lib/upgrade-labels'
import { PIXELATED } from './skill-classes'

const BRANCH =
  'box-border inline-flex transition-colors min-h-[28px] w-full min-w-0 items-center gap-2 rounded-control border px-2 py-1 text-left text-xs leading-tight'
const BRANCH_IDLE = 'border-dashed border-line-strong bg-surface text-fg-subtle hover:bg-control'
const BRANCH_PICKED = 'border-solid border-signal bg-inset font-semibold text-fg shadow-selected'

export type UpgradePick = Readonly<{
  /** 더 고를 수 없으면 true다. 설명 창은 그대로 뜨게 버튼을 끄지 않고 누름만 막는다. */
  blocked: boolean
  onPick: (type: UpgradeType) => void
}>

function Branch({
  branch,
  mark,
  picked,
  pick
}: {
  branch: EvolutionBranch | EnhancementBranch
  mark: string
  picked: boolean
  pick: UpgradePick | undefined
}): React.JSX.Element {
  const evolution = 'name' in branch ? branch : null
  const label = evolution !== null ? evolution.name : ENHANCEMENT_LABELS[branch.type]
  const tone = picked ? BRANCH_PICKED : BRANCH_IDLE
  const content = (
    <>
      <img
        src={mark}
        alt=""
        draggable={false}
        className={`size-[17px] shrink-0 ${PIXELATED} ${picked ? '' : 'opacity-45'}`}
      />
      <span className="min-w-0 break-keep">{label}</span>
    </>
  )

  function handlePick(): void {
    if (pick !== undefined && !pick.blocked) {
      pick.onPick(branch.type)
    }
  }

  if (pick === undefined && evolution === null) {
    return (
      <span aria-current={picked || undefined} className={`${BRANCH} cursor-default ${tone}`}>
        {content}
      </span>
    )
  }

  const button =
    pick !== undefined ? (
      <button
        type="button"
        aria-pressed={picked}
        aria-disabled={pick.blocked || undefined}
        className={`${BRANCH} ${pick.blocked ? 'cursor-default opacity-50' : 'cursor-pointer'} ${tone}`}
        onClick={handlePick}
      >
        {content}
      </button>
    ) : (
      <button
        type="button"
        aria-current={picked || undefined}
        className={`${BRANCH} cursor-default ${tone}`}
      >
        {content}
      </button>
    )

  if (evolution === null) {
    return button
  }

  return <EvolutionBranchTooltip branch={evolution}>{button}</EvolutionBranchTooltip>
}

export function SkillUpgradeBranches({
  kind,
  row,
  marks,
  pick
}: {
  kind: keyof SkillMarks
  row: EvolutionRow | EnhancementRow
  marks: SkillMarks
  pick?: UpgradePick
}): React.JSX.Element {
  return (
    <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2">
      {row.branches.map((branch) => (
        <Branch
          key={branch.type}
          branch={branch}
          mark={skillMarkOf(marks, kind, branch.type)}
          picked={row.picked === branch.type}
          pick={pick}
        />
      ))}
    </div>
  )
}
