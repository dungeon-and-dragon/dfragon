import { formatNumber } from '@dfragon/lib/number-format'
import { Tabs } from '@dfragon/ui'
import { BoardTime } from './BoardTime'
import { type PostId, posts } from './BoardBlog'

const CATEGORIES = [
  { id: 'all', label: '전체' },
  { id: 'tool', label: '도구' },
  { id: 'blog', label: '블로그' },
  { id: 'stats', label: '통계' },
  { id: 'update', label: '업데이트' }
] as const

type FeedCategory = Exclude<(typeof CATEGORIES)[number]['id'], 'all'>
type Thumbnail = 'ocr' | 'skills' | 'oath' | 'skilltab' | 'prices'

type FeedEntry = {
  category: FeedCategory
  title: string
  excerpt: string
  date: string
  thumbnail?: Thumbnail
  post?: PostId
}

const ENTRIES: FeedEntry[] = [
  {
    category: 'tool',
    title: '미궁 지도 공개',
    excerpt:
      '보물방 위치부터 보스 방까지 한눈에 보고, 방을 고르면 갈림길마다 필요한 조건을 확인할 수 있습니다.',
    date: '2026-12-21T10:30:00+09:00'
  },
  {
    category: 'blog',
    title: posts['multisearch-ocr'].title,
    excerpt: posts['multisearch-ocr'].lead,
    date: posts['multisearch-ocr'].date,
    thumbnail: 'ocr',
    post: 'multisearch-ocr'
  },
  {
    category: 'stats',
    title: '직업별 스킬 채택률과 개화 분포 집계',
    excerpt: '12월 18일 기준으로 전직별 스킬 채택률과 개화 Ⅰ, Ⅱ의 선택 비율을 집계했습니다.',
    date: '2026-12-18T09:00:00+09:00',
    thumbnail: 'skills'
  },
  {
    category: 'update',
    title: '서약 탭에 묵언의 진의 선택 횟수 추가',
    excerpt:
      '서약 세트별 선택지 3종과 묵언의 진의 효과별 선택 횟수를 한 화면에 정리했습니다. 최종 데미지와 쿨타임 감소 횟수를 색으로 구분합니다.',
    date: '2026-12-15T15:00:00+09:00',
    thumbnail: 'oath'
  },
  {
    category: 'blog',
    title: posts['skilltab-split'].title,
    excerpt: posts['skilltab-split'].lead,
    date: posts['skilltab-split'].date,
    thumbnail: 'skilltab',
    post: 'skilltab-split'
  },
  {
    category: 'update',
    title: '마부 현황, 경매장 카드 최저가 비교 열 추가',
    excerpt:
      '부위별 마법부여 카드의 경매장 최저가와 보주 가격을 나란히 비교할 수 있습니다. 시세가 없는 항목은 0골드와 구분해 대시로 표시합니다.',
    date: '2026-11-18T11:30:00+09:00',
    thumbnail: 'prices'
  }
]

function FeedThumbnail({ kind }: { kind: Thumbnail }): React.JSX.Element {
  return (
    <div className={`web2811-thumbnail web2811-thumbnail-${kind}`} aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
      <span />
      <span />
    </div>
  )
}

function FeedCard({
  entry,
  onRead,
  onOpenOath
}: {
  entry: FeedEntry
  onRead: (post: PostId) => void
  onOpenOath: () => void
}): React.JSX.Element {
  const { category, date, excerpt, post, thumbnail, title } = entry
  const label = CATEGORIES.find(({ id }) => id === category)?.label
  const lead = category === 'tool'
  const interactive = post !== undefined || thumbnail === 'oath'

  function openEntry(): void {
    if (post !== undefined) {
      onRead(post)

      return
    }

    onOpenOath()
  }

  const copy = (
    <div className="web2811-feed-copy">
      <div className="web2811-badges">
        <span className={`web2811-badge${category === 'blog' || lead ? ' web2811-badge-ice' : ''}`}>
          {label}
        </span>
        {lead && <span className="web2811-badge web2811-badge-beta">Beta</span>}
      </div>
      <h2>{title}</h2>
      <p>{excerpt}</p>
      <div className="web2811-feed-meta">
        <BoardTime date={date} />
        {post !== undefined && <span>글 읽기</span>}
      </div>
    </div>
  )

  if (lead) {
    return (
      <article className="web2811-feed-lead">
        <img
          className="web2811-ice"
          src="./boards/web2811/ice.png"
          alt=""
          width={1024}
          height={512}
        />
        {copy}
      </article>
    )
  }

  const row = (
    <>
      {copy}
      {thumbnail !== undefined && <FeedThumbnail kind={thumbnail} />}
    </>
  )

  return (
    <article className="web2811-feed-row">
      {interactive ? (
        <div className="web2811-feed-action">
          {row}
          <button type="button" aria-label={title} onClick={openEntry} />
        </div>
      ) : (
        row
      )}
    </article>
  )
}

export function BoardFeed({
  onRead,
  onOpenOath
}: {
  onRead: (post: PostId) => void
  onOpenOath: () => void
}): React.JSX.Element {
  return (
    <section className="web2811-feed">
      <h1>최근 소식</h1>
      <Tabs.Root defaultValue="all">
        <Tabs.List aria-label="소식 분류">
          {CATEGORIES.map(({ id, label }) => (
            <Tabs.Tab value={id} key={id}>
              {label}{' '}
              <span className="web2811-feed-count">
                {formatNumber(
                  id === 'all'
                    ? ENTRIES.length
                    : ENTRIES.filter(({ category }) => category === id).length
                )}
              </span>
            </Tabs.Tab>
          ))}
        </Tabs.List>
        {CATEGORIES.map(({ id }) => (
          <Tabs.Panel value={id} key={id}>
            {ENTRIES.filter(({ category }) => id === 'all' || category === id).map((entry) => (
              <FeedCard key={entry.date} entry={entry} onRead={onRead} onOpenOath={onOpenOath} />
            ))}
          </Tabs.Panel>
        ))}
      </Tabs.Root>
    </section>
  )
}
