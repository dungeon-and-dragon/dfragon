import { type LoadedResult, useLoadedResult } from '#shared/lib/useLoadedResult'
import { fetchUploadedStaticJson } from '#shared/lib/static-json'
import {
  type NightmareRanking,
  nightmareRankingSchema
} from '#pages/clears/nightmare/nightmare-ranking'

// 랭킹 데이터는 사이트 빌드에 넣지 않고 edge에 따로 올린다.
export function nightmareRankingUrl(): string {
  return `${window.location.origin}/closed/nightmare/ranking.v1.json`
}

async function requestNightmareRanking(): Promise<NightmareRanking | null> {
  const json = await fetchUploadedStaticJson(nightmareRankingUrl())
  if (json === null) {
    return null
  }

  return nightmareRankingSchema.parse(json)
}

export function useNightmareRanking(): LoadedResult<NightmareRanking | null> {
  return useLoadedResult(['nightmare-ranking'], requestNightmareRanking)
}
