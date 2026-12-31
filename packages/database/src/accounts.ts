import { endAdventureOwnership } from './adventure-identity.js'
import type { DatabaseClient } from './client.js'
import type { Prisma } from './generated/prisma/client.js'

interface DiscordProfile {
  discordUserId: string
  username: string
  displayName: string
  avatarUrl: string | null
}

interface LoginRequest {
  state: string
  codeVerifier: string
  returnTo: string
}

interface PendingSignup extends DiscordProfile {
  returnTo: string
}

interface AccountSession {
  tokenHash: string
  expiresAt: Date
}

async function consumeSignup(
  client: Prisma.TransactionClient,
  tokenHash: string,
  now: Date
): Promise<PendingSignup | null> {
  const [signup] = await client.$queryRaw<PendingSignup[]>`
    DELETE FROM discord_pending_signups
    WHERE token_hash = ${tokenHash} AND expires_at > ${now}
    RETURNING discord_user_id AS "discordUserId", username, display_name AS "displayName",
      avatar_url AS "avatarUrl", return_to AS "returnTo"
  `

  if (signup === undefined) {
    return null
  }

  return signup
}

export function createDatabaseAccountStore(client: DatabaseClient) {
  return {
    async saveLoginRequest(tokenHash: string, login: LoginRequest, now: Date, expiresAt: Date) {
      await client.$transaction([
        client.discordLoginRequest.deleteMany({ where: { expiresAt: { lte: now } } }),
        client.discordPendingSignup.deleteMany({ where: { expiresAt: { lte: now } } }),
        client.accountSession.deleteMany({ where: { expiresAt: { lte: now } } }),
        client.discordLoginRequest.create({ data: { tokenHash, ...login, expiresAt } })
      ])
    },

    async consumeLoginRequest(tokenHash: string, state: string, now: Date) {
      const [login] = await client.$queryRaw<LoginRequest[]>`
        DELETE FROM discord_login_requests
        WHERE token_hash = ${tokenHash} AND state = ${state} AND expires_at > ${now}
        RETURNING state, code_verifier AS "codeVerifier", return_to AS "returnTo"
      `

      if (login === undefined) {
        return null
      }

      return login
    },

    async loginExistingAccount(profile: DiscordProfile, session: AccountSession) {
      const { discordUserId, ...display } = profile

      return client.$transaction(async (transaction) => {
        const [account] = await transaction.account.updateManyAndReturn({
          where: { discordUserId },
          data: display,
          select: { id: true }
        })
        if (account === undefined) {
          return false
        }
        await transaction.accountSession.create({ data: { ...session, accountId: account.id } })

        return true
      })
    },

    async savePendingSignup(tokenHash: string, signup: PendingSignup, expiresAt: Date) {
      await client.discordPendingSignup.create({ data: { tokenHash, ...signup, expiresAt } })
    },

    findPendingSignup(tokenHash: string, now: Date) {
      return client.discordPendingSignup.findUnique({
        where: { tokenHash, expiresAt: { gt: now } },
        select: {
          discordUserId: true,
          username: true,
          displayName: true,
          avatarUrl: true,
          returnTo: true
        }
      })
    },

    async cancelSignup(tokenHash: string, now: Date) {
      const signup = await consumeSignup(client, tokenHash, now)

      if (signup === null) {
        return null
      }

      return signup.returnTo
    },

    completeSignup(tokenHash: string, now: Date, session: AccountSession) {
      return client.$transaction(async (transaction) => {
        const signup = await consumeSignup(transaction, tokenHash, now)
        if (signup === null) {
          return null
        }
        const { returnTo, discordUserId, ...display } = signup
        const account = await transaction.account.upsert({
          where: { discordUserId },
          create: {
            discordUserId,
            ...display,
            termsAcceptedAt: now,
            privacyAcknowledgedAt: now
          },
          update: display,
          select: { id: true }
        })
        await transaction.accountSession.create({ data: { ...session, accountId: account.id } })

        return returnTo
      })
    },

    async refreshSession(
      tokenHash: string,
      now: Date,
      expiresAt: Date,
      expectedAccountId?: string
    ) {
      const accountId = expectedAccountId ?? null
      const [account] = await client.$queryRaw<
        { id: bigint; username: string; displayName: string; avatarUrl: string | null }[]
      >`
        WITH refreshed AS (
          UPDATE account_sessions
          SET expires_at = GREATEST(account_sessions.expires_at, ${expiresAt})
          WHERE token_hash = ${tokenHash} AND expires_at > ${now}
            AND (${accountId}::text IS NULL OR account_id::text = ${accountId})
          RETURNING account_id
        )
        SELECT accounts.id, username, display_name AS "displayName", avatar_url AS "avatarUrl"
        FROM refreshed JOIN accounts ON accounts.id = refreshed.account_id
      `

      if (account === undefined) {
        return null
      }

      return account
    },

    async revokeSession(tokenHash: string, accountId: string, now: Date) {
      const deleted = await client.$executeRaw`
        DELETE FROM account_sessions
        WHERE token_hash = ${tokenHash} AND account_id::text = ${accountId} AND expires_at > ${now}
      `

      return deleted === 1
    },

    deleteAccount(tokenHash: string, accountId: string, now: Date) {
      return client.$transaction(async (transaction) => {
        const [account] = await transaction.$queryRaw<{ id: bigint; discordUserId: string }[]>`
          SELECT accounts.id, discord_user_id AS "discordUserId"
          FROM accounts, account_sessions
          WHERE account_sessions.account_id = accounts.id
            AND accounts.id::text = ${accountId}
            AND account_sessions.token_hash = ${tokenHash}
            AND account_sessions.expires_at > ${now}
          FOR UPDATE OF accounts, account_sessions
        `
        if (account === undefined) {
          return false
        }
        // 계정 삭제로 소유권이 사라질 때도 연동 해제와 같은 순서로 모험단을 잠근다.
        const owned = await transaction.$queryRaw<{ id: bigint }[]>`
          SELECT a.id FROM adventures a JOIN adventure_owners o ON o.adventure_id = a.id
          WHERE o.account_id = ${account.id} ORDER BY a.id FOR UPDATE OF a, o
        `
        for (const { id } of owned) {
          await endAdventureOwnership(transaction, id)
        }
        await transaction.account.delete({ where: { id: account.id } })
        await transaction.discordPendingSignup.deleteMany({
          where: { discordUserId: account.discordUserId }
        })

        return true
      })
    }
  }
}
