import { useQuery } from '@tanstack/react-query'
import { useHydrated, useLocation, useNavigate } from '@tanstack/react-router'
import { type ReactNode, useEffect, useMemo } from 'react'
import { z } from 'zod'
import {
  isSearchableAdventureName,
  requestPublicAdventure,
  requestPublicAdventureByName
} from '#entities/adventure-guild'
import {
  AdventureNameForm,
  useRecentAdventureStore,
  useRecordAdventureSearch
} from '#features/adventure-search'
import { StateMessage } from '#shared/ui/StateMessage'
import type { VerifiedAdventure } from './VerifiedAdventureGate'

const STORAGE_KEY = 'dfragon:lab:public-adventure-name'
const savedNameSchema = z.string().trim().refine(isSearchableAdventureName).catch('')

function readSavedName(): string {
  try {
    return savedNameSchema.parse(localStorage.getItem(STORAGE_KEY))
  } catch {
    return ''
  }
}

function usePublicAdventureName(
  urlName: string | null | undefined,
  rememberInBrowser: boolean
): string {
  const hydrated = useHydrated()
  useEffect(() => {
    if (!rememberInBrowser || urlName == null) {
      return
    }

    try {
      if (urlName === '') {
        localStorage.removeItem(STORAGE_KEY)
      } else if (isSearchableAdventureName(urlName)) {
        localStorage.setItem(STORAGE_KEY, urlName)
      }
    } catch {
      // 브라우저가 저장을 막아도 주소에 있는 이름으로 검색한다.
    }
  }, [rememberInBrowser, urlName])

  return useMemo(() => {
    if (urlName != null) {
      return urlName
    }

    if (!rememberInBrowser || !hydrated || urlName === null) {
      return ''
    }

    return readSavedName()
  }, [hydrated, rememberInBrowser, urlName])
}

async function readPublicRoster(adventureName: string, signal: AbortSignal) {
  const link = await requestPublicAdventureByName(adventureName, signal)
  if (!link.hasVisibleCharacters) {
    return null
  }

  const roster = await requestPublicAdventure(link.adventureId, signal)
  const characters = roster.characters.map((character) => ({
    ...character,
    adventureName: roster.adventureName,
    guildId: null,
    guildName: null,
    equipmentSet: null,
    oathSet: null
  }))

  return { adventureId: roster.adventureId, adventureName: roster.adventureName, characters }
}

export function PublicAdventureSearch({
  adventureName: urlName,
  rememberInBrowser = true,
  children
}: {
  adventureName: string | null | undefined
  rememberInBrowser?: boolean
  children: (adventure: VerifiedAdventure) => ReactNode
}): React.JSX.Element {
  const navigate = useNavigate()
  const adventureName = usePublicAdventureName(urlName, rememberInBrowser)
  const restoredAdventureSearchName = useLocation({
    select: ({ state }) => state.restoredAdventureSearchName
  })
  const valid = isSearchableAdventureName(adventureName)
  const roster = useQuery({
    queryKey: ['lab', 'public-adventure', adventureName],
    queryFn: ({ signal }) => readPublicRoster(adventureName, signal),
    enabled: valid,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: 'always'
  })
  useRecordAdventureSearch(
    adventureName,
    valid && roster.fetchStatus === 'idle' ? roster.status : 'pending',
    urlName === adventureName && restoredAdventureSearchName !== adventureName
  )

  async function openAdventure(name: string): Promise<void> {
    if (name === adventureName) {
      try {
        await roster.refetch({ throwOnError: true })
        useRecentAdventureStore.getState().addRecentAdventure(name)
      } catch {
        // 조회 오류는 결과 영역에 표시한다.
      }

      return
    }

    await navigate({ to: '.', search: (previous) => ({ ...previous, adventureName: name }) })
  }

  function renderResults(): ReactNode {
    if (!valid) {
      return <StateMessage kind="empty">검색할 수 없는 이름입니다.</StateMessage>
    }

    if (roster.fetchStatus !== 'idle' || roster.isPending) {
      const pending = <StateMessage kind="pending">모험단 조회 중</StateMessage>
      if (!roster.data) {
        return pending
      }

      return children({
        adventureId: roster.data.adventureId,
        adventureName: roster.data.adventureName,
        characters: undefined,
        preserveRosterOrder: true,
        rosterMessage: pending
      })
    }

    if (roster.isError) {
      return <StateMessage kind="error">{roster.error.message}</StateMessage>
    }

    if (!roster.data || roster.data.characters.length === 0) {
      return <StateMessage kind="empty">공개 캐릭터가 없습니다.</StateMessage>
    }

    return children({ ...roster.data, preserveRosterOrder: true })
  }

  const form = (
    <AdventureNameForm
      key={adventureName}
      initialName={adventureName}
      onAdventureOpen={openAdventure}
    />
  )

  if (adventureName === '') {
    return <div className="site-panel site-panel-fill site-empty-search min-w-0 p-4">{form}</div>
  }

  return (
    <div className="site-panels">
      <div className="site-panel flex justify-center p-4">{form}</div>
      <div className="site-panel">{renderResults()}</div>
    </div>
  )
}
