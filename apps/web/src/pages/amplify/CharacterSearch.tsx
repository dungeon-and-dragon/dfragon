import { Button, TextField, TextFieldInput } from '@dfragon/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type ChangeEvent, type FormEvent, useState } from 'react'
import {
  isSearchableCharacterName,
  type CharacterSearchQuery,
  type CharacterDetailView
} from '#entities/character'
import { characterDetailQuery } from '#entities/character-detail'
import { characterSearchQuery } from '#features/character-search'
import { serverOptions } from '#shared/config/server-options'
import { ServerSelect } from '#shared/ui/ServerSelect'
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
  const [server, setServer] = useState('cain')
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const client = useQueryClient()
  const search = useMutation({
    mutationFn: async (query: CharacterSearchQuery) => {
      const rows = await client.fetchQuery(characterSearchQuery(query))
      const match = rows.find((row) => row.characterName === query.characterName)
      if (!match) {
        return null
      }
      const detail = await client.fetchQuery(characterDetailQuery(match))
      const equipment = equipmentOf(detail)
      if (equipment.length === 0) {
        return null
      }

      return { detail, equipment }
    }
  })

  function load(event: FormEvent) {
    event.preventDefault()
    const characterName = name.trim()
    if (!loaded && !search.isPending && isSearchableCharacterName(characterName)) {
      search.mutate(
        { characterName, serverId: server },
        {
          onSuccess(result) {
            if (result) {
              onLoad(result.detail, result.equipment)
            }
          }
        }
      )
    }
  }

  function changeName(event: ChangeEvent<HTMLInputElement>) {
    setName(event.currentTarget.value)
    search.reset()
  }

  function changeServer(value: string) {
    setServer(value)
    search.reset()
  }

  function reset() {
    search.reset()
    onReset()
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <h1 className="m-0 text-xl font-semibold">강화, 증폭 기댓값 계산기</h1>
        <form
          className="flex min-w-0 items-center gap-2 max-md:w-full"
          aria-busy={search.isPending}
          onSubmit={load}
        >
          <div className="shrink-0">
            <ServerSelect
              label="서버"
              value={server}
              options={serverOptions}
              open={open}
              onOpenChange={setOpen}
              onValueChange={changeServer}
            />
          </div>
          <TextField size="sm">
            <TextFieldInput
              aria-label="캐릭터명"
              placeholder="캐릭터명"
              value={name}
              onChange={changeName}
            />
          </TextField>
          {loaded ? (
            <Button type="button" size="sm" onClick={reset}>
              직접 입력
            </Button>
          ) : (
            <Button
              type="submit"
              size="sm"
              variant="primary"
              disabled={search.isPending || !isSearchableCharacterName(name.trim())}
            >
              불러오기
            </Button>
          )}
        </form>
      </div>
      {search.isPending && <div className="loading-line loading-line-animated" />}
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
