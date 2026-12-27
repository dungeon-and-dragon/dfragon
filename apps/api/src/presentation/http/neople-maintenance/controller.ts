import type { MaintenanceStore } from '@dfragon/server-core/application/neople-maintenance.js'
import { Hono } from 'hono'

export class NeopleMaintenanceController {
  constructor(readonly read: MaintenanceStore['read']) {}

  routes(): Hono {
    const routes = new Hono()
    routes.get('/', async (c) => {
      c.header('Cache-Control', 'no-store')

      try {
        const { windows, observedAt } = await this.read(new Date())
        const schedule = windows.map(({ startsAt, endsAt }) => ({ startsAt, endsAt }))

        return c.json({ windows: schedule, observedAt })
      } catch {
        return c.json({ status: 'unavailable' }, 503)
      }
    })

    return routes
  }
}
