// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { useRecentAdventureStore } from './useRecentAdventureStore'

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

it('최근 본 모험단 10개를 중복 없이 저장하고 삭제 상태도 다시 불러온다', async () => {
  const { addRecentAdventure, removeRecentAdventure } = useRecentAdventureStore.getState()
  for (let index = 1; index <= 11; index++) {
    addRecentAdventure(`모험단${index}`)
  }
  addRecentAdventure('모험단4')
  expect(useRecentAdventureStore.getState().recentAdventures).toEqual([
    '모험단4',
    '모험단11',
    '모험단10',
    '모험단9',
    '모험단8',
    '모험단7',
    '모험단6',
    '모험단5',
    '모험단3',
    '모험단2'
  ])

  removeRecentAdventure('모험단4')
  const saved = localStorage.getItem('dfragon:recent-adventures')!
  useRecentAdventureStore.setState({ recentAdventures: [] })
  localStorage.setItem('dfragon:recent-adventures', saved)
  await useRecentAdventureStore.persist.rehydrate()

  expect(useRecentAdventureStore.getState().recentAdventures).toEqual([
    '모험단11',
    '모험단10',
    '모험단9',
    '모험단8',
    '모험단7',
    '모험단6',
    '모험단5',
    '모험단3',
    '모험단2'
  ])
})

it('브라우저 저장소에 쓸 수 없어도 현재 최근 목록을 추가하고 지울 수 있다', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('저장소 용량 초과', 'QuotaExceededError')
  })
  const { addRecentAdventure, removeRecentAdventure } = useRecentAdventureStore.getState()

  addRecentAdventure('모험단1')
  expect(useRecentAdventureStore.getState().recentAdventures).toEqual(['모험단1'])
  removeRecentAdventure('모험단1')
  expect(useRecentAdventureStore.getState().recentAdventures).toEqual([])
})
