import { Button, CloseIcon, Dialog, IconButton } from '@dfragon/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { readOwnedAdventures, readOwnedAdventureRoster, useAccountSession } from '#entities/account'
import type { CharacterIdentity, CharacterSearchQuery } from '#entities/character'
import { characterDetailQuery } from '#entities/character-detail'
import { enchantOptionsQuery } from '#entities/item'
import { characterNameMatches, characterSearchQuery } from '#features/character-search'
import { StateMessage } from '#shared/ui/StateMessage'
import { RosterPages, rosterCharacterOf, type RosterCharacter } from '#widgets/character-table'
import { CharacterSearchBox } from '#widgets/global-bar'
import type { CharacterComparison } from './equipped-slot'

type PickerProps = {
  current: CharacterIdentity | undefined
  onCharacterLoaded: (comparison: CharacterComparison) => void
}

export function CharacterPickerDialog({
  open,
  onOpenChange,
  ...props
}: PickerProps & {
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const titleRef = useRef<HTMLHeadingElement>(null)

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Popup
        initialFocus={titleRef}
        render={<div className="adventure-roster-dialog lab-enchants-picker" />}
      >
        {open && <CharacterPicker {...props} titleRef={titleRef} />}
      </Dialog.Popup>
    </Dialog.Root>
  )
}

function CharacterPicker({
  current,
  onCharacterLoaded,
  titleRef
}: PickerProps & { titleRef: React.RefObject<HTMLHeadingElement | null> }) {
  const client = useQueryClient()
  const { account, handleError } = useAccountSession()
  const accountId = account?.id
  const headerRowRef = useRef<HTMLDivElement>(null)
  const [results, setResults] = useState<RosterCharacter[] | null>(null)
  const mine = useQuery({
    queryKey: ['lab-enchants-roster', accountId],
    enabled: accountId !== undefined,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      if (accountId === undefined) {
        return []
      }
      try {
        const { adventures } = await readOwnedAdventures(accountId, signal)
        const verified = adventures.filter((adventure) => !adventure.needsVerification)
        const rosters = await Promise.all(
          verified.map(({ adventureId }) =>
            readOwnedAdventureRoster({ accountId, adventureId }, signal)
          )
        )

        return rosters.flatMap(({ characters }) =>
          characters.filter((character) => character.visibility !== 'removed')
        )
      } catch (error) {
        if (!signal.aborted) {
          handleError(error)
        }
        throw error
      }
    }
  })

  async function loadCharacterComparison(
    identity: CharacterIdentity
  ): Promise<CharacterComparison> {
    const [detail, options] = await Promise.all([
      client.fetchQuery(characterDetailQuery(identity)),
      client.fetchQuery(enchantOptionsQuery)
    ])

    return { detail, slots: options.slots, slotItems: options.slotItems }
  }

  const search = useMutation({
    mutationFn: async (input: CharacterSearchQuery | CharacterIdentity) => {
      if ('characterId' in input) {
        return loadCharacterComparison(input)
      }

      const rows = await client.fetchQuery(characterSearchQuery(input))
      const matches = characterNameMatches(rows, input.characterName)
      if (matches.status === 'empty') {
        return []
      }

      if (matches.status === 'multiple') {
        return matches.characters.map(rosterCharacterOf)
      }

      return loadCharacterComparison(matches.character)
    }
  })

  function searchOrLoadCharacter(input: CharacterSearchQuery | CharacterIdentity): void {
    if (search.isPending) {
      return
    }

    search.mutate(input, {
      onSuccess(result) {
        if (Array.isArray(result)) {
          setResults(result)
        } else {
          onCharacterLoaded(result)
        }
      }
    })
  }

  function showMine(): void {
    search.reset()
    setResults(null)
  }

  const characters = results ?? mine.data
  const busy = search.isPending || (results === null && !!account && mine.isLoading)
  const failed = search.isError || (results === null && mine.isError)

  return (
    <div className="adventure-roster-shell" aria-busy={busy}>
      <header className="adventure-roster-header">
        <Dialog.Title ref={titleRef} tabIndex={-1} className="sr-only">
          캐릭터 불러오기
        </Dialog.Title>
        <div ref={headerRowRef} className="lab-enchants-picker-header-row">
          <CharacterSearchBox
            size="dialog"
            historyAnchor={headerRowRef}
            hideEmptyHistorySections
            onCharacterSearch={searchOrLoadCharacter}
            onCharacterSelect={searchOrLoadCharacter}
            onQueryChange={showMine}
          />
          <Dialog.Close
            render={
              <IconButton
                aria-label="닫기"
                icon={<CloseIcon className="size-icon-md" />}
                size="md"
                type="button"
              />
            }
          />
        </div>
      </header>
      {results !== null && account && (
        <div className="lab-enchants-picker-results-bar">
          <Button type="button" variant="secondary" size="sm" onClick={showMine}>
            내 캐릭터
          </Button>
        </div>
      )}
      {busy && <div className="loading-line loading-line-animated" />}
      {failed && <StateMessage kind="error">캐릭터를 불러오지 못했어요</StateMessage>}
      {characters?.length ? (
        <RosterPages
          key={results ? 'search' : accountId}
          characters={characters}
          current={current}
          openInNewTab={false}
          select={searchOrLoadCharacter}
        />
      ) : (
        !busy &&
        !failed && (
          <div className="adventure-roster-state">
            <StateMessage kind="empty">
              {results ? '검색 결과가 없어요' : '캐릭터 이름을 검색해 주세요'}
            </StateMessage>
          </div>
        )
      )}
    </div>
  )
}
