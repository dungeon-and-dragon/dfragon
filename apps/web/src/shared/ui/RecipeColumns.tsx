import type { ReactNode, Ref } from 'react'

export function RecipeColumns({
  children,
  details,
  detailsLabel,
  detailsRef,
  listLabel,
  listRef
}: {
  children: ReactNode
  details: ReactNode
  detailsLabel: string
  detailsRef?: Ref<HTMLElement>
  listLabel?: string
  listRef?: Ref<HTMLDivElement>
}) {
  return (
    <div className="md:grid md:h-[min(38rem,calc(100dvh-10rem))] md:min-h-[9rem] md:grid-cols-[minmax(0,1fr)_clamp(19rem,46%,26rem)]">
      <div
        ref={listRef}
        aria-label={listLabel}
        role={listLabel ? 'region' : undefined}
        className="flex min-w-0 flex-col gap-2 p-3 md:overflow-y-auto md:overscroll-y-contain"
      >
        {children}
      </div>
      {details && (
        <section
          ref={detailsRef}
          aria-label={detailsLabel}
          className="min-w-0 overflow-y-auto overscroll-y-contain border-0 border-l border-solid border-line bg-surface"
        >
          {details}
        </section>
      )}
    </div>
  )
}
