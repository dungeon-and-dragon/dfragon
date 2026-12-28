import { ChevronDownIcon, Popover } from '@dfragon/ui'
import { type FocusEvent, useState } from 'react'
import {
  OATH_UPGRADE_CHOICE_LABELS,
  type OathUpgradeChoice,
  type OathView,
  formatStatValue
} from '#entities/character'

type OathUpgrade = NonNullable<OathView['upgrade']>

const CHOICE_COLORS: Record<OathUpgradeChoice, string> = {
  finalDamage: 'text-game-decrease',
  cooldown: 'text-chart-label-3',
  oathPoint: 'text-rarity-unique',
  speed: 'text-chart-label-1',
  range: 'text-rarity-epic',
  defense: 'text-rarity-rare'
}

const DAMAGE_EFFECTS = ['최종 데미지 증가', '스킬 쿨타임 감소', '특수 오브젝트 데미지']
const SPEED_EFFECTS = ['공격속도', '캐스트속도', '이동속도']
const SUPPORT_EFFECTS = ['모험가 명성', '버프력']
const ORDERED_EFFECTS = new Set([...DAMAGE_EFFECTS, ...SPEED_EFFECTS, ...SUPPORT_EFFECTS])

function formatEffectValue(value: number | string): string {
  const formatted = formatStatValue(value)

  if (typeof value === 'number' && value > 0) {
    return `+${formatted}`
  }

  return formatted
}

function OathEffectTotals({ status }: { status: OathUpgrade['status'] }): React.JSX.Element {
  const values = new Map<string, number | string>()

  for (const { key, value } of status) {
    if (key !== null && key !== '' && value !== null && value !== '') {
      values.set(key, value)
    }
  }

  if (values.size === 0) {
    return <p className="m-0 pt-2 text-fg-muted">적용 중인 효과가 없습니다.</p>
  }

  const otherEffects = [...values.keys()].filter((key) => !ORDERED_EFFECTS.has(key))
  const groups = [[...DAMAGE_EFFECTS, ...otherEffects], SPEED_EFFECTS, SUPPORT_EFFECTS]

  return (
    <dl className="m-0 pt-2">
      {groups.map((keys) => {
        const rows = keys.flatMap((key) => {
          const value = values.get(key)

          if (value === undefined) {
            return []
          }

          return [{ key, value }]
        })

        return rows.map(({ key, value }, index) => (
          <div
            key={key}
            className={`flex min-h-[27px] items-center justify-between gap-2 ${index === 0 ? 'not-first:mt-1 not-first:border-t not-first:border-line not-first:pt-1' : ''}`}
          >
            <dt className="text-fg-muted">{key}</dt>
            <dd className="m-0 text-right font-semibold">{formatEffectValue(value)}</dd>
          </div>
        ))
      })}
    </dl>
  )
}

export function OathEffects({ upgrade }: { upgrade: OathUpgrade }): React.JSX.Element {
  const { title, steps, status } = upgrade
  const [open, setOpen] = useState(false)
  const counts = new Map<OathUpgradeChoice, number>()
  let selectedSteps = 0

  for (const { choice } of steps) {
    if (choice !== null) {
      counts.set(choice, (counts.get(choice) ?? 0) + 1)
      selectedSteps += 1
    }
  }

  const label = title ?? '묵언의 진의'
  const progress = `${selectedSteps} / ${steps.length}단계`
  const stepDescription = steps
    .map(
      ({ name, choice }) =>
        `${name}: ${choice !== null ? OATH_UPGRADE_CHOICE_LABELS[choice] : '미선택'}`
    )
    .join(', ')

  function handleFocus(event: FocusEvent<HTMLElement>): void {
    if (event.currentTarget.matches(':focus-visible')) {
      setOpen(true)
    }
  }

  function handleBlur(): void {
    setOpen(false)
  }

  return (
    <section aria-label={label} className="w-[480px] shrink-0 max-md:w-full">
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger
          aria-label={`${label} ${progress}`}
          aria-description={stepDescription}
          openOnHover
          delay={0}
          onFocus={handleFocus}
          onBlur={handleBlur}
          className="group block w-full cursor-pointer rounded-control border border-line-strong bg-canvas p-0 text-left text-fg outline-offset-2 hover:bg-surface focus-visible:outline-2 focus-visible:outline-signal data-[popup-open]:bg-surface"
        >
          <span className="flex h-[46px] items-center justify-between gap-2 border-b border-line px-4 text-sm font-semibold">
            {label}
            <span className="flex shrink-0 items-center gap-1">
              <strong className="text-[15px] text-signal tabular-nums">{selectedSteps}</strong>{' '}
              <span className="text-xs font-medium text-fg-muted">/ {steps.length}단계</span>
              <ChevronDownIcon
                aria-hidden="true"
                className="size-icon-sm text-fg-subtle transition-transform group-data-[popup-open]:rotate-180"
              />
            </span>
          </span>
          <span
            aria-hidden="true"
            className="grid grid-cols-[repeat(4,minmax(0,1fr))_6px_repeat(5,minmax(0,1fr))] gap-1 px-4 pt-4 pb-3"
          >
            {steps.map(({ name, choice }, index) => (
              <span
                key={name}
                data-oath-step={index + 1}
                data-choice={choice ?? undefined}
                className={`h-[7px] rounded-[2px] ${index === 4 ? 'col-start-6' : ''} ${choice !== null ? `bg-current ${CHOICE_COLORS[choice]}` : 'bg-control'}`}
              />
            ))}
          </span>
          <span className="flex flex-wrap gap-x-4 gap-y-1 px-4 pb-4 text-xs text-fg-muted max-sm:gap-x-3">
            {counts.size > 0
              ? [...counts].map(([choice, count]) => (
                  <span key={choice} className="flex items-center gap-1">
                    <span
                      aria-hidden="true"
                      className={`size-[7px] rounded-[2px] bg-current ${CHOICE_COLORS[choice]}`}
                    />
                    {OATH_UPGRADE_CHOICE_LABELS[choice]}{' '}
                    <strong
                      className={`text-[13px] font-semibold tabular-nums ${CHOICE_COLORS[choice]}`}
                    >
                      {count}
                    </strong>
                  </span>
                ))
              : '선택한 진의가 없습니다.'}
          </span>
        </Popover.Trigger>
        <Popover.Popup
          initialFocus={false}
          finalFocus={false}
          sideOffset={9}
          render={
            <div className="relative w-[min(var(--anchor-width),var(--available-width))] rounded-control before:absolute before:left-1/2 before:size-[10px] before:-translate-x-1/2 before:rotate-45 before:border-line-strong before:bg-canvas data-[side=bottom]:before:-top-[6px] data-[side=bottom]:before:border-t data-[side=bottom]:before:border-l data-[side=top]:before:-bottom-[6px] data-[side=top]:before:border-r data-[side=top]:before:border-b" />
          }
        >
          <div className="max-h-[calc(var(--available-height)-2px)] overflow-y-auto px-4 pb-3 text-[13px] leading-relaxed tabular-nums max-sm:[&_*]:font-normal">
            <div className="flex h-[43px] items-center justify-between gap-2 border-b border-line">
              <Popover.Title render={<h2 className="text-[13px]" />}>현재 적용 효과</Popover.Title>
              {selectedSteps > 0 && <span className="text-xs text-fg-muted">{progress}</span>}
            </div>
            <OathEffectTotals status={status} />
          </div>
        </Popover.Popup>
      </Popover.Root>
    </section>
  )
}
