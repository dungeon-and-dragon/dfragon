const OPT_OUT_KEY = 'dfragon:analytics-opt-out'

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
  }
  // 이미 시작한 녹화와 브라우저 메모리에 있는 방문 ID를 함께 정리한다.
  window.location.reload()
}
