export const AVATAR_LOOK_SLOTS = [
  'HEADGEAR',
  'HAIR',
  'FACE',
  'JACKET',
  'PANTS',
  'SHOES',
  'BREAST',
  'WAIST',
  'SKIN',
  'AURORA',
  'WEAPON'
] as const

interface AvatarItem {
  itemId: string | null
  itemName: string | null
}

function hasItemId<Item extends AvatarItem>(
  item: Item | null | undefined
): item is Item & { itemId: string } {
  return item?.itemId != null && item.itemId.length > 0
}

export function avatarLookOf<Worn extends AvatarItem, Clone extends AvatarItem>(
  equipped: (Worn & { clone?: Clone | null }) | null | undefined,
  auraSkin?: Worn | null
) {
  if (hasItemId(equipped?.clone)) {
    return { source: 'clone', item: equipped.clone } as const
  }

  if (hasItemId(auraSkin)) {
    return { source: 'worn', item: auraSkin } as const
  }

  if (hasItemId(equipped) && equipped.itemName?.includes('클론 아바타') !== true) {
    return { source: 'worn', item: equipped } as const
  }

  return null
}
