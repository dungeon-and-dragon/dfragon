import { createDatabaseClient } from '@dfragon/database'
import { writeAccessLogToStdout } from '@dfragon/http-server'
import { startNeopleRequestLog, type NeopleRequestLog } from '@dfragon/neople'
import {
  createPostgresNeopleBudget,
  createMaintenanceStore
} from '@dfragon/server-core/infrastructure/database/index.js'
import { readErrorChain } from '#application/jobs/index.js'
import { startCharacterCollector, writeReport } from './character-collector.js'
import { readCollectorConfiguration } from './collector-configuration.js'
import { createWorkerNeople } from './worker-neople.js'

// 일정 조회가 테이블 잠금을 기다려도 통계와 공지 job은 시작해야 한다.
const MAINTENANCE_POOL = {
  maxConnections: 2,
  connectionTimeoutMs: 2000,
  statementTimeoutMs: 2000
}

export async function startWorkerNeople(
  configuration: ReturnType<typeof readCollectorConfiguration>,
  log: NeopleRequestLog,
  environment: NodeJS.ProcessEnv
) {
  const connection = createPostgresNeopleBudget('worker', environment)
  const client = createDatabaseClient(configuration.database, MAINTENANCE_POOL)
  const store = createMaintenanceStore(client)
  const requests = await createWorkerNeople(configuration, log, connection, store)

  return {
    ...requests,
    async close() {
      try {
        await requests.close()
      } finally {
        await client.$disconnect()
      }
    }
  }
}

export async function runCharacterCollector(): Promise<void> {
  const log = startNeopleRequestLog('worker', writeAccessLogToStdout)

  try {
    const configuration = readCollectorConfiguration(process.env)
    const requests = await startWorkerNeople(configuration, log, process.env)
    const shutdown = new Promise<void>((resolve) => {
      process.once('SIGINT', resolve)
      process.once('SIGTERM', resolve)
    })

    try {
      await Promise.race([startCharacterCollector(configuration, requests), shutdown])
    } finally {
      await requests.close()
    }
  } catch (error) {
    const errorChain = readErrorChain(error)
    writeReport('CHARACTER_COLLECTOR_FAILED', { errorChain })
    process.exitCode = 1
  } finally {
    log.stop()
  }

  // 예약 작업과 집계 timer는 계속 돌기 때문에 전송을 모두 마친 뒤 직접 종료한다.
  process.exit()
}
