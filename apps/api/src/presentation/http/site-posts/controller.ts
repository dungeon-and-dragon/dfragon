import { SITE_POST_SLUG, sitePostKind } from '@dfragon/lib/site-posts'
import { Hono } from 'hono'
import type { PublicSitePosts } from '#application/site-posts/index.js'

export function publicPostRoutes(posts: PublicSitePosts | undefined) {
  const routes = new Hono()

  routes.use(async (c, next) => {
    c.header('Cache-Control', 'no-store')
    await next()
  })

  routes.get('/', async (c) => {
    const list = await posts?.list().catch(() => null)

    if (!list) {
      return c.json({ status: 'unavailable' }, 503)
    }

    return c.json({ posts: list })
  })

  routes.get('/:kind/:slug', async (c) => {
    const kind = sitePostKind.safeParse(c.req.param('kind'))
    const slug = c.req.param('slug')

    if (!kind.success || slug.length > 200 || !SITE_POST_SLUG.test(slug)) {
      return c.notFound()
    }

    const post = await posts?.read(kind.data, slug).catch(() => undefined)

    if (post === undefined) {
      return c.json({ status: 'unavailable' }, 503)
    }

    if (post === null) {
      return c.notFound()
    }

    return c.json(post)
  })

  return routes
}
