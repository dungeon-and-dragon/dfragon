export const NEW_TAB_LINK = { target: '_blank', rel: 'noopener noreferrer' } as const

export function isMultisearchPath(pathname: string): boolean {
  const path = pathname.toLowerCase()

  return path === '/lab/multisearch' || path === '/lab/multisearch/'
}
