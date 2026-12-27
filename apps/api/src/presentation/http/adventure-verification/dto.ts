import { z } from 'zod'
import {
  type VerificationChallenge,
  verificationItemId
} from '#domain/adventure-verification/index.js'

const accountId = /^[1-9][0-9]{0,18}$/
const verificationId = z.uuidv4()

export const startVerificationInput = z.union([
  z.strictObject({
    accountId: z.string().regex(accountId),
    adventureName: z.string().trim().min(1).max(40)
  }),
  z.strictObject({
    accountId: z.string().regex(accountId),
    adventureId: z
      .string()
      .regex(accountId)
      .transform(BigInt)
      .refine((id) => id <= 9_223_372_036_854_775_807n)
  })
])

export const confirmVerificationInput = z.object({
  accountId: z.string().regex(accountId),
  characterName: z.string().trim().min(1).max(24).optional()
})

export function readVerificationId(id: string) {
  const parsed = verificationId.safeParse(id)
  if (parsed.success) {
    return parsed.data
  }

  return null
}

export function toChallengeResponse(challenge: VerificationChallenge | null) {
  if (challenge === null) {
    return null
  }

  const { id, serverId, jobName, fame, slotId, expiresAt, attemptCount, lastAttemptAt } = challenge
  const itemId = verificationItemId(slotId, challenge.equipmentSnapshot)

  if (itemId === null) {
    return null
  }

  const remainingAttempts = 10 - attemptCount
  const nextAttemptAt =
    lastAttemptAt !== null && remainingAttempts > 0
      ? new Date(lastAttemptAt.getTime() + 10_000).toISOString()
      : null

  return {
    id,
    serverId,
    characterId: challenge.characterId,
    characterName: challenge.characterName,
    jobName,
    fame,
    slotId,
    itemId,
    expiresAt: expiresAt.toISOString(),
    remainingAttempts,
    nextAttemptAt
  }
}
