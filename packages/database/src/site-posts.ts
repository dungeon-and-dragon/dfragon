import type { SitePostDetail, SitePostSummary } from '@dfragon/lib/site-posts'
import type { DatabaseClient } from './client.js'
import { Prisma } from './generated/prisma/client.js'

export type PostRevision = { id: number; version: number }
export type ManagedPost = SitePostDetail & PostRevision & { shown: boolean }
export type ManagedPostSummary = Pick<
  ManagedPost,
  'id' | 'version' | 'shown' | 'title' | 'slug' | 'publishedAt' | 'kind'
>
type WriteResult = ManagedPost | 'conflict' | 'duplicate'

const fields = Prisma.sql`kind::text,slug,title,summary,
  to_char(published_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "publishedAt",
  sort_order AS "sortOrder",category,tool_path AS "toolPath",
  to_char(baseline_date, 'YYYY-MM-DD') AS "baselineDate",analysis_key AS "analysisKey"`
const managedFields = Prisma.sql`id,version,shown,${fields},body_markdown AS "bodyMarkdown"`
const visible = Prisma.sql`shown AND published_at <= CURRENT_TIMESTAMP`
const ordering = Prisma.sql`ORDER BY sort_order, published_at DESC, id DESC`

export function createPublicSitePostReader(client: DatabaseClient) {
  return {
    async hasPublishedAnalysis(key: NonNullable<SitePostDetail['analysisKey']>) {
      const [row] = await client.$queryRaw<{ found: boolean }[]>`
        SELECT EXISTS (SELECT 1 FROM site_posts
          WHERE ${visible} AND kind='blog' AND analysis_key=${key}) AS found`

      return row.found
    },
    list: async () => client.$queryRaw<SitePostSummary[]>`
      SELECT ${fields},body_markdown <> '' AS "hasBody" FROM site_posts
      WHERE ${visible} ${ordering}`,
    async read(kind: SitePostDetail['kind'], slug: string) {
      const [row] = await client.$queryRaw<SitePostDetail[]>`
        SELECT ${fields},body_markdown AS "bodyMarkdown" FROM site_posts
        WHERE ${visible} AND kind=${kind}::"SitePostKind" AND slug=${slug}`

      if (!row) {
        return null
      }

      return row
    }
  }
}

const contentColumns = Prisma.sql`kind,slug,title,summary,body_markdown,published_at,sort_order,
  category,tool_path,baseline_date,analysis_key`

function contentValues(post: SitePostDetail) {
  return Prisma.sql`${post.kind}::"SitePostKind",${post.slug},${post.title},${post.summary},
    ${post.bodyMarkdown},${post.publishedAt}::timestamptz,${post.sortOrder},${post.category},
    ${post.toolPath},${post.baselineDate}::date,${post.analysisKey}`
}

async function writePost(client: DatabaseClient, query: Prisma.Sql): Promise<WriteResult> {
  try {
    const [row] = await client.$queryRaw<ManagedPost[]>(query)

    if (!row) {
      return 'conflict'
    }

    return row
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2010') {
      throw error
    }

    const adapter = error.meta?.driverAdapterError
    const cause = adapter instanceof Error ? adapter.cause : null

    if (
      cause &&
      typeof cause === 'object' &&
      'originalCode' in cause &&
      cause.originalCode === '23505'
    ) {
      return 'duplicate'
    }

    throw error
  }
}

export function createSitePostStore(client: DatabaseClient) {
  return {
    async list(): Promise<ManagedPostSummary[]> {
      const rows = await client.$queryRaw<
        (Omit<ManagedPostSummary, 'publishedAt'> & { publishedAt: Date })[]
      >`
        SELECT id,version,shown,kind::text,slug,title,published_at AS "publishedAt"
        FROM site_posts ${ordering}`

      return rows.map((row) => {
        const publishedAt = row.publishedAt.toISOString()

        return { ...row, publishedAt }
      })
    },
    async read(id: number) {
      const [row] = await client.$queryRaw<
        ManagedPost[]
      >`SELECT ${managedFields} FROM site_posts WHERE id=${id}`

      if (!row) {
        return null
      }

      return row
    },
    create(post: SitePostDetail) {
      return writePost(
        client,
        Prisma.sql`
        INSERT INTO site_posts (${contentColumns}) VALUES (${contentValues(post)})
        RETURNING ${managedFields}`
      )
    },
    update({ id, version }: PostRevision, change: SitePostDetail | { shown: boolean }) {
      const fields =
        'shown' in change
          ? Prisma.sql`shown=${change.shown}`
          : Prisma.sql`(${contentColumns})=(${contentValues(change)})`

      return writePost(
        client,
        Prisma.sql`
        UPDATE site_posts SET ${fields},version=version+1,updated_at=CURRENT_TIMESTAMP
        WHERE id=${id} AND version=${version} RETURNING ${managedFields}`
      )
    },
    async remove({ id, version }: PostRevision) {
      const count =
        await client.$executeRaw`DELETE FROM site_posts WHERE id=${id} AND version=${version}`

      return count === 1
    }
  }
}
