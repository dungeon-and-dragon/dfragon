import { Button, Chip, CloseIcon, IconButton, StatusChip, WarningIcon } from '@dfragon/ui'
import { type ChangeEvent, type FormEvent, type KeyboardEvent, useRef, useState } from 'react'
import { CHARACTER_SERVER_NAMES } from '#entities/character'
import { AdventureRosterDialog, type RosterCharacter } from '#widgets/character-table'
import { useClipboardCopy } from '#shared/lib/useClipboardCopy'
import { StateMessage } from '#shared/ui/StateMessage'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { CODE_NAMES, COMPARISON_NAME, CodeMarker, type CodeSide, type ViewMode } from './CodeMarker'
import { SkillViewer } from './SkillViewer'
import {
  characters,
  comparisonLimit,
  initialFirst,
  initialSecond,
  isCodeInput,
  loadCharacter,
  searchInput,
  type SearchInput,
  type SearchResults,
  type Scene
} from './skill-search'
import { CODE_LEGACY_B, CODE_LEVEL_105, CODE_UNAWAKENED } from './skill-tree'

export type { Scene } from './skill-search'

const VIEW_ITEMS = ['a', 'b', 'compare'] as const

function ViewSwitch({
  canCompare,
  value,
  onChange
}: {
  canCompare: boolean
  value: ViewMode
  onChange: (mode: ViewMode) => void
}): React.JSX.Element {
  function moveFocus(event: KeyboardEvent<HTMLDivElement>): void {
    const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
    const index = buttons.findIndex((button) => button === event.target)
    if (index < 0) {
      return
    }

    let next: number
    switch (event.key) {
      case 'ArrowLeft':
        next = (index + buttons.length - 1) % buttons.length
        break
      case 'ArrowRight':
        next = (index + 1) % buttons.length
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = buttons.length - 1
        break
      default:
        return
    }
    event.preventDefault()
    buttons[next].focus()
  }

  return (
    <div role="group" aria-label="보기 전환" className="chip-group" onKeyDown={moveFocus}>
      {VIEW_ITEMS.map((mode) => {
        if (mode === 'compare' && !canCompare) {
          return null
        }

        function selectMode(): void {
          onChange(mode)
        }

        return (
          <Chip
            key={mode}
            pressed={value === mode}
            onPressedChange={selectMode}
            aria-label={mode === 'compare' ? COMPARISON_NAME : `${CODE_NAMES[mode]} 보기`}
            tabIndex={value === mode ? 0 : -1}
          >
            {mode === 'compare' ? '비교' : <CodeMarker side={mode} />}
          </Chip>
        )
      })}
    </div>
  )
}

function CodeCopyButton({ side, text }: { side: CodeSide; text: string }): React.JSX.Element {
  const clipboard = useClipboardCopy(text)

  return (
    <>
      {clipboard.status === 'failed' && (
        <span role="alert" className="text-xs text-fg-danger">
          <span className="sr-only">{CODE_NAMES[side]} </span>
          클립보드에 복사하지 못했습니다.
        </span>
      )}
      <Button
        type="button"
        size="sm"
        variant={clipboard.status === 'copied' ? 'primary' : 'secondary'}
        aria-label={`${CODE_NAMES[side]} 복사`}
        onClick={clipboard.copy}
      >
        복사
      </Button>
    </>
  )
}

function CodeForm({
  initialSearch = false,
  side,
  input,
  onChange
}: {
  initialSearch?: boolean
  side: CodeSide
  input: SearchInput
  onChange: (side: CodeSide, input: SearchInput) => void
}): React.JSX.Element {
  const field = useRef<HTMLInputElement>(null)
  const [results, setResults] = useState<SearchResults | null>(() =>
    initialSearch ? { status: 'results', text: '캐릭터', matches: characters } : null
  )
  const text = input.text.trim()
  const invalid = input.status === 'error'
  const current = input.status === 'loaded' ? input.character : undefined
  const server = current ? CHARACTER_SERVER_NAMES[current.serverId] : undefined
  const submitLabel = isCodeInput(text) ? '불러오기' : '검색'

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    if (!text) {
      return
    }
    const result = searchInput(text)
    if (result.status === 'results') {
      setResults(result)

      return
    }
    onChange(side, result)
  }

  function closeResults(): void {
    setResults(null)
    field.current?.focus({ preventScroll: true })
  }

  function selectCharacter(character: RosterCharacter): void {
    onChange(side, loadCharacter(character))
    closeResults()
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    onChange(side, { status: 'draft', text: event.target.value })
  }

  function clearInput(): void {
    onChange(side, { status: 'draft', text: '' })
    field.current?.focus()
  }

  return (
    <div
      className="flex min-w-0 grow flex-col gap-2"
      data-skill-code-results={results?.matches.length}
    >
      <div className="flex min-w-0 items-center gap-1 sm:gap-2">
        <form
          role="search"
          aria-label={`${CODE_NAMES[side]} 캐릭터 검색`}
          className="flex min-w-0 grow items-center gap-1 sm:gap-2"
          onSubmit={handleSubmit}
        >
          <div className="field grow" data-invalid={invalid || undefined}>
            <label className="field-box field-box-sm gap-2">
              <CodeMarker side={side} />
              <input
                ref={field}
                type="search"
                className="field-input w-0 [&::-webkit-search-cancel-button]:hidden"
                aria-label={`${CODE_NAMES[side]} 캐릭터 이름, 스킬 트리 코드`}
                aria-invalid={invalid}
                placeholder="캐릭터명 또는 스킬 트리 코드"
                autoComplete="off"
                spellCheck={false}
                value={input.text}
                onChange={handleChange}
              />
              {server && <span className="badge shrink-0 bg-inset text-fg-muted">{server}</span>}
            </label>
          </div>
          <Button
            type="submit"
            aria-label={`${CODE_NAMES[side]} ${submitLabel}`}
            size="sm"
            variant={input.status === 'loaded' ? 'secondary' : 'primary'}
            loading={input.status === 'loading'}
            disabled={!text}
          >
            {submitLabel}
          </Button>
        </form>
        {input.status === 'loaded' && (
          <CodeCopyButton key={input.code} side={side} text={input.code} />
        )}
        {input.text !== '' && (
          <IconButton
            size="sm"
            aria-label={`${CODE_NAMES[side]} 검색어 지우기`}
            icon={<CloseIcon className="size-icon-sm" />}
            onClick={clearInput}
          />
        )}
      </div>
      {results && (
        <AdventureRosterDialog
          name={results.text}
          current={current}
          roster={{ status: 'ready', characters: results.matches }}
          select={selectCharacter}
          close={closeResults}
          retry={closeResults}
        />
      )}
      {input.status === 'error' && (
        <div role="alert" className="flex items-center gap-2 text-xs font-medium text-fg-danger">
          <WarningIcon className="size-icon-sm shrink-0" />
          <span className="sr-only">{CODE_NAMES[side]}</span>
          <span>{input.message}</span>
        </div>
      )}
    </div>
  )
}

function initialViewMode(scene: Scene): ViewMode {
  if (scene === 'compare-b' || scene === 'second') {
    return 'b'
  }

  if (scene === 'compare' || scene === 'legacy') {
    return 'compare'
  }

  return 'a'
}

export function SkillCodeBoard({ initial }: { initial: Scene }): React.JSX.Element {
  const [first, setFirst] = useState(() => initialFirst(initial))
  const [second, setSecond] = useState(() => initialSecond(initial))
  const [viewMode, setViewMode] = useState<ViewMode>(() => initialViewMode(initial))

  const loadedA = first.status === 'loaded' ? first : null
  const loadedB = second.status === 'loaded' ? second : null
  const active = viewMode === 'a' ? loadedA : loadedB
  const compareFrom = viewMode === 'compare' ? loadedA : null
  const isUnawakened = active?.code === CODE_UNAWAKENED
  const isLevelBlocked = active?.code === CODE_LEVEL_105
  const jobGrowName = isUnawakened ? '인페르노' : '진 이단심판관'
  const characterLevel = isLevelBlocked ? 105 : 115
  const legacy = active?.code === CODE_LEGACY_B || compareFrom?.code === CODE_LEGACY_B
  const warning = active && comparisonLimit(active.code)

  const showReset = (first.text || second.text) && (first.status !== 'loading' || second.text)

  function changeInput(side: CodeSide, next: SearchInput): void {
    const other = side === 'a' ? loadedB : loadedA
    if (side === 'a') {
      setFirst(next)
    } else {
      setSecond(next)
    }

    if (next.status !== 'loaded') {
      setViewMode(side === 'a' ? 'b' : 'a')

      return
    }

    const canCompare = other && !comparisonLimit(other.code) && !comparisonLimit(next.code)
    setViewMode(canCompare ? 'compare' : side)
  }

  function reset(): void {
    setFirst({ status: 'draft', text: '' })
    setSecond({ status: 'draft', text: '' })
    setViewMode('a')
  }

  return (
    <StoryFrame path="/skill-code">
      <div className="site-frame bg-web-outer">
        <div className="site-workspace" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
          <div className="site-content">
            <main className="site-main">
              <div className={`site-panels ${!active ? 'site-panel-fill' : ''}`}>
                <header className="site-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <h1 className="screen-title">스킬 트리 코드</h1>
                  {showReset && (
                    <Button type="button" variant="ghost" size="sm" onClick={reset}>
                      초기화
                    </Button>
                  )}
                </header>
                <section className={`site-panel flex flex-col ${!active ? 'flex-1' : ''}`}>
                  <div className="grid grid-cols-1 gap-4 border-b border-line px-3 py-4 sm:px-4">
                    <CodeForm
                      initialSearch={initial === 'search'}
                      side="a"
                      input={first}
                      onChange={changeInput}
                    />
                    <CodeForm side="b" input={second} onChange={changeInput} />
                  </div>
                  {!active && first.status === 'loading' && (
                    <div className="my-auto">
                      <StateMessage kind="pending">코드 불러오는 중</StateMessage>
                    </div>
                  )}
                  {first.status === 'draft' && second.status === 'draft' && (
                    <div className="my-auto">
                      <StateMessage kind="empty">스킬 트리 코드 없음</StateMessage>
                    </div>
                  )}
                  {active && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-fg-muted">프리스트(여)</span>
                          <strong className="font-semibold text-fg">{jobGrowName}</strong>
                          <span className="badge bg-inset num text-fg-muted">{`Lv ${characterLevel}`}</span>
                          {warning && <StatusChip tone="warning">{warning}</StatusChip>}
                          {legacy && <StatusChip tone="warning">구버전 코드</StatusChip>}
                        </div>
                        {loadedA && loadedB && (
                          <ViewSwitch
                            canCompare={
                              !comparisonLimit(loadedA.code) && !comparisonLimit(loadedB.code)
                            }
                            value={viewMode}
                            onChange={setViewMode}
                          />
                        )}
                      </div>
                      <SkillViewer
                        activeTree={active.tree}
                        compareFrom={compareFrom?.tree ?? null}
                        viewMode={viewMode}
                        legacy={legacy}
                        unawakened={isUnawakened}
                      />
                    </>
                  )}
                </section>
              </div>
            </main>
          </div>
        </div>
      </div>
    </StoryFrame>
  )
}
