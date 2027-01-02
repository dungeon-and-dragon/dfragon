// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  resetRosterPreferences,
  updateRosterFilters,
  updateRosterPreferences,
  useRankingPreferences,
  useRosterPreferences
} from './table-preferences'

const KEY = 'dfragon:table-preferences'
const order = ['character', 'detail', 'fame', 'score', 'adventure']
let container: HTMLDivElement
let root: Root | undefined

function Preferences() {
  const roster = useRosterPreferences()
  const [layout, setLayout] = useRankingPreferences()
  function toggle(): void {
    const left = layout.columnPinning.left.length === 0 ? ['character'] : []
    setLayout({ ...layout, columnPinning: { left, right: [] } })
  }

  return createElement('button', { onClick: toggle }, JSON.stringify({ roster, layout }))
}

function displayed() {
  return JSON.parse(container.textContent!)
}

async function mount(): Promise<void> {
  const mounted = createRoot(container)
  root = mounted
  await act(async () => mounted.render(createElement(Preferences)))
}

beforeEach(() => {
  localStorage.clear()
  container = document.createElement('div')
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = undefined
  vi.restoreAllMocks()
  localStorage.clear()
  resetRosterPreferences({ filters: true })
})

const DEFAULT_VIEW = {
  roster: { pinned: true, pageSize: 16, groupPageSize: 2 },
  layout: {
    columnOrder: order,
    columnVisibility: {},
    columnSizing: {},
    columnPinning: { left: ['character'], right: [] }
  }
}

it.each(['{', 'null', '42', '[]', '{"version":2,"ownedRoster":{"pinned":false}}'])(
  '잘못된 저장값 %s 에서 기본 표를 표시한다',
  async (raw) => {
    localStorage.setItem(KEY, raw)
    await mount()
    expect(displayed()).toEqual(DEFAULT_VIEW)
  }
)

it('잘못된 열만 버리고 새 열은 뒤에 붙이며 캐릭터 열을 맨 앞에 표시한다', async () => {
  localStorage.setItem(
    KEY,
    JSON.stringify({
      version: 1,
      equipment: false,
      ownedRoster: { pinned: false, pageSize: 12, groupPageSize: 3 },
      rankings: {
        columnOrder: ['score', null, 'gone', 'character', 'score', 'detail'],
        columnVisibility: { character: false, detail: false, fame: 'false', gone: false },
        columnSizing: {
          character: 1,
          detail: -1,
          fame: 999,
          score: 150,
          adventure: 'large',
          gone: 120
        },
        columnPinning: { left: ['score'], right: ['detail'] }
      }
    }).replace('"large"', '1e999')
  )
  await mount()
  expect(displayed()).toEqual({
    roster: { pinned: false, pageSize: 16, groupPageSize: 3 },
    layout: {
      columnOrder: ['character', 'score', 'detail', 'fame', 'adventure'],
      columnVisibility: { detail: false },
      columnSizing: { character: 180, fame: 180, score: 150 },
      columnPinning: { left: ['character'], right: [] }
    }
  })
})

it('다른 표를 저장할 때 조건 검색의 넓은 캐릭터 열을 보존하고 장비 표의 상한은 유지한다', async () => {
  const sizing = { columnSizing: { character: 672 } }
  localStorage.setItem(KEY, JSON.stringify({ version: 1, rankings: sizing, equipment: sizing }))
  await mount()
  await act(async () => updateRosterPreferences({ pageSize: 24 }))
  const saved = JSON.parse(localStorage.getItem(KEY)!)
  expect(saved.rankings.columnSizing.character).toBe(672)
  expect(saved.equipment.columnSizing.character).toBe(280)
})

it('다른 표를 유지하고 마지막 표도 기본값이면 키를 지운다', async () => {
  await mount()
  await act(async () => updateRosterPreferences({ pageSize: 24 }))
  await act(async () => container.querySelector('button')!.click())
  expect(displayed().layout.columnPinning.left).toEqual([])
  expect(displayed().roster.pageSize).toBe(24)
  await act(async () => container.querySelector('button')!.click())
  expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({
    version: 1,
    ownedRoster: { pinned: true, pageSize: 24, groupPageSize: 2 }
  })
  await act(async () => updateRosterPreferences({ pageSize: 16 }))
  expect(localStorage.getItem(KEY)).toBeNull()
  expect(displayed()).toEqual(DEFAULT_VIEW)
})

async function dispatchStorage(key: string | null = KEY): Promise<void> {
  await act(async () => {
    window.dispatchEvent(new StorageEvent('storage', { key }))
  })
}

it('다른 탭의 변경과 전체 삭제를 storage 이벤트로 반영한다', async () => {
  await mount()
  localStorage.setItem(KEY, '{"version":1,"ownedRoster":{"pageSize":8}}')
  await dispatchStorage()
  expect(displayed().roster.pageSize).toBe(8)
  localStorage.clear()
  await dispatchStorage(null)
  expect(displayed()).toEqual(DEFAULT_VIEW)
})

it.each([
  { method: 'clear', key: null, blocked: false },
  { method: 'removeItem', key: KEY, blocked: false },
  { method: 'clear', key: null, blocked: true }
])(
  '첫 저장 실패 후 다른 탭의 $method 호출로 메모리 설정을 초기화한다 (읽기 차단 $blocked)',
  async ({ key, blocked }) => {
    await mount()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('blocked')
    })
    await act(async () => updateRosterPreferences({ pageSize: 24 }))
    expect(localStorage.getItem(KEY)).toBeNull()
    await dispatchStorage('unrelated')
    expect(displayed().roster.pageSize).toBe(24)
    if (blocked) {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new DOMException('blocked')
      })
    }
    await dispatchStorage(key)
    expect(displayed()).toEqual(DEFAULT_VIEW)
  }
)

it('다시 마운트하면 이벤트 없이 바뀌거나 삭제된 설정을 읽는다', async () => {
  await mount()
  await act(async () => root?.unmount())
  localStorage.setItem(KEY, '{"version":1,"rankings":{"columnPinning":{"left":[]}}}')
  await mount()
  expect(displayed().layout.columnPinning.left).toEqual([])
  await act(async () => root?.unmount())
  localStorage.clear()
  await mount()
  expect(displayed()).toEqual(DEFAULT_VIEW)
})

it('저장에 실패한 랭킹과 다른 탭에서 바꾼 모험단을 병합하고 다음 쓰기에 함께 저장한다', async () => {
  await mount()
  vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
    throw new DOMException('blocked')
  })
  await act(async () => container.querySelector('button')!.click())
  expect(localStorage.getItem(KEY)).toBeNull()
  localStorage.setItem(KEY, '{"version":1,"ownedRoster":{"pageSize":8}}')
  await dispatchStorage()
  expect(displayed().layout.columnPinning.left).toEqual([])
  expect(displayed().roster.pageSize).toBe(8)
  await act(async () => updateRosterPreferences({ groupPageSize: 3 }))
  expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({
    version: 1,
    rankings: { ...DEFAULT_VIEW.layout, columnPinning: { left: [], right: [] } },
    ownedRoster: { pinned: true, pageSize: 8, groupPageSize: 3 }
  })
})

it('삭제에 실패한 표는 다른 탭에서 같은 표를 바꿀 때까지 초기화 상태를 유지한다', async () => {
  const ownedRoster = { pinned: false }
  localStorage.setItem(KEY, JSON.stringify({ version: 1, ownedRoster }))
  await mount()
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementationOnce(() => {
    throw new DOMException('blocked')
  })
  await act(async () => resetRosterPreferences())
  const rankings = { columnPinning: { left: [] } }
  localStorage.setItem(KEY, JSON.stringify({ version: 1, ownedRoster, rankings }))
  await dispatchStorage()
  expect(displayed().roster).toEqual(DEFAULT_VIEW.roster)
  expect(displayed().layout.columnPinning.left).toEqual([])
  localStorage.setItem(KEY, JSON.stringify({ version: 1, ownedRoster: { pageSize: 24 }, rankings }))
  await dispatchStorage()
  expect(displayed().roster.pageSize).toBe(24)
})

it('읽기가 막혔을 때 변경한 표도 다른 탭에서 전체 삭제하면 초기화한다', async () => {
  localStorage.setItem(KEY, '{"version":1,"ownedRoster":{"pageSize":8}}')
  await mount()
  const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('blocked')
  })
  await act(async () => updateRosterPreferences({ pageSize: 24 }))
  read.mockRestore()
  expect(displayed().roster.pageSize).toBe(24)
  expect(JSON.parse(localStorage.getItem(KEY)!).ownedRoster.pageSize).toBe(8)
  localStorage.clear()
  await dispatchStorage(null)
  expect(displayed()).toEqual(DEFAULT_VIEW)
})

it('모험단 값이 모두 기본값으로 복구되면 마지막 랭킹 초기화 시 키를 지운다', async () => {
  localStorage.setItem(
    KEY,
    '{"version":1,"ownedRoster":{"pageSize":12},"rankings":{"columnPinning":{"left":[]}}}'
  )
  await mount()
  expect(displayed().layout.columnPinning.left).toEqual([])
  await act(async () => container.querySelector('button')!.click())
  expect(localStorage.getItem(KEY)).toBeNull()
})

it.each(['rankings', 'equipment'])(
  '%s 화면을 열기 전에 삭제된 열만 남은 상태에서 모험단을 초기화하면 키를 지운다',
  (table) => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        version: 1,
        ownedRoster: { groupPageSize: 3 },
        [table]: { columnVisibility: { gone: false } }
      })
    )
    resetRosterPreferences()
    expect(localStorage.getItem(KEY)).toBeNull()
  }
)

it('삭제된 열과 잘못된 너비만 남으면 모험단 초기화 시 키를 지운다', async () => {
  localStorage.setItem(
    KEY,
    JSON.stringify({
      version: 1,
      ownedRoster: { pinned: false },
      equipment: { columnSizing: { gone: 80, 상의: -1 } },
      rankings: { columnOrder: ['gone'], columnVisibility: { gone: false, score: 'false' } }
    })
  )
  await mount()
  expect(displayed().roster.pinned).toBe(false)
  await act(async () => resetRosterPreferences())
  expect(localStorage.getItem(KEY)).toBeNull()
})

it.each(['getItem', 'setItem', 'removeItem'] as const)(
  '%s 실패 후에도 메모리에서 변경하고 초기화한다',
  async (method) => {
    await mount()
    vi.spyOn(Storage.prototype, method).mockImplementation(() => {
      throw new DOMException('blocked')
    })
    await act(async () => updateRosterPreferences({ pinned: false }))
    await act(async () => updateRosterPreferences({ pageSize: 8 }))
    const filters = { role: 'buffer', minFame: 50_000, clearStatus: 'pending' }
    await act(async () => updateRosterFilters(filters))
    expect(displayed().roster).toEqual({ pinned: false, pageSize: 8, groupPageSize: 2, filters })
    await act(async () => resetRosterPreferences({ filters: true }))
    expect(displayed().roster).toEqual({ pinned: true, pageSize: 8, groupPageSize: 2 })
    await act(async () => updateRosterPreferences({ pageSize: 16 }))
    expect(displayed()).toEqual(DEFAULT_VIEW)
  }
)

it('서버 기본 표를 경고 없이 hydrate한 뒤 브라우저 설정을 복원한다', async () => {
  localStorage.setItem(
    KEY,
    '{"version":1,"ownedRoster":{"pageSize":24},"rankings":{"columnVisibility":{"score":false}}}'
  )
  const errors = vi.spyOn(console, 'error')
  const onRecoverableError = vi.fn()
  container.innerHTML = renderToString(createElement(Preferences))
  expect(displayed()).toEqual(DEFAULT_VIEW)
  await act(async () => {
    root = hydrateRoot(container, createElement(Preferences), { onRecoverableError })
  })
  expect(displayed().roster.pageSize).toBe(24)
  expect(displayed().layout.columnVisibility).toEqual({ score: false })
  expect(onRecoverableError).not.toHaveBeenCalled()
  expect(errors).not.toHaveBeenCalled()
})
