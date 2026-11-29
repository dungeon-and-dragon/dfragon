import { MISSING_VALUE } from '#shared/lib/missing-value'
import type { ItemRarity } from '#entities/character/lib/character-detail-display'
import { rarityGradientFills, rarityTextClasses } from './game-colors'
import { itemPartClasses } from './item-part-classes'

const WEIGHT_CLASSES = { semibold: itemPartClasses.name, normal: 'font-normal' } as const

// 그라데이션은 줄마다 다른 색 구간이 칠해져 두 줄이면 위아래 색이 달라 보이므로 한 줄로 줄인다.
function isGradientRarity(rarity: ItemRarity | null): boolean {
  return rarity !== null && rarity in rarityGradientFills
}

export function ItemName({
  name,
  rarity,
  weight = 'semibold'
}: {
  name: string | null
  rarity: ItemRarity | null
  weight?: keyof typeof WEIGHT_CLASSES
}): React.JSX.Element {
  const lineClass = isGradientRarity(rarity) ? 'inline-block max-w-full truncate align-bottom' : ''

  return (
    <b
      className={`${WEIGHT_CLASSES[weight]} ${rarityTextClasses[rarity ?? 'unknown']} ${lineClass}`}
    >
      {name ?? MISSING_VALUE}
    </b>
  )
}
