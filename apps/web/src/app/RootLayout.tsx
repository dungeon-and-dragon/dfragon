import { sitePostsQuery } from '#entities/blog'
import { Outlet, useRouter, useRouterState } from '@tanstack/react-router'
import { AccountSessionProvider } from '#entities/account'
import { use, useEffect, useEffectEvent, useState } from 'react'
import {
  type BrowserHost,
  BrowserHostContext,
  ClientHostContext,
  ScreenCaptureProvider,
  useScreenCaptureContext,
  WEB_CAPTURE_TEXTS
} from '#features/capture-search'
import { PageNoteTarget } from '#shared/ui/page-note-target'
import { TopLoadingProvider } from '#shared/ui/TopLoadingBar'
import { SiteFrame } from './SiteFrame'
import { useSitePosts } from './use-site-posts'

// 다른 화면을 보는 동안 공유가 끝나도 연결 상태가 남지 않도록 화면 공유 칩 대신 화면들 위에서 구독한다.
// 화면 옆에 형제로 두면 서버가 그린 트리와 모양이 달라져 화면 안의 useId 값이 어긋나므로 화면을 감싼다.
function ScreenShareEndings({
  host,
  children
}: {
  host: BrowserHost
  children: React.ReactNode
}): React.ReactNode {
  const { selectSource } = useScreenCaptureContext().partyCapture.source
  const onShareEnded = useEffectEvent(() => selectSource(''))

  useEffect(() => host.onScreenShareEnded(onShareEnded), [host])

  return children
}

// 화면을 옮겨도 화면 공유 연결과 표 상태가 남도록 캡처 provider를 화면들 위에 둔다. host는 브라우저에만 있고
// 캡처를 쓰는 멀티서치는 서버에서 그리지 않으므로, 서버에서는 provider 없이 화면만 그린다.
function CaptureScope({ children }: { children: React.ReactNode }): React.ReactNode {
  const host = use(BrowserHostContext)

  if (host === null) {
    return children
  }

  return (
    <ClientHostContext value={host}>
      <ScreenCaptureProvider texts={WEB_CAPTURE_TEXTS}>
        <ScreenShareEndings host={host}>{children}</ScreenShareEndings>
      </ScreenCaptureProvider>
    </ClientHostContext>
  )
}

const POST_PATH = /^\/(?:blog|notices)(?:\/|$)/

function LiveSiteFrame({
  children,
  footerDetails
}: {
  children: React.ReactNode
  footerDetails: React.ReactNode
}) {
  const router = useRouter()
  const standalone = useRouterState({
    select: ({ matches }) => matches.some(({ routeId }) => routeId === '/skill-code')
  })
  const { blogPosts, refetch } = useSitePosts()

  useEffect(() => {
    return router.subscribe('onBeforeNavigate', ({ fromLocation, pathChanged, toLocation }) => {
      if (!fromLocation || (!pathChanged && fromLocation.searchStr === toLocation.searchStr)) {
        return
      }

      router.options.context.queryClient.cancelQueries({ queryKey: sitePostsQuery.queryKey })

      // 블로그와 공지사항에 진입할 때는 loader가 갱신하지만 쿼리만 바뀌면 다시 실행되지 않는다.
      if (!pathChanged || !POST_PATH.test(toLocation.pathname)) {
        refetch()
      }
    })
  }, [router, refetch])

  return (
    <SiteFrame standalone={standalone} blogPosts={blogPosts} footerDetails={footerDetails}>
      {children}
    </SiteFrame>
  )
}

export function RootLayout(): React.JSX.Element {
  const [noteTarget, setNoteTarget] = useState<HTMLElement | null>(null)

  return (
    <AccountSessionProvider>
      <PageNoteTarget value={noteTarget}>
        <TopLoadingProvider>
          <LiveSiteFrame
            footerDetails={<div className="site-footer-details" ref={setNoteTarget} />}
          >
            <CaptureScope>
              <Outlet />
            </CaptureScope>
          </LiveSiteFrame>
        </TopLoadingProvider>
      </PageNoteTarget>
    </AccountSessionProvider>
  )
}
