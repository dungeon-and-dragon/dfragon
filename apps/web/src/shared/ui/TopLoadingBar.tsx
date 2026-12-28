import { type ReactNode, useCallback, useState } from 'react'
import { TopLoadingContext } from './use-top-loading'

const LOADING_LABEL = '처리 중'

export function TopLoadingProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [activeCount, setActiveCount] = useState(0)
  const register = useCallback(() => {
    setActiveCount((count) => count + 1)

    return () => setActiveCount((count) => count - 1)
  }, [])

  const active = activeCount > 0

  return (
    <TopLoadingContext value={register}>
      {children}
      {active && (
        <div
          role="progressbar"
          aria-label={LOADING_LABEL}
          className="loading-line loading-line-animated loading-line-viewport"
        >
          <span />
        </div>
      )}
      <div role="status" className="sr-only">
        {active ? LOADING_LABEL : ''}
      </div>
    </TopLoadingContext>
  )
}
