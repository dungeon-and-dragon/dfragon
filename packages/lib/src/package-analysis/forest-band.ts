export const FOREST_BAND = {
  slug: 'forest-band',
  revision: '2026-12-27.1',
  // 점검 시작 시각이 공지되기 전까지는 구성품 삭제 시각에 과거 분석으로 전환한다.
  saleEndsAt: '2026-12-31T06:00:00+09:00',
  marketIds: {
    bundle: 'e974d2eac46f0c8b23b83d4da389fa57',
    avatar: '702d33e99edb55d23cac4c9970ef44ee',
    title: '329338e9ac307d34de71a48b314b19a0',
    creature: 'a295bdbb26984dcb946eb3a3044dcfe5',
    aura: '33776306aa3fa6fead55ced8656be444',
    sera: 'b971992f2529a494215fdf9368cfa0dd',
    card: 'b62cd7a12de35f28cc1332b1ef609eb8',
    finalTitle: '41914178e78f02589b8e2760788a9da8',
    finalCreature: '3e4f1a4b2bc623c582b9845e0bcc9033'
  }
} as const

const itemIds = Object.values(FOREST_BAND.marketIds)

export const PACKAGE_MARKET = {
  version: 1,
  packages: [
    {
      slug: FOREST_BAND.slug,
      revision: FOREST_BAND.revision,
      itemIds
    }
  ]
}
