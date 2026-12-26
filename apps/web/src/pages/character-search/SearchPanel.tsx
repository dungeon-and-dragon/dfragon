import type { ReactNode } from 'react'

export function SearchPanel({
  children,
  results
}: {
  children: ReactNode
  results?: ReactNode
}): React.JSX.Element {
  const beforeSearch = results == null

  return (
    <div
      className={
        beforeSearch ? 'site-panel site-panel-fill site-empty-search min-w-0 p-4' : 'site-panels'
      }
    >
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
