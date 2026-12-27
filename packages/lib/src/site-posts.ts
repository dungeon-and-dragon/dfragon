import { marked } from 'marked'
import { z } from 'zod'

export const SITE_TOOL_PATHS = [
  '/',
  '/find',
  '/soul-prices',
  '/lab/enchants',
  '/lab/auction-orbs',
  '/lab/epic-souls',
  '/lab/multisearch',
  '/simulator'
] as const
export const SITE_ANALYSIS_KEYS = ['forest-band'] as const
export const SITE_POST_SLUG = /^[a-z0-9가-힣]+(?:-[a-z0-9가-힣]+)*$/
export const sitePostKind = z.enum(['blog', 'notice'])
export const sitePostFields = z.strictObject({
  kind: sitePostKind,
  slug: z.string().max(200).regex(SITE_POST_SLUG),
  title: z.string().trim().min(1).max(160),
  summary: z.string().trim().min(1).max(500),
  publishedAt: z.iso.datetime({ offset: true }),
  sortOrder: z.int32(),
  category: z.enum(['tool', 'update', 'stats']).nullable(),
  toolPath: z.enum(SITE_TOOL_PATHS).nullable(),
  baselineDate: z.iso.date().nullable(),
  analysisKey: z.enum(SITE_ANALYSIS_KEYS).nullable()
})
export const sitePostSummary = sitePostFields.extend({ hasBody: z.boolean() })
export const sitePostDetail = sitePostFields.extend({ bodyMarkdown: z.string() })
export type SitePostSummary = z.infer<typeof sitePostSummary>
export type SitePostDetail = z.infer<typeof sitePostDetail>

const WEB_LINK = /^https?:\/\/[^/]/i
const UNSAFE_URL_CHAR = /[\s\\\p{Cc}]/u
const WEB_PROTOCOL = /^https?$/
const webUrl = z.url({ protocol: WEB_PROTOCOL })

export function isSitePostLink(href: string): boolean {
  if (UNSAFE_URL_CHAR.test(href)) {
    return false
  }

  if (href.startsWith('#') || (href.startsWith('/') && !href.startsWith('//'))) {
    return true
  }

  return WEB_LINK.test(href) && webUrl.safeParse(href).success
}

export function parseSiteMarkdown(source: string) {
  const tokens = marked.lexer(source)
  let valid = true

  marked.walkTokens(tokens, (token) => {
    if ((token.type === 'link' || token.type === 'image') && !isSitePostLink(token.href)) {
      valid = false
    }
  })

  return { tokens, valid }
}

export type { Token as MarkdownToken, Tokens as MarkdownTokens } from 'marked'
