import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createNeopleClientForTest } from '@dfragon/neople'
import { createPostgresNeopleBudget } from '../src/infrastructure/database/index.js'

function gate() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })

  return { resolve, promise }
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
  const starts: number[] = []
  const active = new Set<string>()
  let peak = 0
  const release = gate()
  const twoReading = gate()
  const clients = services.map((service) => {
    const { budget, close } = createPostgresNeopleBudget(service, {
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
