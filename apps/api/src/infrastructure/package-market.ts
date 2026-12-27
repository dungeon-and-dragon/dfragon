import { PACKAGE_MARKET } from '@dfragon/lib/package-analysis'
import { packageMarketManifest } from '#domain/package-prices/index.js'

const MANIFEST_TIMEOUT_MS = 10_000

export async function fetchPackageMarketManifest(url: string | undefined): Promise<unknown> {
  if (!url) {
    return PACKAGE_MARKET
  }

  const signal = AbortSignal.timeout(MANIFEST_TIMEOUT_MS)
  const response = await fetch(url, { signal, redirect: 'error' })

  if (!response.ok) {
    await response.body?.cancel()

    throw new Error('Package market manifest unavailable')
  }

  const remote = packageMarketManifest.parse(await response.json())
  const packages = PACKAGE_MARKET.packages.filter(({ slug, revision, itemIds }) => {
    const listed = remote.packages.find((item) => item.slug === slug && item.revision === revision)

    return (
      listed &&
      listed.itemIds.length === itemIds.length &&
      itemIds.every((id) => listed.itemIds.includes(id))
    )
  })

  return { version: 1, packages }
}
