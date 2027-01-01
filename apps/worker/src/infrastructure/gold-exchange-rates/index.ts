const CAFE_LIST_URL =
  'https://apis.naver.com/cafe-web/cafe-boardlist-api/v1/cafes/28708020/menus/35/articles?page=1&pageSize=50&sortBy=TIME&viewType=L'
const REQUEST_TIMEOUT_MS = 10_000

export async function readGoldSaleListings(request = fetch): Promise<unknown> {
  try {
    const response = await request(CAFE_LIST_URL, {
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    })
    if (!response.ok) {
      throw new Error()
    }

    return await response.json()
  } catch {
    throw new Error('골드 환산 시세 목록을 조회할 수 없습니다.')
  }
}
