export function createSharedFetch<T>(fetch: (signal: AbortSignal) => Promise<T>) {
  const controller = new AbortController()
  const promise = Promise.resolve().then(() => fetch(controller.signal))
  let waiters = 0
  let settled = false
  promise
    .finally(() => {
      settled = true
    })
    .catch(() => undefined)

  return {
    controller,
    promise,
    async wait(signal?: AbortSignal): Promise<T> {
      waiters++
      let cancel: () => void = () => undefined
      try {
        if (!signal) {
          return await promise
        }

        return await new Promise<T>((resolve, reject) => {
          cancel = () => reject(signal.reason)
          signal.addEventListener('abort', cancel, { once: true })
          promise.then(resolve, reject)
          if (signal.aborted) {
            cancel()
          }
        })
      } finally {
        signal?.removeEventListener('abort', cancel)
        waiters--
        if (waiters === 0 && !settled) {
          controller.abort()
        }
      }
    }
  }
}
