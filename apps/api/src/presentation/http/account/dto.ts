import { z } from 'zod'
import type { Account, AccountProfile } from '#domain/account/index.js'

const accountToken = /^[A-Za-z0-9_-]{43}$/
const accountId = /^[1-9][0-9]{0,18}$/

export const signupInput = z.object({ signupId: z.string().regex(accountToken) })

export const consentInput = signupInput.extend({
  termsAccepted: z.literal(true),
  privacyAcknowledged: z.literal(true)
})

export const deleteAccountInput = z.object({ accountId: z.string().regex(accountId) })

export function isAccountToken(value: string | undefined): value is string {
  return value !== undefined && accountToken.test(value)
}

function isInvalidReturnCharacter(character: string) {
  const code = character.charCodeAt(0)

  return code <= 0x20 || code === 0x7f || character === '\\'
}

export function readReturnTo(value: string, origin: string): string | null {
  if (
    value.length > 2048 ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    Array.from(value).some(isInvalidReturnCharacter)
  ) {
    return null
  }
  const target = new URL(value, origin)
  if (target.origin !== origin || target.pathname.startsWith('//')) {
    return null
  }

  return `${target.pathname}${target.search}${target.hash}`
}

export function readDiscordCallback(url: string) {
  const { searchParams } = new URL(url)
  const [state] = searchParams.getAll('state')
  const [code] = searchParams.getAll('code')
  const [error] = searchParams.getAll('error')
  const [issuer] = searchParams.getAll('iss')
  if (
    ['state', 'code', 'error', 'iss'].some((key) => searchParams.getAll(key).length > 1) ||
    !isAccountToken(state) ||
    issuer !== 'https://discord.com'
  ) {
    return null
  }

  if (code !== undefined && code.length > 0 && code.length <= 2048 && error === undefined) {
    return { state, code }
  }

  if (code === undefined && error === 'access_denied') {
    return { state, code: null }
  }

  return null
}

export function toProfileResponse({ username, displayName, avatarUrl }: AccountProfile) {
  return { username, displayName, avatarUrl }
}

export function toAccountResponse(account: Account) {
  return { id: account.id.toString(), ...toProfileResponse(account) }
}
