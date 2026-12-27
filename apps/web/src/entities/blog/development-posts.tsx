import type { BlogPost } from './index'
import { forestBandPost } from './forest-band'

export const developmentBlogPosts: readonly BlogPost[] = [
  forestBandPost,
  {
    slug: 'example-multisearch-ocr',
    title: '[예시] 멀티서치가 파티원 이름을 읽는 과정',
    published: true,
    publishedAt: '2026-12-21T10:20:00+09:00',
    lead: '게임 화면에서 읽은 파티원 이름이 검색 결과로 이어지는 과정을 정리했습니다.',
    tool: { label: '멀티서치', to: '/lab/multisearch' },
    sections: [
      {
        id: 'name-area',
        title: '파티원 이름 칸 읽기',
        body: (
          <p>
            게임 창을 공유하면 파티원 이름이 있는 영역을 찾아 OCR로 읽습니다. 이름 칸 뒤에 게임
            화면이 비치면 획을 구분하기 어려울 수 있습니다. 한 글자만 달라도 다른 이름으로 검색되기
            때문에 표에 들어간 이름이 게임 화면과 같은지 확인합니다.
          </p>
        )
      },
      {
        id: 'search-results',
        title: '검색 결과에서 서버 확인하기',
        body: (
          <p>
            이름이 다르게 읽혔다면 표에서 직접 고칠 수 있습니다. 이름이 같은 캐릭터가 여러 명이면
            후보를 펼쳐 서버와 직업을 확인하고 해당 캐릭터를 고릅니다.
          </p>
        )
      }
    ]
  },
  {
    slug: 'example-equipment-simulator',
    title: '[예시] 장비 시뮬레이터로 교체 전후 비교하기',
    published: true,
    publishedAt: '2026-12-18T18:45:00+09:00',
    lead: '캐릭터가 착용한 장비에서 시작해 바꿀 부위와 마법부여를 골라 점수 변화를 확인합니다.',
    tool: { label: '장비 시뮬레이터', to: '/simulator' },
    sections: [
      {
        id: 'choose-slot',
        title: '바꿀 부위 고르기',
        body: (
          <p>
            캐릭터를 검색한 뒤 장비 목록에서 바꿀 부위를 고릅니다. 예를 들어 마법부여만 바꿨을 때의
            차이가 궁금하면 장비와 강화 수치는 그대로 두고 마법부여를 선택합니다.
          </p>
        )
      },
      {
        id: 'compare-score',
        title: '점수 차이 확인하기',
        body: (
          <p>
            화면 위에서 적용 전후의 장비 점수나 버프 점수를 확인합니다. 다른 부위도 함께 바꿔 볼 수
            있습니다. 초기화를 누르면 캐릭터를 처음 열었을 때의 장비로 돌아갑니다.
          </p>
        )
      }
    ]
  }
]
