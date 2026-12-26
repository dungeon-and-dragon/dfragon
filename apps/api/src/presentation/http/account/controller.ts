import { type AccessLogEnv, recordAccessLogErrorCode } from '@dfragon/http-server'
import { type Context, Hono } from 'hono'
import { deleteCookie } from 'hono/cookie'
import {
  type AccountService,
  LOGIN_MAX_AGE_SECONDS,
  SESSION_MAX_AGE_SECONDS
} from '#application/account/index.js'
import { AccountFailure } from '#domain/account/index.js'
import {
  SESSION_COOKIE,
  accountCookieOptions,
  readAccountCookie,
  writeAccountCookie
} from '#presentation/http/account-session.js'
import {
  consentInput,
  accountRequestInput,
  readDiscordCallback,
  readReturnTo,
  signupInput,
  toAccountResponse,
  toProfileResponse
} from './dto.js'

const OAUTH_COOKIE = '__Host-dfragon-discord-login'
const SIGNUP_COOKIE = '__Host-dfragon-signup'
const CONSENT_PATH = '/account/consent'

const failureResponses = {
  invalidCallback: [400, 'INVALID_DISCORD_CALLBACK', 'Discord 로그인을 다시 시작해 주세요.'],
  invalidConsent: [400, 'INVALID_SIGNUP_CONSENT', '가입 동의 절차를 다시 시작해 주세요.'],
  unauthenticated: [401, 'ACCOUNT_SESSION_REQUIRED', 'Discord로 로그인해 주세요.'],
  discord: [502, 'DISCORD_OAUTH_FAILED', 'Discord에 연결하지 못했습니다. 다시 시도해 주세요.']
} as const

export class AccountController {
  constructor(
    private readonly service: AccountService,
    private readonly webOrigin: string
  ) {}

  routes(): Hono<AccessLogEnv> {
    const routes = new Hono<AccessLogEnv>()
    routes.use('*', async (c, next) => {
      c.header('Cache-Control', 'no-store')
      c.header('Referrer-Policy', 'no-referrer')
      if (c.req.method === 'HEAD') {
        return c.notFound()
      }

      if (c.req.method !== 'GET' && c.req.header('Origin') !== this.webOrigin) {
        recordAccessLogErrorCode(c, 'ACCOUNT_ORIGIN_REQUIRED')

        return c.json({ error: { code: 'ACCOUNT_ORIGIN_REQUIRED' } }, 403)
      }

      await next()
    })
    routes.onError((error, c) => {
      const response =
        error instanceof AccountFailure
          ? failureResponses[error.kind]
          : ([500, 'INTERNAL_SERVER_ERROR', '계정 요청을 처리하지 못했습니다.'] as const)
      const [status, code, message] = response
      recordAccessLogErrorCode(c, code)

      return c.json({ error: { code, message } }, status)
    })

    routes.get('/discord/start', async (c) => {
      const returnTo = readReturnTo(c.req.query('returnTo') ?? '/', this.webOrigin)
      if (returnTo === null) {
        recordAccessLogErrorCode(c, 'INVALID_LOGIN_RETURN_TO')

        return c.json({ error: { code: 'INVALID_LOGIN_RETURN_TO' } }, 400)
      }
      const { token, location } = await this.service.startLogin(returnTo)
      writeAccountCookie(c, OAUTH_COOKIE, token, LOGIN_MAX_AGE_SECONDS)

      return c.redirect(location)
    })

    routes.get('/discord/callback', async (c) => {
      const token = readAccountCookie(c, OAUTH_COOKIE)
      const callback = readDiscordCallback(c.req.url)
      if (token === undefined || callback === null) {
        throw new AccountFailure('invalidCallback')
      }
      const result = await this.service.finishLogin(token, callback.state, callback.code)
      deleteCookie(c, OAUTH_COOKIE, accountCookieOptions)
      if (result.kind === 'consentRequired') {
        writeAccountCookie(c, SIGNUP_COOKIE, result.token, LOGIN_MAX_AGE_SECONDS)

        return c.redirect(this.webLocation(CONSENT_PATH), 303)
      }

      if (result.kind === 'signedIn') {
        deleteCookie(c, SIGNUP_COOKIE, accountCookieOptions)
        writeAccountCookie(c, SESSION_COOKIE, result.token, SESSION_MAX_AGE_SECONDS)
      }

      return c.redirect(this.webLocation(result.returnTo), 303)
    })

    routes.get('/consent', async (c) => {
      const { signupId, signup } = await this.service.pendingSignup(this.signupToken(c))
      const profile = toProfileResponse(signup)

      return c.json({ signupId, profile, returnTo: signup.returnTo })
    })

    routes.post('/consent', async (c) => {
      const input = consentInput.safeParse(await c.req.json().catch(() => null))
      if (!input.success) {
        throw new AccountFailure('invalidConsent')
      }
      const { token, returnTo } = await this.service.confirmSignup(
        this.signupToken(c),
        input.data.signupId
      )
      deleteCookie(c, SIGNUP_COOKIE, accountCookieOptions)
      writeAccountCookie(c, SESSION_COOKIE, token, SESSION_MAX_AGE_SECONDS)

      return c.json({ returnTo })
    })

    routes.post('/consent/cancel', async (c) => {
      const input = signupInput.safeParse(await c.req.json().catch(() => null))
      if (!input.success) {
        throw new AccountFailure('invalidConsent')
      }
      const returnTo = await this.service.cancelSignup(this.signupToken(c), input.data.signupId)
      deleteCookie(c, SIGNUP_COOKIE, accountCookieOptions)

      return c.json({ returnTo })
    })

    routes.get('/session', async (c) => {
      const token = readAccountCookie(c, SESSION_COOKIE)
      if (token === undefined) {
        return c.json({ account: null })
      }
      const account = await this.service.authenticate(token)
      if (account === null) {
        deleteCookie(c, SESSION_COOKIE, accountCookieOptions)

        return c.json({ account: null })
      }
      writeAccountCookie(c, SESSION_COOKIE, token, SESSION_MAX_AGE_SECONDS)
      const accountResponse = toAccountResponse(account)

      return c.json({ account: accountResponse })
    })

    routes.post('/logout', async (c) => {
      const token = readAccountCookie(c, SESSION_COOKIE)
      if (token === undefined) {
        throw new AccountFailure('unauthenticated')
      }
      const input = accountRequestInput.safeParse(await c.req.json().catch(() => null))
      if (!input.success) {
        recordAccessLogErrorCode(c, 'INVALID_ACCOUNT_REQUEST')

        return c.json({ error: { code: 'INVALID_ACCOUNT_REQUEST' } }, 400)
      }
      await this.service.logout(token, input.data.accountId)

      return c.body(null, 204)
    })

    routes.post('/account/delete', async (c) => {
      const token = readAccountCookie(c, SESSION_COOKIE)
      if (token === undefined) {
        throw new AccountFailure('unauthenticated')
      }
      const input = accountRequestInput.safeParse(await c.req.json().catch(() => null))
      if (!input.success) {
        recordAccessLogErrorCode(c, 'INVALID_ACCOUNT_REQUEST')

        return c.json({ error: { code: 'INVALID_ACCOUNT_REQUEST' } }, 400)
      }
      await this.service.deleteAccount(token, input.data.accountId)

      return c.body(null, 204)
    })

    return routes
  }

  private signupToken(c: Context<AccessLogEnv>) {
    const token = readAccountCookie(c, SIGNUP_COOKIE)
    if (token === undefined) {
      throw new AccountFailure('invalidConsent')
    }

    return token
  }

  private webLocation(path: string): string {
    return `${this.webOrigin}${path}`
  }
}
