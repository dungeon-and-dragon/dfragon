import type { ReactNode } from 'react'

export function SearchPanel({
  children,
  results
}: {
  children: ReactNode
  results?: ReactNode
}): React.JSX.Element {
  const centered = results == null

  return (
    <div
      className={
        centered
          ? 'site-panel site-panel-fill flex min-w-0 items-center justify-center p-4'
          : 'site-panels'
      }
    >
      <div
        className={
          centered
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
