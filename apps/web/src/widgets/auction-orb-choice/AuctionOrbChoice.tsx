import { type ReactNode, useId } from 'react'
import { EnchantLines, type EnchantRole, enchantLabelsForDisplay } from '#entities/character'
import { AuctionCardPrice } from '#entities/item'
import { itemSlotName } from '#entities/ranking'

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

type Props = {
  orb: AuctionOrbItem
  selected: boolean
  onSelect: (id: number) => void
  count?: number | undefined
  pending?: boolean
}

export function AuctionOrbGrid({ children }: { children: readonly ReactNode[] }) {
  const columns = children.length % 4 === 0 ? 'min-[1040px]:grid-cols-4' : ''

  return (
    <section
      aria-label="경매 보주 목록"
      className={`section grid grid-cols-1 gap-2 px-4 sm:grid-cols-2 md:grid-cols-3 ${columns}`}
    >
      {children}
    </section>
  )
}

export function AuctionOrbChoice({ orb, selected, onSelect, count, pending }: Props) {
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
    <article className={`relative flex min-w-0 flex-col gap-2 rounded-control border p-3 ${tone}`}>
      <div className="flex items-center gap-2">
        {orb.icon ? (
          <img width={28} height={28} alt="" src={orb.icon} className="shrink-0" />
        ) : (
          <span aria-hidden="true" className="size-[28px] shrink-0 bg-inset" />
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
              추천 <strong className={`text-base ${countTone}`}>{count}</strong>명{pending && ' …'}
            </span>
          )}
        </div>
      </div>
    </article>
  )
}
