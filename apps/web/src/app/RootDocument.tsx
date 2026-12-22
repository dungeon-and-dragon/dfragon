import { HeadContent, Scripts } from '@tanstack/react-router'

// dev.dfragon.com과 로컬도 같은 빌드를 띄우므로 운영 주소에서만 Google Tag Manager를 불러 통계를 섞지 않는다.
const LOAD_GOOGLE_TAG_MANAGER = `if (location.hostname === 'dfragon.com') {
  window.dataLayer = window.dataLayer || []
  window.gtag = function gtag() {
    dataLayer.push(arguments)
  }
  gtag('js', new Date())
  const script = document.createElement('script')
  script.async = true
  script.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-PTWGTSG2'
  document.head.append(script)
}`

// iOS Safari는 글자가 16px보다 작은 입력 칸에 포커스하면 화면을 확대한다. iOS는 maximum-scale이 있어도
// 손가락 확대를 막지 않으므로 iOS에서만 붙여 포커스 확대만 끈다. 다른 기기에서는 손가락 확대까지 막혀 붙이지 않는다.
// iPadOS Safari는 Mac으로 알리므로 터치 지점 수로 가린다.
const DISABLE_IOS_FOCUS_ZOOM = `if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
  document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=1')
}`

export function RootDocument({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <html lang="ko" data-theme="public-web" data-color-mode="light">
      <head>
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1.0"
          suppressHydrationWarning
        />
        <meta name="color-scheme" content="only light" />
        {/* 브라우저 UI는 CSS 변수를 읽지 않아 theme.css의 --color-web-outer 값을 넣는다. */}
        <meta name="theme-color" content="#f2f7fd" />
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: DISABLE_IOS_FOCUS_ZOOM }} />
        <script dangerouslySetInnerHTML={{ __html: LOAD_GOOGLE_TAG_MANAGER }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
