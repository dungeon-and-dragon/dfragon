const OPT_OUT_KEY = 'dfragon:analytics-opt-out'

const VISITOR_COOKIE = '__Host-dfragon-visitor'
const SESSION_COOKIE = '__Host-dfragon-session'
const YEAR_SECONDS = 365 * 24 * 60 * 60
const SESSION_SECONDS = 30 * 60
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function writeCookie(name: string, value: string, seconds: number): void {
  document.cookie = name + '=' + value + '; Path=/; Secure; SameSite=Lax; Max-Age=' + seconds
}

function readId(name: string): string | undefined {
  const prefix = name + '='
  const value = document.cookie
    .split('; ')
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length)
  if (value && UUID.test(value)) {
    return value
  }

  return undefined
}

export function analyticsIds() {
  const existing = readId(VISITOR_COOKIE)
  const visitor = existing ?? crypto.randomUUID()
  if (!existing) {
    writeCookie(VISITOR_COOKIE, visitor, YEAR_SECONDS)
  }

  const session = (existing && readId(SESSION_COOKIE)) ?? crypto.randomUUID()
  writeCookie(SESSION_COOKIE, session, SESSION_SECONDS)

  // 쿠키를 저장할 수 없으면 매 화면을 새 방문자로 집계하지 않는다.
  if (readId(VISITOR_COOKIE) !== visitor || readId(SESSION_COOKIE) !== session) {
    return null
  }

  return { visitor, session }
}

export function analyticsEnabled(): boolean {
  if (window.location.hostname !== 'dfragon.com') {
    return false
  }

  try {
    return localStorage.getItem(OPT_OUT_KEY) !== '1'
  } catch {
    return false
  }
}

export function setAnalyticsEnabled(enabled: boolean): void {
  if (enabled) {
    localStorage.removeItem(OPT_OUT_KEY)
  } else {
    localStorage.setItem(OPT_OUT_KEY, '1')
    window.clarity?.('stop')
    writeCookie(VISITOR_COOKIE, '', 0)
    writeCookie(SESSION_COOKIE, '', 0)
    for (const name of ['_clck', '_clsk']) {
      writeCookie(name, '', 0)
      document.cookie = name + '=; Path=/; Domain=dfragon.com; Secure; Max-Age=0'
    }
  }
  // 선택을 바꾼 탭에서만 분석 스크립트를 다시 초기화한다.
  window.location.reload()
}
