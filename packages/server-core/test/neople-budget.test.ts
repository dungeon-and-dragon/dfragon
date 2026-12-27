import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import {
  createNeopleBudget,
  type NeopleBudgetStore,
  createNeopleClientForTest
} from '@dfragon/neople'
import { createSignalJournal } from '../src/infrastructure/database/neople-signal-journal.js'
import { createPostgresNeopleBudget } from '../src/infrastructure/database/index.js'

function gate() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })

  return { resolve, promise }
}

function signalDirectory(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), 'neople-signals-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))

  return directory
}

const services = ['api', 'api-dev', 'worker'] as const
const port = process.env.NEOPLE_BUDGET_TEST_PORT

test('조정 DB 접속 정보가 빠지면 제품 DB 설정을 사용하지 않는다', () => {
  const environment = {
    DB_HOST: '127.0.0.1',
    DB_PORT: '5432',
    DB_NAME: 'synthetic',
    DB_USERNAME: 'synthetic',
    DB_PASSWORD: 'synthetic'
  }

  const missing = /Invalid database configuration/

  for (const service of services) {
    assert.throws(() => createPostgresNeopleBudget(service, environment), missing)
  }
})

// 전용 로컬 테스트 DB를 초당 10건, 동시 2건으로 설치한 경우에만 실행한다.
test('독립된 PostgreSQL 계정 세 개가 전송 간격과 본문 동시 수신 상한을 공유한다', {
  skip: !port,
  timeout: 10000
}, async (t) => {
  const directory = signalDirectory(t)
  const starts: number[] = []
  const active = new Set<string>()
  let peak = 0
  const release = gate()
  const twoReading = gate()
  const clients = services.map((service) => {
    const { budget, close } = createPostgresNeopleBudget(service, {
      NEOPLE_BUDGET_SIGNAL_DIR: directory,
      NEOPLE_BUDGET_DB_HOST: '127.0.0.1',
      NEOPLE_BUDGET_DB_PORT: port,
      NEOPLE_BUDGET_DB_PASSWORD: 'synthetic'
    })
    t.after(close)

    return createNeopleClientForTest('synthetic', {
      budget,
      fetch: async () => {
        starts.push(performance.now())
        active.add(service)
        peak = Math.max(peak, active.size)
        const body = new ReadableStream(
          {
            async pull(controller) {
              if (active.size === 2) {
                twoReading.resolve()
              }

              await release.promise
              active.delete(service)
              controller.enqueue(new TextEncoder().encode('{"rows":[]}'))
              controller.close()
            }
          },
          { highWaterMark: 0 }
        )

        return new Response(body)
      }
    })
  })
  const pending = clients.map((client) => client.multiItems(['synthetic']))
  const requests = Promise.all(pending)

  try {
    await Promise.race([twoReading.promise, requests])
    assert.equal(active.size, 2)
    // 다음 전송 간격이 지나도 본문 두 건이 끝나기 전에는 세 번째 요청이 시작되면 안 된다.
    await delay(160)
    assert.equal(starts.length, 2)
  } finally {
    release.resolve()
    await requests
  }

  assert.equal(peak, 2)
  assert.equal(starts.length, 3)
  assert(starts[1] - starts[0] >= 99)
  assert(starts[2] - starts[1] >= 99)
})

test('DB 기록 전에 프로세스가 종료돼도 재시작하면 보류한 키 거절을 먼저 전파한다', async (t) => {
  const root = signalDirectory(t)
  let online = false
  let rejected = false
  let sent = 0
  const reports: string[] = []
  const store: NeopleBudgetStore = {
    async acquire() {
      if (rejected) {
        return { decision: 'keyRejected' }
      }

      return { decision: 'granted', token: 'synthetic' }
    },
    async record() {
      return true
    },
    async report({ id, reason }) {
      reports.push(id)

      if (!online) {
        throw new Error('synthetic database outage')
      }

      rejected = reason === 'keyRejected'

      return true
    }
  }

  function start(service: string) {
    const journal = createSignalJournal(root, service)
    const budget = createNeopleBudget(store, journal)
    const client = createNeopleClientForTest('synthetic', {
      budget,
      fetch: async () => {
        sent++

        return new Response(null, { status: 403 })
      }
    })

    return { client, close: budget.close }
  }

  const first = start('api')
  await assert.rejects(first.client.multiItems(['a']), { kind: 'api' })
  await first.close()
  assert.deepEqual(readdirSync(join(root, 'api')), [`${reports[0]}.keyRejected`])

  const restarted = start('api')
  t.after(restarted.close)
  await assert.rejects(restarted.client.multiItems(['b']), { blockedBy: 'coordination' })
  online = true
  await assert.rejects(restarted.client.multiItems(['c']), { keyUnavailable: true })
  const worker = start('worker')
  t.after(worker.close)
  await assert.rejects(worker.client.multiItems(['d']), { keyUnavailable: true })
  assert.equal(sent, 1)
  assert.equal(new Set(reports).size, 1)
  assert.deepEqual(readdirSync(join(root, 'api')), [])
})

test('파일과 DB 저장이 모두 실패한 뒤 디스크만 복구되면 신호를 보존해 재시작 때 전파한다', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const root = signalDirectory(t)
  const journal = createSignalJournal(root, 'api')
  const ids: string[] = []
  let online = false
  let rejected = false
  const store: NeopleBudgetStore = {
    async acquire() {
      if (rejected) {
        return { decision: 'keyRejected' }
      }

      return { decision: 'granted', token: 'synthetic' }
    },
    async record() {
      return true
    },
    async report({ id, reason }) {
      ids.push(id)

      if (!online) {
        return false
      }

      rejected = reason === 'keyRejected'

      return true
    }
  }
  let saves = 0
  const budget = createNeopleBudget(store, {
    ...journal,
    save(signal) {
      saves++

      if (saves === 1) {
        throw new Error('synthetic disk failure')
      }

      journal.save(signal)
    }
  })
  const service = createNeopleClientForTest('synthetic', {
    budget,
    fetch: async () => new Response(null, { status: 403 })
  })

  await assert.rejects(service.multiItems(['a']), { kind: 'api' })
  assert.deepEqual(journal.read(), [])
  t.mock.timers.tick(1000)
  await budget.close()
  assert.equal(saves, 2)
  assert.deepEqual(journal.read(), [{ id: ids[0], reason: 'keyRejected' }])
  const beforeClose = ids.length
  t.mock.timers.tick(2000)
  assert.equal(ids.length, beforeClose)

  online = true
  const restoredJournal = createSignalJournal(root, 'api')
  const restarted = createNeopleBudget(store, restoredJournal)
  t.after(restarted.close)
  await assert.rejects(restarted.acquire(t.signal), { keyUnavailable: true })
  assert.equal(new Set(ids).size, 1)
  assert.deepEqual(journal.read(), [])
})
