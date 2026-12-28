import { sitePostKind, type SitePostDetail } from '@dfragon/lib/site-posts'
import { Button, Switch, TableScroll, Tabs } from '@dfragon/ui'
import { useEffect, useState } from 'react'
import { OpsRequestFailure } from '#ops-api/ops-client'
import type { PostRow } from '#ops-api/ops-schemas'
import { useSitePosts, useSitePost } from '#ops-app/ops-queries'
import { seoulDateTime } from '#ops-app/format'
import { PostEditor } from './PostEditor'
import { panelClasses } from './panel-classes'

type Kind = SitePostDetail['kind']
type EditId = number | 'new'
type EditProps = {
  id: number
  kind: Kind
  close: () => void
  save: ReturnType<typeof useSitePosts>['save']
}

function EditPost({ id, ...props }: EditProps) {
  const detail = useSitePost(id)

  if (detail.data) {
    return <PostEditor {...props} post={detail.data} />
  }

  return (
    <div className="section">
      {detail.isError ? (
        <p className="state state-error" role="alert">
          글을 불러오지 못했습니다.
        </p>
      ) : (
        <p className="state">불러오는 중</p>
      )}
      <Button onClick={props.close}>목록</Button>
    </div>
  )
}

const MAX_DELAY = 2_147_483_647

function usePublicationTime(posts: readonly PostRow[] | undefined) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    let timer: number

    function refresh() {
      const current = Date.now()
      setNow(current)
      let next = Infinity

      for (const post of posts ?? []) {
        const time = Date.parse(post.publishedAt)

        if (post.shown && time > current) {
          next = Math.min(next, time)
        }
      }

      if (next !== Infinity) {
        timer = window.setTimeout(refresh, Math.min(next - current, MAX_DELAY))
      }
    }

    refresh()

    return () => window.clearTimeout(timer)
  }, [posts])

  return now
}

function PostRowView({
  post,
  edit,
  visibility,
  readAt
}: {
  readAt: number
  post: PostRow
  edit: (id: number) => void
  visibility: ReturnType<typeof useSitePosts>['visibility']
}) {
  const { id, title, slug, version, shown, publishedAt } = post

  function toggle(checked: boolean) {
    visibility.mutate({ id, version, shown: checked })
  }

  function open() {
    edit(id)
  }

  const scheduled = shown && Date.parse(publishedAt) > readAt
  const status = shown ? '공개' : '비공개'

  return (
    <tr>
      <td>
        <span className="font-semibold">{title}</span>
        <div className="text-xs text-fg-subtle">{slug}</div>
      </td>
      <td>{seoulDateTime(publishedAt).slice(0, 16).replace('T', ' ')}</td>
      <td>
        <div className="flex items-center gap-2">
          <Switch
            aria-label={title + ' 공개'}
            checked={shown}
            disabled={visibility.isPending}
            onCheckedChange={toggle}
          />
          {scheduled ? '예약' : status}
        </div>
      </td>
      <td>
        <Button size="sm" disabled={visibility.isPending} onClick={open}>
          수정
        </Button>
      </td>
    </tr>
  )
}

const kinds = [
  { id: 'blog', label: '블로그' },
  { id: 'notice', label: '공지사항' }
] as const

export function SitePostsPanel() {
  const [kind, setKind] = useState<Kind>('blog')
  const [editing, setEditing] = useState<EditId | null>(null)
  const { list, visibility, save } = useSitePosts()
  const now = usePublicationTime(list.data?.posts)

  function select(value: unknown) {
    setKind(sitePostKind.parse(value))
    visibility.reset()
  }

  function create() {
    setEditing('new')
  }

  function close() {
    save.reset()
    visibility.reset()
    setEditing(null)
  }

  if (editing === 'new') {
    return <PostEditor kind={kind} close={close} save={save} />
  }

  if (editing !== null) {
    return <EditPost id={editing} kind={kind} close={close} save={save} />
  }

  const conflict = visibility.error instanceof OpsRequestFailure && visibility.error.status === 409
  const posts = list.data?.posts.filter((post) => post.kind === kind) ?? []

  return (
    <section className={panelClasses.box} aria-label="게시글">
      <div className="flex items-center justify-between px-4 py-3">
        <h2 className="text-base font-bold">게시글</h2>
        <Button variant="primary" onClick={create}>
          새 글 작성
        </Button>
      </div>
      <Tabs.Root value={kind} onValueChange={select}>
        <Tabs.List aria-label="게시글 종류">
          {kinds.map((item) => (
            <Tabs.Tab key={item.id} value={item.id}>
              {item.label}
            </Tabs.Tab>
          ))}
        </Tabs.List>
        <Tabs.Panel value={kind} key={kind}>
          {list.isError && (
            <p role="alert" className="state state-error">
              목록을 불러오지 못했습니다.
            </p>
          )}
          {visibility.isError && (
            <p role="alert" className="state state-error">
              {conflict
                ? '글이 변경됐습니다. 최신 상태를 확인해 주세요.'
                : '공개 설정을 저장하지 못했습니다.'}
            </p>
          )}
          {list.isPending && <p className="state">불러오는 중</p>}
          {list.isSuccess && posts.length === 0 && <p className="state">등록된 글이 없습니다.</p>}
          {posts.length > 0 && (
            <TableScroll>
              <table className="table">
                <thead>
                  <tr>
                    <th>제목</th>
                    <th>게시 시각 (한국)</th>
                    <th>노출</th>
                    <th>편집</th>
                  </tr>
                </thead>
                <tbody>
                  {posts.map((post) => (
                    <PostRowView
                      readAt={now}
                      key={post.id}
                      post={post}
                      edit={setEditing}
                      visibility={visibility}
                    />
                  ))}
                </tbody>
              </table>
            </TableScroll>
          )}
        </Tabs.Panel>
      </Tabs.Root>
    </section>
  )
}
