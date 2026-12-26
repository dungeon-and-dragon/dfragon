// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import { RANKING_JOBS } from '#entities/character'
import type { FameRankingFilter } from '#entities/ranking'
import { PageNoteTarget } from '#shared/ui/page-note-target'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import {
  equipmentPatchAfterItems,
  equipmentPatchAfterSets,
  equipmentPatchBeforeItems,
  equipmentPatchBeforeSets,
  fewSampleItemStats,
  fewSampleSetStats
} from './api/equipment-patch.fixture'
import {
  ARCHIVED_ITEM_SNAPSHOT_URL,
  ARCHIVED_SET_SNAPSHOT_URL,
  archivedItemSnapshotHandlers,
  equipmentPatchHandlers
} from './api/equipment-patch.handlers'
import { skillPatchAfterFixture, skillPatchBeforeFixture } from './api/skill-patch.fixture'
import {
  ARCHIVED_SKILL_SNAPSHOT_URL,
  ARCHIVED_VISIBILITY_URL,
  archivedSkillSnapshotHandlers,
  patchSkillVisibilityHandler,
  skillPatchHandler
} from './api/skill-patch.handlers'
import { skillStatsCatalogFixture } from './api/skill-stats.fixture'
import { SkillPatchScreen } from './SkillPatchScreen'

const BEFORE = '2026-12-02'
const AFTER = '2026-12-03'
const BAR_COLOR_CLASS = /bg-chart-\w+/
const TEXT_CLASS = /text-[\w-]+/g

let container: HTMLDivElement
let note: HTMLDivElement
let root: Root
let requests: URL[]

function recordRequest({ request }: { request: Request }): void {
  requests.push(new URL(request.url))
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  note = document.createElement('div')
  document.body.append(container, note)
  root = createRoot(container)
  requests = []
  server.events.on('request:start', recordRequest)
  server.use(
    ...skillWindowHandlers([skillStatsCatalogFixture]),
    patchSkillVisibilityHandler({ hidden: [], shown: [] })
  )
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  note.remove()
  server.events.removeListener('request:start', recordRequest)
  vi.unstubAllGlobals()
})

const SWORDMAN = RANKING_JOBS.find((job) => job.name === '귀검사(남)')!
const WEAPON_MASTER = SWORDMAN.grows.find((grow) => grow.name === '웨펀마스터')!
const WEAPON_MASTER_FILTER: FameRankingFilter = {
  jobId: SWORDMAN.jobId,
  jobGrowId: WEAPON_MASTER.jobGrowId
}

async function render(
  filter: FameRankingFilter,
  onFilterChange: (filter: FameRankingFilter) => void = vi.fn()
): Promise<void> {
  await act(async () =>
    root.render(
      <TestQueryClient>
        <TestRouter>
          <PageNoteTarget value={note}>
            <SkillPatchScreen filter={filter} onFilterChange={onFilterChange} />
          </PageNoteTarget>
        </TestRouter>
      </TestQueryClient>
    )
  )
}

async function renderLoaded(filter: FameRankingFilter = WEAPON_MASTER_FILTER): Promise<void> {
  await render(filter)
  await vi.waitFor(() => expect(container.querySelector('[aria-busy="true"]')).toBeNull())
}

function pathsOf(path: RegExp): string[] {
  return requests
    .filter((url) => path.test(url.pathname))
    .map(({ pathname, search }) => pathname + search)
    .toSorted()
}

function skillPaths(): string[] {
  return pathsOf(ARCHIVED_SKILL_SNAPSHOT_URL)
}

function tableRows(): string[][] {
  return [...container.querySelectorAll('section[aria-label="스킬 채택률"] tbody tr')].map((row) =>
    [...row.children].map((cell) => cell.textContent)
  )
}

function rowOf(name: string): HTMLTableRowElement {
  const rows = [...container.querySelectorAll('section[aria-label="스킬 채택률"] tbody tr')]

  return rows.find((row) =>
    row.querySelector('th')?.textContent?.endsWith(name)
  ) as HTMLTableRowElement
}

function upgradeRows(heading: string): string[] {
  return [...container.querySelectorAll(`section[aria-label="${heading}"] li`)].map(
    (row) => row.textContent
  )
}

async function hover(trigger: Element | null | undefined): Promise<Element> {
  await act(async () => {
    trigger?.dispatchEvent(new MouseEvent('mouseenter'))
  })

  return vi.waitFor(() => {
    const popup = document.querySelector('[data-base-ui-portal] > [data-open]')

    if (popup === null) {
      throw new Error('Tooltip이 열리지 않았다')
    }

    return popup
  })
}

function skillIcon(section: string, name: string): Element | null | undefined {
  return container.querySelector(
    `section[aria-label="${section}"] [role="img"][aria-label="${name}"]`
  )?.parentElement
}

function stateText(): string | null | undefined {
  return container.querySelector('p.state')?.textContent
}

it('고른 전직으로 두 날짜의 통계를 받아 공격 스킬마다 습득 레벨, 패치 전, 패치 후, 증감을 처음에 스킬 레벨 내림차순으로 보인다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await renderLoaded()

  const job = `/closed/${SWORDMAN.jobId}/${WEAPON_MASTER.jobGrowId}.all`
  expect(skillPaths()).toEqual(
    [`${job}.${BEFORE}.skills.v1.json`, `${job}.${AFTER}.skills.v1.json`].toSorted()
  )

  expect(pathsOf(ARCHIVED_VISIBILITY_URL)).toEqual([
    `/closed/${SWORDMAN.jobId}/${WEAPON_MASTER.jobGrowId}.visibility.v1.json`
  ])
  expect(requests.some(({ pathname }) => pathname.startsWith('/api/stats/'))).toBe(false)

  const levelHeader = [
    ...container.querySelectorAll('section[aria-label="스킬 채택률"] thead th')
  ].find((header) => header.textContent === '스킬 레벨')

  expect(levelHeader?.getAttribute('aria-sort')).toBe('descending')
  expect(tableRows().slice(0, 4)).toEqual([
    ['35환영검무', '', '0.0%', '25.0%', '+25.0%p'],
    ['35맹룡단공참', '', '75.0%', '0.0%', '-75.0%p'],
    ['25발도', '', '75.0%', '75.0%', '0.0%p'],
    ['25차지 크래시', '', '75.0%', '75.0%', '0.0%p']
  ])
  expect(tableRows().map(([name]) => name)).toEqual([
    '35환영검무',
    '35맹룡단공참',
    '25발도',
    '25차지 크래시',
    '15류심 충',
    '15류심 쾌',
    '15류심 승'
  ])

  const formulaLines = [
    ...container.querySelectorAll('section[aria-label="스킬 채택률"] .section-title span span')
  ].map(({ textContent }) => textContent)

  expect(formulaLines).toEqual([
    '기준 레벨 = 최대 스킬 레벨 / 2 (올림)',
    '채택률 = "기준 레벨" 이상 찍은 캐릭터 / 표본 캐릭터'
  ])

  const baseLevels = container.querySelectorAll(
    'section[aria-label="스킬 채택률"] .section-title strong'
  )

  expect([...baseLevels].map(({ textContent }) => textContent)).toEqual(['기준 레벨', '기준 레벨'])

  const names = tableRows().map(([name]) => name)
  expect(
    ['스킬 체인', '크리티컬 히트', '백스텝 강화', '도약', '류심'].filter((hiddenName) =>
      names.some((name) => name?.endsWith(hiddenName))
    )
  ).toEqual([])
})

it('운영 화면에서 숨긴 공격 스킬은 빼고, 보이게 한 스킬은 기본 숨김이어도 표에 넣는다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture }),
    patchSkillVisibilityHandler({ hidden: ['환영검무'], shown: ['도약'] })
  )
  await renderLoaded()

  const names = tableRows().map(([name]) => name)

  expect(names.some((name) => name?.endsWith('환영검무'))).toBe(false)
  expect(names.some((name) => name?.endsWith('도약'))).toBe(true)
})

it('스킬 레벨, 패치 전, 패치 후, 증감 헤더에 정렬 버튼을 두고, 패치 후 헤더를 누를 때마다 내림차순, 오름차순, 기본 순서로 바꾼다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await renderLoaded()

  const headers = [...container.querySelectorAll('section[aria-label="스킬 채택률"] thead th')]
  const sortButton = (label: string) =>
    headers.find((header) => header.textContent === label)?.querySelector('button')
  const afterHeader = headers.find((header) => header.textContent === '패치 후')
  const afterValues = () => tableRows().map(([, , , after]) => Number.parseFloat(after ?? ''))

  expect(['스킬 레벨', '패치 전', '패치 후', '증감'].filter((label) => !sortButton(label))).toEqual(
    []
  )

  await act(async () => sortButton('패치 후')?.click())
  expect(afterHeader?.getAttribute('aria-sort')).toBe('descending')
  expect(afterValues()).toEqual(afterValues().toSorted((left, right) => right - left))

  await act(async () => sortButton('패치 후')?.click())
  expect(afterHeader?.getAttribute('aria-sort')).toBe('ascending')
  expect(afterValues()).toEqual(afterValues().toSorted((left, right) => left - right))

  await act(async () => sortButton('패치 후')?.click())
  expect(afterHeader?.hasAttribute('aria-sort')).toBe(false)
  expect(tableRows().map(([name]) => name)).toEqual([
    '35환영검무',
    '25발도',
    '25차지 크래시',
    '15류심 충',
    '15류심 쾌',
    '15류심 승',
    '35맹룡단공참'
  ])
})

it('패치 전 헤더는 패치 전 채택률을, 증감 헤더는 부호를 포함한 채택률 차이를 정렬한다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await renderLoaded()

  const headers = [...container.querySelectorAll('section[aria-label="스킬 채택률"] thead th')]
  const beforeButton = headers
    .find((header) => header.textContent === '패치 전')
    ?.querySelector('button')

  const changeButton = headers
    .find((header) => header.textContent === '증감')
    ?.querySelector('button')

  await act(async () => beforeButton?.click())
  expect(tableRows().map((row) => row[2])).toEqual([
    '100.0%',
    '100.0%',
    '75.0%',
    '75.0%',
    '75.0%',
    '62.5%',
    '0.0%'
  ])

  await act(async () => changeButton?.click())
  await act(async () => changeButton?.click())
  expect(tableRows().map((row) => row[4])).toEqual([
    '-75.0%p',
    '0.0%p',
    '0.0%p',
    '0.0%p',
    '0.0%p',
    '0.0%p',
    '+25.0%p'
  ])
})

it('모바일에서는 스킬 채택률 표의 막대 열만 숨긴다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await renderLoaded()

  const rows = container.querySelectorAll('section[aria-label="스킬 채택률"] tr')
  const mobileHidden = [...rows].map((row) =>
    [...row.children].map((cell) => cell.classList.contains('max-sm:hidden'))
  )

  expect(mobileHidden).toHaveLength(8)
  expect(new Set(mobileHidden.map((cells) => cells.join()))).toEqual(
    new Set([[false, true, false, false, false].join()])
  )
})

it('모바일에서는 스킬 채택률 표의 열 폭을 고정하고 스킬 이름을 숨기지 않고 말줄임한다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await renderLoaded()

  const table = container.querySelector('section[aria-label="스킬 채택률"] table')
  const names = [...container.querySelectorAll('section[aria-label="스킬 채택률"] tbody th .grow')]

  expect(table?.classList.contains('max-sm:table-fixed')).toBe(true)
  expect(names).toHaveLength(7)
  expect(names.every((name) => name.classList.contains('truncate'))).toBe(true)
  expect(names.some((name) => name.classList.contains('max-sm:hidden'))).toBe(false)
})

it('아이콘이 없는 스킬은 모바일에서 이름을 줄바꿈하고 습득 레벨 정렬 방향과 관계없이 맨 뒤에 둔다', async () => {
  const [advancement] = skillStatsCatalogFixture.job.advancements
  const slots = advancement!.slots.filter(({ skillId }) => skillId !== 15)
  const withoutChungIcon = {
    ...skillStatsCatalogFixture,
    job: {
      ...skillStatsCatalogFixture.job,
      advancements: [{ ...advancement!, slots }]
    }
  }
  server.use(
    ...skillWindowHandlers([withoutChungIcon]),
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await renderLoaded()

  const names = [...container.querySelectorAll('section[aria-label="스킬 채택률"] tbody th .grow')]
  const wrapped = names
    .filter((name) => name.classList.contains('max-sm:whitespace-normal'))
    .map((name) => name.textContent)

  expect(names).toHaveLength(7)
  expect(wrapped).toEqual(['류심 충'])
  expect(tableRows().at(-1)?.[0]).toBe('류심 충')

  const levelHeader = [
    ...container.querySelectorAll('section[aria-label="스킬 채택률"] thead th')
  ].find((header) => header.textContent === '스킬 레벨')

  const levelButton = levelHeader?.querySelector('button')

  await act(async () => levelButton?.click())

  expect(levelHeader?.getAttribute('aria-sort')).toBe('ascending')
  expect(tableRows().map(([name]) => name)).toEqual([
    '15류심 쾌',
    '15류심 승',
    '25발도',
    '25차지 크래시',
    '35환영검무',
    '35맹룡단공참',
    '류심 충'
  ])
})

it('스킬 아이콘에 마우스를 올리면 직업 통계 스킬창과 같은 Tooltip을 패치 후 통계로 보인다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await renderLoaded()

  const tableTooltip = await hover(skillIcon('스킬 채택률', '환영검무'))

  expect(tableTooltip.textContent).toContain('환영검무')
  expect(tableTooltip.textContent).toContain('채택률25.0%')
  expect(tableTooltip.textContent).toContain('표본 400명')
  expect(tableTooltip.querySelector('[data-level-step]')).not.toBeNull()
  expect(tableTooltip.querySelector('[data-current-level]')).toBeNull()
})

it('스킬 개화 상자의 아이콘에도 같은 Tooltip을 보인다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await renderLoaded()

  const tooltip = await hover(skillIcon('스킬 개화', '환영검무'))

  expect(tooltip.textContent).toContain('환영검무')
  expect(tooltip.textContent).toContain('채택률25.0%')
})

it('스킬 채택률 제목 줄 오른쪽에 패치 전 날짜와 패치 후 계산 시각(KST)을 보인다', async () => {
  server.use(
    skillPatchHandler({
      [BEFORE]: { ...skillPatchBeforeFixture, computedAt: '2026-12-02T06:00:00.000Z' },
      [AFTER]: skillPatchAfterFixture
    })
  )
  await renderLoaded()

  const heading = container.querySelector('section[aria-label="스킬 채택률"] .section-title')
  expect(heading?.querySelector('.section-title-actions')?.textContent).toBe('12-02 → 12-03 16:30')
})

it('맨 아래 표본 줄은 패치 전 날짜와 패치 후 계산 시각(KST)마다 캐릭터 수를 보인다', async () => {
  server.use(
    skillPatchHandler({
      [BEFORE]: { ...skillPatchBeforeFixture, sampleSize: 4946 },
      [AFTER]: { ...skillPatchAfterFixture, sampleSize: 1234 }
    })
  )
  await renderLoaded()

  expect(note.textContent).toBe('12-02 캐릭터 4,946, 12-03 16:30 캐릭터 1,234')
})

it('증감과 패치 후 막대는 늘면 1번 색, 줄면 8번 색, 같으면 회색으로 칠한다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await renderLoaded()

  const colorsOf = (name: string) => {
    const row = rowOf(name)
    const bars = [...row.querySelectorAll('[data-chart-mark] > span')].map(
      (bar) => bar.className.match(BAR_COLOR_CLASS)?.[0]
    )
    const change = row.children[4]!.className.match(TEXT_CLASS)?.at(-1)

    return [bars, change]
  }

  expect(colorsOf('환영검무')).toEqual([['bg-chart-base', 'bg-chart-1'], 'text-chart-label-1'])
  expect(colorsOf('맹룡단공참')).toEqual([['bg-chart-base', 'bg-chart-8'], 'text-chart-label-8'])
  expect(colorsOf('차지 크래시')).toEqual([['bg-chart-base', 'bg-chart-base'], 'text-fg-muted'])
})

it('스킬 개화, 스킬 강화 상자는 스킬마다 습득 레벨을, 두 갈래마다 갈래 이름과 패치 전, 패치 후, 증감을 보인다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await renderLoaded()

  const headingOf = (heading: string) =>
    container.querySelector(`section[aria-label="${heading}"] .section-title`)?.textContent

  expect(headingOf('스킬 개화')).toBe('스킬 개화패치 전패치 후증감')
  expect(upgradeRows('스킬 개화')).toEqual([
    '25발도명가의 손놀림55.6%50.0%-5.6%p속전속결27.8%50.0%+22.2%p',
    '35맹룡단공참맹룡선풍참46.7%0.0%-46.7%p파죽지세43.3%0.0%-43.3%p',
    '35환영검무그림자 유희0.0%60.0%+60.0%p무형검무0.0%40.0%+40.0%p'
  ])
  expect(headingOf('스킬 강화')).toBe('스킬 강화패치 전패치 후증감')
  expect(upgradeRows('스킬 강화')).toEqual([
    '25차지 크래시데미지 증가33.3%33.3%0.0%p쿨타임 감소53.3%53.3%0.0%p',
    '35맹룡단공참데미지 증가46.7%0.0%-46.7%p쿨타임 감소43.3%0.0%-43.3%p'
  ])
})

it('스킬 개화, 스킬 강화 상자의 증감은 늘면 1번 색, 줄면 8번 색, 같으면 회색으로 칠한다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await renderLoaded()

  const changeColorsOf = (heading: string, name: string) => {
    const rows = [...container.querySelectorAll(`section[aria-label="${heading}"] li`)]
    const row = rows.find((item) => item.querySelector(`[aria-label="${name}"]`) !== null)
    const changes = [...(row?.lastElementChild?.querySelectorAll('.num:last-child') ?? [])]

    return changes.map((change) => change.className.match(TEXT_CLASS)?.at(-1))
  }

  expect(changeColorsOf('스킬 개화', '발도')).toEqual(['text-chart-label-8', 'text-chart-label-1'])
  expect(changeColorsOf('스킬 강화', '차지 크래시')).toEqual(['text-fg-muted', 'text-fg-muted'])
})

it('남성 크루세이더는 고른 역할을 함께 보내 그 역할의 두 날짜 통계를 받는다', async () => {
  const crusader = RANKING_JOBS.find((job) => job.grows.some((grow) => grow.role === 'buffer'))!
  const buffer = crusader.grows.find((grow) => grow.role === 'buffer')!
  server.use(skillPatchHandler({}))
  await render({ jobId: crusader.jobId, jobGrowId: buffer.jobGrowId, role: 'buffer' })

  const job = `/closed/${crusader.jobId}/${buffer.jobGrowId}.buffer`
  await vi.waitFor(() =>
    expect(skillPaths()).toEqual(
      [`${job}.${BEFORE}.skills.v1.json`, `${job}.${AFTER}.skills.v1.json`].toSorted()
    )
  )
})

it('전직 칩을 누르면 그 전직으로 필터를 바꾼다', async () => {
  const onFilterChange = vi.fn()
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await render(WEAPON_MASTER_FILTER, onFilterChange)

  const soulBringer = SWORDMAN.grows.find((grow) => grow.name === '소울브링어')!
  const soulBringerChip = [...container.querySelectorAll('button[aria-pressed]')].find(
    (button) => button.textContent === '소울브링어'
  ) as HTMLButtonElement
  await act(async () => soulBringerChip.click())

  expect(onFilterChange).toHaveBeenCalledWith({
    jobId: SWORDMAN.jobId,
    jobGrowId: soulBringer.jobGrowId
  })
})

it('패치 후 날짜의 저장분이 없으면 표 대신 패치 후 통계가 아직 없다고 보인다', async () => {
  server.use(skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture }))
  await renderLoaded()

  expect(stateText()).toBe('패치 후 통계가 아직 없습니다.')
  expect(container.querySelector('table')).toBeNull()
})

it('한쪽 날짜의 표본이 20명 미만이면 수치를 숨긴다', async () => {
  server.use(
    skillPatchHandler({
      [BEFORE]: skillPatchBeforeFixture,
      [AFTER]: { ...skillPatchAfterFixture, sampleSize: 19 }
    })
  )
  await renderLoaded()

  expect(stateText()).toBe('표본이 20명 미만입니다.')
  expect(container.querySelector('table')).toBeNull()
})

it('통계를 받지 못하면 필터 아래에 받지 못했다고만 보인다', async () => {
  server.use(archivedSkillSnapshotHandlers.failure)
  await renderLoaded()

  expect(container.querySelector('[role="alert"]')?.textContent).toBe(
    '스킬 통계를 받지 못했습니다.'
  )
  expect(container.querySelector('section[aria-label="스킬 채택률"]')).toBeNull()
})

it('받는 동안 표와 스킬 개화 상자 자리에 skeleton을 둔다', async () => {
  server.use(archivedSkillSnapshotHandlers.loading)
  await render(WEAPON_MASTER_FILTER)

  const busy = container.querySelector('[aria-busy="true"]')
  expect([...(busy?.querySelectorAll('h2') ?? [])].map((heading) => heading.textContent)).toEqual([
    '스킬 채택률',
    '스킬 개화'
  ])
  expect(busy?.querySelectorAll('.skeleton')).toHaveLength(2)
})

const EQUIPMENT_SNAPSHOTS = equipmentPatchHandlers(
  { [BEFORE]: equipmentPatchBeforeItems, [AFTER]: equipmentPatchAfterItems },
  { [BEFORE]: equipmentPatchBeforeSets, [AFTER]: equipmentPatchAfterSets }
)

async function chooseView(name: string): Promise<void> {
  const chip = [...container.querySelectorAll('[aria-label="보기"] button')].find(
    (button) => button.textContent === name
  ) as HTMLButtonElement

  await act(async () => chip.click())
}

async function renderEquipment(filter: FameRankingFilter = WEAPON_MASTER_FILTER): Promise<void> {
  await render(filter)
  await chooseView('장비')
  await vi.waitFor(() => expect(container.querySelector('[aria-busy="true"]')).toBeNull())
}

function equipmentRows(heading: string): string[][] {
  return [...container.querySelectorAll(`section[aria-label="${heading}"] tbody tr`)].map((row) =>
    [...row.children].map((cell) => cell.textContent)
  )
}

function listRows(heading: string): string[] {
  return [...container.querySelectorAll(`section[aria-label="${heading}"] li`)].map(
    (row) => row.textContent
  )
}

it('처음에는 스킬 보기이고 장비 통계를 받지 않는다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture }),
    ...EQUIPMENT_SNAPSHOTS
  )
  await renderLoaded()

  const pressed = container.querySelector('[aria-label="보기"] button[aria-pressed="true"]')
  expect(pressed?.textContent).toBe('스킬')
  expect(pathsOf(ARCHIVED_ITEM_SNAPSHOT_URL)).toEqual([])
  expect(pathsOf(ARCHIVED_SET_SNAPSHOT_URL)).toEqual([])
})

it('장비 보기를 고르면 고른 전직의 두 날짜 아이템, 세트 통계를 표본 기준 없이 받는다', async () => {
  const crusader = RANKING_JOBS.find((job) => job.grows.some((grow) => grow.role === 'buffer'))!
  const buffer = crusader.grows.find((grow) => grow.role === 'buffer')!
  server.use(skillPatchHandler({}), ...EQUIPMENT_SNAPSHOTS)
  await render({ jobId: crusader.jobId, jobGrowId: buffer.jobGrowId, role: 'buffer' })
  await chooseView('장비')

  const job = `/closed/${crusader.jobId}/${buffer.jobGrowId}.buffer`
  const dates = [BEFORE, AFTER].toSorted()
  await vi.waitFor(() => {
    expect(pathsOf(ARCHIVED_ITEM_SNAPSHOT_URL)).toEqual(
      dates.map((date) => `${job}.${date}.items.v1.json`)
    )
    expect(pathsOf(ARCHIVED_SET_SNAPSHOT_URL)).toEqual(
      dates.map((date) => `${job}.${date}.sets.v1.json`)
    )
  })
})

it('장비 보기는 장비 세트, 서약, 무기 표와 플래티넘 레벨, 묵언의 진의를 보인다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture }),
    ...EQUIPMENT_SNAPSHOTS
  )
  await renderEquipment()

  expect(
    [...container.querySelectorAll('section[aria-label] h2')].map((h) => h.textContent)
  ).toEqual(['장비 세트', '서약', '무기', '플래티넘 레벨', '묵언의 진의'])
  expect(equipmentRows('장비 세트').slice(0, 2)).toEqual([
    ['용투장', '', '23.8%', '28.6%', '+4.8%p'],
    ['황금향', '', '22.3%', '19.5%', '-2.8%p']
  ])
  expect(equipmentRows('서약')[0]).toEqual(['용투장', '', '24.0%', '29.0%', '+5.0%p'])
  expect(equipmentRows('무기').map(([name]) => name)).toEqual([
    '구속하는 공작의 차원도',
    '멸룡검 발뭉',
    '요도 : 날뛰는 흑혈',
    '역작 금인필살도'
  ])
  expect(listRows('플래티넘 레벨').slice(0, 2)).toEqual([
    '30Lv30.3%26.8%-3.5%p',
    '75Lv31.1%35.6%+4.5%p'
  ])
  expect(listRows('묵언의 진의')).toContain(
    '첫 번째 진의최종 데미지70.2%66.1%-4.1%p쿨타임 감소29.8%33.6%+3.8%p'
  )
  expect(listRows('묵언의 진의').join()).not.toContain('서약 포인트')
})

it('모바일에서는 장비 표의 막대 열을 숨기고 열 폭을 고정해 무기 이름을 말줄임한다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture }),
    ...EQUIPMENT_SNAPSHOTS
  )
  await renderEquipment()

  for (const heading of ['장비 세트', '서약', '무기']) {
    const rows = container.querySelectorAll(`section[aria-label="${heading}"] tr`)
    const barOnlyHidden = [false, true, false, false, false].join()
    const mobileHidden = [...rows].map((row) =>
      [...row.children].map((cell) => cell.classList.contains('max-sm:hidden')).join()
    )

    expect(new Set(mobileHidden)).toEqual(new Set([barOnlyHidden]))
    expect(rows[0]?.closest('table')?.classList.contains('max-sm:table-fixed')).toBe(true)
  }

  const weaponNames = [
    ...container.querySelectorAll('section[aria-label="무기"] tbody th span:not(:has(span))')
  ]

  expect(weaponNames.map((name) => name.textContent)).toEqual([
    '구속하는 공작의 차원도',
    '멸룡검 발뭉',
    '요도 : 날뛰는 흑혈',
    '역작 금인필살도'
  ])
  expect(weaponNames.every((name) => name.classList.contains('truncate'))).toBe(true)
  expect(weaponNames.some((name) => name.classList.contains('max-sm:whitespace-normal'))).toBe(
    false
  )
})

it('장비 보기의 표본 줄은 패치 전 날짜와 패치 후 세트 통계의 계산 시각(KST)마다 캐릭터 수를 보인다', async () => {
  const laterItems = { ...equipmentPatchAfterItems, computedAt: '2026-12-03T08:30:00.000Z' }
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture }),
    ...equipmentPatchHandlers(
      { [BEFORE]: equipmentPatchBeforeItems, [AFTER]: laterItems },
      { [BEFORE]: equipmentPatchBeforeSets, [AFTER]: equipmentPatchAfterSets }
    )
  )
  await renderEquipment()

  expect(note.textContent).toBe('12-02 캐릭터 4,000, 12-03 16:30 캐릭터 3,200')
})

it('장비 표의 패치 후 막대는 그 표에서 가장 큰 값을 끝으로 두고 증감 색으로 칠한다', async () => {
  server.use(skillPatchHandler({}), ...EQUIPMENT_SNAPSHOTS)
  await renderEquipment()

  const row = [...container.querySelectorAll('section[aria-label="장비 세트"] tbody tr')].find(
    (candidate) => candidate.querySelector('th')?.textContent === '용투장'
  )!

  const bars = [...row.querySelectorAll<HTMLElement>('[data-chart-mark]')]
  const [beforeWidth, afterWidth] = bars.map((bar) => bar.style.getPropertyValue('--bar-width'))

  expect(Number.parseFloat(beforeWidth!)).toBeCloseTo(83.2, 1)
  expect(afterWidth).toBe('100%')
  expect(bars.map((bar) => bar.firstElementChild?.className.match(BAR_COLOR_CLASS)?.[0])).toEqual([
    'bg-chart-base',
    'bg-chart-1'
  ])
})

it('장비 통계를 받지 못하면 필터 아래에 받지 못했다고만 보인다', async () => {
  server.use(archivedItemSnapshotHandlers.failure, skillPatchHandler({}), ...EQUIPMENT_SNAPSHOTS)
  await renderEquipment()

  expect(container.querySelector('[role="alert"]')?.textContent).toBe(
    '장비 통계를 받지 못했습니다.'
  )
  expect(container.querySelector('table')).toBeNull()
})

it('장비 보기에서 한쪽 날짜의 표본이 20명 미만이면 수치를 숨긴다', async () => {
  server.use(
    skillPatchHandler({}),
    ...equipmentPatchHandlers(
      { [BEFORE]: equipmentPatchBeforeItems, [AFTER]: fewSampleItemStats },
      { [BEFORE]: equipmentPatchBeforeSets, [AFTER]: fewSampleSetStats }
    )
  )
  await renderEquipment()

  expect(stateText()).toBe('표본이 20명 미만입니다.')
  expect(container.querySelector('table')).toBeNull()
})

it('장비 보기에서 패치 후 날짜의 저장분이 없으면 패치 후 통계가 아직 없다고 보인다', async () => {
  server.use(
    skillPatchHandler({}),
    ...equipmentPatchHandlers(
      { [BEFORE]: equipmentPatchBeforeItems },
      { [BEFORE]: equipmentPatchBeforeSets }
    )
  )
  await renderEquipment()

  expect(stateText()).toBe('패치 후 통계가 아직 없습니다.')
})

it('장비 통계를 받는 동안 장비 세트 표와 플래티넘 레벨 자리에 skeleton을 둔다', async () => {
  server.use(archivedItemSnapshotHandlers.loading, skillPatchHandler({}), ...EQUIPMENT_SNAPSHOTS)
  await render(WEAPON_MASTER_FILTER)
  await chooseView('장비')

  const busy = container.querySelector('[aria-busy="true"]')
  expect([...(busy?.querySelectorAll('h2') ?? [])].map((heading) => heading.textContent)).toEqual([
    '장비 세트',
    '플래티넘 레벨'
  ])
})

async function setSearchInput(value: string): Promise<void> {
  const input = container.querySelector<HTMLInputElement>('input[aria-label="스킬 검색"]')!
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  await act(async () => {
    setter?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function chooseLevelOption(label: string): Promise<void> {
  const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="습득 레벨"]')!
  await act(async () => trigger.click())
  const option = await vi.waitFor(() => {
    const match = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (item) => item.textContent?.trim() === label
    )
    expect(match).toBeDefined()

    return match!
  })
  await act(async () => option.click())
}

it('스킬 검색과 습득 레벨 필터는 채택률, 증감과 표본 분모를 바꾸지 않고 한 조건만 지워도 나머지를 유지한다', async () => {
  const [advancement] = skillStatsCatalogFixture.job.advancements
  const slots = advancement!.slots.filter(({ skillId }) => skillId !== 15)
  const withoutChungIcon = {
    ...skillStatsCatalogFixture,
    job: {
      ...skillStatsCatalogFixture.job,
      advancements: [{ ...advancement!, slots }]
    }
  }
  server.use(
    ...skillWindowHandlers([withoutChungIcon]),
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await renderLoaded()

  const requestCountBeforeFilter = requests.length
  const initialNote = note.textContent

  await chooseLevelOption('35Lv')
  expect(tableRows()).toEqual([
    ['35환영검무', '', '0.0%', '25.0%', '+25.0%p'],
    ['35맹룡단공참', '', '75.0%', '0.0%', '-75.0%p']
  ])
  expect(note.textContent).toBe(initialNote)

  await setSearchInput('환영')
  expect(tableRows()).toEqual([['35환영검무', '', '0.0%', '25.0%', '+25.0%p']])
  expect(container.textContent).toContain('1 / 7')

  await chooseLevelOption('전체 레벨')
  expect(tableRows().map(([name]) => name)).toEqual(['35환영검무'])

  await setSearchInput('')
  await chooseLevelOption('정보 없음')
  expect(tableRows().map(([name]) => name)).toEqual(['류심 충'])

  await setSearchInput('없는스킬')
  expect(container.textContent).toContain('조건에 맞는 스킬이 없습니다.')
  expect(container.querySelector('[role="alert"]')).toBeNull()
  expect(note.textContent).toBe(initialNote)

  const headers = [...container.querySelectorAll('section[aria-label="스킬 채택률"] thead th')]
  const afterButton = headers
    .find((header) => header.textContent === '패치 후')
    ?.querySelector('button')
  await act(async () => afterButton?.click())

  const resetButton = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    (button) => button.textContent?.trim() === '초기화'
  )!
  await act(async () => resetButton.click())

  expect(container.querySelector<HTMLInputElement>('input[aria-label="스킬 검색"]')?.value).toBe('')
  expect(tableRows()).toHaveLength(7)
  expect(
    headers.find((header) => header.textContent === '스킬 레벨')?.getAttribute('aria-sort')
  ).toBe('descending')
  expect(requests.length).toBe(requestCountBeforeFilter)
})

it('전직을 바꾸면 스킬 검색과 습득 레벨 필터를 초기화한다', async () => {
  const [weaponMaster] = skillStatsCatalogFixture.job.advancements
  const dualCatalog = {
    ...skillStatsCatalogFixture,
    job: {
      ...skillStatsCatalogFixture.job,
      advancements: [
        weaponMaster!,
        {
          ...weaponMaster!,
          growtype: 2,
          name: '소울브링어',
          awakeningNames: ['소울테이커', '다크로드', '眞 소울브링어']
        }
      ]
    }
  }
  server.use(
    ...skillWindowHandlers([dualCatalog]),
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await renderLoaded(WEAPON_MASTER_FILTER)
  await chooseLevelOption('35Lv')
  await setSearchInput('환영')
  expect(tableRows()).toHaveLength(1)

  const soulBringer = SWORDMAN.grows.find((grow) => grow.name === '소울브링어')!
  await renderLoaded({ jobId: SWORDMAN.jobId, jobGrowId: soulBringer.jobGrowId })
  expect(container.querySelector<HTMLInputElement>('input[aria-label="스킬 검색"]')?.value).toBe('')
  expect(
    container
      .querySelector<HTMLButtonElement>('button[aria-label="습득 레벨"]')
      ?.textContent?.trim()
  ).toBe('전체 레벨')
  expect(tableRows().length).toBeGreaterThan(1)
})
