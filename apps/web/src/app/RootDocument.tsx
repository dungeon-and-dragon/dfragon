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

export function RootDocument({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <html lang="ko" data-theme="public-web" data-color-mode="light">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="color-scheme" content="only light" />
        {/* 브라우저 UI는 CSS 변수를 읽지 않아 theme.css의 --color-web-outer 값을 넣는다. */}
        <meta name="theme-color" content="#f2f7fd" />
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: LOAD_GOOGLE_TAG_MANAGER }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
