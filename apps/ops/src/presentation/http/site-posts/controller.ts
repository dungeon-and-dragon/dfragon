import { parseSiteMarkdown, sitePostDetail } from '@dfragon/lib/site-posts'
import { Hono, type Context } from 'hono'
import { z } from 'zod'
import type { SitePostService } from '#application/site-posts/index.js'
import { OpsFailure } from '#domain/failure.js'
import { readJsonBody } from '#presentation/http/json-request.js'

const MAX_MARKDOWN_BYTES = 96 * 1024
const positive = z.int32().positive()
const revision = z.strictObject({ version: positive })
const visibility = revision.extend({ shown: z.boolean() })
const postText = z
  .string()
  .transform((text) => (text.trim() ? text : ''))
  .pipe(
    z
      .string()
      .max(MAX_MARKDOWN_BYTES)
      .refine((text) => {
        if (text.includes('\0') || Buffer.byteLength(text) > MAX_MARKDOWN_BYTES) {
          return false
        }

        try {
          return parseSiteMarkdown(text).valid
        } catch {
          return false
        }
      })
  )
const fields = sitePostDetail.extend({ bodyMarkdown: postText }).refine((post) => {
  if (post.title.includes('\0') || post.summary.includes('\0')) {
    return false
  }

  if (post.kind === 'blog') {
    return (
      post.category === null &&
      post.toolPath === null &&
      post.baselineDate === null &&
      post.bodyMarkdown.trim().length > 0
    )
  }

  if (post.analysisKey !== null) {
    return false
  }

  if (post.category === 'stats') {
    return post.baselineDate !== null && post.toolPath === null
  }

  return post.baselineDate === null && (post.category !== 'tool' || post.toolPath !== null)
})

const edit = fields.safeExtend({ version: positive })

function idOf(c: Context) {
  const value = c.req.param('id')
  const id = positive.safeParse(Number(value))

  if (!id.success) {
    throw new OpsFailure('request')
  }

  return id.data
}

async function bodyOf<T>(c: Context, schema: z.ZodType<T>) {
  const parsed = schema.safeParse(await readJsonBody(c))

  if (!parsed.success) {
    throw new OpsFailure('request')
  }

  return parsed.data
}

export function sitePostRoutes(service: SitePostService) {
  const routes = new Hono()

  routes.get('/', async (c) => {
    const posts = await service.list()

    return c.json({ posts })
  })

  routes.get('/:id', async (c) => {
    const id = idOf(c)

    return c.json(await service.read(id))
  })

  routes.post('/', async (c) => {
    const post = await bodyOf(c, fields)

    return c.json(await service.create(post), 201)
  })

  routes.put('/:id', async (c) => {
    const { version, ...post } = await bodyOf(c, edit)
    const id = idOf(c)

    return c.json(await service.update({ id, version }, post))
  })

  routes.patch('/:id/visibility', async (c) => {
    const { version, shown } = await bodyOf(c, visibility)
    const id = idOf(c)

    return c.json(await service.update({ id, version }, { shown }))
  })

  routes.delete('/:id', async (c) => {
    const { version } = await bodyOf(c, revision)
    const id = idOf(c)

    await service.remove({ id, version })

    return c.body(null, 204)
  })

  return routes
}
