import { useCallback, useId, useMemo, useState } from 'react'
import type { CharacterDetailView } from '#entities/character'
import { useCharacterDetail } from '#entities/character-detail'
import { BottomSheet } from '#shared/ui/BottomSheet'
import { LoadingLine } from '#shared/ui/LoadingLine'
import { useEnchantOptions } from './api/useEnchantOptions'
import { useEquipmentSimulation } from './api/useEquipmentSimulation'
import { EquipmentList, EtcList, OathList } from './components/EquipmentList'
import { SimulatorHeader } from './components/SimulatorHeader'
import { SimulatorSummaryBar } from './components/SimulatorSummaryBar'
import { SkillRatesPanel } from './components/SkillRatesPanel'
import { SlotEditor, type SlotEditorActions } from './components/SlotEditor'
import {
  hasChanges,
  rowsInEquipmentSet,
  type SimulatorAction,
  simulationBody,
  simulatorReducer,
  simulatorRole,
  toEquipmentSet,
  toSimulatorRows
} from './model/simulator-draft'
import { hasAvatarPreset } from './model/simulator-avatar'
import { oathInSet, toSimulatorOath } from './model/simulator-oath'
import { simulatorSetPointsOf } from './model/simulator-set-points'
import { encodeChanges, restoreChanges } from './model/simulator-share'
import {
  sectionOf,
  selectedTargetOf,
  targetTitleOf,
  toSimulatorTargets
} from './model/simulator-target'
import { toSimulatorSwitching } from './model/simulator-switching'

const SIMULATOR_TITLE = '장비 시뮬레이터'
const SKILL_RATES_TITLE = '스킬 퍼쿨'
// 이 폭보다 좁으면 조작 패널을 숨기고 줄을 누를 때 시트로 연다. 디자인 토큰의 md 경계와 같다.
const NARROW_QUERY = '(width < 900px)'
const SECTION_TITLE = 'section-title bg-surface'

type ScreenProps = Readonly<{
  serverId: string
  characterId: string
  savedChanges?: string | undefined
  onChangesSave?: ((saved: string | undefined) => void) | undefined
}>

export function CharacterSimulatorScreen(props: ScreenProps): React.JSX.Element {
  return <SimulatorScreen {...props} title={SIMULATOR_TITLE} skillRates={false} />
}

export function CharacterSkillRatesScreen(props: ScreenProps): React.JSX.Element {
  return <SimulatorScreen {...props} title={SKILL_RATES_TITLE} skillRates />
}

function SimulatorScreen({
  serverId,
  characterId,
  savedChanges,
  onChangesSave,
  title,
  skillRates
}: ScreenProps & Readonly<{ title: string; skillRates: boolean }>): React.JSX.Element {
  const result = useCharacterDetail(serverId, characterId)

  switch (result.status) {
    case 'loading':
      return (
        <div className="flex flex-col">
          <header className="section screen-head">
            <h1 className="screen-title">{title}</h1>
          </header>
          <div aria-busy="true" className="section state state-pending">
            <LoadingLine />
            <span role="status">캐릭터 정보를 받는 중입니다.</span>
          </div>
        </div>
      )
    case 'error':
      return (
        <div className="flex flex-col">
          <header className="section screen-head">
            <h1 className="screen-title">{title}</h1>
          </header>
          <div className="section">
            <p role="alert" className="state state-error">
              {result.message}
            </p>
          </div>
        </div>
      )
    case 'success':
      return (
        <Simulator
          key={`${serverId}/${characterId}`}
          detail={result.detail}
          savedChanges={savedChanges}
          onChangesSave={onChangesSave}
          title={title}
          skillRates={skillRates}
        />
      )
  }
}

// 요소가 창 안에 조금이라도 보이는지 알려 준다. 스크롤마다 위치를 재지 않고 경계를 넘을 때만 알림을 받는다.
function useInView(): [(node: HTMLElement | null) => (() => void) | undefined, boolean] {
  const [inView, setInView] = useState(true)
  const watch = useCallback((node: HTMLElement | null) => {
    if (node === null) {
      return undefined
    }

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        setInView(entry.isIntersecting)
      }
    })

    observer.observe(node)

    return () => observer.disconnect()
  }, [])

  return [watch, inView]
}

function Simulator({
  detail,
  savedChanges,
  onChangesSave,
  title,
  skillRates
}: {
  detail: CharacterDetailView
  savedChanges: string | undefined
  onChangesSave: ((saved: string | undefined) => void) | undefined
  title: string
  skillRates: boolean
}): React.JSX.Element {
  const { character } = detail
  const identity = { serverId: character.serverId, characterId: character.characterId }
  const enchantResult = useEnchantOptions()
  const enchantStatus = enchantResult.status
  const enchantValue = enchantResult.status === 'success' ? enchantResult.value : null
  const wornRows = useMemo(
    () => toSimulatorRows(detail, { status: enchantStatus, options: enchantValue }),
    [detail, enchantStatus, enchantValue]
  )
  const equipmentSet = useMemo(() => toEquipmentSet(detail), [detail])
  const wornOath = useMemo(() => toSimulatorOath(detail), [detail])
  const avatarPresetAvailable = useMemo(
    () => hasAvatarPreset(detail, simulatorRole(detail.card)),
    [detail]
  )
  const switching = useMemo(
    () => toSimulatorSwitching(detail, simulatorRole(detail.card)),
    [detail]
  )
  const [changes, setChanges] = useState(() =>
    restoreChanges(
      { wornRows, equipmentSet, wornOath, avatarPresetAvailable, switching },
      savedChanges
    )
  )
  const rows = useMemo(
    () => rowsInEquipmentSet(wornRows, changes.equipmentSet),
    [wornRows, changes.equipmentSet]
  )
  const oath = useMemo(() => oathInSet(wornOath, changes.oath.set), [wornOath, changes.oath.set])
  const setPoints = useMemo(
    () => simulatorSetPointsOf(rows, equipmentSet, oath, changes),
    [rows, equipmentSet, oath, changes]
  )
  const targets = useMemo(
    () => toSimulatorTargets(equipmentSet, rows, avatarPresetAvailable, switching, oath),
    [equipmentSet, rows, avatarPresetAvailable, switching, oath]
  )
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const body = useMemo(() => simulationBody(rows, oath, changes), [rows, oath, changes])
  const simulation = useEquipmentSimulation(identity, body)
  const equipmentHeadingId = useId()
  const oathHeadingId = useId()
  const etcHeadingId = useId()
  const selected = selectedTargetOf(targets, selectedKey)
  const [watchHeader, headerInView] = useInView()
  const actions: SlotEditorActions = {
    onEquipmentSetChange: (set, setItemId) =>
      dispatch({ type: 'equipmentSet', rows: wornRows, equipmentSet: set, setItemId }),
    onChange: (slot, draft) => dispatch({ type: 'change', slot, draft }),
    onSlotItemChange: (slotItem, id) => dispatch({ type: 'slotItem', slotItem, id }),
    onAvatarPresetChange: (preset) => dispatch({ type: 'avatarPreset', preset }),
    onBuffLevelChange: (buffSwitching, level) =>
      dispatch({ type: 'buffLevel', switching: buffSwitching, level }),
    onSwitchingEquipmentChange: (buffSwitching, count) =>
      dispatch({ type: 'switchingEquipment', switching: buffSwitching, count }),
    onOathSetChange: (setId) => dispatch({ type: 'oathSet', oath: wornOath, setId }),
    onOathBodyChange: (oathBody, id) => dispatch({ type: 'oathBody', body: oathBody, id }),
    onOathUpgradeUnlockChange: (upgrade, step, unlocked) =>
      dispatch({ type: 'oathUpgradeUnlock', upgrade, step, unlocked }),
    onCrystalChange: (crystal, draft) => dispatch({ type: 'crystal', oath, crystal, draft })
  }

  function dispatch(action: SimulatorAction): void {
    const next = simulatorReducer(changes, action)

    if (next === changes) {
      return
    }

    setChanges(next)
    onChangesSave?.(encodeChanges(next))
  }

  function select(key: string): void {
    setSelectedKey(key)
    setSheetOpen(window.matchMedia(NARROW_QUERY).matches)
  }

  function reset(): void {
    dispatch({ type: 'reset' })
  }

  const hasOathRows = targets.some((target) => sectionOf(target) === 'oath')
  const hasEtcRows = targets.some((target) => sectionOf(target) === 'etc')
  const editor = selected !== undefined && (
    <SlotEditor target={selected} oath={oath} changes={changes} actions={actions} />
  )

  return (
    // 위에 붙는 요약 줄의 높이다. 조작 패널은 요약 줄 아래에 붙고, 선택 버튼이 길면 창 높이 안에서 따로 스크롤한다.
    // 900px 미만에서는 요약 줄이 서버와 이름, 점수의 두 줄이다.
    // 스킬 퍼쿨 화면은 data-page-width가 페이지 상자를 넓히고, 1367px 이상에서 퍼쿨을 셋째 열에, 그보다 좁으면 장비 목록 아래에 둔다.
    <div
      data-page-width={skillRates ? 'split' : undefined}
      className="flex flex-col [--summary-height:var(--height-row)] max-md:[--summary-height:calc(var(--height-row)+var(--spacing-6))]"
    >
      <div ref={watchHeader}>
        <SimulatorHeader
          title={title}
          detail={detail}
          simulation={simulation}
          changed={hasChanges(changes)}
          onReset={reset}
        />
      </div>
      <SimulatorSummaryBar shown={!headerInView} detail={detail} simulation={simulation} />
      <div
        className={`section grid grid-cols-[320px_minmax(0,1fr)] items-start py-0 max-md:grid-cols-1 ${skillRates ? 'xl:grid-cols-[320px_minmax(0,1fr)_400px]' : ''}`}
      >
        <aside
          aria-label={selected !== undefined ? targetTitleOf(selected) : undefined}
          className="min-w-0 md:sticky md:top-[var(--summary-height)] md:max-h-[calc(100dvh-var(--summary-height))] md:overflow-y-auto max-md:hidden"
        >
          {selected !== undefined && (
            <div className="section-title">
              <h2>{targetTitleOf(selected)}</h2>
            </div>
          )}
          {editor}
        </aside>
        <div className="flex min-w-0 flex-col gap-4 border-l border-line max-md:border-l-0">
          <section aria-labelledby={equipmentHeadingId}>
            <div className={SECTION_TITLE}>
              <h2 id={equipmentHeadingId}>장비</h2>
            </div>
            <EquipmentList
              rows={rows}
              targets={targets}
              changes={changes}
              setPoint={setPoints.equipment}
              selectedKey={selected?.key}
              onSelect={select}
            />
          </section>
          {hasOathRows && (
            <section aria-labelledby={oathHeadingId} className="border-t border-line">
              <div className={SECTION_TITLE}>
                <h2 id={oathHeadingId}>서약</h2>
              </div>
              <OathList
                targets={targets}
                changes={changes}
                setPoint={setPoints.oath}
                selectedKey={selected?.key}
                onSelect={select}
              />
            </section>
          )}
          {hasEtcRows && (
            <section aria-labelledby={etcHeadingId} className="border-t border-line">
              <div className={SECTION_TITLE}>
                <h2 id={etcHeadingId}>기타</h2>
              </div>
              <EtcList
                targets={targets}
                changes={changes}
                selectedKey={selected?.key}
                onSelect={select}
              />
            </section>
          )}
        </div>
        {skillRates && (
          <div className="min-w-0 border-t border-line md:col-start-2 md:border-l xl:sticky xl:top-[var(--summary-height)] xl:col-start-3 xl:row-start-1 xl:max-h-[calc(100dvh-var(--summary-height))] xl:overflow-y-auto xl:border-t-0">
            <SkillRatesPanel detail={detail} body={body} />
          </div>
        )}
      </div>
      <BottomSheet
        open={sheetOpen}
        title={selected !== undefined ? targetTitleOf(selected) : ''}
        onOpenChange={setSheetOpen}
      >
        {editor}
      </BottomSheet>
    </div>
  )
}
