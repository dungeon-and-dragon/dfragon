// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { HttpResponse, http } from 'msw'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CharacterDetailView } from '#entities/character'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import { apiFailure, characterUrl } from '#entities/character-detail/api/character-detail.handlers'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import {
  skillRatesBaseLevelCatalogFixture,
  skillRatesCatalogFixture,
  skillRatesFixture
} from './api/skill-rates.fixture'
import { skillRatesResponse, skillRatesUrl } from './api/skill-rates.handlers'
import { CharacterSkillRatesScreen } from './CharacterSkillRatesScreen'

const HEADINGS = ['스킬', '습득 레벨', '스킬 레벨', '계수', '쿨타임', '퍼쿨', 'SP 소모', 'SP 효율']

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  server.use(...skillWindowHandlers([skillRatesCatalogFixture]))
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

async function render(
  respond: () => Response | Promise<Response> | Promise<void>
): Promise<CharacterDetailView> {
  const detail = characterDetailFixture('dealer')
  const { serverId, characterId } = detail.character
  server.use(
    http.get(characterUrl({ serverId, characterId }), () => HttpResponse.json(detail)),
    http.get(skillRatesUrl(detail), respond)
  )
  await act(async () =>
    root.render(
      <TestRouter>
        <TestQueryClient>
          <CharacterSkillRatesScreen serverId={serverId} characterId={characterId} />
        </TestQueryClient>
      </TestRouter>
    )
  )

  return detail
}

function skillsSection(): HTMLElement | null {
  return container.querySelector('section[aria-label="스킬"]')
}

function headings(): string[] {
  return [...container.querySelectorAll('thead th')].map((cell) => cell.textContent ?? '')
}

function cellsOf(skillName: string): Record<string, HTMLTableCellElement> {
  const row = [...container.querySelectorAll('tbody tr')].find((candidate) =>
    candidate.querySelector('td')?.textContent?.startsWith(skillName)
  )

  expect(row, skillName).toBeDefined()
  const cells = [...row!.querySelectorAll('td')]

  return Object.fromEntries(HEADINGS.map((heading, index) => [heading, cells[index]!]))
}

function textsOf(skillName: string): Record<string, string> {
  const cells = cellsOf(skillName)

  return Object.fromEntries(
    HEADINGS.slice(1).map((heading) => [heading, cells[heading]?.textContent ?? ''])
  )
}

function skillOrder(): string[] {
  return [...container.querySelectorAll('tbody tr')].map(
    (row) => row.querySelector('td span.truncate')?.textContent ?? ''
  )
}

async function sortBy(label: string): Promise<void> {
  const button = [...container.querySelectorAll<HTMLButtonElement>('thead button')].find(
    (candidate) => candidate.textContent === label
  )

  expect(button, label).toBeDefined()
  await act(async () => button!.click())
}

it('응답의 세 행을 열 순서대로 보이고 무기 종류를 헤더에 둔다', async () => {
  await render(skillRatesResponse(skillRatesFixture))

  await vi.waitFor(() => expect(container.querySelectorAll('tbody tr')).toHaveLength(3))
  expect(container.querySelector('h1')?.textContent).toBe('스킬 퍼쿨')
  expect(container.querySelector('.stat')?.textContent).toBe('무기낫')
  expect(headings()).toEqual(HEADINGS)
  expect(textsOf('세례의 불길')).toEqual({
    '습득 레벨': '35',
    '스킬 레벨': '3 → 5',
    계수: '268,000%',
    쿨타임: '12.0초',
    퍼쿨: '22,333',
    'SP 소모': '400',
    'SP 효율': '55.8'
  })
  expect(
    cellsOf('세례의 불길').스킬?.querySelector('[role="img"]')?.getAttribute('aria-label')
  ).toBe('세례의 불길')
})

it('찍은 레벨과 보정 뒤 레벨이 같으면 스킬 레벨을 숫자 하나로 적는다', async () => {
  await render(skillRatesResponse(skillRatesFixture))

  await vi.waitFor(() => expect(textsOf('참수')['스킬 레벨']).toBe('38'))
})

it('쿨타임이 없는 스킬은 쿨타임, 퍼쿨, SP 효율 칸이 비고 SP 소모는 보인다', async () => {
  await render(skillRatesResponse(skillRatesFixture))

  await vi.waitFor(() =>
    expect(textsOf('참수')).toMatchObject({
      쿨타임: MISSING_VALUE,
      퍼쿨: MISSING_VALUE,
      'SP 소모': '2,280',
      'SP 효율': MISSING_VALUE
    })
  )
})

it('묶음에 레벨별 SP가 없는 스킬은 SP 소모와 SP 효율 칸이 비고 퍼쿨은 보인다', async () => {
  await render(skillRatesResponse(skillRatesFixture))

  await vi.waitFor(() =>
    expect(textsOf('성화')).toMatchObject({
      퍼쿨: '6,933',
      'SP 소모': MISSING_VALUE,
      'SP 효율': MISSING_VALUE
    })
  )
})

it('기본 레벨이 있는 스킬은 그 레벨까지의 SP를 빼고 SP 소모와 SP 효율을 계산한다', async () => {
  server.use(...skillWindowHandlers([skillRatesBaseLevelCatalogFixture]))
  await render(skillRatesResponse(skillRatesFixture))

  await vi.waitFor(() =>
    expect(textsOf('세례의 불길')).toMatchObject({ 'SP 소모': '200', 'SP 효율': '111.7' })
  )
})

it('고정 레벨 스킬은 SP 소모가 0이다', async () => {
  server.use(...skillWindowHandlers([skillRatesBaseLevelCatalogFixture]))
  await render(skillRatesResponse(skillRatesFixture))

  await vi.waitFor(() => expect(textsOf('참수')['SP 소모']).toBe('0'))
})

it('처음에는 퍼쿨 내림차순이고, 습득 레벨과 퍼쿨로 정렬하면 행 순서가 바뀌며 값이 없는 행은 맨 아래로 간다', async () => {
  await render(skillRatesResponse(skillRatesFixture))

  await vi.waitFor(() => expect(skillOrder()).toEqual(['세례의 불길', '성화', '참수']))
  expect(container.querySelector('th[aria-sort]')?.textContent).toBe('퍼쿨')

  await sortBy('습득 레벨')
  expect(skillOrder()).toEqual(['성화', '세례의 불길', '참수'])
  expect(container.querySelector('th[aria-sort]')?.getAttribute('aria-sort')).toBe('ascending')

  await sortBy('퍼쿨')
  expect(skillOrder()).toEqual(['세례의 불길', '성화', '참수'])
  expect(container.querySelector('th[aria-sort]')?.getAttribute('aria-sort')).toBe('descending')
})

it('퍼쿨이 가장 높은 행은 증가 색, 가장 낮은 행은 흐린 색이다', async () => {
  await render(skillRatesResponse(skillRatesFixture))

  await vi.waitFor(() => expect(container.querySelectorAll('tbody tr')).toHaveLength(3))
  expect(cellsOf('세례의 불길').퍼쿨?.classList).toContain('text-game-increase')
  expect(cellsOf('성화').퍼쿨?.classList).toContain('text-fg-subtle')
})

it('skillRates가 null이면 표가 없는 전직 문구를 보인다', async () => {
  await render(skillRatesResponse(null))

  await vi.waitFor(() =>
    expect(skillsSection()?.querySelector('.state')?.textContent).toBe('퍼쿨 표가 없는 전직입니다.')
  )
  expect(container.querySelector('table')).toBeNull()
  expect(container.querySelector('.stat')).toBeNull()
})

it('요청이 실패하면 실패 문구를 보인다', async () => {
  await render(() => apiFailure(500, 'INTERNAL_SERVER_ERROR', '서버 오류'))

  await vi.waitFor(() =>
    expect(skillsSection()?.querySelector('[role="alert"]')?.textContent).toBe(
      '퍼쿨 표를 받지 못했습니다.'
    )
  )
  expect(container.querySelector('table')).toBeNull()
})
