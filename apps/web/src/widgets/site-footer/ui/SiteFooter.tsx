import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import { PRODUCT_NAME } from '@dfragon/lib'
import {
  ChatTextIcon,
  ChevronRightIcon,
  CloseIcon,
  EnvelopeIcon,
  ExternalLinkIcon,
  IconButton,
  Popover
} from '@dfragon/ui'
import { Link, useLocation } from '@tanstack/react-router'
import type { ComponentProps, ReactNode } from 'react'
import kakaoTalkLogo from '#shared/assets/kakaotalk.png'
import neopleOpenApiColorLogo from '#shared/assets/neople-open-api-color.png'
import { CONTACT_EMAIL, NEOPLE_COPYRIGHT_NOTICE } from '#shared/config/site-information'
import { isMultisearchPath, NEW_TAB_LINK } from '#shared/lib/navigation'

const NEOPLE_API_URL = 'https://developers.neople.co.kr'
const KAKAOTALK_URL = 'https://pf.kakao.com/_HXtkX/chat'

const renderContactTrigger: ComponentProps<typeof Popover.Trigger>['render'] = (
  props,
  { open }
) => (
  <IconButton
    {...props}
    aria-label={open ? '문의하기 닫기' : '문의하기'}
    size="lg"
    icon={open ? <CloseIcon /> : <ChatTextIcon className="size-icon-md -translate-y-px" />}
  />
)

function ContactMenu(): React.JSX.Element {
  return (
    <Popover.Root>
      <Popover.Trigger
        className="site-contact-trigger rounded-full bg-canvas text-fg"
        render={renderContactTrigger}
      />
      <Popover.Popup
        side="top"
        align="end"
        sideOffset={12}
        render={<div className="site-contact-popup grid gap-3 p-4" />}
      >
        <div className="grid gap-1">
          <Popover.Title render={<h2 className="text-xl font-bold" />}>문의하기</Popover.Title>
          <span className="text-sm text-fg-muted">개선이 필요하다면 알려 주세요.</span>
        </div>
        <div aria-hidden="true" className="-mb-px h-px bg-line" />
        <a
          className="site-contact-kakao focus-ring flex items-center gap-2 rounded-panel px-3 py-4 text-fg no-underline"
          href={KAKAOTALK_URL}
          {...NEW_TAB_LINK}
        >
          <img src={kakaoTalkLogo} alt="" width={40} height={40} className="rounded-control" />
          <span className="grid flex-1 gap-1">
            <strong className="text-sm">카카오톡 채널 문의</strong>
            <span className="text-xs text-fg-muted">의견 하나하나 소중하게 받습니다.</span>
          </span>
          <ChevronRightIcon className="size-icon-md text-fg-muted" />
        </a>
      </Popover.Popup>
    </Popover.Root>
  )
}

export function SiteFooter({ children }: { children?: ReactNode }): React.JSX.Element {
  const desktop = useMediaQuery('(width >= 768px)', { defaultMatches: false })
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
            <a href={KAKAOTALK_URL} {...NEW_TAB_LINK} className="focus-ring">
              카카오톡 문의
              <ExternalLinkIcon className="size-icon-sm" aria-hidden="true" />
            </a>
          </div>
        </nav>
        <div className="site-footer-notice">
          <p>{NEOPLE_COPYRIGHT_NOTICE}</p>
          <a className="site-footer-email focus-ring" href={'mailto:' + CONTACT_EMAIL}>
            <EnvelopeIcon className="size-icon-sm" />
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
      {desktop && <ContactMenu />}
    </footer>
  )
}
