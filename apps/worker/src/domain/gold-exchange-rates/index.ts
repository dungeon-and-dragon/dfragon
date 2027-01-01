import { z } from 'zod'

const LOOKBACK_MS = 24 * 60 * 60 * 1000
const MIN_SAMPLE_COUNT = 5
const MAX_WON_PER_MILLION_GOLD = 99_999
const SALE = /팝니|판매|ㅍ{2,}|(^|\s)ㅍ($|\s)/u
const EXCLUDED =
  /완료|거래\s*끝|판매\s*완|판완|마감|삽니|구매|매입|사요|ㅅ{2,}|패키지|아바타|세라|칭호|크리쳐|오라|증폭권|교환|상품권|계정|대리/u
const RATIO = /(?<![\d.,-])([1-9]\d*(?:\.\d+)?)\s*(?::|대)\s*1(?![\d.:억만천백])/gu
const FULLWIDTH_RATIO_CHARACTERS = /[０-９：．]/gu
const GOLD_AMOUNT = /[1-9]\d*(?:\.\d+)?\s*(?:억|(?:천|백)?\s*만|(?:천|백)?\s*골드?)/u

const cafeResponse = z.object({ result: z.object({ articleList: z.array(z.unknown()) }) })
const articleEntry = z.object({
  type: z.literal('ARTICLE'),
  item: z.object({
    articleId: z.int().positive(),
    subject: z.string(),
    writeDateTimestamp: z.int(),
    writerInfo: z.object({
      memberKey: z.unknown().optional(),
      memberId: z.unknown().optional(),
      nickName: z.unknown().optional(),
      nickname: z.unknown().optional(),
      nick: z.unknown().optional()
    }),
    blindArticle: z.literal(false).optional(),
    menuId: z.union([z.literal(35), z.literal('35')]).optional()
  })
})

type Article = z.infer<typeof articleEntry>['item']

function writerKey(writer: Article['writerInfo']): string | undefined {
  const identifiers = [
    ['memberKey', writer.memberKey],
    ['memberId', writer.memberId],
    ['nickname', writer.nickName],
    ['nickname', writer.nickname],
    ['nickname', writer.nick]
  ] as const
  for (const [kind, value] of identifiers) {
    if (typeof value === 'string' && value.trim()) {
      return kind + ':' + value.trim()
    }

    if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) {
      return kind + ':' + value
    }
  }

  return undefined
}

function readRate(subject: string): number | null {
  // NFC는 제목 안의 ㅍ 표시를 보존한다. 콜론과 숫자의 전각 표기만 따로 정규화한다.
  const normalized = subject
    .normalize('NFC')
    .replace(FULLWIDTH_RATIO_CHARACTERS, (char) => char.normalize('NFKC'))
  const rates = [...normalized.matchAll(RATIO)]
  const [match] = rates

  if (rates.length !== 1 || !match || EXCLUDED.test(normalized) || !SALE.test(normalized)) {
    return null
  }

  const amount = normalized.replace(match[0], ' ')
  const rate = Number(match[1])

  if (!GOLD_AMOUNT.test(amount) || rate > MAX_WON_PER_MILLION_GOLD) {
    return null
  }

  return rate
}

export function summarizeGoldExchangeRates(payload: unknown, checkedAt: number) {
  const response = cafeResponse.safeParse(payload)
  if (!response.success) {
    throw new Error('골드 환산 시세 목록 형식을 확인할 수 없습니다.')
  }

  const latest = new Map<string, { id: number; writtenAt: number; rate: number }>()
  for (const entry of response.data.result.articleList) {
    const parsed = articleEntry.safeParse(entry)
    if (!parsed.success) {
      continue
    }

    const { articleId: id, subject, writeDateTimestamp: writtenAt, writerInfo } = parsed.data.item
    if (writtenAt < checkedAt - LOOKBACK_MS || writtenAt > checkedAt) {
      continue
    }

    const writer = writerKey(writerInfo)
    const rate = readRate(subject)
    if (writer === undefined || rate === null) {
      continue
    }

    const previous = latest.get(writer)
    if (
      !previous ||
      writtenAt > previous.writtenAt ||
      (writtenAt === previous.writtenAt && id > previous.id)
    ) {
      latest.set(writer, { id, writtenAt, rate })
    }
  }

  const sampleCount = latest.size
  if (sampleCount < MIN_SAMPLE_COUNT) {
    return null
  }

  const rates = [...latest.values()].map(({ rate }) => rate).sort((a, b) => a - b)
  const middle = Math.floor(sampleCount / 2)
  const upper = rates[middle]
  const lower = rates[Math.floor((sampleCount - 1) / 2)]
  if (lower === undefined || upper === undefined) {
    return null
  }
  const wonPerMillionGold = Math.round((lower + upper) / 2)

  return { wonPerMillionGold, sampleCount, checkedAt: new Date(checkedAt).toISOString() }
}
