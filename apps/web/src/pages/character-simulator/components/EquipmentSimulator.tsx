import { BottomSheet, Button, ChipGroup, CloseIcon, IconButton } from '@dfragon/ui'
import { type ReactNode, use, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { type CharacterDetailView, ServerBadge } from '#entities/character'
import type { EquipmentSimulationResult } from '#entities/character-detail'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { SimulatorSlotsContext, useScrolledPast } from '#widgets/character-page-header'
import { ItemTooltipRoleProvider } from '#widgets/item-tooltip'
import { useConversionPrices } from '#pages/character-simulator/api/useConversionPrices'
import { type BulkChange, bulkStatusOf } from '#pages/character-simulator/model/simulator-bulk'
import { simulatorDiffOf } from '#pages/character-simulator/model/simulator-diff'
import {
  blackFangConversionOf,
  draftOf,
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
import type { RestoreContext } from '#pages/character-simulator/model/simulator-share'
import {
  type SimulatorTarget,
  targetTitleOf
} from '#pages/character-simulator/model/simulator-target'
import { BulkEditor } from './BulkEditor'
import { OathComposer } from './OathComposer'
import { SecondaryControls } from './SecondaryControls'
import { useEquipmentSelection } from '#pages/character-simulator/model/useEquipmentSelection'
import { InlineEquipment } from './InlineEquipment'
import { SimulationResults } from './SimulationResults'
import { SimulatorActions } from './SimulatorActions'
import { SimulatorPresets } from './SimulatorPresets'
import { EnchantControl } from './SlotControls'
import { SlotEditor, type SlotEditorActions } from './SlotEditor'

type EditorProps = {
  detail: CharacterDetailView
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
  { label: '서약', value: 'oath' },
  { label: '아바타, 스위칭', value: 'etc' }
]

export function EquipmentSimulator({
  history,
  simulation,
  ...editorProps
}: EditorProps & { history: SimulatorHistory; simulation: EquipmentSimulationResult }) {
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
  const loadPreset = (saved: SimulatorChanges) =>
    edit({ type: 'loadPreset', changes: saved, context })
  const toolbar = (
    <SimulatorActions
      context={context}
      changes={changes}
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
          onLoad={loadPreset}
        />
      }
    />
  )
  const results = (
    <SimulationResults
      detail={detail}
      simulation={simulation}
      buffLevel={changes.buffLevel}
      wornLevel={wornLevel}
    />
  )
  const mobileResults = (
    <div className="flex w-full justify-around gap-2 [&_.stat]:items-center [&_.stat]:gap-0 [&_.stat-value]:text-sm [&_.stat_.inline-flex]:flex-col [&_.stat_.inline-flex]:items-center [&_.stat_.inline-flex]:gap-0">
      {results}
    </div>
  )
  const { character } = detail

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
      {!narrow && (slots?.scrolled ?? scrolled) && (
        <div className="site-simulator-summary fixed inset-x-0 top-(--site-sticky-top,0px) z-sticky">
          <div className="site-panel flex items-center gap-4 border-b border-line px-4 py-2 whitespace-nowrap [&_.stat]:flex-row [&_.stat]:items-center [&_.stat-value]:text-sm">
            <ServerBadge serverId={character.serverId} />
            <strong className="me-auto min-w-0 truncate">{character.characterName}</strong>
            {results}
            <Button size="sm" variant="ghost" disabled={!undo} onClick={undo}>
              되돌리기
            </Button>
          </div>
        </div>
      )}
      <EquipmentEditor
        {...editorProps}
        changes={changes}
        diff={diff}
        mobileResults={mobileResults}
      />
    </div>
  )
}

export function EquipmentEditor({
  detail,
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
  skillOptions
}: EditorProps & {
  changes: SimulatorChanges
  diff?: ReturnType<typeof simulatorDiffOf>
  mobileResults?: ReactNode
  skillOptions?: { oathOption: SimulatorOathOption | null; platinums: SimulatorPlatinums }
}) {
  const platinums = skillOptions?.platinums ?? NO_PLATINUMS
  const editorStart = useRef<HTMLDivElement>(null)
  const [section, setSection] = useState('equipment')
  const [panel, setPanel] = useState<{ key: string; enchant: boolean } | null>(null)
  const changed = new Set(
    [...diff.direct, ...diff.automatic].flatMap((entry) =>
      'slotId' in entry ? [entry.slotId] : []
    )
  )
  const selected = targets.find((target) => target.key === panel?.key)
  const bulkOpen = panel?.key === 'bulk'
  const title = selected ? targetTitleOf(selected) : '일괄 변경'
  const selection = useEquipmentSelection(targets, changes)
  const slotsInOrder = [
    ...selection.equipment,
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
  const bulkTarget = { rows: selection.selectedRows, oath, selectedOnly: true }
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

  const controls = bulkOpen ? (
    <BulkEditor rows={selection.selectedRows} changes={changes} actions={bulkActions} />
  ) : (
    selected && (
      <ItemTooltipRoleProvider role={detail.card?.role}>
        {!narrow && panel?.enchant && selected.kind === 'equipment' ? (
          <div className="p-3">
            <EnchantControl
              slot={selected.slot}
              slotLabel={title}
              draft={draftOf(selected.slot, changes)}
              onChange={changeEnchant}
            />
          </div>
        ) : (
          <SlotEditor
            key={selected.key}
            inline={!narrow}
            target={selected}
            platinums={platinums}
            changes={changes}
            actions={actions}
          />
        )}
      </ItemTooltipRoleProvider>
    )
  )
  const editor = !narrow && controls && (
    <aside aria-label={title} className="max-h-[55dvh] overflow-auto border-b border-line bg-inset">
      <div className="section-title sticky top-0 z-10 justify-between bg-inset">
        <h2>{title}</h2>
        <IconButton aria-label="닫기" size="sm" icon={<CloseIcon />} onClick={close} />
      </div>
      {controls}
    </aside>
  )
  const list = { targets, changes, selectedKey: selected?.key, onSelect: select }

  return (
    <div ref={editorStart} className="site-panels min-w-0 scroll-mt-(--summary-height)">
      {(!narrow || section === 'equipment') && (
        <InlineEquipment
          {...list}
          platinums={platinums}
          rows={rows}
          selection={selection}
          changed={changed}
          narrow={narrow}
          setPoint={setPoints.equipment}
          editor={editor}
          bulkEditor={bulkOpen && editor}
          onChange={actions.onChange}
          bulkActions={bulkActions}
        />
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
            />
          )}
          {(!narrow || section === 'etc') && (
            <SecondaryControls
              upgrade={oath.upgrade}
              upgradeOptionsShown={!!skillOptions}
              weaponAvatar={platinums.weaponAvatar}
              avatarPresetAvailable={context.avatarPresetAvailable}
              switching={context.switching}
              changes={changes}
              actions={actions}
            />
          )}
        </div>
      )}
      {narrow && (
        <>
          <div className="fixed inset-x-0 bottom-0 z-sticky grid justify-items-center gap-2 border-t border-line bg-canvas px-3 pt-2 pb-[calc(var(--spacing-2)+env(safe-area-inset-bottom))] shadow-panel">
            <SegmentedChips>
              <ChipGroup
                aria-label="편집 구역"
                items={SECTIONS}
                value={section}
                onValueChange={changeSection}
              />
            </SegmentedChips>
            {mobileResults}
          </div>
          <BottomSheet
            open={!!panel}
            title={title}
            bodyPadding="none"
            onOpenChange={changeOpen}
            footer={mobileResults}
          >
            {index >= 0 && (
              <div className="flex justify-between px-4">
                <Button size="sm" disabled={index === 0} onClick={previousSlot}>
                  이전 부위
                </Button>
                <Button size="sm" disabled={index === slotsInOrder.length - 1} onClick={nextSlot}>
                  다음 부위
                </Button>
              </div>
            )}
            {controls}
          </BottomSheet>
        </>
      )}
    </div>
  )
}
