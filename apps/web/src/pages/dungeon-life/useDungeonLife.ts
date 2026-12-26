import { useQuery } from '@tanstack/react-query'
import { fetchUploadedStaticJson } from '#shared/lib/static-json'
import { type DungeonLifeCatalog, parseDungeonLifeCatalog } from './catalog'

export const DUNGEON_LIFE_CATALOG_PATH = '/closed/dungeon-life/catalog.v1.json'

async function requestDungeonLifeCatalog(): Promise<DungeonLifeCatalog | null> {
  const json = await fetchUploadedStaticJson(DUNGEON_LIFE_CATALOG_PATH)

  if (json === null) {
    return null
  }

  return parseDungeonLifeCatalog(json)
}

export function useDungeonLife() {
  return useQuery({
    queryKey: ['dungeon-life', DUNGEON_LIFE_CATALOG_PATH],
    queryFn: requestDungeonLifeCatalog,
    enabled: typeof window !== 'undefined'
  })
}
