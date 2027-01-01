import { formatNumber } from '@dfragon/lib/number-format'
import { formatCount, ItemIcon, ItemName, type ItemView } from '#entities/character'
import { FULL_POTENCY } from '#pages/character-simulator/model/simulator-draft'
import { platinumLevelText } from '#pages/character-simulator/model/simulator-platinum'
import type { SetPointView } from '#pages/character-simulator/model/simulator-set-points'

export function SetText({
  name,
  setPoint
}: {
  name: string
  setPoint: SetPointView | null
}): React.JSX.Element {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-2">
      <ItemName name={name} rarity={setPoint?.rarity ?? null} weight="normal" />
      {setPoint !== null && (
        <span className="num text-xs text-fg-subtle">{formatCount(setPoint.point)}</span>
      )}
    </span>
  )
}

export function ItemText({
  item,
  platinumLevel = null,
  potency = null
}: {
  item: ItemView
  platinumLevel?: number | null
  potency?: number | null
}): React.JSX.Element {
  return (
    <>
      <ItemIcon itemId={item.itemId} rarity={item.rarity} />
      <span className="flex min-w-0 flex-wrap items-center gap-2">
        <ItemName name={item.itemName} rarity={item.rarity} weight="normal" />
        {platinumLevel !== null && (
          <span className="label">{platinumLevelText(platinumLevel)}</span>
        )}
        {/* 캐릭터 상세 화면처럼 정밀도가 다 찬 100%는 보이지 않는다. */}
        {potency !== null && potency !== FULL_POTENCY && (
          <span className="num text-xs text-game-precision">{`${formatNumber(potency)}%`}</span>
        )}
      </span>
    </>
  )
}
