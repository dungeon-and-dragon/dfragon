import { PRODUCT_NAME } from '@dfragon/lib'
import { ExternalLinkIcon } from '@dfragon/ui'
import { Link, useLocation } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import neopleOpenApiColorLogo from '#shared/assets/neople-open-api-color.png'
import { CONTACT_EMAIL, NEOPLE_COPYRIGHT_NOTICE } from '#shared/config/site-information'
import { isMultisearchPath, NEW_TAB_LINK } from '#shared/lib/navigation'

const NEOPLE_API_URL = 'https://developers.neople.co.kr'
const KAKAOTALK_URL = 'https://open.kakao.com/o/s4DACAZi'

export function SiteFooter({ children }: { children?: ReactNode }): React.JSX.Element {
  const multisearch = useLocation({ select: (location) => isMultisearchPath(location.pathname) })
  const linkProps = multisearch ? NEW_TAB_LINK : undefined

  return (
    <footer className="site-footer" aria-label="사이트 정보">
      <div className="site-footer-inner">
        <nav className="site-footer-links" aria-label="사이트 하단 메뉴">
          <div className="site-footer-link-group">
            <Link
              to="/notices"
              activeOptions={{ exact: true, includeSearch: false }}
              className="focus-ring"
              {...linkProps}
            >
              공지사항
            </Link>
            <Link
              to="/blog"
              activeOptions={{ exact: true, includeSearch: false }}
              className="focus-ring"
              {...linkProps}
            >
              블로그
            </Link>
          </div>
          <div className="site-footer-link-group">
            <Link to="/terms" className="focus-ring" {...linkProps}>
              이용약관
            </Link>
            <Link to="/privacy" className="site-footer-privacy focus-ring" {...linkProps}>
              개인정보처리방침
            </Link>
            <a
              href={KAKAOTALK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="focus-ring"
            >
              카카오톡 문의
              <ExternalLinkIcon className="size-icon-sm" aria-hidden="true" />
            </a>
          </div>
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
            {...linkProps}
            className="focus-ring"
          >
            <img src="/icons/dfragon-logo.svg" alt="" width={136} height={32} />
          </Link>
          <a href={NEOPLE_API_URL} target="_blank" rel="noopener noreferrer" className="focus-ring">
            <img src={neopleOpenApiColorLogo} alt="Neople 오픈 API" width={86} height={24} />
          </a>
        </div>
        {children}
      </div>
    </footer>
  )
}
