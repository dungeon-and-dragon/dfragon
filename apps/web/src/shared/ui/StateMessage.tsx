import { LoadingLine } from './LoadingLine'

type StateMessageProps = {
  kind: 'empty' | 'error' | 'pending'
  children: string
}

export function StateMessage({ kind, children }: StateMessageProps): React.JSX.Element {
  switch (kind) {
    case 'pending':
      return (
        <div aria-busy="true" className="state state-pending">
          <LoadingLine />
          <span role="status">{children}</span>
        </div>
      )
    case 'error':
      return (
        <p role="alert" className="state state-error">
          {children}
        </p>
      )
    case 'empty':
      return <p className="state">{children}</p>
  }
}
