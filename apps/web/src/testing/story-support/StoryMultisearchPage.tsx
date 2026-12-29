import { useState } from 'react'
import {
  BrowserHostContext,
  ClientHostContext,
  ScreenCaptureProvider,
  WEB_CAPTURE_TEXTS
} from '#features/capture-search'
import { MultisearchPage } from '#pages/multisearch'
import { createStoryMultisearchHost } from '#pages/multisearch/api/multisearch.fixture'

export function StoryMultisearchPage(): React.JSX.Element {
  const [host] = useState(createStoryMultisearchHost)

  return (
    <BrowserHostContext value={host}>
      <ClientHostContext value={host}>
        <ScreenCaptureProvider texts={WEB_CAPTURE_TEXTS}>
          <MultisearchPage autoOpenGuide={false} />
        </ScreenCaptureProvider>
      </ClientHostContext>
    </BrowserHostContext>
  )
}
