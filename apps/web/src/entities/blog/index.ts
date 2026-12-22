import type { LinkProps } from '@tanstack/react-router'
import type { ReactNode } from 'react'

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
    sections: readonly Readonly<{ id: string; title: string; body: ReactNode }>[]
  }>

export const publishedBlogPosts: readonly BlogPost[] = []

export function blogPostPath(slug: string): string {
  return `/blog/${encodeURIComponent(slug)}`
}
