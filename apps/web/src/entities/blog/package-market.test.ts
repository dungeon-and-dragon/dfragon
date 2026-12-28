import { readFileSync } from 'node:fs'
import { PACKAGE_MARKET } from '@dfragon/lib/package-analysis'
import { NEOPLE_ITEM_ID_PATTERN } from '@dfragon/lib'
import { expect, it } from 'vitest'
import { forestBandAnalysis } from './forest-band'

const SLUG = /^[a-z0-9가-힣]+(?:-[a-z0-9가-힣]+)*$/
const REVISION = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/

it('웹의 운영 시세 목록은 비어 있다', () => {
  const path = new URL('../../../public/data/package-market.v1.json', import.meta.url)
  const manifest = JSON.parse(readFileSync(path, 'utf8'))
  expect(manifest).toEqual({ version: 1, packages: [] })
})

it('시세 목록은 패키지의 판매품과 귀속 보상 비교 상품만 허용한다', () => {
  const path = new URL('../../../test/fixtures/package-market.v1.json', import.meta.url)
  const manifest = JSON.parse(readFileSync(path, 'utf8'))
  expect(PACKAGE_MARKET).toEqual(manifest)
  const packages = [{ slug: 'forest-band', analysis: forestBandAnalysis }].flatMap(
    ({ slug, analysis }) => {
      if (!analysis) {
        return []
      }

      expect(slug).toMatch(SLUG)
      expect(slug.length).toBeLessThanOrEqual(200)
      expect(analysis.revision).toMatch(REVISION)
      expect(analysis.revision.length).toBeLessThanOrEqual(128)
      const items = Object.values(analysis.definition.items)
      const tradable = items.flatMap((item) => (item.kind === 'tradable' ? [item.marketId] : []))
      const equivalents = items.flatMap((item) =>
        item.kind === 'boundReward' && item.equivalentMarketId ? [item.equivalentMarketId] : []
      )
      expect(analysis.market.map((row) => row.marketId).toSorted()).toEqual(tradable.toSorted())
      const itemIds = [...new Set([...tradable, ...equivalents])]
      expect(itemIds.length).toBeGreaterThan(0)
      for (const id of itemIds) {
        expect(id).toMatch(NEOPLE_ITEM_ID_PATTERN)
      }

      const entry = manifest.packages.find((row: { slug: string }) => row.slug === slug)
      expect(entry?.itemIds).toHaveLength(itemIds.length)
      const expectedIds = expect.arrayContaining(itemIds)

      return [{ slug, revision: analysis.revision, itemIds: expectedIds }]
    }
  )

  expect(manifest.packages).toHaveLength(packages.length)
  const expectedPackages = expect.arrayContaining(packages)
  expect(manifest).toEqual({ version: 1, packages: expectedPackages })
})

it('656의 판매 시세와 종결 보상 대체 가치를 구분한다', () => {
  const article = forestBandAnalysis
  expect(article?.market).toHaveLength(7)
  expect(article?.market).toContainEqual(
    expect.objectContaining({
      marketId: 'b62cd7a12de35f28cc1332b1ef609eb8',
      lowest: 4_328_888,
      sold: 4_348_840
    })
  )
  expect(article?.rewards.map(({ id, gold }) => [id, gold])).toEqual([
    ['finalTitle', 36_000_000],
    ['finalCreature', 33_445_000]
  ])
  expect(article?.definition.items.finalTitle).toEqual({
    kind: 'boundReward',
    equivalentMarketId: '41914178e78f02589b8e2760788a9da8'
  })
  expect(article?.definition.items.finalCreature).toEqual({
    kind: 'boundReward',
    equivalentMarketId: '3e4f1a4b2bc623c582b9845e0bcc9033'
  })
})
