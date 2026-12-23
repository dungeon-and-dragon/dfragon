import { serverNames } from './servers'

export const ALL_CHARACTER_SERVERS = 'all'
export const ADVENTURE_SEARCH_SCOPE = 'adventure'

export const serverOptions = Object.entries(serverNames).map(([id, label]) => ({ id, label }))

export const characterSearchServerOptions = [
  { id: ALL_CHARACTER_SERVERS, label: '전체' },
  ...serverOptions
]

export const searchScopeOptions = [
  { id: ALL_CHARACTER_SERVERS, label: '전체 서버' },
  ...serverOptions,
  { id: ADVENTURE_SEARCH_SCOPE, label: '모험단' }
]
