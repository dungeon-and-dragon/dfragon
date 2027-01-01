import type { SimulatorPresetScope, SimulatorPresetSlot } from '@dfragon/database'
import type { SimulatorPresetChanges } from '#domain/equipment-simulation/index.js'
import type { Account, DiscordProfile } from '#domain/account/index.js'

export interface DiscordLogin {
  readonly state: string
  readonly codeVerifier: string
  readonly returnTo: string
}

export interface PendingSignup extends DiscordProfile {
  readonly returnTo: string
}

export interface AccountSession {
  readonly tokenHash: string
  readonly expiresAt: Date
}

export interface AccountRepository {
  saveLoginRequest(
    tokenHash: string,
    login: DiscordLogin,
    now: Date,
    expiresAt: Date
  ): Promise<void>
  consumeLoginRequest(tokenHash: string, state: string, now: Date): Promise<DiscordLogin | null>
  loginExistingAccount(profile: DiscordProfile, session: AccountSession): Promise<boolean>
  savePendingSignup(tokenHash: string, signup: PendingSignup, expiresAt: Date): Promise<void>
  findPendingSignup(tokenHash: string, now: Date): Promise<PendingSignup | null>
  cancelSignup(tokenHash: string, now: Date): Promise<string | null>
  completeSignup(tokenHash: string, now: Date, session: AccountSession): Promise<string | null>
  refreshSession(
    tokenHash: string,
    now: Date,
    expiresAt: Date,
    expectedAccountId?: string
  ): Promise<Account | null>
  revokeSession(tokenHash: string, accountId: string, now: Date): Promise<boolean>
  deleteAccount(tokenHash: string, accountId: string, now: Date): Promise<boolean>
}

export interface SimulatorPresetRepository {
  list(scope: SimulatorPresetScope): Promise<
    {
      slotNo: number
      name: string | null
      changes: unknown
      updatedAt: Date
    }[]
  >
  save(
    slot: SimulatorPresetSlot,
    changes: SimulatorPresetChanges,
    name?: string | null
  ): Promise<void>
  rename(slot: SimulatorPresetSlot, name: string | null): Promise<boolean>
  delete(slot: SimulatorPresetSlot): Promise<boolean>
}
