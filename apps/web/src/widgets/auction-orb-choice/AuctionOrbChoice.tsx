import { formatNumber } from '@dfragon/lib/number-format'
import { cardOptionRows } from '@dfragon/lib/enchant-options'
import { ItemDetailCard, Tooltip } from '@dfragon/ui'
import { type ComponentProps, type ReactNode, useId } from 'react'
import {
  EnchantLines,
  type EnchantRole,
  enchantLabelsForDisplay,
  ItemIcon
} from '#entities/character'
import { AuctionCardPrice } from '#entities/item'
import { itemSlotName } from '#entities/ranking'
import './auction-orb-choice.css'

export type AuctionOrbItem = {
  id: number
  name: string
  icon: string | null
  slot: string
  role: EnchantRole
  effect: {
    display: readonly { name: string; value: string | number }[]
    skillLevel: number | null
  } | null
  unitPrice: number | null
}

type ChoiceProps = {
  orb: AuctionOrbItem
  selected: boolean
  onSelect: (id: number) => void
}

type CardProps = ChoiceProps & {
  variant?: 'card'
  count?: number | undefined
  pending?: boolean
}

type Props = CardProps | (ChoiceProps & { variant: 'row' })

export function AuctionOrbGrid({ children }: { children: readonly ReactNode[] }) {
  const columns = children.length % 4 === 0 ? 'md:grid-cols-4' : 'md:grid-cols-3'

  return (
    <section
      aria-label="경매 보주 목록"
      className={`section grid grid-cols-1 gap-2 px-4 ${columns}`}
    >
      {children}
    </section>
  )
}

function AuctionOrbCard({ orb, selected, onSelect, count, pending }: CardProps) {
  const description = useId()
  const tone = selected
    ? 'border-signal bg-surface ring-1 ring-inset ring-signal'
    : 'border-line hover:bg-surface'
  const role = orb.role === 'buffer' ? '버퍼' : '딜러'
  const labels = orb.effect
    ? enchantLabelsForDisplay(orb.effect.display, orb.effect.skillLevel, orb.role)
    : null
  const countTone = count ? 'text-fg-success' : 'text-fg-muted'

  function select() {
    onSelect(orb.id)
  }

  return (
    <article
      className={`relative flex min-w-0 flex-col gap-2 rounded-control border p-3 transition-colors ${tone}`}
    >
      <div className="flex items-center gap-2">
        {orb.icon ? (
          <img width={28} height={28} alt="" src={orb.icon} className="shrink-0 rounded-icon" />
        ) : (
          <span aria-hidden="true" className="size-game-icon shrink-0 rounded-icon bg-inset" />
        )}
        <div className="min-w-0">
          <h2 className="m-0 text-sm font-semibold">
            <button
              type="button"
              aria-pressed={selected}
              aria-describedby={description}
              onClick={select}
              className="cursor-pointer text-left break-keep after:absolute after:inset-0 focus-ring"
            >
              {orb.name}
            </button>
          </h2>
          <div className="text-xs text-fg-muted">
            {itemSlotName(orb.slot)} / {role}
          </div>
        </div>
      </div>
      <div id={description} className="flex grow flex-col justify-between gap-2">
        <div className="break-keep">
          {labels ? (
            <EnchantLines options={labels} />
          ) : (
            <span className="text-xs text-fg-warning">카드 정보 미확인</span>
          )}
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          <AuctionCardPrice unitPrice={orb.unitPrice} />
          {labels && count !== undefined && (
            <span className="whitespace-nowrap text-xs text-fg-muted">
              추천 <strong className={`text-base ${countTone}`}>{formatNumber(count)}</strong>명
              {pending && ' …'}
            </span>
          )}
        </div>
      </div>
    </article>
  )
}

function OrbIcon({ orb }: { orb: AuctionOrbItem }) {
  return <ItemIcon itemId={null} src={orb.icon} rarity={null} size="sm" />
}

function OrbTooltipCard({ orb }: { orb: AuctionOrbItem }) {
  const item = {
    name: orb.name,
    rarity: null,
    availableLevel: null,
    typeDetail: null,
    fame: null,
    status: [],
    explain: null,
    flavorText: null
  }

  const effect = orb.effect
  const status =
    effect?.display.map(({ name, value }) => {
      const text = String(value)

      return { name, value: text }
    }) ?? []
  const skillLevel = effect?.skillLevel
  const levelText = skillLevel != null ? String(skillLevel) : null
  const reinforceSkill = levelText !== null ? [{ skills: [{ value: levelText }] }] : []
  const rows = cardOptionRows({ enchants: [{ status, reinforceSkill }] }, orb.role)
  const slot = itemSlotName(orb.slot)

  return <ItemDetailCard item={item} card={{ slots: [slot], rows }} />
}

const preventTouchTooltip: NonNullable<ComponentProps<typeof Tooltip.Root>['onOpenChange']> = (
  open,
  details
) => {
  if (open && details.reason === 'imperative-action') {
    details.cancel()
  }
}

function AuctionOrbRow({ orb, selected, onSelect }: ChoiceProps) {
  const role = orb.role === 'buffer' ? '버퍼' : '딜러'

  function select() {
    onSelect(orb.id)
  }

  return (
    <Tooltip.Root onOpenChange={preventTouchTooltip}>
      <Tooltip.Trigger
        delay={0}
        closeDelay={0}
        render={
          <button
            type="button"
            aria-pressed={selected}
            className="auction-orbs-choice focus-ring"
            onClick={select}
          >
            <OrbIcon orb={orb} />
            <span className="grid min-w-0 gap-1">
              <span className="truncate text-sm font-semibold">{orb.name}</span>
              <span className="text-xs text-fg-muted">
                {itemSlotName(orb.slot)}, {role}
              </span>
            </span>
          </button>
        }
      />
      <Tooltip.Popup side="right" align="start" sideOffset={8}>
        <div className="tooltip-item">
          <OrbTooltipCard orb={orb} />
        </div>
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}

export function AuctionOrbChoice(props: Props) {
  if (props.variant === 'row') {
    return <AuctionOrbRow {...props} />
  }

  return <AuctionOrbCard {...props} />
}
