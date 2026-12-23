import { createHash, randomBytes } from 'node:crypto'
import { z } from 'zod'
import type { AccountTokens, DiscordOAuth } from '#application/account/ports.js'
import { AccountFailure } from '#domain/account/index.js'

const DISCORD_AUTHORIZE_URL = 'https://discord.com/oauth2/authorize'
const DISCORD_API = 'https://discord.com/api/v10'
const REQUEST_TIMEOUT_MS = 10_000
const discordUserId = /^[0-9]{1,20}$/
const discordAvatarHash = /^(a_)?[0-9a-f]{32}$/

const tokenPayload = z.object({
  token_type: z.string().refine((type) => type.toLowerCase() === 'bearer'),
  access_token: z.string().min(1)
})

const userPayload = z.object({
  id: z.string().regex(discordUserId),
  username: z.string().min(1).max(32),
  // Discord 표시 이름의 emoji는 JavaScript 문자열에서 두 code unit으로 표현될 수 있다.
  global_name: z.string().min(1).max(64).nullish(),
  avatar: z.string().regex(discordAvatarHash).nullable()
})

export interface DiscordOAuthConfiguration {
  readonly clientId: string
  readonly clientSecret: string
  readonly redirectUri: string
}

export const accountTokens: AccountTokens = {
  random: () => randomBytes(32).toString('base64url'),
  hash: (token) => createHash('sha256').update(token).digest('base64url')
}

export function createDiscordOAuth(
  config: DiscordOAuthConfiguration,
  request: typeof fetch = fetch
): DiscordOAuth {
  const { clientId, clientSecret, redirectUri } = config
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64')

  async function fetchJson(url: string, init: RequestInit): Promise<unknown> {
    const response = await request(`${DISCORD_API}${url}`, {
      ...init,
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    })
    if (!response.ok) {
      throw new AccountFailure('discord')
    }

    return response.json()
  }

  return {
    authorizeUrl(state, codeVerifier) {
      const url = new URL(DISCORD_AUTHORIZE_URL)
      url.search = new URLSearchParams({
        client_id: clientId,
        response_type: 'code',
        scope: 'identify',
        prompt: 'none',
        redirect_uri: redirectUri,
        state,
        code_challenge: accountTokens.hash(codeVerifier),
        code_challenge_method: 'S256'
      }).toString()

      return url.href
    },

    async fetchProfile(code, codeVerifier) {
      try {
        const { access_token: accessToken } = tokenPayload.parse(
          await fetchJson('/oauth2/token', {
            method: 'POST',
            headers: { Authorization: `Basic ${basic}` },
            body: new URLSearchParams({
              grant_type: 'authorization_code',
              redirect_uri: redirectUri,
              code,
              code_verifier: codeVerifier
            })
          })
        )
        const { id, username, global_name, avatar } = userPayload.parse(
          await fetchJson('/users/@me', {
            headers: { Authorization: `Bearer ${accessToken}` }
          })
        )
        const displayName = global_name ?? username
        const avatarUrl =
          avatar !== null ? `https://cdn.discordapp.com/avatars/${id}/${avatar}.png` : null

        return { discordUserId: id, username, displayName, avatarUrl }
      } catch {
        throw new AccountFailure('discord')
      }
    }
  }
}
