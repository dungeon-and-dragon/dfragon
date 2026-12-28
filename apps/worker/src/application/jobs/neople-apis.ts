import type { JobNeopleApi } from '@dfragon/database'

const DETAIL_GROUP = '캐릭터 상세, 아이템'

export const NEOPLE_APIS = {
  items: { group: DETAIL_GROUP, endpoints: ['/df/multi/items'] }
} as const satisfies Record<string, JobNeopleApi>
