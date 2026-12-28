import { PRODUCT_NAME } from '@dfragon/lib'
import { ChevronUpIcon, ExternalLinkIcon, IconButton } from '@dfragon/ui'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import neopleOpenApiColorLogo from '#shared/assets/neople-open-api-color.png'
import { CONTACT_EMAIL, NEOPLE_COPYRIGHT_NOTICE } from '#shared/config/site-information'

const NEOPLE_API_URL = 'https://developers.neople.co.kr'
const KAKAOTALK_URL = 'https://open.kakao.com/o/s4DACAZi'

export function SiteFooter({
  children,
  onBackToTop
}: {
  children?: ReactNode
  onBackToTop?: () => void
}): React.JSX.Element {
  function moveToTop(): void {
    const allowsMotion = window.matchMedia('(prefers-reduced-motion: no-preference)').matches

    onBackToTop?.()
    window.scrollTo({ top: 0, behavior: allowsMotion ? 'smooth' : 'instant' })
  }

  return (
    <footer className="site-footer" aria-label="사이트 정보">
      <div className="site-footer-inner">
        <nav className="site-footer-policy" aria-label="약관">
          <Link to="/terms" className="focus-ring">
            이용약관
          </Link>
          <Link to="/privacy" className="site-footer-privacy focus-ring">
            개인정보처리방침
          </Link>
          <a href={KAKAOTALK_URL} target="_blank" rel="noopener noreferrer" className="focus-ring">
            카카오톡 문의
            <ExternalLinkIcon className="size-icon-sm" aria-hidden="true" />
          </a>
        </nav>
        <div className="site-footer-notice">
          <p>{NEOPLE_COPYRIGHT_NOTICE}</p>
          <a className="site-footer-email focus-ring" href={'mailto:' + CONTACT_EMAIL}>
            <svg
              className="size-icon-sm"
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m4 7 8 6 8-6" />
            </svg>
            {CONTACT_EMAIL}
          </a>
        </div>
        <div className="site-footer-brands">
          <Link
            to="/"
            activeOptions={{ exact: true, includeSearch: false }}
            aria-label={PRODUCT_NAME + ' 첫 화면'}
            className="focus-ring"
          >
            <img src="/icons/dfragon-logo.svg" alt="" width={136} height={32} />
          </Link>
          <a href={NEOPLE_API_URL} target="_blank" rel="noopener noreferrer" className="focus-ring">
            <img src={neopleOpenApiColorLogo} alt="Neople 오픈 API" width={86} height={24} />
          </a>
        </div>
        <div className="site-footer-top">
          <IconButton
            type="button"
            aria-label="맨 위로"
            size="lg"
            icon={<ChevronUpIcon />}
            onClick={moveToTop}
          />
        </div>
        {children}
      </div>
    </footer>
  )
}
