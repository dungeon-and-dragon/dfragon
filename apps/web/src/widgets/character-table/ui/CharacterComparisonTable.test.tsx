// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { CharacterComparisonTable } from './CharacterComparisonTable'
import { ScoreValue } from './ScoreValue'

it('명성 헤더를 누르면 현재 명성 순서가 바뀌고 값이 없는 캐릭터는 마지막에 남는다', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  const root = createRoot(container)
  const rows = [
    { id: '1', character: '캐릭터1', baseline: 130_000, simulated: 130_011 },
    { id: '2', character: '캐릭터2', baseline: null, simulated: null },
    { id: '3', character: '캐릭터3', baseline: 129_000, simulated: 129_000 }
  ].map(({ id, character, baseline, simulated }) => ({
    id,
    character,
    enchant: '마법부여',
    fame: { baseline, simulated },
    score: { baseline: 1_200_000, simulated: 1_204_100 }
  }))

  try {
    await act(async () => root.render(<CharacterComparisonTable role="dealer" rows={rows} />))
    const heading = container.querySelector<HTMLButtonElement>('th[aria-sort] button')!
    const names = () =>
      [...container.querySelectorAll('tbody td:nth-child(2)')].map((cell) => cell.textContent)
    expect(names()).toEqual(['캐릭터1마법부여', '캐릭터3마법부여', '캐릭터2마법부여'])
    expect(container.querySelector('.text-game-fame')?.textContent).toBe('130,000+11')
    expect(container.querySelector('.text-score-dealer')?.textContent).toBe('1,200,000+4,100')

    await act(async () => heading.click())
    expect(heading.closest('th')?.getAttribute('aria-sort')).toBe('ascending')
    expect(names()).toEqual(['캐릭터3마법부여', '캐릭터1마법부여', '캐릭터2마법부여'])
    expect(container.querySelector('.text-game-fame')?.textContent).toBe('129,000')
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})

it('모험단 표의 근사 버프 점수는 색과 설명을 표시하고 누락된 값은 대시로 표시한다', () => {
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(
    <>
      <ScoreValue
        score={{
          calculator: 'buff',
          value: 321_000,
          approximate: { source: 'input_gate_diagnostic' }
        }}
      />
      <ScoreValue score={null} />
    </>
  )
  const approximate = container.querySelector('.text-score-buffer')
  expect(approximate?.textContent).toBe('321,000')
  expect(approximate?.classList.contains('border-dotted')).toBe(true)
  expect(approximate?.getAttribute('title')).toContain('근사값.')
  expect(container.querySelector('.text-fg-subtle')?.textContent).toBe('-')
})
