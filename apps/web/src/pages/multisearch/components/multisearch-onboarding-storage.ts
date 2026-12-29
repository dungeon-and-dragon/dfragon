import { useSyncExternalStore } from 'react'

export const MULTISEARCH_ONBOARDING_STORAGE_KEY = 'dfragon:multisearch:onboarding-seen:1'

const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

export function readMultisearchOnboardingSeen(): boolean {
  if (typeof window === 'undefined') {
    return true
  }

  try {
    return window.localStorage.getItem(MULTISEARCH_ONBOARDING_STORAGE_KEY) === '1'
  } catch {
    // 프라이빗 모드나 저장소 차단 환경에서는 기본 미열람 상태로 취급한다.
    return false
  }
}

export function markMultisearchOnboardingSeen(): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    window.localStorage.setItem(MULTISEARCH_ONBOARDING_STORAGE_KEY, '1')
  } catch {
    // 저장소 쓰기가 막혀도 모달 닫기와 페이지 사용은 이어 간다.
  }

  for (const listener of listeners) {
    listener()
  }
}

function getServerOnboardingSeen(): boolean {
  return true
}

export function useMultisearchOnboardingSeen(): boolean {
  return useSyncExternalStore(subscribe, readMultisearchOnboardingSeen, getServerOnboardingSeen)
}
