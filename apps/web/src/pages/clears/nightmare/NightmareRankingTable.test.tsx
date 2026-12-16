// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { NightmareRankingTable } from './NightmareRankingTable'
import type { RankingRow } from './ranking-rows'

it('악몽 랭킹에서 명성 0과 누락을 구분하고 근사 버프 점수에는 계산 이유를 표시한다', () => {
  const row: RankingRow = {
    rank: 1,
    actionPoint: 100,
    serverId: 'cain',
    characterId: null,
    characterName: '캐릭터1',
    growName: '웨펀마스터',
    trials: [1, 0, 0, 0],
    cleared: true,
    maxFame: 0,
    maxScore: { calculator: 'equipment', value: 1_200_000, approximate: null }
  }
  const buffer: RankingRow = {
    ...row,
    rank: 2,
    characterName: '캐릭터2',
    growName: '인챈트리스',
    maxFame: null,
    maxScore: {
      calculator: 'buff',
      value: 321_000,
      approximate: { source: 'input_gate_diagnostic' }
    }
  }
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(
    <NightmareRankingTable rows={[row, buffer]} showsGrow />
  )

  const fame = container.querySelectorAll('tbody .text-game-fame')
  expect([...fame].map((cell) => cell.textContent)).toEqual(['0', '-'])
  expect(container.querySelector('.text-score-dealer')?.textContent).toBe('1,200,000')
  const approximate = container.querySelector('.text-score-buffer')
  expect(approximate?.textContent).toBe('321,000')
  expect(approximate?.classList.contains('border-dotted')).toBe(true)
  expect(approximate?.getAttribute('title')).toContain('입력값 차이를 무시하고 계산한 값')
})
