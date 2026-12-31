import { formatNumber } from '@dfragon/lib/number-format'
import { BottomSheet, SlidersIcon, Tabs } from '@dfragon/ui'
import { type ReactNode, type RefObject, useId, useRef, useState } from 'react'
import { type CalculatorState, targetKind } from './settings'

export const MOBILE_SETTINGS_QUERY = '(width < 768px)'

function equipmentSummary({ kind, slots, equipment }: CalculatorState) {
  if (equipment) {
    const targets = equipment.map((item) => item[targetKind(item, kind)])
    const lowest = Math.min(...targets)
    const highest = Math.max(...targets)
    const goal =
      lowest === highest
        ? `+${formatNumber(lowest)}`
        : `+${formatNumber(lowest)}~+${formatNumber(highest)}`

    return `${formatNumber(equipment.length)}부위 목표 ${goal}`
  }

  const { gear, current, target } = slots[kind]

  return `${gear === 'weapon' ? '무기' : '방어구'} +${formatNumber(current)} → +${formatNumber(target)}`
}

export function MobileSettings({
  state,
  priceCount,
  modeTab,
  equipmentTab,
  equipmentControls,
  upgradeOptions,
  auctionPrices
}: {
  state: CalculatorState
  priceCount: number
  modeTab: RefObject<HTMLButtonElement | null>
  equipmentTab: RefObject<HTMLButtonElement | null>
  equipmentControls: ReactNode
  upgradeOptions: ReactNode
  auctionPrices: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState('equipment')
  const trigger = useRef<HTMLButtonElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const summaryId = useId()
  const { kind, equipment, preset, bonuses } = state
  const amplify = kind === 'amplify'
  const title = amplify ? '증폭 설정' : '강화 설정'
  const event = preset === 'normal' ? '평상시' : '증폭 이벤트'
  const bonus = `일반 강화 +${formatNumber(bonuses.length)}%p`

  function resetScroll() {
    if (body.current) {
      body.current.scrollTop = 0
    }
  }

  function show() {
    setTab('equipment')
    resetScroll()
    setOpen(true)
  }

  function changeTab(value: unknown) {
    if (value === 'equipment' || value === 'prices') {
      resetScroll()
      setTab(value)
    }
  }

  function finalFocus() {
    if (window.matchMedia(MOBILE_SETTINGS_QUERY).matches) {
      return trigger.current
    }

    return modeTab.current
  }

  return (
    <Tabs.Root value={tab} onValueChange={changeTab} className="md:hidden">
      <button
        type="button"
        ref={trigger}
        aria-label={title}
        aria-describedby={summaryId}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="amplify-settings-bar focus-ring-inset cursor-pointer text-left text-sm"
        onClick={show}
      >
        <span id={summaryId} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <strong className="font-semibold whitespace-nowrap">{equipmentSummary(state)}</strong>
          <span className="inline-flex items-center gap-2 text-xs whitespace-nowrap text-fg-muted">
            {amplify ? event : bonus}
            {priceCount > 0 && (
              <span className="badge bg-control text-signal">단가 {formatNumber(priceCount)}</span>
            )}
          </span>
        </span>
        <span className="btn btn-primary btn-sm">
          <SlidersIcon className="size-icon-md" />
          설정
        </span>
      </button>
      <BottomSheet
        title={title}
        open={open}
        onOpenChange={setOpen}
        finalFocus={finalFocus}
        bodyRef={body}
        bodyPadding="none"
        fixedContent={
          <Tabs.List aria-label="설정 항목" render={<div className="shrink-0 px-1" />}>
            <Tabs.Tab value="equipment" ref={equipmentTab}>
              {amplify ? '장비, 이벤트' : '장비, 성공 확률'}
            </Tabs.Tab>
            <Tabs.Tab value="prices">
              경매장 단가{priceCount > 0 && ` (${formatNumber(priceCount)})`}
            </Tabs.Tab>
          </Tabs.List>
        }
      >
        <Tabs.Panel
          value="equipment"
          keepMounted
          className="amplify-settings-panel focus-ring-inset"
        >
          {equipment && upgradeOptions}
          {equipmentControls}
          {!equipment && upgradeOptions}
        </Tabs.Panel>
        <Tabs.Panel value="prices" keepMounted className="amplify-settings-panel focus-ring-inset">
          {auctionPrices}
        </Tabs.Panel>
      </BottomSheet>
    </Tabs.Root>
  )
}
