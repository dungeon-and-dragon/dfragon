import type { AccountProfile } from '#entities/account'

export function profileName(profile: AccountProfile): string {
  return profile.displayName || profile.username
}
