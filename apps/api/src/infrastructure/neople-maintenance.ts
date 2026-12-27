import type { MaintenanceStore } from '@dfragon/server-core/application/neople-maintenance.js'
import { z } from 'zod'

const SCHEDULE_URL = 'https://api.dfragon.com/neople/maintenance'
const SCHEDULE_TIMEOUT_MS = 3000
const instant = z.iso.datetime().transform((value) => new Date(value))
const schedule = z.object({
  windows: z.array(
    z
      .object({ startsAt: instant, endsAt: instant })
      .refine(({ startsAt, endsAt }) => startsAt < endsAt)
  ),
  observedAt: instant.optional()
})

async function readProductionSchedule() {
  const signal = AbortSignal.timeout(SCHEDULE_TIMEOUT_MS)
  const response = await fetch(SCHEDULE_URL, {
    cache: 'no-store',
    redirect: 'error',
    signal
  })

  if (!response.ok) {
    await response.body?.cancel()

    throw new Error('Neople maintenance schedule unavailable')
  }

  return schedule.parse(await response.json())
}

export function createDevelopmentMaintenanceStore(local?: MaintenanceStore): MaintenanceStore {
  return {
    async read(now) {
      const [production, development] = await Promise.allSettled([
        readProductionSchedule(),
        local?.read(now)
      ])

      if (production.status === 'rejected') {
        throw production.reason
      }

      if (development.status === 'rejected') {
        throw development.reason
      }

      const { windows, observedAt } = production.value
      const localObservation = development.value?.observedAt

      if (localObservation && (!observedAt || localObservation > observedAt)) {
        return { windows, observedAt: localObservation }
      }

      return production.value
    },
    async report(observedAt) {
      await local?.report(observedAt)
    }
  }
}
