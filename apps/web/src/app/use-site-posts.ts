import { useQuery } from '@tanstack/react-query'
import { blogSummaries, publishedBlogPosts, sitePostsQuery } from '#entities/blog'

export function useSitePosts() {
  const query = useQuery({
    ...sitePostsQuery,
    enabled: typeof window !== 'undefined',
    refetchOnWindowFocus: true,
    refetchOnMount: false
  })

  const posts = query.isError ? [] : (query.data ?? [])
  const blogPosts = blogSummaries(posts, publishedBlogPosts)

  return { posts, blogPosts, refetch: query.refetch }
}
