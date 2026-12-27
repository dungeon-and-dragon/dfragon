import { FOREST_BAND_SECTIONS } from '@dfragon/lib/site-posts'
import { useRef, useState } from 'react'
import type { PackageArticle } from '#entities/blog'
import { calculate, defaultInputs, type Calculator, type Prices } from '#pages/blog/calculator'
import {
  PurchaseSummary,
  Market,
  Routes,
  Rounds,
  Rewards,
  LatestPrices
} from '#pages/blog/components/PackageAnalysis'
import { usePackagePrices } from './usePackagePrices'

function useCalculator(article: PackageArticle, latest: ReturnType<typeof usePackagePrices>) {
  const [input, setInput] = useState(() => defaultInputs(article))
  const { active, routes, charge } = calculate(article, input, latest.snapshot)
  const beforeEdit = useRef(input)

  function start() {
    beforeEdit.current = input
  }

  function cancel() {
    setInput(beforeEdit.current)
  }

  function update(patch: Partial<Calculator>) {
    setInput((previous) => ({ ...previous, ...patch }))
  }

  function reset() {
    setInput(defaultInputs(article))
  }

  function applyPrices(prices: Prices) {
    update({ prices })
  }

  function changeRoute(route: string) {
    update({ route })
  }

  function editPrice(id: string, amount: number) {
    const prices = { ...input.prices, [id]: amount }
    const route = active.marketIds.includes(id)
      ? input.route
      : (routes.find((entry) => entry.marketIds.includes(id))?.value ?? input.route)

    update({ prices, route })
  }

  function editBenefits(edits: Record<number, number>) {
    const benefits = { ...input.benefits, [input.route]: edits }
    update({ benefits })
  }

  return {
    article,
    input,
    active,
    routes,
    charge,
    update,
    reset,
    applyPrices,
    changeRoute,
    editPrice,
    editBenefits,
    editing: { start, cancel }
  }
}

export type Controls = ReturnType<typeof useCalculator>

export function useAnalysisSections(slug: string, article: PackageArticle, ended: boolean) {
  const latest = usePackagePrices(slug, article, ended)
  const controls = useCalculator(article, latest)

  return [
    { id: 'summary', title: FOREST_BAND_SECTIONS.summary, body: <PurchaseSummary {...controls} /> },
    { id: 'market', title: FOREST_BAND_SECTIONS.market, body: <Market {...controls} /> },
    { id: 'routes', title: FOREST_BAND_SECTIONS.routes, body: <Routes {...controls} /> },
    { id: 'rounds', title: FOREST_BAND_SECTIONS.rounds, body: <Rounds {...controls} /> },
    { id: 'rewards', title: FOREST_BAND_SECTIONS.rewards, body: <Rewards {...controls} /> },
    {
      id: 'latest',
      title: FOREST_BAND_SECTIONS.latest,
      body: <LatestPrices latest={latest} {...controls} />
    }
  ]
}
