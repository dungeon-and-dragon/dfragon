import { StateMessage } from '#shared/ui/StateMessage'
import { BottomSheet, Button } from '@dfragon/ui'
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  type SkillLevelAction,
  type SkillLevels,
  type UpgradeType,
  skillLevelChangesAfter,
  useSkillWindowCatalog
} from '#entities/catalog'
import type { CharacterDetailView } from '#entities/character'
import { useCharacterDetail } from '#entities/character-detail'
import { LoadingLine } from '#shared/ui/LoadingLine'
import { useTopLoading } from '#shared/ui/use-top-loading'
import { SimulatorSummaryBar, useScrolledPast } from '#widgets/character-page-header'
import { ItemTooltipRoleProvider } from '#widgets/item-tooltip'
import { useEnchantOptions } from '#entities/item'
import { useEquipmentSimulation } from './api/useEquipmentSimulation'
import { SkillDescriptionSource } from './api/useSkillDescriptions'
import { type JobSkill, useSkillRatesSimulation } from './api/useSkillRatesSimulation'
import { EquipmentSimulator } from './components/EquipmentSimulator'
import {
  simulatorHistoryReducer,
  type SimulatorHistory,
  type SimulatorHistoryAction
} from './model/simulator-history'
import { BulkEditor } from './components/BulkEditor'
import { EquipmentList, EtcList, OathList } from './components/EquipmentList'
import { SimulatorHeader } from './components/SimulatorHeader'
import { type SimulatorView, SimulatorViewBar } from './components/SimulatorViewBar'
import { SkillLevelEditor } from './components/SkillLevelEditor'
import { SkillLevelingSection } from './components/SkillLevelingSection'
import { SkillRatesPanel } from './components/SkillRatesPanel'
import { SkillUpgradeLists } from './components/SkillUpgradePicker'
import { SlotEditor, type SlotEditorActions } from './components/SlotEditor'
import { type BulkChange, bulkStatusOf, changeInBulk } from './model/simulator-bulk'
import {
  hasChanges,
  hasSkillUpgradeChanges,
  NO_CHANGES,
  NO_SKILL_UPGRADES,
  rowsInEquipmentSet,
  type SimulationBody,
  type SimulatorAction,
  type SimulatorChanges,
  type SkillLevelChange,
  simulationBody,
  simulatorReducer,
  simulatorRole,
  toEquipmentSet,
  toSimulatorRows
} from './model/simulator-draft'
import { hasAvatarPreset } from './model/simulator-avatar'
import { oathInSet, toSimulatorOath } from './model/simulator-oath'
import { oathSetOptionChangeOf, simulatorOathOptionOf } from './model/simulator-oath-option'
import {
  NO_PLATINUMS,
  platinumLevelChangeOf,
  platinumRequestOf,
  simulatorPlatinumsOf,
  withSelectablePlatinum
} from './model/simulator-platinum'
import { simulatorSetPointsOf } from './model/simulator-set-points'
import { encodeChanges, restoreChanges } from './model/simulator-share'
import {
  sectionOf,
  selectedTargetOf,
  targetTitleOf,
  toSimulatorTargets
} from './model/simulator-target'
import { toSimulatorSwitching } from './model/simulator-switching'
import {
  jobSkillsIn,
  NO_JOB_SKILLS,
  simulatorSkillLevelingOf,
  skillLevelChangesTo,
  skillLevelDetailOf,
  skillLevelRecordOf
} from './model/simulator-skill-levels'
import {
  simulatorSkillUpgradesOf,
  type SimulatorUpgradeRow,
  skillUpgradeRequestOf,
  skillUpgradesAfter,
  type UpgradeKind
} from './model/simulator-skill-upgrades'
import { skillRatesByName } from './model/skill-rate-rows'

const SIMULATOR_TITLE = '장비 시뮬레이터'
const SKILL_RATES_TITLE = '스킬 퍼쿨'
const NARROW_QUERY = '(width < 768px)'
const BULK_TITLE = '일괄 변경'
const NO_SKILL_LEVEL_CHANGES: readonly SkillLevelChange[] = []
const NO_SKILL_LEVELS: SkillLevels = new Map()
const NO_UPGRADE_REQUEST = {}

type DescribedSkill = Readonly<{ skillId: number; name: string; level?: number | null }>

function subscribeNarrow(onChange: () => void): () => void {
  const query = window.matchMedia(NARROW_QUERY)
  query.addEventListener('change', onChange)

  return () => query.removeEventListener('change', onChange)
}

function isNarrow(): boolean {
  return window.matchMedia(NARROW_QUERY).matches
}

function isServerNarrow(): boolean {
  return false
}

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
            <StateMessage kind="error">{result.message}</StateMessage>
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
  const context = useMemo(
    () => ({ wornRows, equipmentSet, wornOath, avatarPresetAvailable, switching }),
    [wornRows, equipmentSet, wornOath, avatarPresetAvailable, switching]
  )
  const [history, setHistory] = useState<SimulatorHistory>(() => ({
    changes: restoreChanges(context, savedChanges),
    previous: []
  }))
  const [fetchedAt, setFetchedAt] = useState(detail.freshness.lastSuccessfulFetchAt)
  if (!skillRates && fetchedAt !== detail.freshness.lastSuccessfulFetchAt) {
    setFetchedAt(detail.freshness.lastSuccessfulFetchAt)
    setHistory(simulatorHistoryReducer(history, { type: 'refresh', context }))
  }
  const { changes } = history
  const encoded = useMemo(
    () => (skillRates ? undefined : encodeChanges(changes)),
    [changes, skillRates]
  )
  const lastEncoded = useRef(encoded)
  useEffect(() => {
    if (lastEncoded.current !== encoded) {
      lastEncoded.current = encoded
      onChangesSave?.(encoded)
    }
  }, [encoded, onChangesSave])
  const rows = useMemo(
    () => rowsInEquipmentSet(wornRows, changes.equipmentSet),
    [wornRows, changes.equipmentSet]
  )
  const oath = useMemo(() => oathInSet(wornOath, changes.oath.set), [wornOath, changes.oath.set])
  const targets = useMemo(
    () => toSimulatorTargets(equipmentSet, rows, avatarPresetAvailable, switching, oath),
    [equipmentSet, rows, avatarPresetAvailable, switching, oath]
  )
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [selectedSkillId, setSelectedSkillId] = useState<number | null>(null)
  const [view, setView] = useState<SimulatorView>('equipment')
  const [sheetOpen, setSheetOpen] = useState(false)
  const narrow = useSyncExternalStore(subscribeNarrow, isNarrow, isServerNarrow)

  if (!narrow && sheetOpen) {
    setSheetOpen(false)
  }

  const editorPanel = useRef<HTMLElement>(null)
  const { equipmentSet: setChange, equipment, slotItems, avatarPreset, buffLevel } = changes
  const { switchingEquipment, oath: oathChanges } = changes
  // 스킬 레벨만 바꾸면 장비 시뮬레이션 본문이 같은 객체로 남아, 장비 점수의 요청 대기와 계산 중 표시가 다시 시작되지 않는다.
  const equipmentChanges = useMemo(
    () => ({
      ...NO_CHANGES,
      equipmentSet: setChange,
      equipment,
      slotItems,
      avatarPreset,
      buffLevel,
      switchingEquipment,
      oath: oathChanges
    }),
    [setChange, equipment, slotItems, avatarPreset, buffLevel, switchingEquipment, oathChanges]
  )
  // 스킬 레벨만 바꾸면 세트 포인트는 착용 상태의 값을 그대로 보인다.
  const setPoints = useMemo(
    () => simulatorSetPointsOf(rows, equipmentSet, oath, equipmentChanges),
    [rows, equipmentSet, oath, equipmentChanges]
  )
  const body = useMemo(
    () => simulationBody(rows, oath, equipmentChanges),
    [rows, oath, equipmentChanges]
  )
  const simulation = useEquipmentSimulation(identity, body)
  const catalogResult = useSkillWindowCatalog(skillRates ? character.jobName : null)
  const catalog = catalogResult.status === 'success' ? catalogResult.value : null
  const style = detail.skillStyle?.style ?? null
  const [jobSkills, setJobSkills] = useState<readonly JobSkill[] | null>(null)
  const skillLeveling = useMemo(
    () =>
      simulatorSkillLevelingOf(
        catalog,
        character,
        style,
        changes.skillLevels,
        jobSkills ?? NO_JOB_SKILLS
      ),
    [catalog, character, style, changes.skillLevels, jobSkills]
  )
  const requestChanges = skillLeveling?.requestChanges ?? NO_SKILL_LEVEL_CHANGES
  const levelable = skillLeveling !== null
  const skillUpgrades = useMemo(() => {
    if (catalog === null || style === null || !levelable) {
      return null
    }

    return simulatorSkillUpgradesOf(catalog, character, style, changes.skillUpgrades)
  }, [catalog, character, style, levelable, changes.skillUpgrades])
  const upgradeRequest = useMemo(() => {
    if (skillUpgrades === null || style === null) {
      return NO_UPGRADE_REQUEST
    }

    return skillUpgradeRequestOf(skillUpgrades, style, jobSkills ?? NO_JOB_SKILLS)
  }, [skillUpgrades, style, jobSkills])
  // 서약 세트 선택지는 장비 점수를 바꾸지 않아 퍼쿨 화면에서만 고르고 퍼쿨 요청에만 싣는다.
  const oathOption = useMemo(
    () => (skillRates ? simulatorOathOptionOf(rows, oath, changes) : null),
    [skillRates, rows, oath, changes]
  )
  const oathSetOption = oathSetOptionChangeOf(oathOption, changes.oathSetOption)
  // 플래티넘 레벨은 고른 레벨의 스킬에만 듣고 장비 점수에는 들어가지 않아 퍼쿨 화면에서만 고른다.
  const platinums = useMemo(
    () => (skillRates ? simulatorPlatinumsOf(detail, rows, changes) : NO_PLATINUMS),
    [skillRates, detail, rows, changes]
  )
  const skillRatesBody = useMemo((): SimulationBody => {
    const option = oathSetOption !== null ? { oathSetOption } : {}
    const skillLevels = requestChanges.length > 0 ? { skillLevels: requestChanges } : {}
    const platinumLevels = platinumRequestOf(platinums)

    return { ...body, ...option, ...platinumLevels, ...skillLevels, ...upgradeRequest }
  }, [body, oathSetOption, platinums, requestChanges, upgradeRequest])
  const skillChanged =
    Object.keys(changes.skillLevels).length > 0 || hasSkillUpgradeChanges(changes.skillUpgrades)
  // 주소에 바꾼 스킬이 있으면 스킬 창 묶음을 받아 레벨과 개화, 강화를 정한 뒤에 퍼쿨을 요청한다.
  const waitsForCatalog = catalogResult.status === 'loading' && skillChanged
  const skillRatesResult = useSkillRatesSimulation(
    identity,
    skillRatesBody,
    skillRates && !waitsForCatalog
  )

  const calculatingResults =
    simulation.status === 'loading' ||
    (simulation.status === 'success' && simulation.calculating) ||
    (skillRates && skillRatesResult.status === 'success' && skillRatesResult.calculating)

  useTopLoading(calculatingResults)
  const receivedJobSkills = jobSkillsIn(skillRatesResult)

  // 배우지 않은 스킬의 API ID는 퍼쿨 응답에서야 알 수 있어, 목록을 받으면 바로 다시 그려 그 스킬을 실은 요청을 한 번 더 보낸다. 처음
  // 받은 목록만 쓴다. 응답마다 목록을 바꾸면 API 배포 전후의 캐시된 응답이 서로 다른 본문을 만들어 요청이 번갈아 바뀐다.
  if (jobSkills === null && receivedJobSkills !== null) {
    setJobSkills(receivedJobSkills)
  }

  const skillIdsByName = useMemo(() => {
    const skillIds = new Map<string, string>()

    for (const { name, skillId } of [
      ...(jobSkills ?? NO_JOB_SKILLS),
      ...(style?.active ?? []),
      ...(style?.passive ?? [])
    ]) {
      if (name && skillId) {
        skillIds.set(name.trim(), skillId)
      }
    }

    return skillIds
  }, [jobSkills, style])
  const ratesByName = useMemo(
    () => skillRatesByName(skillRatesResult.status === 'success' ? skillRatesResult.data : null),
    [skillRatesResult]
  )
  // 옛 묶음에는 찍기 규칙이 없어 장비, 스킬 전환을 숨긴다. 받는 중이거나 받지 못했을 때는 전환을 보이고 스킬 쪽에 그 상태를 보인다.
  const skillViewShown =
    skillRates && (catalogResult.status !== 'success' || skillLeveling !== null)
  const shownView = skillViewShown ? view : 'equipment'
  const equipmentHeadingId = useId()
  const oathHeadingId = useId()
  const etcHeadingId = useId()
  const selected = selectedTargetOf(targets, selectedKey)
  const [watchHeader, scrolledPastHeader] = useScrolledPast()
  const actions: SlotEditorActions = {
    onEquipmentSetChange: (set, setItemId) =>
      dispatch({ type: 'equipmentSet', rows: wornRows, equipmentSet: set, setItemId }),
    onChange: (slot, draft) => dispatch({ type: 'change', slot, draft }),
    onSlotItemChange: (slotItem, id) => {
      if (!skillRates) {
        dispatch({ type: 'slotItem', slotItem, id })

        return
      }
      const next = simulatorReducer(changes, { type: 'slotItem', slotItem, id })
      const { category } = slotItem
      save(category !== 'aura' ? withSelectablePlatinum(detail, rows, next, category) : next)
    },
    onAvatarPresetChange: (preset) => {
      if (!skillRates) {
        dispatch({ type: 'avatarPreset', preset })

        return
      }
      const next = simulatorReducer(changes, { type: 'avatarPreset', preset })
      save(withSelectablePlatinum(detail, rows, next, 'weaponAvatar'))
    },
    onBuffLevelChange: (buffSwitching, level) =>
      dispatch({ type: 'buffLevel', switching: buffSwitching, level }),
    onSwitchingEquipmentChange: (buffSwitching, count) =>
      dispatch({ type: 'switchingEquipment', switching: buffSwitching, count }),
    onOathSetChange: (setId) => dispatch({ type: 'oathSet', oath: wornOath, setId }),
    onOathSetOptionChange: (name) => {
      const option = oathSetOptionChangeOf(oathOption, name)
      dispatch({ type: 'oathSetOption', option })
    },
    onPlatinumLevelChange: (category, picked) => {
      const level = platinumLevelChangeOf(platinums[category], picked)
      dispatch({ type: 'platinumLevel', category, level })
    },
    onOathBodyChange: (oathBody, id) => dispatch({ type: 'oathBody', body: oathBody, id }),
    onOathUpgradeUnlockChange: (upgrade, step, unlocked) =>
      dispatch({ type: 'oathUpgradeUnlock', upgrade, step, unlocked }),
    onOathUpgradeOptionChange: (upgrade, step, option) =>
      dispatch({ type: 'oathUpgradeOption', upgrade, step, option }),
    onCrystalChange: (crystal, draft) => dispatch({ type: 'crystal', oath, crystal, draft })
  }

  function dispatch(action: SimulatorAction): void {
    if (skillRates) {
      save(simulatorReducer(changes, action))

      return
    }
    edit(action)
  }

  function edit(action: SimulatorHistoryAction): void {
    const next = simulatorHistoryReducer(history, action)
    if (next === history) {
      return
    }
    setHistory(next)
  }

  function save(next: SimulatorChanges): void {
    if (next === changes) {
      return
    }

    setHistory({ changes: next, previous: [] })
    onChangesSave?.(encodeChanges(next))
  }

  function select(key: string): void {
    setSelectedKey(key)
    setBulkOpen(false)
    setSheetOpen(narrow)
  }

  function openBulk(): void {
    setBulkOpen(true)
    setSheetOpen(narrow)
  }

  function reset(): void {
    dispatch({ type: 'reset' })
  }

  function changeSkillLevels(next: SkillLevels): void {
    dispatch({ type: 'skillLevels', skillLevels: skillLevelRecordOf(next) })
  }

  function scrollEditorToTop(): void {
    if (editorPanel.current !== null) {
      editorPanel.current.scrollTop = 0
    }
  }

  function changeView(next: SimulatorView): void {
    setView(next)
    scrollEditorToTop()
  }

  // 좁은 화면은 칸을 눌러 시트를 열고 시트의 버튼으로만 레벨을 바꾼다.
  function pressSkill(skillId: number, action: SkillLevelAction): void {
    // 조작 칸이 개화와 강화 목록 위에 있어, 목록을 내려 둔 채 다른 스킬을 고르면 보이지 않는다.
    if (skillId !== selectedSkillId) {
      setSelectedSkillId(skillId)
      scrollEditorToTop()
    }

    if (narrow) {
      setSheetOpen(true)

      return
    }

    if (skillLeveling === null) {
      return
    }

    const { rules, original, changes: skillChanges } = skillLeveling
    changeSkillLevels(skillLevelChangesAfter(rules, original, skillChanges, skillId, action))
  }

  function changeSkillLevel(level: number): void {
    if (skillLeveling === null || selectedSkillId === null) {
      return
    }

    changeSkillLevels(skillLevelChangesTo(skillLeveling, selectedSkillId, level))
  }

  function pickUpgrade(kind: UpgradeKind, row: SimulatorUpgradeRow, type: UpgradeType): void {
    const next = skillUpgradesAfter(changes.skillUpgrades, kind, row, type)
    dispatch({ type: 'skillUpgrades', skillUpgrades: next })
  }

  function resetSkills(): void {
    const skillLevels = skillLevelRecordOf(NO_SKILL_LEVELS)
    save({ ...changes, skillLevels, skillUpgrades: NO_SKILL_UPGRADES })
  }

  function skillLevelOf(skillId: number): number {
    const skill = skillLeveling?.leveling.skills.get(skillId)

    if (skill === undefined) {
      return 0
    }

    return skill.level
  }

  function finalSkillLevelOf({ skillId, name, level }: DescribedSkill): number {
    const appliedLevel = skillLeveling?.leveling.skills.get(skillId)?.appliedLevel ?? level ?? 0
    const bonus = ratesByName.get(name)?.bonus ?? 0

    return appliedLevel + bonus
  }

  const upgradePicker =
    skillUpgrades !== null
      ? { upgrades: skillUpgrades, levelOf: skillLevelOf, onPick: pickUpgrade }
      : null

  const hasOathRows = targets.some((target) => sectionOf(target) === 'oath')
  const hasEtcRows = targets.some((target) => sectionOf(target) === 'etc')
  const skillDetail =
    skillLeveling !== null && selectedSkillId !== null
      ? skillLevelDetailOf(skillLeveling, selectedSkillId)
      : null
  const bulkActions = {
    statusOf: (bulk: BulkChange) => bulkStatusOf(bulk, { rows, oath }, changes),
    onChange: (bulk: BulkChange) => save(changeInBulk(changes, bulk, { rows, oath }))
  }
  const bulkEditor = <BulkEditor rows={rows} changes={changes} actions={bulkActions} />
  const slotEditor = selected !== undefined && (
    <ItemTooltipRoleProvider role={detail.card?.role}>
      <SlotEditor
        target={selected}
        oath={oath}
        oathOption={oathOption}
        platinums={platinums}
        upgradeOptionsShown={skillRates}
        changes={changes}
        actions={actions}
      />
    </ItemTooltipRoleProvider>
  )
  const skillEditor = skillDetail !== null && (
    <SkillLevelEditor
      detail={skillDetail}
      rate={ratesByName.get(skillDetail.skill.name) ?? null}
      upgradePicker={upgradePicker}
      onLevelChange={changeSkillLevel}
    />
  )
  const upgradeLists = shownView === 'skill' && upgradePicker !== null && (
    <SkillUpgradeLists picker={upgradePicker} finalLevelOf={finalSkillLevelOf} />
  )
  const equipmentEditor = bulkOpen ? bulkEditor : slotEditor
  const editor = shownView === 'skill' ? skillEditor : equipmentEditor
  const slotTitle = selected !== undefined ? targetTitleOf(selected) : null
  const skillTitle = skillDetail !== null ? skillDetail.skill.name : null
  const equipmentTitle = bulkOpen ? BULK_TITLE : slotTitle
  const editorTitle = shownView === 'skill' ? skillTitle : equipmentTitle
  const shownKey = bulkOpen ? undefined : selected?.key
  const skillPoints =
    skillLeveling !== null
      ? { remaining: skillLeveling.leveling.remainingSp, total: skillLeveling.leveling.totalSp }
      : null

  if (!skillRates) {
    return (
      <EquipmentSimulator
        detail={detail}
        context={context}
        rows={rows}
        targets={targets}
        history={history}
        edit={edit}
        actions={actions}
        simulation={simulation}
        narrow={narrow}
        oath={oath}
        setPoints={setPoints}
      />
    )
  }

  const screen = (
    // 위에 붙는 요약 줄의 높이다. 조작 패널은 요약 줄 아래에 붙고, 선택 버튼이 길면 창 높이 안에서 따로 스크롤한다.
    <div className="site-panels [--summary-height:var(--height-row)] max-md:[--summary-height:calc(var(--height-row)+var(--spacing-6))]">
      <div ref={watchHeader} className="site-panel">
        <SimulatorHeader
          skillRates={skillRates}
          title={title}
          detail={detail}
          simulation={simulation}
          changed={hasChanges(changes)}
          onReset={reset}
        />
      </div>
      <SimulatorSummaryBar
        skillRates={skillRates}
        shown={scrolledPastHeader}
        detail={detail}
        simulation={simulation}
      />
      <div className="grid grid-cols-[320px_minmax(0,1fr)] items-start gap-(--site-panel-gap) max-md:grid-cols-1">
        <aside
          ref={editorPanel}
          aria-label={editorTitle ?? undefined}
          className="site-panel min-w-0 md:sticky md:top-[var(--summary-height)] md:max-h-[calc(100dvh-var(--summary-height))] md:overflow-y-auto max-md:hidden"
        >
          {editorTitle !== null && (
            <div className="section-title">
              <h2>{editorTitle}</h2>
            </div>
          )}
          {editor}
          {!narrow && upgradeLists}
        </aside>
        <div className="site-panel flex min-w-0 flex-col gap-4">
          {skillViewShown && (
            <SimulatorViewBar
              view={shownView}
              onViewChange={changeView}
              skillPoints={skillPoints}
              skillChanged={skillChanged}
              onSkillReset={resetSkills}
            />
          )}
          {shownView === 'skill' && (
            <SkillLevelingSection
              status={catalogResult.status}
              skillLeveling={skillLeveling}
              upgrades={skillUpgrades}
              finalLevelOf={finalSkillLevelOf}
              selectedSkillId={selectedSkillId}
              onPress={pressSkill}
            />
          )}
          {narrow && upgradeLists}
          {shownView === 'equipment' && (
            <>
              <section aria-labelledby={equipmentHeadingId}>
                <div className="section-title justify-between gap-4">
                  <h2 id={equipmentHeadingId}>장비</h2>
                  <Button size="sm" aria-pressed={bulkOpen} onClick={openBulk}>
                    {BULK_TITLE}
                  </Button>
                </div>
                <EquipmentList
                  rows={rows}
                  targets={targets}
                  changes={changes}
                  platinums={platinums}
                  setPoint={setPoints.equipment}
                  selectedKey={shownKey}
                  onSelect={select}
                />
              </section>
              {hasOathRows && (
                <section aria-labelledby={oathHeadingId}>
                  <div className="section-title">
                    <h2 id={oathHeadingId}>서약</h2>
                  </div>
                  <OathList
                    targets={targets}
                    changes={changes}
                    setPoint={setPoints.oath}
                    selectedKey={shownKey}
                    onSelect={select}
                  />
                </section>
              )}
              {hasEtcRows && (
                <section aria-labelledby={etcHeadingId}>
                  <div className="section-title">
                    <h2 id={etcHeadingId}>기타</h2>
                  </div>
                  <EtcList
                    targets={targets}
                    changes={changes}
                    weaponAvatar={platinums.weaponAvatar}
                    selectedKey={shownKey}
                    onSelect={select}
                  />
                </section>
              )}
            </>
          )}
        </div>
        {skillRates && (
          <div className="site-panel min-w-0 max-md:order-first md:col-start-2">
            <SkillRatesPanel
              character={character}
              upgrades={skillUpgrades}
              result={skillRatesResult}
            />
          </div>
        )}
      </div>
      <BottomSheet
        open={sheetOpen}
        title={editorTitle ?? ''}
        bodyPadding="none"
        onOpenChange={setSheetOpen}
      >
        {editor}
      </BottomSheet>
    </div>
  )

  return (
    <SkillDescriptionSource value={{ identity, skillIdsByName }}>{screen}</SkillDescriptionSource>
  )
}
