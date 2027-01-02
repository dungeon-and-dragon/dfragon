// @vitest-environment jsdom
import { http, HttpResponse } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import { AccountSessionProvider } from '#entities/account'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { useRefreshCharacterDetail } from '#entities/character-detail'
import { characterUrl } from '#entities/character-detail/api/character-detail.handlers'
import { TopLoadingProvider } from '#shared/ui/TopLoadingBar'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient, useQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { conversionPricesHandlers } from './api/conversion-prices.handlers'
import { enchantOptionsHandlers } from './api/enchant-options.handlers'
import { simulationScore } from './api/simulation.fixture'
import { simulationUrl } from './api/simulation.handlers'
import { CharacterSimulatorScreen } from './CharacterSimulatorScreen'
import { NO_CHANGES, type SimulationBody } from './model/simulator-draft'

const detail = characterDetailFixture('dealer')
const { serverId, characterId } = detail.character
const identity = { serverId, characterId }
const path = `*/api/account/simulator-presets/${serverId}/${characterId}`
const storageKey = `dfragon:simulator-presets:${serverId}:${characterId}`
let container: HTMLDivElement
let root: Root
let accountId: string | null
let requests: number[]

function saved(slotNo: number, buffLevel: number, name: string | null = null) {
  return {
    slotNo,
    name,
    changes: { ...NO_CHANGES, buffLevel, version: 1 },
    updatedAt: '2026-12-01T00:00:00.000Z'
  }
}

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  accountId = null
  requests = []
  server.use(
    ...skillWindowHandlers([]),
    http.get('*/api/auth/session', () =>
      HttpResponse.json({
        account: accountId
          ? { id: accountId, username: 'user', displayName: '계정', avatarUrl: null }
          : null
      })
    ),
    http.get(characterUrl(identity), () => HttpResponse.json(detail)),
    http.post(characterUrl(identity, '/refresh'), () => HttpResponse.json(detail)),
    http.post(simulationUrl(identity), async ({ request }) => {
      const { buffLevel = 16 } = (await request.json()) as SimulationBody
      requests.push(buffLevel)
      if (buffLevel === 12) {
        return new HttpResponse(null, { status: 500 })
      }
      const delta = buffLevel - 16

      return HttpResponse.json({
        baseline: simulationScore('equipment', { value: 1_000_000 }),
        simulated: simulationScore('equipment', { value: 1_000_000 + 100 * delta }),
        fame: { baseline: 50_000, simulated: 50_000 + 10 * delta }
      })
    }),
    oathCatalogHandlers.notUploaded,
    conversionPricesHandlers.prices,
    ...enchantOptionsHandlers.options()
  )
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  localStorage.clear()
})

function Refresh() {
  const { refresh } = useRefreshCharacterDetail()
  const client = useQueryClient()

  return (
    <>
      <button type="button" onClick={() => refresh(identity)}>
        갱신
      </button>
      <button
        type="button"
        onClick={() =>
          client.invalidateQueries({
            queryKey: ['character', serverId, characterId, '/simulation']
          })
        }
      >
        재계산
      </button>
    </>
  )
}

async function render(key = 0) {
  await act(async () =>
    root.render(
      <TestRouter>
        <TestQueryClient key={key}>
          <AccountSessionProvider>
            <TopLoadingProvider>
              <Refresh />
              <CharacterSimulatorScreen {...identity} />
            </TopLoadingProvider>
          </AccountSessionProvider>
        </TestQueryClient>
      </TestRouter>
    )
  )
  await expect.poll(() => container.textContent).toContain('1,000,000')
}

function dialog() {
  return document.querySelector<HTMLElement>('[role="dialog"]')!
}

function button(scope: ParentNode, name: string) {
  const found = [...scope.querySelectorAll('button')].find(
    (element) => element.textContent === name || element.getAttribute('aria-label') === name
  )
  expect(found, name).toBeDefined()

  return found!
}

async function click(scope: ParentNode, name: string) {
  await act(async () => button(scope, name).click())
}

function slot(number: number) {
  return dialog().querySelector<HTMLElement>(`[role="group"][aria-label="프리셋 ${number}"]`)!
}

function input(number: number) {
  return slot(number).querySelector('input')!
}

async function rename(number: number, value: string) {
  const field = input(number)
  await act(async () => {
    field.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => field.blur())
}

function count() {
  return [...dialog().querySelectorAll('button')].filter((b) => b.textContent === '불러오기').length
}

async function open(number: number) {
  await click(container, '프리셋')
  expect(dialog().textContent).toContain('저장 목록')
  await expect.poll(count).toBe(number)
}

async function confirmAction(number: number, name: string) {
  await click(slot(number), name)
  const confirmation = document.querySelector('[role="alertdialog"]')
  if (confirmation) {
    await click(confirmation, name)
  }
}

function row(label: string) {
  const match = [...dialog().querySelectorAll('tbody tr')].find(
    (tr) => tr.querySelector('th')?.textContent === label
  )

  return [...match!.querySelectorAll('td')].map((cell) => cell.textContent)
}

it('프리셋 창을 닫고 시작해 1~3번 저장, 별명 수정, 새로고침, 불러오기와 되돌리기, 덮어쓰기, 삭제를 지원한다', async () => {
  vi.stubGlobal(
    'confirm',
    vi.fn(() => true)
  )
  await render()
  expect(dialog()).toBeNull()
  expect(container.querySelector('[aria-label="무기 장비 선택"]')).not.toBeNull()
  await click(container, '스위칭 레벨 올리기')
  await open(0)
  expect(dialog().textContent).not.toMatch(/로그인|브라우저/)
  expect(button(dialog(), '비교').getAttribute('aria-disabled')).toBe('true')
  for (const number of [1, 2, 3]) {
    expect(input(number).placeholder).toBe('새 슬롯')
    await click(slot(number), '현재 세팅 저장')
    await expect.poll(count).toBe(number)
    expect(slot(number).textContent).toContain('불러오기')
  }
  await rename(1, '가'.repeat(21))
  expect(input(1).value).toBe('가'.repeat(20))
  await rename(2, '  두 번째  ')
  await render(1)
  await open(3)
  expect(input(1).value).toBe('가'.repeat(20))
  expect(input(2).value).toBe('두 번째')
  await rename(1, '  ')
  expect(input(1).placeholder).toBe('프리셋 1')
  await click(dialog(), '닫기')
  await click(container, '스위칭 레벨 내리기')
  await open(3)
  await confirmAction(1, '불러오기')
  expect(dialog()).toBeNull()
  const level = () => container.querySelector<HTMLInputElement>('[aria-label="스위칭 레벨"]')!.value
  expect(level()).toBe('17')
  await expect.poll(() => container.textContent).toContain('1,000,100')
  await click(container, '되돌리기')
  expect(level()).toBe('15')
  await open(3)
  await confirmAction(2, '덮어쓰기')
  await confirmAction(3, '삭제')
  await expect.poll(count).toBe(2)
  await render(2)
  await open(2)
  expect(input(1).value).toBe('')
  expect(input(2).value).toBe('두 번째')
  expect(slot(3).textContent).not.toContain('불러오기')
  await click(slot(2), '불러오기')
  expect(level()).toBe('15')
})

it('프리셋 불러오기를 취소하면 편집 상태와 저장 목록이 남고 확인하면 저장한 레벨이 적용된다', async () => {
  localStorage.setItem(storageKey, JSON.stringify([saved(1, 19)]))
  await render()
  const level = () => container.querySelector<HTMLInputElement>('[aria-label="스위칭 레벨"]')?.value
  await click(container, '스위칭 레벨 올리기')
  expect(level()).toBe('17')

  await open(1)
  await click(slot(1), '불러오기')
  const warning = document.querySelector('[role="alertdialog"]')!
  expect(warning.textContent).toContain('편집 중인 내용이 모두 사라집니다.')
  await click(warning, '취소')
  expect(level()).toBe('17')
  expect(dialog()).not.toBeNull()

  await confirmAction(1, '불러오기')
  expect(level()).toBe('19')
  expect(dialog()).toBeNull()
})

it('비교를 열 때 같은 계산을 공유하고 기준 열에 맞춰 증감을 바꾸며 캐릭터 갱신 후 다시 비교할 때 계산한다', async () => {
  localStorage.setItem(storageKey, JSON.stringify([saved(1, 18), saved(2, 19), saved(3, 18)]))
  await render()
  await open(3)
  expect(requests).toEqual([16])
  await click(dialog(), '비교')
  await expect
    .poll(() => row('장비 점수'))
    .toEqual(['1,000,000', '1,000,200+200', '1,000,300+300', '1,000,200+200'])
  expect(row('명성')).toEqual(['50,000', '50,020+20', '50,030+30', '50,020+20'])
  expect(requests.toSorted()).toEqual([16, 18, 19])
  expect(dialog().querySelector('tbody')?.textContent).not.toContain('무기')
  await act(async () => dialog().querySelector<HTMLElement>('[aria-label="차이만 보기"]')!.click())
  expect(row('무기')).toEqual(Array(4).fill('낫 태초 디거시 개방률 100% (강화 +10)'))
  expect(row('태초 결정')).toEqual(['3개', '3개', '3개', '3개'])
  await click(dialog(), '1 기준')
  expect(row('장비 점수')).toEqual(['1,000,000-200', '1,000,200', '1,000,300+100', '1,000,200'])
  expect(row('명성')).toEqual(['50,000-20', '50,020', '50,030+10', '50,020'])
  expect(row('버프 강화')).toEqual(['Lv. 16-2', 'Lv. 18', 'Lv. 19+1', 'Lv. 18'])
  await click(dialog(), '저장 목록')
  await click(slot(1), '불러오기')
  await expect.poll(() => container.textContent).toContain('1,000,200')
  expect(requests).toHaveLength(3)
  await click(container, '되돌리기')
  await click(container, '갱신')
  await expect.poll(() => requests.filter((level) => level === 16)).toHaveLength(2)
  await open(3)
  expect(requests).toHaveLength(4)
  expect(slot(1).textContent).not.toContain('1,000,200')
  await click(dialog(), '비교')
  await expect.poll(() => row('명성')[1]).toBe('50,020+20')
  expect(requests.toSorted()).toEqual([16, 16, 18, 18, 19, 19])
})

it('편집한 버프 레벨과 저장 슬롯을 비교할 때 현재 계산을 다시 요청하지 않는다', async () => {
  localStorage.setItem(storageKey, JSON.stringify([saved(1, 18)]))
  await render()
  await click(container, '스위칭 레벨 올리기')
  await expect.poll(() => container.textContent).toContain('1,000,100')
  await open(1)
  await click(dialog(), '비교')
  await expect.poll(() => row('장비 점수')).toEqual(['1,000,000', '1,000,100+100', '1,000,200+200'])
  await click(dialog(), '현재 편집 중 기준')
  expect(row('버프 강화')).toEqual(['Lv. 16-1', 'Lv. 17', 'Lv. 18+1'])
  expect(requests).toEqual([16, 17, 18])
})

it('모바일 시트에서 착용 중과 선택한 슬롯만 비교한다', async () => {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: query === '(width < 768px)', media: query })
  )
  localStorage.setItem(storageKey, JSON.stringify([saved(1, 18), saved(3, 19)]))
  await render()
  await open(2)
  expect(dialog().hasAttribute('data-sheet-panel')).toBe(true)
  await click(dialog(), '비교')
  await expect.poll(() => row('명성')).toEqual(['50,000', '50,020+20'])
  expect(requests).toEqual([16, 18])
  await click(dialog(), '비교 대상')
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
    (item) => item.textContent === '3'
  )
  await act(async () => option!.click())
  await expect.poll(() => row('명성')).toEqual(['50,000', '50,030+30'])
  expect(dialog().querySelector('thead')?.textContent).toContain('프리셋 3')
  expect(dialog().querySelector('thead')?.textContent).not.toContain('프리셋 1')
})

it('디거시 개방률만 낮춘 프리셋도 차이만 보기에서 착용 수치와 비교한다', async () => {
  await render()
  for (let i = 0; i < 19; i++) {
    await click(container, '무기 개방률 내리기')
  }
  await open(0)
  await click(slot(1), '현재 세팅 저장')
  await expect.poll(count).toBe(1)
  await render(1)
  await open(1)
  await click(dialog(), '비교')
  expect(row('무기')).toEqual([
    '낫 태초 디거시 개방률 100% (강화 +10)',
    '낫 태초 디거시 개방률 81% (강화 +10)'
  ])
})

it('목록 조회가 실패해도 비교표에 실제 착용한 아티팩트 등급을 표시한다', async () => {
  server.use(enchantOptionsHandlers.failure)
  const preset = saved(1, 18)
  localStorage.setItem(
    storageKey,
    JSON.stringify([{ ...preset, changes: { ...preset.changes, artifacts: { BLUE: null } } }])
  )
  await render()
  await open(1)
  await click(dialog(), '비교')
  await act(async () => dialog().querySelector<HTMLElement>('[aria-label="차이만 보기"]')!.click())
  expect(row('아티팩트')).toEqual(Array(2).fill('레드 유니크, 블루 레어, 그린 유니크'))
})

it('프리셋 비교의 풀조율 부위 수는 조율 완료 태초 레거시 무기를 포함한다', async () => {
  const preset = saved(1, 16)
  localStorage.setItem(
    storageKey,
    JSON.stringify([
      {
        ...preset,
        changes: {
          ...preset.changes,
          equipment: {
            WEAPON: {
              variantId: '4594a10b84a066d7a78477f9ddd4f142',
              reinforce: 10,
              amplified: false,
              enchantId: null,
              tune: 0,
              potency: null,
              release: null
            }
          }
        }
      }
    ])
  )
  await render()
  await open(1)
  await click(dialog(), '비교')
  const [worn, completed] = row('풀조율')
  expect(row('무기')[1]).toBe('낫 태초 레거시 조율 완료 (강화 +10)')
  expect(Number.parseInt(completed, 10)).toBe(Number.parseInt(worn, 10) + 1)
})

it('로그인 저장과 별명 수정을 계정에 반영하고 새로고침 뒤 같은 슬롯의 편집값을 불러온다', async () => {
  accountId = '11'
  let record: ReturnType<typeof saved> | null = null
  const writes: unknown[] = []
  server.use(
    http.get(path, () => HttpResponse.json({ presets: record ? [record] : [] })),
    http.post(`${path}/2`, async ({ request }) => {
      const body = await request.json()
      writes.push(body)
      record = saved(2, 17, '첫 이름')

      return new HttpResponse(null, { status: 204 })
    }),
    http.post(`${path}/2/rename`, async ({ request }) => {
      writes.push(await request.json())
      record = saved(2, 17, '수정한 이름')

      return new HttpResponse(null, { status: 204 })
    })
  )
  await render()
  await click(container, '스위칭 레벨 올리기')
  await open(0)
  await rename(2, '첫 이름')
  await click(slot(2), '현재 세팅 저장')
  await expect.poll(count).toBe(1)
  await rename(2, '  수정한 이름  ')
  await expect
    .poll(() => writes)
    .toEqual([
      { accountId: '11', changes: { ...NO_CHANGES, buffLevel: 17, version: 1 }, name: '첫 이름' },
      { accountId: '11', name: '수정한 이름' }
    ])
  await render(1)
  await open(1)
  expect(input(2).value).toBe('수정한 이름')
  await click(slot(2), '불러오기')
  await expect.poll(() => container.textContent).toContain('1,000,100')
  expect(localStorage.getItem(storageKey)).toBeNull()
})

it('계정마다 목록을 분리하고 같은 계산을 공유하며 일부 계산 실패에도 성공 열과 로컬 저장을 유지한다', async () => {
  const local = JSON.stringify([saved(3, 17, '로컬')])
  localStorage.setItem(storageKey, local)
  accountId = '11'
  server.use(
    http.get(path, ({ request }) =>
      HttpResponse.json({
        presets: [saved(1, 18, request.headers.get('X-DFragon-Account-Id')), saved(2, 12)]
      })
    )
  )
  await render()
  await open(2)
  expect(input(1).value).toBe('11')
  expect(dialog().textContent).not.toContain('로그인, 계정 저장')
  await click(dialog(), '비교')
  await expect.poll(() => row('장비 점수')[1]).toBe('1,000,200+200')
  await expect.poll(() => dialog().textContent).toContain('계산 실패')
  expect(row('장비 점수')[2]).toBe('-')
  accountId = '22'
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(() => dialog()).toBeNull()
  await open(2)
  expect(input(1).value).toBe('22')
  await click(dialog(), '비교')
  await expect.poll(() => row('명성')[1]).toBe('50,020+20')
  expect(requests.filter((level) => level === 18)).toHaveLength(1)
  accountId = null
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await open(1)
  expect(input(3).value).toBe('로컬')
  expect(localStorage.getItem(storageKey)).toBe(local)
})

it('계정 목록 조회와 저장 실패 시 브라우저로 대체하지 않고 장비 편집을 유지한다', async () => {
  const local = JSON.stringify([saved(1, 17, '로컬')])
  localStorage.setItem(storageKey, local)
  accountId = '11'
  server.use(
    http.get(path, () => new HttpResponse(null, { status: 404 })),
    http.post(`${path}/1`, () => new HttpResponse(null, { status: 500 }))
  )
  await render()
  await click(container, '프리셋')
  await expect.poll(() => dialog().textContent).toContain('프리셋 조회 실패')
  expect(slot(1)).toBeNull()
  server.use(http.get(path, () => HttpResponse.json({ presets: [] })))
  await click(dialog(), '다시 시도')
  await expect.poll(count).toBe(0)
  await click(slot(1), '현재 세팅 저장')
  await expect.poll(() => dialog().textContent).toContain('프리셋 변경 실패')
  expect(count()).toBe(0)
  expect(localStorage.getItem(storageKey)).toBe(local)
  await click(dialog(), '닫기')
  await click(container, '스위칭 레벨 올리기')
  await expect.poll(() => container.textContent).toContain('1,000,100')
})

it('재계산에 실패한 기준 열은 지난 점수와 명성을 지우고 착용 중 기준으로 성공 열만 비교한다', async () => {
  localStorage.setItem(storageKey, JSON.stringify([saved(1, 18), saved(2, 19)]))
  await render()
  await open(2)
  await click(dialog(), '비교')
  await expect.poll(() => row('장비 점수')[1]).toBe('1,000,200+200')
  await click(dialog(), '1 기준')
  expect(row('명성')[2]).toBe('50,030+10')
  server.use(
    http.post(simulationUrl(identity), async ({ request }) => {
      const { buffLevel } = (await request.clone().json()) as SimulationBody
      if (buffLevel === 18) {
        return new HttpResponse(null, { status: 500 })
      }

      return undefined
    })
  )
  await click(container, '재계산')
  await expect.poll(() => row('장비 점수')).toEqual(['1,000,000', '-', '1,000,300+300'])
  expect(row('명성')).toEqual(['50,000', '-', '50,030+30'])
  expect(button(dialog(), '착용 중 기준').getAttribute('aria-pressed')).toBe('true')
  expect(button(dialog(), '1 기준').disabled).toBe(true)
  await click(dialog(), '저장 목록')
  expect(slot(1).textContent).toContain('계산 실패')
  expect(slot(1).textContent).not.toMatch(/1,000,200|50,020/)
  expect(slot(2).textContent).toContain('1,000,300')
})

it('기준 열이나 대상 열이 근사 점수일 때만 점수 증감에도 점선과 설명을 붙인다', async () => {
  localStorage.setItem(storageKey, JSON.stringify([saved(1, 18), saved(2, 19)]))
  server.use(
    http.post(simulationUrl(identity), async ({ request }) => {
      const { buffLevel } = (await request.clone().json()) as SimulationBody
      if (buffLevel === 18) {
        return HttpResponse.json({
          baseline: simulationScore('equipment', { value: 1_000_000 }),
          simulated: simulationScore('equipment', {
            value: null,
            skipped: { kind: 'input_gate', message: '입력값 차이' },
            approximate: { value: 1_000_200, source: 'input_gate_diagnostic', warning: '근사값' }
          }),
          fame: { baseline: 50_000, simulated: 50_020 }
        })
      }

      return undefined
    })
  )
  await render()
  await open(2)
  await click(dialog(), '비교')
  const deltas = () =>
    [...dialog().querySelectorAll('td .border-dotted[title="근사값"]')].map(
      (node) => node.textContent
    )
  await expect.poll(deltas).toEqual(['+200'])
  await click(dialog(), '1 기준')
  await expect.poll(deltas).toEqual(['-200', '+100'])
  await click(dialog(), '2 기준')
  expect(deltas()).toEqual(['-100'])
})

it('계정 목록을 다시 확인하는 동안 빈 슬롯 저장을 막고 다른 탭에서 저장한 별명을 표시한다', async () => {
  accountId = '11'
  const pending = Promise.withResolvers<Response>()
  server.use(http.get(path, () => HttpResponse.json({ presets: [] })))
  await render()
  await open(0)
  await click(dialog(), '닫기')
  server.use(http.get(path, () => pending.promise))
  await click(container, '프리셋')
  expect(slot(1)).toBeNull()
  await act(async () => pending.resolve(HttpResponse.json({ presets: [saved(1, 18, '다른 탭')] })))
  await expect.poll(count).toBe(1)
  expect(input(1).value).toBe('다른 탭')
  expect(slot(1).textContent).toContain('덮어쓰기')

  const write = vi.fn()
  server.use(
    http.get(path, () =>
      HttpResponse.json({ presets: [saved(1, 18, '다른 탭'), saved(2, 19, '방금 저장')] })
    ),
    http.post(`${path}/2`, () => {
      write()

      return new HttpResponse(null, { status: 204 })
    })
  )
  await click(slot(2), '현재 세팅 저장')
  await expect.poll(count).toBe(2)
  expect(input(2).value).toBe('방금 저장')
  expect(write).not.toHaveBeenCalled()
})

it('로컬 저장 변경과 삭제를 열린 창에 반영하고 변경 알림이 늦어도 기존 슬롯을 덮어쓰지 않는다', async () => {
  await render()
  await open(0)
  const other = JSON.stringify([saved(1, 18, '다른 탭')])
  localStorage.setItem(storageKey, other)
  await click(slot(1), '현재 세팅 저장')
  await expect.poll(count).toBe(1)
  expect(localStorage.getItem(storageKey)).toBe(other)
  expect(input(1).value).toBe('다른 탭')
  localStorage.setItem(storageKey, JSON.stringify([saved(1, 19, '새 별명'), saved(2, 17)]))
  await act(async () => {
    window.dispatchEvent(
      new StorageEvent('storage', { key: storageKey, storageArea: localStorage })
    )
  })
  await expect.poll(count).toBe(2)
  expect(input(1).value).toBe('새 별명')
  expect(slot(2).textContent).toContain('불러오기')
  localStorage.clear()
  await act(async () => {
    window.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: localStorage }))
  })
  await expect.poll(count).toBe(0)
  expect(input(1).value).toBe('')
  expect(slot(1).textContent).not.toContain('덮어쓰기')
})

it('첫 별명 수정 응답 전에 원래 이름을 다시 입력해도 마지막 이름을 저장한다', async () => {
  accountId = '11'
  const pending = Promise.withResolvers<void>()
  const names: string[] = []
  let name = 'A'
  server.use(
    http.get(path, () => HttpResponse.json({ presets: [saved(1, 18, name)] })),
    http.post(`${path}/1/rename`, async ({ request }) => {
      const body = (await request.json()) as { name: string }
      names.push(body.name)
      await pending.promise
      name = body.name

      return new HttpResponse(null, { status: 204 })
    })
  )
  await render()
  await open(1)
  await rename(1, 'B')
  await expect.poll(() => names).toEqual(['B'])
  await rename(1, 'A')
  expect(input(1).value).toBe('A')
  await act(async () => pending.resolve())
  await expect.poll(() => names).toEqual(['B', 'A'])
  await click(dialog(), '닫기')
  await open(1)
  expect(input(1).value).toBe('A')
})

it('세션 확인이 장비 점수보다 늦어도 같은 장비 계산을 다시 요청하지 않는다', async () => {
  const pending = Promise.withResolvers<Response>()
  server.use(
    http.get('*/api/auth/session', () => pending.promise),
    http.get(path, () => HttpResponse.json({ presets: [saved(1, 16)] }))
  )
  await render()
  expect(requests).toEqual([16])
  await act(async () =>
    pending.resolve(
      HttpResponse.json({
        account: { id: '11', username: 'user', displayName: '계정', avatarUrl: null }
      })
    )
  )
  await open(1)
  await click(dialog(), '비교')
  await expect.poll(() => row('장비 점수')).toEqual(['1,000,000', '1,000,000'])
  expect(requests).toEqual([16])
})

it('별명은 보조 평면 문자도 한 글자로 세고 20자를 넘는 부분만 자른다', async () => {
  await render()
  await open(0)
  const name = '가'.repeat(19) + '🐉'
  expect(input(1).hasAttribute('maxlength')).toBe(false)
  await rename(1, name + '나')
  expect(input(1).value).toBe(name)
  await click(slot(1), '현재 세팅 저장')
  await expect.poll(count).toBe(1)
  await render(1)
  await open(1)
  expect(input(1).value).toBe(name)
})
