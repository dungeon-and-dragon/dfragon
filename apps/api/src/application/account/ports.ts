import type { DiscordProfile } from '#domain/account/index.js'

export interface DiscordOAuth {
  authorizeUrl(state: string, codeVerifier: string): string
  fetchProfile(code: string, codeVerifier: string): Promise<DiscordProfile>
}

export interface AccountTokens {
  random(): string
  hash(token: string): string
}
