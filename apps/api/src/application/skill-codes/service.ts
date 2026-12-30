import { z } from 'zod'
import type { DecodeSkillCode } from './ports.js'

const slot = z.int().nonnegative().nullable()
const skillOptions = z
  .array(z.strictObject({ skillId: z.int().nonnegative(), type: z.literal([1, 2]) }))
  .nullable()
const decoded = z
  .strictObject({
    version: z.int().min(1).max(6),
    jobCode: z.int().min(0).max(17),
    jobId: z.string().min(1),
    growtype: z.int().nonnegative(),
    awakening: z.int().min(0).max(3),
    level: z.int().nonnegative(),
    totalSp: z.int().nonnegative(),
    hasMasterContract: z.boolean(),
    isArena: z.boolean(),
    skills: z.array(z.strictObject({ id: z.int().nonnegative(), level: z.int().nonnegative() })),
    evolutions: skillOptions,
    enhancements: skillOptions,
    quickSlots: z.array(slot).length(14),
    chains: z
      .array(
        z.strictObject({
          slots: z.tuple([slot, slot, slot, slot]),
          resetTimeMs: z.int().nonnegative()
        })
      )
      .nullable()
  })
  .refine(({ version, evolutions, enhancements, chains }) => {
    const hasSkillOptions = version >= 3
    const hasChains = version >= 5

    return (
      (evolutions !== null) === hasSkillOptions &&
      (enhancements !== null) === hasSkillOptions &&
      (chains !== null) === hasChains
    )
  })

const decoderError = z.enum(['CODE_TOO_LARGE', 'UNSUPPORTED_VERSION', 'INVALID_FORMAT'])
const decodeResult = z.discriminatedUnion('ok', [
  z.strictObject({ ok: z.literal(true), value: decoded }),
  z.strictObject({ ok: z.literal(false), errorCode: decoderError })
])

type FailureKind = 'INVALID_REQUEST' | 'DECODER_UNAVAILABLE' | z.infer<typeof decoderError>

export class SkillCodeFailure extends Error {
  constructor(readonly kind: FailureKind) {
    super(kind)
    this.name = 'SkillCodeFailure'
  }
}

async function readResult(decoder: DecodeSkillCode, code: string) {
  try {
    return decodeResult.parse(await decoder(code))
  } catch {
    // 예외 이름, 코드와 cause에도 입력이 담길 수 있어 오류 체인에 연결하지 않는다.
    return null
  }
}

export class SkillCodeService {
  constructor(
    private readonly decoder: DecodeSkillCode | null,
    private readonly report: (
      code: 'SKILL_CODE_DECODER_UNAVAILABLE' | 'SKILL_CODE_DECODE_FAILED'
    ) => void
  ) {}

  async decode(code: string) {
    if (this.decoder === null) {
      this.report('SKILL_CODE_DECODER_UNAVAILABLE')
      throw new SkillCodeFailure('DECODER_UNAVAILABLE')
    }

    const result = await readResult(this.decoder, code)
    if (result === null || (result.ok && result.value.jobId.includes(code))) {
      this.report('SKILL_CODE_DECODE_FAILED')
      throw new SkillCodeFailure('DECODER_UNAVAILABLE')
    }

    if (!result.ok) {
      throw new SkillCodeFailure(result.errorCode)
    }

    return result.value
  }
}
