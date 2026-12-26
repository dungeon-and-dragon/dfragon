import { useNavigate } from '@tanstack/react-router'
import { nightmareSearchOf } from '#pages/clears/clear-search'

export function useOpenClearContent(
  currentContent?: string
): (content: string, week: string) => Promise<void> {
  const navigate = useNavigate()

  return async (content, week) => {
    if (content === currentContent) {
      await navigate({ to: '/clears', search: { week }, resetScroll: false })

      return
    }

    const nightmareSearch = nightmareSearchOf(content, week)
    if (nightmareSearch !== undefined) {
      await navigate({ to: '/clears/closed/nightmare', search: nightmareSearch })

      return
    }

    await navigate({
      to: '/clears/$content',
      params: { content },
      search: { week },
      resetScroll: false
    })
  }
}
