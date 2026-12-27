import { createDatabaseClient, readDatabaseConfiguration } from '@dfragon/database'
import { createNeopleBudget, type NeopleBudgetStore } from '@dfragon/neople'
import { z } from 'zod'
import { createSignalJournal } from './neople-signal-journal.js'

const USERS = {
  api: 'neople_budget_api',
  'api-dev': 'neople_budget_dev',
  worker: 'neople_budget_worker'
} as const

const grantSchema = z.tuple([
  z.discriminatedUnion('decision', [
    z.object({ decision: z.literal('granted'), token: z.uuid() }),
    z.object({ decision: z.literal('wait'), wait_ms: z.int().positive().max(1000) }),
    z.object({ decision: z.enum(['keyRejected', 'rateLimited']) })
  ])
])
const recordedSchema = z.tuple([z.object({ recorded: z.boolean() })])

export function createPostgresNeopleBudget(
  service: keyof typeof USERS,
  environment: NodeJS.ProcessEnv
) {
  const configuration = readDatabaseConfiguration({
    DB_HOST: environment.NEOPLE_BUDGET_DB_HOST,
    DB_PORT: environment.NEOPLE_BUDGET_DB_PORT,
    DB_NAME: 'dfragon_neople_budget',
    DB_USERNAME: USERS[service],
    DB_PASSWORD_FILE: environment.NEOPLE_BUDGET_DB_PASSWORD_FILE,
    DB_PASSWORD: environment.NEOPLE_BUDGET_DB_PASSWORD
  })

  if (!configuration) {
    throw new Error('Missing Neople budget configuration')
  }

  const journal = createSignalJournal(environment.NEOPLE_BUDGET_SIGNAL_DIR, service)
  const client = createDatabaseClient(configuration, {
    maxConnections: 3,
    connectionTimeoutMs: 1000,
    statementTimeoutMs: 1000,
    // DB가 응답을 보내기 전에 연결이 끊겨도 lease 반환을 무한정 기다리지 않는다.
    queryTimeoutMs: 1500
  })

  const store: NeopleBudgetStore = {
    async acquire() {
      const rows = await client.$queryRaw`SELECT * FROM neople_budget.acquire()`
      const [grant] = grantSchema.parse(rows)

      if (grant.decision === 'wait') {
        return { decision: grant.decision, waitMs: grant.wait_ms }
      }

      return grant
    },
    async report({ id, reason }) {
      const rows =
        await client.$queryRaw`SELECT neople_budget.report(${id}::uuid, ${reason}::text) AS recorded`
      const [result] = recordedSchema.parse(rows)

      return result.recorded
    },
    async record(token, event) {
      const rows =
        await client.$queryRaw`SELECT neople_budget.record(${token}::uuid, ${event}::text) AS recorded`
      const [result] = recordedSchema.parse(rows)

      return result.recorded
    }
  }

  const budget = createNeopleBudget(store, journal)

  return {
    budget,
    async close() {
      await budget.close()
      await client.$disconnect()
    }
  }
}
