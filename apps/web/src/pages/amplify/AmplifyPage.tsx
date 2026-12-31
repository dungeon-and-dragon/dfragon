import { Chip, Tabs } from '@dfragon/ui'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { eventRules, type Slot } from '#entities/amplify'
import { type CharacterDetailView, SelectedCharacterCard } from '#entities/character'
import { usePrices } from './api/prices'
import { AuctionPrices } from './AuctionPrices'
import { CharacterSearch } from './CharacterSearch'
import { CharacterEquipment, DirectEquipment, ReinforceOptions } from './Equipment'
import { GoalImpactPanel } from './GoalImpactPanel'
import { marketOf, type Overrides } from './market'
import { Results } from './Results'
import { activeSlots, type Bonus, type Equipment, RUSH } from './settings'
import { useCalculatorState } from './useCalculatorState'

export function AmplifyPage() {
  const { state, detail, revision, update } = useCalculatorState()
  const { kind, preset, slots, equipment, bonuses, prices } = state
  const query = usePrices()
  const market = useMemo(() => marketOf(query.data?.items ?? [], prices), [query.data, prices])
  const active = useMemo(() => activeSlots(state), [state])
  const slot = slots[kind]
  const rush = eventRules({ kind, preset, slots: [slot] }, RUSH)
  const searchField = useRef<HTMLInputElement>(null)
  const detailLink = useRef<HTMLAnchorElement>(null)
  const restoreFocus = useRef(false)

  useLayoutEffect(() => {
    if (restoreFocus.current) {
      restoreFocus.current = false
      const target = detail ? detailLink.current : searchField.current
      target?.focus({ preventScroll: true })
    }
  }, [detail, equipment])

  function changeMode(value: unknown) {
    if (value === 'amplify' || value === 'reinforce') {
      update({ kind: value })
    }
  }

  function loadCharacter(character: CharacterDetailView, equipment: Equipment) {
    const focused = document.activeElement
    restoreFocus.current =
      focused === document.body || searchField.current?.form?.contains(focused) === true
    update({ equipment }, character)
  }

  function resetCharacter() {
    restoreFocus.current = true
    update({ equipment: undefined })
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

  return (
    <Tabs.Root key={revision} value={kind} onValueChange={changeMode} className="site-panels">
      <div className="site-panel flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 max-md:pt-2 md:px-3">
        <div className="shrink-0 max-md:order-last max-md:-mx-4 max-md:w-[calc(100%+32px)] max-md:border-t max-md:border-line max-md:px-4">
          <Tabs.List aria-label="계산기">
            <Tabs.Tab value="amplify">증폭</Tabs.Tab>
            <Tabs.Tab value="reinforce">강화</Tabs.Tab>
          </Tabs.List>
        </div>
        {detail ? (
          <div className="min-w-0 max-md:w-full md:min-w-[264px] md:py-2">
            <SelectedCharacterCard detail={detail} linkRef={detailLink} onClear={resetCharacter} />
          </div>
        ) : (
          <CharacterSearch
            key={equipment ? 'equipment' : 'slot'}
            field={searchField}
            onLoad={loadCharacter}
          />
        )}
      </div>
      <Tabs.Panel key={kind} value={kind} className="focus-ring-inset">
        <div className="grid items-start gap-4 min-[1080px]:grid-cols-[minmax(22rem,2fr)_minmax(0,3fr)]">
          <div className="site-panels min-w-0">
            {equipment ? (
              <CharacterEquipment
                kind={kind}
                detail={detail}
                equipment={equipment}
                onChange={changeEquipment}
                onClear={resetCharacter}
              />
            ) : (
              <DirectEquipment state={slot} onChange={changeSlot} />
            )}
            {kind === 'reinforce' ? (
              <ReinforceOptions selected={bonuses} onChange={changeBonuses} />
            ) : (
              <section className="site-panel flex flex-wrap items-center justify-between gap-2 p-4">
                <h2 className="m-0 text-base font-semibold">이벤트</h2>
                <div className="chip-group" role="group" aria-label="이벤트">
                  <Chip pressed={preset === 'normal'} onPressedChange={selectNormal}>
                    평상시
                  </Chip>
                  <Chip pressed={preset === 'amplifyRush'} onPressedChange={selectRush}>
                    증폭대란
                  </Chip>
                </div>
              </section>
            )}
            <AuctionPrices
              kind={kind}
              active={active}
              market={market}
              overrides={prices}
              onChange={changePrices}
              query={query}
            />
          </div>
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
      </Tabs.Panel>
    </Tabs.Root>
  )
}
