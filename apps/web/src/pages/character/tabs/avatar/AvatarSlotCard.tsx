import { formatNumber } from '@dfragon/lib/number-format'
import { ItemIcon, ItemName, toItemView } from '#entities/character'
import { goldText } from '#shared/lib/gold-text'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import type { AvatarLook, AvatarSlotId, EquippedAvatar } from './useAvatarLooks'

const CARD =
  'box-border min-h-[84px] min-w-0 overflow-hidden rounded-control bg-canvas px-4 py-3 wrap-anywhere max-[851px]:p-[10px] max-[851px]:text-xs'

type SlotProps = Readonly<{ slot: AvatarSlotId; label: string }>
type Price = number | null | 'error' | undefined

function AvatarPrice({ price }: { price: Price }): React.JSX.Element {
  if (typeof price === 'number') {
    return <span className="num text-xs text-fg-warning">{goldText(price)} 골드</span>
  }

  switch (price) {
    case null:
      return <span className="text-xs text-fg-subtle">매물 없음</span>
    case 'error':
      return <span className="text-xs text-fg-subtle">조회 실패</span>
    case undefined:
      return <span className="text-xs text-fg-subtle">조회 중</span>
  }
}

export function AvatarLookCard({
  slot,
  label,
  look,
  price
}: SlotProps & { look: AvatarLook; price: Price }): React.JSX.Element {
  return (
    <li className={`${CARD} avatar-slot-card`} data-empty={look === null}>
      <div className="avatar-slot-summary flex min-h-[60px] items-center gap-3 max-[851px]:gap-[6px] max-sm:items-start">
        {look ? (
          <ItemIcon itemId={look.itemId} rarity={null} />
        ) : (
          <span className="avatar-slot-icon" data-slot={slot} aria-hidden="true" />
        )}
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-fg-subtle">{label}</span>
          {look ? (
            <>
              <b className="font-semibold">{look.itemName ?? MISSING_VALUE}</b>
              <AvatarPrice price={look.status === 'error' ? 'error' : price} />
            </>
          ) : (
            <span className="text-fg-subtle">—</span>
          )}
        </div>
      </div>
    </li>
  )
}

function EquippedEmblems({
  emblems
}: {
  emblems: EquippedAvatar['emblems']
}): React.JSX.Element | null {
  const named = emblems.filter((emblem) => emblem.itemName != null)
  if (named.length === 0) {
    return null
  }

  const groups = Map.groupBy(named, (emblem) => emblem.itemId ?? emblem.itemName)

  return (
    <div className="flex flex-col gap-1">
      {Array.from(groups, ([id, group]) => {
        const { itemName, rarity } = toItemView(group[0])
        const name =
          group.length > 1 ? `${itemName}\u00a0×\u00a0${formatNumber(group.length)}` : itemName

        return <ItemName key={id} name={name} rarity={rarity} weight="normal" />
      })}
    </div>
  )
}

export function AvatarOptionsCard({
  slot,
  label,
  equipped
}: SlotProps & { equipped: EquippedAvatar | undefined }): React.JSX.Element {
  if (equipped === undefined) {
    return <AvatarLookCard slot={slot} label={label} look={null} price={undefined} />
  }

  const item = toItemView(equipped)

  return (
    <li
      className={`${CARD} flex flex-col gap-1 text-[13px] max-sm:px-[7px] max-sm:tracking-[-0.02em]`}
    >
      <div className="flex items-center gap-2">
        <ItemIcon itemId={item.itemId} rarity={item.rarity} />
        <div className="flex min-w-0 flex-col">
          <span className="text-xs text-fg-subtle">{label}</span>
          <ItemName name={item.itemName} rarity={item.rarity} />
        </div>
      </div>
      {equipped.optionAbility && <span>{equipped.optionAbility}</span>}
      <EquippedEmblems emblems={equipped.emblems} />
    </li>
  )
}
