import { ArrowRightIcon, Button, RefreshIcon, StatusChip, WarningIcon } from '@dfragon/ui'
import { Link } from '@tanstack/react-router'
import type { RecapSeason } from '#entities/adventure-guild'
import { RecapBackdrop } from './RecapBackdrop'

const SEASON_NAMES = { 10: '중천', 11: '천해천' } as const

function SeasonProgressRow({
  season: {
    id,
    complete,
    backfill: { done, total }
  },
  failed
}: {
  season: RecapSeason
  failed: boolean
}): React.JSX.Element {
  const incompleteTone = failed ? 'danger' : 'signal'
  const tone = complete ? 'success' : incompleteTone
  const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : null
  const barColor = { success: 'bg-fg-success', danger: 'bg-fg-danger', signal: 'bg-signal' }[tone]
  const label = { success: '완료', danger: '미완료', signal: '받는 중' }[tone]

  return (
    <div className="flex flex-col gap-2 border-t border-line py-3 first:border-t-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-semibold text-on-image">{SEASON_NAMES[id]}</span>
          <span className="text-xs text-fg-muted tabular-nums">시즌 {id}</span>
        </div>
        <StatusChip tone={tone} busy={!complete && !failed}>
          {label}
        </StatusChip>
      </div>
      {percent !== null && (
        <>
          <div className="h-1 w-full overflow-hidden rounded-badge bg-control">
            <div
              className={`h-full transition-all duration-state ${barColor}`}
              style={{ width: `${percent}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span className="num">
              {done} / {total}
            </span>
            <span className="num">{percent}%</span>
          </div>
        </>
      )}
      {percent === null && !complete && !failed && (
        <div className="text-xs text-fg-muted">수집 준비 중</div>
      )}
    </div>
  )
}

export function RecapProgressScreen({
  adventureName,
  characterCount,
  seasons,
  status,
  onRetry
}: {
  adventureName: string
  characterCount?: number
  seasons?: RecapSeason[]
  status: 'loading' | 'progress' | 'empty' | 'failed'
  onRetry: () => void
}): React.JSX.Element {
  const failed = status === 'failed'
  const empty = status === 'empty'

  return (
    <>
      <RecapBackdrop />
      <div className="relative z-10 flex flex-col justify-between gap-6 px-6 py-8">
        <header className="flex flex-col gap-2 pt-2">
          <p className="m-0 text-xs font-medium text-fg-muted">모험단</p>
          <div className="flex items-baseline justify-between gap-2">
            <h1 className="m-0 min-w-0 text-xl font-bold tracking-heading text-on-image">
              {adventureName}
            </h1>
            {characterCount !== undefined && (
              <span className="shrink-0 text-xs text-fg-muted tabular-nums">
                캐릭터 {characterCount}명
              </span>
            )}
          </div>
        </header>

        <section
          aria-label="시즌 수집 진행률"
          className={`flex flex-col rounded-panel border px-4 py-2 ${
            failed ? 'gap-4 border-line-danger py-4' : 'border-line-strong'
          }`}
          style={{ background: 'color-mix(in srgb, var(--color-canvas) 82%, transparent)' }}
        >
          {failed && (
            <div
              role="alert"
              className="flex items-center gap-2 text-sm font-semibold text-fg-danger"
            >
              <WarningIcon className="size-icon-sm shrink-0" />
              기록 수집 실패
            </div>
          )}
          {empty && <p className="m-0 py-2">등록된 모험단 캐릭터 없음</p>}
          {status === 'loading' && (
            <p role="status" className="m-0 py-2">
              기록 확인 중
            </p>
          )}
          {!empty && (
            <div className="flex flex-col">
              {seasons?.map((season) => (
                <SeasonProgressRow key={season.id} season={season} failed={failed} />
              ))}
            </div>
          )}
        </section>

        <div className="flex flex-col gap-2 pb-2">
          {failed && (
            <Button type="button" variant="primary" size="lg" onClick={onRetry}>
              <RefreshIcon className="size-icon-sm" />
              다시 시도
            </Button>
          )}
          {empty && (
            <Link to="/recap" className="btn btn-primary btn-lg no-underline">
              모험단 다시 입력
            </Link>
          )}
          <Button
            type="button"
            variant={failed || empty ? 'secondary' : 'primary'}
            size={failed || empty ? 'md' : 'lg'}
            disabled
          >
            시작
            <ArrowRightIcon className="size-icon-sm" />
          </Button>
        </div>
      </div>
    </>
  )
}
