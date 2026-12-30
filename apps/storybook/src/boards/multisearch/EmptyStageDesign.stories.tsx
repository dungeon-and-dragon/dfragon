import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import {
  BrowserHostContext,
  ScreenCaptureProvider,
  useSearchModeStore,
  WEB_CAPTURE_TEXTS
} from '#features/capture-search'
import { MultisearchPage } from '#pages/multisearch'
import { createStoryMultisearchHost } from '#pages/multisearch/api/multisearch.fixture'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { boardParameters, boardViewport } from '../board-viewport'

const meta = {
  title: 'Boards/멀티서치 시작 화면',
  render: EmptyStage,
  parameters: { ...boardParameters, publicWebTheme: true }
} satisfies Meta

export default meta

function EmptyStage() {
  const [host] = useState(() => {
    useSearchModeStore.getState().changeSearchMode('raid')

    return createStoryMultisearchHost()
  })

  return (
    <StoryFrame host={host} path="/lab/multisearch">
      <BrowserHostContext value={host}>
        <ScreenCaptureProvider texts={WEB_CAPTURE_TEXTS}>
          <StoryScreen>
            <MultisearchPage autoOpenGuide={false} />
          </StoryScreen>
        </ScreenCaptureProvider>
      </BrowserHostContext>
    </StoryFrame>
  )
}

export const PlanADesktop: StoryObj<typeof meta> = {
  name: '안 A 데스크톱 확정',
  globals: boardViewport(1440)
}

export const PlanAMobile: StoryObj<typeof meta> = {
  name: '안 A 모바일 확정',
  globals: boardViewport(390)
}
