import { PRODUCT_NAME } from '@dfragon/lib'
import { createFileRoute } from '@tanstack/react-router'
import { AmplifyPage } from '#pages/amplify'
import {
  breadcrumbList,
  DNF_GAME,
  MAX_PREVIEW_ROBOTS,
  pageHead,
  SITE_ORGANIZATION,
  siteUrl
} from '#shared/lib/page-head'

const AMPLIFY_TITLE = '던파 강화, 증폭 기댓값 계산기'
const AMPLIFY_DESCRIPTION =
  '던전앤파이터(던파) 115레벨 강화, 증폭 기댓값 계산기. 실시간 경매장 시세로 일반, 안전, 최적 루트, 거지증폭 평균 비용과 운 분포(1~99%), 증폭 이벤트 효율을 비교합니다.'
const AMPLIFY_KEYWORDS = [
  '던전앤파이터',
  '던파',
  '증폭 기댓값 계산기',
  '강화 기댓값 계산기',
  '던파 증폭 계산기',
  '던파 강화 계산기',
  '안전 증폭',
  '최적 루트',
  '거지증폭',
  '운 분포',
  '증폭 이벤트',
  '경매장 시세'
] as const
const AMPLIFY_ARTICLE_URL = siteUrl('/blog/amplify-expected-cost')

export const Route = createFileRoute('/amplify')({
  ssr: true,
  head: () => {
    const url = siteUrl('/amplify')

    return pageHead({
      title: AMPLIFY_TITLE,
      path: '/amplify',
      description: AMPLIFY_DESCRIPTION,
      keywords: AMPLIFY_KEYWORDS,
      author: PRODUCT_NAME,
      robots: MAX_PREVIEW_ROBOTS,
      ogType: 'website',
      structuredData: [
        {
          '@type': 'WebApplication',
          '@id': `${url}#app`,
          name: AMPLIFY_TITLE,
          alternateName: [
            '강화, 증폭 기댓값 계산기',
            '던전앤파이터 증폭 기댓값 계산기',
            '던파 증폭 계산기',
            '던파 강화 계산기'
          ],
          url,
          description: AMPLIFY_DESCRIPTION,
          inLanguage: 'ko-KR',
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Web',
          browserRequirements: 'Requires JavaScript',
          isAccessibleForFree: true,
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'KRW'
          },
          publisher: SITE_ORGANIZATION,
          about: DNF_GAME,
          featureList: [
            '115레벨 무기, 방어구 강화와 증폭 평균 기대 비용 계산',
            '실시간 경매장 시세 연동과 사용자 단가 지정',
            '일반, 안전, 최적 루트, 거지증폭 비용 비교',
            '운 분포(1~99% 백분위) 예산 계산',
            '평상시와 증폭 이벤트 효율 비교',
            '캐릭터 장비 불러오기와 목표 명성, 점수 시뮬레이션'
          ],
          subjectOf: {
            '@type': 'BlogPosting',
            '@id': `${AMPLIFY_ARTICLE_URL}#article`,
            name: '강화, 증폭 계산기에서 기대 비용과 운 분포 50%는 왜 다를까요?',
            url: AMPLIFY_ARTICLE_URL
          }
        },
        breadcrumbList([
          { name: '홈', path: '/' },
          { name: AMPLIFY_TITLE, path: '/amplify' }
        ])
      ]
    })
  },
  component: AmplifyPage
})
