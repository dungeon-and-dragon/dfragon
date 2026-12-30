import { useSyncExternalStore } from 'react'

export const SKILL_CODE_ONBOARDING_STORAGE_KEY = 'dfragon:skill-code:onboarding-dismissed:1'

const listeners = new Set<() => void>()
let dismissedInMemory = false

function subscribe(listener: () => void): () => void {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

export function readSkillCodeOnboardingDismissed(): boolean {
  if (typeof window === 'undefined') {
    return true
  }

  if (dismissedInMemory) {
    return true
  }

  try {
    return window.localStorage.getItem(SKILL_CODE_ONBOARDING_STORAGE_KEY) === '1'
  } catch {
    // 프라이빗 모드나 저장소 차단 환경에서는 기본 미숨김 상태로 취급한다.
    return false
  }
}

export function dismissSkillCodeOnboarding(): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    window.localStorage.setItem(SKILL_CODE_ONBOARDING_STORAGE_KEY, '1')
  } catch {
    // 저장소 쓰기가 막혀도 현재 세션에서는 온보딩을 숨긴다.
    dismissedInMemory = true
  }

  for (const listener of listeners) {
    listener()
  }
}

function getServerOnboardingDismissed(): boolean {
  return true
}

export function useSkillCodeOnboardingDismissed(): boolean {
  return useSyncExternalStore(
    subscribe,
    readSkillCodeOnboardingDismissed,
    getServerOnboardingDismissed
  )
}
