import { type AccessLogEnv, recordAccessLogErrorCode } from '@dfragon/http-server'
import { type Context, Hono } from 'hono'
import type { AccountService } from '#application/account/index.js'
import type { AdventureVerificationService } from '#application/adventure-verification/index.js'
import { AdventureVerificationFailure } from '#domain/adventure-verification/index.js'
import { authenticateAccount } from '#presentation/http/account-session.js'
import { respondUnlessDisconnected } from '#presentation/http/disconnected-request.js'
import {
  confirmVerificationInput,
  readVerificationId,
  startVerificationInput,
  toChallengeResponse
} from './dto.js'

const failures = {
  alreadyOwned: [409, 'VERIFICATION_ALREADY_OWNED', '이미 연동한 모험단입니다.'],
  adventureNotFound: [
    404,
    'VERIFICATION_ADVENTURE_NOT_FOUND',
    '존재하지 않는 모험단입니다. 모험단명을 확인해 주세요.'
  ],
  identityChanged: [
    409,
    'VERIFICATION_IDENTITY_CHANGED',
    '모험단 정보가 달라졌습니다. 모험단명을 확인해 주세요.'
  ],
  accountMissing: [401, 'ACCOUNT_SESSION_REQUIRED', 'Discord로 로그인해 주세요.'],
  issueRateLimited: [
    429,
    'VERIFICATION_ISSUE_LIMIT',
    '인증 요청 한도를 모두 사용했습니다. 잠시 후 다시 시도해 주세요.'
  ],
  noCandidate: [
    409,
    'VERIFICATION_NO_CANDIDATE',
    '인증에 사용할 장비를 찾지 못했습니다. 모험단에 속한 캐릭터의 상세 정보를 새로고침한 뒤 다시 시도해 주세요.'
  ],
  noCombination: [
    409,
    'VERIFICATION_NO_COMBINATION',
    '다른 인증 요청이 장비 부위를 사용 중입니다. 잠시 후 다시 시도해 주세요.'
  ],
  equipmentUnavailable: [
    502,
    'VERIFICATION_EQUIPMENT_UNAVAILABLE',
    '장착 장비를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.'
  ],
  verificationMissing: [
    404,
    'VERIFICATION_REQUEST_NOT_FOUND',
    '사용할 수 있는 인증 요청이 없습니다.'
  ],
  attemptTooSoon: [429, 'VERIFICATION_ATTEMPT_TOO_SOON', '10초 간격으로 다시 확인할 수 있습니다.'],
  attemptsExhausted: [
    429,
    'VERIFICATION_ATTEMPTS_EXHAUSTED',
    '남은 확인 횟수가 없습니다. 인증 요청이 만료된 뒤 다시 시도해 주세요.'
  ],
  nameMismatch: [409, 'VERIFICATION_CHARACTER_NAME_MISMATCH', '캐릭터명이 일치하지 않습니다.'],
  equipmentMismatch: [
    409,
    'VERIFICATION_EQUIPMENT_MISMATCH',
    '지정한 장비 부위를 해제했는지 확인해 주세요.'
  ],
  ownershipLimit: [
    409,
    'VERIFICATION_OWNERSHIP_LIMIT',
    '한 계정에 모험단을 최대 10개까지 연동할 수 있습니다.'
  ]
} as const

function invalidRequest(c: Context<AccessLogEnv>) {
  const code = 'INVALID_VERIFICATION_REQUEST'
  recordAccessLogErrorCode(c, code)

  return c.json({ error: { code, message: '인증 요청을 확인해 주세요.' } }, 400)
}

export class AdventureVerificationController {
  constructor(
    private readonly service: AdventureVerificationService,
    private readonly accounts: AccountService,
    private readonly webOrigin: string,
    private readonly now = () => new Date()
  ) {}

  routes(): Hono<AccessLogEnv> {
    const routes = new Hono<AccessLogEnv>()
    routes.use('*', async (c, next) => {
      c.header('Cache-Control', 'no-store')
      if (c.req.method === 'POST' && c.req.header('Origin') !== this.webOrigin) {
        const code = 'ACCOUNT_ORIGIN_REQUIRED'
        recordAccessLogErrorCode(c, code)

        return c.json({ error: { code } }, 403)
      }

      await next()
    })
    routes.onError(async (error, c) => {
      if (error instanceof AdventureVerificationFailure) {
        const [status, code, message] = failures[error.kind]
        recordAccessLogErrorCode(c, code)
        if (error.retryAt !== undefined) {
          const seconds = Math.max(
            1,
            Math.ceil((error.retryAt.getTime() - this.now().getTime()) / 1000)
          )
          c.header('Retry-After', seconds.toString())
        }

        const challenge =
          error.challenge !== undefined
            ? toChallengeResponse(await this.service.currentChallenge(error.challenge))
            : null

        if (challenge !== null) {
          return c.json({ error: { code, message }, challenge }, status)
        }

        return c.json({ error: { code, message } }, status)
      }
      const code = 'INTERNAL_SERVER_ERROR'
      recordAccessLogErrorCode(c, code)

      return c.json({ error: { code, message: '모험단 인증 요청을 처리하지 못했습니다.' } }, 500)
    })

    routes.post('/', (c) =>
      respondUnlessDisconnected(c, async (signal) => {
        const input = startVerificationInput.safeParse(await c.req.json().catch(() => null))
        if (!input.success) {
          return invalidRequest(c)
        }
        const accountId = await this.requireAccount(c, input.data.accountId)
        const issued =
          'adventureId' in input.data
            ? await this.service.restartOwned(accountId, input.data.adventureId, signal)
            : await this.service.start(accountId, input.data.adventureName, signal)
        const challenge = toChallengeResponse(issued)

        if (challenge === null) {
          throw new AdventureVerificationFailure('verificationMissing')
        }

        return c.json({ challenge })
      })
    )
    routes.post('/:id/confirm', (c) =>
      respondUnlessDisconnected(c, async (signal) => {
        const id = readVerificationId(c.req.param('id'))
        const input = confirmVerificationInput.safeParse(await c.req.json().catch(() => null))
        if (id === null || !input.success) {
          return invalidRequest(c)
        }
        const accountId = await this.requireAccount(c, input.data.accountId)
        const claimed = await this.service.confirm(accountId, id, input.data.characterName, signal)
        const adventureId = claimed.adventureId.toString()

        return c.json({ adventureId, adventureName: claimed.adventureName })
      })
    )

    return routes
  }

  private async requireAccount(c: Context<AccessLogEnv>, expectedId: string) {
    const account = await authenticateAccount(c, this.accounts, expectedId)
    if (account === null) {
      throw new AdventureVerificationFailure('accountMissing')
    }

    return account.id
  }
}
