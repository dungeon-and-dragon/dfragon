export interface AccountProfile {
  readonly username: string
  readonly displayName: string
  readonly avatarUrl: string | null
}

export interface DiscordProfile extends AccountProfile {
  readonly discordUserId: string
}

export interface Account extends AccountProfile {
  readonly id: bigint
}
