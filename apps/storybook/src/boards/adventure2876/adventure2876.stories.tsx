import type { Meta, StoryObj } from '@storybook/react-vite'
import { TestRouter } from '#testing/test-support/test-router'
import { boardParameters, boardViewport } from '../board-viewport'
import { AdventureBoard } from './AdventureBoard'
import type { Page } from './adventure2876.data'

const desktopViewport = boardViewport(1440)

const meta = {
  id: 'boards-adventure2876',
  title: 'Boards/Discord 모험단 #2876',
  parameters: { ...boardParameters, publicWebTheme: true },
  globals: { ...desktopViewport, colorMode: 'light' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

function pageStory(page: Page, width?: Parameters<typeof boardViewport>[0]) {
  const viewport = width !== undefined ? boardViewport(width) : undefined
  const render = () => (
    <TestRouter path="/adventures">
      <AdventureBoard initialPage={page} />
    </TestRouter>
  )

  if (viewport === undefined) {
    return { render }
  }

  const globals = { ...viewport, colorMode: 'light' }

  return { globals, render }
}

export const Guest: Story = { name: '비로그인 체험 확정', ...pageStory('guest') }
export const Terms: Story = { name: '가입 약관 확정', ...pageStory('terms') }
export const Account: Story = { name: '계정 메뉴 확정', ...pageStory('account') }
export const Unlinked: Story = { name: '모험단 연동 확정', ...pageStory('unlinked') }
export const Verification: Story = { name: '인증 진행 확정', ...pageStory('verification') }
export const VerificationError: Story = { name: '인증 오류 확정', ...pageStory('error') }
export const Combined: Story = { name: '전체 통합 확정', ...pageStory('combined') }
export const Grouped: Story = { name: '모험단 그룹 확정', ...pageStory('grouped') }
export const Management: Story = { name: '모험단 관리 확정', ...pageStory('manage') }
export const Settings: Story = { name: '공개 및 숙제 설정 확정', ...pageStory('settings') }
export const Public: Story = { name: '방문자 공개 목록 확정', ...pageStory('public') }
export const Preview: Story = { name: '소유자 공개 미리보기 확정', ...pageStory('preview') }
export const GuestMobile: Story = { name: '비로그인 체험 모바일 확정', ...pageStory('guest', 390) }
export const TermsMobile: Story = { name: '가입 약관 모바일 확정', ...pageStory('terms', 390) }
export const AccountMobile: Story = { name: '계정 메뉴 모바일 확정', ...pageStory('account', 390) }
export const UnlinkedMobile: Story = {
  name: '모험단 연동 모바일 확정',
  ...pageStory('unlinked', 390)
}
export const VerificationMobile: Story = {
  name: '인증 진행 모바일 확정',
  ...pageStory('verification', 390)
}
export const VerificationErrorMobile: Story = {
  name: '인증 오류 모바일 확정',
  ...pageStory('error', 390)
}
export const CombinedMobile: Story = {
  name: '전체 통합 모바일 확정',
  ...pageStory('combined', 390)
}
export const GroupedMobile: Story = {
  name: '모험단 그룹 모바일 확정',
  ...pageStory('grouped', 390)
}
export const ManagementMobile: Story = {
  name: '모험단 관리 모바일 확정',
  ...pageStory('manage', 390)
}
export const SettingsMobile: Story = {
  name: '공개 및 숙제 설정 모바일 확정',
  ...pageStory('settings', 390)
}
export const PublicMobile: Story = {
  name: '방문자 공개 목록 모바일 확정',
  ...pageStory('public', 390)
}
export const PreviewMobile: Story = {
  name: '소유자 공개 미리보기 모바일 확정',
  ...pageStory('preview', 390)
}
