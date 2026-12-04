import {
  type EnhancementRow,
  type EvolutionBranch,
  EvolutionBranchTooltip,
  type EvolutionRow,
  type SkillMarks,
  type SkillUpgradeBoard,
  skillMarkOf,
  SkillSprite
} from '#entities/catalog'
import { ENHANCEMENT_LABELS } from '#widgets/skill-window/lib/upgrade-labels'
import { type SkillAdoptionSource, SkillAdoptionHover } from './SkillAdoptionTooltip'
import { EVOLUTION_MARK, PIXELATED, SKILL_ICON } from './skill-classes'

const HEADING = 'section-title'
const PICKED_RING = 'outline-1 -outline-offset-1 outline-solid outline-signal shadow-selected'
const BRANCH =
  'box-border inline-flex min-h-[28px] w-full min-w-0 cursor-default items-center gap-2 rounded-control border px-2 py-1 text-left text-xs leading-tight'
const BRANCH_IDLE = 'border-dashed border-line-strong bg-surface text-fg-subtle hover:bg-control'
const BRANCH_PICKED = 'border-solid border-signal bg-inset font-semibold text-fg shadow-selected'
// 갈래 칸 열은 섹션에서 가장 넓은 갈래 쌍에 맞추고 줄마다 그 폭을 두 칸으로 나눈다.
// 그래서 모든 갈래가 섹션에서 가장 긴 이름에 맞춘 같은 폭이 되고, 1번, 2번 갈래가 줄마다 같은 자리에 선다.
const ROWS = 'm-0 grid list-none grid-cols-[auto_minmax(0,max-content)_1fr] gap-x-3 p-0'
const ROW =
  'col-span-full box-border grid min-h-[56px] grid-cols-subgrid items-center border-b border-line px-4 py-2'
const ROW_BODY = 'col-span-2 grid min-w-0 grid-cols-subgrid gap-y-2'
const BRANCHES = 'grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2'

function Branch({
  picked,
  mark,
  label,
  branch
}: {
  picked: boolean
  mark: string
  label: string
  branch?: EvolutionBranch
}): React.JSX.Element {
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
  const branchClassName = `${BRANCH} ${picked ? BRANCH_PICKED : BRANCH_IDLE}`

  if (branch === undefined) {
    return (
      <span aria-current={picked || undefined} className={branchClassName}>
        {content}
      </span>
    )
  }

  return (
    <EvolutionBranchTooltip branch={branch}>
      <button type="button" aria-current={picked || undefined} className={branchClassName}>
        {content}
      </button>
    </EvolutionBranchTooltip>
  )
}

// 표가 화면 오른쪽 끝 열이라 Tooltip을 왼쪽에 띄워 잘리지 않게 한다.
const ADOPTION_SIDE = 'left'

function UpgradeSkillIcon({
  row,
  evolutionMark,
  source
}: {
  row: EvolutionRow | EnhancementRow
  evolutionMark: string | null
  source: SkillAdoptionSource
}): React.JSX.Element {
  return (
    <SkillAdoptionHover
      skill={row}
      source={source}
      side={ADOPTION_SIDE}
      trigger={<span className={`${SKILL_ICON} ${row.picked !== null ? PICKED_RING : ''}`} />}
    >
      <SkillSprite icon={row.icon} />
      {evolutionMark !== null && (
        <img
          src={evolutionMark}
          alt=""
          draggable={false}
          className={`${EVOLUTION_MARK} ${PIXELATED}`}
        />
      )}
    </SkillAdoptionHover>
  )
}

function RowTitle({
  row,
  source
}: {
  row: EvolutionRow | EnhancementRow
  source: SkillAdoptionSource
}): React.JSX.Element {
  return (
    <SkillAdoptionHover
      skill={row}
      source={source}
      side={ADOPTION_SIDE}
      trigger={
        <span className="col-span-2 flex items-baseline gap-2 justify-self-start font-medium" />
      }
    >
      {row.name}
      {row.requiredLevel !== null && (
        <span className="text-2xs text-fg-subtle select-none">{`${row.requiredLevel}레벨`}</span>
      )}
    </SkillAdoptionHover>
  )
}

function EvolutionSection({
  rows,
  marks,
  source
}: {
  rows: readonly EvolutionRow[]
  marks: SkillMarks
  source: SkillAdoptionSource
}): React.JSX.Element {
  return (
    <section aria-label="스킬 개화">
      <h2 className={HEADING}>스킬 개화</h2>
      <ul className={ROWS}>
        {rows.map((row) => (
          <li key={row.skillId} className={ROW}>
            <UpgradeSkillIcon
              row={row}
              evolutionMark={
                row.picked !== null ? skillMarkOf(marks, 'evolution', row.picked) : null
              }
              source={source}
            />
            <div className={ROW_BODY}>
              <RowTitle row={row} source={source} />
              <div className={BRANCHES}>
                {row.branches.map((branch) => (
                  <Branch
                    key={branch.type}
                    picked={row.picked === branch.type}
                    mark={skillMarkOf(marks, 'evolution', branch.type)}
                    label={branch.name}
                    branch={branch}
                  />
                ))}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function EnhancementSection({
  rows,
  marks,
  source
}: {
  rows: readonly EnhancementRow[]
  marks: SkillMarks
  source: SkillAdoptionSource
}): React.JSX.Element {
  if (rows.length === 0) {
    return <h2 className={HEADING}>스킬 강화 없음</h2>
  }

  return (
    <section aria-label="스킬 강화">
      <h2 className={HEADING}>스킬 강화</h2>
      <ul className={ROWS}>
        {rows.map((row) => (
          <li key={row.skillId} className={ROW}>
            <UpgradeSkillIcon row={row} evolutionMark={null} source={source} />
            <div className={ROW_BODY}>
              <RowTitle row={row} source={source} />
              <div className={BRANCHES}>
                {row.branches.map((branch) => (
                  <Branch
                    key={branch.type}
                    picked={row.picked === branch.type}
                    mark={skillMarkOf(marks, 'enhancement', branch.type)}
                    label={ENHANCEMENT_LABELS[branch.type]}
                  />
                ))}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function SkillUpgradeSections({
  board,
  source
}: {
  board: SkillUpgradeBoard
  source: SkillAdoptionSource
}): React.JSX.Element {
  return (
    <>
      <EvolutionSection rows={board.evolutions} marks={board.marks} source={source} />
      <EnhancementSection rows={board.enhancements} marks={board.marks} source={source} />
    </>
  )
}
