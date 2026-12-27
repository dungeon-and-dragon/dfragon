import { setTimeout } from 'node:timers/promises'
import { createDatabaseClient, recordWorkerEvents } from '@dfragon/database'
import { writeAccessLogToStdout } from '@dfragon/http-server'
import type { RecordNeopleCall } from '@dfragon/neople'
import { createMaintenanceStore } from '@dfragon/server-core/infrastructure/database/index.js'
import { createWorkerNeople } from './worker-neople.js'
import { createNeopleCharacterBasic } from '#infrastructure/neople/index.js'
import {
  createNeopleItemDetails,
  createNeopleItemSearch,
  createNeopleLowestLevelListing,
  createNeopleLowestListing
} from '@dfragon/server-core/infrastructure/neople/index.js'
import type { readCollectorConfiguration } from './collector-configuration.js'
import { CharacterCollectionService } from '#application/character-collection/index.js'
import {
  DatabaseCollectionRepository,
  DatabaseJobRepository
} from '#infrastructure/database/index.js'
import { importCollectedCharacters, readImportModifiedTime } from '#infrastructure/files/index.js'
import { JobSchedulerService } from '#application/jobs/index.js'
import { startJobScheduler } from '#infrastructure/jobs/index.js'
import { createTimelineSyncRequests } from './timeline-sync.js'
import { createWorkerJobs } from './worker-jobs.js'
import { startWorkerEventRecorder } from './worker-events.js'

const NEOPLE_FAILURE_REPORT_INTERVAL_MS = 5000
// 일정 조회가 테이블 잠금을 기다려도 통계와 공지 job은 시작해야 한다.
const MAINTENANCE_POOL = {
  maxConnections: 2,
  connectionTimeoutMs: 2000,
  statementTimeoutMs: 2000
}

export function writeReport(code: string, details?: Readonly<Record<string, unknown>>): void {
  writeAccessLogToStdout(
    JSON.stringify({
      time: new Date().toISOString(),
      service: 'character-collector',
      code,
      ...details
    })
  )
}

// SIGTERM은 Node 기본 동작으로 끝낸다. 저장 전에 끝난 캐릭터와 타임라인 동기화 요청은 대기열에 남아 다음 시작 때 다시 부른다.
export async function startCharacterCollector(
  configuration: ReturnType<typeof readCollectorConfiguration>,
  recordNeopleCall: RecordNeopleCall
): Promise<never> {
  const client = createDatabaseClient(configuration.database)
  const events = startWorkerEventRecorder({
    recordEvents: (batch) => recordWorkerEvents(client, batch),
    onFailure: () => {
      writeReport('WORKER_EVENT_RECORD_FAILED')
    }
  })

  const report = (code: string, details?: Readonly<Record<string, unknown>>) => {
    writeReport(code, details)
    events.record(code, details)
  }

  const maintenanceClient = createDatabaseClient(configuration.database, MAINTENANCE_POOL)
  const { neople, priorityNeople, drainFailures, maintenance } = await createWorkerNeople(
    configuration,
    recordNeopleCall,
    createMaintenanceStore(maintenanceClient)
  )

  setInterval(() => {
    const failures = drainFailures()
    if (failures !== '') {
      report('BATCH_NEOPLE_REQUEST_FAILURES', { reasons: failures })
    }
  }, NEOPLE_FAILURE_REPORT_INTERVAL_MS)

  const readConcurrency = () => configuration.concurrency
  const fetchBasic = createNeopleCharacterBasic(neople)
  const jobs = createWorkerJobs(client, {
    waitUntilAvailable: maintenance.waitUntilAvailable,
    fetchItemDetails: createNeopleItemDetails(neople),
    fetchLowestListing: createNeopleLowestListing(neople),
    fetchLowestLevelListing: createNeopleLowestLevelListing(neople),
    findItem: createNeopleItemSearch(neople)
  })
  const scheduler = new JobSchedulerService(new DatabaseJobRepository(client), {
    jobs,
    report
  })
  await startJobScheduler(scheduler, report)

  const collection = new CharacterCollectionService(new DatabaseCollectionRepository(client), {
    importFiles: configuration.importFiles,
    fetchBasic,
    readConcurrency,
    report,
    readModifiedTime: readImportModifiedTime,
    importCharacters: importCollectedCharacters,
    pause: setTimeout
  })

  const timelineSyncRequests = createTimelineSyncRequests(
    configuration.database,
    client,
    priorityNeople,
    maintenance.waitUntilAvailable,
    report
  )

  return Promise.race([collection.run(), timelineSyncRequests.run()])
}
