import {
  ArrowRightIcon,
  Button,
  RefreshIcon,
  StatusChip,
  TextField,
  TextFieldInput,
  WarningIcon
} from '@dfragon/ui'
import { type ChangeEvent, type FormEvent, useState } from 'react'
import { RecapFrame, type RecapFrameHeight } from './RecapFrame'
import {
  type AdventureRecapFixture,
  RECAP_ASSETS,
  type RecapSeasonStatusFixture,
  SEASON_LABELS
} from './recap2761.fixture'

function InaeBackdrop(): React.JSX.Element {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <img
        src={RECAP_ASSETS.entryInae}
        alt=""
        className="h-full w-full object-cover object-center"
        style={{ imageRendering: 'pixelated' }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, color-mix(in srgb, var(--color-canvas) 92%, transparent) 0%, color-mix(in srgb, var(--color-canvas) 82%, transparent) 22%, color-mix(in srgb, var(--color-canvas) 26%, transparent) 40%, color-mix(in srgb, var(--color-canvas) 28%, transparent) 62%, color-mix(in srgb, var(--color-canvas) 82%, transparent) 78%, var(--color-canvas) 100%)'
        }}
      />
    </div>
  )
}

function progressPercent({ done, total }: RecapSeasonStatusFixture['backfill']): number {
  if (total <= 0) {
    return 0
  }

  return Math.min(100, Math.round((done / total) * 100))
}

function seasonBarClass(season: RecapSeasonStatusFixture, failed: boolean): string {
  if (failed && !season.complete) {
    return 'h-full bg-fg-danger transition-all duration-state'
  }

  if (season.complete) {
    return 'h-full bg-fg-success transition-all duration-state'
  }

  return 'h-full bg-signal transition-all duration-state'
}

function SeasonStatusChip({
  season,
  failed
}: {
  season: RecapSeasonStatusFixture
  failed: boolean
}): React.JSX.Element {
  if (season.complete) {
    return <StatusChip tone="success">완료</StatusChip>
  }

  if (failed) {
    return <StatusChip tone="danger">미완료</StatusChip>
  }

  return (
    <StatusChip tone="signal" busy>
      받는 중
    </StatusChip>
  )
}

function SeasonProgressRow({
  season,
  failed
}: {
  season: RecapSeasonStatusFixture
  failed: boolean
}): React.JSX.Element {
  const percent = progressPercent(season.backfill)
  const seasonName = SEASON_LABELS[season.id] ?? `시즌 ${season.id}`

  return (
    <div className="flex flex-col gap-2 border-t border-line py-3 first:border-t-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-semibold text-on-image">{seasonName}</span>
          <span className="text-xs text-fg-muted tabular-nums">시즌 {season.id}</span>
        </div>
        <SeasonStatusChip season={season} failed={failed} />
      </div>
      <div className="h-1 w-full overflow-hidden rounded-badge bg-control">
        <div className={seasonBarClass(season, failed)} style={{ width: `${percent}%` }} />
      </div>
      <div className="flex items-center justify-between text-xs text-fg-muted">
        <span className="num">
          {season.backfill.done} / {season.backfill.total}
        </span>
        <span className="num">{percent}%</span>
      </div>
    </div>
  )
}

export function RecapEntryScreen({
  initialName = '모험단1',
  heightMode = 'viewport'
}: {
  initialName?: string
  heightMode?: RecapFrameHeight
}): React.JSX.Element {
  const [name, setName] = useState(initialName)

  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    setName(event.target.value)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
  }

  return (
    <RecapFrame heightMode={heightMode}>
      <InaeBackdrop />
      <main className="relative z-10 box-border flex h-full flex-col justify-between px-6 py-8">
        <header className="flex flex-col gap-2 pt-6">
          <p className="m-0 text-xs font-medium text-fg-muted tabular-nums">시즌 10, 시즌 11</p>
          <h1 className="m-0 text-display font-bold tracking-display text-on-image">
            중천, 천해천
          </h1>
          <p className="m-0 text-base font-medium text-fg-muted">모험단 시즌 기록</p>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3 pb-2">
          <TextField size="lg">
            <TextFieldInput
              aria-label="모험단 이름"
              placeholder="모험단 이름"
              autoComplete="off"
              spellCheck={false}
              value={name}
              onChange={handleChange}
            />
          </TextField>
          <div className="flex flex-col [&>.btn]:w-full">
            <Button type="submit" variant="primary" size="lg" disabled={name.trim() === ''}>
              시작
              <ArrowRightIcon className="size-icon-sm" />
            </Button>
          </div>
        </form>
      </main>
    </RecapFrame>
  )
}

export function RecapProgressScreen({
  recap,
  heightMode = 'viewport'
}: {
  recap: AdventureRecapFixture
  heightMode?: RecapFrameHeight
}): React.JSX.Element {
  const allComplete = recap.seasons.every((season) => season.complete)

  return (
    <RecapFrame heightMode={heightMode}>
      <InaeBackdrop />
      <main className="relative z-10 box-border flex h-full flex-col justify-between px-6 py-8">
        <header className="flex flex-col gap-2 pt-2">
          <p className="m-0 text-xs font-medium text-fg-muted">모험단</p>
          <div className="flex items-baseline justify-between gap-2">
            <h1 className="m-0 text-xl font-bold tracking-heading text-on-image">
              {recap.adventureName}
            </h1>
            <span className="text-xs text-fg-muted tabular-nums">
              캐릭터 {recap.characterCount}명
            </span>
          </div>
        </header>

        <section
          aria-label="시즌 수집 진행률"
          className="box-border flex flex-col rounded-panel border border-line-strong px-4 py-2"
          style={{
            background: 'color-mix(in srgb, var(--color-canvas) 82%, transparent)'
          }}
        >
          <div className="flex flex-col">
            {recap.seasons.map((season) => (
              <SeasonProgressRow key={season.id} season={season} failed={false} />
            ))}
          </div>
        </section>

        <div className="flex flex-col pb-2 [&>.btn]:w-full">
          <Button type="button" variant="primary" size="lg" disabled={!allComplete}>
            시작
            <ArrowRightIcon className="size-icon-sm" />
          </Button>
        </div>
      </main>
    </RecapFrame>
  )
}

export function RecapFailureScreen({
  recap,
  heightMode = 'viewport'
}: {
  recap: AdventureRecapFixture
  heightMode?: RecapFrameHeight
}): React.JSX.Element {
  return (
    <RecapFrame heightMode={heightMode}>
      <InaeBackdrop />
      <main className="relative z-10 box-border flex h-full flex-col justify-between px-6 py-8">
        <header className="flex flex-col gap-2 pt-2">
          <p className="m-0 text-xs font-medium text-fg-muted">모험단</p>
          <h1 className="m-0 text-xl font-bold tracking-heading text-on-image">
            {recap.adventureName}
          </h1>
        </header>

        <section
          aria-label="수집 실패 상태"
          className="box-border flex flex-col gap-4 rounded-panel border border-line-danger p-4"
          style={{
            background: 'color-mix(in srgb, var(--color-canvas) 86%, transparent)'
          }}
        >
          <div
            role="alert"
            className="flex items-center gap-2 text-sm font-semibold text-fg-danger"
          >
            <WarningIcon className="size-icon-sm shrink-0" />
            <span>기록 수집 실패</span>
          </div>
          <div className="flex flex-col">
            {recap.seasons.map((season) => (
              <SeasonProgressRow key={season.id} season={season} failed />
            ))}
          </div>
        </section>

        <div className="flex flex-col gap-2 pb-2 [&>.btn]:w-full">
          <Button type="button" variant="primary" size="lg">
            <RefreshIcon className="size-icon-sm" />
            다시 시도
          </Button>
          <Button type="button" variant="secondary" size="md" disabled>
            시작
            <ArrowRightIcon className="size-icon-sm" />
          </Button>
        </div>
      </main>
    </RecapFrame>
  )
}
