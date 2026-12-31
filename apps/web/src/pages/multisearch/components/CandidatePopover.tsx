import { formatNumber, numberFormatter } from '@dfragon/lib/number-format'
import { CheckIcon, MotionChevron, Popover } from '@dfragon/ui'
import { type KeyboardEvent, useRef, useState } from 'react'
import { type CandidatePicker, type CharacterChoice } from '#features/capture-search'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { Portrait, characterImageUrl } from '#entities/character'

const integer = numberFormatter()

const TILE_STEPS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowUp: -1,
  ArrowRight: 1,
  ArrowDown: 1
}

function moveTileFocus(event: KeyboardEvent<HTMLDivElement>): void {
  const step = TILE_STEPS[event.key]
  const tiles = [...event.currentTarget.querySelectorAll('button')]
  const index = tiles.findIndex((tile) => tile === event.target)
  if (step === undefined || index < 0) {
    return
  }
  event.preventDefault()
  tiles[(index + step + tiles.length) % tiles.length].focus()
}

export function CandidatePopover({
  slot,
  picker,
  onPick
}: {
  slot: number
  picker: CandidatePicker
  onPick: (serverId: string) => void
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const shownRef = useRef<HTMLButtonElement>(null)
  const count = picker.choices.length
  const handleOpenChange = (next: boolean): void => setOpen(next)
  const handlePick = (serverId: string): void => {
    setOpen(false)
    onPick(serverId)
  }

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger
        aria-label={`${formatNumber(slot)}번 후보 고르기, 후보 ${formatNumber(count)}`}
        className="badge badge-sm cursor-pointer gap-1 border border-current font-semibold text-signal transition-colors hover:bg-inset data-popup-open:bg-inset focus-ring"
      >
        {`후보 ${formatNumber(count)}`}
        <MotionChevron variant="flip" className="size-icon-sm" />
      </Popover.Trigger>
      <Popover.Popup
        side="bottom"
        align="start"
        sideOffset={6}
        aria-label={`${formatNumber(slot)}번 후보 고르기`}
        initialFocus={shownRef}
      >
        <div
          role="group"
          aria-label={`${formatNumber(slot)}번 같은 이름 후보`}
          onKeyDown={moveTileFocus}
          className="box-border flex w-max max-w-[calc(var(--available-width)-2px)] gap-2 p-2 max-sm:max-h-[calc(var(--available-height)-2px)] max-sm:flex-wrap max-sm:justify-center max-sm:overflow-y-auto sm:overflow-x-auto"
        >
          {picker.choices.map((choice) => {
            const shown = choice.serverId === picker.shownServerId

            return (
              <CandidateTile
                key={choice.serverId}
                ref={shown ? shownRef : undefined}
                choice={choice}
                shown={shown}
                onPick={handlePick}
              />
            )
          })}
        </div>
      </Popover.Popup>
    </Popover.Root>
  )
}

function CandidateTile({
  ref,
  choice,
  shown,
  onPick
}: {
  ref?: React.Ref<HTMLButtonElement>
  choice: CharacterChoice
  shown: boolean
  onPick: (serverId: string) => void
}): React.JSX.Element {
  const server = choice.serverName ?? choice.serverId
  const fame = choice.fame !== null ? integer.format(choice.fame) : MISSING_VALUE
  const adventure = choice.adventureName !== null ? `, 모험단 ${choice.adventureName}` : ''
  const state = shown ? ', 지금 행에 보이는 후보' : ''
  const handleClick = (): void => onPick(choice.serverId)

  return (
    <button
      ref={ref}
      type="button"
      aria-label={`${server}, 명성 ${fame}${adventure}${state}`}
      aria-pressed={shown}
      onClick={handleClick}
      className={`relative flex w-[104px] shrink-0 cursor-pointer flex-col rounded-control border text-left text-fg transition-colors ${shown ? 'border-signal shadow-selected' : 'border-transparent hover:border-line-input'} focus-ring`}
    >
      <span className="portrait aspect-square w-full">
        <Portrait src={characterImageUrl(choice)} jobName={choice.jobName} />
      </span>
      {shown && (
        <span className="absolute top-[2px] right-[2px] flex size-4 items-center justify-center rounded-badge bg-signal text-on-signal">
          <CheckIcon className="size-icon-sm" />
        </span>
      )}
      <span aria-hidden="true" className="truncate px-1 pt-1 text-2xs text-fg-muted">
        {server}
      </span>
      <span
        aria-hidden="true"
        className={`px-1 pb-1 num text-xs font-semibold ${choice.fame !== null ? 'text-game-fame' : 'text-fg-subtle'}`}
      >
        {fame}
      </span>
    </button>
  )
}
