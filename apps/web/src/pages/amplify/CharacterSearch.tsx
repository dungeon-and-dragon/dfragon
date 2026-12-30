import { Button } from '@dfragon/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type {
  CharacterDetailView,
  CharacterSearchQuery,
  SearchedCharacter
} from '#entities/character'
import { characterDetailQuery } from '#entities/character-detail'
import { characterSearchQuery } from '#features/character-search'
import { CharacterSearchBox } from '#widgets/global-bar'
import { equipmentOf, type Equipment } from './settings'

export function CharacterSearch({
  loaded,
  onLoad,
  onReset
}: {
  loaded: boolean
  onLoad: (detail: CharacterDetailView, equipment: Equipment) => void
  onReset: () => void
}) {
  const client = useQueryClient()

  async function loadEquipment(match: SearchedCharacter) {
    const detail = await client.fetchQuery(characterDetailQuery(match))
    const equipment = equipmentOf(detail)

    if (equipment.length === 0) {
      return null
    }

    return { detail, equipment }
  }

  const search = useMutation({
    mutationFn: async (query: CharacterSearchQuery | SearchedCharacter) => {
      if ('characterId' in query) {
        return loadEquipment(query)
      }
      const rows = await client.fetchQuery(characterSearchQuery(query))
      const matches = rows.filter((row) => row.characterName === query.characterName)
      if (!matches.length) {
        return null
      }

      if (matches.length > 1) {
        return { matches }
      }

      return loadEquipment(matches[0])
    }
  })

  function load(query: CharacterSearchQuery | SearchedCharacter) {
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

  function selectCharacter(match: SearchedCharacter) {
    return () => load(match)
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
          <CharacterSearchBox size="large" onCharacterSearch={load} onQueryChange={search.reset} />
        </div>
      </div>
      {search.isPending && <div className="loading-line loading-line-animated" />}
      {search.data && 'matches' in search.data && (
        <div role="group" aria-label="서버" className="flex flex-wrap justify-end gap-2 px-4 pb-4">
          {search.data.matches.map((match) => (
            <Button key={match.serverId} size="sm" onClick={selectCharacter(match)}>
              {match.serverName}
            </Button>
          ))}
        </div>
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
