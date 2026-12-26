// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import { TestRouter } from '#testing/test-support/test-router'
import { ArchivePage } from './ArchivePage'

it('아카이브의 카드 네 장을 해당 기록 화면에 연결한다', async () => {
  const container = document.createElement('div')
  const root = createRoot(container)

  try {
    await act(async () => {
      root.render(
        <TestRouter path="/archive">
          <ArchivePage />
        </TestRouter>
      )
    })

    const cards = [...container.querySelectorAll('a')]
    expect(cards.map((card) => [card.querySelector('h2')?.textContent, card.pathname])).toEqual([
      ['클리어 집계', '/clears'],
      ['각인된 악몽', '/clears/closed/nightmare'],
      ['직업 통계', '/stats/jobs'],
      ['패치 후 스킬 변화', '/stats/skills-before-after']
    ])
  } finally {
    await act(async () => root.unmount())
  }
})
