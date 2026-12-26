import type { ProfessionCatalogItem, ProfessionCatalogRecipe } from '@dfragon/lib/professions'
import {
  Button,
  ChipGroup,
  IconButton,
  MinusIcon,
  PlusIcon,
  RefreshIcon,
  StatusChip
} from '@dfragon/ui'
import { type ChangeEvent, type KeyboardEvent, type ReactNode, useId, useState } from 'react'
import { calculateRecipe, type CraftOptions, type MaterialCost } from '#entities/profession'
import { FavoriteStarButton } from '#shared/ui/FavoriteStarButton'
import { RelativeTime } from '#shared/ui/RelativeTime'
import { gold } from './gold'
import { MarketPrice, ProfessionIcon, RecipeIcon } from './price'
import { CraftComparison, Metric, SaleProfit } from './RecipeCostSummary'
import { materialRecipe, PROFESSIONS, type RecipeNavigation } from './recipeNavigation'
import { recipeDisplayName } from './recipePresentation'

const SOURCES = { auction: null, npc: 'NPC', manual: '직접 입력', abello: '아벨로' }
const METHODS = [
  { value: 'buy', label: '구매' },
  { value: 'craft', label: '직작' }
] as const
const DIGITS = /^\d+$/
const quantityText = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 })

function Amount({
  label,
  name = label,
  value,
  suggestedPrice,
  change,
  min = 0,
  step = false,
  placeholder = min ? '1' : '—'
}: {
  label: string
  name?: string
  value?: number
  suggestedPrice?: number | null
  change: (value?: number) => void
  min?: number
  step?: boolean
  placeholder?: string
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
      className={`field-inline h-control-sm min-w-0 px-2 text-sm tabular-nums ${step ? 'w-[5.5rem] text-center' : 'w-[7.5rem] text-right'} ${!step && value !== undefined ? 'bg-control font-semibold text-signal' : 'text-fg'}`}
      inputMode="numeric"
      aria-label={name}
      placeholder={placeholder}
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <div className="flex items-center gap-1">
          <IconButton
            type="button"
            size="sm"
            aria-label={name + ' 줄이기'}
            icon={<MinusIcon />}
            disabled={count === min}
            onClick={decreaseCount}
          />
          {input}
          <IconButton
            type="button"
            size="sm"
            aria-label={name + ' 늘리기'}
            icon={<PlusIcon />}
            disabled={count === Number.MAX_SAFE_INTEGER}
            onClick={increaseCount}
          />
        </div>
      </div>
    )
  }

  return (
    <label className="flex min-w-0 max-w-full items-center justify-self-end gap-x-2 gap-y-1 whitespace-nowrap text-xs text-fg-muted">
      {label}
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
  label,
  method,
  children,
  options,
  failed,
  update
}: Adjustments & {
  item: ProfessionCatalogItem
  label: ReactNode
  method?: ReactNode
  children?: ReactNode
}) {
  const { manualPricesByItemKey, prices } = options
  const price = prices[item.key]
  const auctionPrice = price?.status === 'ok' ? price.unitPrice : null
  const suggestedPrice = auctionPrice ?? item.npcGoldPrice
  const manualPrice = manualPricesByItemKey?.[item.key]
  const showMarketPrice = (item.tradeable || item.npcGoldPrice === null) && price?.status !== 'ok'

  function changePrice(value?: number) {
    const next = withValue(manualPricesByItemKey, item.key, value)
    update({ manualPricesByItemKey: next })
  }

  return (
    <div
      className={
        children
          ? 'col-span-full grid grid-cols-subgrid items-center gap-y-2 @max-[624px]:[&>label]:col-start-2 @max-[624px]:[&>label]:row-start-2'
          : 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 @min-[624px]:grid-cols-[minmax(0,1fr)_7rem_7rem] @min-[800px]:grid-cols-[minmax(0,1fr)_9.5rem_11.5rem] @min-[800px]:gap-x-3'
      }
    >
      <div
        className={
          children
            ? 'contents @min-[624px]:col-[1/-3] @min-[624px]:grid @min-[624px]:min-w-0 @min-[624px]:grid-cols-subgrid @min-[624px]:items-center @min-[624px]:gap-y-2'
            : 'min-w-0'
        }
      >
        <div
          className={
            children
              ? 'flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 @max-[624px]:col-start-1 @max-[624px]:row-start-1 @min-[624px]:col-span-3 @min-[624px]:grid @min-[624px]:grid-cols-subgrid'
              : 'flex min-w-0 flex-wrap items-center gap-2'
          }
        >
          {label}
          {item.npcGoldPrice !== null && (
            <span className="col-span-full basis-full text-xs tabular-nums text-fg-muted">
              NPC {gold(item.npcGoldPrice)}
            </span>
          )}
          {showMarketPrice && (
            <span className="col-span-full basis-full text-xs text-fg-muted">
              <MarketPrice item={item} price={price} failed={failed} />
            </span>
          )}
        </div>
        {method && (
          <div className="@max-[624px]:col-start-1 @max-[624px]:row-start-2">{method}</div>
        )}
      </div>
      <Amount
        label="단가"
        name={item.name + ' 단가'}
        placeholder="단가 입력"
        suggestedPrice={suggestedPrice}
        value={manualPrice}
        change={changePrice}
      />
      {children}
    </div>
  )
}

type MaterialControls = Adjustments & { navigation: RecipeNavigation }

function Materials({
  parts,
  nested,
  ...controls
}: MaterialControls & { parts: MaterialCost[]; nested?: boolean }) {
  return (
    <ul
      className={
        nested
          ? 'col-span-full m-0 mt-3 grid list-none grid-cols-subgrid border-0 border-l border-solid border-line-strong p-0 pl-3'
          : 'm-0 grid list-none grid-cols-[minmax(0,1fr)_7.5rem] gap-x-2 p-0 @min-[624px]:grid-cols-[minmax(0,max-content)_max-content_minmax(0,1fr)_7.5rem_7rem_7rem] @min-[800px]:gap-x-3 @min-[800px]:grid-cols-[minmax(0,max-content)_max-content_minmax(0,1fr)_7.5rem_9.5rem_11.5rem]'
      }
    >
      {parts.map((part, i) => (
        <Material key={part.item.key + ':' + i} part={part} {...controls} />
      ))}
    </ul>
  )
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

  const label = (
    <>
      <div className="flex min-w-0 max-w-[15rem] flex-1 items-center gap-2">
        <ProfessionIcon item={item} />
        {target ? (
          <button
            type="button"
            aria-label={`${item.name} (${PROFESSIONS[target.profession]} 제작법으로 이동)`}
            className="focus-ring-inset cursor-pointer border-0 bg-transparent p-0 text-left font-sans text-sm font-semibold wrap-anywhere text-signal hover:text-signal-hover"
            onClick={openMaterial}
          >
            {item.name}
          </button>
        ) : (
          <strong className="wrap-anywhere">{item.name}</strong>
        )}
      </div>
      <span className="min-w-0 text-right text-xs tabular-nums wrap-anywhere text-fg-muted @min-[624px]:whitespace-nowrap">
        × {quantityText.format(quantity)}
      </span>
    </>
  )

  const methodControl = canCraft && (
    <ChipGroup
      aria-label={item.name + ' 조달 방식'}
      items={METHODS}
      value={override === 'auto' ? method : override}
      onValueChange={changeMethod}
    />
  )

  return (
    <li className="col-span-full grid grid-cols-subgrid border-0 border-t border-solid border-line py-2">
      <UnitPrice {...controls} item={item} label={label} method={methodControl}>
        <span className="flex flex-wrap items-center justify-end gap-2 text-right wrap-anywhere tabular-nums @max-[624px]:col-start-2 @max-[624px]:row-start-1">
          {source && <StatusChip tone="neutral">{source}</StatusChip>}
          <strong>{gold(cost)}</strong>
        </span>
      </UnitPrice>
      {method === 'buy' && purchase.source === 'abello' && (
        <div className="col-span-full mt-2 flex flex-wrap items-center gap-2">
          <span>
            교환 {purchase.exchangeQuantity}개 × {gold(purchase.unitPrice)}
          </span>
          {purchase.excessQuantity > 0 && (
            <StatusChip tone="warning">일일 한도 초과 {purchase.excessQuantity}개</StatusChip>
          )}
        </div>
      )}
      {children.length > 0 && <Materials nested parts={children} {...controls} />}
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

function resetDetailScroll(detail: HTMLElement | null) {
  const scrollContainer = detail?.parentElement

  if (scrollContainer) {
    scrollContainer.scrollTop = 0
  }
}

export function RecipeDetails({
  recipe,
  favorite,
  onToggleFavorite,
  ...controls
}: MaterialControls & {
  recipe: ProfessionCatalogRecipe
  favorite: boolean
  onToggleFavorite: () => void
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
    <section
      ref={resetDetailScroll}
      aria-label={recipe.name + ' 상세'}
      className="@container flex min-w-0 flex-col gap-4 p-4"
    >
      <header className="flex items-center gap-3">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-control border border-line bg-canvas">
          <RecipeIcon recipe={recipe} items={items} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-x-2 text-xs text-fg-muted">
            <span>{PROFESSIONS[recipe.profession]}</span>
            <span>Lv. {recipe.requiredLevel}</span>
          </div>
          <h2 className="m-0 text-xl font-semibold wrap-anywhere">{title}</h2>
        </div>
        <span className="shrink-0 [&>button[aria-pressed=true]]:text-fg-warning">
          <FavoriteStarButton
            favorite={favorite}
            label={`${title} 즐겨찾기 ${favorite ? '해제' : '추가'}`}
            onClick={onToggleFavorite}
          />
        </span>
      </header>
      {scroll ? (
        <dl className="m-0 grid grid-cols-3 gap-2 rounded-panel bg-surface p-3" aria-live="polite">
          <Metric label="직접 부여" value={result.directCost} />
          <Metric label="보주 추가 재료" value={result.beadCost} />
          <Metric label="보주 제작" value={result.craftCost} />
        </dl>
      ) : (
        <CraftComparison result={result} />
      )}
      <Amount label="제작 횟수" min={1} step value={amount} change={setAmount} />
      <div className="flex flex-col gap-2 border-0 border-t border-solid border-line pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <h3 className="m-0 text-sm">단가</h3>
            {marketTime}
          </div>
          <Button type="button" size="sm" variant="ghost" onClick={resetPrices}>
            <RefreshIcon className="size-icon-sm" /> 시세로 초기화
          </Button>
        </div>
        {output ? (
          <UnitPrice
            {...controls}
            item={output}
            label={
              <span className="flex min-w-0 items-center gap-2 font-semibold">
                <ProfessionIcon item={output} />
                <span>완제품 최저가</span>
              </span>
            }
          />
        ) : (
          <div className="flex flex-col gap-2 [&>label]:justify-between">
            <Amount label="몬스터 카드 단가" value={options.cardPrice} change={changeCardPrice} />
            <Amount label="보주 판매가" value={options.orbSellPrice} change={changeOrbPrice} />
          </div>
        )}
        {options.useAbelloExchange && <UnitPrice item={cube} label={cube.name} {...controls} />}
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="m-0 text-sm">{scroll ? '직접 부여 재료' : '제작 재료'}</h3>
        <Materials parts={result.materials} {...controls} />
      </div>
      {result.beadMaterials.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="m-0 text-sm">보주 추가 재료</h3>
          <Materials parts={result.beadMaterials} {...controls} />
        </div>
      )}
      {!scroll && (
        <dl className="m-0 flex flex-col gap-2 border-0 border-t border-solid border-line pt-3">
          <Metric label="재료비 합계" value={result.materialCost} inline />
          <Metric label="개당 기대 원가" value={result.unitCost} inline />
        </dl>
      )}
      <SaleProfit result={result} feeRate={constants.auctionFeeRate} />
    </section>
  )
}
