// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { UpgradeKind } from '#entities/amplify'
import type { CharacterDetailView } from '#entities/character'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { EQUIPMENT_SIMULATION_PATH } from '#entities/character-detail'
import { characterUrl } from '#entities/character-detail/api/character-detail.handlers'
import { simulationScore } from '#pages/character-simulator/api/simulation.fixture'
import { TopLoadingProvider } from '#shared/ui/TopLoadingBar'
import { server } from '#testing/test-support/msw-server'
import { GoalImpactPanel } from './GoalImpactPanel'
import type { Equipment } from './settings'

const dealer = characterDetailFixture('dealer')
const detail: CharacterDetailView = {
  ...dealer,
  character: { ...dealer.character, fame: 78_000 },
  card: { role: 'dealer', score: simulationScore('equipment', { value: 1800 }) }
}
const mixedGoals: Equipment = [
  { id: 'WEAPON', current: 13, currentKind: 'reinforce', amplify: 15, reinforce: 14 },
  { id: 'JACKET', current: 10, currentKind: 'amplify', amplify: 11, reinforce: 13 },
  { id: 'RING', current: 12, currentKind: 'amplify', amplify: 12, reinforce: 13 }
]

let container: HTMLDivElement
let root: Root
let queryClient: QueryClient

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } }
  })
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
})

afterEach(async () => {
  await act(async () => root.unmount())
  queryClient.clear()
  container.remove()
  vi.useRealTimers()
})

async function render(equipment: Equipment, character = detail, kind: UpgradeKind = 'amplify') {
  await act(async () =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <TopLoadingProvider>
          <GoalImpactPanel detail={character} equipment={equipment} kind={kind} />
        </TopLoadingProvider>
      </QueryClientProvider>
    )
  )
}

function stat(label: string) {
  const term = [...container.querySelectorAll('dt')].find(
    ({ textContent }) => textContent === label
  )
  if (!term?.parentElement) {
    throw new Error(label)
  }

  return term.parentElement
}

function response(score: number) {
  return HttpResponse.json({
    baseline: simulationScore('equipment', { value: 1818 }),
    simulated: simulationScore('equipment', { value: score }),
    fame: { baseline: 78_050, simulated: 78_948 }
  })
}

type Body = {
  equipment: { slotId: string; reinforce: number; amplified: boolean; enchantId: null }[]
}

function simulation(respond: (body: Body) => Response | Promise<Response>, character = detail) {
  const bodies: Body[] = []
  server.use(
    http.post<Record<string, string>, Body>(
      characterUrl(character.character, EQUIPMENT_SIMULATION_PATH),
      async ({ request }) => {
        const body = await request.json()
        bodies.push(body)

        return respond(body)
      }
    )
  )

  return bodies
}

function transition(label: string) {
  const arrow = stat(label).querySelector('[role="img"][aria-label="에서"]')

  return [arrow?.previousElementSibling?.textContent, arrow?.nextElementSibling?.textContent]
}

function advance(time: number) {
  return act(() => vi.advanceTimersByTimeAsync(time))
}

it('강화와 증폭 목표가 오른 부위만 300ms 뒤 요청하고 같은 목표로 다시 요청하지 않는다', async () => {
  const bodies = simulation(() => response(1872))
  await render(mixedGoals)
  await advance(299)
  expect(transition('장비 점수')).toEqual(['1,800', '1,800'])
  expect(transition('명성')).toEqual(['78,000', '78,000'])
  expect(container.querySelector('section')?.getAttribute('aria-busy')).toBe('true')
  expect(container.querySelectorAll('[role="progressbar"]')).toHaveLength(1)
  expect(bodies).toEqual([])
  await advance(1)

  await vi.waitFor(() => expect(transition('장비 점수')).toEqual(['1,818', '1,872']))
  expect(stat('장비 점수').textContent).toContain('+54')
  expect(stat('명성').textContent).toContain('+898')
  expect(transition('명성')).toEqual(['78,050', '78,948'])
  expect(bodies).toEqual([
    {
      equipment: [
        { slotId: 'WEAPON', reinforce: 14, amplified: false, enchantId: null },
        { slotId: 'JACKET', reinforce: 11, amplified: true, enchantId: null }
      ]
    }
  ])

  await render(mixedGoals.map((item) => ({ ...item })))
  await advance(300)
  expect(transition('장비 점수')).toEqual(['1,818', '1,872'])
  expect(bodies).toHaveLength(1)
})

it('목표를 연달아 바꾸면 마지막 목표만 계산하고 늦게 온 이전 응답을 표시하지 않는다', async () => {
  const previous = Promise.withResolvers<Response>()
  const bodies = simulation((body) =>
    body.equipment.some(({ slotId, reinforce }) => slotId === 'JACKET' && reinforce === 11)
      ? previous.promise
      : response(1900)
  )
  const withGoal = (amplify: number) =>
    mixedGoals.map((item) => (item.id === 'JACKET' ? { ...item, amplify } : item))

  await render(mixedGoals)
  await advance(300)
  await vi.waitFor(() => expect(bodies).toHaveLength(1))
  await render(withGoal(12))
  await advance(200)
  await render(withGoal(13))
  await advance(299)
  expect(transition('장비 점수')).toEqual(['1,800', '1,800'])
  expect(bodies).toHaveLength(1)
  await advance(1)

  await vi.waitFor(() => expect(transition('장비 점수')).toEqual(['1,818', '1,900']))
  expect(bodies).toHaveLength(2)
  expect(bodies[1]?.equipment).toContainEqual({
    slotId: 'JACKET',
    reinforce: 13,
    amplified: true,
    enchantId: null
  })

  await act(async () => {
    previous.resolve(response(1872))
    await vi.waitFor(() => expect(queryClient.isFetching()).toBe(0))
  })
  expect(transition('장비 점수')).toEqual(['1,818', '1,900'])
  expect(stat('장비 점수').textContent).not.toContain('1,872')
})

it('목표가 현재 이하면 요청 없이 버프 점수와 명성의 0을 표시한다', async () => {
  const buffer = characterDetailFixture('buffer')
  const character: CharacterDetailView = {
    ...buffer,
    character: { ...buffer.character, fame: 0 },
    card: { role: 'buffer', score: simulationScore('buff', { value: 0 }) }
  }
  const bodies = simulation(() => HttpResponse.error(), character)
  await render(
    [
      { id: 'WEAPON', current: 13, currentKind: 'reinforce', amplify: 13, reinforce: 13 },
      { id: 'JACKET', current: 10, currentKind: 'amplify', amplify: 9, reinforce: 11 }
    ],
    character
  )
  await advance(300)

  expect(bodies).toEqual([])
  expect(transition('명성')).toEqual(['0', '0'])
  expect(transition('버프 점수')).toEqual(['0', '0'])
})

it('점수 근사값을 표시하고 명성 누락이나 뒤이은 요청 실패에 이전 결과를 쓰지 않는다', async () => {
  simulation((body) =>
    body.equipment[0]?.reinforce === 14
      ? HttpResponse.json({
          baseline: simulationScore('equipment', { value: 1600 }),
          simulated: simulationScore('equipment', {
            value: null,
            skipped: { kind: 'simulation', message: 'fixture' },
            approximate: { value: 1500, source: 'input_gate_diagnostic', warning: 'fixture' }
          }),
          fame: { baseline: 78_050, simulated: null }
        })
      : new HttpResponse(null, { status: 500 })
  )
  await render(mixedGoals)
  await advance(300)

  await vi.waitFor(() =>
    expect(stat('장비 점수').querySelector('strong')?.textContent).toBe('1,500')
  )
  expect(stat('장비 점수').querySelector('strong')?.title).toContain('근사값')
  expect(stat('장비 점수').querySelector('[title="근사값"]')?.textContent).toBe('-100')
  expect(transition('명성')).toEqual(['78,050', '-'])
  expect(stat('명성').querySelector('.badge')).toBeNull()

  await render(mixedGoals.map((item) => ({ ...item, reinforce: 15 })))
  expect(transition('장비 점수')).toEqual(['1,600', '1,500'])
  expect(stat('장비 점수').querySelector('strong')?.title).toContain('근사값')
  expect(stat('장비 점수').querySelector('[title="근사값"]')?.textContent).toBe('-100')
  expect(transition('명성')).toEqual(['78,050', '-'])
  await advance(300)

  await vi.waitFor(() => expect(stat('장비 점수').textContent).toContain('계산 오류'))
  expect(stat('명성').textContent).toContain('계산 오류')
  expect(stat('장비 점수').textContent).not.toContain('1,500')

  expect(container.querySelector('[role="progressbar"]')).toBeNull()
  await render(mixedGoals.map((item) => ({ ...item, reinforce: 16 })))
  expect(transition('장비 점수')).toEqual(['1,800', '1,800'])
  expect(stat('장비 점수').textContent).not.toContain('1,500')
})

it('변경을 취소하거나 계산 탭, 캐릭터를 바꾸면 직전 목표 대신 해당 캐릭터의 현재값을 보인다', async () => {
  const bodies = simulation(() => response(1872))
  await render(mixedGoals)
  await advance(300)
  await vi.waitFor(() => expect(stat('장비 점수').textContent).toContain('1,872'))

  await render(
    mixedGoals.map((item) => ({ ...item, amplify: item.current, reinforce: item.current }))
  )
  expect(transition('장비 점수')).toEqual(['1,800', '1,800'])
  expect(container.querySelector('[role="progressbar"]')).toBeNull()
  await render(mixedGoals.map((item) => ({ ...item, reinforce: 16 })))
  expect(transition('장비 점수')).toEqual(['1,800', '1,800'])

  await render(mixedGoals)
  expect(stat('장비 점수').textContent).toContain('1,872')
  expect(container.querySelector('[role="progressbar"]')).toBeNull()
  await render(mixedGoals, detail, 'reinforce')
  expect(transition('장비 점수')).toEqual(['1,800', '1,800'])
  await render(mixedGoals)
  expect(stat('장비 점수').textContent).toContain('1,872')
  await render(mixedGoals, {
    ...detail,
    character: { ...detail.character, characterId: 'another', fame: 100 },
    card: { role: 'dealer', score: null }
  })
  expect(transition('명성')).toEqual(['100', '100'])
  expect(transition('장비 점수')).toEqual(['-', '-'])
  expect(stat('장비 점수').querySelector('.badge')).toBeNull()
  expect(bodies).toHaveLength(1)
})

it('명성 필드가 없으면 목표 명성과 차이를 비우고 실제 점수 0은 보인다', async () => {
  simulation(() =>
    HttpResponse.json({
      baseline: simulationScore('equipment', { value: 1818 }),
      simulated: simulationScore('equipment', { value: 0 })
    })
  )
  await render(mixedGoals)
  await advance(300)
  await vi.waitFor(() => expect(transition('장비 점수')).toEqual(['1,818', '0']))
  expect(stat('장비 점수').querySelector('.badge')?.textContent).toBe('-1,818')
  expect(transition('명성')).toEqual(['78,000', '-'])
  expect(stat('명성').querySelector('.badge')).toBeNull()
})
