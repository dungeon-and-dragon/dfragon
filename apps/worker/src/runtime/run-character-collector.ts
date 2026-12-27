import { writeAccessLogToStdout } from '@dfragon/http-server'
import { startNeopleRequestLog } from '@dfragon/neople'
import { createPostgresNeopleBudget } from '@dfragon/server-core/infrastructure/database/index.js'
import { readErrorChain } from '#application/jobs/index.js'
import { startCharacterCollector, writeReport } from './character-collector.js'
import { readCollectorConfiguration } from './collector-configuration.js'
import { createWorkerNeople } from './worker-neople.js'

export async function runCharacterCollector(): Promise<void> {
  const log = startNeopleRequestLog('worker', writeAccessLogToStdout)

  try {
    const configuration = readCollectorConfiguration(process.env)
    const connection = createPostgresNeopleBudget('worker', process.env)
    const requests = createWorkerNeople(configuration, log, connection)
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
