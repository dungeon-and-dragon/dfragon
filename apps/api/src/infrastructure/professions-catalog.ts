const CATALOG_TIMEOUT_MS = 10_000

export async function fetchProfessionsCatalog(url: string): Promise<unknown> {
  const signal = AbortSignal.timeout(CATALOG_TIMEOUT_MS)
  const response = await fetch(url, { signal })

  if (!response.ok) {
    await response.body?.cancel()

    throw new Error('Profession catalog unavailable')
  }

  return response.json()
}
