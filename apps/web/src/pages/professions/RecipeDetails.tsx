import type { ProfessionCatalogItem, ProfessionCatalogRecipe } from '@dfragon/lib/professions'
import { ArrowRightIcon, ChipGroup, StatusChip } from '@dfragon/ui'
import { type ChangeEvent, type ReactNode, useState } from 'react'
import { calculateRecipe, type CraftOptions, type MaterialCost } from '#entities/profession'
import { formatSeoulFullDateTime } from '#shared/lib/time-format'
import { gold } from './gold'
import { MarketPrice, ProfessionIcon } from './price'
import { materialRecipe, PROFESSIONS, type RecipeNavigation } from './recipeNavigation'

const SOURCES = { auction: '경매장', npc: 'NPC', manual: '직접 입력', abello: '아벨로' }
const METHODS = [
  { value: 'auto', label: '자동' },
  { value: 'craft', label: '직작' },
  { value: 'buy', label: '구매' }
] as const
const TARGETS = [
  { value: 'count', label: '제작 횟수' },
  { value: 'quantity', label: '목표 수량' }
] as const
const DIGITS = /^\d+$/
const quantityText = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 })

function Amount({
  label,
  name = label,
  value,
  change,
  min = 0,
  placeholder = min ? '1' : '—'
}: {
  label: string
  name?: string
  value?: number
  change: (value?: number) => void
  min?: number
  placeholder?: string
}) {
  function changeAmount(event: ChangeEvent<HTMLInputElement>) {
    const text = event.target.value

    if (!text) {
      change()
    } else if (DIGITS.test(text) && Number.isSafeInteger(Number(text)) && Number(text) >= min) {
      change(Number(text))
    }
  }

  return (
    <label className="flex items-center justify-self-end gap-x-2 gap-y-1 text-xs text-fg-muted">
      {label}
      <input
        className="field-inline h-control-sm w-[7.5rem] min-w-0 px-2 text-right text-sm tabular-nums text-fg"
        inputMode="numeric"
        aria-label={name}
        placeholder={placeholder}
        value={value ?? ''}
        onChange={changeAmount}
      />
    </label>
  )
}

function Metric({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="m-0 font-semibold tabular-nums">{gold(value)}</dd>
    </div>
  )
}

type Adjustments = {
  options: CraftOptions
  failed: string[]
  update: (patch: Partial<CraftOptions>) => void
}

function withValue(values: Record<string, number> | undefined, key: string, value?: number) {
  const next = { ...values }

  if (value === undefined) {
    delete next[key]
  } else {
    next[key] = value
  }

  return next
}

function UnitPrice({
  item,
  label,
  children,
  options,
  failed,
  update
}: Adjustments & { item: ProfessionCatalogItem; label?: string; children?: ReactNode }) {
  const { manualPricesByItemKey, prices } = options
  const price = prices[item.key]
  const auctionPrice = price?.status === 'ok' ? price.unitPrice : null
  const suggestedPrice = auctionPrice ?? item.npcGoldPrice

  function changePrice(value?: number) {
    const next = withValue(manualPricesByItemKey, item.key, value)
    update({ manualPricesByItemKey: next })
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] items-center gap-x-4 gap-y-2 max-sm:[&>label]:flex-col max-sm:[&>label]:items-start sm:grid-cols-[minmax(0,1fr)_10rem_12rem]">
      <div className="flex flex-wrap items-center justify-end gap-2 text-right tabular-nums max-sm:col-span-2">
        {label && <span className="mr-auto">{label}</span>}
        {item.npcGoldPrice !== null && <span>NPC {gold(item.npcGoldPrice)}</span>}
        {(item.tradeable || item.npcGoldPrice === null) && (
          <MarketPrice item={item} price={price} failed={failed} />
        )}
      </div>
      <Amount
        label="단가"
        name={item.name + ' 단가'}
        placeholder={suggestedPrice !== null ? gold(suggestedPrice) : undefined}
        value={manualPricesByItemKey?.[item.key]}
        change={changePrice}
      />
      {children}
    </div>
  )
}

type MaterialControls = Adjustments & { navigation: RecipeNavigation }

function Materials({ parts, ...controls }: MaterialControls & { parts: MaterialCost[] }) {
  return (
    <ul className="m-0 list-none p-0">
      {parts.map((part, i) => (
        <Material key={part.item.key + ':' + i} part={part} {...controls} />
      ))}
    </ul>
  )
}

function Material({ part, ...controls }: MaterialControls & { part: MaterialCost }) {
  const { item, quantity, method, purchase, cost, children, craftCost, craftCount, canCraft } = part
  const { options, update, navigation } = controls
  const { craftOverridesByItemKey, ownedByItemKey } = options
  const target = materialRecipe(navigation, item.key)

  function openMaterial() {
    if (target) {
      navigation.openRecipe(target)
    }
  }

  function changeMethod(choice: (typeof METHODS)[number]['value']) {
    update({ craftOverridesByItemKey: { ...craftOverridesByItemKey, [item.key]: choice } })
  }

  function changeOwned(value?: number) {
    const next = withValue(ownedByItemKey, item.key, value)
    update({ ownedByItemKey: next })
  }

  return (
    <li className="border-0 border-t border-solid border-line py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ProfessionIcon item={item} />
          {target ? (
            <button
              type="button"
              aria-label={`${item.name} (${PROFESSIONS[target.profession]} 제작법으로 이동)`}
              className="focus-ring-inset inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-left font-sans text-sm font-semibold text-signal hover:text-signal-hover"
              onClick={openMaterial}
            >
              {item.name}
              <ArrowRightIcon className="size-icon-sm shrink-0" />
            </button>
          ) : (
            <strong>{item.name}</strong>
          )}
          <span className="tabular-nums">× {quantityText.format(quantity)}</span>
        </div>
        {canCraft && (
          <ChipGroup
            aria-label={item.name + ' 조달 방식'}
            items={METHODS}
            value={craftOverridesByItemKey?.[item.key] ?? 'auto'}
            onValueChange={changeMethod}
          />
        )}
        <span className="flex items-center gap-2">
          <StatusChip tone="neutral">
            {method === 'craft' ? '직작 ' + craftCount + '회' : SOURCES[purchase.source]}
          </StatusChip>
          <strong className="tabular-nums">{gold(cost)}</strong>
        </span>
      </div>
      {canCraft && (
        <div className="mt-2 flex gap-3 text-xs tabular-nums text-fg-muted">
          <span>직작 {gold(craftCost)}</span>
          <span>구매 {gold(purchase.cost)}</span>
        </div>
      )}
      {method === 'buy' && purchase.source === 'abello' && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span>
            교환 {purchase.exchangeQuantity}개 × {gold(purchase.unitPrice)}
          </span>
          {purchase.excessQuantity > 0 && (
            <StatusChip tone="warning">일일 한도 초과 {purchase.excessQuantity}개</StatusChip>
          )}
        </div>
      )}
      <div className="mt-2">
        <UnitPrice {...controls} item={item}>
          <Amount
            label="보유 수량"
            name={item.name + ' 보유 수량'}
            value={ownedByItemKey?.[item.key]}
            change={changeOwned}
          />
        </UnitPrice>
      </div>
      {children.length > 0 && (
        <div className="mt-3 border-0 border-l border-solid border-line-strong pl-3">
          <Materials parts={children} {...controls} />
        </div>
      )}
    </li>
  )
}

function materialKeys(parts: MaterialCost[]): string[] {
  return parts.flatMap(({ item, children }) => [item.key, ...materialKeys(children)])
}

function latestCheckedAt(keys: string[], prices: CraftOptions['prices']) {
  let latest: string | undefined

  for (const key of keys) {
    const checkedAt = prices[key]?.checkedAt

    if (checkedAt && (!latest || Date.parse(checkedAt) > Date.parse(latest))) {
      latest = checkedAt
    }
  }

  return latest
}

export function RecipeDetails({
  recipe,
  ...controls
}: MaterialControls & {
  recipe: ProfessionCatalogRecipe
}) {
  const [target, setTarget] = useState<'count' | 'quantity'>('count')
  const [amount, setAmount] = useState<number | undefined>(1)
  const { options } = controls
  const { index } = controls.navigation
  const result = calculateRecipe(index, recipe, {
    ...controls.options,
    craftCount: target === 'count' ? amount : undefined,
    targetQuantity: target === 'quantity' ? amount : undefined
  })

  const { items, constants } = index.catalog
  const scroll = recipe.kind === 'enchant_scroll'
  const cube = items[constants.colorlessCubeItemKey]
  const keys = materialKeys([...result.materials, ...result.beadMaterials])

  if (recipe.output) {
    keys.push(recipe.output.itemKey)
  }

  if (options.useAbelloExchange) {
    keys.push(cube.key)
  }

  const checkedAt = latestCheckedAt(keys, options.prices)

  function changeCardPrice(cardPrice?: number) {
    controls.update({ cardPrice })
  }

  function changeOrbPrice(orbSellPrice?: number) {
    controls.update({ orbSellPrice })
  }

  return (
    <section
      aria-label={recipe.name + ' 상세'}
      className="flex flex-col gap-3 py-2"
      style={{ containerType: 'inline-size' }}
    >
      <div className="flex flex-wrap items-center gap-3">
        <ChipGroup
          aria-label="목표 기준"
          items={TARGETS}
          value={target}
          onValueChange={setTarget}
        />
        <Amount
          label={target === 'count' ? '제작 횟수' : '목표 수량'}
          min={1}
          value={amount}
          change={setAmount}
        />
        <span className="tabular-nums">
          {result.count}회, 기대 생산량 {quantityText.format(result.totalOutput)}개
        </span>
        {checkedAt && (
          <span className="ml-auto text-xs text-fg-muted">
            시세 기준 <time dateTime={checkedAt}>{formatSeoulFullDateTime(checkedAt)}</time>
          </span>
        )}
      </div>
      {scroll && (
        <div className="flex flex-wrap gap-3">
          <Amount label="몬스터 카드 단가" value={options.cardPrice} change={changeCardPrice} />
          <Amount label="보주 판매가" value={options.orbSellPrice} change={changeOrbPrice} />
        </div>
      )}
      {recipe.output && (
        <UnitPrice {...controls} item={items[recipe.output.itemKey]} label="완제품 최저가" />
      )}
      <dl
        className="m-0 grid grid-cols-2 gap-3 bg-canvas p-3 md:grid-cols-3 xl:grid-cols-6"
        aria-live="polite"
      >
        {scroll ? (
          <>
            <Metric label="직접 부여" value={result.directCost} />
            <Metric label="보주 추가 재료" value={result.beadCost} />
            <Metric label="보주 제작" value={result.craftCost} />
          </>
        ) : (
          <>
            <Metric label="총 제작 원가" value={result.craftCost} />
            <Metric label="개당 기대 원가" value={result.unitCost} />
            <Metric label="직작 절감액" value={result.savings} />
          </>
        )}
        <Metric label="추가 지출" value={result.additionalCost} />
        <Metric
          label={'순판매가 (수수료 ' + constants.auctionFeeRate * 100 + '%)'}
          value={result.netRevenue}
        />
        <Metric label="순수익" value={result.profit} />
      </dl>
      {options.useAbelloExchange && <UnitPrice item={cube} label={cube.name} {...controls} />}
      <h2 className="m-0 text-sm">{scroll ? '직접 부여 재료' : '제작 재료'}</h2>
      <Materials parts={result.materials} {...controls} />
      {result.beadMaterials.length > 0 && (
        <>
          <h2 className="m-0 text-sm">보주 추가 재료</h2>
          <Materials parts={result.beadMaterials} {...controls} />
        </>
      )}
    </section>
  )
}
