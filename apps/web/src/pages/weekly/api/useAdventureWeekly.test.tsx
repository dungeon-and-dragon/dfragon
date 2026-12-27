// @vitest-environment jsdom
import { HttpResponse, http, type JsonBodyType } from 'msw'
import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AdventureWeekly } from '#entities/adventure-guild'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import type { LoadedResult } from '#shared/lib/useLoadedResult'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestOwnedAdventure } from '#testing/test-support/TestOwnedAdventure'
import { ADVENTURE_WEEKLY_URL } from './adventure.handlers'
import { useAdventureWeekly } from './useAdventureWeekly'

const INVALID_RESPONSE = '응답을 확인하지 못했습니다. 다시 시도해 주세요.'

let container: HTMLDivElement
let root: Root
let result: LoadedResult<AdventureWeekly>
let requested: string[]

beforeEach(() => {
  result = { status: 'loading' }
  requested = []
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

function Harness({ adventureName }: { adventureName: string }): null {
  const value = useAdventureWeekly(adventureName)
  useEffect(() => {
    result = value
  })

  return null
}

function respond(body: JsonBodyType): void {
  server.use(
    http.get(ADVENTURE_WEEKLY_URL, ({ request }) => {
      requested.push(request.url)

      return HttpResponse.json(body)
    })
  )
}

async function settle(adventureName: string): Promise<LoadedResult<AdventureWeekly>> {
  await act(async () =>
    root.render(
      <TestQueryClient>
        <TestOwnedAdventure>
          <Harness adventureName={adventureName} />
        </TestOwnedAdventure>
      </TestQueryClient>
    )
  )
  await vi.waitFor(() => expect(result.status).not.toBe('loading'))

  return result
}

const weekly: AdventureWeekly = {
  adventureName: '합성 모험단',
  clearNames: [
    { kind: 'raid', name: '합성 레이드' },
    { kind: 'legion', name: '합성 레기온' }
  ],
  characters: [
    {
      serverId: 'cain',
      characterId: 'character-1',
      characterName: '합성 캐릭터',
      adventureName: '합성 모험단',
      level: 115,
      jobId: 'job-1',
      jobGrowId: 'grow-1',
      jobName: '합성 직업',
      jobGrowName: '眞 합성 전직',
      fame: 80123,
      guildId: null,
      guildName: null,
      role: null,
      score: null,
      equipmentSet: null,
      oathSet: null,
      setupWarnings: [],
      weeklyClears: [{ kind: 'raid', name: '합성 레이드' }]
    }
  ]
}

it('소유 모험단 ID 경로로 주간 클리어 응답을 읽는다', async () => {
  respond(weekly)

  await expect(settle('합성 모험단/1')).resolves.toEqual({ status: 'success', value: weekly })
  expect(requested).toEqual([`${API_BASE_URL}/account/adventures/31/weekly`])
})

it('세팅 경고가 없는 예전 응답과 일부 경고를 읽지 못한 응답도 나머지 항목을 보존한다', async () => {
  const { setupWarnings: _warnings, ...first } = weekly.characters[0]!
  const second = { ...first, characterId: 'character-2' }
  const valid = { kind: 'awakeningCooldown', skillName: '사운드 오브 뮤즈' }
  respond({
    ...weekly,
    characters: [
      first,
      {
        ...second,
        setupWarnings: [
          { kind: 'future' },
          { kind: 'guildBuff' },
          valid,
          { kind: 'missingEnchant', slotName: ' 무기 ' },
          { kind: 'missingEnchant', slotName: ' ' },
          { kind: 'amplification' },
          null
        ]
      }
    ]
  })

  await expect(settle(weekly.adventureName)).resolves.toEqual({
    status: 'success',
    value: {
      ...weekly,
      characters: [
        { ...first, setupWarnings: [] },
        { ...second, setupWarnings: [valid, { kind: 'missingEnchant', slotName: '무기' }] }
      ]
    }
  })
})

it.each<[string, AdventureWeekly]>([
  [
    '클리어가 없는 응답',
    {
      ...weekly,
      clearNames: [],
      characters: weekly.characters.map((character) => ({ ...character, weeklyClears: [] }))
    }
  ],
  ['빈 응답', { adventureName: '없는 모험단', clearNames: [], characters: [] }]
])('%s도 읽는다', async (_name, body) => {
  respond(body)

  await expect(settle(body.adventureName)).resolves.toEqual({ status: 'success', value: body })
})

const { weeklyClears: _weeklyClears, ...withoutClears } = weekly.characters[0]!

it.each([
  ['모르는 클리어 종류', { ...weekly, clearNames: [{ kind: 'dungeon', name: '합성 던전' }] }],
  ['weeklyClears가 없는 캐릭터', { ...weekly, characters: [withoutClears] }]
])('%s가 있는 응답은 응답 확인 실패 문구로 거부한다', async (_name, body) => {
  respond(body)

  await expect(settle('합성 모험단')).resolves.toEqual({
    status: 'error',
    message: INVALID_RESPONSE
  })
})
