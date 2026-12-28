import { PRODUCT_NAME } from '@dfragon/lib'
import type { ReactNode } from 'react'

export function SearchPanel({
  children,
  results,
  showLogo = false
}: {
  children: ReactNode
  results?: ReactNode
  showLogo?: boolean
}): React.JSX.Element {
  const beforeSearch = results == null

  return (
    <div
      className={
        beforeSearch ? 'site-panel site-panel-fill site-empty-search min-w-0 p-4' : 'site-panels'
      }
    >
      {beforeSearch && showLogo && (
        <img
          src="/icons/dfragon-logo.svg"
          alt={PRODUCT_NAME}
          width={340}
          height={80}
          className="site-empty-search-logo"
        />
      )}
      <div
        className={
          beforeSearch
            ? 'flex w-full flex-col items-center'
            : 'site-panel site-search-panel flex flex-col items-center'
        }
      >
        {children}
      </div>
      {results}
    </div>
  )
}
