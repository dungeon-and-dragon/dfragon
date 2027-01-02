import { formatNumber } from '@dfragon/lib/number-format'
import { MinusIcon } from '@dfragon/ui'
import { ItemIcon, type ItemView, raritySolidOf, tuneNumeral } from '#entities/character'

export function MobileEquipmentIcon({
  item,
  level,
  amplified,
  tune
}: {
  item: ItemView
  level: number
  amplified: boolean
  tune: number
}) {
  const tone = amplified ? 'text-[#ffa0f8]' : 'text-[#9ef2ff]'
  const stage = tune >= 1 && tune <= 3 ? tune : 0

  return (
    <span
      className={`relative inline-flex box-border size-[48px] shrink-0 overflow-hidden rounded-icon border bg-inset ${raritySolidOf(item.rarity)}`}
    >
      <span className="block size-full [&>*]:size-full [&>*]:rounded-none [&>*]:border-0">
        <ItemIcon itemId={item.itemId} rarity={item.rarity} />
      </span>
      {(stage > 0 || level > 0) && (
        <span
          className={`num pointer-events-none absolute inset-x-0 bottom-0 flex h-[18px] items-center justify-between bg-[rgb(30_30_30/70%)] px-[5px] text-[11px] leading-none font-bold whitespace-nowrap backdrop-blur-[2px] [text-shadow:0_1px_2px_rgb(0_0_0/85%)] ${tone}`}
        >
          <span className="flex shrink-0 text-[#ffe752] drop-shadow-[0_1px_2px_rgb(0_0_0/85%)]">
            {stage > 0 && <span className="sr-only">조율 {tuneNumeral(stage)}</span>}
            {Array.from({ length: stage }, (_, index) => (
              <span key={index} className="flex w-[3px] justify-center">
                <MinusIcon className="size-[12px] max-w-none shrink-0 rotate-90" />
              </span>
            ))}
          </span>
          {level > 0 && (
            <span>
              <span className="sr-only">{amplified ? '증폭' : '강화'} </span>+{formatNumber(level)}
            </span>
          )}
        </span>
      )}
    </span>
  )
}
