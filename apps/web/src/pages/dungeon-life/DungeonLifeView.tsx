import { formatNumber } from '@dfragon/lib/number-format'
import {
  CheckIcon,
  ChevronRightIcon,
  CloseIcon,
  Collapsible,
  IconButton,
  Tabs,
  Tooltip
} from '@dfragon/ui'
import { useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { ItemName } from '#entities/character'
import { BottomSheet } from '#shared/ui/BottomSheet'
import { RecipeColumns } from '#shared/ui/RecipeColumns'
import { RecipeSearch } from '#shared/ui/RecipeSearch'
import {
  RecipeGroupHeading,
  RecipeTile,
  RecipeTiles,
  type RecipeTooltip,
  RecipeTooltipTrigger
} from '#shared/ui/RecipeTiles'
import { StateMessage } from '#shared/ui/StateMessage'
import type { DungeonLifeCatalog, DungeonLifeRecipe } from './catalog'
import { CatalogSelect } from './CatalogSelect'
import { CropEfficiency } from './CropEfficiency'
import { EntryDetails, SalePrice } from './EntryDetails'
import {
  buildEntries,
  COSTUMES_TAB,
  CROPS_TAB,
  type Entries,
  type Entry,
  formatLimit,
  groupOf,
  MATERIALS_TAB,
  matchesEntry,
  normalizeSearch,
  OBJECTS_TAB,
  SHOP_TAB,
  SOURCE_OPTIONS,
  TAB_LABELS
} from './entries'
import { ItemLabel } from './ItemLabel'

const NARROW_QUERY = '(width < 768px)'
const TAB_ORDER = [
  COSTUMES_TAB,
  ...Array.from(TAB_LABELS.keys()).filter((tab) => tab !== COSTUMES_TAB)
]

function subscribeNarrow(onChange: () => void) {
  const query = window.matchMedia(NARROW_QUERY)

  query.addEventListener('change', onChange)

  return () => query.removeEventListener('change', onChange)
}

function isNarrowScreen() {
  return window.matchMedia(NARROW_QUERY).matches
}

function isServerNarrow() {
  return false
}

function filterOptions(options: Iterable<string>, allLabel: string) {
  return [
    { value: '', label: allLabel },
    ...Array.from(new Set(options), (value) => ({ value, label: value }))
  ]
}

function CatalogTools({
  tab,
  all,
  count,
  search,
  group,
  source,
  onSearch,
  onGroup,
  onSource
}: {
  tab: number
  all: Entry[]
  count: number
  search: string
  group: string
  source: string
  onSearch: (key: string) => void
  onGroup: (key: string) => void
  onSource: (key: string) => void
}) {
  const isShop = tab === SHOP_TAB
  const isCatalog = tab === MATERIALS_TAB
  const groups = filterOptions(all.map(groupOf), isShop ? 'NPC 전체' : '분류 전체')
  const sourceOptions = isShop
    ? filterOptions(
        all.flatMap((entry) => (entry.kind === 'offer' ? [entry.offer.group] : [])),
        '품목 전체'
      )
    : filterOptions(SOURCE_OPTIONS, '획득처 전체')

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
      <RecipeSearch
        className="basis-full md:basis-[12rem]"
        placeholder={tab === COSTUMES_TAB ? '옷, NPC 검색' : undefined}
        value={search}
        onChange={onSearch}
      />
      {(isShop || isCatalog) && (
        <>
          <CatalogSelect
            label={isShop ? '판매 NPC' : '분류'}
            items={groups}
            value={group}
            onChange={onGroup}
          />
          <CatalogSelect
            label={isShop ? '품목' : '획득처'}
            items={sourceOptions}
            value={source}
            onChange={onSource}
          />
        </>
      )}
      <span className="ml-auto text-xs text-fg-muted max-md:hidden">{formatNumber(count)}개</span>
    </div>
  )
}

function CostumeTileContent({
  entry,
  catalog,
  selected
}: {
  entry: Extract<Entry, { kind: 'recipe' }>
  catalog: DungeonLifeCatalog
  selected: boolean
}) {
  const item = entry.item

  const costume = item.anim !== undefined ? catalog.costumes[item.anim] : undefined

  return (
    <>
      {costume && (
        <img
          className="h-[6rem] max-w-full object-contain object-bottom [image-rendering:pixelated]"
          src={costume}
          alt=""
        />
      )}
      <ItemName
        name={item.npc ? item.name.replace(` ${item.npc}`, '') : item.name}
        rarity={item.rarity}
      />
      {selected && (
        <CheckIcon className="pointer-events-none absolute top-1 right-1 size-icon-sm rounded-badge bg-signal text-on-signal" />
      )}
    </>
  )
}

function RecipeDescriptionTooltip({
  id,
  recipe,
  entries
}: {
  id: string
  recipe: DungeonLifeRecipe
  entries: Entries
}) {
  const description =
    recipe.desc?.trim() ||
    entries.materialByName.get(recipe.name)?.item.desc.trim() ||
    recipe.effect?.text?.trim() ||
    (recipe.npc ? `${recipe.npc} 착용` : '')

  return (
    <Tooltip.Popup id={id} side="right" role="tooltip" data-pointer-transparent>
      <div className="flex w-[13rem] flex-col gap-1 p-1 whitespace-normal">
        <ItemName name={recipe.name} rarity={recipe.rarity} />
        {description && <span className="whitespace-pre-line">{description}</span>}
      </div>
    </Tooltip.Popup>
  )
}

function EntryButton({
  entry,
  catalog,
  entries,
  selected,
  onPick,
  buttonRef,
  tooltip,
  narrow
}: {
  entry: Entry
  catalog: DungeonLifeCatalog
  entries: Entries
  selected: boolean
  onPick: (entry: Entry) => void
  buttonRef: (button: HTMLButtonElement | null) => void
  tooltip: RecipeTooltip | undefined
  narrow: boolean
}) {
  const rowStyle =
    'flex min-h-row w-full items-center justify-between gap-2 border-b border-line px-2 py-2 text-left'

  const tileStyle =
    'relative flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-control border border-line p-2'

  const selectedStyle =
    'aria-pressed:border-signal aria-pressed:bg-inset aria-pressed:shadow-selected'

  function select() {
    onPick(entry)
  }

  if (entry.kind === 'recipe' && entry.tab !== COSTUMES_TAB) {
    const { item } = entry
    const src =
      item.pic && Object.hasOwn(catalog.pics, item.pic) ? catalog.pics[item.pic] : undefined
    const showName = entry.tab === OBJECTS_TAB || src === undefined

    return (
      <li className="relative min-w-0">
        <RecipeTile
          ref={selected ? buttonRef : undefined}
          aria-label={entry.item.name}
          aria-pressed={selected}
          aria-haspopup={narrow ? 'dialog' : undefined}
          tooltip={tooltip}
          recipeKey={entry.item.name}
          className="scroll-mt-(--site-sticky-top) flex-col gap-1 px-1 text-xs"
          onClick={select}
        >
          {src && (
            <img
              className="size-game-icon rounded-icon object-contain [image-rendering:pixelated]"
              src={src}
              alt=""
            />
          )}
          {showName && <ItemName name={item.name} rarity={item.rarity} />}
        </RecipeTile>
      </li>
    )
  }

  const button = (
    <button
      type="button"
      ref={selected ? buttonRef : undefined}
      className={`focus-ring-inset scroll-mt-(--site-sticky-top) cursor-pointer text-xs transition-colors hover:bg-surface ${entry.kind === 'recipe' ? tileStyle : rowStyle} ${selectedStyle}`}
      aria-label={entry.item.name}
      aria-pressed={selected}
      aria-haspopup={narrow ? 'dialog' : undefined}
      onClick={select}
    >
      {entry.kind === 'recipe' && (
        <CostumeTileContent entry={entry} catalog={catalog} selected={selected} />
      )}
      {entry.kind === 'material' && (
        <>
          <span className="grid min-w-0 gap-1">
            <ItemLabel item={entry.item} pics={catalog.pics} />
            <span className="text-xs text-fg-muted">
              {entry.item.src.join(', ') || entry.item.group}
            </span>
          </span>
          <ChevronRightIcon className="size-icon-sm shrink-0 text-fg-muted" />
        </>
      )}
      {entry.kind === 'offer' && (
        <>
          <ItemLabel item={entry.item} pics={catalog.pics} />
          <span className="grid shrink-0 gap-1 text-right">
            <span>
              <SalePrice item={entry.item} entries={entries} catalog={catalog} />
            </span>
            {entry.item.limit && (
              <span className="text-fg-muted">{formatLimit(entry.item.limit)}</span>
            )}
          </span>
        </>
      )}
    </button>
  )

  if (entry.kind === 'recipe') {
    return (
      <RecipeTooltipTrigger tooltip={tooltip} recipeKey={entry.item.name}>
        {button}
      </RecipeTooltipTrigger>
    )
  }

  return button
}

export function DungeonLifeView({ catalog }: { catalog: DungeonLifeCatalog }) {
  const entries = useMemo(() => buildEntries(catalog), [catalog])
  const narrow = useSyncExternalStore(subscribeNarrow, isNarrowScreen, isServerNarrow)
  const [tab, setTab] = useState<number>(COSTUMES_TAB)
  const [search, setSearch] = useState('')
  const [group, setGroup] = useState('')
  const [source, setSource] = useState('')
  const [closedGroups, setClosedGroups] = useState<ReadonlySet<string>>(() => new Set())
  const [picked, setPicked] = useState<Entry>()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [tooltip] = useState(() => Tooltip.createHandle<string>())
  const tooltipId = useId()
  const [activeTriggerId, setActiveTriggerId] = useState<string>()
  const tabList = useRef<HTMLDivElement>(null)
  const cropsTab = useRef<HTMLButtonElement>(null)
  const sheetScroll = useRef<HTMLDivElement>(null)
  const listScroll = useRef<HTMLDivElement>(null)
  const detailScroll = useRef<HTMLElement>(null)
  const selectedButton = useRef<HTMLButtonElement>(null)
  const revealTarget = useRef<{ entry: Entry; focus: boolean }>(undefined)
  const all = entries.entries.filter((entry) => entry.tab === tab)
  const query = normalizeSearch(search)
  const hasFilters = tab === MATERIALS_TAB || tab === SHOP_TAB
  const visible = all.filter((entry) =>
    matchesEntry(entry, query, hasFilters ? group : '', hasFilters ? source : '')
  )
  const byGroup = Map.groupBy(visible, groupOf)
  const visibleEntries = visible.filter((entry) => !closedGroups.has(groupOf(entry)))
  const initialSelection = narrow ? undefined : visibleEntries[0]
  const selected = picked && visibleEntries.includes(picked) ? picked : initialSelection
  const hasRecipeTiles = tab < COSTUMES_TAB
  const tileTooltip = narrow ? undefined : { handle: tooltip, id: tooltipId, activeTriggerId }

  useLayoutEffect(() => {
    const list = tabList.current

    if (!narrow || !list) {
      return
    }

    const button = list.querySelector('[role="tab"][aria-selected="true"]')

    if (!button) {
      return
    }

    const revealTab = () => {
      const listBounds = list.getBoundingClientRect()
      const buttonBounds = button.getBoundingClientRect()

      if (buttonBounds.left < listBounds.left) {
        list.scrollLeft += buttonBounds.left - listBounds.left
      } else if (buttonBounds.right > listBounds.right) {
        list.scrollLeft += buttonBounds.right - listBounds.right
      }
    }

    revealTab()
    window.addEventListener('resize', revealTab)

    return () => window.removeEventListener('resize', revealTab)
  }, [narrow, tab])

  function changeTooltip(open: boolean, { trigger }: { trigger: Element | undefined }) {
    setActiveTriggerId(open ? trigger?.id : undefined)
  }

  function renderRecipeTooltip({ payload }: { payload: string | undefined }) {
    const entry = payload !== undefined ? entries.recipeByName.get(payload) : undefined

    if (entry === undefined || activeTriggerId === undefined) {
      return null
    }

    return <RecipeDescriptionTooltip id={tooltipId} recipe={entry.item} entries={entries} />
  }

  function switchTab(next: number, target?: Entry) {
    setTab(next)
    setSearch('')
    setGroup(target?.kind === 'offer' ? target.offer.seller : '')
    setSource('')
    setClosedGroups(new Set())

    // 작물 효율로 이동하면 재료 목록이 사라져도 시트가 닫히는 동안 선택한 재료를 표시한다.
    if (next !== CROPS_TAB || !narrow || !sheetOpen) {
      setPicked(target)
    }

    setSheetOpen(target !== undefined && narrow)
    listScroll.current?.scrollTo?.({ top: 0 })
    detailScroll.current?.scrollTo?.({ top: 0 })
  }

  function resetList() {
    setPicked(undefined)
    setSheetOpen(false)
    setClosedGroups(new Set())
    listScroll.current?.scrollTo?.({ top: 0 })
    detailScroll.current?.scrollTo?.({ top: 0 })
  }

  function openEntry(entry: Entry) {
    revealTarget.current = { entry, focus: !narrow }
    switchTab(entry.tab, entry)
  }

  function pick(entry: Entry) {
    setPicked(entry)
    setSheetOpen(narrow)
    detailScroll.current?.scrollTo?.({ top: 0 })
  }

  function setSelectedButton(button: HTMLButtonElement | null) {
    selectedButton.current = button

    const target = revealTarget.current

    if (button && target && target.entry === selected) {
      revealTarget.current = undefined
      button.scrollIntoView?.({ block: 'nearest' })

      if (target.focus) {
        button.focus({ preventScroll: true })
      }
    }
  }

  function restoreSheetFocus() {
    if (tab === CROPS_TAB && cropsTab.current) {
      cropsTab.current.scrollIntoView?.({ block: 'nearest' })

      return cropsTab.current
    }

    if (selectedButton.current) {
      return selectedButton.current
    }

    return false
  }

  function toggleGroup(name: string) {
    const next = new Set(closedGroups)

    if (!next.delete(name)) {
      next.add(name)
    }

    setClosedGroups(next)
  }

  function moveCostume(step: number) {
    const next = visibleEntries.at(
      (position + step + visibleEntries.length) % visibleEntries.length
    )

    if (next) {
      sheetScroll.current?.scrollTo?.({ top: 0 })
      revealTarget.current = { entry: next, focus: false }
      setPicked(next)
    }
  }

  function switchTabOnly(next: number) {
    switchTab(next)
  }

  function changeSearch(next: string) {
    setSearch(next)
    resetList()
  }

  function changeGroup(next: string) {
    setGroup(next)
    resetList()
  }

  function changeSource(next: string) {
    setSource(next)
    resetList()
  }

  function openCrops() {
    switchTab(CROPS_TAB)
  }

  function previousCostume() {
    moveCostume(-1)
  }

  function nextCostume() {
    moveCostume(1)
  }

  function dismissSheet() {
    setSheetOpen(false)
  }

  const position = selected ? visibleEntries.indexOf(selected) : 0
  const detailEntry = narrow && tab === CROPS_TAB ? picked : selected
  const details = detailEntry && (
    <EntryDetails
      entry={detailEntry}
      details={{ catalog, entries, openEntry, openCrops }}
      gallery={{
        index: position,
        count: visibleEntries.length,
        previous: previousCostume,
        next: nextCostume
      }}
    />
  )

  return (
    <Tabs.Root value={tab} onValueChange={switchTabOnly}>
      <h1 className="sr-only">던전앤라이프</h1>
      <Tabs.List ref={tabList} aria-label="던전앤라이프">
        {TAB_ORDER.map((value) => (
          <Tabs.Tab
            key={value}
            value={value}
            render={
              value === CROPS_TAB ? (
                <button ref={cropsTab} className="scroll-mt-(--site-sticky-top)" />
              ) : undefined
            }
          >
            {TAB_LABELS[value]}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      <Tabs.Panel value={tab} key={tab}>
        {tab === CROPS_TAB ? (
          <CropEfficiency
            catalog={catalog}
            entries={entries}
            openEntry={openEntry}
            compact={narrow}
          />
        ) : (
          <>
            <CatalogTools
              tab={tab}
              all={all}
              count={visible.length}
              group={group}
              source={source}
              search={search}
              onSearch={changeSearch}
              onGroup={changeGroup}
              onSource={changeSource}
            />
            {tab <= COSTUMES_TAB && !narrow && (
              <Tooltip.Root handle={tooltip} disableHoverablePopup onOpenChange={changeTooltip}>
                {renderRecipeTooltip}
              </Tooltip.Root>
            )}
            <RecipeColumns
              listLabel="아이템 목록"
              listRef={listScroll}
              detailsLabel="아이템 상세"
              detailsRef={detailScroll}
              details={!narrow && details}
            >
              {Array.from(byGroup, ([name, groupEntries]) => {
                const expanded = !closedGroups.has(name)

                function toggle() {
                  toggleGroup(name)
                }

                const buttons = groupEntries.map((entry) => (
                  <EntryButton
                    key={
                      entry.kind === 'offer'
                        ? `${entry.offer.group}-${entry.item.name}`
                        : entry.item.name
                    }
                    entry={entry}
                    catalog={catalog}
                    entries={entries}
                    selected={entry === selected}
                    onPick={pick}
                    buttonRef={setSelectedButton}
                    tooltip={tileTooltip}
                    narrow={narrow}
                  />
                ))

                return (
                  <Collapsible.Root
                    key={name}
                    render={<section />}
                    open={expanded}
                    onOpenChange={toggle}
                  >
                    <RecipeGroupHeading name={name} count={groupEntries.length} />
                    <Collapsible.Panel inert={!expanded}>
                      {hasRecipeTiles ? (
                        <RecipeTiles label={`${name} 제작법`} showNames={tab === OBJECTS_TAB}>
                          {buttons}
                        </RecipeTiles>
                      ) : (
                        <div
                          className={
                            tab === COSTUMES_TAB
                              ? 'grid grid-cols-3 gap-2 pt-2 xl:grid-cols-6'
                              : 'grid gap-1 pt-2'
                          }
                        >
                          {buttons}
                        </div>
                      )}
                    </Collapsible.Panel>
                  </Collapsible.Root>
                )
              })}
              {visible.length === 0 && (
                <StateMessage kind="empty">검색 결과가 없습니다.</StateMessage>
              )}
            </RecipeColumns>
          </>
        )}
      </Tabs.Panel>
      {narrow && (
        <BottomSheet
          open={sheetOpen && selected !== undefined}
          title={TAB_LABELS[detailEntry?.tab ?? tab] ?? '아이템 상세'}
          onOpenChange={setSheetOpen}
          finalFocus={restoreSheetFocus}
          popupRef={sheetScroll}
          titleActions={
            <IconButton size="sm" aria-label="닫기" icon={<CloseIcon />} onClick={dismissSheet} />
          }
        >
          {details}
        </BottomSheet>
      )}
    </Tabs.Root>
  )
}
