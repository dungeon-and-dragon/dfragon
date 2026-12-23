import { AccountFailure } from '#domain/account/index.js'
import type { AccountTokens, DiscordOAuth } from './ports.js'
import type { AccountRepository } from './repository.js'

export const LOGIN_MAX_AGE_SECONDS = 10 * 60
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60

function expiration(now: Date, seconds: number) {
  return new Date(now.getTime() + seconds * 1000)
}

export class AccountService {
  constructor(
    private readonly repository: AccountRepository,
    private readonly discord: DiscordOAuth,
    private readonly tokens: AccountTokens,
    private readonly now = () => new Date()
  ) {}

  async startLogin(returnTo: string) {
    const token = this.tokens.random()
    const state = this.tokens.random()
    const codeVerifier = this.tokens.random()
    const now = this.now()
    await this.repository.saveLoginRequest(
      this.tokens.hash(token),
      { state, codeVerifier, returnTo },
      now,
      expiration(now, LOGIN_MAX_AGE_SECONDS)
    )
    const location = this.discord.authorizeUrl(state, codeVerifier)

    return { token, location }
  }

  async finishLogin(token: string, state: string, code: string | null) {
    const request = await this.repository.consumeLoginRequest(
      this.tokens.hash(token),
      state,
      this.now()
    )
    if (request === null) {
      throw new AccountFailure('invalidCallback')
    }
    const { returnTo, codeVerifier } = request
    if (code === null) {
      return { kind: 'cancelled', returnTo } as const
    }
    const profile = await this.discord.fetchProfile(code, codeVerifier)
    const sessionToken = this.tokens.random()
    const now = this.now()
    const session = this.session(sessionToken, now)
    if (await this.repository.loginExistingAccount(profile, session)) {
      return { kind: 'signedIn', returnTo, token: sessionToken } as const
    }

    const signupToken = this.tokens.random()
    await this.repository.savePendingSignup(
      this.tokens.hash(signupToken),
      { ...profile, returnTo },
      expiration(now, LOGIN_MAX_AGE_SECONDS)
    )

    return { kind: 'consentRequired', token: signupToken } as const
  }

  async pendingSignup(token: string) {
    const signup = await this.repository.findPendingSignup(this.tokens.hash(token), this.now())
    if (signup === null) {
      throw new AccountFailure('invalidConsent')
    }

    const signupId = this.signupId(token)

    return { signupId, signup }
  }

  async confirmSignup(token: string, signupId: string) {
    this.requireSignupId(token, signupId)
    const sessionToken = this.tokens.random()
    const now = this.now()
    const returnTo = await this.repository.completeSignup(
      this.tokens.hash(token),
      now,
      this.session(sessionToken, now)
    )
    if (returnTo === null) {
      throw new AccountFailure('invalidConsent')
    }

    return { returnTo, token: sessionToken }
  }

  async cancelSignup(token: string, signupId: string) {
    this.requireSignupId(token, signupId)
    const returnTo = await this.repository.cancelSignup(this.tokens.hash(token), this.now())
    if (returnTo === null) {
      throw new AccountFailure('invalidConsent')
    }

    return returnTo
  }

  async authenticate(token: string, expectedAccountId?: string) {
    const now = this.now()
    const { tokenHash, expiresAt } = this.session(token, now)

    return this.repository.refreshSession(tokenHash, now, expiresAt, expectedAccountId)
  }

  async logout(token: string, accountId: string) {
    if (!(await this.repository.revokeSession(this.tokens.hash(token), accountId, this.now()))) {
      throw new AccountFailure('unauthenticated')
    }
  }

  async deleteAccount(token: string, accountId: string) {
    if (!(await this.repository.deleteAccount(this.tokens.hash(token), accountId, this.now()))) {
      throw new AccountFailure('unauthenticated')
    }
  }

  private signupId(token: string): string {
    return this.tokens.hash(`signup:${token}`)
  }

  private requireSignupId(token: string, signupId: string): void {
    if (this.signupId(token) !== signupId) {
      throw new AccountFailure('invalidConsent')
    }
  }

  private session(token: string, now: Date) {
    const tokenHash = this.tokens.hash(token)
    const expiresAt = expiration(now, SESSION_MAX_AGE_SECONDS)

    return { tokenHash, expiresAt }
  }
}
