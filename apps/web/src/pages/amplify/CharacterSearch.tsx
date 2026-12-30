import { Button } from '@dfragon/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import type {
  CharacterDetailView,
  CharacterIdentity,
  CharacterSearchQuery
} from '#entities/character'
import { characterDetailQuery } from '#entities/character-detail'
import { characterNameMatches, characterSearchQuery } from '#features/character-search'
import { CharacterResultsDialog } from '#widgets/character-table'
import { CharacterSearchBox } from '#widgets/global-bar'
import { equipmentOf, type Equipment } from './settings'

export function CharacterSearch({
  loaded,
  current,
  onLoad,
  onReset
}: {
  loaded: boolean
  current: CharacterIdentity | undefined
  onLoad: (detail: CharacterDetailView, equipment: Equipment) => void
  onReset: () => void
}) {
  const client = useQueryClient()
  const field = useRef<HTMLInputElement>(null)

  async function loadEquipment(match: CharacterIdentity) {
    const detail = await client.fetchQuery(characterDetailQuery(match))
    const equipment = equipmentOf(detail)

    if (equipment.length === 0) {
      return null
    }

    return { detail, equipment }
  }

  const search = useMutation({
    mutationFn: async (query: CharacterSearchQuery | CharacterIdentity) => {
      if ('characterId' in query) {
        return loadEquipment(query)
      }

      const rows = await client.fetchQuery(characterSearchQuery(query))
      const matches = characterNameMatches(rows, query.characterName)
      if (matches.status === 'empty') {
        return null
      }

      if (matches.status === 'single') {
        return loadEquipment(matches.character)
      }

      return { name: query.characterName, matches: matches.characters }
    }
  })

  function load(query: CharacterSearchQuery | CharacterIdentity) {
    if (search.isPending) {
      return
    }
    search.mutate(query, {
      onSuccess(result) {
        if (result && 'detail' in result) {
          onLoad(result.detail, result.equipment)
        }
      }
    })
  }

  function selectCharacter(match: CharacterIdentity) {
    field.current?.focus({ preventScroll: true })
    load(match)
  }

  function closeResults() {
    search.reset()
    field.current?.focus({ preventScroll: true })
  }

  function reset() {
    search.reset()
    onReset()
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 max-md:w-full">
          <h1 className="m-0 text-xl font-semibold">강화, 증폭 기댓값 계산기</h1>
          {loaded && (
            <Button type="button" size="sm" onClick={reset}>
              직접 입력
            </Button>
          )}
        </div>
        <div className="w-[384px] max-w-full max-md:w-full" aria-busy={search.isPending}>
          <CharacterSearchBox
            size="large"
            searchInput={field}
            onCharacterSearch={load}
            onCharacterSelect={load}
            onQueryChange={search.reset}
          />
        </div>
      </div>
      {search.isPending && <div className="loading-line loading-line-animated" />}
      {search.data && 'matches' in search.data && (
        <CharacterResultsDialog
          name={search.data.name}
          current={current}
          characters={search.data.matches}
          select={selectCharacter}
          close={closeResults}
        />
      )}
      {search.isError && (
        <div role="alert" className="px-4 pb-4 text-fg-danger">
          캐릭터를 불러오지 못했어요
        </div>
      )}
      {search.data === null && (
        <div role="status" className="px-4 pb-4 text-fg-muted">
          검색 결과가 없어요
        </div>
      )}
    </>
  )
}
