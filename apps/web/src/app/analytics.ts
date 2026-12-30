import { analyticsEnabled, analyticsIds } from '#shared/lib/analytics-preference'
import type { getRouter } from './router'

const POSTHOG_PROJECT = 'phc_kwWm7NwerRQDsXBCpayACowDSc88zzbo6XacDctS88qW'
const CLARITY_TAG = 'https://www.clarity.ms/tag/10108tcjelp'
type Clarity = ((...args: unknown[]) => void) & { q?: unknown[][] }
declare global {
  interface Window {
    clarity?: Clarity
  }
}

function startRecording(): void {
  const queue: unknown[][] = []
  window.clarity = Object.assign((...args: unknown[]) => queue.push(args), { q: queue })
  // 분석 쿠키는 Clarity의 지역별 기본 설정을 따르고 광고 쿠키는 허용하지 않는다.
  window.clarity('consentv2', { ad_Storage: 'denied' })
  const script = document.createElement('script')
  script.async = true
  script.referrerPolicy = 'no-referrer'
  script.src = CLARITY_TAG
  document.head.append(script)
}

function analyticsPath(
  route: string,
  search: { characterName?: string; adventureName?: string }
): string {
  if (route === '/' && search.characterName) {
    return '/search/character'
  }

  if (route === '/' && search.adventureName) {
    return '/search/adventure'
  }

  return route
}

function capturePage(router: ReturnType<typeof getRouter>): void {
  const { location, matches } = router.state
  const route = matches.at(-1)?.routeId
  if (!route || route === '__root__') {
    return
  }

  const ids = analyticsIds()
  if (!ids) {
    return
  }
  const path = analyticsPath(route, location.search)

  // 화면 주소, 제목과 자동 클릭 이벤트에는 검색어나 캐릭터 이름이 들어갈 수 있다.
  fetch('https://us.i.posthog.com/i/v0/e/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    body: JSON.stringify({
      api_key: POSTHOG_PROJECT,
      event: '$pageview',
      distinct_id: ids.visitor,
      properties: {
        $session_id: ids.session,
        $process_person_profile: false,
        $geoip_disable: true,
        $pathname: path,
        $current_url: 'https://dfragon.com' + path
      }
    })
  }).catch(() => {
    // 통계 차단이나 전송 실패가 화면 이동을 막지 않게 한다.
  })
}

export function startAnalytics(router: ReturnType<typeof getRouter>): void {
  if (!analyticsEnabled()) {
    return
  }

  startRecording()

  let stopped = false
  function checkPreference(): void {
    if (!stopped && !analyticsEnabled()) {
      stopped = true
      window.clarity?.('stop')
    }
  }

  window.addEventListener('storage', checkPreference)
  window.addEventListener('pageshow', checkPreference)
  let previous: string | undefined
  function recordNavigation(): void {
    const { location, matches } = router.state
    if (stopped || !matches.length || previous === location.href || !analyticsEnabled()) {
      return
    }

    previous = location.href
    capturePage(router)
  }

  router.subscribe('onRendered', recordNavigation)
  recordNavigation()
}
