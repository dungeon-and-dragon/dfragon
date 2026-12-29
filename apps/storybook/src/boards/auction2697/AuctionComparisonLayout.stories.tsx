import { formatNumber } from '@dfragon/lib/number-format'
import {
  Button,
  Collapsible,
  MotionChevron,
  ItemDetailCard,
  RefreshIcon,
  Tabs,
  Tooltip
} from '@dfragon/ui'
import { cardOptionRows } from '@dfragon/lib/enchant-options'
import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  type ComponentProps,
  type UIEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from 'react'
import { EnchantLines, enchantLabelsForDisplay, ItemIcon } from '#entities/character'
import { AuctionCardPrice } from '#entities/item'
import { itemSlotName } from '#entities/ranking'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { adventureHandlers } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { boardParameters, boardViewport } from '../board-viewport'
import { contents, type Content, groups, orbs } from './auction-orbs.fixture'
import { ComparisonTable } from './ComparisonTable'
import './auction-comparison-layout.css'

type Orb = (typeof orbs)[number]
type Category = 'recommended' | 'same' | 'unknown'

const defaultDungeon: Content = 'diregie'
const defaultOrb = orbs[0]
const dungeons = contents.map(({ value, label }) => {
  const dungeonOrbs = groups[value].flatMap((id) => orbs.filter((orb) => orb.id === id))

  return { value, label, orbs: dungeonOrbs }
})

function dungeonSection(list: HTMLDivElement, dungeon: Content): HTMLElement | null {
  return list.querySelector<HTMLElement>(`[data-dungeon="${dungeon}"]`)
}

function recommendedCount(orb: Orb): number {
  if (orb.role === 'buffer') {
    return 1
  }

  return 4
}

function OrbIcon({ orb }: { orb: Orb }) {
  return <ItemIcon itemId={null} src={orb.icon} rarity={null} size="sm" />
}

function OrbEffects({ orb }: { orb: Orb }) {
  const effect = orb.effect
  const options = effect ? enchantLabelsForDisplay(effect.display, effect.skillLevel, orb.role) : []

  return <EnchantLines options={options} empty={<span className="text-fg-subtle">—</span>} />
}

function orbCardRows(effect: Orb['effect'], orb: Orb) {
  if (!effect) {
    return []
  }

  const status = effect.display.map(({ name, value }) => {
    const text = String(value)

    return { name, value: text }
  })

  const skillLevel = effect.skillLevel !== null ? String(effect.skillLevel) : null
  const reinforceSkill = skillLevel !== null ? [{ skills: [{ value: skillLevel }] }] : []

  return cardOptionRows({ enchants: [{ status, reinforceSkill }] }, orb.role)
}

function OrbTooltipCard({ orb }: { orb: Orb }) {
  const effect = orb.effect
  const item = {
    name: orb.name,
    rarity: null,
    availableLevel: null,
    typeDetail: null,
    fame: null,
    status: [],
    explain: null,
    flavorText: null
  }

  const rows = orbCardRows(effect, orb)
  const slot = itemSlotName(orb.slot)

  return <ItemDetailCard item={item} icon={<OrbIcon orb={orb} />} card={{ slots: [slot], rows }} />
}

const preventTouchTooltip: NonNullable<ComponentProps<typeof Tooltip.Root>['onOpenChange']> = (
  open,
  details
) => {
  if (open && details.reason === 'imperative-action') {
    details.cancel()
  }
}

function OrbRow({
  orb,
  dungeon,
  selected,
  onSelect
}: {
  orb: Orb
  dungeon: Content
  selected: boolean
  onSelect: (dungeon: Content, orb: Orb) => void
}) {
  const role = orb.role === 'buffer' ? '버퍼' : '딜러'

  function select(): void {
    onSelect(dungeon, orb)
  }

  return (
    <li>
      <Tooltip.Root onOpenChange={preventTouchTooltip}>
        <Tooltip.Trigger
          delay={0}
          closeDelay={0}
          render={
            <button
              type="button"
              aria-pressed={selected}
              className="orb-comparison-choice focus-ring"
              onClick={select}
            >
              <OrbIcon orb={orb} />
              <span className="grid min-w-0 gap-1">
                <span className="truncate text-sm font-semibold">{orb.name}</span>
                <span className="text-xs text-fg-muted">
                  {itemSlotName(orb.slot)}, {role}
                </span>
              </span>
            </button>
          }
        />
        <Tooltip.Popup side="right" align="start" sideOffset={8}>
          <div className="tooltip-card tooltip-item">
            <OrbTooltipCard orb={orb} />
          </div>
        </Tooltip.Popup>
      </Tooltip.Root>
    </li>
  )
}

type ComparisonLayoutProps = { startsSelected: boolean }

function ComparisonLayout({ startsSelected }: ComparisonLayoutProps) {
  const [activeDungeon, setActiveDungeon] = useState<Content>(defaultDungeon)
  const [selection, setSelection] = useState<{ dungeon: Content; orb: Orb } | null>(
    startsSelected ? { dungeon: defaultDungeon, orb: defaultOrb } : null
  )
  const [category, setCategory] = useState<Category>('recommended')
  const [expanded, setExpanded] = useState(!startsSelected)
  const [refreshing, setRefreshing] = useState(false)
  const refreshTimer = useRef<number>(undefined)
  const picker = useRef<HTMLButtonElement>(null)
  const restorePickerFocus = useRef(false)
  const orbList = useRef<HTMLDivElement>(null)
  const table = useRef<HTMLDivElement>(null)
  const [desktop] = useState(() => window.matchMedia('(width >= 768px)'))
  const [wide, setWide] = useState(desktop.matches)
  const showOptions = wide || selection === null || expanded
  const orb = selection?.orb ?? defaultOrb
  const selectedDungeon = selection?.dungeon

  useEffect(() => () => window.clearTimeout(refreshTimer.current), [])

  useLayoutEffect(() => {
    function resize() {
      setWide(desktop.matches)
    }

    desktop.addEventListener('change', resize)

    return () => desktop.removeEventListener('change', resize)
  }, [desktop])

  useLayoutEffect(() => {
    const list = orbList.current

    if (list === null || list.clientHeight === 0) {
      return
    }

    list.scrollTop = dungeonSection(list, defaultDungeon)?.offsetTop ?? 0
  }, [])

  useLayoutEffect(() => {
    const list = orbList.current

    if (!expanded || list === null || selectedDungeon === undefined) {
      return
    }

    const section = dungeonSection(list, selectedDungeon)
    const row = section?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')

    if (section && row) {
      list.scrollTop = Math.max(
        section.offsetTop,
        row.offsetTop + row.offsetHeight - list.clientHeight
      )
    }
  }, [expanded, selectedDungeon])

  useLayoutEffect(() => {
    if (restorePickerFocus.current) {
      picker.current?.focus({ preventScroll: true })
      restorePickerFocus.current = false
    }
  }, [selection])

  function scrollToFirstRow(): void {
    table.current?.scrollTo({ top: 0 })
  }

  function selectOrb(dungeon: Content, next: Orb): void {
    restorePickerFocus.current = !wide && expanded
    setSelection({ dungeon, orb: next })
    setCategory('recommended')
    setExpanded(false)
    scrollToFirstRow()
  }

  function jumpToDungeon(dungeon: Content): void {
    const list = orbList.current

    if (list !== null) {
      list.scrollTop = dungeonSection(list, dungeon)?.offsetTop ?? 0
    }
  }

  function syncDungeon(event: UIEvent<HTMLDivElement>): void {
    const list = event.currentTarget
    const current = dungeons.findLast(({ value }) => {
      const section = dungeonSection(list, value)

      return section !== null && section.offsetTop <= list.scrollTop + 1
    })

    if (current !== undefined) {
      setActiveDungeon(current.value)
    }
  }

  function changeCategory(next: unknown): void {
    if (next === 'recommended' || next === 'same' || next === 'unknown') {
      setCategory(next)
      scrollToFirstRow()
    }
  }

  function refresh(): void {
    setRefreshing(true)
    refreshTimer.current = window.setTimeout(() => setRefreshing(false), 400)
  }

  return (
    <div className="orb-comparison-board">
      <h1 className="sr-only">마부 현황</h1>
      <Collapsible.Root
        render={<section aria-label="보주 선택" />}
        className="orb-comparison-picker"
        open={showOptions}
        onOpenChange={setExpanded}
      >
        {selection !== null && (
          <Collapsible.Trigger
            ref={picker}
            type="button"
            className="orb-comparison-picker-toggle focus-ring"
          >
            <OrbIcon orb={orb} />
            <span className="min-w-0 grow truncate text-sm font-semibold">{orb.name}</span>
            <MotionChevron variant="flip" className="size-icon-sm" />
          </Collapsible.Trigger>
        )}
        <Collapsible.Panel keepMounted inert={!showOptions}>
          <div className="orb-comparison-options">
            <nav aria-label="던전 바로가기" className="orb-comparison-dungeons">
              {dungeons.map(({ value, label }) => {
                function jump(): void {
                  jumpToDungeon(value)
                }

                return (
                  <button
                    key={value}
                    type="button"
                    className="orb-comparison-dungeon-link focus-ring"
                    aria-current={activeDungeon === value ? 'location' : undefined}
                    onClick={jump}
                  >
                    {label}
                  </button>
                )
              })}
            </nav>
            <div ref={orbList} onScroll={syncDungeon} className="orb-comparison-list">
              {dungeons.map(({ value, label, orbs: dungeonOrbs }) => (
                <section key={value} data-dungeon={value} className="orb-comparison-dungeon">
                  <h2 className="orb-comparison-dungeon-title">{label}</h2>
                  <ul className="orb-comparison-orbs">
                    {dungeonOrbs.map((item) => (
                      <OrbRow
                        key={item.id}
                        orb={item}
                        dungeon={value}
                        selected={value === selectedDungeon && item.id === orb.id}
                        onSelect={selectOrb}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        </Collapsible.Panel>
      </Collapsible.Root>
      <section
        aria-label="보주 비교"
        data-selected={selection !== null}
        className="orb-comparison-results"
      >
        <div className="orb-comparison-summary">
          <div className="min-w-0">
            <h2 className="orb-comparison-title m-0 mb-1 text-xl font-semibold">{orb.name}</h2>
            <OrbEffects orb={orb} />
          </div>
          <AuctionCardPrice unitPrice={orb.unitPrice} />
        </div>
        {selection !== null && (
          <Tabs.Root
            value={category}
            onValueChange={changeCategory}
            className="orb-comparison-tabs"
          >
            <div className="orb-comparison-actions">
              <Tabs.List aria-label="비교 결과">
                <Tabs.Tab value="recommended">상승 {formatNumber(recommendedCount(orb))}</Tabs.Tab>
                <Tabs.Tab value="same">상승 없음 {formatNumber(1)}</Tabs.Tab>
                <Tabs.Tab value="unknown">비교 불가 {formatNumber(1)}</Tabs.Tab>
              </Tabs.List>
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={refreshing}
                onClick={refresh}
                aria-busy={refreshing}
              >
                <RefreshIcon
                  className={`size-icon-sm${refreshing ? ' animate-spin motion-reduce:animate-none' : ''}`}
                />
                새로고침
              </Button>
            </div>
            <Tabs.Panel value={category} ref={table} className="orb-comparison-table">
              <ComparisonTable orbId={orb.id} role={orb.role} category={category} />
            </Tabs.Panel>
          </Tabs.Root>
        )}
      </section>
    </div>
  )
}

const gradeHandler = todayGradeHandlers.grade(85)
const desktopViewport = boardViewport(1440)

const meta = {
  id: 'boards-auction-orbs-comparison-layout',
  title: 'Boards/경매 보주 #2697/비교 레이아웃',
  tags: ['ui-reusable'],
  parameters: {
    ...boardParameters,
    publicWebTheme: true,
    msw: [gradeHandler, adventureHandlers.member]
  },
  args: { startsSelected: false },
  globals: desktopViewport,
  render: ({ startsSelected }) => (
    <StorySearchFrame path="/lab/auction-orbs">
      <ComparisonLayout startsSelected={startsSelected} />
    </StorySearchFrame>
  )
} satisfies Meta<ComparisonLayoutProps>

export default meta

type Story = StoryObj<typeof meta>

export const Desktop: Story = { name: 'PC 선택 전 확정' }
export const DesktopSelected: Story = { name: 'PC 선택 후 확정', args: { startsSelected: true } }

const mobileViewport = boardViewport(390)
export const Mobile: Story = { name: '모바일 선택 전 확정', globals: mobileViewport }

const selectedMobileViewport = boardViewport(390)
export const MobileSelected: Story = {
  name: '모바일 선택 후 확정',
  args: { startsSelected: true },
  globals: selectedMobileViewport
}
