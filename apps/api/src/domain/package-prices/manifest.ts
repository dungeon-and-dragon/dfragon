import { NEOPLE_ITEM_ID_PATTERN } from '@dfragon/lib'
import { z } from 'zod'

const SLUG_PATTERN = /^[a-z0-9가-힣]+(?:-[a-z0-9가-힣]+)*$/
const REVISION_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/

export const packageSlug = z.string().max(200).regex(SLUG_PATTERN)
export const packageRevision = z.string().max(128).regex(REVISION_PATTERN)

const publishedPackage = z.strictObject({
  slug: packageSlug,
  revision: packageRevision,
  itemIds: z
    .array(z.string().regex(NEOPLE_ITEM_ID_PATTERN))
    .min(1)
    .transform((ids) => [...new Set(ids)])
})

export const packageMarketManifest = z.strictObject({
  version: z.literal(1),
  packages: z.array(publishedPackage).refine((entries) => {
    const keys = entries.map(({ slug, revision }) => `${slug}:${revision}`)

    return new Set(keys).size === entries.length
  })
})

export type PublishedPackage = z.output<typeof publishedPackage>
