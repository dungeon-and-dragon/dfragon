import type { LinkProps } from '@tanstack/react-router'
import type { ComponentType, ReactNode } from 'react'
import { isDevelopmentSite } from '#shared/config/development-site'
import { developmentBlogPosts } from './development-posts'
import { professionsLevelingPost } from './professions-leveling-post'

export type BlogPostSummary = Readonly<{
  slug: string
  title: string
  publishedAt: string
}>

export type BlogPost = BlogPostSummary &
  Readonly<{
    published: true
    lead: string
    tool?: Readonly<{ label: string; to: NonNullable<LinkProps['to']> }>
    BodyProvider?: ComponentType<{ children: ReactNode }>
    sections: readonly Readonly<{ id: string; title: string; body: ReactNode }>[]
  }>

export const publishedBlogPosts: readonly BlogPost[] = [
  professionsLevelingPost,
  ...(isDevelopmentSite ? developmentBlogPosts : [])
]

export function blogPostPath(slug: string): string {
  return `/blog/${encodeURIComponent(slug)}`
}
