import { ChevronRightIcon } from '@dfragon/ui'
import { type ErrorComponentProps, Link, useRouter } from '@tanstack/react-router'

export function ErrorPage({ error }: ErrorComponentProps): React.JSX.Element {
  const router = useRouter()

  function handleRetry(): Promise<void> {
    return router.invalidate()
  }

  return (
    <div className="section box-border flex min-h-[360px] flex-col items-center justify-center gap-4 px-4 py-12 text-center">
      <meta name="robots" content="noindex" />
      <h1 className="screen-title">문제가 생겼습니다.</h1>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" className="btn btn-primary btn-lg" onClick={handleRetry}>
          다시 시도
        </button>
        <Link to="/" className="btn btn-secondary btn-lg no-underline">
          첫 화면으로
        </Link>
      </div>
      {import.meta.env.DEV && <ErrorDetails error={error} />}
    </div>
  )
}

function ErrorDetails({ error }: { error: unknown }): React.JSX.Element {
  const message = error instanceof Error ? error.message : String(error)
  const stack = error instanceof Error ? error.stack : undefined

  return (
    <details className="group w-full max-w-[720px] text-left">
      <summary className="cursor-pointer list-none text-xs text-fg-muted [&::-webkit-details-marker]:hidden">
        <ChevronRightIcon className="mr-1 inline-block size-icon-sm align-middle group-open:rotate-90" />
        {message}
      </summary>
      {stack != null && (
        <pre className="m-0 mt-2 overflow-auto text-xs whitespace-pre-wrap text-fg-muted">
          {stack}
        </pre>
      )}
    </details>
  )
}
