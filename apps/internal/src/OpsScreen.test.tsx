// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createOpsClient } from '#ops-api/ops-client'
import { OpsApp } from './OpsApp'
import { pageOf, type OpsPageId } from './pages'
import { FakeOpsApi, job, run } from '#ops-testing/fake-ops-api'

// 화면이 읽는 시각(14:32:05 KST)을 고정한다. 1초 다시 읽기 timer는 진짜 timer라 테스트 안에서 돌지 않는다.
const NOW = new Date('2026-11-10T05:32:05.000Z')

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

async function renderScreen(
  api: FakeOpsApi,
  page: OpsPageId = 'ops',
  fetch = api.fetch
): Promise<void> {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const client = createOpsClient('http://ops.test/api/', fetch)
  root = createRoot(container)
  act(() => root?.render(<OpsApp client={client} queryClient={queryClient} page={page} />))
  await waitFor(() => expect(container.querySelector('main section')).not.toBeNull())
  await flush()
}

function text(): string {
  const content = document.body.textContent
  if (content === null) {
    return ''
  }

  return content
}

function section(label: string): HTMLElement {
  const found = container.querySelector<HTMLElement>(`section[aria-label="${label}"]`)
  if (found === null) {
    throw new Error(`${label} 영역이 없습니다.`)
  }

  return found
}

function rowOf(name: string): HTMLTableRowElement {
  const row = [...section('job').querySelectorAll('tbody tr')].find(
    (candidate) => candidate.querySelector('td') !== null && candidate.textContent?.includes(name)
  )
  if (!(row instanceof HTMLTableRowElement)) {
    throw new Error(`${name} 행이 없습니다.`)
  }

  return row
}

function jobNameIn(row: HTMLTableRowElement): HTMLElement {
  const name = row.querySelector<HTMLElement>('td > span > span')
  if (name === null) {
    throw new Error('job 이름이 없습니다.')
  }

  return name
}

function buttonIn(scope: ParentNode, label: string): HTMLButtonElement {
  const button = [...scope.querySelectorAll('button')].find(
    (candidate) => candidate.textContent === label
  )
  if (button === undefined) {
    throw new Error(`${label} 버튼이 없습니다.`)
  }

  return button
}

async function click(element: HTMLElement): Promise<void> {
  act(() => element.click())
  await flush()
}

async function openTab(label: string): Promise<void> {
  const tab = [...container.querySelectorAll<HTMLElement>('[role="tab"]')].find(
    (candidate) => candidate.textContent === label
  )

  if (tab === undefined) {
    throw new Error(`${label} 탭이 없습니다.`)
  }

  await click(tab)
}

function typeInto(
  input: HTMLInputElement | HTMLTextAreaElement,
  value: string,
  inputType = 'insertText'
): void {
  const prototype =
    input instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype
  const setValue = Object.getOwnPropertyDescriptor(prototype, 'value')?.set
  act(() => {
    setValue?.call(input, value)
    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType }))
  })
}

function selectOption(select: HTMLSelectElement, value: string): void {
  const setValue = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
  act(() => {
    setValue?.call(select, value)
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

function statsJob() {
  return job({
    name: 'stats',
    displayName: '통계',
    delayMinutes: 10,
    lastFinishedRun: run({ id: 10 })
  })
}

function tooltip(): Element | null {
  return document.querySelector('[data-base-ui-portal] [data-open]')
}

function focusOn(element: HTMLElement): void {
  act(() => element.focus())
}

function blurFrom(element: HTMLElement): void {
  act(() => element.blur())
}

describe('운영 화면', () => {
  it('batch key 관리 탭을 표시하거나 목록 API를 요청하지 않는다', async () => {
    const api = new FakeOpsApi()

    await renderScreen(api)
    await waitFor(() => expect(api.requests.map(({ path }) => path)).toContain('/api/jobs'))

    const tabs = [...container.querySelectorAll('[role="tab"]')]
    expect(tabs.map((tab) => tab.textContent)).not.toContain('batch key')
    expect(api.requests.map(({ path }) => path)).not.toContain('/api/batch-neople-keys')
  })

  it('job 이름에 focus를 주면 설명을 Tooltip으로 보이고 벗어나면 닫는다', async () => {
    const api = new FakeOpsApi()
    api.jobs = [{ ...statsJob(), description: '직업별 통계를 다시 계산한다' }]

    await renderScreen(api)
    focusOn(jobNameIn(rowOf('통계')))

    await waitFor(() => expect(tooltip()).not.toBeNull())
    expect(tooltip()?.textContent).toBe('직업별 통계를 다시 계산한다')

    blurFrom(jobNameIn(rowOf('통계')))
    await waitFor(() => expect(tooltip()).toBeNull())
  })

  it('설명이 빈 job은 Tooltip을 열지 않는다', async () => {
    const api = new FakeOpsApi()
    api.jobs = [statsJob()]

    await renderScreen(api)
    focusOn(jobNameIn(rowOf('통계')))
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await flush()
    }

    expect(tooltip()).toBeNull()
  })

  it('수집 대기열은 탭 위에 늘 보이고, Job 탭에 스케줄, 다음 실행, 마지막 실행과 걸린 시간을, queue 탭에 queue를 보인다', async () => {
    const api = new FakeOpsApi()
    api.queues = [
      { name: 'timeline-sync', waiting: 5, running: 2 },
      { name: 'enhancement-backfill', waiting: 0, running: 0 },
      { name: 'season-backfill', waiting: 9870, running: 1 }
    ]
    api.jobs = [
      statsJob(),
      job({ name: 'skill-style-sample', displayName: '스킬 스타일 표본 채우기', schedule: null })
    ]
    api.collection = {
      waiting: 18402,
      oldestQueuedAt: '2026-11-10T00:14:00.000Z',
      failures: [
        { failure: 'neople-internal', count: 41, lastAttemptedAt: '2026-11-10T05:28:00.000Z' }
      ]
    }

    await renderScreen(api)

    const stats = rowOf('통계')
    expect(stats.textContent).toContain('매일 00:00')
    expect(stats.textContent).toContain('0 0 * * *')
    expect(stats.textContent).toContain('11-11 00:00')
    expect(stats.textContent).toContain('성공')
    expect(stats.textContent).toContain('11-10 00:02:41')
    expect(stats.textContent).toContain('2분 41초')
    const manual = rowOf('스킬 스타일 표본 채우기')
    expect(manual.textContent).toContain('수동')
    expect(manual.querySelector('[role="switch"]')).toBeNull()
    expect(container.querySelector('header.topbar')?.textContent).toContain('worker14:311분 전')
    expect(container.querySelector('header.topbar')?.textContent).toContain('14:32:05')
    expect(section('수집 대기열').textContent).toContain('18,402')
    expect(section('수집 대기열').textContent).toContain('11-10 09:14')
    expect(section('수집 대기열').textContent).toContain('neople-internal41')
    expect(container.querySelector('section[aria-label="타임라인 queue"]')).toBeNull()

    await openTab('타임라인 queue')

    const queues = section('타임라인 queue').textContent
    expect(queues).toContain('타임라인 동기화52')
    expect(queues).toContain('강화 백필00')
    expect(queues).toContain('옛 시즌 백필9,8701')
    expect(section('수집 대기열').textContent).toContain('18,402')
    expect(container.querySelector('section[aria-label="job"]')).toBeNull()
  })

  it('job을 Neople API 종류별로 묶어 머리줄에 endpoint를 보이고, Neople을 부르지 않는 job은 맨 뒤에 묶는다', async () => {
    const api = new FakeOpsApi()
    api.jobs = [
      job({ name: 'cleanup', displayName: '실행 기록 정리', neopleApi: null }),
      job({
        name: 'clears',
        displayName: '클리어 기록 수집',
        neopleApi: { group: '캐릭터 타임라인', endpoints: ['/timeline'] }
      }),
      job({
        name: 'items',
        displayName: '아이템 사전 채우기',
        neopleApi: { group: '캐릭터 상세, 아이템', endpoints: ['/multi/items'] }
      }),
      job({
        name: 'score',
        displayName: '점수 계산',
        neopleApi: { group: '캐릭터 상세, 아이템', endpoints: ['/equip/*', '/multi/items'] }
      })
    ]

    await renderScreen(api)

    const groups = [...section('job').querySelectorAll('tbody')].map((body) => ({
      header: body.querySelector('th[scope="colgroup"]')?.textContent,
      jobs: [...body.querySelectorAll('tr')]
        .filter((row) => row.querySelector('td') !== null)
        .map((row) => jobNameIn(row).textContent)
    }))
    expect(groups).toEqual([
      {
        header: '캐릭터 상세, 아이템/multi/items/equip/*',
        jobs: ['아이템 사전 채우기', '점수 계산']
      },
      { header: '캐릭터 타임라인/timeline', jobs: ['클리어 기록 수집'] },
      { header: 'Neople 안 부름', jobs: ['실행 기록 정리'] }
    ])
  })

  it('job이 없으면 빈 목록 한 줄과 worker 시각 자리 표시만 보인다', async () => {
    const api = new FakeOpsApi()
    api.workerSeenAt = null

    await renderScreen(api)

    expect(section('job').textContent).toBe('Job등록된 job이 없습니다.')
    expect(container.querySelector('header.topbar')?.textContent).toContain('worker —')
  })

  it('실행을 요청하면 요청됨으로 바뀌고 실행 버튼이 잠긴다', async () => {
    const api = new FakeOpsApi()
    api.jobs = [statsJob()]
    await renderScreen(api)

    await click(buttonIn(rowOf('통계'), '실행'))

    await waitFor(() => expect(rowOf('통계').textContent).toContain('요청됨'))
    expect(api.writes()).toMatchObject([
      { method: 'POST', path: '/api/jobs/stats/runs', body: { args: {} } }
    ])
    expect(buttonIn(rowOf('통계'), '실행').disabled).toBe(true)
    await waitFor(() => expect(section('실행 이력').textContent).toContain('통계stats수동요청됨'))
  })

  it('이미 실행 중이라 거절되면 거절 문구를 보이고 실행 중인 상태로 다시 읽는다', async () => {
    const api = new FakeOpsApi()
    api.jobs = [statsJob()]
    await renderScreen(api)
    const target = api.jobs[0]
    if (target === undefined) {
      throw new Error('job이 없습니다.')
    }
    target.activeRun = run({
      id: 11,
      trigger: 'manual',
      status: 'running',
      startedAt: '2026-11-10T05:32:01.000Z',
      finishedAt: null
    })

    await click(buttonIn(rowOf('통계'), '실행'))

    await waitFor(() => expect(rowOf('통계').textContent).toContain('이미 실행 중입니다.'))
    expect(rowOf('통계').querySelector('[role="alert"]')?.textContent).toBe('이미 실행 중입니다.')
    expect(rowOf('통계').querySelectorAll('td')[3]?.textContent).toBe('실행 중')
    expect(buttonIn(rowOf('통계'), '실행').disabled).toBe(true)
  })

  it('정기 실행 스위치를 끄면 다음 실행 자리에 정지가 보이고 다시 켜면 시각이 돌아온다', async () => {
    const api = new FakeOpsApi()
    api.jobs = [statsJob()]
    await renderScreen(api)
    const toggle = () => rowOf('통계').querySelector<HTMLElement>('[role="switch"]')

    await click(toggle() as HTMLElement)
    await waitFor(() => expect(rowOf('통계').textContent).toContain('정지'))
    expect(toggle()?.getAttribute('aria-checked')).toBe('false')
    expect(rowOf('통계').textContent).not.toContain('11-11 00:00')

    await click(toggle() as HTMLElement)
    await waitFor(() => expect(rowOf('통계').textContent).toContain('11-11 00:00'))
    expect(api.writes().map(({ path }) => path)).toEqual([
      '/api/jobs/stats/pause',
      '/api/jobs/stats/resume'
    ])
  })

  it('실행 이력은 job을 고르지 않아도 모든 job의 실행을 최신순으로 job 이름과 함께 보이고 더 보기로 다음 쪽을 읽는다', async () => {
    const api = new FakeOpsApi()
    api.jobs = [statsJob(), job({ name: 'cleanup', displayName: '실행 기록 정리' })]
    api.runPageSize = 2
    api.runs.cleanup = [run({ id: 13, summary: { deleted: 4 } })]
    api.runs.stats = [
      run({
        id: 12,
        trigger: 'catchup',
        status: 'failed',
        progress: { done: 21, total: 132 },
        error: [{ name: 'PrismaClientKnownRequestError', code: 'P2024' }]
      }),
      run({ id: 11, status: 'interrupted', progress: { done: 64, total: 132 } }),
      run({ id: 10, summary: { total: 132 } })
    ]
    await renderScreen(api)

    const historyJobs = () =>
      [...section('실행 이력').querySelectorAll('tbody tr')].map(
        (row) => row.querySelector('td')?.textContent
      )
    expect(historyJobs()).toEqual(['실행 기록 정리cleanup', '통계stats'])
    expect(section('실행 이력').textContent).toContain('보충')
    expect(section('실행 이력').textContent).toContain('PrismaClientKnownRequestErrorP2024')
    expect(section('실행 이력').textContent).toContain('21 / 132')

    await click(buttonIn(section('실행 이력'), '더 보기'))

    await waitFor(() => expect(historyJobs()).toHaveLength(4))
    expect(section('실행 이력').textContent).toContain('중단')
    expect(section('실행 이력').textContent).toContain('64 / 132')
  })

  it('실행 중인 job은 진행률과 처리 수를 보이고 실행 버튼이 잠긴다', async () => {
    const api = new FakeOpsApi()
    api.jobs = [
      job({
        name: 'skill-adoption',
        displayName: '스킬 채택률',
        activeRun: run({
          id: 20,
          trigger: 'manual',
          status: 'running',
          startedAt: '2026-11-10T05:20:02.000Z',
          finishedAt: null,
          progress: { done: 87, total: 132 }
        })
      })
    ]

    await renderScreen(api)

    expect(rowOf('스킬 채택률').textContent).toContain('실행 중87 / 132')
    expect(buttonIn(rowOf('스킬 채택률'), '실행').disabled).toBe(true)
  })

  it('worker를 마지막으로 본 시각과 경과 시간을 분 단위로 보인다', async () => {
    const api = new FakeOpsApi()
    api.workerSeenAt = '2026-11-10T04:05:00.000Z'
    api.jobs = [statsJob()]

    await renderScreen(api)

    expect(container.querySelector('header.topbar')?.textContent).toContain('worker13:0587분 전')
  })

  it('실패 종류를 되돌리면 확인한 뒤 요청하고 그 종류가 목록에서 빠진다', async () => {
    const api = new FakeOpsApi()
    api.collection = {
      waiting: 100,
      oldestQueuedAt: null,
      failures: [
        { failure: 'neople-api', count: 7, lastAttemptedAt: null },
        { failure: 'neople-internal', count: 41, lastAttemptedAt: null }
      ]
    }
    await renderScreen(api)
    const internalRow = [...section('수집 대기열').querySelectorAll('tbody tr')].find((row) =>
      row.textContent?.includes('neople-internal')
    ) as HTMLElement

    await click(buttonIn(internalRow, '되돌리기'))
    const dialog = document.body.querySelector<HTMLElement>('[role="alertdialog"]')
    expect(dialog?.textContent).toContain('neople-internal 41건 되돌리기')
    expect(api.writes()).toEqual([])

    await click(buttonIn(dialog as HTMLElement, '되돌리기'))

    await waitFor(() => expect(section('수집 대기열').textContent).not.toContain('neople-internal'))
    expect(api.writes()).toMatchObject([
      { path: '/api/collection/requeue', body: { failure: 'neople-internal' } }
    ])
    expect(section('수집 대기열').textContent).toContain('141')
  })

  it('Discord 알림은 발송 상태와 결과를 보여 주고 미리보기만 요청한다', async () => {
    const api = new FakeOpsApi()
    const name = 'dnf-notifications'
    const summary = {
      dryRun: true,
      enabled: false,
      sent: 0,
      pending: 1,
      retry: 0,
      failed: 0,
      ambiguous: 2,
      preview: '전체 서버 점검'
    }
    const lastFinishedRun = run({ id: 1, summary })
    api.jobs = [
      job({
        name,
        displayName: '점검과 신규 링크 Discord 알림',
        argsSchema: { properties: { dryRun: { type: 'boolean' } } },
        lastFinishedRun
      })
    ]
    api.runs[name] = [lastFinishedRun]
    await renderScreen(api)

    const history = section('실행 이력')
    expect(history.textContent).toContain('미리보기, 발송 꺼짐')
    expect(history.textContent).toContain('결과 불명 2')
    expect(history.textContent).toContain('전체 서버 점검')
    await click(buttonIn(rowOf('Discord 알림'), '미리보기'))
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0]).toMatchObject({
      path: '/api/jobs/dnf-notifications/runs',
      body: { args: { dryRun: true } }
    })
  })

  it('인자 schema가 있는 job은 입력 팝오버에서 넣은 값만 타입에 맞춰 보낸다', async () => {
    const api = new FakeOpsApi()
    api.jobs = [
      job({
        name: 'skill-style-sample',
        displayName: '스킬 스타일 표본 채우기',
        schedule: null,
        argsSchema: {
          type: 'object',
          properties: {
            limit: { type: 'integer' },
            ratio: { type: 'number' },
            serverId: { type: 'string', enum: ['cain', 'siroco'] }
          },
          required: ['limit']
        }
      })
    ]
    await renderScreen(api)

    await click(buttonIn(rowOf('스킬 스타일 표본 채우기'), '실행'))
    const limit = document.body.querySelector<HTMLInputElement>('input[role="spinbutton"]')
    expect(text()).toContain('limitinteger')
    expect(text()).toContain('serverId선택')
    typeInto(limit as HTMLInputElement, '5000')
    expect(limit?.value).toBe('5,000')
    const form = limit?.closest('form') as HTMLFormElement
    const ratioLabel = [...form.querySelectorAll('label')].find(
      (label) => label.textContent === 'ratio선택'
    )
    const ratio = ratioLabel?.control as HTMLInputElement
    typeInto(ratio, '-5123.5')
    expect(ratio.value).toBe('-5,123.5')
    expect(form.checkValidity()).toBe(true)
    await click(buttonIn(form, '실행'))

    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0]).toMatchObject({
      path: '/api/jobs/skill-style-sample/runs',
      body: { args: { limit: 5000, ratio: -5123.5 } }
    })
  })
})

describe('클리어 집계 패널', () => {
  it('컨텐츠의 노출 스위치를 끄면 노출 설정만 바꾼다', async () => {
    const api = new FakeOpsApi()
    api.contentClearSettings = [
      {
        id: 'legion-venus',
        kind: 'legion',
        name: '베누스',
        collected: false,
        shown: true,
        scoreBandMinPopulation: 0,
        live: false
      }
    ]
    await renderScreen(api)
    await openTab('클리어 집계')
    const shown = () =>
      section('클리어 집계').querySelector<HTMLElement>('[aria-label="베누스 노출"]')

    await click(shown() as HTMLElement)
    await waitFor(() => expect(shown()?.getAttribute('aria-checked')).toBe('false'))

    expect(api.writes().map(({ method, path, body }) => [method, path, body])).toEqual([
      ['PATCH', '/api/content-clear-settings/legion-venus', { shown: false }]
    ])
  })

  it('이전 응답에서 수집과 실시간 집계가 켜진 챌린지도 노출과 최소 인원만 표시한다', async () => {
    const api = new FakeOpsApi()
    api.contentClearSettings = [
      {
        id: 'engraved-nightmare-1',
        kind: 'challenge',
        name: '각인된 악몽',
        collected: true,
        shown: true,
        scoreBandMinPopulation: 0,
        live: true
      }
    ]
    await renderScreen(api)
    await openTab('클리어 집계')
    const panel = section('클리어 집계')

    expect([...panel.querySelectorAll('th')].map((header) => header.textContent)).toEqual([
      '컨텐츠',
      '노출',
      '최소 인원'
    ])
    expect(panel.querySelector('[aria-label="각인된 악몽 수집"]')).toBeNull()
    expect(panel.querySelector('[aria-label="각인된 악몽 실시간 집계"]')).toBeNull()
  })

  it('점수 구간 최소 인원을 넣고 저장하면 그 컨텐츠의 최소 인원만 바꾼다', async () => {
    const api = new FakeOpsApi()
    api.contentClearSettings = [
      {
        id: 'legion-venus',
        kind: 'legion',
        name: '베누스',
        collected: false,
        shown: true,
        scoreBandMinPopulation: 0,
        live: false
      }
    ]
    await renderScreen(api)
    await openTab('클리어 집계')
    const input = section('클리어 집계').querySelector<HTMLInputElement>(
      '[aria-label="베누스 최소 인원"]'
    ) as HTMLInputElement

    expect(input.value).toBe('0')

    for (const value of ['1', '1.', '1.5', '-', '-12']) {
      typeInto(input, value)
      expect(input.value).toBe(value)
      expect(input.form?.checkValidity()).toBe(value === '1')
    }

    await click(
      section('클리어 집계').querySelector<HTMLElement>(
        '[aria-label="베누스 최소 인원 저장"]'
      ) as HTMLElement
    )
    expect(api.writes()).toEqual([])

    typeInto(input, '30')
    await click(
      section('클리어 집계').querySelector<HTMLElement>(
        '[aria-label="베누스 최소 인원 저장"]'
      ) as HTMLElement
    )

    await waitFor(() => expect(api.contentClearSettings[0]?.scoreBandMinPopulation).toBe(30))
    expect(api.writes().map(({ method, path, body }) => [method, path, body])).toEqual([
      ['PATCH', '/api/content-clear-settings/legion-venus', { scoreBandMinPopulation: 30 }]
    ])
  })
})

// 실험실 아이템 이름은 모두 지어낸 이름이다.
const WEAPON_DEALER_FINAL = { category: 'WEAPON', role: 'dealer', tier: '종결' }
const TITLE_FINAL = { category: 'TITLE', role: 'all', tier: '종결' }
const NO_TOOLTIP = { itemTypeDetail: null, availableLevel: null, fame: null, card: null }
// 운영 화면은 아이템 종류를 입력 칸의 글자 그대로 보낸다.
const EMPTY_TOOLTIP_DRAFT = { ...NO_TOOLTIP, itemTypeDetail: '' }

function unpriced(itemName: string) {
  return { itemName, cost: null }
}

function labGroup(title: string): HTMLFieldSetElement {
  const group = [...section('실험실 아이템').querySelectorAll('fieldset')].find(
    (candidate) => candidate.querySelector('legend')?.textContent === title
  )
  if (group === undefined) {
    throw new Error(`${title} 묶음이 없습니다.`)
  }

  return group
}

function labGroupTitles(): string[] {
  return [...section('실험실 아이템').querySelectorAll('legend')].map(
    (legend) => legend.textContent ?? ''
  )
}

function labCheckbox(title: string, name: string): HTMLElement {
  const checkbox = labGroup(title).querySelector<HTMLElement>(
    `[role="checkbox"][aria-label="${name}"]`
  )
  if (checkbox === null) {
    throw new Error(`${title}에 ${name} 줄이 없습니다.`)
  }

  return checkbox
}

function checkedNames(title: string): [string | null, boolean][] {
  const boxes = labGroup(title).querySelectorAll<HTMLElement>('[role="checkbox"]')

  return [...boxes].map((box) => [
    box.getAttribute('aria-label'),
    box.getAttribute('aria-checked') === 'true'
  ])
}

async function uploadCandidateFile(content: unknown): Promise<void> {
  const input = section('실험실 아이템').querySelector<HTMLInputElement>('input[type="file"]')
  if (input === null) {
    throw new Error('후보 파일 입력이 없습니다.')
  }
  const text = typeof content === 'string' ? content : JSON.stringify(content)
  await chooseFile(input, new File([text], 'candidates.json', { type: 'application/json' }))
}

async function chooseFile(input: HTMLInputElement, file: File): Promise<void> {
  Object.defineProperty(input, 'files', { configurable: true, value: [file] })
  act(() => input.dispatchEvent(new Event('change', { bubbles: true })))
  await flush()
}

function labelled<Element extends HTMLElement>(scope: ParentNode, label: string): Element {
  const element = scope.querySelector<Element>(`[aria-label="${label}"]`)

  if (element === null) {
    throw new Error(`${label} 입력이 없습니다.`)
  }

  return element
}

async function openLabItems(api: FakeOpsApi): Promise<void> {
  await renderScreen(api)
  await openTab('실험실 아이템')
  await waitFor(() => expect(labGroupTitles()).toContain('칭호 종결'))
}

describe('실험실 아이템 패널', () => {
  it('후보 파일을 올리면 묶음별 후보가 보이고 DB에 있는 이름만 체크되며 쓰기 요청은 가지 않는다', async () => {
    const api = new FakeOpsApi()
    api.labItems = [
      { ...WEAPON_DEALER_FINAL, items: [unpriced('합성 카드 A'), unpriced('합성 카드 DB')] }
    ]
    await openLabItems(api)

    await uploadCandidateFile({
      version: 1,
      groups: [
        { ...WEAPON_DEALER_FINAL, itemNames: ['합성 카드 A', '합성 카드 B', '합성 카드 B'] },
        { ...TITLE_FINAL, itemNames: ['합성 칭호 A'] },
        { category: 'WAIST', role: 'buffer', tier: '준종결', itemNames: ['합성 카드 C'] }
      ]
    })

    await waitFor(() =>
      expect(checkedNames('무기 딜러 종결')).toEqual([
        ['합성 카드 A', true],
        ['합성 카드 DB', true],
        ['합성 카드 B', false]
      ])
    )
    expect(checkedNames('칭호 종결')).toEqual([['합성 칭호 A', false]])
    expect(labGroupTitles()).toContain('벨트 딜러 준종결')
    expect(checkedNames('벨트 버퍼 준종결')).toEqual([['합성 카드 C', false]])
    expect(buttonIn(section('실험실 아이템'), '저장').disabled).toBe(true)
    expect(api.writes()).toEqual([])
  })

  it('칭호 종결 묶음에 이름을 직접 넣어 저장하면 그 묶음만 PUT으로 보내 DB에 들어간다', async () => {
    const api = new FakeOpsApi()
    await openLabItems(api)

    const input = labGroup('칭호 종결').querySelector<HTMLInputElement>('input[type="text"]')
    typeInto(input as HTMLInputElement, ' 합성 칭호 새 이름 ')
    await click(buttonIn(labGroup('칭호 종결'), '추가'))

    expect(checkedNames('칭호 종결')).toEqual([['합성 칭호 새 이름', true]])
    expect(api.writes()).toEqual([])

    await click(buttonIn(section('실험실 아이템'), '저장'))

    await waitFor(() =>
      expect(api.labItems).toEqual([{ ...TITLE_FINAL, items: [unpriced('합성 칭호 새 이름')] }])
    )
    expect(api.writes()).toMatchObject([
      {
        method: 'PUT',
        path: '/api/lab-items',
        contentType: 'application/json',
        body: { ...TITLE_FINAL, items: [unpriced('합성 칭호 새 이름')] }
      }
    ])
    await waitFor(() => expect(buttonIn(section('실험실 아이템'), '저장').disabled).toBe(true))
    expect(checkedNames('칭호 종결')).toEqual([['합성 칭호 새 이름', true]])
  })

  it('벨트 버퍼 준종결 묶음에도 이름을 넣어 저장할 수 있다', async () => {
    const api = new FakeOpsApi()
    await openLabItems(api)

    const input = labGroup('벨트 버퍼 준종결').querySelector<HTMLInputElement>('input[type="text"]')
    typeInto(input as HTMLInputElement, '합성 벨트 카드')
    await click(buttonIn(labGroup('벨트 버퍼 준종결'), '추가'))
    await click(buttonIn(section('실험실 아이템'), '저장'))

    const waistBuffer = { category: 'WAIST', role: 'buffer', tier: '준종결' }
    await waitFor(() =>
      expect(api.labItems).toEqual([{ ...waistBuffer, items: [unpriced('합성 벨트 카드')] }])
    )
  })

  it('마법부여 부위와 역할마다, 칭호, 크리쳐, 오라마다 배럭 묶음이 준종결 뒤에 있고, 후보 파일의 배럭 묶음도 읽는다', async () => {
    const api = new FakeOpsApi()
    await openLabItems(api)

    const titles = labGroupTitles()
    expect(titles.slice(0, 6)).toEqual([
      '무기 딜러 종결',
      '무기 딜러 준종결',
      '무기 딜러 배럭',
      '무기 버퍼 종결',
      '무기 버퍼 준종결',
      '무기 버퍼 배럭'
    ])
    expect(titles).toEqual(expect.arrayContaining(['칭호 배럭', '크리쳐 배럭', '오라 배럭']))

    await uploadCandidateFile({
      version: 1,
      groups: [{ category: 'AURA', role: 'all', tier: '배럭', itemNames: ['합성 오라'] }]
    })

    await waitFor(() => expect(checkedNames('오라 배럭')).toEqual([['합성 오라', false]]))
  })

  it('두 묶음 가운데 한 묶음만 체크가 바뀌면 그 묶음의 PUT 한 번만 보낸다', async () => {
    const api = new FakeOpsApi()
    api.labItems = [
      { ...WEAPON_DEALER_FINAL, items: [unpriced('합성 카드 A'), unpriced('합성 카드 B')] },
      { ...TITLE_FINAL, items: [unpriced('합성 칭호 A')] }
    ]
    await openLabItems(api)

    await click(labCheckbox('칭호 종결', '합성 칭호 A'))
    await click(labCheckbox('칭호 종결', '합성 칭호 A'))
    await click(labCheckbox('무기 딜러 종결', '합성 카드 A'))
    await click(buttonIn(section('실험실 아이템'), '저장'))

    await waitFor(() => expect(buttonIn(section('실험실 아이템'), '저장').disabled).toBe(true))
    expect(api.writes()).toHaveLength(1)
    expect(api.writes()[0]?.body).toEqual({
      ...WEAPON_DEALER_FINAL,
      items: [unpriced('합성 카드 B')]
    })
    expect(api.labItems).toEqual([
      { ...TITLE_FINAL, items: [unpriced('합성 칭호 A')] },
      { ...WEAPON_DEALER_FINAL, items: [unpriced('합성 카드 B')] }
    ])
  })

  it('형식이 틀린 후보 파일은 오류 문구만 보이고 먼저 올린 후보를 그대로 둔다', async () => {
    const api = new FakeOpsApi()
    await openLabItems(api)
    await uploadCandidateFile({
      version: 1,
      groups: [{ ...TITLE_FINAL, itemNames: ['합성 칭호 A'] }]
    })
    await waitFor(() => expect(checkedNames('칭호 종결')).toEqual([['합성 칭호 A', false]]))

    const invalidFiles = [
      '{',
      { version: 2, groups: [] },
      { version: 1, groups: [{ ...TITLE_FINAL, role: 'dealer', itemNames: ['합성 칭호 B'] }] },
      { version: 1, groups: [{ ...TITLE_FINAL, itemNames: ['  '] }] }
    ]

    for (const invalid of invalidFiles) {
      await uploadCandidateFile(invalid)

      await waitFor(() =>
        expect(section('실험실 아이템').querySelector('[role="alert"]')?.textContent).toBe(
          '후보 파일 형식이 맞지 않습니다.'
        )
      )
      expect(checkedNames('칭호 종결')).toEqual([['합성 칭호 A', false]])
    }

    expect(api.writes()).toEqual([])
  })
})

// 합성 그림이다. 화면은 파일을 base64로 바꿔 보내기만 하고, 형식 판정은 운영 app 테스트가 맡는다.
const ICON_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff])
const ICON_BASE64 = 'iVBORwD/'

describe('실험실 재화와 아이템 비용', () => {
  it('재화 이름, 설명과 아이콘 파일을 넣어 추가하면 base64 아이콘과 함께 POST하고 목록에 보인다', async () => {
    const api = new FakeOpsApi()
    await openLabItems(api)
    const currencies = section('실험실 재화')

    typeInto(labelled(currencies, '새 재화 이름'), ' 합성 재화 ')
    typeInto(labelled(currencies, '새 재화 설명'), '합성 설명')
    await chooseFile(
      labelled(currencies, '새 재화 아이콘'),
      new File([ICON_BYTES], 'coin.png', { type: 'image/png' })
    )
    await click(buttonIn(currencies, '추가'))

    await waitFor(() => expect(api.labCurrencies.map(({ name }) => name)).toEqual(['합성 재화']))
    expect(api.writes()).toMatchObject([
      {
        method: 'POST',
        path: '/api/lab-currencies',
        contentType: 'application/json',
        body: { name: '합성 재화', description: '합성 설명', icon: ICON_BASE64 }
      }
    ])
    await waitFor(() =>
      expect(labelled<HTMLInputElement>(section('실험실 재화'), '합성 재화 이름').value).toBe(
        '합성 재화'
      )
    )
    expect(section('실험실 재화').querySelector('img')?.getAttribute('src')).toMatch(
      /^http:\/\/ops\.test\/api\/lab-currencies\/1\/icon\?v=\d+$/
    )
  })

  it('재화 설명만 고쳐도 저장할 수 있고, 비운 설명도 그대로 보낸다', async () => {
    const api = new FakeOpsApi()
    api.labCurrencies = [
      { id: 1, name: '합성 재화', description: '합성 설명', updatedAt: NOW.toISOString() }
    ]
    await openLabItems(api)
    const row = labelled(section('실험실 재화'), '합성 재화 재화')
    const description = labelled<HTMLTextAreaElement>(row, '합성 재화 설명')
    expect(description.value).toBe('합성 설명')
    expect(buttonIn(row, '저장').disabled).toBe(true)

    typeInto(description, '바뀐 합성 설명')
    await click(buttonIn(row, '저장'))
    await waitFor(() => expect(api.labCurrencies[0]?.description).toBe('바뀐 합성 설명'))

    // 저장하면 아이콘 파일 입력을 비우려고 form을 다시 그리므로 다시 찾는다.
    const savedRow = labelled(section('실험실 재화'), '합성 재화 재화')
    typeInto(labelled(savedRow, '합성 재화 설명'), '  ')
    await click(buttonIn(savedRow, '저장'))
    await waitFor(() => expect(api.writes()).toHaveLength(2))
    expect(api.writes().map(({ body }) => body)).toEqual([
      { name: '합성 재화', description: '바뀐 합성 설명' },
      { name: '합성 재화', description: '  ' }
    ])
  })

  it('이미 있는 이름으로 재화를 고치면 겹친다는 문구를 보이고 바꾸지 않는다', async () => {
    const api = new FakeOpsApi()
    api.labCurrencies = [
      { id: 1, name: '합성 재화 A', description: null, updatedAt: NOW.toISOString() },
      { id: 2, name: '합성 재화 B', description: null, updatedAt: NOW.toISOString() }
    ]
    await openLabItems(api)
    const row = labelled(section('실험실 재화'), '합성 재화 B 재화')

    typeInto(labelled(row, '합성 재화 B 이름'), '합성 재화 A')
    await click(buttonIn(row, '저장'))

    await waitFor(() =>
      expect(row.querySelector('[role="alert"]')?.textContent).toBe('같은 이름의 재화가 있습니다.')
    )
    expect(api.labCurrencies.map(({ name }) => name)).toEqual(['합성 재화 A', '합성 재화 B'])
  })

  it('아이템 줄에서 재화와 개수를 고르면 그 묶음을 비용과 함께 PUT하고, 경매장으로 되돌리면 비용을 지운다', async () => {
    const api = new FakeOpsApi()
    api.labCurrencies = [
      { id: 1, name: '합성 재화', description: null, updatedAt: NOW.toISOString() }
    ]
    api.labItems = [
      { ...WEAPON_DEALER_FINAL, items: [unpriced('합성 보주'), unpriced('합성 카드 A')] }
    ]
    await openLabItems(api)
    const group = labGroup('무기 딜러 종결')
    await waitFor(() =>
      expect(labelled(group, '합성 보주 재화').textContent).toContain('합성 재화')
    )

    selectOption(labelled(group, '합성 보주 재화'), '1')
    typeInto(labelled(group, '합성 보주 개수'), '5')
    await click(buttonIn(section('실험실 아이템'), '저장'))

    const exchanged = { itemName: '합성 보주', cost: { currencyId: 1, count: 5 } }
    await waitFor(() =>
      expect(api.labItems).toEqual([
        { ...WEAPON_DEALER_FINAL, items: [exchanged, unpriced('합성 카드 A')] }
      ])
    )
    await waitFor(() => expect(buttonIn(section('실험실 아이템'), '저장').disabled).toBe(true))
    expect(labelled<HTMLInputElement>(group, '합성 보주 개수').value).toBe('5')

    selectOption(labelled(group, '합성 보주 재화'), '')
    expect(group.querySelector('[aria-label="합성 보주 개수"]')).toBeNull()
    await click(buttonIn(section('실험실 아이템'), '저장'))

    await waitFor(() =>
      expect(api.labItems).toEqual([
        { ...WEAPON_DEALER_FINAL, items: [unpriced('합성 보주'), unpriced('합성 카드 A')] }
      ])
    )
    expect(api.writes().filter(({ path }) => path === '/api/lab-items')).toHaveLength(2)
  })

  it('재화 개수가 1 이상의 정수가 아니면 저장 버튼을 막는다', async () => {
    const api = new FakeOpsApi()
    api.labCurrencies = [
      { id: 1, name: '합성 재화', description: null, updatedAt: NOW.toISOString() }
    ]
    api.labItems = [{ ...TITLE_FINAL, items: [unpriced('합성 칭호 A')] }]
    await openLabItems(api)
    const group = labGroup('칭호 종결')
    await waitFor(() =>
      expect(labelled(group, '합성 칭호 A 재화').textContent).toContain('합성 재화')
    )

    selectOption(labelled(group, '합성 칭호 A 재화'), '1')

    const countInput = labelled<HTMLInputElement>(group, '합성 칭호 A 개수')
    const save = buttonIn(section('실험실 아이템'), '저장')
    expect(save.disabled).toBe(false)
    typeInto(countInput, '1.5', 'insertFromPaste')
    expect(countInput.value).toBe('1.5')
    expect(save.disabled).toBe(true)

    for (const [count, valid] of [
      ['잘못된 수량', false],
      ['-12', false],
      ['-', false],
      ['1', true],
      ['1.', false],
      ['1.5', false],
      ['0', false],
      ['', false]
    ] as const) {
      typeInto(countInput, count)
      expect(countInput.value).toBe(count)
      expect(save.disabled, count).toBe(!valid)
    }

    typeInto(countInput, '2')
    expect(buttonIn(section('실험실 아이템'), '저장').disabled).toBe(false)
    expect(api.writes()).toEqual([])
  })
})

describe('실험실 아이템 상세', () => {
  function detailRow(itemName: string): HTMLElement {
    return labelled(section('실험실 아이템 상세'), `${itemName} 상세`)
  }

  it('고른 아이템 이름마다 한 줄을 두고, 등급, 설명, 아이콘을 넣어 저장하면 이름과 함께 PUT한다', async () => {
    const api = new FakeOpsApi()
    api.labItems = [
      { ...WEAPON_DEALER_FINAL, items: [unpriced('합성 상자'), unpriced('합성 카드 A')] },
      { ...TITLE_FINAL, items: [unpriced('합성 상자')] }
    ]
    await openLabItems(api)
    await waitFor(() => expect(detailRow('합성 카드 A')).toBeDefined())
    const items = section('실험실 아이템 상세').querySelectorAll('form')
    expect([...items].map((form) => form.getAttribute('aria-label'))).toEqual([
      '합성 상자 상세',
      '합성 카드 A 상세'
    ])

    const row = detailRow('합성 상자')
    expect(buttonIn(row, '저장').disabled).toBe(true)
    selectOption(labelled(row, '합성 상자 등급'), '태초')
    typeInto(labelled(row, '합성 상자 설명'), '합성 설명')
    await chooseFile(
      labelled(row, '합성 상자 아이콘'),
      new File([ICON_BYTES], 'box.png', { type: 'image/png' })
    )
    await click(buttonIn(row, '저장'))

    await waitFor(() => expect(api.labItemDetails).toHaveLength(1))
    expect(api.writes()).toMatchObject([
      {
        method: 'PUT',
        path: '/api/lab-item-details',
        body: {
          itemName: '합성 상자',
          description: '합성 설명',
          itemRarity: '태초',
          icon: ICON_BASE64
        }
      }
    ])
  })

  it('아이콘을 고르지 않고 저장하면 icon 없이 보내고, 아이콘 지우기를 고르면 icon을 null로 보내며, Neople을 고르면 등급을 비운다', async () => {
    const api = new FakeOpsApi()
    api.labItems = [{ ...TITLE_FINAL, items: [unpriced('합성 상자')] }]
    api.labItemDetails = [
      {
        itemName: '합성 상자',
        description: '합성 설명',
        itemRarity: '유니크',
        ...NO_TOOLTIP,
        hasIcon: true,
        updatedAt: NOW.toISOString()
      }
    ]
    await openLabItems(api)
    await waitFor(() => expect(detailRow('합성 상자')).toBeDefined())
    expect(detailRow('합성 상자').querySelector('img')?.getAttribute('src')).toBe(
      `http://ops.test/api/lab-item-details/icon?itemName=%ED%95%A9%EC%84%B1+%EC%83%81%EC%9E%90&v=${NOW.getTime()}`
    )

    selectOption(labelled(detailRow('합성 상자'), '합성 상자 등급'), '')
    await click(buttonIn(detailRow('합성 상자'), '저장'))
    await waitFor(() => expect(api.writes()).toHaveLength(1))

    await click(labelled(detailRow('합성 상자'), '합성 상자 아이콘 지우기'))
    await click(buttonIn(detailRow('합성 상자'), '저장'))
    await waitFor(() => expect(api.labItemDetails[0]?.hasIcon).toBe(false))

    expect(api.writes().map(({ body }) => body)).toEqual([
      { itemName: '합성 상자', description: '합성 설명', itemRarity: null, ...EMPTY_TOOLTIP_DRAFT },
      {
        itemName: '합성 상자',
        description: '합성 설명',
        itemRarity: null,
        ...EMPTY_TOOLTIP_DRAFT,
        icon: null
      }
    ])
  })

  it('저장한 아이템 종류, 레벨제한, 명성, 부위, 옵션을 칸에 보이고, 고친 옵션 줄을 단계별 카드로 바꿔 보낸다', async () => {
    const api = new FakeOpsApi()
    api.labItems = [{ ...TITLE_FINAL, items: [unpriced('합성 상자')] }]
    api.labItemDetails = [
      {
        itemName: '합성 상자',
        description: null,
        itemRarity: null,
        itemTypeDetail: '합성 재료',
        availableLevel: 115,
        fame: 232,
        card: {
          slots: ['상의', '하의'],
          enchants: [
            { upgrade: 0, status: [{ name: '힘', value: '90' }] },
            {
              upgrade: 1,
              status: [
                { name: '힘', value: '100' },
                { name: '지능', value: '20' }
              ]
            }
          ]
        },
        hasIcon: false,
        updatedAt: NOW.toISOString()
      }
    ]
    await openLabItems(api)
    await waitFor(() => expect(detailRow('합성 상자')).toBeDefined())
    // 저장하면 form을 새로 그리므로 칸은 그때마다 찾는다.
    const field = (name: string) =>
      labelled<HTMLInputElement>(detailRow('합성 상자'), `합성 상자 ${name}`)

    expect(
      ['아이템 종류', '레벨제한', '모험가 명성', '부위', '옵션'].map((name) => field(name).value)
    ).toEqual(['합성 재료', '115', '232', '상의, 하의', '힘 | 90 | 100\n지능 | - | 20'])
    expect(buttonIn(detailRow('합성 상자'), '저장').disabled).toBe(true)

    typeInto(field('레벨제한'), '')
    typeInto(field('부위'), ' 상의 ,, 벨트 ')
    typeInto(field('옵션'), '힘|90|100|110\n\n지능 | - | - | 20')
    await click(buttonIn(detailRow('합성 상자'), '저장'))
    await waitFor(() => expect(api.writes()).toHaveLength(1))

    expect(api.writes()[0]?.body).toEqual({
      itemName: '합성 상자',
      description: '',
      itemRarity: null,
      itemTypeDetail: '합성 재료',
      availableLevel: null,
      fame: 232,
      card: {
        slots: ['상의', '벨트'],
        enchants: [
          { upgrade: 0, status: [{ name: '힘', value: '90' }] },
          { upgrade: 1, status: [{ name: '힘', value: '100' }] },
          {
            upgrade: 2,
            status: [
              { name: '힘', value: '110' },
              { name: '지능', value: '20' }
            ]
          }
        ]
      }
    })
    await waitFor(() => expect(field('옵션').value).toBe('힘 | 90 | 100 | 110\n지능 | - | - | 20'))
    expect(buttonIn(detailRow('합성 상자'), '저장').disabled).toBe(true)
  })

  it('양의 정수가 아닌 레벨제한, 부위나 옵션 한쪽만, 값 개수가 다르거나 빈 옵션 칸, 운영 app 상한을 넘는 옵션은 저장하지 않는다', async () => {
    const api = new FakeOpsApi()
    api.labItems = [{ ...TITLE_FINAL, items: [unpriced('합성 상자')] }]
    await openLabItems(api)
    await waitFor(() => expect(detailRow('합성 상자')).toBeDefined())
    const row = detailRow('합성 상자')
    const field = (name: string) => labelled<HTMLInputElement>(row, `합성 상자 ${name}`)
    const expectUnsaved = (label: string) => {
      expect(buttonIn(row, '저장').disabled, label).toBe(true)
      expect(row.querySelector('[role="alert"]'), label).not.toBeNull()
    }
    const singleCases: [string, string][] = [
      ['레벨제한', '0'],
      ['레벨제한', '1.5'],
      ['모험가 명성', '많음'],
      ['옵션', '힘 | 90'],
      ['부위', '상의']
    ]

    for (const [name, value] of singleCases) {
      typeInto(field(name), value)
      expectUnsaved(`${name} ${value}`)
      typeInto(field(name), '')
    }

    typeInto(field('부위'), '상의')
    const optionCases = [
      '힘 | 90 | 100\n지능 | 20',
      '힘',
      '힘 | 90 | ',
      `힘${' | 90'.repeat(6)}`,
      `${'가'.repeat(41)} | 90`
    ]

    for (const options of optionCases) {
      typeInto(field('옵션'), options)
      expectUnsaved(options)
    }

    typeInto(field('옵션'), '힘 | 90')
    expect(buttonIn(row, '저장').disabled).toBe(false)
    expect(api.writes()).toEqual([])
  })
})

describe('가입 회원', () => {
  it('다시 읽기로 마지막 페이지가 사라졌다가 다시 생기면 그 페이지에 들어갈 수 있다', async () => {
    const api = new FakeOpsApi()
    const total = 51
    api.members = Array.from({ length: total }, (_, index) => {
      const memberNumber = total - index
      const id = String(memberNumber)
      const displayName = `회원${memberNumber}`
      const username = `member_${memberNumber}`
      const adventureCount = index === 0 ? 0 : 2
      const adventureNames = index === 0 ? [] : ['모험단1', '모험단2']

      return {
        id,
        displayName,
        username,
        adventureCount,
        adventureNames,
        joinedAt: '2026-12-31T15:00:00.000Z'
      }
    })

    await renderScreen(api, pageOf('/members/'))

    const members = section('가입 회원')
    await waitFor(() => expect(members.querySelectorAll('tbody tr')).toHaveLength(50))
    expect([...members.querySelectorAll('thead th')].map((cell) => cell.textContent)).toEqual([
      '회원 번호',
      'Discord 표시 이름',
      '사용자명',
      '연동 모험단 수',
      '연동 모험단',
      '가입일 (KST)'
    ])
    const first = [...members.querySelectorAll('tbody tr:first-child td')]
    expect(first.map((cell) => cell.textContent)).toEqual([
      '51',
      '회원51',
      'member_51',
      '0',
      '—',
      '2027-01-01'
    ])
    expect(members.textContent).toContain('총 51명')
    expect(container.querySelector('aside a[aria-current="page"]')?.getAttribute('href')).toBe(
      '/members'
    )
    expect(api.requests.map(({ path }) => path)).not.toContain('/api/collection')

    await click(buttonIn(members, '다음'))
    await waitFor(() => expect(members.querySelectorAll('tbody tr')).toHaveLength(1))
    const second = [...members.querySelectorAll('tbody tr:first-child td')]
    expect(second.map((cell) => cell.textContent)).toEqual([
      '1',
      '회원1',
      'member_1',
      '2',
      '모험단1, 모험단2',
      '2027-01-01'
    ])

    api.members[50].displayName = '새 표시 이름'
    const refresh = container.querySelector<HTMLButtonElement>('button[aria-label="다시 읽기"]')
    if (refresh === null) {
      throw new Error('다시 읽기 버튼이 없습니다.')
    }
    await click(refresh)
    await waitFor(() =>
      expect(members.querySelector('tbody tr')?.textContent).toContain('새 표시 이름')
    )

    api.members.pop()
    await click(refresh)
    await waitFor(() => expect(members.querySelectorAll('tbody tr')).toHaveLength(50))
    expect(members.textContent).toContain('총 50명')
    expect(members.querySelector('nav')).toBeNull()

    api.members.unshift({
      id: '52',
      displayName: '회원52',
      username: 'member_52',
      adventureCount: 0,
      adventureNames: [],
      joinedAt: '2027-01-01T00:00:00.000Z'
    })
    await click(refresh)
    await waitFor(() => expect(members.textContent).toContain('총 51명'))
    await click(buttonIn(members, '다음'))

    await waitFor(() => expect(members.querySelectorAll('tbody tr')).toHaveLength(1))
    expect(members.querySelector('tbody tr')?.textContent).toContain('member_2')
  })

  it('응답을 기다릴 때 로딩을, 응답에 회원이 없을 때 총 0명과 빈 상태를 표시한다', async () => {
    const api = new FakeOpsApi()
    let finish: () => void = () => undefined
    const pending = new Promise<void>((resolve) => {
      finish = resolve
    })
    const fetchMembers: typeof fetch = async (input, init) => {
      if (new URL(new Request(input, init).url).pathname === '/api/members') {
        await pending
      }

      return api.fetch(input, init)
    }

    await renderScreen(api, 'members', fetchMembers)

    const members = section('가입 회원')
    expect(members.querySelector('[role="status"]')).not.toBeNull()
    finish()
    await waitFor(() => expect(members.textContent).toContain('가입 회원이 없습니다.'))
    expect(members.textContent).toContain('총 0명')
    expect(members.querySelector('[role="status"], nav')).toBeNull()
  })

  it('회원 목록의 요청 실패를 빈 목록과 구분한다', async () => {
    const api = new FakeOpsApi()
    const fetchMembers: typeof fetch = async (input, init) => {
      if (new URL(new Request(input, init).url).pathname === '/api/members') {
        return new Response(JSON.stringify({ error: { code: 'INTERNAL' } }), { status: 400 })
      }

      return api.fetch(input, init)
    }

    await renderScreen(api, 'members', fetchMembers)

    const members = section('가입 회원')
    await waitFor(() =>
      expect(members.querySelector('[role="alert"]')?.textContent).toBe(
        '가입 회원 목록을 읽지 못했습니다.'
      )
    )
    expect(members.textContent).not.toContain('가입 회원이 없습니다.')
  })
})

describe('통계 설정', () => {
  function input(key: string) {
    const field = section('통계 설정').querySelector<HTMLInputElement>('#stats-' + key)
    if (!field) {
      throw new Error(key + ' 입력란이 없습니다.')
    }

    return field
  }

  async function openSettings(api: FakeOpsApi, fetch = api.fetch) {
    vi.setSystemTime(new Date('2026-12-20T10:00:00.123Z'))
    await renderScreen(api, pageOf('/stats-settings'), fetch)
    await waitFor(() => expect(input('skillTopCount').value).toBe('500'))
  }

  it('일곱 항목과 적용 시점을 표시하고 한국 시각을 ISO로 저장한 뒤 최신 버전을 다시 읽는다', async () => {
    const api = new FakeOpsApi()
    await openSettings(api)
    const panel = section('통계 설정')
    expect(panel.querySelectorAll('input[aria-describedby]')).toHaveLength(7)
    expect(panel.textContent).toContain('스킬, 장비, 세트 재집계')
    expect(panel.textContent).toContain('즉시 반영')
    expect(panel.textContent).toContain('아카이브')
    expect(input('lastPatchStartedAt').value).toBe('2026-12-03T05:00')
    expect(input('minFame').value).toBe('117,014')

    typeInto(input('lastPatchStartedAt'), '2026-12-10T03:30')
    typeInto(input('minFame'), '0')
    typeInto(input('skillTopCount'), '1000')
    typeInto(input('setTopCount'), '300')
    typeInto(input('skillChainTopCount'), '10')
    typeInto(input('minSample'), '25')
    typeInto(input('nightmareMergedRankingSize'), '80')
    await click(buttonIn(panel, '저장'))
    await waitFor(() => expect(text()).toContain('통계 설정을 저장했습니다.'))
    expect(api.writes()[0]).toMatchObject({
      method: 'PATCH',
      path: '/api/stats-settings',
      body: {
        skillTopCount: 1000,
        setTopCount: 300,
        minFame: 0,
        minSample: 25,
        skillChainTopCount: 10,
        lastPatchStartedAt: '2026-12-09T18:30:00.000Z',
        nightmareMergedRankingSize: 80,
        updatedAt: null
      }
    })
    const requests = api.requests.filter(({ path }) => path === '/api/stats-settings')
    expect(requests.map(({ method }) => method)).toEqual(['GET', 'PATCH', 'GET'])
    typeInto(input('minSample'), '10')
    await click(buttonIn(panel, '저장'))
    await waitFor(() =>
      expect(api.writes()[1]?.body).toMatchObject({
        updatedAt: '2026-12-20T10:00:00.123Z',
        minSample: 10
      })
    )
  })

  it('잘못된 입력은 항목별로 알려 주고 빈 명성 하한을 0으로 저장하지 않는다', async () => {
    const api = new FakeOpsApi()
    await openSettings(api)
    const panel = section('통계 설정')
    for (const [key, value, message] of [
      ['minFame', '', '명성 하한은'],
      ['minSample', '501', '최소 표본 수는'],
      ['skillChainTopCount', '21', '체인 저장 개수는'],
      ['lastPatchStartedAt', '2026-12-20T19:01', '패치 시작 시각은']
    ] as const) {
      const field = input(key)
      const original = field.value
      typeInto(field, value)
      await click(buttonIn(panel, '저장'))
      expect(panel.querySelector('[role="alert"]')?.textContent).toContain(message)
      expect(field.getAttribute('aria-invalid')).toBe('true')
      typeInto(field, original)
    }
    expect(api.writes()).toEqual([])
  })

  it('편집 중 다시 읽어도 이전 버전으로 저장하고 충돌하면 입력값을 유지한 채 최신 설정을 불러올 수 있다', async () => {
    const api = new FakeOpsApi()
    await openSettings(api)
    const panel = section('통계 설정')
    typeInto(input('skillTopCount'), '200')
    api.statsSetting = {
      ...api.statsSetting,
      skillTopCount: 750,
      updatedAt: '2026-12-20T09:00:00.000Z'
    }
    const refresh = container.querySelector<HTMLButtonElement>('button[aria-label="다시 읽기"]')
    if (!refresh) {
      throw new Error('다시 읽기 버튼이 없습니다.')
    }
    await click(refresh)
    await click(buttonIn(panel, '저장'))
    await waitFor(() =>
      expect(panel.querySelector('[role="alert"]')?.textContent).toContain('다른 곳에서')
    )
    expect(input('skillTopCount').value).toBe('200')
    expect(api.writes()[0]?.body).toMatchObject({ updatedAt: null })
    await click(buttonIn(panel, '최신 설정 불러오기'))
    await waitFor(() => expect(input('skillTopCount').value).toBe('750'))
    expect(panel.querySelector('[role="alert"]')).toBeNull()
  })

  it('서버가 입력을 거절하면 입력값을 유지하고 확인할 조건을 안내한다', async () => {
    const api = new FakeOpsApi()
    await openSettings(api, async (input, init) => {
      const request = new Request(input, init)
      if (request.method === 'PATCH') {
        return Response.json({ error: { code: 'INVALID_OPS_REQUEST' } }, { status: 400 })
      }

      return api.fetch(request)
    })
    const panel = section('통계 설정')
    typeInto(input('minSample'), '10')
    await click(buttonIn(panel, '저장'))
    await waitFor(() =>
      expect(panel.querySelector('[role="alert"]')?.textContent).toContain('입력 범위')
    )
    expect(input('minSample').value).toBe('10')
  })
})
