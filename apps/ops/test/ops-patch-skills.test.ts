import assert from 'node:assert/strict'
import test from 'node:test'
import type { JobSkillAdoption, SkillAdoptionDateQuery, SkillLevelCount } from '@dfragon/database'
import type { PatchSkillRepository } from '../src/application/patch-skills/repository.js'
import { createOpsHttpApp } from '../src/runtime/ops-app.js'

const unused = async () => assert.fail('패치 스킬 경로 테스트는 다른 저장소를 다루면 안 된다')
const unusedStore = new Proxy(
  {},
  {
    get: () => unused
  }
)

// 귀검사(남) 웨펀마스터다. 가드, 갈증은 귀검사(남)의 기본 숨김 스킬이다.
const SLAYER = {
  jobId: '41f1cdc2ff58bb5fdc287be0db2a8df3',
  jobGrowId: '37495b941da3b1661bc900e68ef3b2c6'
}
const SOUL_BRINGER = { ...SLAYER, jobGrowId: '618326026de1a1f1cfba5dbd0b8396e7' }
const MALE_CRUSADER = {
  jobId: 'f6a4ad30555b99b499c07835f87ce522',
  jobGrowId: '37495b941da3b1661bc900e68ef3b2c6'
}
const BEFORE = '2026-12-02'
const AFTER = '2026-12-03'

function adoption(sampleSize: number, skills: [string, SkillLevelCount[]][]): JobSkillAdoption {
  return {
    minFame: 100_000,
    sampleSize,
    skills: skills.map(([name, levels]) => ({
      name,
      learned: levels.reduce((sum, [, count]) => sum + count, 0),
      levels
    })),
    evolutions: [],
    enhancements: [],
    chainSampleSize: 0,
    chains: []
  }
}

function adoptionKey({ snapshotDate, jobId, jobGrowId, role }: SkillAdoptionDateQuery): string {
  return [snapshotDate, jobId, jobGrowId, role ?? 'all'].join('|')
}

function visibilityKey(jobId: string, jobGrowId: string, skillName: string): string {
  return [jobId, jobGrowId, skillName].join('|')
}

// 날짜 snapshot, 노출 설정과 차트 끝 레벨 행을 키로만 찾는 메모리 fake다. 실제 조회 SQL은 DB 함수 테스트가 맡는다.
function memoryStore() {
  const adoptions = new Map<string, JobSkillAdoption>()
  const visibility = new Map<string, boolean>()
  const levelCaps = new Map<string, number>()
  const adoptionQueries: SkillAdoptionDateQuery[] = []
  const store: PatchSkillRepository = {
    readAdoption: async (query) => {
      adoptionQueries.push(query)

      const saved = adoptions.get(adoptionKey(query))

      if (saved === undefined) {
        return null
      }

      return saved
    },
    readVisibility: async ({ jobId, jobGrowId }) => {
      const prefix = visibilityKey(jobId, jobGrowId, '')
      const rows = [...visibility].filter(([key]) => key.startsWith(prefix))
      const namesOf = (shown: boolean) =>
        rows.filter(([, value]) => value === shown).map(([key]) => key.slice(prefix.length))

      return { hidden: namesOf(false), shown: namesOf(true) }
    },
    setVisibility: async ({ jobId, jobGrowId, skillName, shown }) => {
      visibility.set(visibilityKey(jobId, jobGrowId, skillName), shown)
    },
    resetVisibility: async ({ jobId, jobGrowId, skillName }) => {
      visibility.delete(visibilityKey(jobId, jobGrowId, skillName))
    },
    readLevelCaps: async ({ jobId, jobGrowId }) => {
      const prefix = visibilityKey(jobId, jobGrowId, '')

      return [...levelCaps]
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, maxLevel]) => ({ skillName: key.slice(prefix.length), maxLevel }))
    },
    setLevelCap: async ({ jobId, jobGrowId, skillName, maxLevel }) => {
      levelCaps.set(visibilityKey(jobId, jobGrowId, skillName), maxLevel)
    },
    resetLevelCap: async ({ jobId, jobGrowId, skillName }) => {
      levelCaps.delete(visibilityKey(jobId, jobGrowId, skillName))
    }
  }

  function saveAdoption(query: SkillAdoptionDateQuery, saved: JobSkillAdoption): void {
    adoptions.set(adoptionKey(query), saved)
  }

  return { store, saveAdoption, visibility, levelCaps, adoptionQueries }
}

async function startOpsApp(t: test.TestContext, patchSkills: PatchSkillRepository) {
  const app = await createOpsHttpApp({
    jobs: unusedStore as never,
    readQueueCounts: unused,
    collection: unusedStore as never,
    searchFilters: { read: unused, change: unused },
    professionRecipes: { read: unused, save: unused },
    contentClearSettings: unusedStore as never,
    labItems: unusedStore as never,
    labCurrencies: unusedStore as never,
    labItemDetails: unusedStore as never,
    labCandidates: unusedStore as never,
    auctionOrbs: {
      read: () => assert.fail('경매 보주 목록을 읽으면 안 된다'),
      save: () => assert.fail('경매 보주를 저장하면 안 된다')
    },
    patchSkills,
    writeAccessLog: () => undefined
  })

  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()

  return (path: string, init: RequestInit = {}) => fetch(`${origin}/api/patch-skills${path}`, init)
}

function listPath(query: Record<string, string>): string {
  return `?${new URLSearchParams(query)}`
}

function uncapped(highestLevel: number) {
  return { highestLevel, levelCap: null }
}

const put = (body: unknown): RequestInit => ({
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body)
})

test('패치 스킬 목록은 두 날짜의 채택률과 증감 큰 순서, 기본 노출과 고른 노출을 주고 스킬 체인은 넣지 않는다', async (t) => {
  const { store, saveAdoption, visibility } = memoryStore()
  const request = await startOpsApp(t, store)

  saveAdoption(
    { ...SLAYER, snapshotDate: BEFORE },
    adoption(3, [
      ['합성 공격 A', [[10, 1]]],
      ['합성 공격 B', [[5, 3]]],
      ['합성 공격 D', [[1, 1]]],
      ['가드', [[1, 3]]],
      ['갈증', [[1, 3]]]
    ])
  )
  saveAdoption(
    { ...SLAYER, snapshotDate: AFTER },
    adoption(4, [
      [
        '합성 공격 A',
        [
          [2, 1],
          [10, 2]
        ]
      ],
      ['합성 공격 B', [[5, 2]]],
      ['합성 공격 C', [[1, 1]]],
      ['가드', [[1, 4]]],
      ['갈증', [[1, 4]]],
      ['스킬 체인', [[1, 4]]]
    ])
  )
  visibility.set(visibilityKey(SLAYER.jobId, SLAYER.jobGrowId, '가드'), true)
  visibility.set(visibilityKey(SLAYER.jobId, SLAYER.jobGrowId, '합성 공격 D'), false)
  visibility.set(visibilityKey(SOUL_BRINGER.jobId, SOUL_BRINGER.jobGrowId, '합성 공격 A'), false)

  const response = await request(listPath(SLAYER))

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    sampleSizes: { before: 3, after: 4 },
    skills: [
      {
        name: '합성 공격 C',
        before: 0,
        after: 25,
        defaultShown: true,
        shown: true,
        ...uncapped(1)
      },
      {
        name: '합성 공격 A',
        before: 33.3,
        after: 50,
        defaultShown: true,
        shown: true,
        ...uncapped(10)
      },
      { name: '가드', before: 100, after: 100, defaultShown: false, shown: true, ...uncapped(1) },
      { name: '갈증', before: 100, after: 100, defaultShown: false, shown: false, ...uncapped(1) },
      {
        name: '합성 공격 D',
        before: 33.3,
        after: 0,
        defaultShown: true,
        shown: false,
        ...uncapped(0)
      },
      {
        name: '합성 공격 B',
        before: 100,
        after: 50,
        defaultShown: true,
        shown: true,
        ...uncapped(5)
      }
    ]
  })
})

test('snapshot이 없거나 표본이 0명인 날짜는 채택률과 표본 수를 0으로 준다', async (t) => {
  const { store, saveAdoption } = memoryStore()
  const request = await startOpsApp(t, store)

  saveAdoption({ ...SLAYER, snapshotDate: AFTER }, adoption(2, [['합성 공격 A', [[1, 1]]]]))
  saveAdoption({ ...SOUL_BRINGER, snapshotDate: BEFORE }, adoption(0, []))

  const missingBefore = await request(listPath(SLAYER))
  const empty = await request(listPath(SOUL_BRINGER))

  assert.deepEqual(await missingBefore.json(), {
    sampleSizes: { before: 0, after: 2 },
    skills: [
      { name: '합성 공격 A', before: 0, after: 50, defaultShown: true, shown: true, ...uncapped(1) }
    ]
  })
  assert.deepEqual(await empty.json(), { sampleSizes: { before: 0, after: 0 }, skills: [] })
})

test('남성 크루세이더는 역할별 snapshot을 읽고, 노출 설정은 역할과 관계없이 같은 전직 설정을 쓴다', async (t) => {
  const { store, saveAdoption, visibility, adoptionQueries } = memoryStore()
  const request = await startOpsApp(t, store)

  for (const snapshotDate of [BEFORE, AFTER]) {
    saveAdoption(
      { ...MALE_CRUSADER, role: 'dealer', snapshotDate },
      adoption(2, [['합성 딜러 스킬', [[1, 2]]]])
    )
    saveAdoption(
      { ...MALE_CRUSADER, role: 'buffer', snapshotDate },
      adoption(2, [['합성 버퍼 스킬', [[1, 1]]]])
    )
  }

  visibility.set(
    visibilityKey(MALE_CRUSADER.jobId, MALE_CRUSADER.jobGrowId, '합성 딜러 스킬'),
    false
  )
  visibility.set(
    visibilityKey(MALE_CRUSADER.jobId, MALE_CRUSADER.jobGrowId, '합성 버퍼 스킬'),
    false
  )

  const dealer = await request(listPath({ ...MALE_CRUSADER, role: 'dealer' }))
  const buffer = await request(listPath({ ...MALE_CRUSADER, role: 'buffer' }))

  assert.deepEqual((await dealer.json()).skills, [
    {
      name: '합성 딜러 스킬',
      before: 100,
      after: 100,
      defaultShown: true,
      shown: false,
      ...uncapped(1)
    }
  ])
  assert.deepEqual((await buffer.json()).skills, [
    {
      name: '합성 버퍼 스킬',
      before: 50,
      after: 50,
      defaultShown: true,
      shown: false,
      ...uncapped(1)
    }
  ])
  assert.deepEqual(
    adoptionQueries.map(({ role }) => role),
    ['dealer', 'dealer', 'buffer', 'buffer']
  )
})

test('노출을 기본과 다르게 고르면 저장하고, 기본과 같게 고르면 저장한 설정을 지운다', async (t) => {
  const { store, saveAdoption, visibility } = memoryStore()
  const request = await startOpsApp(t, store)
  const change = (skillName: string, shown: boolean) =>
    request('/visibility', put({ ...SLAYER, skillName, shown }))
  const shownOf = async () => {
    const { skills } = await (await request(listPath(SLAYER))).json()

    return Object.fromEntries(
      skills.map(({ name, shown }: { name: string; shown: boolean }) => [name, shown])
    )
  }

  saveAdoption(
    { ...SLAYER, snapshotDate: AFTER },
    adoption(1, [
      ['합성 공격 A', [[1, 1]]],
      ['가드', [[1, 1]]]
    ])
  )

  assert.equal((await change('합성 공격 A', false)).status, 204)
  assert.equal((await change('가드', true)).status, 204)
  assert.deepEqual(
    [...visibility],
    [
      [visibilityKey(SLAYER.jobId, SLAYER.jobGrowId, '합성 공격 A'), false],
      [visibilityKey(SLAYER.jobId, SLAYER.jobGrowId, '가드'), true]
    ]
  )
  assert.deepEqual(await shownOf(), { '합성 공격 A': false, 가드: true })

  assert.equal((await change('합성 공격 A', true)).status, 204)
  assert.equal((await change('가드', false)).status, 204)
  assert.equal(visibility.size, 0)
  assert.deepEqual(await shownOf(), { '합성 공격 A': true, 가드: false })
})

test('패치 스킬 목록은 32자리 소문자 hex가 아닌 id, 남성 크루세이더가 아닌 역할, 모르는 query를 거절한다', async (t) => {
  const { store, adoptionQueries } = memoryStore()
  const request = await startOpsApp(t, store)

  for (const query of [
    { jobId: SLAYER.jobId },
    { ...SLAYER, jobId: SLAYER.jobId.toUpperCase() },
    { ...SLAYER, jobGrowId: SLAYER.jobGrowId.slice(1) },
    { ...SLAYER, role: 'dealer' },
    { ...MALE_CRUSADER, role: 'all' },
    { ...SLAYER, sort: 'name' }
  ]) {
    const rejected = await request(listPath(query))
    assert.equal(rejected.status, 400, JSON.stringify(query))
    assert.equal((await rejected.json()).error.code, 'INVALID_OPS_REQUEST')
  }

  assert.equal(adoptionQueries.length, 0)
})

test('노출 바꾸기는 잘못된 본문, 스킬 체인, JSON이 아닌 요청을 거절하고 저장하지 않는다', async (t) => {
  const { store, visibility } = memoryStore()
  const request = await startOpsApp(t, store)
  const valid = { ...SLAYER, skillName: '합성 공격 A', shown: false }

  for (const body of [
    {},
    { ...valid, jobId: 'not-a-job' },
    { ...valid, jobGrowId: SLAYER.jobGrowId.toUpperCase() },
    { ...valid, skillName: '' },
    { ...valid, shown: 'false' },
    { ...valid, role: 'dealer' },
    { ...valid, skillName: '스킬 체인', shown: true }
  ]) {
    const rejected = await request('/visibility', put(body))
    assert.equal(rejected.status, 400, JSON.stringify(body))
  }

  const form = await request('/visibility', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'shown=false'
  })

  assert.equal(form.status, 415)
  assert.equal(visibility.size, 0)
})

test('차트 끝 레벨은 전직, 스킬마다 저장해 목록에 주고, null로 바꾸면 지운다', async (t) => {
  const { store, saveAdoption, levelCaps } = memoryStore()
  const request = await startOpsApp(t, store)
  const change = (grow: typeof SLAYER, maxLevel: number | null) =>
    request('/level-cap', put({ ...grow, skillName: '합성 공격 A', maxLevel }))
  const capOf = async (grow: typeof SLAYER) => {
    const { skills } = await (await request(listPath(grow))).json()

    return skills.map(({ levelCap }: { levelCap: number | null }) => levelCap)
  }

  for (const grow of [SLAYER, SOUL_BRINGER]) {
    saveAdoption({ ...grow, snapshotDate: AFTER }, adoption(1, [['합성 공격 A', [[43, 1]]]]))
  }

  assert.equal((await change(SLAYER, 43)).status, 204)
  assert.deepEqual(await capOf(SLAYER), [43])
  assert.deepEqual(await capOf(SOUL_BRINGER), [null])

  assert.equal((await change(SLAYER, 41)).status, 204)
  assert.deepEqual(await capOf(SLAYER), [41])

  assert.equal((await change(SLAYER, null)).status, 204)
  assert.deepEqual(await capOf(SLAYER), [null])
  assert.equal(levelCaps.size, 0)
})

test('차트 끝 레벨 바꾸기는 양의 정수나 null이 아닌 레벨과 잘못된 본문을 거절하고 저장하지 않는다', async (t) => {
  const { store, levelCaps } = memoryStore()
  const request = await startOpsApp(t, store)
  const valid = { ...SLAYER, skillName: '합성 공격 A', maxLevel: 43 }

  for (const body of [
    {},
    { ...valid, maxLevel: 0 },
    { ...valid, maxLevel: 4.5 },
    { ...valid, maxLevel: '43' },
    { ...valid, skillName: '' },
    { ...valid, jobId: 'not-a-job' },
    { ...valid, shown: true }
  ]) {
    const rejected = await request('/level-cap', put(body))
    assert.equal(rejected.status, 400, JSON.stringify(body))
  }

  assert.equal(levelCaps.size, 0)
})
