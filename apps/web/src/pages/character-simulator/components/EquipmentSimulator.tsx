import { BottomSheet, Button, ChipGroup, CloseIcon, IconButton } from '@dfragon/ui'
import { type ReactNode, use, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { type CharacterDetailView } from '#entities/character'
import type { EquipmentSimulationResult } from '#entities/character-detail'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import {
  SimulatorSlotsContext,
  SimulatorSummaryBar,
  useScrolledPast
} from '#widgets/character-page-header'
import { ItemTooltipRoleProvider } from '#widgets/item-tooltip'
import { useConversionPrices } from '#pages/character-simulator/api/useConversionPrices'
import { type BulkChange, bulkStatusOf } from '#pages/character-simulator/model/simulator-bulk'
import { simulatorDiffOf } from '#pages/character-simulator/model/simulator-diff'
import {
  blackFangConversionOf,
  draftOf,
  type EnchantChoicesStatus,
  hasEquipmentItem,
  type SlotDraft,
  type SimulatorChanges,
  type SimulatorRow
} from '#pages/character-simulator/model/simulator-draft'
import type {
  SimulatorHistory,
  SimulatorHistoryAction
} from '#pages/character-simulator/model/simulator-history'
import type { SimulatorOath } from '#pages/character-simulator/model/simulator-oath'
import type { SimulatorOathOption } from '#pages/character-simulator/model/simulator-oath-option'
import {
  NO_PLATINUMS,
  type SimulatorPlatinums
} from '#pages/character-simulator/model/simulator-platinum'
import type { SimulatorSetPoints } from '#pages/character-simulator/model/simulator-set-points'
import {
  type RestoreContext,
  simulatorCatalogFor
} from '#pages/character-simulator/model/simulator-share'
import {
  type SimulatorTarget,
  targetTitleOf
} from '#pages/character-simulator/model/simulator-target'
import { BulkEditor } from './BulkEditor'
import { OathComposer } from './OathComposer'
import { ArtifactEditor, AvatarEmblemEditor } from './AvatarEmblemEditor'
import { SecondaryControls, Switching, UpgradeTrack } from './SecondaryControls'
import { InlineEquipment } from './InlineEquipment'
import { SimulationResults } from './SimulationResults'
import { SimulatorActions, SimulatorWindow } from './SimulatorActions'
import { SimulatorPresets } from './SimulatorPresets'
import { EnchantPicker } from './EnchantPicker'
import { EnchantControl } from './SlotControls'
import { SlotEditor, type SlotEditorActions } from './SlotEditor'

type EditorProps = {
  detail: CharacterDetailView
  catalogStatus: EnchantChoicesStatus
  context: RestoreContext
  rows: readonly SimulatorRow[]
  targets: readonly SimulatorTarget[]
  edit: (action: SimulatorHistoryAction) => void
  actions: SlotEditorActions
  narrow: boolean
  oath: SimulatorOath
  setPoints: SimulatorSetPoints
}

const SECTIONS = [
  { label: '장비', value: 'equipment' },
  { label: '서약, 진의', value: 'oath' },
  { label: '아바타, 스위칭', value: 'etc' }
]

export function EquipmentSimulator({
  history,
  dirty,
  simulation,
  exit,
  ...editorProps
}: EditorProps & {
  history: SimulatorHistory
  dirty: boolean
  simulation: EquipmentSimulationResult
  exit: { proceed: () => void; reset: () => void } | null
}) {
  const { detail, context, rows, narrow, edit } = editorProps
  const { changes, previous } = history
  const slots = use(SimulatorSlotsContext)
  const [watch, scrolled] = useScrolledPast()
  const needsConversion = rows.some((row) => {
    if (row.kind !== 'equipment') {
      return false
    }
    const draft = changes.equipment[row.slot.slotId]

    return !!draft && blackFangConversionOf(row.slot, draft.variantId) !== null
  })
  const prices = useConversionPrices(needsConversion)
  const conversions = prices.status === 'success' ? prices.value : undefined
  const diff = useMemo(
    () => simulatorDiffOf(context, changes, conversions),
    [context, changes, conversions]
  )
  const undo = previous.length ? () => edit({ type: 'undo' }) : undefined
  const reset = () => edit({ type: 'reset' })
  const { buff } = detail
  const wornLevel =
    context.switching?.level ??
    [buff.equipment, buff.avatar, buff.creature].find(
      (section) => section?.skillInfo?.option?.level != null
    )?.skillInfo?.option?.level ??
    null
  function loadPreset(saved: SimulatorChanges) {
    edit({ type: 'loadPreset', changes: saved, context })
  }
  const toolbar = (
    <SimulatorActions
      context={context}
      changes={changes}
      dirty={dirty}
      diff={diff}
      narrow={narrow}
      onUndo={undo}
      onReset={reset}
      presets={
        <SimulatorPresets
          detail={detail}
          context={context}
          changes={changes}
          narrow={narrow}
          simulation={simulation}
          wornLevel={wornLevel}
          dirty={dirty}
          onLoad={loadPreset}
        />
      }
    />
  )
  const resultProps = { detail, simulation, buffLevel: changes.buffLevel, wornLevel }
  const results = <SimulationResults {...resultProps} />
  const compactResults = <SimulationResults {...resultProps} compact />
  const mobileResults = (
    <div className="flex w-full items-start justify-around gap-2 [&_.stat]:items-center [&_.stat_.inline-flex]:flex-col [&_.stat_.inline-flex]:items-center [&_.stat_.inline-flex]:gap-0">
      {compactResults}
    </div>
  )

  function dismissExit(open: boolean) {
    if (!open) {
      exit?.reset()
    }
  }

  return (
    <div className="site-panels max-md:pb-[calc(2*var(--spacing-16)+env(safe-area-inset-bottom))]">
      {slots ? (
        <>
          {!narrow && slots.stats && createPortal(results, slots.stats)}
          {slots.actions && createPortal(toolbar, slots.actions)}
        </>
      ) : (
        <>
          {!narrow && (
            <div ref={watch} className="site-panel flex items-center gap-4">
              {results}
            </div>
          )}
          {toolbar}
        </>
      )}
      {!narrow && (
        <SimulatorSummaryBar
          shown={slots?.scrolled ?? scrolled}
          detail={detail}
          simulation={simulation}
          compact={
            <>
              <div className="flex items-start gap-4 [&_.stat]:items-center [&_.stat_.inline-flex]:flex-col [&_.stat_.inline-flex]:items-center [&_.stat_.inline-flex]:gap-0">
                {compactResults}
              </div>
              <Button size="sm" variant="ghost" disabled={!undo} onClick={undo}>
                되돌리기
              </Button>
            </>
          }
        />
      )}
      {exit && (
        <SimulatorWindow title="페이지 이동" narrow={narrow} onOpenChange={dismissExit}>
          <p className="m-0 text-sm text-fg-muted">편집 중인 내용이 모두 사라집니다. 이동할까요?</p>
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={exit.reset}>
              취소
            </Button>
            <Button size="sm" variant="primary" onClick={exit.proceed}>
              이동
            </Button>
          </div>
        </SimulatorWindow>
      )}
      <EquipmentEditor
        {...editorProps}
        changes={changes}
        diff={diff}
        mobileResults={mobileResults}
        undo={undo}
      />
    </div>
  )
}

export function EquipmentEditor({
  detail,
  catalogStatus,
  context,
  rows,
  targets,
  changes,
  edit,
  actions,
  narrow,
  oath,
  setPoints,
  diff = simulatorDiffOf(context, changes),
  mobileResults,
  undo,
  skillOptions
}: EditorProps & {
  changes: SimulatorChanges
  diff?: ReturnType<typeof simulatorDiffOf>
  mobileResults?: ReactNode
  undo?: (() => void) | undefined
  skillOptions?: { oathOption: SimulatorOathOption | null; platinums: SimulatorPlatinums }
}) {
  const redesigned = skillOptions === undefined
  const platinums = skillOptions?.platinums ?? NO_PLATINUMS
  const editorStart = useRef<HTMLDivElement>(null)
  const [section, setSection] = useState('equipment')
  const [panel, setPanel] = useState<{ key: string; enchant: boolean } | null>(null)
  const changed = new Set(
    [...diff.direct, ...diff.automatic].flatMap((entry) =>
      'slotId' in entry ? [entry.slotId] : []
    )
  )
  const catalog = redesigned ? simulatorCatalogFor(context, changes) : undefined
  const catalogProps = { detail, catalog, catalogStatus, changes, edit }
  const selected = targets.find((target) => target.key === panel?.key)
  const bulkOpen = panel?.key === 'bulk'
  const title = selected ? targetTitleOf(selected) : '일괄 변경'
  const equipmentSlot = selected?.kind === 'equipment' ? selected.slot : null
  let panelTitle = title
  if (redesigned && equipmentSlot && !narrow) {
    const category = panel?.enchant ? '마법부여' : '장비'
    panelTitle = `${title} ${category}`
  }
  const sections = redesigned
    ? SECTIONS
    : SECTIONS.map((item) => (item.value === 'oath' ? { ...item, label: '서약' } : item))
  const slotsInOrder = [
    ...targets.filter((target) => target.kind === 'equipment'),
    ...targets.filter((target) => target.kind === 'slotItem')
  ]
  const index = slotsInOrder.findIndex((target) => target.key === selected?.key)

  function close() {
    setPanel(null)
  }
  function select(key: string, enchant = false) {
    if (!narrow && key === panel?.key && enchant === panel.enchant) {
      close()

      return
    }
    setPanel({ key, enchant })
  }
  function changeSection(next: string) {
    setSection(next)
    close()
    if (skillOptions) {
      editorStart.current?.scrollIntoView({ block: 'start' })
    } else {
      window.scrollTo(0, 0)
    }
  }
  function move(offset: number) {
    const next = slotsInOrder[index + offset]
    if (next) {
      select(next.key)
    }
  }

  const previousSlot = () => move(-1)
  const nextSlot = () => move(1)
  const bulkTarget = { rows, oath }
  const bulkActions = {
    statusOf: (bulk: BulkChange) => bulkStatusOf(bulk, bulkTarget, changes),
    onChange: (bulk: BulkChange) => edit({ type: 'bulk', bulk, ...bulkTarget })
  }
  function changeEnchant(patch: Partial<SlotDraft>) {
    if (selected?.kind === 'equipment') {
      actions.onChange(selected.slot, patch)
    }
  }
  function changeOpen(open: boolean) {
    if (!open) {
      close()
    }
  }

  function editPicker(value: string) {
    if (selected) {
      select(selected.key, value === 'enchant')
    }
  }

  const closeButton = (
    <IconButton aria-label="닫기" size="sm" icon={<CloseIcon />} onClick={close} />
  )
  const closeInBulkRow = redesigned && bulkOpen && !narrow

  function panelControls() {
    if (bulkOpen) {
      return (
        <BulkEditor
          actions={bulkActions}
          redesigned={redesigned}
          closeButton={closeInBulkRow && closeButton}
        />
      )
    }

    if (!selected) {
      return null
    }

    if (equipmentSlot && panel?.enchant) {
      const draft = draftOf(equipmentSlot, changes)
      if (redesigned) {
        return <EnchantPicker slot={equipmentSlot} draft={draft} onChange={changeEnchant} />
      }

      if (!narrow) {
        return (
          <div className="p-3">
            <EnchantControl
              slot={equipmentSlot}
              slotLabel={title}
              draft={draft}
              onChange={changeEnchant}
            />
          </div>
        )
      }
    }

    return (
      <SlotEditor
        key={selected.key}
        inline={!narrow}
        redesigned={redesigned && selected.kind === 'equipment'}
        target={selected}
        platinums={platinums}
        changes={changes}
        actions={actions}
      />
    )
  }

  const controls = panelControls()

  const editor = !narrow && controls && (
    <aside
      aria-label={panelTitle}
      className={
        redesigned
          ? 'border-b border-line bg-inset'
          : 'max-h-[55dvh] overflow-auto border-b border-line bg-inset'
      }
    >
      {!closeInBulkRow && (
        <div
          className={
            redesigned
              ? 'section-title justify-between bg-inset'
              : 'section-title sticky top-0 z-10 justify-between bg-inset'
          }
        >
          <h3>{panelTitle}</h3>
          {closeButton}
        </div>
      )}
      {controls}
    </aside>
  )
  const list = { targets, changes, selectedKey: panel?.key, onSelect: select }

  return (
    <div ref={editorStart} className="site-panels min-w-0 scroll-mt-(--summary-height)">
      {(!narrow || section === 'equipment') && (
        <ItemTooltipRoleProvider role={detail.card?.role}>
          <InlineEquipment
            {...list}
            platinums={platinums}
            rows={rows}
            changed={changed}
            narrow={narrow}
            setPoint={setPoints.equipment}
            editor={editor}
            bulkEditor={bulkOpen && editor}
            redesigned={redesigned}
            enchantSelected={panel?.enchant ?? false}
            actions={actions}
            bulkActions={bulkActions}
          />
        </ItemTooltipRoleProvider>
      )}
      {(!narrow || section !== 'equipment') && (
        <div className="grid items-start gap-(--site-panel-gap) md:grid-cols-2">
          {(!narrow || section === 'oath') && (
            <OathComposer
              oath={oath}
              setPoint={setPoints.oath}
              changes={changes}
              edit={edit}
              onSetChange={actions.onOathSetChange}
              oathOption={skillOptions?.oathOption ?? null}
              onOptionChange={actions.onOathSetOptionChange}
              upgradeTrack={
                redesigned && (
                  <UpgradeTrack
                    inOath
                    upgrade={oath.upgrade}
                    upgradeOptionsShown
                    changes={changes}
                    actions={actions}
                  />
                )
              }
            />
          )}
          {(!narrow || section === 'etc') &&
            (redesigned ? (
              <div className="flex min-w-0 flex-col gap-(--site-panel-gap)">
                <AvatarEmblemEditor
                  {...catalogProps}
                  presetAvailable={context.avatarPresetAvailable}
                />
                {context.switching && (
                  <Switching
                    detail={detail}
                    switching={context.switching}
                    changes={changes}
                    actions={actions}
                  />
                )}
                <ArtifactEditor {...catalogProps} />
              </div>
            ) : (
              <SecondaryControls
                upgrade={oath.upgrade}
                upgradeOptionsShown
                weaponAvatar={platinums.weaponAvatar}
                avatarPresetAvailable={context.avatarPresetAvailable}
                switching={context.switching}
                changes={changes}
                actions={actions}
              />
            ))}
        </div>
      )}
      {narrow && (
        <>
          <div className="fixed inset-x-0 bottom-0 z-sticky grid justify-items-center gap-2 border-t border-line bg-canvas px-3 pt-2 pb-[calc(var(--spacing-2)+env(safe-area-inset-bottom))] shadow-panel">
            <div className="flex w-full items-center justify-between gap-2 [&_.chip]:px-2">
              <SegmentedChips>
                <ChipGroup
                  aria-label="편집 구역"
                  items={sections}
                  value={section}
                  onValueChange={changeSection}
                />
              </SegmentedChips>
              {redesigned && (
                <Button size="sm" variant="ghost" disabled={!undo} onClick={undo}>
                  되돌리기
                </Button>
              )}
            </div>
            {mobileResults}
          </div>
          <BottomSheet
            open={!!panel}
            title={title}
            bodyPadding="none"
            onOpenChange={changeOpen}
            footer={
              redesigned ? (
                <div className="flex w-full items-center justify-between gap-2">
                  <div className="min-w-0 grow">{mobileResults}</div>
                  {undo && (
                    <Button size="sm" variant="ghost" onClick={undo}>
                      되돌리기
                    </Button>
                  )}
                </div>
              ) : (
                mobileResults
              )
            }
          >
            {redesigned && equipmentSlot && selected && (
              <div className="flex justify-center border-b border-line px-4 py-2">
                <SegmentedChips>
                  <ChipGroup
                    aria-label="편집 항목"
                    items={[
                      { label: '장비', value: 'item' },
                      {
                        label: '마법부여',
                        value: 'enchant',
                        disabled: !hasEquipmentItem(equipmentSlot, draftOf(equipmentSlot, changes))
                      }
                    ]}
                    value={panel?.enchant ? 'enchant' : 'item'}
                    onValueChange={editPicker}
                  />
                </SegmentedChips>
              </div>
            )}
            {!redesigned && index >= 0 && (
              <div className="flex justify-between px-4">
                <Button size="sm" disabled={index === 0} onClick={previousSlot}>
                  이전 부위
                </Button>
                <Button size="sm" disabled={index === slotsInOrder.length - 1} onClick={nextSlot}>
                  다음 부위
                </Button>
              </div>
            )}
            <ItemTooltipRoleProvider role={detail.card?.role}>{controls}</ItemTooltipRoleProvider>
          </BottomSheet>
        </>
      )}
    </div>
  )
}
