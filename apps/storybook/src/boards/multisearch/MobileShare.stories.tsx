import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import {
  BrowserHostContext,
  ScreenCaptureProvider,
  WEB_CAPTURE_TEXTS
} from '#features/capture-search'
import { MultisearchPage } from '#pages/multisearch'
import { createStoryMultisearchHost } from '#pages/multisearch/api/multisearch.fixture'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { boardParameters, boardViewport } from '../board-viewport'

const meta = {
  title: 'Boards/멀티서치',
  parameters: { ...boardParameters, publicWebTheme: true }
} satisfies Meta

export default meta

function MobileShare() {
  const [host] = useState(createStoryMultisearchHost)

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

export const 화면공유안내: StoryObj<typeof meta> = {
  name: '화면 공유 안내 확정',
  globals: boardViewport(390),
  render: () => <MobileShare />
}
