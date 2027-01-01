import { formatNumber } from '@dfragon/lib/number-format'
import { Button, Tabs } from '@dfragon/ui'
import { useMemo, useState, useSyncExternalStore } from 'react'
import {
  dealerCriticalRateOf,
  displayJobName,
  Portrait,
  ServerBadge,
  SCORE_TONES,
  toScoreView
} from '#entities/character'
import { CharacterSummaryEnhancements } from '#pages/character'
import { ClipboardCopyButton } from '#shared/ui/ClipboardCopyButton'
import { LoadingLine } from '#shared/ui/LoadingLine'
import { useScrolledPast } from '#widgets/character-page-header'
import { Delta, Segments } from './Controls'
import { Equipment } from './Equipment'
import { Oath, Secondary } from './Oath'
import { initialSlots, Presets, Window } from './Presets'
import {
  amplified,
  changed,
  changes,
  type Draft,
  type EditProps,
  fixture,
  metrics,
  type Scene
} from './simulator.fixture'
import './simulator.css'

const QUERY = '(width < 768px)'
function subscribe(listener: () => void) {
  const media = window.matchMedia(QUERY)
  media.addEventListener('change', listener)

  return () => media.removeEventListener('change', listener)
}
function narrow() {
  return window.matchMedia(QUERY).matches
}

function Results({
  example,
  draft,
  scene,
  compact
}: {
  example: EditProps['example']
  draft: Draft
  scene: Scene
  compact: boolean
}) {
  const { worn, detail, role } = example
  const { label } = toScoreView(detail.card)
  const now = metrics(example, draft)
  const initial = metrics(example, worn)
  const error = scene === 'error' ? '계산 실패' : null
  const state = scene === 'loading' ? '계산 중' : error
  const buff = (
    <div className="stat">
      <span className="stat-label">버프 강화</span>
      <span className="num font-semibold">Lv. {now.buff}</span>
      <Delta value={now.buff - initial.buff} />
    </div>
  )

  return (
    <div className="sim-results" data-compact={compact} aria-live="polite">
      <div className="stat">
        <span className="stat-label">명성</span>
        <span className="stat-value text-game-fame">
          {formatNumber(scene === 'error' ? initial.fame : now.fame)}
        </span>
        {scene !== 'error' && <Delta value={now.fame - initial.fame} />}
      </div>
      <div className="stat">
        <span className="stat-label">{label}</span>
        {state ? (
          <strong className={scene === 'error' ? 'text-fg-danger' : 'text-fg-muted'}>
            {state}
          </strong>
        ) : (
          <>
            <span className={`stat-value ${SCORE_TONES[role]}`}>{formatNumber(now.score)}</span>
            <Delta value={now.score - initial.score} />
          </>
        )}
      </div>
      {compact ? (
        buff
      ) : (
        <CharacterSummaryEnhancements
          mistLevel={detail.mistAssimilation?.level}
          criticalRate={dealerCriticalRateOf(detail)}
        >
          {buff}
        </CharacterSummaryEnhancements>
      )}
    </div>
  )
}

function historyOf(scene: Scene, worn: Draft) {
  if (scene === 'bulk') {
    return [worn, amplified(worn)]
  }

  if (['changed', 'compare', 'save', 'guest', 'error', 'loading'].includes(scene)) {
    return [worn, changed(worn)]
  }

  return [worn]
}

export function SimulatorBoard({ scene }: { scene: Scene }) {
  const mobile = useSyncExternalStore(subscribe, narrow)
  const example = useMemo(() => fixture(scene), [scene])
  const { detail, worn } = example
  const { character } = detail
  const [history, setHistory] = useState(() => historyOf(scene, worn))
  const [slots, setSlots] = useState(() => initialSlots(worn, scene === 'compare'))
  const [panel, setPanel] = useState(['save', 'guest', 'compare'].includes(scene) ? 'presets' : '')
  const firstSection = scene === 'avatar' ? '아바타, 스위칭' : '장비'
  const [section, setSection] = useState(
    scene === 'exchange' || scene === 'emptyOath' ? '서약' : firstSection
  )
  const [watch, scrolled] = useScrolledPast()
  const draft = history[history.length - 1]
  const names = changes(worn, draft)
  function edit(patch: Partial<Draft>) {
    const next = { ...draft, ...patch }
    if (changes(draft, next).length) {
      setHistory([...history, next])
    }
  }
  function close() {
    setPanel('')
  }
  function load(saved: Draft) {
    edit(saved)
    close()
  }
  function undo() {
    setHistory(history.slice(0, -1))
  }
  const props = { draft, example, edit }
  const showPresets = () => setPanel('presets')
  const showChanges = () => setPanel('changes')
  const reset = () => edit(worn)
  const changeSection = (next: string) => {
    setSection(next)
    window.scrollTo(0, 0)
  }
  const actions = (
    <div className="sim-actions">
      <Button size="sm" variant="primary" onClick={showPresets}>
        프리셋
      </Button>
      <Button size="sm" variant="ghost" disabled={!names.length} onClick={showChanges}>
        변경 {names.length}
      </Button>
      <Button size="sm" variant="ghost" disabled={history.length < 2} onClick={undo}>
        되돌리기
      </Button>
      <Button size="sm" variant="ghost" disabled={!names.length} onClick={reset}>
        초기화
      </Button>
      <ClipboardCopyButton label="공유" text={window.location.href} />
    </div>
  )

  return (
    <div className="site-panels sim-board">
      {scene === 'loading' && <LoadingLine />}
      <section ref={watch} className="site-panel sim-summary" aria-label="캐릭터 요약">
        <div className="portrait portrait-lg">
          <Portrait
            src={
              example.role === 'dealer'
                ? './boards/adventure2978/01.png'
                : './boards/adventure2978/02.png'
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
          <div className="text-fg-muted">
            {displayJobName(character, example.role)} Lv. {character.level}
          </div>
        </div>
        {!mobile && <Results example={example} draft={draft} scene={scene} compact={false} />}
      </section>
      <div className="site-panel sim-tabs">
        {!mobile && (
          <Tabs.Root value="장비 시뮬레이터">
            <Tabs.List aria-label="캐릭터 상세">
              {['장비', '스킬', '아바타', '스탯', '히스토리', '장비 시뮬레이터'].map((title) => (
                <Tabs.Tab key={title} value={title}>
                  {title}
                </Tabs.Tab>
              ))}
            </Tabs.List>
          </Tabs.Root>
        )}
        {actions}
      </div>
      {(!mobile || section === '장비') && <Equipment {...props} scene={scene} mobile={mobile} />}
      {(!mobile || section !== '장비') && (
        <div className="sim-lower">
          {(!mobile || section === '서약') && (
            <Oath {...props} exchange={scene === 'exchange' && draft.crystals === worn.crystals} />
          )}
          {(!mobile || section === '아바타, 스위칭') && <Secondary {...props} />}
        </div>
      )}
      {mobile ? (
        <div className="sim-fixed">
          <Segments
            label="편집 구역"
            options={['장비', '서약', '아바타, 스위칭']}
            value={section}
            change={changeSection}
          />
          <Results example={example} draft={draft} scene={scene} compact />
        </div>
      ) : (
        scrolled && (
          <div className="site-simulator-summary sim-sticky">
            <strong>{character.characterName}</strong>
            <Results example={example} draft={draft} scene={scene} compact />
            <Button size="sm" variant="ghost" disabled={history.length < 2} onClick={undo}>
              되돌리기
            </Button>
          </div>
        )
      )}
      {panel === 'presets' && (
        <Presets
          example={example}
          draft={draft}
          mobile={mobile}
          compare={scene === 'compare'}
          member={scene === 'save'}
          slots={slots}
          onSlots={setSlots}
          load={load}
          close={close}
        />
      )}
      {panel === 'changes' && (
        <Window title={`변경 ${names.length}`} mobile={mobile} close={close}>
          <div className="flex flex-wrap gap-4">
            {names.map((name) => (
              <strong key={name}>{name}</strong>
            ))}
          </div>
        </Window>
      )}
    </div>
  )
}
