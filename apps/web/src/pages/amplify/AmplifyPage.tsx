import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import { Chip, Tabs } from '@dfragon/ui'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { eventRules, type Slot } from '#entities/amplify'
import { type CharacterDetailView, SelectedCharacterCard } from '#entities/character'
import { usePrices } from './api/prices'
import { AuctionPrices } from './AuctionPrices'
import { CalculatorCharacterPicker } from './CalculatorCharacterPicker'
import { CharacterEquipment, DirectEquipment, ReinforceOptions } from './Equipment'
import { GoalImpactPanel } from './GoalImpactPanel'
import { auctionItems, marketOf, type Overrides } from './market'
import { MOBILE_SETTINGS_QUERY, MobileSettings } from './MobileSettings'
import { Results } from './Results'
import { activeSlots, type Bonus, type Equipment, RUSH } from './settings'
import { useCalculatorState } from './useCalculatorState'

export function AmplifyPage() {
  const mobile = useMediaQuery(MOBILE_SETTINGS_QUERY, {})
  const { state, detail, revision, update } = useCalculatorState()
  const { kind, preset, slots, equipment, bonuses, prices } = state
  const query = usePrices()
  const market = useMemo(() => marketOf(query.data?.items ?? [], prices), [query.data, prices])
  const active = useMemo(() => activeSlots(state), [state])
  const items = auctionItems(kind, active, market)
  const [batchGoal, setBatchGoal] = useState<{ revision: number; value: number }>()
  const slot = slots[kind]
  const rush = eventRules({ kind, preset, slots: [slot] }, RUSH)
  const pickerTrigger = useRef<HTMLButtonElement>(null)
  const detailLink = useRef<HTMLAnchorElement>(null)
  const modeTab = useRef<HTMLButtonElement>(null)
  const settingsEquipmentTab = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)

  useLayoutEffect(() => {
    if (restoreFocus.current) {
      restoreFocus.current = false
      const target = detail ? detailLink.current : pickerTrigger.current
      target?.focus({ preventScroll: true })
    }
  }, [detail, equipment])

  function changeMode(value: unknown) {
    if (value === 'amplify' || value === 'reinforce') {
      setBatchGoal(undefined)
      update({ kind: value })
    }
  }

  function loadCharacter(character: CharacterDetailView, equipment: Equipment) {
    restoreFocus.current = true
    setBatchGoal(undefined)
    update({ equipment }, character)
  }

  function resetCharacter() {
    restoreFocus.current = true
    update({ equipment: undefined })
  }

  function clearEquipment() {
    if (mobile) {
      settingsEquipmentTab.current?.focus({ preventScroll: true })
      update({ equipment: undefined })
    } else {
      resetCharacter()
    }
  }

  function changeBatchGoal(value: number) {
    setBatchGoal({ revision, value })
  }

  function changeEquipment(equipment: Equipment) {
    update({ equipment })
  }

  function changeSlot(next: Slot) {
    update({ slots: { ...slots, [kind]: next } })
  }

  function changePrices(prices: Overrides) {
    update({ prices })
  }

  function changeBonuses(bonuses: Bonus[]) {
    update({ bonuses })
  }

  function selectNormal() {
    update({ preset: 'normal' })
  }

  function selectRush() {
    update({ preset: 'amplifyRush' })
  }

  const equipmentControls = equipment ? (
    <CharacterEquipment
      kind={kind}
      detail={detail}
      equipment={equipment}
      goal={batchGoal?.revision === revision ? batchGoal.value : undefined}
      onGoalChange={changeBatchGoal}
      onChange={changeEquipment}
      onClear={clearEquipment}
    />
  ) : (
    <DirectEquipment state={slot} onChange={changeSlot} />
  )
  const upgradeOptions =
    kind === 'reinforce' ? (
      <ReinforceOptions selected={bonuses} onChange={changeBonuses} />
    ) : (
      <section className="site-panel flex flex-wrap items-center justify-between gap-2 p-4">
        <h2 className="m-0 text-base font-semibold">이벤트</h2>
        <div className="chip-group" role="group" aria-label="이벤트">
          <Chip pressed={preset === 'normal'} onPressedChange={selectNormal}>
            평상시
          </Chip>
          <Chip pressed={preset === 'amplifyRush'} onPressedChange={selectRush}>
            증폭 이벤트
          </Chip>
        </div>
      </section>
    )
  const auctionPrices = (
    <AuctionPrices
      kind={kind}
      items={items}
      market={market}
      overrides={prices}
      onChange={changePrices}
      query={query}
    />
  )

  return (
    <Tabs.Root key={revision} value={kind} onValueChange={changeMode} className="site-panels">
      <h1 className="sr-only">던파 강화, 증폭 기댓값 계산기</h1>
      <div className="site-panel overflow-clip">
        <div
          className={
            detail
              ? 'flex items-center'
              : 'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 max-md:px-3 max-md:pt-2 md:pr-3'
          }
        >
          <div
            className={
              detail
                ? 'min-w-0 flex-1'
                : 'shrink-0 max-md:order-last max-md:-mx-3 max-md:w-[calc(100%+24px)] max-md:border-t max-md:border-line'
            }
          >
            <Tabs.List aria-label="계산기">
              <Tabs.Tab value="amplify" ref={kind === 'amplify' ? modeTab : undefined}>
                증폭
              </Tabs.Tab>
              <Tabs.Tab value="reinforce" ref={kind === 'reinforce' ? modeTab : undefined}>
                강화
              </Tabs.Tab>
            </Tabs.List>
          </div>
          {!detail && (
            <CalculatorCharacterPicker
              key={equipment ? 'equipment' : 'slot'}
              trigger={pickerTrigger}
              onLoad={loadCharacter}
            />
          )}
        </div>
        {detail && (
          <div className="p-3">
            <SelectedCharacterCard detail={detail} linkRef={detailLink} onClear={resetCharacter} />
          </div>
        )}
      </div>
      <Tabs.Panel key={kind} value={kind} className="focus-ring-inset">
        <div className="grid items-start gap-4 min-[1080px]:grid-cols-[minmax(22rem,2fr)_minmax(0,3fr)]">
          {!mobile && (
            <div className="site-panels amplify-desktop-settings min-w-0">
              {equipmentControls}
              {upgradeOptions}
              {auctionPrices}
            </div>
          )}
          <div className="site-panels min-w-0">
            {equipment && detail && (
              <GoalImpactPanel detail={detail} equipment={equipment} kind={kind} />
            )}
            <Results
              kind={kind}
              active={active}
              slot={equipment ? null : slot}
              market={market}
              bonuses={bonuses}
              rush={rush}
              loading={query.isPending}
            />
          </div>
        </div>
        {mobile && (
          <MobileSettings
            state={state}
            priceCount={items.filter((item) => prices[item.key] !== undefined).length}
            modeTab={modeTab}
            equipmentTab={settingsEquipmentTab}
            equipmentControls={equipmentControls}
            upgradeOptions={upgradeOptions}
            auctionPrices={auctionPrices}
          />
        )}
      </Tabs.Panel>
    </Tabs.Root>
  )
}
