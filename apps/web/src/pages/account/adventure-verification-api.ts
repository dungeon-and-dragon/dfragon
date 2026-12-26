import { z } from 'zod'
import { AccountRequestError, accountErrorMessage, accountRequest } from '#entities/account'
import { characterIdentitySchema } from '#entities/character'

const path = '/account/adventure-verifications'
const ISSUE_TIMEOUT_MS = 120_000
const challengeSchema = z.object({
  id: z.uuidv4(),
  ...characterIdentitySchema.shape,
  characterName: z.string().min(1),
  itemId: z.string().min(1),
  jobName: z.string(),
  fame: z.number().nonnegative(),
  slotId: z.string(),
  expiresAt: z.iso.datetime(),
  remainingAttempts: z.int().min(0).max(10),
  nextAttemptAt: z.iso.datetime().nullable()
})
const challengeResponse = z.object({ challenge: challengeSchema })
const successResponse = z.object({ adventureId: z.string(), adventureName: z.string() })

export type Challenge = z.infer<typeof challengeSchema>
export type VerifiedAdventure = z.infer<typeof successResponse>

export function issueVerification(
  accountId: string,
  selection: { adventureName: string } | { adventureId: string },
  signal: AbortSignal
) {
  return accountRequest(path, challengeResponse, {
    json: { accountId, ...selection },
    signal,
    timeout: ISSUE_TIMEOUT_MS
  })
}

export function confirmVerification(accountId: string, challengeId: string, signal: AbortSignal) {
  return accountRequest(`${path}/${encodeURIComponent(challengeId)}/confirm`, successResponse, {
    json: { accountId },
    signal
  })
}

export function verificationFailure(error: unknown) {
  const message = accountErrorMessage(error)
  if (!(error instanceof AccountRequestError)) {
    return { message, code: null, challenge: null, retryAt: 0 }
  }
  const payload = challengeResponse.safeParse(error.body)
  const challenge = payload.data?.challenge ?? null
  const retryAt = error.retryAfter !== null ? Date.now() + error.retryAfter * 1000 : 0

  return {
    message,
    code: error.code,
    challenge,
    retryAt
  }
}

export type VerificationFailure = ReturnType<typeof verificationFailure>
