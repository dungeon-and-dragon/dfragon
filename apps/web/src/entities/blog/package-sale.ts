import { AWAKENING } from '@dfragon/lib/package-analysis'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { sitePostsQuery } from './site-posts'

const startsAt = Date.parse(AWAKENING.saleStartsAt)
const endsAt = Date.parse(AWAKENING.saleEndsAt)
const MAX_TIMEOUT_MS = 2_147_483_647
const PUBLICATION_REFRESH_MS = 5 * 60_000

export function isPackageOnSale(now: number): boolean {
  return startsAt <= now && now < endsAt
}

export function usePackageToolSlug(): string | undefined {
  const [onSale, setOnSale] = useState(() => isPackageOnSale(Date.now()))

  useEffect(() => {
    let timer: number | undefined

    function syncSale() {
      const now = Date.now()
      setOnSale(isPackageOnSale(now))
      if (now < endsAt) {
        const next = now < startsAt ? startsAt : endsAt
        timer = window.setTimeout(syncSale, Math.min(next - now, MAX_TIMEOUT_MS))
      }
    }

    syncSale()

    return () => window.clearTimeout(timer)
  }, [])

  const posts = useQuery({
    ...sitePostsQuery,
    enabled: onSale,
    staleTime: 60_000,
    refetchInterval: PUBLICATION_REFRESH_MS,
    refetchOnWindowFocus: true
  })

  if (!onSale || posts.isError) {
    return undefined
  }

  return posts.data?.find(
    (post) => post.kind === 'blog' && post.hasBody && post.analysisKey === AWAKENING.slug
  )?.slug
}
