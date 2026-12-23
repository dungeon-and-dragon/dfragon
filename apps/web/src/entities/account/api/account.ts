import { z } from 'zod'
import { BROWSER_API_PATH } from '#shared/api/dfragon-api'
import { accountRequest } from './account-request'

const internalPath = z.string().refine((value) => {
  const base = 'https://dfragon.invalid'
  const target = URL.parse(value, base)

  return (
    value.startsWith('/') &&
    !value.startsWith('//') &&
    target?.origin === base &&
    !target.pathname.startsWith('//')
  )
})

const HTTPS_PROTOCOL = /^https$/
const profileSchema = z.object({
  username: z.string(),
  displayName: z.string(),
  avatarUrl: z.url({ protocol: HTTPS_PROTOCOL }).nullable()
})
const accountSchema = profileSchema.extend({ id: z.string() })
const sessionSchema = z.object({ account: accountSchema.nullable() })
const returnSchema = z.object({ returnTo: internalPath })
const consentSchema = returnSchema.extend({ signupId: z.string(), profile: profileSchema })

export type AccountProfile = z.infer<typeof profileSchema>
export type Account = z.infer<typeof accountSchema>
export type PendingConsent = z.infer<typeof consentSchema>

export function discordLoginHref(returnTo: string): string {
  const query = new URLSearchParams({ returnTo })

  return `${BROWSER_API_PATH}/auth/discord/start?${query}`
}

export function readAccountSession(signal: AbortSignal) {
  return accountRequest('/auth/session', sessionSchema, { signal })
}

export function readPendingConsent(signal: AbortSignal) {
  return accountRequest('/auth/consent', consentSchema, { signal })
}

export function submitConsent(signupId: string, accepted: boolean) {
  if (!accepted) {
    return accountRequest('/auth/consent/cancel', returnSchema, { json: { signupId } })
  }

  return accountRequest('/auth/consent', returnSchema, {
    json: { signupId, termsAccepted: true, privacyAcknowledged: true }
  })
}

export function logoutAccount(accountId: string) {
  return accountRequest('/auth/logout', z.undefined(), { json: { accountId } })
}

export function deleteAccount(accountId: string) {
  return accountRequest('/auth/account/delete', z.undefined(), { json: { accountId } })
}
