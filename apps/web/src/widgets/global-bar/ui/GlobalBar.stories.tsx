import type { Meta, StoryObj } from '@storybook/react-vite'
import { useRef } from 'react'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { CharacterSearchBox } from './CharacterSearchBox'
import { SiteNavigation } from './SiteNavigation'
import { SitePathTrail } from './SitePathTrail'
import { TodayGrade } from './TodayGrade'

const meta = {
  title: 'Patterns/상단 바와 검색창',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

function NavigationExample() {
  const main = useRef<HTMLElement>(null)

  return (
    <div className="site-workspace min-h-dvh">
      <SiteNavigation main={main} />
      <main ref={main} tabIndex={-1} />
    </div>
  )
}

export const 상단바: Story = {
  name: '사이트 메뉴',
  parameters: { msw: [todayGradeHandlers.grade(13)] },
  render: () => (
    <StoryFrame>
      <NavigationExample />
    </StoryFrame>
  )
}

export const 검색창있는상단바: Story = {
  name: '조건 검색의 사이트 메뉴',
  parameters: { msw: [todayGradeHandlers.grade(13)] },
  render: () => (
    <StoryFrame path="/find">
      <NavigationExample />
    </StoryFrame>
  )
}

export const 화면경로: Story = {
  name: '화면 경로',
  render: () => (
    <div className="flex flex-col gap-4 p-6">
      <SitePathTrail segments={['모험단']} />
      <SitePathTrail segments={['내 모험단', '모험단 인증']} />
      <SitePathTrail segments={['내 모험단', '전체 보기', '그룹']} />
    </div>
  )
}

export const 검색창: Story = {
  render: () => (
    <StoryFrame>
      <div className="flex flex-col gap-6 p-6">
        <CharacterSearchBox />
        <CharacterSearchBox size="large" />
      </div>
    </StoryFrame>
  )
}

export const 오늘등급: Story = {
  render: () => (
    <div className="flex items-center gap-6 p-6">
      <TodayGrade grade={null} />
      <TodayGrade grade={13} />
      <TodayGrade grade={62} />
      <TodayGrade grade={92} />
      <TodayGrade grade={98} />
    </div>
  )
}
