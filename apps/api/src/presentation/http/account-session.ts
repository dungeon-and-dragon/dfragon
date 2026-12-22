import type { AccessLogEnv } from '@dfragon/http-server'
import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { type AccountService, SESSION_MAX_AGE_SECONDS } from '#application/account/index.js'

export const SESSION_COOKIE = '__Host-dfragon-session'
export const accountCookieOptions = {
  path: '/',
  secure: true,
  httpOnly: true,
  sameSite: 'Lax'
} as const

const accountToken = /^[A-Za-z0-9_-]{43}$/

export function isAccountToken(value: string | undefined): value is string {
  return value !== undefined && accountToken.test(value)
}

export function readAccountCookie(c: Context<AccessLogEnv>, name: string) {
  const token = getCookie(c, name)
  if (isAccountToken(token)) {
    return token
  }

  return undefined
}

export function writeAccountCookie(
  c: Context<AccessLogEnv>,
  name: string,
  token: string,
  maxAge: number
) {
  setCookie(c, name, token, { ...accountCookieOptions, maxAge })
}

export async function authenticateAccount(c: Context<AccessLogEnv>, service: AccountService) {
  const token = readAccountCookie(c, SESSION_COOKIE)
  if (token === undefined) {
    return null
  }
  const account = await service.authenticate(token)
  if (account === null) {
    deleteCookie(c, SESSION_COOKIE, accountCookieOptions)

    return null
  }
  writeAccountCookie(c, SESSION_COOKIE, token, SESSION_MAX_AGE_SECONDS)

  return account
}
