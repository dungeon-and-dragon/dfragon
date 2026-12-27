import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { PackageArticle } from '#entities/blog'
import { fetchPackagePrices } from '#pages/blog/api/package-prices'

const HOUR = 60 * 60 * 1000
const MAX_DELAY = 2_147_483_647

export function usePackagePrices(slug: string, article: PackageArticle, initiallyEnded: boolean) {
  const { revision, saleEndsAt } = article
  const [visible, setVisible] = useState(false)
  const [ended, setEnded] = useState(initiallyEnded)

  useEffect(() => {
    if (initiallyEnded) {
      return
    }

    const end = Date.parse(saleEndsAt)
    let timer: number

    function checkEnd() {
      const remaining = end - Date.now()

      if (remaining <= 0) {
        setEnded(true)

        return
      }

      timer = window.setTimeout(checkEnd, Math.min(remaining, MAX_DELAY))
    }

    function show() {
      if (document.visibilityState === 'visible') {
        document.removeEventListener('visibilitychange', show)
        setEnded(Date.now() >= end)
        setVisible(true)
      }
    }

    checkEnd()
    document.addEventListener('visibilitychange', show)
    show()

    return () => {
      document.removeEventListener('visibilitychange', show)
      window.clearTimeout(timer)
    }
  }, [initiallyEnded, saleEndsAt])

  const query = useQuery({
    queryKey: ['blog', 'package-prices', slug, revision],
    queryFn: () => fetchPackagePrices(slug, article),
    enabled: visible && !ended,
    staleTime: HOUR,
    gcTime: typeof window !== 'undefined' ? HOUR : undefined,
    // 오프라인에서 보류된 첫 요청이 판매 종료 후 재연결 때 시작되지 않게 한다.
    networkMode: 'always',
    retry: false,
    refetchInterval: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false
  })

  if (ended) {
    return { state: 'ended', snapshot: undefined } as const
  }

  if (!visible || query.isPending || query.isFetching) {
    return { state: 'loading', snapshot: undefined } as const
  }

  if (query.isError || !query.data) {
    return { state: 'failure', snapshot: undefined } as const
  }

  const state = query.data.complete ? 'success' : 'partial'

  return { state, ...query.data } as const
}
