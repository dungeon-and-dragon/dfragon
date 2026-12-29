import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import { Collapsible, MotionChevron } from '@dfragon/ui'
import { type UIEvent, useLayoutEffect, useRef, useState } from 'react'
import { ItemIcon } from '#entities/character'
import type { Content, Orb, OrbSelection } from '#pages/lab-auction-orbs/auction-orbs'
import { AuctionOrbChoice } from '#widgets/auction-orb-choice'

type Dungeon = { value: Content; label: string; orbs: Orb[] }

function dungeonSection(list: HTMLDivElement, content: Content) {
  return list.querySelector<HTMLElement>(`[data-dungeon="${content}"]`)
}

export function OrbPicker({
  dungeons,
  initialDungeon,
  selection,
  selectedOrb,
  onSelect
}: {
  dungeons: readonly Dungeon[]
  initialDungeon: Content
  selection: OrbSelection | null
  selectedOrb: Orb | undefined
  onSelect: (selection: OrbSelection) => void
}) {
  const selectedDungeon = selection?.content
  const [activeDungeon, setActiveDungeon] = useState(selectedDungeon ?? initialDungeon)
  const [expanded, setExpanded] = useState(selection === null)
  const picker = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)
  const list = useRef<HTMLDivElement>(null)
  const wide = useMediaQuery('(width >= 768px)', {})
  const firstDungeon = useRef(selectedDungeon ?? initialDungeon)

  useLayoutEffect(() => {
    const scroller = list.current

    if (scroller !== null && scroller.clientHeight > 0) {
      scroller.scrollTop = dungeonSection(scroller, firstDungeon.current)?.offsetTop ?? 0
    }
  }, [])

  useLayoutEffect(() => {
    const scroller = list.current

    if (!expanded || selectedDungeon === undefined || scroller === null) {
      return
    }

    const section = dungeonSection(scroller, selectedDungeon)

    if (section === null) {
      return
    }

    const row = section.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')
    scroller.scrollTop = Math.max(
      section.offsetTop,
      row !== null ? row.offsetTop + row.offsetHeight - scroller.clientHeight : 0
    )
  }, [expanded, selectedDungeon])

  useLayoutEffect(() => {
    if (!expanded && restoreFocus.current) {
      picker.current?.focus({ preventScroll: true })
      restoreFocus.current = false
    }
  }, [expanded])

  function select(content: Content, orbId: number) {
    restoreFocus.current = !wide && expanded
    onSelect({ content, orbId })
    setExpanded(false)
  }

  function jumpToDungeon(content: Content) {
    const scroller = list.current

    if (scroller !== null) {
      scroller.scrollTop = dungeonSection(scroller, content)?.offsetTop ?? 0
    }

    setActiveDungeon(content)
  }

  function syncDungeon(event: UIEvent<HTMLDivElement>) {
    const scroller = event.currentTarget
    const current = dungeons.findLast(({ value }) => {
      const section = dungeonSection(scroller, value)

      return section !== null && section.offsetTop <= scroller.scrollTop + 1
    })

    if (current !== undefined) {
      setActiveDungeon(current.value)
    }
  }

  const showOptions = wide || selectedOrb === undefined || expanded

  return (
    <Collapsible.Root
      open={showOptions}
      onOpenChange={setExpanded}
      render={<section aria-label="보주 선택" className="auction-orbs-picker" />}
    >
      {selectedOrb !== undefined && (
        <Collapsible.Trigger ref={picker} className="auction-orbs-toggle focus-ring">
          <ItemIcon itemId={null} src={selectedOrb.icon} rarity={null} size="sm" />
          <span className="min-w-0 grow truncate text-sm font-semibold">{selectedOrb.name}</span>
          <MotionChevron variant="flip" className="size-icon-sm" />
        </Collapsible.Trigger>
      )}
      <Collapsible.Panel keepMounted inert={!showOptions}>
        <div className="auction-orbs-options">
          <nav aria-label="던전 바로가기" className="auction-orbs-dungeons">
            {dungeons.map(({ value, label }) => {
              function jump() {
                jumpToDungeon(value)
              }

              return (
                <button
                  key={value}
                  type="button"
                  className="auction-orbs-dungeon-link focus-ring"
                  aria-current={activeDungeon === value ? 'location' : undefined}
                  onClick={jump}
                >
                  {label}
                </button>
              )
            })}
          </nav>
          <div ref={list} onScroll={syncDungeon} className="auction-orbs-list">
            {dungeons.map(({ value, label, orbs }) => {
              function selectOrb(orbId: number) {
                select(value, orbId)
              }

              return (
                <section key={value} data-dungeon={value} className="auction-orbs-dungeon">
                  <h2 className="auction-orbs-dungeon-title">{label}</h2>
                  <ul className="auction-orbs-items">
                    {orbs.map((orb) => (
                      <li key={orb.id}>
                        <AuctionOrbChoice
                          variant="row"
                          orb={orb}
                          selected={value === selectedDungeon && orb.id === selection?.orbId}
                          onSelect={selectOrb}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
          </div>
        </div>
      </Collapsible.Panel>
    </Collapsible.Root>
  )
}
