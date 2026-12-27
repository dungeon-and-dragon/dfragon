import assert from 'node:assert/strict'
import test from 'node:test'
import { createNeopleClientForTest } from '@dfragon/neople'
import { NeopleMaintenance } from '../src/application/neople-maintenance.js'

function gate() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })

  return { promise, resolve }
}

test('첫 요청들이 일정 조회를 공유하고 시작 시각부터 연장된 종료 직전까지 차단한다', async () => {
  let now = 1000
  let reads = 0
  let calls = 0
  let end = 2000
  const first = gate()
  const maintenance = new NeopleMaintenance(
    {
      async read() {
        reads++
        await first.promise

        const startsAt = new Date(1000)
        const endsAt = new Date(end)

        return { windows: [{ startsAt, endsAt }] }
      },
      report: () => assert.fail()
    },
    () => now
  )

  const neople = createNeopleClientForTest('synthetic', {
    maintenance,
    fetch: async () => {
      calls++

      return Response.json({ rows: [] })
    }
  })

  const initial = [neople.multiItems(['a']), neople.multiItems(['b'])]
  assert.equal(reads, 1)
  first.resolve()
  const failures = initial.map((request) => assert.rejects(request, { kind: 'unavailable' }))
  await Promise.all(failures)

  now = 1999
  await assert.rejects(neople.multiItems(['c']), { kind: 'unavailable' })
  assert.equal(calls, 0)

  assert.equal(reads, 1)

  end = 3000
  now = 2000
  await assert.rejects(neople.multiItems(['d']), { kind: 'unavailable' })
  assert.equal(calls, 0)

  now = 3000
  await neople.multiItems(['e'])
  assert.equal(calls, 1)
})

test('일정 조회 실패 중에는 차단하고 재조회로 연장과 조기 종료를 반영한다', async () => {
  let now = 1000
  let endsAt = 0
  const maintenance = new NeopleMaintenance(
    {
      async read() {
        if (!endsAt) {
          throw new Error('DB unavailable')
        }

        const startsAt = new Date(10000)
        const end = new Date(endsAt)

        return { windows: [{ startsAt, endsAt: end }] }
      },
      report: () => assert.fail()
    },
    () => now
  )

  await maintenance.refresh()
  assert.equal(maintenance.isBlocked(), true)

  endsAt = 12000
  now = 6000
  await maintenance.refresh()
  assert.equal(maintenance.isBlocked(), false)

  now = 10000
  assert.equal(maintenance.isBlocked(), true)

  endsAt = 20000
  now = 12000
  await maintenance.refresh()
  assert.equal(maintenance.isBlocked(), true)

  endsAt = 15000
  now = 17000
  await maintenance.refresh()
  assert.equal(maintenance.isBlocked(), false)
})

test('DNF980은 공유가 끝나기 전에 차단하고 늦게 읽은 빈 일정에 덮이지 않는다', async () => {
  let now = 1000
  const pending = gate()
  const reports: Date[] = []
  const maintenance = new NeopleMaintenance(
    {
      async read() {
        await pending.promise

        return { windows: [] }
      },
      async report(observedAt) {
        reports.push(observedAt)
        await pending.promise

        throw new Error('DB unavailable')
      }
    },
    () => now
  )

  const reading = maintenance.refresh()
  maintenance.observeMaintenance()
  maintenance.observeMaintenance()
  assert.equal(maintenance.isBlocked(), true)

  pending.resolve()
  await reading
  await maintenance.close()
  assert.deepEqual(reports, [new Date(1000)])
  assert.equal(maintenance.isBlocked(), true)

  now += 10 * 60 * 1000
  assert.equal(maintenance.isBlocked(), false)
})

test('긴급점검 차단 만료 직전에 등록된 전체 점검을 확인한 뒤에만 호출을 재개한다', async () => {
  let now = 1000
  const observedAt = new Date(now)
  const startsAt = new Date(now)
  const endsAt = new Date(now + 20 * 60 * 1000)
  let published = false
  const maintenance = new NeopleMaintenance(
    {
      async read() {
        const windows = published ? [{ startsAt, endsAt }] : []

        return { windows, observedAt }
      },
      report: () => assert.fail()
    },
    () => now
  )

  now += 10 * 60 * 1000 - 1
  await maintenance.refresh()
  assert.equal(maintenance.isBlocked(), true)

  published = true
  now++
  await maintenance.refresh()
  assert.equal(maintenance.isBlocked(), true)

  now = endsAt.getTime()
  await maintenance.refresh()
  assert.equal(maintenance.isBlocked(), false)
})
