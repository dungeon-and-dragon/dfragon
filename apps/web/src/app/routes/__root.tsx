import { PRODUCT_NAME } from '@dfragon/lib'
import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext } from '@tanstack/react-router'
import { RootDocument } from '#app/RootDocument'
import { RootLayout } from '#app/RootLayout'
import siteCss from '#app/site.css?url'
import { NotFoundPage } from '#pages/not-found'
import { siteUrl } from '#shared/lib/page-head'

const SITE_DESCRIPTION =
  'DFragon(디프래곤). 던전앤파이터 캐릭터 정보, 장비 통계. 파티와 공대는 스크린샷으로 한 번에 조회.'
const OG_IMAGE_URL = siteUrl('/og-image.png')

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: 'UTF-8' },
      // route가 제목을 정하지 않는 없는 주소 화면은 이 제목을 쓴다.
      { title: PRODUCT_NAME },
      { name: 'description', content: SITE_DESCRIPTION },
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: PRODUCT_NAME },
      { property: 'og:locale', content: 'ko_KR' },
      { property: 'og:description', content: '캐릭터 정보, 통계' },
      // 대표 이미지를 내지 않으면 링크 미리보기가 엑박을 띄우거나 화면의 첫 이미지를 가져가므로 투명 이미지를 낸다.
      // 너무 작은 이미지는 미리보기 서비스가 무시하므로 권장 크기로 둔다.
      { property: 'og:image', content: OG_IMAGE_URL },
      { property: 'og:image:type', content: 'image/png' },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { name: 'twitter:card', content: 'summary' },
      { name: 'twitter:image', content: OG_IMAGE_URL }
    ],
    links: [
      { rel: 'stylesheet', href: siteCss },
      { rel: 'icon', sizes: '16x16 32x32 48x48', href: '/favicon.ico' },
      { rel: 'icon', type: 'image/png', sizes: '64x64', href: '/favicon.png' },
      { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
      { rel: 'manifest', href: '/site.webmanifest' }
    ]
  }),
  ssr: true,
  shellComponent: RootDocument,
  component: RootLayout,
  notFoundComponent: NotFoundPage
})
