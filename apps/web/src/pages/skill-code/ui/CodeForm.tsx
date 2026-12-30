import { Button, CloseIcon, IconButton, WarningIcon } from '@dfragon/ui'
import { type ChangeEvent, type FormEvent, useEffect, useRef } from 'react'
import { CHARACTER_SERVER_NAMES, isSearchableCharacterName } from '#entities/character'
import { AdventureRosterDialog, type RosterCharacter } from '#widgets/character-table'
import { useClipboardCopy } from '#shared/lib/useClipboardCopy'
import { CODE_NAMES, type CodeSide } from './code-sides'
import { CodeMarker } from './CodeMarker'
import { type CodeInput, loadInput } from '#pages/skill-code/api/skill-code'
import './skill-code.css'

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

export function CodeForm({
  side,
  input,
  onChange
}: {
  side: CodeSide
  input: CodeInput
  onChange: (side: CodeSide, input: CodeInput) => void
}): React.JSX.Element {
  const field = useRef<HTMLInputElement>(null)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const results = input.status === 'results' ? input : null
  const text = input.text.trim()
  const invalid = input.status === 'error'
  const current = input.status === 'loaded' ? input.character : undefined
  const server = current ? CHARACTER_SERVER_NAMES[current.serverId] : undefined
  const submitLabel = text && !isSearchableCharacterName(text) ? '불러오기' : '검색'

  async function submit(value: string, selected?: RosterCharacter): Promise<void> {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    onChange(side, { status: 'loading', text: value })
    const result = await loadInput(value, controller.signal, selected)
    if (!controller.signal.aborted) {
      onChange(side, result)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    if (text && input.status !== 'loading') {
      submit(text)
    }
  }

  function closeResults(): void {
    onChange(side, { status: 'draft', text })
    field.current?.focus({ preventScroll: true })
  }

  function selectCharacter(character: RosterCharacter): void {
    submit(character.characterName, character)
    field.current?.focus({ preventScroll: true })
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    request.current?.abort()
    onChange(side, { status: 'draft', text: event.target.value })
  }

  function clearInput(): void {
    request.current?.abort()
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
                data-clarity-mask="true"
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
        {input.status === 'loaded' && <CodeCopyButton side={side} text={input.code} />}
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
