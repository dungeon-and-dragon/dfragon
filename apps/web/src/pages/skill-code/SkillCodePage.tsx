import { Button, StatusChip } from '@dfragon/ui'
import { formatNumber } from '@dfragon/lib/number-format'
import { useMemo, useState } from 'react'
import { skillTreeDiffOf, useSkillWindowCatalog } from '#entities/catalog'
import { StateMessage } from '#shared/ui/StateMessage'
import type { CodeInput } from './api/skill-code'
import { characterFilterOf } from './model/character-filter'
import {
  dismissSkillCodeOnboarding,
  useSkillCodeOnboardingDismissed
} from './model/onboarding-storage'
import { skillViewOf } from './model/skill-view'
import type { CodeSide, ViewMode } from './ui/code-sides'
import { CharacterLegend } from './ui/CharacterLegend'
import { CodeForm } from './ui/CodeForm'
import { SkillCodeOnboarding } from './ui/SkillCodeOnboarding'
import { ViewSwitch } from './ui/ViewSwitch'
import { SkillViewer } from './ui/SkillViewer'

type Viewer = {
  a: CodeInput
  b: CodeInput
  latest: CodeSide
  mode: ViewMode
}

const EMPTY: Viewer = {
  a: { status: 'draft', text: '' },
  b: { status: 'draft', text: '' },
  latest: 'a',
  mode: 'a'
}

function replaceInput(viewer: Viewer, side: CodeSide, next: CodeInput): Viewer {
  const opposite = side === 'a' ? 'b' : 'a'
  const other = viewer[opposite]
  if (next.status !== 'loaded') {
    return { ...viewer, [side]: next, mode: opposite }
  }

  if (other.status !== 'loaded') {
    return { ...viewer, [side]: next, latest: side, mode: side }
  }

  if (
    next.decoded.jobId !== other.decoded.jobId ||
    next.decoded.growtype !== other.decoded.growtype
  ) {
    const failure: CodeInput = {
      status: 'error',
      text: next.text,
      message: '직업 또는 전직 불일치'
    }

    return { ...viewer, [side]: failure, mode: opposite }
  }

  return { ...viewer, [side]: next, latest: side, mode: 'compare' }
}

export function SkillCodePage(): React.JSX.Element {
  const [viewer, setViewer] = useState(EMPTY)
  const [revision, setRevision] = useState(0)
  const onboardingDismissed = useSkillCodeOnboardingDismissed()
  const { a, b, latest } = viewer
  const loaded = [a, b].find((input) => input.status === 'loaded')
  const catalog = useSkillWindowCatalog(loaded ? { jobId: loaded.decoded.jobId } : null)
  const data = catalog.status === 'success' ? catalog.value : null
  const jobId = loaded?.decoded.jobId
  const growtype = loaded?.decoded.growtype
  const filter = useMemo(() => {
    if (jobId === undefined || growtype === undefined) {
      return undefined
    }

    return characterFilterOf({ jobId, growtype }, data)
  }, [jobId, growtype, data])
  const first = skillViewOf(a, data)
  const second = skillViewOf(b, data)
  const diff = first && second ? skillTreeDiffOf(first.tree, second.tree) : null
  const comparison = diff?.status === 'compared' && diff.levels !== null ? diff : null
  const mode = viewer.mode === 'compare' && !comparison ? latest : viewer.mode
  const active = mode === 'a' ? first : second
  const red = a.status === 'loaded' ? a.character : undefined
  const blue = b.status === 'loaded' ? b.character : undefined
  const before = mode === 'compare' ? first : null
  const loading =
    a.status === 'loading' || b.status === 'loading' || (loaded && catalog.status === 'loading')
  const legacy = [active, before].some(
    (view) => view && (view.tree.evolutions === null || view.tree.enhancements === null)
  )
  const showOnboarding =
    !onboardingDismissed &&
    !active &&
    !loading &&
    !loaded &&
    a.status !== 'error' &&
    b.status !== 'error'

  function changeInput(side: CodeSide, next: CodeInput): void {
    setViewer((state) => replaceInput(state, side, next))
  }

  function selectMode(value: ViewMode): void {
    setViewer((state) => ({ ...state, mode: value }))
  }

  function reset(): void {
    setRevision((value) => value + 1)
    setViewer(EMPTY)
  }

  return (
    <div className={`flex min-w-0 flex-col ${!active ? 'site-panel-fill' : ''}`}>
      <h1 className="sr-only">스킬 비교</h1>
      <div className="flex flex-col items-end gap-2 border-b border-line px-3 py-4 sm:flex-row sm:items-center sm:gap-4 sm:px-4">
        <div key={revision} className="grid w-full min-w-0 grid-cols-1 gap-4">
          <div className="relative min-w-0">
            <CodeForm
              side="a"
              input={a}
              characterFilter={b.status === 'loaded' ? filter : undefined}
              onChange={changeInput}
            />
            {active && (red || blue) && <CharacterLegend a={red} b={blue} />}
          </div>
          <CodeForm
            side="b"
            input={b}
            characterFilter={a.status === 'loaded' ? filter : undefined}
            onChange={changeInput}
          />
        </div>
        {(a.text || b.text) && (
          <Button type="button" variant="ghost" size="sm" onClick={reset}>
            초기화
          </Button>
        )}
      </div>
      {showOnboarding && <SkillCodeOnboarding onDismiss={dismissSkillCodeOnboarding} />}
      {!active && (loading || loaded) && (
        <div className="my-auto">
          {loading && <StateMessage kind="pending">코드 불러오는 중</StateMessage>}
          {!loading && loaded && (
            <StateMessage kind="error">스킬 창을 받지 못했습니다.</StateMessage>
          )}
        </div>
      )}
      {active && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="font-semibold text-fg">{active.jobName}</strong>
              <span className="badge bg-inset num text-fg-muted">{`Lv ${formatNumber(active.level)}`}</span>
              {active.warning && <StatusChip tone="warning">{active.warning}</StatusChip>}
              {legacy && <StatusChip tone="warning">구버전 코드</StatusChip>}
            </div>
            {first && second && (
              <ViewSwitch canCompare={comparison !== null} value={mode} onChange={selectMode} />
            )}
          </div>
          <SkillViewer
            key={mode}
            active={active}
            before={before}
            diff={before ? comparison : null}
            mode={mode}
          />
        </>
      )}
    </div>
  )
}
