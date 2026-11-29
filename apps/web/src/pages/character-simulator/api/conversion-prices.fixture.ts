import type { ConversionPrice } from './useConversionPrices'

// 가격은 합성 값이다.
export const conversionPricesFixture = {
  conversions: [
    {
      itemId: 'synthetic-soul-fairy-conversion',
      itemName: '흑아 태초 변환서 - 소울 페어리',
      itemRarity: '태초',
      unitPrice: 12_300_000
    },
    {
      itemId: 'synthetic-black-purification-conversion',
      itemName: '흑아 태초 변환서 - 칠흑의 정화',
      itemRarity: '태초',
      unitPrice: 8_500_000
    }
  ] satisfies ConversionPrice[]
} as const
