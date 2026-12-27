import type { LinkProps } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { isDevelopmentSite } from '#shared/config/development-site'
import type { PackageArticle } from './package-analysis'
import { forestBandPost } from './forest-band'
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
    analysis?: PackageArticle
    tool?: Readonly<{ label: string; to: NonNullable<LinkProps['to']> }>
    sections: readonly Readonly<{ id: string; title: string; body: ReactNode }>[]
  }>

const publicPosts: readonly BlogPost[] = [forestBandPost]
export const publishedBlogPosts: readonly BlogPost[] = isDevelopmentSite
  ? [...publicPosts, ...developmentBlogPosts]
  : publicPosts

export function blogPostPath(slug: string): string {
  return `/blog/${encodeURIComponent(slug)}`
}
