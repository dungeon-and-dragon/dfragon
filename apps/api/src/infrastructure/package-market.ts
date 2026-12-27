const MANIFEST_TIMEOUT_MS = 10_000

export async function fetchPackageMarketManifest(url: string): Promise<unknown> {
  const signal = AbortSignal.timeout(MANIFEST_TIMEOUT_MS)
  const response = await fetch(url, { signal, redirect: 'error' })

  if (!response.ok) {
    await response.body?.cancel()

    throw new Error('Package market manifest unavailable')
  }

  return response.json()
}
