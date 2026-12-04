// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createOpsClient } from '#ops-api/ops-client'
import { FakeOpsApi, type PatchSkillBody, patchSkillKey } from '#ops-testing/fake-ops-api'
import { OpsApp } from './OpsApp'
import { pageOf } from './pages'

const NOW = new Date('2026-12-04T05:32:05.000Z')

// 직업 목록의 첫 전직인 귀검사(남) 웨펀마스터와 프리스트(남) 크루세이더다.
const SLAYER = {
  jobId: '41f1cdc2ff58bb5fdc287be0db2a8df3',
  jobGrowId: '37495b941da3b1661bc900e68ef3b2c6'
}
const MALE_CRUSADER = {
  jobId: 'f6a4ad30555b99b499c07835f87ce522',
  jobGrowId: '37495b941da3b1661bc900e68ef3b2c6'
}

let root: Root | undefined
let container: HTMLDivElement

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  container = document.createElement('div')
  document.body.append(container)
})

afterEach(() => {
  act(() => root?.unmount())
  root = undefined
  container.remove()
  vi.useRealTimers()
})

async function flush(): Promise<void> {
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
}

async function waitFor(check: () => void): Promise<void> {
  let lastError: unknown

  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      check()

      return
    } catch (error) {
      lastError = error
      await flush()
    }
  }

  throw lastError
}

async function renderPage(
  api: FakeOpsApi,
  pathname: string,
  transport: typeof fetch = api.fetch,
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
): Promise<void> {
  const client = createOpsClient('http://ops.test/api/', transport)

  root = createRoot(container)
  act(() =>
    root?.render(<OpsApp client={client} queryClient={queryClient} page={pageOf(pathname)} />)
  )
  await waitFor(() => expect(container.querySelector('main section')).not.toBeNull())
  await flush()
}

function panel(): HTMLElement {
  const found = container.querySelector<HTMLElement>('section[aria-label="패치 스킬"]')

  if (found === null) {
    throw new Error('패치 스킬 영역이 없습니다.')
  }

  return found
}

function rows(): string[][] {
  return [...panel().querySelectorAll('tbody tr')].map((row) =>
    [...row.querySelectorAll('td')].slice(0, 5).map((cell) => cell.textContent ?? '')
  )
}

function rowOf(name: string): HTMLTableRowElement {
  const row = [...panel().querySelectorAll('tbody tr')].find(
    (candidate) => candidate.querySelector(`[aria-label="${name} 노출"]`) !== null
  )

  if (!(row instanceof HTMLTableRowElement)) {
    throw new Error(`${name} 줄이 없습니다.`)
  }

  return row
}

const VISIBILITY_LABEL_SUFFIX = / 노출$/

function skillNamesIn(root: ParentNode): string[] {
  return [...root.querySelectorAll('tbody [aria-label$=" 노출"]')].map((toggle) =>
    (toggle.getAttribute('aria-label') ?? '').replace(VISIBILITY_LABEL_SUFFIX, '')
  )
}

function rowNames(): string[] {
  return skillNamesIn(panel())
}

function skillIconOf(name: string): { image: string; position: string; level: string } | null {
  const sprite = rowOf(name).querySelector<HTMLElement>(`[role="img"][aria-label="${name}"]`)

  if (sprite === null) {
    return null
  }

  const { backgroundImage: image, backgroundPosition: position } = sprite.style
  const level = sprite.parentElement?.textContent ?? ''

  return { image, position, level }
}

function tableNames(label: string): string[] | null {
  const table = panel().querySelector(`table[aria-label="${label}"]`)

  if (table === null) {
    return null
  }

  return skillNamesIn(table)
}

function hiddenHeading(): string | null {
  const heading = panel().querySelector('h3')

  if (heading === null) {
    return null
  }

  return heading.textContent
}

function switchOf(name: string): HTMLElement {
  const found = panel().querySelector<HTMLElement>(`[aria-label="${name} 노출"]`)

  if (found === null) {
    throw new Error(`${name} 노출 스위치가 없습니다.`)
  }

  return found
}

async function click(element: HTMLElement): Promise<void> {
  await act(async () => element.click())
  await flush()
}

async function choose(label: string, option: string): Promise<void> {
  const trigger = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)

  if (trigger === null) {
    throw new Error(`${label} 선택이 없습니다.`)
  }

  await click(trigger)

  const item = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
    (candidate) => candidate.textContent === option
  )

  if (item === undefined) {
    throw new Error(`${label}에 ${option}이 없습니다.`)
  }

  await click(item)
}

function skill(overrides: Partial<PatchSkillBody> & Pick<PatchSkillBody, 'name'>): PatchSkillBody {
  return {
    before: 0,
    after: 0,
    defaultShown: true,
    shown: true,
    highestLevel: 1,
    levelCap: null,
    ...overrides
  }
}

function levelCapWrites(api: FakeOpsApi): unknown[] {
  return api
    .writes()
    .filter(({ method, path }) => method === 'PUT' && path === '/api/patch-skills/level-cap')
    .map(({ body }) => body)
}

function levelCapInputOf(name: string): HTMLInputElement {
  const found = panel().querySelector<HTMLInputElement>(`[aria-label="${name} 차트 끝 레벨"]`)

  if (found === null) {
    throw new Error(`${name} 차트 끝 레벨 칸이 없습니다.`)
  }

  return found
}

function levelCapSaveOf(name: string): HTMLElement {
  const found = panel().querySelector<HTMLElement>(`[aria-label="${name} 차트 끝 레벨 저장"]`)

  if (found === null) {
    throw new Error(`${name} 차트 끝 레벨 저장 버튼이 없습니다.`)
  }

  return found
}

async function typeLevelCap(name: string, value: string): Promise<void> {
  const input = levelCapInputOf(name)
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set

  await act(async () => {
    setValue?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

function visibilityWrites(api: FakeOpsApi): unknown[] {
  return api
    .writes()
    .filter(({ method, path }) => method === 'PUT' && path === '/api/patch-skills/visibility')
    .map(({ body }) => body)
}

// 웨펀마스터 배치에는 합성 공격 A, B, C가 있고, 합성 공격 D는 전직 전 배치에만 있다.
// A는 게임 데이터처럼 이름 끝에 공백이 붙어 있다.
const SKILLTAB_FILES = {
  '/skilltab/skilltab.v3.json': {
    version: 'synthetic',
    marks: { evolution: ['a.png', 'b.png'], enhancement: ['c.png', 'd.png'] },
    jobs: [{ jobId: SLAYER.jobId, jobName: '귀검사(남)', file: 'synthetic/slayer.json' }]
  },
  '/skilltab/synthetic/slayer.json': {
    jobId: SLAYER.jobId,
    jobName: '귀검사(남)',
    sprite: 'synthetic/slayer.png',
    advancements: [
      { growtype: 0, name: '귀검사(남)', awakeningNames: [], slots: [{ skillId: 9 }] },
      {
        growtype: 1,
        name: '웨펀마스터',
        awakeningNames: ['검성', '眞 웨펀마스터'],
        slots: [{ skillId: 1 }, { skillId: 2 }, { skillId: 3 }]
      }
    ],
    skills: {
      1: { name: '합성 공격 A ', requiredLevel: 15, icon: { x: 0, y: 28 } },
      2: { name: '합성 공격 B', requiredLevel: 50, icon: { x: 28, y: 56 } },
      3: { name: '합성 공격 C', requiredLevel: 30, icon: { x: 56, y: 0 } },
      9: { name: '합성 공격 D', requiredLevel: 1, icon: { x: 84, y: 0 } }
    }
  }
}

describe('패치 스킬 페이지', () => {
  it('상단 바의 패치 스킬 주소를 열면 패치 스킬 패널만 보이고 메뉴가 현재 페이지로 표시된다', async () => {
    const api = new FakeOpsApi()
    await renderPage(api, '/patch-skills')

    const sections = [...container.querySelectorAll('main section')].map((section) =>
      section.getAttribute('aria-label')
    )
    const current = container.querySelector('nav[aria-label="운영 화면"] a[aria-current="page"]')

    expect(sections).toEqual(['패치 스킬'])
    expect(current?.textContent).toBe('패치 스킬')
    expect(current?.getAttribute('href')).toBe('/patch-skills')
    expect(pageOf('/patch-skills/')).toBe('patch-skills')
  })

  it('첫 직업의 첫 전직을 역할 없이 조회해 패치 전후 채택률, 부호 붙은 증감, 기본 노출과 노출 스위치를 보인다', async () => {
    const api = new FakeOpsApi()
    api.patchSkills[patchSkillKey(SLAYER.jobId, SLAYER.jobGrowId)] = {
      sampleSizes: { before: 1200, after: 980 },
      skills: [
        skill({ name: '합성 공격 A', before: 33.3, after: 50 }),
        skill({ name: '합성 공격 B', before: 12.5, after: 12.5 }),
        skill({ name: '합성 버프', before: 100, after: 99.9, defaultShown: false, shown: false })
      ]
    }
    await renderPage(api, '/patch-skills')
    await waitFor(() => expect(rows()).toHaveLength(3))

    expect(api.patchSkillQueries).toEqual([SLAYER])
    expect(rows()).toEqual([
      ['합성 공격 A', '33.3%', '50.0%', '+16.7%p', '보임'],
      ['합성 공격 B', '12.5%', '12.5%', '0.0%p', '보임'],
      ['합성 버프', '100.0%', '99.9%', '-0.1%p', '숨김']
    ])
    expect(switchOf('합성 공격 A').getAttribute('aria-checked')).toBe('true')
    expect(switchOf('합성 버프').getAttribute('aria-checked')).toBe('false')
    expect(panel().textContent).toContain('표본 패치 전 1,200명, 패치 후 980명')
    expect(panel().textContent).not.toContain('스킬 창 데이터를 읽지 못해')
  })

  it('노출을 기본과 다르게 고른 줄만 기본 칸을 강조한다', async () => {
    const api = new FakeOpsApi()
    api.patchSkills[patchSkillKey(SLAYER.jobId, SLAYER.jobGrowId)] = {
      sampleSizes: { before: 10, after: 10 },
      skills: [
        skill({ name: '합성 공격 A' }),
        skill({ name: '합성 공격 B', shown: false }),
        skill({ name: '합성 버프', defaultShown: false, shown: true }),
        skill({ name: '합성 패시브', defaultShown: false, shown: false })
      ]
    }
    await renderPage(api, '/patch-skills')
    await waitFor(() => expect(rows()).toHaveLength(4))

    const highlighted = ['합성 공격 A', '합성 공격 B', '합성 버프', '합성 패시브'].filter((name) =>
      rowOf(name).querySelector('td:nth-child(5)')?.classList.contains('text-fg-warning')
    )

    expect(highlighted).toEqual(['합성 공격 B', '합성 버프'])
  })

  it('노출 스위치를 바꾸면 전직과 스킬 이름으로 저장하고 다시 읽은 노출을 보인다', async () => {
    const api = new FakeOpsApi()
    api.patchSkills[patchSkillKey(SLAYER.jobId, SLAYER.jobGrowId)] = {
      sampleSizes: { before: 10, after: 10 },
      skills: [
        skill({ name: '합성 공격 A' }),
        skill({ name: '합성 버프', defaultShown: false, shown: false })
      ]
    }
    await renderPage(api, '/patch-skills')
    await waitFor(() => expect(rows()).toHaveLength(2))

    await click(switchOf('합성 공격 A'))
    await waitFor(() => expect(switchOf('합성 공격 A').getAttribute('aria-checked')).toBe('false'))
    await click(switchOf('합성 버프'))
    await waitFor(() => expect(switchOf('합성 버프').getAttribute('aria-checked')).toBe('true'))

    expect(visibilityWrites(api)).toEqual([
      { ...SLAYER, skillName: '합성 공격 A', shown: false },
      { ...SLAYER, skillName: '합성 버프', shown: true }
    ])
  })

  it('노출을 끈 스킬은 아래 숨긴 스킬 표에 개수와 함께 따로 두고, 노출을 바꾸면 다른 표로 옮긴다', async () => {
    const api = new FakeOpsApi()
    api.patchSkills[patchSkillKey(SLAYER.jobId, SLAYER.jobGrowId)] = {
      sampleSizes: { before: 10, after: 10 },
      skills: [
        skill({ name: '합성 공격 A', after: 3 }),
        skill({ name: '합성 공격 B', after: 2, shown: false }),
        skill({ name: '합성 버프', after: 1, defaultShown: false, shown: false }),
        skill({ name: '합성 패시브', defaultShown: false, shown: true })
      ]
    }
    await renderPage(api, '/patch-skills')
    await waitFor(() => expect(rowNames()).toHaveLength(4))

    expect(tableNames('보이는 스킬')).toEqual(['합성 공격 A', '합성 패시브'])
    expect(tableNames('숨긴 스킬')).toEqual(['합성 공격 B', '합성 버프'])
    expect(hiddenHeading()).toBe('숨긴 스킬2')

    await click(switchOf('합성 공격 A'))
    await waitFor(() =>
      expect(tableNames('숨긴 스킬')).toEqual(['합성 공격 A', '합성 공격 B', '합성 버프'])
    )

    expect(tableNames('보이는 스킬')).toEqual(['합성 패시브'])
    expect(hiddenHeading()).toBe('숨긴 스킬3')

    for (const name of ['합성 공격 A', '합성 공격 B', '합성 버프']) {
      await click(switchOf(name))
    }
    await waitFor(() => expect(tableNames('숨긴 스킬')).toBeNull())

    expect(tableNames('보이는 스킬')).toEqual([
      '합성 공격 A',
      '합성 공격 B',
      '합성 버프',
      '합성 패시브'
    ])
    expect(hiddenHeading()).toBe('숨긴 스킬0')
    expect(panel().textContent).toContain('숨긴 스킬이 없습니다.')
  })

  it('표본 최고 레벨과 고른 차트 끝 레벨을 보이고, 저장하면 전직과 스킬 이름으로 저장하며 빈 칸이면 지운다', async () => {
    const api = new FakeOpsApi()
    api.patchSkills[patchSkillKey(SLAYER.jobId, SLAYER.jobGrowId)] = {
      sampleSizes: { before: 10, after: 10 },
      skills: [
        skill({ name: '합성 공격 A', highestLevel: 46 }),
        skill({ name: '합성 공격 B', highestLevel: 43, levelCap: 41 })
      ]
    }
    await renderPage(api, '/patch-skills')
    await waitFor(() => expect(rows()).toHaveLength(2))

    const headers = [...panel().querySelectorAll('thead th')].map((cell) => cell.textContent)
    const highestColumn = headers.indexOf('표본 최고 레벨')
    expect(rowOf('합성 공격 A').querySelectorAll('td')[highestColumn]?.textContent).toBe('46')
    expect(levelCapInputOf('합성 공격 A').value).toBe('')
    expect(levelCapInputOf('합성 공격 B').value).toBe('41')

    await typeLevelCap('합성 공격 A', '43')
    await click(levelCapSaveOf('합성 공격 A'))
    await typeLevelCap('합성 공격 B', '')
    await click(levelCapSaveOf('합성 공격 B'))

    await waitFor(() =>
      expect(levelCapWrites(api)).toEqual([
        { ...SLAYER, skillName: '합성 공격 A', maxLevel: 43 },
        { ...SLAYER, skillName: '합성 공격 B', maxLevel: null }
      ])
    )
  })

  it('프리스트(남)를 고르면 크루세이더 딜러로 조회하고, 버퍼로 바꾸면 역할만 바꿔 조회하며 노출 저장에는 역할을 넣지 않는다', async () => {
    const api = new FakeOpsApi()
    api.patchSkills[patchSkillKey(MALE_CRUSADER.jobId, MALE_CRUSADER.jobGrowId, 'dealer')] = {
      sampleSizes: { before: 10, after: 10 },
      skills: [skill({ name: '합성 딜러 스킬' })]
    }
    api.patchSkills[patchSkillKey(MALE_CRUSADER.jobId, MALE_CRUSADER.jobGrowId, 'buffer')] = {
      sampleSizes: { before: 10, after: 10 },
      skills: [skill({ name: '합성 버퍼 스킬' })]
    }
    await renderPage(api, '/patch-skills')

    await choose('직업', '프리스트(남)')
    await waitFor(() => expect(rows().map(([name]) => name)).toEqual(['합성 딜러 스킬']))
    await choose('전직', '크루세이더(버퍼)')
    await waitFor(() => expect(rows().map(([name]) => name)).toEqual(['합성 버퍼 스킬']))
    await click(switchOf('합성 버퍼 스킬'))
    await waitFor(() => expect(visibilityWrites(api)).toHaveLength(1))

    expect(api.patchSkillQueries).toContainEqual({ ...MALE_CRUSADER, role: 'dealer' })
    expect(api.patchSkillQueries).toContainEqual({ ...MALE_CRUSADER, role: 'buffer' })
    expect(visibilityWrites(api)).toEqual([
      { ...MALE_CRUSADER, skillName: '합성 버퍼 스킬', shown: false }
    ])
  })

  it('전직의 스킬 창 배치에서 이름으로 아이콘과 습득 레벨을 찾아 보이고, 증감이 같으면 습득 레벨이 높은 스킬을 먼저 둔다', async () => {
    const api = new FakeOpsApi()
    api.skilltabFiles = SKILLTAB_FILES
    api.patchSkills[patchSkillKey(SLAYER.jobId, SLAYER.jobGrowId)] = {
      sampleSizes: { before: 10, after: 10 },
      skills: [
        skill({ name: '합성 공격 E', before: 10, after: 15 }),
        skill({ name: '합성 공격 A' }),
        skill({ name: '합성 공격 B' }),
        skill({ name: '합성 공격 C' }),
        skill({ name: '합성 공격 D' })
      ]
    }
    await renderPage(api, '/patch-skills')
    await waitFor(() => expect(rowNames()).toHaveLength(5))

    expect(rowNames()).toEqual([
      '합성 공격 E',
      '합성 공격 B',
      '합성 공격 C',
      '합성 공격 A',
      '합성 공격 D'
    ])
    expect(skillIconOf('합성 공격 B')).toEqual({
      image: 'url("http://ops.test/skilltab/synthetic/slayer.png")',
      position: '-28px -56px',
      level: '50'
    })
    expect(skillIconOf('합성 공격 A')?.level).toBe('15')
    expect(skillIconOf('합성 공격 D')).toBeNull()
    expect(skillIconOf('합성 공격 E')).toBeNull()
    expect(panel().textContent).not.toContain('스킬 창 데이터를 읽지 못해')
  })

  it('스킬 창 데이터를 읽지 못하면 다시 시도하지 않고 아이콘 없이 표를 보이며 그 사실을 알린다', async () => {
    const api = new FakeOpsApi()
    api.patchSkills[patchSkillKey(SLAYER.jobId, SLAYER.jobGrowId)] = {
      sampleSizes: { before: 10, after: 10 },
      skills: [skill({ name: '합성 공격 A' })]
    }
    const transport: typeof fetch = async (input, init) => {
      const request = new Request(input, init)

      if (new URL(request.url).pathname.startsWith('/skilltab/')) {
        return new Response('<!doctype html>', { status: 200 })
      }

      return api.fetch(request)
    }

    // 운영 화면처럼 기본 재시도를 둔 QueryClient로 연다.
    await renderPage(api, '/patch-skills', transport, new QueryClient())
    await waitFor(() => expect(rowNames()).toEqual(['합성 공격 A']))

    expect(skillIconOf('합성 공격 A')).toBeNull()
    expect(panel().textContent).toContain(
      '스킬 창 데이터를 읽지 못해 아이콘과 습득 레벨 없이 보입니다.'
    )
  })

  it('스킬이 없으면 빈 문구를, 목록을 읽지 못하면 오류 문구를 보인다', async () => {
    const empty = new FakeOpsApi()
    await renderPage(empty, '/patch-skills')
    await waitFor(() => expect(panel().textContent).toContain('채택률을 집계한 스킬이 없습니다.'))
    act(() => root?.unmount())
    root = undefined

    const broken = new FakeOpsApi()
    const transport: typeof fetch = async (input, init) => {
      const request = new Request(input, init)

      if (new URL(request.url).pathname === '/api/patch-skills') {
        return new Response(JSON.stringify({ error: { code: 'INTERNAL_SERVER_ERROR' } }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' }
        })
      }

      return broken.fetch(request)
    }

    await renderPage(broken, '/patch-skills', transport)

    await waitFor(() =>
      expect(panel().querySelector('[role="alert"]')?.textContent).toBe(
        '패치 스킬 채택률을 읽지 못했습니다.'
      )
    )
  })
})
