import { formatNumber } from '@dfragon/lib/number-format'
import { Button } from '@dfragon/ui'
import { useRef, useState } from 'react'
import type { SkillTreeDiff, SkillWindowIcon } from '#entities/catalog'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { downloadSkillWindow, SkillWindowColumns, SkillWindowGrid } from '#widgets/skill-window'
import type { SkillView } from '#pages/skill-code/model/skill-view'
import { CODE_COLORS, CODE_NAMES, COMPARISON_NAME, type ViewMode } from './code-sides'
import { CodeMarker } from './CodeMarker'
import { Upgrades } from './Upgrades'

export function SkillViewer({
  active,
  before,
  mode,
  diff,
  showDownload = true
}: {
  active: SkillView
  before: SkillView | null
  mode: ViewMode
  diff: Extract<SkillTreeDiff, { status: 'compared' }> | null
  showDownload?: boolean
}): React.JSX.Element {
  const grid = useRef<HTMLDivElement>(null)
  const upgrades = useRef<HTMLDivElement>(null)
  const [downloadState, setDownloadState] = useState<'idle' | 'pending' | 'failed'>('idle')
  const pngLabel = mode === 'compare' ? COMPARISON_NAME : CODE_NAMES[mode]
  const source = { stats: null, role: null, marks: active.grid.marks, now: 0, pointsOwnLevel: true }
  const changes = new Map(diff?.levels?.map((change) => [change.skillId, change]))
  const changedUpgrades = new Set(
    [...(diff?.evolutions ?? []), ...(diff?.enhancements ?? [])].map(({ skillId }) => skillId)
  )
  const unavailable = new Set(diff?.unavailableSkillIds)

  function toneOf({ skillId }: SkillWindowIcon) {
    const levelA = before?.tree.skills.get(skillId)?.level
    const levelB = active.tree.skills.get(skillId)?.level
    if (levelA === 0 && levelB === 0) {
      return 'unlearned'
    }

    if (unavailable.has(skillId) || changedUpgrades.has(skillId)) {
      return 'normal'
    }

    if (levelA != null && levelA === levelB) {
      return 'muted'
    }

    return 'normal'
  }

  function levelOf(icon: SkillWindowIcon): React.ReactNode {
    if (unavailable.has(icon.skillId)) {
      return (
        <span
          role="img"
          aria-label="비교 불가"
          title="비교 불가"
          className="num h-3 shrink-0 text-xs leading-none font-semibold text-fg-muted select-none"
        >
          {MISSING_VALUE}
        </span>
      )
    }

    const change = changes.get(icon.skillId)
    if (!change) {
      return null
    }

    const levelA = formatNumber(change.before)
    const levelB = formatNumber(change.after)

    return (
      <span
        role="group"
        aria-label={`${CODE_NAMES.a} ${levelA}레벨, ${CODE_NAMES.b} ${levelB}레벨`}
        className="num flex h-3 shrink-0 items-center gap-1 text-xs leading-none font-semibold whitespace-nowrap select-none sm:gap-2 @max-[386px]:gap-[var(--skill-cell-gap)] @max-[386px]:[transform:scaleX(var(--skill-scale))]"
      >
        <span aria-hidden="true" className={CODE_COLORS.a}>
          {levelA}
        </span>
        <span aria-hidden="true" className={CODE_COLORS.b}>
          {levelB}
        </span>
      </span>
    )
  }

  async function download(): Promise<void> {
    const tree = grid.current?.querySelector<HTMLElement>('[role="group"]')
    if (!tree || downloadState === 'pending') {
      return
    }
    setDownloadState('pending')
    try {
      await downloadSkillWindow(tree, upgrades.current, 'visible')
      setDownloadState('idle')
    } catch {
      setDownloadState('failed')
    }
  }

  return (
    <SkillWindowColumns
      sideWidth="character"
      main={
        <>
          <div ref={grid}>
            <SkillWindowGrid
              skillWindow={active.grid}
              source={source}
              showMarks={false}
              renderLevel={levelOf}
              toneOf={before ? toneOf : undefined}
            />
          </div>
          {showDownload && (
            <div className="mx-auto mt-3 flex max-w-[576px] flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={downloadState === 'pending'}
                disabled={downloadState === 'pending'}
                onClick={download}
                aria-label={`${pngLabel} PNG 다운로드`}
              >
                {mode !== 'compare' && <CodeMarker side={mode} />}
                {before ? '비교 PNG 다운로드' : 'PNG 다운로드'}
              </Button>
              {downloadState === 'failed' && (
                <span role="status" className="text-xs text-fg-danger">
                  스킬 트리 이미지를 저장하지 못했습니다.
                </span>
              )}
            </div>
          )}
        </>
      }
      side={
        <div ref={upgrades} className="h-full @min-[62rem]:border-l @min-[62rem]:border-line">
          <Upgrades
            kind="evolution"
            active={active}
            before={before}
            changes={diff?.evolutions ?? null}
            source={source}
          />
          <Upgrades
            kind="enhancement"
            active={active}
            before={before}
            changes={diff?.enhancements ?? null}
            source={source}
          />
        </div>
      }
    />
  )
}
