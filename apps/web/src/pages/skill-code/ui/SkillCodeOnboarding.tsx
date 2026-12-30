import { formatNumber } from '@dfragon/lib/number-format'
import { Button } from '@dfragon/ui'
import { useMemo, useState } from 'react'
import { useSkillWindowCatalog } from '#entities/catalog'
import { StateMessage } from '#shared/ui/StateMessage'
import { ONBOARDING_JOB_NAME, onboardingSampleOf } from '#pages/skill-code/model/onboarding-sample'
import type { ViewMode } from './code-sides'
import { SkillViewer } from './SkillViewer'
import { ViewSwitch } from './ViewSwitch'

export function SkillCodeOnboarding({ onDismiss }: { onDismiss: () => void }): React.JSX.Element {
  const [mode, setMode] = useState<ViewMode>('compare')
  const catalog = useSkillWindowCatalog(ONBOARDING_JOB_NAME)
  const sample = useMemo(() => {
    if (catalog.status !== 'success') {
      return null
    }

    return onboardingSampleOf(catalog.value)
  }, [catalog])

  if (catalog.status === 'error' || (catalog.status === 'success' && !sample)) {
    return (
      <div className="my-auto">
        <StateMessage kind="empty">스킬 트리 코드 없음</StateMessage>
      </div>
    )
  }

  const active = mode === 'a' ? (sample?.first ?? null) : (sample?.second ?? null)
  const before = sample && mode === 'compare' ? sample.first : null

  return (
    <section aria-label="스킬 비교 예시" className="flex min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge bg-inset font-medium text-signal">예시</span>
          <p className="m-0 text-sm text-fg-muted">
            캐릭터명이나 코드를 두 칸에 입력해 스킬 차이를 비교해 보세요.
          </p>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onDismiss}>
          다시 보지 않음
        </Button>
      </div>
      {catalog.status === 'loading' && (
        <div className="my-auto">
          <StateMessage kind="pending">예시 불러오는 중</StateMessage>
        </div>
      )}
      {sample && active && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="font-semibold text-fg">{active.jobName}</strong>
              <span className="badge bg-inset num text-fg-muted">{`Lv ${formatNumber(active.level)}`}</span>
            </div>
            <ViewSwitch canCompare value={mode} onChange={setMode} />
          </div>
          <SkillViewer
            key={mode}
            active={active}
            before={before}
            diff={before ? sample.diff : null}
            mode={mode}
            showDownload={false}
          />
        </>
      )}
    </section>
  )
}
