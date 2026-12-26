import type { ReactNode } from 'react'

export function ListBox({
  name,
  fillHeight = false,
  heading: Heading = 'h2',
  actions,
  children
}: {
  name: string
  fillHeight?: boolean
  heading?: 'h1' | 'h2'
  actions?: ReactNode
  children?: ReactNode
}): React.JSX.Element {
  return (
    <section aria-label={name} className={`section min-w-0${fillHeight ? ' flex flex-col' : ''}`}>
      {actions !== undefined ? (
        <div className="section-title">
          <Heading>{name}</Heading>
          <div className="section-title-actions">{actions}</div>
        </div>
      ) : (
        <Heading className="section-title">{name}</Heading>
      )}
      {children}
    </section>
  )
}
