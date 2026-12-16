import { useState } from 'react'
import type { ItemRarity } from '#entities/character/lib/character-detail-display'
import { itemIconUrl } from '#entities/character/lib/character-item'
import { raritySolidOf } from './game-colors'
import { itemPartClasses } from './item-part-classes'

const SIZE_CLASSES = { md: 'size-game-icon', sm: 'size-[24px]' } as const

export function ItemIcon({
  itemId,
  src,
  rarity,
  size = 'md'
}: {
  itemId: string | null
  src?: string | null
  rarity: ItemRarity | null
  size?: keyof typeof SIZE_CLASSES
}): React.JSX.Element {
  const url = src ?? (itemId !== null ? itemIconUrl(itemId) : null)
  const className = `${itemPartClasses.icon} ${SIZE_CLASSES[size]} ${raritySolidOf(rarity)}`

  return <IconImage key={url} url={url} className={className} />
}

function IconImage({
  url,
  className
}: {
  url: string | null
  className: string
}): React.JSX.Element {
  const [failed, setFailed] = useState(false)

  if (url === null || failed) {
    return <span aria-hidden="true" className={className} />
  }

  function handleError(): void {
    setFailed(true)
  }

  return <img src={url} alt="" loading="lazy" onError={handleError} className={className} />
}
