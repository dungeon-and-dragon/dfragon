import { useQuery } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { blogSummaries, publishedBlogPosts, sitePostsQuery } from '#entities/blog'

export function useSitePosts() {
  const router = useRouter()
  const query = useQuery({
    ...sitePostsQuery,
    enabled: typeof window !== 'undefined',
    refetchOnWindowFocus: true,
    refetchOnMount: false
  })

  const { refetch } = query

  useEffect(() => {
    return router.subscribe('onBeforeNavigate', ({ fromLocation, pathChanged, toLocation }) => {
      if (!fromLocation || (!pathChanged && fromLocation.searchStr === toLocation.searchStr)) {
        return
      }

      router.options.context.queryClient.cancelQueries({ queryKey: sitePostsQuery.queryKey })

      // 경로가 바뀌면 다음 화면의 loader가 조회하지만 분류만 바뀌면 다시 실행되지 않는다.
      if (!pathChanged) {
        refetch()
      }
    })
  }, [router, refetch])

  const posts = query.isError ? [] : (query.data ?? [])
  const blogPosts = blogSummaries(posts, publishedBlogPosts)

  return { posts, blogPosts }
}
