import type { Listing } from './prices'

function listing(itemName: string, unitPrice: number, itemId: string, itemRarity: string): Listing {
  return { itemName, unitPrice, itemId, itemRarity }
}

export const pricesFixture = {
  fetchedAt: '2026-12-30T00:00:00.000Z',
  items: [
    listing('무색 큐브 조각', 98, '785e56a0ed4e3efd573da1f56a45217d', '언커먼'),
    listing('모순의 결정체', 82000, 'f1afc13118b2b07ec1e3b8c2f1958b03', '레어'),
    listing('무결점 조화의 결정체', 24000, '1f575027600618cabf8a3516601dfd29', '유니크'),
    listing('무결점 라이언 코어', 120, '01a0ba48b5af060379a11fe43cc2b517', '유니크'),
    listing('증폭 보호권', 32000000, '55be75a1c024aac3ef84ed3bed5b8db9', '언커먼'),
    listing('장비 보호권', 4200000, '8bc063c2b80179bc002f7dfb8203c4ab', '언커먼'),
    listing('이계 기운의 정화서', 1850000, '0507e1440ba4d8b69652c7229b6b156a', '레어'),
    listing('90프로 +7 장비 증폭권', 4500000, 'fac4ce61d490d3a006025c797abb5950', '유니크'),
    listing('+8 장비 증폭권[골고라이언]', 8000000, 'fac4ce61d490d3a006025c797abb5950', '유니크'),
    listing('90프로 +10 장비 증폭권', 35000000, 'fac4ce61d490d3a006025c797abb5950', '유니크'),
    listing('90프로 +10 장비 강화권', 5000000, '15ba5152a73bcc878eb6c8d5cd35e60a', '유니크'),
    listing('90프로 +11 장비 강화권', 18000000, '15ba5152a73bcc878eb6c8d5cd35e60a', '유니크'),
    listing('90프로 +12 장비 강화권', 89000000, '15ba5152a73bcc878eb6c8d5cd35e60a', '유니크')
  ]
}
