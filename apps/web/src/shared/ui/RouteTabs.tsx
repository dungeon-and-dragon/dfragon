import { useLocation } from '@tanstack/react-router'
import { type ReactNode, useRef, useSyncExternalStore } from 'react'
import { useIndicatorSlide } from '#shared/lib/animations/useIndicatorSlide'

export const ROUTE_TAB_CLASS = 'tab no-underline focus-ring-inset'

function subscribeNothing(): () => void {
  return () => {}
}

function isClient(): boolean {
  return true
}

function isServer(): boolean {
  return false
}

export function RouteTabs({
  label,
  className,
  children
}: {
  label: string
  className: string
  children: ReactNode
}): React.JSX.Element {
  const navRef = useRef<HTMLElement>(null)
  const indicatorRef = useRef<HTMLSpanElement>(null)
  // tabs-indicator가 있으면 tabs.css가 지금 탭의 밑줄을 끄므로, GSAP이 막대를 두기 전인 서버 HTML에는 넣지 않는다.
  const hydrated = useSyncExternalStore(subscribeNothing, isClient, isServer)
  // 지금 탭은 Link만 다시 그려 바뀌므로 주소가 바뀔 때 탭 줄도 다시 그려 막대를 옮긴다.
  useLocation({ select: (location) => location.pathname })
  useIndicatorSlide({
    containerRef: navRef,
    indicatorRef,
    targetSelector: '[aria-current="page"]',
    handoffKey: label
  })

  return (
    <nav ref={navRef} aria-label={label} className={`tabs ${className}`}>
      {/* tabs-indicator의 CSS transition은 GSAP tween과 겹쳐 끄고, 위치와 폭은 GSAP이 적는다. */}
      <span
        ref={indicatorRef}
        aria-hidden="true"
        className={hydrated ? 'tabs-indicator pointer-events-none transition-none' : 'hidden'}
      />
      {children}
    </nav>
  )
}
