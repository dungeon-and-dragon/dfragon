import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { createNeopleClientForTest } from '@dfragon/neople'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import {
  characterDetailSections,
  type CharacterDetailSection,
  type CharacterPayloads
} from '@dfragon/server-core/domain/character-detail/index.js'
import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import { createNeopleCharacterSection } from '@dfragon/server-core/infrastructure/neople/index.js'
import { CharacterDetailService } from '../src/application/character-detail/service.js'

const identity = { serverId: 'siroco', characterId: 'warning-fixture' }
const basic = { ...identity, characterName: '합성 캐릭터' }
const payloads: CharacterPayloads = {
  basic,
  status: { ...basic, status: [], buff: [] },
  equipment: { ...basic, equipment: [{ itemId: 'fixture-item' }], setItemInfo: [] },
  avatar: { ...basic, avatar: [] },
  creature: { ...basic, creature: null },
  oath: { ...basic, oath: null },
  mist_assimilation: { ...basic, mistAssimilation: null },
  skill_style: { ...basic, skill: { style: { active: [] } } },
  buff_equipment: { ...basic, skill: { buff: null } },
  buff_avatar: { ...basic, skill: { buff: null } },
  buff_creature: { ...basic, skill: { buff: null } }
}
const signal = new AbortController().signal
const timings = { record: () => undefined, markShared: () => undefined }
const noScore = async () => null

function gate() {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })

  return { promise, release }
}

test('경고가 요청한 섹션만 받고 1분 동안 재사용하며 일반 상세에는 넣지 않는다', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-27T00:00:00Z') })
  const requested: CharacterDetailSection[] = []
  let fullFetches = 0
  const service = new CharacterDetailService({
    catalog: new CatalogService(async () => new Map()),
    calculateScore: noScore,
    fetchDetails: async () => {
      fullFetches++

      return payloads
    },
    fetchSection: async (_identity, section) => {
      requested.push(section)

      return payloads[section]
    }
  })
  t.after(() => service.close())

  const first = await service.warningSource(identity, signal)
  assert.deepEqual(requested, [])
  const equipment = first.load('equipment')
  assert.equal(first.load('equipment'), equipment)
  assert.deepEqual(await equipment, payloads.equipment)

  t.mock.timers.tick(59_999)
  const recent = await service.warningSource(identity, signal)
  assert.deepEqual(await recent.load('equipment'), payloads.equipment)
  assert.deepEqual(recent.fetchedAt, first.fetchedAt)
  assert.deepEqual(requested, ['equipment'])
  assert.equal(fullFetches, 0)

  t.mock.timers.tick(1)
  const expired = await service.warningSource(identity, signal)
  await expired.load('equipment')
  assert.deepEqual(requested, ['equipment', 'equipment'])
  assert.equal(expired.fetchedAt.getTime() - first.fetchedAt.getTime(), 60_000)

  const detail = await service.scoreSource(identity, signal, timings)
  assert.equal(fullFetches, 1)
  assert.deepEqual(detail.payloads, payloads)
})

test('장비 조회 실패 뒤 다시 받은 장비에는 새 관측 시각을 쓴다', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-27T00:00:00Z') })
  let equipmentFetches = 0
  const service = new CharacterDetailService({
    catalog: new CatalogService(async () => new Map()),
    calculateScore: noScore,
    fetchDetails: async () => assert.fail('전체 상세 adapter를 호출했다'),
    fetchSection: async (_identity, section) => {
      assert.equal(section, 'equipment')
      equipmentFetches++
      if (equipmentFetches === 1) {
        throw new CharacterDetailFailure('unavailable')
      }

      return payloads.equipment
    }
  })
  t.after(() => service.close())

  const first = await service.warningSource(identity, signal)
  await assert.rejects(first.load('equipment'), { kind: 'unavailable' })
  t.mock.timers.tick(20_000)

  const retried = await service.warningSource(identity, signal)
  assert.deepEqual(await retried.load('equipment'), payloads.equipment)
  assert.equal(retried.fetchedAt.getTime() - first.fetchedAt.getTime(), 20_000)
  assert.equal(equipmentFetches, 2)
})

test('취소한 장비 조회가 늦게 끝나도 재시도한 장비와 시각을 재사용한다', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-27T00:00:00Z') })
  const fetching = gate()
  const finishCanceled = gate()
  let equipmentFetches = 0
  const service = new CharacterDetailService({
    catalog: new CatalogService(async () => new Map()),
    calculateScore: noScore,
    fetchDetails: async () => assert.fail('전체 상세 adapter를 호출했다'),
    fetchSection: async (_identity, section) => {
      assert.equal(section, 'equipment')
      equipmentFetches++
      if (equipmentFetches === 1) {
        fetching.release()
        await finishCanceled.promise

        return { ...payloads.equipment, equipment: [{ itemId: 'canceled-item' }] }
      }

      return payloads.equipment
    }
  })
  t.after(async () => {
    finishCanceled.release()
    await service.close()
  })

  const canceled = new AbortController()
  const first = await service.warningSource(identity, canceled.signal)
  const rejection = assert.rejects(first.load('equipment'), { kind: 'internal' })
  await fetching.promise
  canceled.abort()
  await rejection
  t.mock.timers.tick(20_000)

  const retried = await service.warningSource(identity, signal)
  assert.deepEqual(await retried.load('equipment'), payloads.equipment)
  assert.equal(retried.fetchedAt.getTime() - first.fetchedAt.getTime(), 20_000)
  finishCanceled.release()
  await nextTurn()

  const cached = await service.warningSource(identity, signal)
  assert.deepEqual(await cached.load('equipment'), payloads.equipment)
  assert.deepEqual(cached.fetchedAt, retried.fetchedAt)
  assert.equal(equipmentFetches, 2)
})

test('경고는 진행 중인 전체 조회와 완료한 live 캐시를 재사용한다', async (t) => {
  const fetching = gate()
  const complete = gate()
  let fullFetches = 0
  let sectionFetches = 0
  const service = new CharacterDetailService({
    catalog: new CatalogService(async () => new Map()),
    calculateScore: noScore,
    fetchDetails: async () => {
      fullFetches++
      fetching.release()
      await complete.promise

      return payloads
    },
    fetchSection: async (_identity, section) => {
      sectionFetches++

      return payloads[section]
    }
  })
  t.after(async () => {
    complete.release()
    await service.close()
  })

  const detail = service.scoreSource(identity, signal, timings)
  await fetching.promise
  const joined = service.warningSource(identity, signal)
  complete.release()
  const fromDetail = await detail
  const fromJoined = await joined
  const fromCache = await service.warningSource(identity, signal)
  assert.deepEqual(await fromJoined.load('basic'), basic)
  assert.equal((await fromJoined.full()).payloads, fromDetail.payloads)
  assert.deepEqual(fromJoined.fetchedAt, fromDetail.fetchedAt)
  assert.deepEqual(await fromCache.load('equipment'), payloads.equipment)
  assert.deepEqual(fromCache.fetchedAt, fromDetail.fetchedAt)
  assert.equal(fullFetches, 1)
  assert.equal(sectionFetches, 0)
})

test('경고 점수 입력은 이미 받은 섹션을 재사용하고 나머지 요청의 동시 실행 수를 제한한다', async (t) => {
  const requested: CharacterDetailSection[] = []
  let active = 0
  let peak = 0
  const service = new CharacterDetailService({
    catalog: new CatalogService(async () => new Map([['fixture-item', { itemName: '합성 장비' }]])),
    calculateScore: noScore,
    fetchDetails: async () => assert.fail('전체 상세 adapter를 호출했다'),
    fetchSection: async (_identity, section) => {
      requested.push(section)
      active++
      peak = Math.max(peak, active)
      await nextTurn()
      active--

      return payloads[section]
    }
  })
  t.after(() => service.close())

  const source = await service.warningSource(identity, signal)
  await source.load('equipment')
  const full = await source.full()
  assert.deepEqual(full.payloads, payloads)
  assert.deepEqual(requested.sort(), [...characterDetailSections].sort())
  assert(peak <= 2)
  assert.equal(full.items.get('fixture-item')?.data?.itemName, '합성 장비')
  assert.equal(full.missingItems, false)
})

test('다른 섹션이 실패하면 같은 묶음이 끝난 뒤 오류를 반환하고 장비 캐시는 유지한다', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-27T00:00:00Z') })
  const complete = gate()
  const failed = gate()
  const requested: CharacterDetailSection[] = []
  const service = new CharacterDetailService({
    catalog: new CatalogService(async () => new Map()),
    calculateScore: noScore,
    fetchDetails: async () => assert.fail('전체 상세 adapter를 호출했다'),
    fetchSection: async (_identity, section) => {
      requested.push(section)
      if (section === 'status') {
        failed.release()
        throw new CharacterDetailFailure('unavailable')
      }

      if (section === 'equipment') {
        await complete.promise
      }

      return payloads[section]
    }
  })
  t.after(async () => {
    complete.release()
    await service.close()
  })

  const source = await service.warningSource(identity, signal)
  let returned = false
  const rejection = assert.rejects(source.full(), { kind: 'unavailable' }).then(() => {
    returned = true
  })
  await failed.promise
  await nextTurn()
  assert.equal(returned, false)
  complete.release()
  await rejection
  t.mock.timers.tick(20_000)
  const recent = await service.warningSource(identity, signal)
  assert.deepEqual(await recent.load('equipment'), payloads.equipment)
  assert.deepEqual(recent.fetchedAt, source.fetchedAt)
  assert.deepEqual(requested, ['basic', 'status', 'equipment'])
})

test('개별 섹션 adapter는 요청한 경로만 호출하고 다른 캐릭터의 응답을 거절한다', async () => {
  const paths: string[] = []
  const fetchSection = createNeopleCharacterSection(
    createNeopleClientForTest('fixture-key', {
      fetch: async (request) => {
        paths.push(new URL(request.url).pathname)

        return Response.json({ ...payloads.creature, characterId: 'different-character' })
      }
    })
  )

  await assert.rejects(fetchSection(identity, 'creature', signal), { kind: 'api' })
  assert.deepEqual(paths, ['/df/servers/siroco/characters/warning-fixture/equip/creature'])
})
