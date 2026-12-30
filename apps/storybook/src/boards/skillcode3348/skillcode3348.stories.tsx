import type { Meta, StoryObj } from '@storybook/react-vite'
import { http } from 'msw'
import { characterImageUrl } from '#entities/character'
import { boardParameters, boardViewport } from '../board-viewport'
import { SkillCodeBoard, type Scene } from './SkillCodeBoard'
import { characters } from './skill-search'

const portraits = characters.map((character) => {
  const url = new URL(characterImageUrl(character))

  return http.get(`${url.origin}${url.pathname}`, () => fetch(character.image))
})

const meta = {
  id: 'boards-skill-code-3348',
  title: 'Boards/스킬 트리 코드',
  tags: ['ui-reusable'],
  parameters: {
    ...boardParameters,
    publicWebTheme: true,
    msw: portraits
  }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

function board(initial: Scene, width: 1440 | 375): Story {
  return {
    globals: boardViewport(width),
    render: () => <SkillCodeBoard initial={initial} />
  }
}

export const EmptyDesktop: Story = { name: '빈 화면 PC', ...board('empty', 1440) }
export const EmptyMobile: Story = { name: '빈 화면 모바일', ...board('empty', 375) }

export const SearchDesktop: Story = { name: '검색 결과 PC', ...board('search', 1440) }
export const SearchMobile: Story = { name: '검색 결과 모바일', ...board('search', 375) }

export const SingleDesktop: Story = { name: '단일 PC', ...board('single', 1440) }
export const SingleMobile: Story = { name: '단일 모바일', ...board('single', 375) }

export const SecondDesktop: Story = { name: '두 번째 코드 입력 PC', ...board('second', 1440) }
export const SecondMobile: Story = { name: '두 번째 코드 입력 모바일', ...board('second', 375) }

export const CompareDesktop: Story = { name: '비교 PC', ...board('compare', 1440) }
export const CompareMobile: Story = { name: '비교 모바일', ...board('compare', 375) }

export const CompareViewBDesktop: Story = {
  name: '두 번째 코드 보기 PC',
  ...board('compare-b', 1440)
}
export const CompareViewBMobile: Story = {
  name: '두 번째 코드 보기 모바일',
  ...board('compare-b', 375)
}

export const LoadingDesktop: Story = { name: '로딩 PC', ...board('loading', 1440) }
export const LoadingMobile: Story = { name: '로딩 모바일', ...board('loading', 375) }

export const InvalidDesktop: Story = { name: '잘못된 코드 PC', ...board('invalid', 1440) }
export const InvalidMobile: Story = { name: '잘못된 코드 모바일', ...board('invalid', 375) }

export const MismatchDesktop: Story = {
  name: '직업, 전직 불일치 PC',
  ...board('mismatch', 1440)
}
export const MismatchMobile: Story = {
  name: '직업, 전직 불일치 모바일',
  ...board('mismatch', 375)
}

export const LegacyDesktop: Story = { name: '구버전 비교 불가 PC', ...board('legacy', 1440) }
export const LegacyMobile: Story = { name: '구버전 비교 불가 모바일', ...board('legacy', 375) }

export const AwakeningDesktop: Story = {
  name: '미진각 비교 불가 PC',
  ...board('awakening', 1440)
}
export const AwakeningMobile: Story = {
  name: '미진각 비교 불가 모바일',
  ...board('awakening', 375)
}

export const LevelDesktop: Story = { name: '레벨 제한 비교 불가 PC', ...board('level', 1440) }
export const LevelMobile: Story = { name: '레벨 제한 비교 불가 모바일', ...board('level', 375) }
