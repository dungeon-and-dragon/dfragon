import { vi } from 'vitest'

export function exposeAdventureLinks(): void {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(
        private readonly callback: (
          entries: Pick<IntersectionObserverEntry, 'isIntersecting'>[]
        ) => void
      ) {}

      observe(): void {
        queueMicrotask(() => this.callback([{ isIntersecting: true }]))
      }

      disconnect(): void {}
    }
  )
}
