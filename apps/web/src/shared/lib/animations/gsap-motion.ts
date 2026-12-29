import gsap from 'gsap'
import { type RefObject, useLayoutEffect, useRef } from 'react'

export const MOTION_QUERY = '(prefers-reduced-motion: no-preference)'

type MotionState = { allowed: boolean; finish: (() => void) | undefined }
export type MotionPreference = RefObject<MotionState>

// 설정을 다시 켜도 이미 그린 차트의 진입 모션을 재생하지 않는다.
export function useMotionAllowed(): MotionPreference {
  const preference = useRef<MotionState>({ allowed: false, finish: undefined })

  useLayoutEffect(() => {
    const media = gsap.matchMedia()
    const state = preference.current

    media.add(MOTION_QUERY, () => {
      state.allowed = true

      return () => {
        state.allowed = false
        state.finish?.()
      }
    })

    return () => {
      state.finish = undefined
      media.revert()
    }
  }, [])

  return preference
}

export function finishOnReduce(
  preference: MotionPreference,
  finish: () => void,
  cleanup = finish
): () => void {
  const state = preference.current
  state.finish = finish

  return () => {
    state.finish = undefined
    cleanup()
  }
}
