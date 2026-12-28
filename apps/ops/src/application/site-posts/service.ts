import type { ManagedPost, PostRevision } from '@dfragon/database'
import type { SitePostDetail } from '@dfragon/lib/site-posts'
import { OpsFailure } from '#domain/failure.js'
import type { SitePostRepository } from './repository.js'

async function saved(result: ReturnType<SitePostRepository['update']>): Promise<ManagedPost> {
  const post = await result

  if (post === 'duplicate') {
    throw new OpsFailure('sitePostDuplicate')
  }

  if (post === 'conflict') {
    throw new OpsFailure('sitePostConflict')
  }

  return post
}

export function createSitePostService(store: SitePostRepository) {
  return {
    list: store.list,
    async read(id: number) {
      const post = await store.read(id)

      if (!post) {
        throw new OpsFailure('sitePostNotFound')
      }

      return post
    },
    create: (post: SitePostDetail) => saved(store.create(post)),
    update: (revision: PostRevision, change: SitePostDetail | { shown: boolean }) =>
      saved(store.update(revision, change)),
    async remove(revision: PostRevision) {
      if (!(await store.remove(revision))) {
        throw new OpsFailure('sitePostConflict')
      }
    }
  }
}

export type SitePostService = ReturnType<typeof createSitePostService>
