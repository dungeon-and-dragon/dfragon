import { Hono } from 'hono'

export class HealthController {
  constructor(private readonly checkReady?: () => Promise<void>) {}

  routes(): Hono {
    const routes = new Hono()

    routes.get('/', (c) => c.json({ status: 'ok' }))

    return routes
  }

  readinessRoutes(): Hono {
    const routes = new Hono()
    const checkReady = this.checkReady
    if (checkReady !== undefined) {
      routes.get('/', async (c) => {
        c.header('Cache-Control', 'no-store')
        try {
          await checkReady()

          return c.json({ status: 'ok' })
        } catch {
          return c.json({ status: 'unavailable' }, 503)
        }
      })
    }

    return routes
  }
}
