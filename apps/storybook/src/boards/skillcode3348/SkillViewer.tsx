import { formatNumber } from '@dfragon/lib/number-format'
import { Button, StatusChip } from '@dfragon/ui'
import { useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { type SkillMarks, SkillSprite, type SkillWindow, skillMarkOf } from '#entities/catalog'
import {
  ENHANCEMENT_LABELS,
  type SkillAdoptionSource,
  SkillUpgradeSections,
  SkillWindowColumns,
  SkillWindowGrid
} from '#widgets/skill-window'
import { CODE_COLORS, CODE_NAMES, COMPARISON_NAME, CodeMarker, type ViewMode } from './CodeMarker'
import { upgradesOf } from './skill-tree'
import './skill-code-board.css'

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

function LevelComparisonGrid({
  treeA,
  treeB,
  source
}: {
  treeA: SkillWindow
  treeB: SkillWindow
  source: SkillAdoptionSource
}): React.JSX.Element {
  const [cells, setCells] = useState<ReadonlyMap<number, Element>>(new Map())
  // 공용 스킬 창에는 레벨 표시를 바꾸는 옵션이 없어 시안에서만 해당 칸에 비교값을 넣는다.
  const collectCells = useCallback((grid: HTMLDivElement | null) => {
    if (grid) {
      const targets = new Map<number, Element>()
      for (const cell of grid.querySelectorAll<HTMLElement>('[data-skill-id]')) {
        targets.set(Number(cell.dataset.skillId), cell)
      }
      setCells(targets)
    }
  }, [])

  return (
    <div className="skill-diff-grid" ref={collectCells}>
      <SkillWindowGrid skillWindow={treeB} source={source} />
      {treeB.icons.map(({ skillId, level }) => {
        const before = treeA.icons.find((icon) => icon.skillId === skillId)?.level
        const cell = cells.get(skillId)
        if (!cell || before == null || level === null || before === level) {
          return null
        }

        const levelA = formatNumber(before)
        const levelB = formatNumber(level)

        return createPortal(
          <span
            role="group"
            aria-label={`${CODE_NAMES.a} ${levelA}레벨, ${CODE_NAMES.b} ${levelB}레벨`}
            className="skill-level-comparison num flex h-3 shrink-0 items-center gap-1 text-xs leading-none font-semibold whitespace-nowrap select-none sm:gap-2"
          >
            <span aria-hidden="true" className={CODE_COLORS.a}>
              {levelA}
            </span>
            <span aria-hidden="true" className={CODE_COLORS.b}>
              {levelB}
            </span>
          </span>,
          cell,
          skillId
        )
      })}
    </div>
  )
}

function UpgradeDiffSection({
  title,
  kind,
  treeA,
  treeB
}: {
  title: string
  kind: keyof SkillMarks
  treeA: SkillWindow
  treeB: SkillWindow
}): React.JSX.Element {
  const columns = [
    { side: 'a', tree: treeA, other: treeB, tone: `bg-danger-weak ${CODE_COLORS.a}` },
    { side: 'b', tree: treeB, other: treeA, tone: `bg-inset ${CODE_COLORS.b}` }
  ] as const

  return (
    <section aria-label={title}>
      <h2 className="section-title">{title}</h2>
      <div className="grid grid-cols-2 divide-x divide-line">
        {columns.map(({ side, tree, other, tone }) => (
          <div key={side}>
            <ul aria-label={CODE_NAMES[side]} className="m-0 list-none p-0">
              {tree.icons.map((skill) => {
                const picked = skill[kind]
                if (picked === null) {
                  return null
                }

                const changed = !other.icons.some(
                  (icon) => icon.skillId === skill.skillId && icon[kind] === picked
                )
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
                          src={skillMarkOf(tree.marks, kind, picked)}
                          alt=""
                          draggable={false}
                          className="size-4 shrink-0 [image-rendering:pixelated]"
                        />
                        <span>{choice}</span>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}

const UNAWAKENED_WARNING = '진 각성 전, 비교 불가'
const LEGACY_COMPARISON_WARNING = '구버전 코드, 비교 불가'
const LEGACY_INFO_WARNING = '구버전 코드, 정보 없음'

function SideUpgrades({
  compareFrom,
  legacy,
  unawakened,
  activeTree,
  source
}: {
  compareFrom: SkillWindow | null
  legacy: boolean
  unawakened: boolean
  activeTree: SkillWindow
  source: SkillAdoptionSource
}): React.JSX.Element {
  if (unawakened) {
    return (
      <>
        <UnavailableSection title="스킬 개화" message={UNAWAKENED_WARNING} />
        <UnavailableSection title="스킬 강화" message={UNAWAKENED_WARNING} />
      </>
    )
  }

  if (compareFrom && legacy) {
    return (
      <>
        <UnavailableSection title="스킬 개화" message={LEGACY_COMPARISON_WARNING} />
        <UnavailableSection title="스킬 강화" message={LEGACY_COMPARISON_WARNING} />
      </>
    )
  }

  if (compareFrom) {
    return (
      <>
        <UpgradeDiffSection
          title="스킬 개화"
          kind="evolution"
          treeA={compareFrom}
          treeB={activeTree}
        />
        <UpgradeDiffSection
          title="스킬 강화"
          kind="enhancement"
          treeA={compareFrom}
          treeB={activeTree}
        />
      </>
    )
  }

  if (legacy) {
    return (
      <>
        <UnavailableSection title="스킬 개화" message={LEGACY_INFO_WARNING} />
        <UnavailableSection title="스킬 강화" message={LEGACY_INFO_WARNING} />
      </>
    )
  }

  return <SkillUpgradeSections board={upgradesOf(activeTree)} source={source} />
}

type ViewerProps = {
  activeTree: SkillWindow
  compareFrom: SkillWindow | null
  viewMode: ViewMode
  legacy: boolean
  unawakened: boolean
}

export function SkillViewer({
  activeTree,
  compareFrom,
  viewMode,
  legacy,
  unawakened
}: ViewerProps): React.JSX.Element {
  const isCompare = compareFrom !== null
  const activeSide = viewMode === 'b' ? 'b' : 'a'
  const pngLabel = isCompare ? COMPARISON_NAME : CODE_NAMES[activeSide]
  const source = { stats: null, role: null, marks: activeTree.marks, now: 0, pointsOwnLevel: true }

  return (
    <SkillWindowColumns
      sideWidth="character"
      main={
        <>
          {isCompare ? (
            <LevelComparisonGrid treeA={compareFrom} treeB={activeTree} source={source} />
          ) : (
            <div>
              <SkillWindowGrid skillWindow={activeTree} source={source} />
            </div>
          )}
          <div className="mx-auto mt-3 flex max-w-[576px] flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-label={`${pngLabel} PNG 다운로드`}
            >
              {!isCompare && <CodeMarker side={activeSide} />}
              {isCompare ? '비교 PNG 다운로드' : 'PNG 다운로드'}
            </Button>
          </div>
        </>
      }
      side={
        <div className="h-full @min-[62rem]:border-l @min-[62rem]:border-line">
          <SideUpgrades
            compareFrom={compareFrom}
            legacy={legacy}
            unawakened={unawakened}
            activeTree={activeTree}
            source={source}
          />
        </div>
      }
    />
  )
}
