import { formatNumber } from '@dfragon/lib/number-format'
import { ChevronDownIcon, Popover } from '@dfragon/ui'
import {
  ItemIcon,
  itemRarityOfGrade,
  ItemName,
  type OathView,
  raritySolidOfName,
  tuneNumeral
} from '#entities/character'
import {
  GameText,
  type OathOptionCard,
  oathItemIconOf,
  oathSetBoardOf,
  useOathCatalog
} from '#entities/catalog'
import type { CharacterTabProps } from './character-tab-props'
import { OathEffects } from './OathEffects'

type Oath = NonNullable<CharacterTabProps['detail']['oath']>

export function OathDetails({ oath, view }: { oath: Oath; view: OathView }): React.JSX.Element {
  const catalog = useOathCatalog()
  const loaded = catalog.status === 'success' ? catalog.value : null
  const board =
    loaded !== null && oath.setInfo !== null ? oathSetBoardOf(loaded, oath.setInfo) : null
  const icon = loaded !== null && view.info !== null ? oathItemIconOf(loaded, view.info) : null

  return (
    <section
      aria-label="서약 상세"
      className="flex min-w-0 grow flex-col gap-2 max-sm:[&_*]:font-normal sm:@min-[680px]:flex-row sm:@min-[680px]:items-center sm:@min-[680px]:gap-4"
    >
      <div className="flex min-w-0 grow flex-col gap-1">
        {board !== null && <OathOptionCards options={board.options} />}
        {board === null && view.set?.optionName && (
          <div className="text-fg-muted">{view.set.optionName}</div>
        )}
        <OathCrystals crystals={oath.crystal} info={view.info} icon={icon} />
      </div>
      {view.upgrade !== null && <OathEffects upgrade={view.upgrade} />}
    </section>
  )
}

function OathOptionCards({ options }: { options: readonly OathOptionCard[] }): React.JSX.Element {
  return (
    <div className="flex items-center gap-1">
      {options.map((option) => (
        <Popover.Root key={option.name}>
          <Popover.Trigger
            openOnHover
            delay={100}
            aria-current={option.picked || undefined}
            disabled={option.effect === null}
            className={`group flex min-w-0 items-center gap-2 rounded-control px-2 py-1 @min-[1100px]:py-0 text-left text-sm max-sm:text-xs enabled:cursor-pointer hover:bg-surface focus-visible:outline-signal data-[popup-open]:bg-surface ${option.picked ? 'bg-surface font-semibold text-signal max-sm:grow' : 'shrink-0 text-fg-muted'}`}
          >
            <img
              src={option.icon}
              alt=""
              className={`size-game-icon shrink-0 rounded-full ${option.picked ? '' : 'opacity-60 grayscale-80'}`}
            />
            <span className={option.picked ? 'min-w-0 break-keep max-sm:wrap-anywhere' : 'sr-only'}>
              {option.name}
            </span>
            {option.picked && option.effect !== null && (
              <ChevronDownIcon
                aria-hidden="true"
                className="size-icon-sm shrink-0 transition-transform max-sm:ml-auto group-data-[popup-open]:rotate-180"
              />
            )}
          </Popover.Trigger>
          {option.effect !== null && (
            <Popover.Popup
              initialFocus={false}
              sideOffset={8}
              render={<div className="w-[min(400px,var(--available-width))]" />}
            >
              <div className="max-h-[calc(var(--available-height)-2px)] overflow-y-auto p-4">
                <Popover.Title>{option.name}</Popover.Title>
                <GameText lines={option.effect} className="mt-3 text-xs leading-relaxed" />
              </div>
            </Popover.Popup>
          )}
        </Popover.Root>
      ))}
    </div>
  )
}

type Crystal = Oath['crystal'][number]

function OathCrystals({
  crystals,
  info,
  icon
}: {
  crystals: readonly Crystal[]
  info: OathView['info']
  icon: string | null
}): React.JSX.Element {
  const name = info?.itemName ?? '서약'
  const oathIcon = info !== null && icon !== null && (
    <ItemIcon itemId={info.itemId} src={icon} rarity={info.rarity} />
  )
  const groups = Map.groupBy(crystals, (crystal) => crystal.itemRarity ?? '등급 미상')
  const rarities = new Set(['태초', '에픽', '레전더리', '유니크', ...groups.keys()])

  const equipped = crystals.toSorted((a, b) => (a.slotNo ?? Infinity) - (b.slotNo ?? Infinity))

  return (
    <section aria-label="서약 결정" className="min-w-0">
      <Popover.Root>
        <Popover.Trigger
          openOnHover
          delay={100}
          className="group flex max-w-full cursor-pointer items-center gap-2 rounded-control px-2 py-1 @min-[1100px]:py-0 text-left text-sm max-sm:w-full max-sm:text-xs hover:bg-surface focus-visible:outline-signal data-[popup-open]:bg-surface [&_img]:border-0 [&_img]:bg-transparent"
        >
          <span className="flex min-w-0 grow flex-wrap items-center gap-x-4 gap-y-2 max-sm:flex-nowrap max-sm:gap-x-2">
            {info !== null && (
              <span className="inline-flex items-center gap-2 break-keep max-sm:min-w-0 max-sm:wrap-anywhere max-sm:[&>b]:whitespace-normal">
                {oathIcon}
                <ItemName name={name} rarity={info.rarity} />
              </span>
            )}
            <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums max-sm:max-w-1/2 max-sm:shrink-0 max-sm:gap-x-2">
              {crystals.length === 0 && <span className="text-fg-muted">미착용</span>}
              {[...rarities].map((rarity) => {
                const items = groups.get(rarity)
                if (!items) {
                  return null
                }

                return (
                  <span
                    key={rarity}
                    className={`inline-flex items-center gap-1 whitespace-nowrap ${raritySolidOfName(rarity) ?? 'text-fg'}`}
                  >
                    <ItemIcon itemId={items[0].itemId} rarity={itemRarityOfGrade(rarity)} />
                    <span className="sr-only">{rarity} </span>
                    <strong className="text-sm font-semibold">{formatNumber(items.length)}</strong>
                  </span>
                )
              })}
            </span>
          </span>
          <ChevronDownIcon
            aria-hidden="true"
            className="size-icon-sm shrink-0 text-fg-subtle transition-transform group-data-[popup-open]:rotate-180"
          />
        </Popover.Trigger>
        <Popover.Popup
          initialFocus={false}
          sideOffset={8}
          render={<div className="w-[min(416px,var(--available-width))]" />}
        >
          <div className="max-h-[calc(var(--available-height)-2px)] overflow-y-auto px-4 pb-3 text-sm tabular-nums">
            <Popover.Title
              render={
                <h2 className="flex min-h-row items-center gap-2 border-b border-line py-2" />
              }
            >
              {oathIcon}
              <ItemName name={name} rarity={info?.rarity ?? null} />
            </Popover.Title>
            {equipped.length === 0 ? (
              <p className="mt-3 text-fg-muted">착용한 결정이 없습니다.</p>
            ) : (
              <ul className="m-0 list-none p-0 pt-2">
                {equipped.map(({ slotNo, itemId, itemName, itemRarity, tune }, index) => (
                  <li
                    key={slotNo ?? `unknown-${index}`}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-1"
                  >
                    <span
                      className={`flex items-center gap-2 ${raritySolidOfName(itemRarity ?? '') ?? 'text-fg'}`}
                    >
                      <ItemIcon itemId={itemId} rarity={itemRarityOfGrade(itemRarity)} size="sm" />
                      <span className="break-keep">{itemName ?? '이름 미상'}</span>
                    </span>
                    <strong className="text-right font-semibold">
                      {tuneNumeral(tune?.level ?? null)}
                    </strong>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Popover.Popup>
      </Popover.Root>
    </section>
  )
}
