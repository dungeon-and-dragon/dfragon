import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import {
  Button,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  ExternalLinkIcon,
  IconButton,
  WarningIcon
} from '@dfragon/ui'
import {
  type ChangeEvent,
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState
} from 'react'
import { CharacterSummary, isSearchableCharacterName } from '#entities/character'
import { CharacterResultsDialog } from '#widgets/character-table'
import { RecentCharacterList } from '#widgets/global-bar'
import { useSearchHistoryPopup } from '#shared/ui/useSearchHistoryPopup'
import { useClipboardCopy } from '#shared/lib/useClipboardCopy'
import { NEW_TAB_LINK } from '#shared/lib/navigation'
import type { CharacterFilter } from '#pages/skill-code/model/character-filter'
import { CODE_COLORS, CODE_NAMES, type CodeSide } from './code-sides'
import { CodeMarker } from './CodeMarker'
import { CharacterSetDetails } from './CharacterSetDetails'
import { InvalidSkillCodeDialog } from './InvalidSkillCodeDialog'
import { WorldBossCharacters } from './WorldBossCharacters'
import {
  type CodeInput,
  loadInput,
  type SearchResults,
  type SkillCharacter
} from '#pages/skill-code/api/skill-code'

function CodeCopyButton({
  side,
  text,
  iconOnly
}: {
  side: CodeSide
  text: string
  iconOnly: boolean
}): React.JSX.Element {
  const clipboard = useClipboardCopy(text)
  const copied = clipboard.status === 'copied'
  const label = `${CODE_NAMES[side]} 복사`
  const Icon = copied ? CheckIcon : CopyIcon

  return (
    <>
      {clipboard.status === 'failed' && (
        <span
          role="alert"
          className={
            iconOnly
              ? 'order-last basis-full px-2 pb-2 text-xs text-fg-danger'
              : 'text-xs text-fg-danger'
          }
        >
          <span className="sr-only">{CODE_NAMES[side]} </span>
          클립보드에 복사하지 못했습니다.
        </span>
      )}
      {iconOnly ? (
        <IconButton
          type="button"
          size="md"
          aria-label={label}
          title="코드 복사"
          icon={<Icon className={copied ? 'size-icon-md text-signal' : 'size-icon-md'} />}
          onClick={clipboard.copy}
        />
      ) : (
        <Button
          type="button"
          size="sm"
          variant={copied ? 'primary' : 'secondary'}
          aria-label={label}
          onClick={clipboard.copy}
        >
          복사
        </Button>
      )}
    </>
  )
}

type SearchState = SearchResults | { status: 'loading' } | { status: 'error'; message: string }

export function CodeForm({
  side,
  input,
  characterFilter,
  onChange
}: {
  side: CodeSide
  input: CodeInput
  characterFilter: CharacterFilter | null | undefined
  onChange: (side: CodeSide, input: CodeInput) => void
}): React.JSX.Element {
  const field = useRef<HTMLInputElement>(null)
  const summaryId = useId()
  const mobile = useMediaQuery('(width < 768px)', {})
  const card = useRef<HTMLButtonElement>(null)
  const detailLink = useRef<HTMLAnchorElement>(null)
  const anchor = useRef<HTMLDivElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const recent = useSearchHistoryPopup(field, popup)
  const request = useRef<AbortController | null>(null)
  const [invalidCodeOpen, setInvalidCodeOpen] = useState(false)
  const [search, setSearch] = useState<SearchState | null>(null)
  const [editingCharacter, setEditingCharacter] = useState(false)
  const focusAfterRender = useRef<'edit' | 'clear' | 'card' | null>(null)
  const previousFilter = useRef(characterFilter)
  useLayoutEffect(() => () => request.current?.abort(), [])
  useLayoutEffect(() => {
    if (previousFilter.current === characterFilter) {
      return
    }
    previousFilter.current = characterFilter
    setSearch(null)
    if (search?.status === 'loading') {
      request.current?.abort()
    }

    if (input.status === 'loading' && isSearchableCharacterName(input.text)) {
      request.current?.abort()
      onChange(side, { status: 'draft', text: input.text })
    }
  }, [characterFilter, input, onChange, search, side])
  useLayoutEffect(() => {
    const target = focusAfterRender.current
    focusAfterRender.current = null
    if (target === 'card') {
      const targetCard = card.current ?? detailLink.current
      targetCard?.focus({ preventScroll: true })
    }

    if (target === 'edit') {
      field.current?.focus({ preventScroll: true })
      field.current?.select()
      recent.close()
    }

    if (target === 'clear') {
      recent.focusAndOpen()
    }
  })
  const results = search?.status === 'results' ? search : null
  const loading = input.status === 'loading' || search?.status === 'loading'
  const text = input.text.trim()
  const feedback = search ?? input
  const invalid = feedback.status === 'error'
  const current = input.status === 'loaded' ? input.character : undefined
  const selectedCharacter = editingCharacter ? undefined : current
  const detailHref = selectedCharacter
    ? `/c/${encodeURIComponent(selectedCharacter.serverId)}/${encodeURIComponent(selectedCharacter.characterId)}`
    : undefined
  const isCode = text && !isSearchableCharacterName(text)
  const submitLabel = isCode ? '불러오기' : '검색'
  const canSubmit = text !== '' && (isCode || characterFilter !== null)

  async function submit(value: string, selected?: SkillCharacter): Promise<void> {
    recent.close()
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const searchingAgain = current !== undefined && !selected
    if (searchingAgain) {
      setSearch({ status: 'loading' })
    } else {
      setSearch(null)
      setEditingCharacter(false)
      onChange(side, { status: 'loading', text: value })
    }
    const result = await loadInput(value, controller.signal, selected, characterFilter ?? undefined)
    if (controller.signal.aborted) {
      return
    }

    if (result.status === 'results' || (searchingAgain && result.status === 'error')) {
      setSearch(result)
      if (!searchingAgain) {
        onChange(side, { status: 'draft', text: value })
      }

      return
    }
    setSearch(null)
    setEditingCharacter(false)
    if (result.status === 'invalid-code') {
      setInvalidCodeOpen(true)
      onChange(side, { status: 'draft', text: '' })

      return
    }

    if (
      result.status === 'loaded' &&
      result.character &&
      anchor.current?.contains(document.activeElement)
    ) {
      focusAfterRender.current = 'card'
    }
    onChange(side, result)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    if (canSubmit && !loading) {
      submit(text)
    }
  }

  function closeResults(): void {
    if (editingCharacter) {
      focusAfterRender.current = 'card'
      endCharacterEdit()

      return
    }
    setSearch(null)
    field.current?.focus({ preventScroll: true })
    recent.close()
  }

  function selectCharacter(character: SkillCharacter): void {
    field.current?.focus({ preventScroll: true })
    submit(character.characterName, character)
  }

  function edit(value: string): void {
    recent.close()
    request.current?.abort()
    setSearch(null)
    setEditingCharacter(false)
    onChange(side, { status: 'draft', text: value })
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    edit(event.target.value)
  }

  function startCharacterEdit(): void {
    focusAfterRender.current = 'edit'
    setEditingCharacter(true)
  }

  function endCharacterEdit(): void {
    recent.close()
    request.current?.abort()
    setSearch(null)
    setEditingCharacter(false)
  }

  function handleBlur(event: FocusEvent<HTMLDivElement>): void {
    const next = event.relatedTarget
    // Safari에서 목록 버튼을 누르면 클릭 전에 relatedTarget 없이 입력 포커스가 사라진다.
    if (next === null && popup.current) {
      return
    }

    if (next === field.current || (next instanceof Node && popup.current?.contains(next))) {
      return
    }
    recent.close()
    if (editingCharacter && !loading && !results && !event.currentTarget.contains(next)) {
      endCharacterEdit()
    }
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>): void {
    if (editingCharacter && event.target instanceof Element && event.target.closest('button')) {
      // Safari에서 버튼 클릭으로 입력 포커스가 먼저 사라지면 검색 버튼이 클릭 전에 언마운트된다.
      event.preventDefault()
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Escape' && editingCharacter && !event.nativeEvent.isComposing) {
      event.preventDefault()
      focusAfterRender.current = 'card'
      endCharacterEdit()

      return
    }

    if (event.key === 'Escape' && recent.open && !event.nativeEvent.isComposing) {
      event.preventDefault()
    }
    recent.onInputKeyDown(event)
    if (
      !event.nativeEvent.isComposing &&
      !event.defaultPrevented &&
      (event.key === 'ArrowUp' || event.key === 'ArrowDown')
    ) {
      const tab = popup.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      if (tab) {
        event.preventDefault()
        tab.focus()
      }
    }
  }

  function closeInvalidCode(): void {
    setInvalidCodeOpen(false)
  }

  function clearInput(): void {
    focusAfterRender.current = 'clear'
    edit('')
  }

  return (
    <div className="flex min-w-0 grow flex-col gap-2" onBlur={handleBlur}>
      <div
        ref={anchor}
        onPointerDown={handlePointerDown}
        className={
          selectedCharacter
            ? 'flex min-w-0 flex-wrap items-center gap-x-1 rounded-panel border border-line-input bg-canvas pe-1 max-[360px]:gap-x-0 max-[360px]:pe-0 max-[360px]:[&_.icon-btn]:w-8'
            : 'flex min-w-0 items-center gap-1 sm:gap-2'
        }
      >
        <form
          role="search"
          aria-label={`${CODE_NAMES[side]} 캐릭터 검색`}
          className={
            selectedCharacter
              ? 'flex w-0 min-w-0 grow'
              : 'flex min-w-0 grow items-center gap-1 sm:gap-2'
          }
          onSubmit={handleSubmit}
        >
          {selectedCharacter ? (
            <div
              data-clarity-mask="true"
              className="relative box-border flex min-h-[56px] min-w-0 grow items-center py-1 ps-2 max-[360px]:ps-1"
            >
              {mobile ? (
                <a
                  ref={detailLink}
                  href={detailHref}
                  {...NEW_TAB_LINK}
                  aria-label={`${CODE_NAMES[side]} ${selectedCharacter.characterName} 캐릭터 상세 (새 탭)`}
                  aria-describedby={summaryId}
                  className="absolute inset-0 rounded-panel transition-colors focus-ring-inset hover:bg-inset"
                />
              ) : (
                <button
                  ref={card}
                  type="button"
                  data-clarity-mask="true"
                  aria-label={`${CODE_NAMES[side]} ${selectedCharacter.characterName} 편집`}
                  aria-describedby={summaryId}
                  className="absolute inset-0 cursor-pointer rounded-panel transition-colors focus-ring-inset hover:bg-inset"
                  onClick={startCharacterEdit}
                />
              )}
              <span
                id={summaryId}
                className="pointer-events-none relative flex min-w-0 grow items-center gap-2 max-[375px]:gap-1"
              >
                <span
                  aria-hidden="true"
                  className={`h-8 w-[3px] shrink-0 rounded-full bg-current ${CODE_COLORS[side]}`}
                />
                <CharacterSummary
                  character={selectedCharacter}
                  afterName={
                    mobile ? (
                      <ExternalLinkIcon
                        aria-hidden="true"
                        className="size-icon-sm shrink-0 text-fg-muted"
                      />
                    ) : (
                      <a
                        href={detailHref}
                        {...NEW_TAB_LINK}
                        aria-label={`${selectedCharacter.characterName} 캐릭터 상세 (새 탭)`}
                        title="캐릭터 상세 (새 탭)"
                        className="pointer-events-auto inline-flex size-6 shrink-0 items-center justify-center rounded-control text-fg-muted transition-colors focus-ring-inset hover:bg-inset hover:text-fg"
                      >
                        <ExternalLinkIcon aria-hidden="true" className="size-icon-sm" />
                      </a>
                    )
                  }
                  afterFame={
                    (selectedCharacter.sets.equipment || selectedCharacter.sets.oath) && (
                      <CharacterSetDetails {...selectedCharacter.sets} />
                    )
                  }
                />
              </span>
            </div>
          ) : (
            <>
              <div className="field grow" data-invalid={invalid || undefined}>
                <label className="field-box field-box-sm gap-2">
                  <CodeMarker side={side} />
                  <input
                    ref={field}
                    type="search"
                    data-clarity-mask="true"
                    className="field-input w-0 [&::-webkit-search-cancel-button]:hidden"
                    aria-label={`${CODE_NAMES[side]} 캐릭터 이름, 스킬 트리 코드`}
                    aria-invalid={invalid}
                    placeholder="캐릭터명 또는 스킬 트리 코드"
                    autoComplete="off"
                    spellCheck={false}
                    value={input.text}
                    onChange={handleChange}
                    onFocus={recent.onInputFocus}
                    onClick={recent.focusAndOpen}
                    onKeyDown={handleKeyDown}
                  />
                </label>
              </div>
              <Button
                type="submit"
                aria-label={`${CODE_NAMES[side]} ${submitLabel}`}
                size="sm"
                variant={input.status === 'loaded' ? 'secondary' : 'primary'}
                loading={loading}
                disabled={!canSubmit}
              >
                {submitLabel}
              </Button>
            </>
          )}
        </form>
        {input.status === 'loaded' && !editingCharacter && (
          <CodeCopyButton
            side={side}
            text={input.code}
            iconOnly={selectedCharacter !== undefined}
          />
        )}
        {input.text !== '' && (
          <IconButton
            type="button"
            size={selectedCharacter ? 'md' : 'sm'}
            aria-label={`${CODE_NAMES[side]} 검색어 지우기`}
            icon={<CloseIcon className="size-icon-sm" />}
            onClick={clearInput}
          />
        )}
      </div>
      {characterFilter !== null && (
        <RecentCharacterList
          open={recent.open && !results && !selectedCharacter}
          characterFilter={characterFilter?.matches}
          recentAlternative={{
            label: '월드보스 Top 10',
            content: (
              <WorldBossCharacters job={characterFilter?.rankingJob} onSelect={selectCharacter} />
            )
          }}
          size="large"
          anchor={anchor}
          input={field}
          popup={popup}
          onClose={recent.close}
          onSelect={selectCharacter}
        />
      )}
      {results && (
        <CharacterResultsDialog
          name={results.text}
          current={current}
          characters={results.matches}
          select={selectCharacter}
          close={closeResults}
        />
      )}
      {invalidCodeOpen && <InvalidSkillCodeDialog finalFocus={field} onClose={closeInvalidCode} />}
      {feedback.status === 'error' && (
        <div role="alert" className="flex items-center gap-2 text-xs font-medium text-fg-danger">
          <WarningIcon className="size-icon-sm shrink-0" />
          <span className="sr-only">{CODE_NAMES[side]}</span>
          <span>{feedback.message}</span>
        </div>
      )}
    </div>
  )
}
