import { ItemName, type ItemRarity } from '#entities/character'
import type { DungeonLifeCatalog } from './catalog'

type Item = { name: string; rarity: ItemRarity; pic?: string | undefined }

export function ItemLabel({
  item,
  pics,
  compact = false
}: {
  item: Item
  pics: DungeonLifeCatalog['pics']
  compact?: boolean
}) {
  const src = item.pic && Object.hasOwn(pics, item.pic) ? pics[item.pic] : undefined
  const size = compact ? 'size-icon-md' : 'size-game-icon'

  return (
    <span className="inline-flex min-w-0 items-center gap-2 text-left">
      {src && (
        <img
          className={`${size} shrink-0 rounded-icon object-contain [image-rendering:pixelated]`}
          src={src}
          alt=""
        />
      )}
      <ItemName name={item.name} rarity={item.rarity} />
    </span>
  )
}
