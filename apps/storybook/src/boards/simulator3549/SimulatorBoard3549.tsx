import { formatNumber } from '@dfragon/lib/number-format'
import { Button, ChipGroup, Tabs } from '@dfragon/ui'
import { useMemo, useState, useSyncExternalStore } from 'react'
import {
  dealerCriticalRateOf,
  displayJobName,
  Portrait,
  SCORE_TONES,
  ServerBadge,
  toScoreView
} from '#entities/character'
import { BuffButton, CharacterSummaryEnhancements } from '#pages/character'
import { ClipboardCopyButton } from '#shared/ui/ClipboardCopyButton'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { useScrolledPast } from '#widgets/character-page-header'
import { AvatarSwitchingSection } from './AvatarSwitchingSection'
import { EquipmentSection } from './EquipmentSection'
import { OathSection } from './OathSection'
import { initialPresets, ModalFrame, PresetsModal } from './PresetsModal'
import {
  applyBulkReinforce,
  applyDigacy,
  applyFullTune,
  buildExample,
  computeDiff,
  computeMetrics,
  type DraftState,
  type Scene,
  type SimulatorExample,
  SKILL_ICONS
} from './simulator3549.fixture'

const NARROW_QUERY = '(width < 768px)'
function subscribeNarrow(cb: () => void) {
  const m = window.matchMedia(NARROW_QUERY)
  m.addEventListener('change', cb)

  return () => m.removeEventListener('change', cb)
}
function isNarrow() {
  return window.matchMedia(NARROW_QUERY).matches
}

function DeltaBadge({ value, changed }: { value: number; changed: boolean }) {
  if (value === 0) {
    if (!changed) {
      return null
    }

    return <span className="num text-xs font-medium text-fg-subtle">±0</span>
  }

  return (
    <span
      className={`num text-xs font-medium ${value > 0 ? 'text-game-increase' : 'text-game-decrease'}`}
    >
      {formatNumber(value, { signDisplay: 'always' })}
    </span>
  )
}

function SummaryMetrics({
  example,
  draft,
  changed,
  compact,
  defaultBuffPopover
}: {
  example: SimulatorExample
  draft: DraftState
  changed: boolean
  compact: boolean
  defaultBuffPopover: boolean
}) {
  const { detail, role, buffView } = example
  const { label } = toScoreView(detail.card)
  const m = computeMetrics(example, draft)

  const buffElement = compact ? (
    <div className="stat">
      <span className="stat-label">버프 강화</span>
      <span className="stat-value">{formatNumber(m.buffLevel)}</span>
      <DeltaBadge value={m.buffDelta} changed={false} />
    </div>
  ) : (
    <div className="flex items-start gap-2">
      <BuffButton
        view={{ ...buffView, level: m.buffLevel }}
        icon={SKILL_ICONS[buffView.skillName] ?? null}
        defaultOpen={defaultBuffPopover}
      />
      {m.buffDelta !== 0 && (
        <span className="pt-4">
          <DeltaBadge value={m.buffDelta} changed />
        </span>
      )}
    </div>
  )

  return (
    <div
      className={`flex items-start whitespace-nowrap ${
        compact ? 'justify-around gap-4 [&_.stat]:items-center' : 'ms-auto gap-6'
      }`}
      aria-live="polite"
    >
      <div className="stat">
        <span className="stat-label">명성</span>
        <span className="stat-value text-game-fame">{formatNumber(m.fame)}</span>
        <DeltaBadge value={m.fameDelta} changed={changed} />
      </div>
      <div className="stat">
        <span className="stat-label">{label}</span>
        <span className={`stat-value ${SCORE_TONES[role]}`}>{formatNumber(m.score)}</span>
        <DeltaBadge value={m.scoreDelta} changed={changed} />
      </div>
      {compact ? (
        buffElement
      ) : (
        <CharacterSummaryEnhancements
          mistLevel={detail.mistAssimilation?.level}
          criticalRate={dealerCriticalRateOf(detail)}
        >
          {buffElement}
        </CharacterSummaryEnhancements>
      )}
    </div>
  )
}

function initialDraftOf(scene: Scene, worn: DraftState): DraftState {
  if (scene === 'digacy') {
    return applyDigacy(applyFullTune(worn))
  }

  if (scene === 'compare') {
    return applyBulkReinforce(worn, '증폭', 12)
  }

  return worn
}

function initialOpenPanelOf(scene: Scene) {
  if (scene === 'weapon' || scene === 'digacy') {
    return { kind: 'item' as const, slotId: 'WEAPON' }
  }

  if (scene === 'enchant') {
    return { kind: 'enchant' as const, slotId: 'AMULET' }
  }

  return null
}

function initialMobileSectionOf(scene: Scene): 'equipment' | 'oath' | 'etc' {
  if (scene === 'oath') {
    return 'oath'
  }

  if (scene === 'buffer' || scene === 'buff') {
    return 'etc'
  }

  return 'equipment'
}

export function SimulatorBoard3549({ scene }: { scene: Scene }) {
  const mobile = useSyncExternalStore(subscribeNarrow, isNarrow)
  const example = useMemo(() => buildExample(scene), [scene])
  const { detail, worn, role } = example
  const { character } = detail

  const [history, setHistory] = useState<DraftState[]>(() => {
    const start = initialDraftOf(scene, worn)
    if (start === worn) {
      return [worn]
    }

    return [worn, start]
  })
  const [presets, setPresets] = useState(() => initialPresets(example))
  const [modal, setModal] = useState<'presets' | 'changes' | null>(
    scene === 'compare' ? 'presets' : null
  )
  const [pendingTab, setPendingTab] = useState<string | null>(null)
  const [mobileSection, setMobileSection] = useState<'equipment' | 'oath' | 'etc'>(() =>
    initialMobileSectionOf(scene)
  )
  const [watchHeader, scrolled] = useScrolledPast()

  const draft = history[history.length - 1]
  const diff = useMemo(() => computeDiff(example, worn, draft), [example, worn, draft])
  const changed = diff.length > 0

  function edit(next: DraftState) {
    setHistory((prev) => [...prev, next])
  }

  function undo() {
    setHistory((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev))
  }

  function reset() {
    edit(worn)
  }

  function openPresets() {
    setModal('presets')
  }

  function openChanges() {
    setModal('changes')
  }

  function closeModal() {
    setModal(null)
  }

  function loadPreset(saved: DraftState) {
    edit(saved)
    setModal(null)
  }

  function changeMobileSection(value: string) {
    setMobileSection(value as 'equipment' | 'oath' | 'etc')
  }

  function handleTabChange(nextTab: string) {
    if (nextTab === '장비 시뮬레이터') {
      return
    }

    if (changed) {
      setPendingTab(nextTab)
    }
  }

  function cancelLeave() {
    setPendingTab(null)
  }

  function confirmLeave() {
    setPendingTab(null)
    setHistory([worn])
  }

  const mobileMetrics = (
    <SummaryMetrics
      example={example}
      draft={draft}
      changed={changed}
      compact
      defaultBuffPopover={false}
    />
  )

  return (
    <div className="site-panels text-sm max-md:pb-[calc(2*var(--spacing-16)+env(safe-area-inset-bottom))]">
      <section
        ref={watchHeader}
        aria-label="캐릭터 요약"
        className="site-panel flex flex-wrap items-center gap-4 p-4"
      >
        <div className="portrait portrait-lg">
          <Portrait
            src={
              role === 'dealer' ? './boards/adventure2978/01.png' : './boards/adventure2978/02.png'
            }
            jobName={character.jobName}
          />
        </div>
        <div className="flex flex-col gap-1">
          <h1 className="screen-title">{character.characterName}</h1>
          <div className="flex items-center gap-2 text-xs">
            <ServerBadge serverId={character.serverId} />
            <span className="text-fg-adventure">{character.adventureName}</span>
            <span className="text-fg-guild">{character.guildName}</span>
          </div>
          <div className="text-xs text-fg-muted">
            {displayJobName(character, role)} Lv. {character.level}
          </div>
        </div>
        {!mobile && (
          <SummaryMetrics
            example={example}
            draft={draft}
            changed={changed}
            compact={false}
            defaultBuffPopover={scene === 'buff'}
          />
        )}
      </section>

      <div className="site-panel flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        {!mobile && (
          <Tabs.Root value="장비 시뮬레이터" onValueChange={handleTabChange}>
            <Tabs.List aria-label="캐릭터 상세">
              {['장비', '스킬', '아바타', '스탯', '히스토리', '장비 시뮬레이터'].map((tab) => (
                <Tabs.Tab key={tab} value={tab}>
                  {tab}
                </Tabs.Tab>
              ))}
            </Tabs.List>
          </Tabs.Root>
        )}
        <div className="flex flex-wrap items-center gap-2 max-md:w-full max-md:justify-between max-md:gap-1 max-md:[&_.btn]:px-2 max-md:[&_.btn]:text-xs">
          <Button size="sm" variant="primary" onClick={openPresets}>
            프리셋
          </Button>
          <Button size="sm" variant="ghost" disabled={!changed} onClick={openChanges}>
            변경 {formatNumber(diff.length)}
          </Button>
          <Button size="sm" variant="ghost" disabled={history.length < 2} onClick={undo}>
            되돌리기
          </Button>
          <Button size="sm" variant="ghost" disabled={!changed} onClick={reset}>
            초기화
          </Button>
          <ClipboardCopyButton label="공유" text={window.location.href} />
        </div>
      </div>

      {(!mobile || mobileSection === 'equipment') && (
        <EquipmentSection
          example={example}
          draft={draft}
          mobile={mobile}
          initialPanel={initialOpenPanelOf(scene)}
          onEdit={edit}
          undo={history.length > 1 ? undo : undefined}
          mobileFooter={mobileMetrics}
        />
      )}

      {(!mobile || mobileSection !== 'equipment') && (
        <div className="grid items-start gap-(--site-panel-gap) md:grid-cols-2">
          {(!mobile || mobileSection === 'oath') && (
            <OathSection example={example} draft={draft} onEdit={edit} />
          )}
          {(!mobile || mobileSection === 'etc') && (
            <AvatarSwitchingSection
              example={example}
              draft={draft}
              worn={worn}
              expandAvatarSockets={scene === 'buffer'}
              onEdit={edit}
            />
          )}
        </div>
      )}

      {mobile ? (
        <div className="fixed inset-x-0 bottom-0 z-sticky flex flex-col gap-2 border-t border-line bg-canvas px-3 pt-2 pb-[calc(var(--spacing-2)+env(safe-area-inset-bottom))] shadow-panel">
          <div className="flex items-center justify-between gap-2">
            <SegmentedChips>
              <ChipGroup
                aria-label="편집 구역"
                items={[
                  { label: '장비', value: 'equipment' },
                  { label: '서약, 진의', value: 'oath' },
                  { label: '아바타, 스위칭', value: 'etc' }
                ]}
                value={mobileSection}
                onValueChange={changeMobileSection}
              />
            </SegmentedChips>
            <Button size="sm" variant="ghost" disabled={history.length < 2} onClick={undo}>
              되돌리기
            </Button>
          </div>
          {mobileMetrics}
        </div>
      ) : (
        scrolled && (
          <div className="site-simulator-summary fixed inset-x-0 top-(--site-sticky-top,0px) z-sticky">
            <div className="site-panel flex items-center gap-4 border-b border-line px-4 py-2 whitespace-nowrap">
              <ServerBadge serverId={character.serverId} />
              <strong className="me-auto shrink-0">{character.characterName}</strong>
              <SummaryMetrics
                example={example}
                draft={draft}
                changed={changed}
                compact
                defaultBuffPopover={false}
              />
              <Button size="sm" variant="ghost" disabled={history.length < 2} onClick={undo}>
                되돌리기
              </Button>
            </div>
          </div>
        )
      )}

      {modal === 'presets' && (
        <PresetsModal
          example={example}
          worn={worn}
          draft={draft}
          hasUnsavedChanges={changed}
          mobile={mobile}
          defaultTab={scene === 'compare' ? 'compare' : 'list'}
          slots={presets}
          onSlots={setPresets}
          onLoad={loadPreset}
          onClose={closeModal}
        />
      )}

      {pendingTab !== null && (
        <ModalFrame title="페이지 이동" mobile={mobile} onClose={cancelLeave}>
          <div className="flex flex-col gap-4 text-sm">
            <p className="m-0 text-fg-muted">
              편집 중인 내용이 모두 사라집니다. {pendingTab} 화면으로 이동할까요?
            </p>
            <div className="flex justify-end gap-2">
              <Button size="sm" onClick={cancelLeave}>
                취소
              </Button>
              <Button size="sm" variant="primary" onClick={confirmLeave}>
                이동
              </Button>
            </div>
          </div>
        </ModalFrame>
      )}

      {modal === 'changes' && (
        <ModalFrame
          title={`변경 ${formatNumber(diff.length)}`}
          mobile={mobile}
          onClose={closeModal}
        >
          <div className="flex flex-col text-xs">
            {diff.map((entry) => (
              <div
                key={entry.key}
                className="grid grid-cols-[1fr_1.5fr_1.5fr] gap-2 border-b border-line py-2"
              >
                <strong className="text-fg">{entry.label}</strong>
                <del className="text-fg-muted">{entry.before}</del>
                <span className="font-medium text-fg">{entry.after}</span>
              </div>
            ))}
          </div>
        </ModalFrame>
      )}
    </div>
  )
}
