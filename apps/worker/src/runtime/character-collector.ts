import { setTimeout } from 'node:timers/promises'
import { createDatabaseClient, recordWorkerEvents } from '@dfragon/database'
import { writeAccessLogToStdout } from '@dfragon/http-server'
import type { createWorkerNeople } from './worker-neople.js'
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

export async function startCharacterCollector(
  configuration: ReturnType<typeof readCollectorConfiguration>,
  requests: ReturnType<typeof createWorkerNeople>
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

  const { neople, priorityNeople, drainFailures, waitUntilAvailable } = requests

  setInterval(() => {
    const failures = drainFailures()
    if (failures !== '') {
      report('BATCH_NEOPLE_REQUEST_FAILURES', { reasons: failures })
    }
  }, NEOPLE_FAILURE_REPORT_INTERVAL_MS)

  const readConcurrency = () => configuration.concurrency
  const fetchBasic = createNeopleCharacterBasic(neople)
  const jobs = createWorkerJobs(client, {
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
    waitUntilAvailable,
    report
  )

  return Promise.race([collection.run(), timelineSyncRequests.run()])
}
