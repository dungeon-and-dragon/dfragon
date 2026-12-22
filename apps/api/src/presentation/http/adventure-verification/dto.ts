import { z } from 'zod'
import type { VerificationChallenge } from '#domain/adventure-verification/index.js'

const accountId = /^[1-9][0-9]{0,18}$/
const verificationId = z.uuidv4()

export const startVerificationInput = z.object({
  accountId: z.string().regex(accountId),
  adventureName: z.string().trim().min(1).max(40)
})

export const confirmVerificationInput = z.object({
  accountId: z.string().regex(accountId),
  characterName: z.string().trim().min(1).max(24)
})

export function readVerificationId(id: string) {
  const parsed = verificationId.safeParse(id)
  if (parsed.success) {
    return parsed.data
  }

  return null
}

export function toChallengeResponse(challenge: VerificationChallenge) {
  const { id, serverId, jobName, fame, slotId, expiresAt, attemptCount, lastAttemptAt } = challenge
  const remainingAttempts = 10 - attemptCount
  const nextAttemptAt =
    lastAttemptAt !== null && remainingAttempts > 0
      ? new Date(lastAttemptAt.getTime() + 10_000).toISOString()
      : null

  return {
    id,
    serverId,
    jobName,
    fame,
    slotId,
    expiresAt: expiresAt.toISOString(),
    remainingAttempts,
    nextAttemptAt
  }
}
