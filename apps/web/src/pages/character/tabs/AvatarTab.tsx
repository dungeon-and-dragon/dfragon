import { Switch } from '@dfragon/ui'
import { useState } from 'react'
import { characterImageUrl } from '#entities/character'
import { useAvatarGridTransition } from '#pages/character/animations/useAvatarGridTransition'
import { useAvatarPrices } from './avatar/useAvatarPrices'
import { AvatarLookCard, AvatarOptionsCard } from './avatar/AvatarSlotCard'
import { useAvatarLooks } from './avatar/useAvatarLooks'
import type { CharacterTabProps } from './character-tab-props'
import './avatar/avatar-look.css'

export function AvatarTab({ detail }: CharacterTabProps): React.JSX.Element {
  const [showOptions, setShowOptions] = useState(false)
  const { grid, captureRows } = useAvatarGridTransition(showOptions)
  const slots = useAvatarLooks(detail.avatar)
  const itemIds = slots.flatMap(({ look }) => (look?.status === 'visible' ? [look.itemId] : []))
  const prices = useAvatarPrices(detail.character, itemIds)

  function changeView(checked: boolean): void {
    captureRows()
    setShowOptions(checked)
  }

  return (
    <section aria-label="아바타" className="avatar-look-background relative rounded-b-panel pb-4">
      <label className="absolute top-[14px] right-4 z-1 flex cursor-pointer items-center gap-2 text-xs max-sm:top-2 max-sm:right-[10px]">
        <span className={showOptions ? 'text-fg-subtle' : 'font-semibold'}>룩</span>
        <Switch checked={showOptions} onCheckedChange={changeView} aria-label="장착 옵션" />
        <span className={showOptions ? 'font-semibold' : 'text-fg-subtle'}>장착 옵션</span>
      </label>
      <div className="avatar-look-stage grid h-[212px] place-items-center overflow-hidden max-[851px]:h-[178px]">
        <img
          src={characterImageUrl(detail.character)}
          alt="캐릭터 전신"
          className="w-[220px] -translate-y-[42px] [image-rendering:pixelated] max-[851px]:w-[188px] max-[851px]:-translate-y-[36px]"
        />
      </div>
      <ul
        ref={grid}
        role="list"
        className="m-0 grid list-none grid-cols-3 gap-2 p-3 max-[851px]:grid-cols-2 max-[851px]:gap-[6px] max-[851px]:p-2"
      >
        {slots.map(({ id, label, equipped, look }) =>
          showOptions ? (
            <AvatarOptionsCard key={id} slot={id} label={label} equipped={equipped} />
          ) : (
            <AvatarLookCard
              key={id}
              slot={id}
              label={label}
              look={look}
              price={look?.status === 'visible' ? prices.get(look.itemId) : undefined}
            />
          )
        )}
      </ul>
    </section>
  )
}
