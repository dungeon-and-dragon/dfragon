export const AWAKENING = {
  slug: '2027-awakening',
  revision: '2027-01-01.1',
  saleStartsAt: '2027-01-01T00:00:00+09:00',
  // 점검 시작 시각이 확정되기 전에는 정기 점검일 오전 6시를 기준으로 삼는다.
  saleEndsAt: '2027-01-28T06:00:00+09:00',
  items: {
    'awakening-bundle': '2027 각성의 서 패키지',
    'awakening-avatar': '2027 각성의 서 아바타 풀세트 선택 상자',
    'awakening-title': '2027 각성의 서 칭호 상자',
    'awakening-aura': '2027 각성의 서 오라 상자',
    'awakening-creature': '2027 각성의 서 크리쳐 상자',
    'awakening-sera': '2027 각성의 서 세라 상자',
    'awakening-amplify-box': '황금빛 장비 증폭권[골고라이언] 상자'
  }
} as const

export const PACKAGE_INTERVAL_MS = 60 * 60 * 1000

export type PackageQuote = {
  marketId: string
  kind: 'listing' | 'sales'
  gold: number | null
  checkedAt: string
}

export type PackageQuoteHistoryEntry = PackageQuote & {
  scheduledAt: string
}
