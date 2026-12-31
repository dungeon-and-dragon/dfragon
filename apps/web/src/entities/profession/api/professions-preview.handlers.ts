import { http, HttpResponse } from 'msw'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import {
  professionsPreviewCatalog,
  professionsPreviewKeys,
  professionsPreviewPopularKeys,
  professionsPreviewPrices
} from './professions-preview.fixture'
import { createProfessionHandlers } from './professions.handlers'

const craftMaterial = '전문직업 재료'
const consumable = '소모품'
const cube = ['재료', 1, '퀘스트 수행, 큐브의 계약에 쓰입니다.'] as const
const protein = [craftMaterial, 1, '아이템 생산에 쓰입니다.'] as const
const details: Record<string, readonly [string, number, string | null]> = {
  cube,
  flower: [craftMaterial, 1, null],
  dust: [craftMaterial, 1, null],
  breath: [craftMaterial, 1, '아이템 생산에 쓰입니다.'],
  'magic-solvent': [craftMaterial, 1, '마법 부여에 쓰입니다.'],
  'red-cube': cube,
  'blue-cube': cube,
  'white-cube': cube,
  'black-cube': cube,
  'low-protein': protein,
  'mid-protein': protein,
  'high-protein': protein,
  'low-hp-elixir': [consumable, 36, '30분간 최대 HP가 400 증가합니다.'],
  'mid-hp-elixir': [consumable, 46, '30분간 최대 HP가 800 증가합니다.'],
  'mid-mp-elixir': [consumable, 46, '30분간 최대 MP가 600 증가합니다.'],
  'high-hp-elixir': [consumable, 55, '30분간 최대 HP가 1200 증가합니다.'],
  'high-mp-elixir': [consumable, 55, '30분간 최대 MP가 900 증가합니다.'],
  'top-hp-elixir': [consumable, 60, '30분간 최대 HP가 1450 증가합니다.'],
  'top-mp-elixir': [consumable, 60, '30분간 최대 MP가 1160 증가합니다.'],
  'holy-blessing': [
    consumable,
    1,
    '사용 후 20분 안에 캐릭터가 죽으면 최대 HP의 1/3로 부활합니다.\n마을로 이동 시 효과가 삭제됩니다.'
  ],
  'super-armor': [
    consumable,
    1,
    '마을 이동 및 사망 시 효과가 사라지며 사용 쿨타임이 초기화됩니다.'
  ],
  'heaven-hp': [consumable, 55, null],
  'heaven-mp': [consumable, 55, null],
  'heaven-hp-mp': [consumable, 55, null],
  nezard: [consumable, 70, '15분 동안 떠돌이 용병 네자드를 소환합니다.']
}

const itemDetails = http.get(API_BASE_URL + '/items/:itemId', ({ params }) => {
  if (params.itemId === 'today-grade') {
    return
  }

  const item = Object.values(professionsPreviewCatalog.items).find(
    (entry) => entry.neopleItemId === params.itemId
  )

  if (!item || !details[item.key]) {
    return new HttpResponse(null, { status: 404 })
  }

  const [typeDetail, availableLevel, explain] = details[item.key]

  return HttpResponse.json({
    itemId: item.neopleItemId,
    name: item.name,
    rarity: item.rarity,
    itemType: '스태커블',
    typeDetail,
    availableLevel,
    fame: 0,
    status: [],
    explain,
    flavorText: null,
    card: null
  })
})

export const professionsPreviewHandlers = [
  ...createProfessionHandlers(
    professionsPreviewCatalog,
    professionsPreviewKeys,
    professionsPreviewPrices,
    professionsPreviewPopularKeys
  ),
  itemDetails
]
