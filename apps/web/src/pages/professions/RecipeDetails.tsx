import type { ProfessionCatalogItem, ProfessionCatalogRecipe } from '@dfragon/lib/professions'
import {
  Button,
  ChipGroup,
  MinusIcon,
  PlusIcon,
  RefreshIcon,
  StatusChip,
  Switch
} from '@dfragon/ui'
import { type ChangeEvent, type KeyboardEvent, useId, useState } from 'react'
import { calculateRecipe, type CraftOptions, type MaterialCost } from '#entities/profession'
import { FavoriteStarButton } from '#shared/ui/FavoriteStarButton'
import { RelativeTime } from '#shared/ui/RelativeTime'
import { gold } from './gold'
import { MarketPrice, ProfessionIcon, RecipeIcon } from './price'
import { ProfessionItemTooltip } from './ProfessionItemTooltip'
import { Metric, RecipeCostSummary } from './RecipeCostSummary'
import { materialRecipe, PROFESSIONS, type RecipeNavigation } from './recipeNavigation'
import { RecipeName } from './RecipeName'
import { professionItemNameClass, recipeDisplayName } from './recipePresentation'

const SOURCES = { auction: null, npc: 'NPC', manual: '직접 입력', abello: '아벨로' }
const METHODS = [
  { value: 'buy', label: '구매' },
  { value: 'craft', label: '직작' }
] as const
const DIGITS = /^\d+$/
const quantityText = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 })
const MATERIAL_PRICE_GRID =
  'grid grid-cols-[minmax(0,1fr)_2.5rem_4rem_5rem] items-center gap-x-1 @min-[26rem]/materials:grid-cols-[minmax(0,1fr)_3.5rem_5rem_6rem] @min-[26rem]/materials:gap-x-2 @min-[33rem]/materials:grid-cols-[minmax(0,1fr)_4rem_6rem_7rem] @min-[33rem]/materials:gap-x-3'

function Amount({
  label,
  name = label,
  value,
  suggestedPrice,
  change,
  min = 0,
  step = false,
  hideLabel = false
}: {
  label: string
  name?: string
  value?: number
  suggestedPrice?: number | null
  change: (value?: number) => void
  min?: number
  step?: boolean
  hideLabel?: boolean
}) {
  const id = useId()
  const [cleared, setCleared] = useState(false)
  const amount = value ?? (cleared ? undefined : suggestedPrice)

  function restorePrice() {
    setCleared(false)
  }

  function handleAmountKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (cleared && (event.key === 'Enter' || event.key === 'Escape')) {
      restorePrice()
      event.stopPropagation()
    }
  }

  function changeAmount(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const raw = input.value
    const text = raw.replaceAll(',', '')
    const number = Number(text)

    if (!text) {
      setCleared(true)
      change()

      return
    }

    if (!DIGITS.test(text) || !Number.isSafeInteger(number) || number < min) {
      return
    }

    const formatted = quantityText.format(number)

    if (formatted !== raw) {
      const position = input.selectionStart ?? raw.length
      const digitsAfter = raw.slice(position).replaceAll(',', '').length
      const separatorsAfter = Math.floor(digitsAfter / 3)
      const positionBeforeComma = Math.max(0, formatted.length - digitsAfter - separatorsAfter)
      const deleteForward =
        event.nativeEvent instanceof InputEvent &&
        event.nativeEvent.inputType === 'deleteContentForward'
      const skipComma = deleteForward && formatted[positionBeforeComma] === ','
      const caret = skipComma ? positionBeforeComma + 1 : positionBeforeComma

      input.value = formatted
      input.setSelectionRange(caret, caret)

      if (number === amount) {
        return
      }
    }

    setCleared(false)
    change(number)
  }

  const input = (
    <input
      id={id}
      className={
        step
          ? 'number-field-input'
          : `field-inline h-control-sm w-full min-w-0 px-2 text-right text-sm tabular-nums ${value === undefined ? 'text-fg' : 'font-semibold text-signal'}`
      }
      inputMode="numeric"
      aria-label={name}
      placeholder={step ? '1' : ' '}
      value={amount != null ? quantityText.format(amount) : ''}
      onChange={changeAmount}
      onBlur={restorePrice}
      onKeyDown={handleAmountKeyDown}
    />
  )

  if (step) {
    const count = value ?? min

    function decreaseCount() {
      restorePrice()
      change(count - 1)
    }

    function increaseCount() {
      restorePrice()
      change(count + 1)
    }

    return (
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <div className="number-field">
          <button
            type="button"
            className="number-field-button"
            aria-label={name + ' 줄이기'}
            disabled={count === min}
            onClick={decreaseCount}
          >
            <MinusIcon />
          </button>
          {input}
          <button
            type="button"
            className="number-field-button"
            aria-label={name + ' 늘리기'}
            disabled={count === Number.MAX_SAFE_INTEGER}
            onClick={increaseCount}
          >
            <PlusIcon />
          </button>
        </div>
      </div>
    )
  }

  return (
    <label
      className={
        hideLabel ? 'block min-w-0' : 'grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-2'
      }
    >
      {hideLabel ? <span className="sr-only">{label}</span> : label}
      {input}
    </label>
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
  auctionOnly = false,
  options,
  failed,
  update
}: Adjustments & {
  item: ProfessionCatalogItem
  auctionOnly?: boolean
}) {
  const { manualPricesByItemKey, prices } = options
  const price = prices[item.key]
  const auctionPrice = price?.status === 'ok' ? price.unitPrice : null
  const npcPrice = auctionOnly ? null : item.npcGoldPrice
  const suggestedPrice = auctionPrice ?? npcPrice
  const manualPrice = manualPricesByItemKey?.[item.key]
  const showMarketPrice = (item.tradeable || npcPrice === null) && price?.status !== 'ok'

  function changePrice(value?: number) {
    const next = withValue(manualPricesByItemKey, item.key, value)
    update({ manualPricesByItemKey: next })
  }

  return (
    <div className="min-w-0 text-right text-xs text-fg-muted">
      <Amount
        label="단가"
        name={item.name + ' 단가'}
        suggestedPrice={suggestedPrice}
        value={manualPrice}
        change={changePrice}
        hideLabel
      />
      {npcPrice !== null && <div className="mt-1 tabular-nums">NPC {gold(npcPrice)}</div>}
      {showMarketPrice && (
        <div className="mt-1">
          <MarketPrice item={item} price={price} failed={failed} />
        </div>
      )}
    </div>
  )
}

type MaterialControls = Adjustments & { navigation: RecipeNavigation }

function Materials({ parts, ...controls }: MaterialControls & { parts: MaterialCost[] }) {
  return parts.map((part, i) => (
    <Material key={part.item.key + ':' + i} part={part} {...controls} />
  ))
}

function Material({ part, ...controls }: MaterialControls & { part: MaterialCost }) {
  const { item, quantity, method, purchase, cost, children, canCraft } = part
  const { options, update, navigation } = controls
  const { craftOverridesByItemKey } = options
  const target = materialRecipe(navigation, item.key)
  const override = craftOverridesByItemKey?.[item.key] ?? 'buy'
  const source = method === 'buy' ? SOURCES[purchase.source] : null

  function openMaterial() {
    if (target) {
      navigation.openRecipe(target)
    }
  }

  function changeMethod(choice: (typeof METHODS)[number]['value']) {
    update({ craftOverridesByItemKey: { ...craftOverridesByItemKey, [item.key]: choice } })
  }

  return (
    <li className="col-span-full grid grid-cols-subgrid items-center gap-y-2 border-t border-line py-3 text-right tabular-nums">
      <ProfessionItemTooltip item={item} disableTouch={target !== undefined} side="left">
        {target ? (
          <button
            type="button"
            aria-label={`${item.name} (${PROFESSIONS[target.profession]} 제작법으로 이동)`}
            className="focus-ring-inset flex min-w-0 cursor-pointer items-center gap-2 rounded-control border-0 bg-transparent p-0 text-left font-sans text-sm font-semibold"
            onClick={openMaterial}
          >
            <ProfessionIcon item={item} />
            <span className={`wrap-anywhere underline ${professionItemNameClass(item)}`}>
              {item.name}
            </span>
          </button>
        ) : (
          <span
            tabIndex={item.neopleItemId ? 0 : undefined}
            className="focus-ring-inset flex min-w-0 items-center gap-2 rounded-control text-left"
          >
            <ProfessionIcon item={item} />
            <strong className={`font-medium wrap-anywhere ${professionItemNameClass(item)}`}>
              {item.name}
            </strong>
          </span>
        )}
      </ProfessionItemTooltip>
      <span className="wrap-anywhere">
        <span className="sr-only">수량 </span>
        {quantityText.format(quantity)}
      </span>
      <UnitPrice {...controls} item={item} />
      <div className="flex min-w-0 flex-col items-end gap-1 wrap-anywhere">
        <strong>
          <span className="sr-only">합계 </span>
          {gold(cost)}
        </strong>
        {source && <StatusChip tone="neutral">{source}</StatusChip>}
      </div>
      {canCraft && (
        <div className="col-span-full justify-self-start">
          <ChipGroup
            aria-label={item.name + ' 조달 방식'}
            items={METHODS}
            value={override === 'auto' ? method : override}
            onValueChange={changeMethod}
          />
        </div>
      )}
      {method === 'buy' && purchase.source === 'abello' && (
        <div className="col-span-full flex flex-wrap items-center gap-2 text-left">
          <span>
            교환 {purchase.exchangeQuantity}개 × {gold(purchase.unitPrice)}
          </span>
          {purchase.excessQuantity > 0 && (
            <StatusChip tone="warning">일일 한도 초과 {purchase.excessQuantity}개</StatusChip>
          )}
        </div>
      )}
      {children.length > 0 && (
        <ul
          role="list"
          className="col-span-full m-0 grid list-none grid-cols-subgrid border-l border-line-strong p-0 pl-2"
        >
          <Materials parts={children} {...controls} />
        </ul>
      )}
    </li>
  )
}

function MaterialTable({ parts, ...controls }: MaterialControls & { parts: MaterialCost[] }) {
  return (
    <div className={MATERIAL_PRICE_GRID}>
      <div
        aria-hidden="true"
        className="col-span-full grid grid-cols-subgrid pb-2 text-right text-xs text-fg-muted"
      >
        <span className="text-left">재료명</span>
        <span>수량</span>
        <span>단가</span>
        <span>합계</span>
      </div>
      <ul role="list" className="col-span-full m-0 grid list-none grid-cols-subgrid p-0">
        <Materials parts={parts} {...controls} />
      </ul>
    </div>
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
  favorite,
  onToggleFavorite,
  onEquipmentChange,
  onExchangeChange,
  ...controls
}: MaterialControls & {
  recipe: ProfessionCatalogRecipe
  favorite: boolean
  onToggleFavorite: () => void
  onEquipmentChange: (value: boolean) => void
  onExchangeChange: (value: boolean) => void
}) {
  const [amount, setAmount] = useState<number | undefined>(1)
  const { options } = controls
  const { index } = controls.navigation
  const result = calculateRecipe(index, recipe, {
    ...options,
    craftCount: amount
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
  const marketTime = checkedAt && (
    <span className="whitespace-nowrap text-xs text-fg-muted">
      시세 기준 <RelativeTime at={checkedAt} className="tabular-nums" />
    </span>
  )

  const output = recipe.output ? items[recipe.output.itemKey] : undefined
  const title = recipeDisplayName(recipe, items)
  const materialCost =
    result.materialCost === null || result.beadCost === null
      ? null
      : result.materialCost + result.beadCost

  function resetPrices() {
    const next = { ...options.manualPricesByItemKey }

    for (const key of keys) {
      delete next[key]
    }

    controls.update({
      manualPricesByItemKey: next,
      ...(scroll ? { cardPrice: undefined, orbSellPrice: undefined } : {})
    })
  }

  function changeCardPrice(cardPrice?: number) {
    controls.update({ cardPrice })
  }

  function changeOrbPrice(orbSellPrice?: number) {
    controls.update({ orbSellPrice })
  }

  return (
    <section aria-label={title + ' 상세'} className="@container min-w-0">
      <div className="grid min-w-0 gap-4 p-4 sm:gap-6 sm:p-6 @min-[46rem]:grid-cols-[minmax(0,1fr)_15rem] @min-[55rem]:grid-cols-[minmax(0,1fr)_17rem]">
        <header className="flex min-w-0 items-center gap-3">
          <ProfessionItemTooltip item={output} side="left">
            <div
              tabIndex={output?.neopleItemId ? 0 : undefined}
              className="focus-ring-inset flex min-w-0 flex-1 items-center gap-3 rounded-control"
            >
              <div className="flex size-12 shrink-0 items-center justify-center rounded-control bg-surface">
                <RecipeIcon recipe={recipe} items={items} />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap gap-x-3 text-xs text-fg-muted">
                  <span>{PROFESSIONS[recipe.profession]}</span>
                  <span>Lv. {recipe.requiredLevel}</span>
                </div>
                <h2 className="m-0 text-xl font-semibold wrap-anywhere">
                  <RecipeName recipe={recipe} items={items} />
                </h2>
              </div>
            </div>
          </ProfessionItemTooltip>
          <span className="shrink-0 [&>button[aria-pressed=true]]:text-fg-warning">
            <FavoriteStarButton
              favorite={favorite}
              label={`${title} 즐겨찾기 ${favorite ? '해제' : '추가'}`}
              onClick={onToggleFavorite}
            />
          </span>
        </header>
        <RecipeCostSummary
          result={result}
          feeRate={constants.auctionFeeRate}
          enchantScroll={scroll}
          cardPrice={options.cardPrice}
        />
        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-control bg-surface p-3">
            <Amount label="제작 횟수" min={1} step value={amount} change={setAmount} />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <label className="flex items-center gap-2 whitespace-nowrap">
                <Switch
                  checked={options.useSpecialtyEquipment ?? false}
                  onCheckedChange={onEquipmentChange}
                />
                전용 장비
              </label>
              <label className="flex items-center gap-2 whitespace-nowrap">
                <Switch
                  checked={options.useAbelloExchange ?? false}
                  onCheckedChange={onExchangeChange}
                />
                아벨로 교환
              </label>
            </div>
          </div>
          <div className="@container/materials flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <h3 className="m-0 text-sm font-semibold">
                  {scroll ? '직접 부여 재료' : '제작 재료'}
                </h3>
                {marketTime}
              </div>
              <Button type="button" size="sm" variant="ghost" onClick={resetPrices}>
                <RefreshIcon className="size-icon-sm" /> 시세로 초기화
              </Button>
            </div>
            <MaterialTable parts={result.materials} {...controls} />
            {result.beadMaterials.length > 0 && (
              <div className="mt-2 flex flex-col gap-2">
                <h3 className="m-0 text-sm font-semibold">보주 추가 재료</h3>
                <MaterialTable parts={result.beadMaterials} {...controls} />
              </div>
            )}
            <dl className="m-0 grid gap-2 border-t border-line-strong pt-3 [&>div:first-child>dt]:text-sm [&>div:first-child>dt]:font-semibold [&>div:first-child>dt]:text-fg">
              <Metric label="재료비 합계" value={materialCost} />
              {!scroll && result.totalOutput !== 1 && (
                <Metric label="개당 기대 원가" value={result.unitCost} />
              )}
            </dl>
          </div>
          <div className="flex flex-col gap-3 border-t border-line pt-4">
            {output ? (
              <div className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-2">
                <ProfessionItemTooltip item={output} side="left">
                  <span
                    tabIndex={output.neopleItemId ? 0 : undefined}
                    className="focus-ring-inset flex min-w-0 items-center gap-2 rounded-control font-medium"
                  >
                    <ProfessionIcon item={output} />
                    <span>완제품 개당 가격</span>
                  </span>
                </ProfessionItemTooltip>
                <UnitPrice item={output} auctionOnly {...controls} />
              </div>
            ) : (
              <>
                <Amount
                  label="몬스터 카드 단가"
                  value={options.cardPrice}
                  change={changeCardPrice}
                />
                <Amount label="보주 판매가" value={options.orbSellPrice} change={changeOrbPrice} />
              </>
            )}
            {options.useAbelloExchange && (
              <div className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-2">
                <ProfessionItemTooltip item={cube} side="left">
                  <span
                    tabIndex={cube.neopleItemId ? 0 : undefined}
                    className="focus-ring-inset flex min-w-0 items-center gap-2 rounded-control font-medium"
                  >
                    <ProfessionIcon item={cube} />
                    <span className={professionItemNameClass(cube)}>{cube.name}</span>
                  </span>
                </ProfessionItemTooltip>
                <UnitPrice item={cube} {...controls} />
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
