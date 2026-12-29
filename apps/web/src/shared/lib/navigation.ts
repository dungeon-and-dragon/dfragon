export const NEW_TAB_LINK = { target: '_blank', rel: 'noopener noreferrer' } as const

export function isMultisearchPath(pathname: string): boolean {
  return pathname === '/lab/multisearch' || pathname === '/lab/multisearch/'
}
