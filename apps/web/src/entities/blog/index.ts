import type { SitePostDetail } from '@dfragon/lib/site-posts'
import type { LinkProps } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { isDevelopmentSite } from '#shared/config/development-site'
import type { PackageArticle } from './package-analysis'
import { developmentBlogPosts } from './development-posts'

export type { PackageArticle, PackageItemData } from './package-analysis'

export type BlogPostSummary = Readonly<{
  slug: string
  title: string
  publishedAt: string
}>

export type BlogPost = BlogPostSummary &
  Readonly<{
    published: true
    lead: string
    analysisKey?: SitePostDetail['analysisKey']
    analysis?: PackageArticle
    tool?: Readonly<{ label: string; to: NonNullable<LinkProps['to']> }>
    sections: readonly Readonly<{ id: string; title: string; body: ReactNode }>[]
  }>

export const publishedBlogPosts: readonly BlogPost[] = isDevelopmentSite ? developmentBlogPosts : []

export function blogPostPath(slug: string): string {
  return `/blog/${encodeURIComponent(slug)}`
}
export { listSitePosts, sitePostsQuery, readSitePost, blogSummaries } from './site-posts'
export { forestBandAnalysis } from './forest-band'
export { isPackageOnSale, usePackageToolSlug } from './package-sale'
