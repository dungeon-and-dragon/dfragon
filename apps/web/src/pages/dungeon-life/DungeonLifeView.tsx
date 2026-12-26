import {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  ChipGroup,
  CloseIcon,
  IconButton,
  SearchIcon,
  Tabs,
  TextField,
  TextFieldInput
} from '@dfragon/ui'
import { type ChangeEvent, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { ItemName } from '#entities/character'
import { BottomSheet } from '#shared/ui/BottomSheet'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { StateMessage } from '#shared/ui/StateMessage'
import type { DungeonLifeCatalog } from './catalog'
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
  SHOP_TAB,
  SOURCE_OPTIONS,
  TAB_LABELS
} from './entries'
import { ItemLabel } from './ItemLabel'

const NARROW_QUERY = '(width < 768px)'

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

function allGroupLabel(tab: number): string {
  if (tab === SHOP_TAB) {
    return 'NPC 전체'
  }

  if (tab === MATERIALS_TAB) {
    return '분류 전체'
  }

  return '전체'
}

function groupLayout(tab: number): string {
  if (tab === COSTUMES_TAB) {
    return 'grid grid-cols-3 gap-2 xl:grid-cols-6'
  }

  if (tab < MATERIALS_TAB) {
    return 'grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2'
  }

  return 'grid gap-1'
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
  const groups = filterOptions(all.map(groupOf), allGroupLabel(tab))
  const sourceOptions = isShop
    ? filterOptions(
        all.flatMap((entry) => (entry.kind === 'offer' ? [entry.offer.group] : [])),
        '품목 전체'
      )
    : filterOptions(SOURCE_OPTIONS, '획득처 전체')

  function updateSearch(event: ChangeEvent<HTMLInputElement>) {
    onSearch(event.currentTarget.value)
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
      <div className="relative min-w-0 basis-full md:basis-[12rem] [&_input]:pl-8">
        <TextField size="sm">
          <TextFieldInput
            type="search"
            aria-label="이름 검색"
            placeholder={tab === COSTUMES_TAB ? '옷, NPC 검색' : '이름 검색'}
            value={search}
            onChange={updateSearch}
          />
        </TextField>
        <SearchIcon className="pointer-events-none absolute top-2 left-2 size-icon-sm text-fg-muted" />
      </div>
      {isShop || isCatalog ? (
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
      ) : (
        groups.length > 2 && (
          <SegmentedChips>
            <ChipGroup
              aria-label={tab === COSTUMES_TAB ? '착용 NPC' : '분류'}
              items={groups}
              value={group}
              onValueChange={onGroup}
            />
          </SegmentedChips>
        )
      )}
      <span className="ml-auto text-xs text-fg-muted max-md:hidden">{count}개</span>
    </div>
  )
}

function TileContent({
  entry,
  catalog,
  selected
}: {
  entry: Extract<Entry, { kind: 'recipe' }>
  catalog: DungeonLifeCatalog
  selected: boolean
}) {
  const item = entry.item

  if (entry.tab !== COSTUMES_TAB) {
    const src =
      item.pic && Object.hasOwn(catalog.pics, item.pic) ? catalog.pics[item.pic] : undefined

    return (
      <>
        {src && (
          <img
            className="size-game-icon object-contain [image-rendering:pixelated]"
            src={src}
            alt=""
          />
        )}
        <ItemName name={item.name} rarity={item.rarity} />
      </>
    )
  }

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
        <CheckIcon className="pointer-events-none absolute top-1 right-1 size-icon-sm rounded-control bg-signal text-on-signal" />
      )}
    </>
  )
}

function EntryButton({
  entry,
  catalog,
  entries,
  selected,
  onPick,
  buttonRef
}: {
  entry: Entry
  catalog: DungeonLifeCatalog
  entries: Entries
  selected: boolean
  onPick: (entry: Entry) => void
  buttonRef: (button: HTMLButtonElement | null) => void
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

  return (
    <button
      type="button"
      ref={selected ? buttonRef : undefined}
      className={`focus-ring-inset scroll-mt-(--site-sticky-top) cursor-pointer text-xs hover:bg-surface ${entry.kind === 'recipe' ? tileStyle : rowStyle} ${selectedStyle}`}
      aria-label={entry.item.name}
      aria-pressed={selected}
      onClick={select}
    >
      {entry.kind === 'recipe' && (
        <TileContent entry={entry} catalog={catalog} selected={selected} />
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
}

export function DungeonLifeView({ catalog }: { catalog: DungeonLifeCatalog }) {
  const entries = useMemo(() => buildEntries(catalog), [catalog])
  const narrow = useSyncExternalStore(subscribeNarrow, isNarrowScreen, isServerNarrow)
  const [tab, setTab] = useState<number>(CROPS_TAB)
  const [search, setSearch] = useState('')
  const [group, setGroup] = useState('')
  const [source, setSource] = useState('')
  const [closedGroups, setClosedGroups] = useState<ReadonlySet<string>>(() => new Set())
  const [picked, setPicked] = useState<Entry>()
  const [sheetOpen, setSheetOpen] = useState(false)
  const cropsTab = useRef<HTMLButtonElement>(null)
  const sheetScroll = useRef<HTMLDivElement>(null)
  const listScroll = useRef<HTMLDivElement>(null)
  const detailScroll = useRef<HTMLElement>(null)
  const selectedButton = useRef<HTMLButtonElement>(null)
  const revealTarget = useRef<{ entry: Entry; focus: boolean }>(undefined)
  const all = entries.entries.filter((entry) => entry.tab === tab)
  const query = normalizeSearch(search)
  const visible = all.filter((entry) => matchesEntry(entry, query, group, source))
  const byGroup = Map.groupBy(visible, groupOf)
  const visibleEntries = visible.filter((entry) => !closedGroups.has(groupOf(entry)))
  const initialSelection = narrow ? undefined : visibleEntries[0]
  const selected = picked && visibleEntries.includes(picked) ? picked : initialSelection
  const itemsLayout = groupLayout(tab)

  function switchTab(next: number, target?: Entry) {
    setTab(next)
    setSearch('')
    setGroup(target?.kind === 'offer' ? target.offer.seller : '')
    setSource('')
    setClosedGroups(new Set())
    setPicked(target)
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
  const details = selected && (
    <EntryDetails
      entry={selected}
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
      <Tabs.List
        aria-label="던전앤라이프"
        render={<div className="max-md:grid! max-md:grid-cols-4" />}
      >
        {TAB_LABELS.map((label, index) => (
          <Tabs.Tab
            key={label}
            value={index}
            render={
              <button
                ref={index === CROPS_TAB ? cropsTab : undefined}
                className="scroll-mt-(--site-sticky-top) max-md:justify-center max-md:px-1! max-md:text-xs!"
              />
            }
          >
            {label}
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
            <div className="md:grid md:h-[min(42rem,calc(100dvh-10rem))] md:min-h-[16rem] md:grid-cols-[minmax(0,1fr)_clamp(19rem,41%,26rem)]">
              <div
                ref={listScroll}
                className="flex min-w-0 flex-col gap-3 p-3 md:overflow-y-auto md:overscroll-y-contain"
                aria-label="아이템 목록"
                role="region"
              >
                {Array.from(byGroup, ([name, groupEntries]) => {
                  const expanded = !closedGroups.has(name)

                  function toggle() {
                    toggleGroup(name)
                  }

                  return (
                    <section key={name} className="grid gap-2">
                      <h2 className="m-0">
                        <button
                          type="button"
                          aria-expanded={expanded}
                          className="focus-ring-inset flex min-h-control-sm w-full cursor-pointer items-center justify-between gap-2 bg-surface px-2 text-sm font-semibold hover:bg-inset"
                          onClick={toggle}
                        >
                          <span className="flex items-center gap-2">
                            {name}
                            <span className="section-title-count">{groupEntries.length}개</span>
                          </span>
                          {expanded ? (
                            <ChevronUpIcon className="size-icon-sm" />
                          ) : (
                            <ChevronDownIcon className="size-icon-sm" />
                          )}
                        </button>
                      </h2>
                      {expanded && (
                        <div className={itemsLayout}>
                          {groupEntries.map((entry) => (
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
                            />
                          ))}
                        </div>
                      )}
                    </section>
                  )
                })}
                {visible.length === 0 && (
                  <StateMessage kind="empty">검색 결과가 없습니다.</StateMessage>
                )}
              </div>
              {!narrow && selected && (
                <aside
                  ref={detailScroll}
                  aria-label="아이템 상세"
                  className="min-w-0 overflow-y-auto overscroll-y-contain border-l border-line bg-surface"
                >
                  {details}
                </aside>
              )}
            </div>
          </>
        )}
      </Tabs.Panel>
      {narrow && (
        <BottomSheet
          open={sheetOpen && selected !== undefined}
          title={TAB_LABELS[tab] ?? '아이템 상세'}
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
