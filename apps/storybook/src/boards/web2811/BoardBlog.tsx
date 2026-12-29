import { formatNumber } from '@dfragon/lib/number-format'
import { Collapsible, MotionChevron, DataTable, TableScroll, useDataTable } from '@dfragon/ui'
import { type ReactNode, useState } from 'react'
import { BoardTime } from './BoardTime'

type Section = {
  id: string
  title: string
  body: ReactNode
}

type Post = {
  title: string
  date: string
  lead: string
  sections: Section[]
}

const PARTY_LOOKUP_STEPS = [
  { step: '마을 판정', input: '공유 프레임', detail: '오른쪽 위 지구본 아이콘 확인' },
  { step: '이름 영역 분리', input: '파티, 공대 창', detail: '닉네임 영역 분리, 이진화' },
  { step: '닉네임 조회', input: '인식한 이름', detail: '전체 서버 검색 후 상세 정보 확인' }
]

function PartyLookupSteps(): React.JSX.Element {
  const table = useDataTable({
    data: PARTY_LOOKUP_STEPS,
    getRowId: (row) => row.step,
    columns: [
      { id: 'step', header: <th scope="col">단계</th>, cell: (row) => <td>{row.step}</td> },
      { id: 'input', header: <th scope="col">입력</th>, cell: (row) => <td>{row.input}</td> },
      { id: 'detail', header: <th scope="col">처리 내용</th>, cell: (row) => <td>{row.detail}</td> }
    ]
  })

  return (
    <TableScroll>
      <DataTable table={table} />
    </TableScroll>
  )
}

export const posts = {
  'multisearch-ocr': {
    title: '멀티서치 OCR로 파티원 이름 읽기',
    date: '2026-12-19T18:20:00+09:00',
    lead: '게임 창 캡처에서 파티원 4명의 이름 칸을 잘라 내고, 반투명 배경 위의 비슷한 한글을 구분해 검색까지 이은 과정을 정리했습니다.',
    sections: [
      {
        id: 'capture',
        title: '게임 창에서 이름 영역 찾기',
        body: (
          <>
            <p>
              화면 공유를 시작하면 파티 창에서 각 파티원의 이름 영역을 찾습니다. 이름 칸의 위치는 창
              크기와 파티 구성에 따라 달라져, 파티 창의 기준점을 먼저 찾고 각 이름 칸을 잘라 냅니다.
            </p>
            <figure className="web2811-blog-figure">
              <div>
                <strong>1. 파티 화면 캡처</strong>
                <span>마을 지구본 감지</span>
                <ul>
                  <li>캐릭터1</li>
                  <li>캐릭터2</li>
                  <li>캐릭터3</li>
                  <li>캐릭터4</li>
                </ul>
              </div>
              <div>
                <strong>2. 닉네임 영역 분리</strong>
                <span>배경 제거 마스크</span>
                <ul>
                  <li>캐릭터1</li>
                  <li>캐릭터2</li>
                </ul>
              </div>
              <div>
                <strong>3. 닉네임 인식과 조회</strong>
                <span>단일 일치</span>
                <p>캐릭터1, 카인</p>
                <span>동명 캐릭터</span>
                <p>캐릭터2, 후보 {formatNumber(2)}명</p>
              </div>
            </figure>
          </>
        )
      },
      {
        id: 'ocr',
        title: '반투명 배경에서 한글 읽기',
        body: (
          <>
            <p>
              게임의 파티 창 배경은 반투명이라 뒤에 무엇이 있는지에 따라 같은 글자도 다르게
              보입니다. 글자 영역을 흑백으로 나눈 뒤 획 주변의 노이즈를 줄여 OCR에 넘깁니다. 작은
              글자에서는 븜과 븡처럼 획이 비슷한 글자를 잘못 읽는 일이 있었습니다.
            </p>
            <p>
              같은 닉네임을 서로 다른 배경에서 읽어 봤습니다. 인식 결과가 다르면 원본과 글자 영역을
              나란히 놓고, 어느 획이 끊겼는지 확인했습니다.
            </p>
            <p className="web2811-callout">
              화면 공유 이미지와 붙여 넣은 스크린샷은 브라우저에서 처리합니다. 검색에는 읽어 낸
              닉네임과 선택한 서버를 사용합니다.
            </p>
          </>
        )
      },
      {
        id: 'town',
        title: '마을 자동 인식과 동명 후보 처리',
        body: (
          <>
            <p>
              마을에서는 약 1초마다 오른쪽 위의 지구본 아이콘을 확인합니다. 지난번과 다른 구성이 두
              번 연속 같게 보일 때 다시 인식합니다. 던전에 들어가면 직전 표를 유지합니다.
            </p>
            <p>
              여러 서버에 같은 닉네임이 있으면 파티 창의 얼굴을 후보의 초상화와 비교합니다. 외형까지
              비슷해서 한 명으로 좁히기 어려울 때는 이름 옆의 후보 버튼을 눌러 직접 고를 수
              있습니다.
            </p>
            <PartyLookupSteps />
          </>
        )
      }
    ]
  },
  'skilltab-split': {
    title: '스킬 창 배치를 직업별 파일로 나눈 과정',
    date: '2026-12-04T20:15:00+09:00',
    lead: '스킬을 볼 때 해당 직업의 파일만 불러옵니다. 휴대폰에서도 11열을 한눈에 볼 수 있도록 간격을 조절했습니다.',
    sections: [
      {
        id: 'bundle',
        title: '단일 파일에서 직업별 묶음으로',
        body: (
          <>
            <p>
              캐릭터 상세의 스킬 탭과 버프 강화 탭은 게임의 스킬 창 좌표를 그대로 따릅니다. 처음에는
              모든 직업의 배치와 설명 문구를 하나의 파일에 담았습니다. 캐릭터 한 명을 볼 때도 다른
              직업 데이터를 함께 내려받았습니다.
            </p>
            <p>
              공통 인덱스에 직업별 파일 경로와 공통 표식을 두고, 화면은 현재 캐릭터 직업의 파일과
              아이콘 스프라이트만 받도록 나눴습니다. 다크나이트와 크리에이터는 전직 상태와 관계없이
              공통 배치를 씁니다.
            </p>
          </>
        )
      },
      {
        id: 'grid',
        title: '좁은 화면에서 11열 유지하기',
        body: (
          <p>
            스킬 창은 11열 격자라 375px 폭의 휴대폰 화면에서 가로 스크롤이 생기기 쉽습니다. 스킬
            창의 컨테이너 폭에 맞춰 아이콘과 열 간격을 조정해 11열 전체가 화면에 들어오도록
            했습니다.
          </p>
        )
      }
    ]
  },
  'job-name-rule': {
    title: '전직 이름이 같을 때 캐릭터를 구분하는 법',
    date: '2026-11-12T19:00:00+09:00',
    lead: '표와 캐릭터 요약에서 전직 이름이 한눈에 읽히도록 표기 방식을 통일했습니다.',
    sections: [
      {
        id: 'prefix',
        title: '전직명 표기',
        body: (
          <p>
            대부분의 캐릭터가 진각성을 마친 상태라 표의 여러 행이 같은 글자로 시작합니다. 화면에서
            진각성 접두어와 공백을 지워 전직명을 바로 읽을 수 있게 했습니다. API 요청과 필터
            저장에는 원래 값을 사용합니다.
          </p>
        )
      },
      {
        id: 'gender',
        title: '동명 전직과 역할',
        body: (
          <p>
            남녀에 같은 전직 이름이 있을 때 성별을 괄호에 붙입니다. 남성 크루세이더는 역할에 따라
            딜러 또는 버퍼를 함께 표시합니다. 캐릭터 표, 요약, 통계에서 이 규칙을 공통으로 씁니다.
          </p>
        )
      }
    ]
  }
} satisfies Record<string, Post>

export type PostId = keyof typeof posts

export function BoardBlog({
  postId,
  onRead
}: {
  postId: PostId
  onRead: (post: PostId) => void
}): React.JSX.Element {
  const post = posts[postId]
  const [wide] = useState(() => window.matchMedia('(width >= 1024px)').matches)

  return (
    <div className="web2811-blog">
      <article className="web2811-article">
        <header className="web2811-article-head">
          <span className="web2811-badge web2811-badge-ice">블로그</span>
          <h1>{post.title}</h1>
          <p>{post.lead}</p>
          <div className="web2811-feed-meta">
            <BoardTime date={post.date} />
          </div>
        </header>
        <div className="web2811-article-body">
          {post.sections.map(({ id, title, body }) => (
            <section key={id}>
              <h2 id={id}>{title}</h2>
              {body}
            </section>
          ))}
        </div>
      </article>
      <aside className="web2811-blog-rail" aria-label="글 목차와 다른 글">
        <Collapsible.Root className="web2811-blog-group" defaultOpen={wide}>
          <Collapsible.Trigger className="web2811-heading">
            목차 <MotionChevron variant="tree" className="web2811-chevron" />
          </Collapsible.Trigger>
          <Collapsible.Panel>
            <ul>
              {post.sections.map(({ id, title }) => (
                <li key={id}>
                  <a href={`#${id}`}>{title}</a>
                </li>
              ))}
            </ul>
          </Collapsible.Panel>
        </Collapsible.Root>
        <Collapsible.Root className="web2811-blog-group" defaultOpen={wide}>
          <Collapsible.Trigger className="web2811-heading">
            다른 글 <MotionChevron variant="tree" className="web2811-chevron" />
          </Collapsible.Trigger>
          <Collapsible.Panel>
            <ul>
              {(Object.keys(posts) as PostId[]).map((id) => {
                function readPost(): void {
                  onRead(id)
                }

                return (
                  <li key={id}>
                    <button
                      type="button"
                      aria-current={id === postId ? 'page' : undefined}
                      onClick={readPost}
                    >
                      <strong>{posts[id].title}</strong>
                      <BoardTime date={posts[id].date} />
                    </button>
                  </li>
                )
              })}
            </ul>
          </Collapsible.Panel>
        </Collapsible.Root>
      </aside>
    </div>
  )
}
