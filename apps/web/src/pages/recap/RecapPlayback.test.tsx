// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import type { AdventureRecap } from '#entities/adventure-guild'
import { RecapPlayback } from './RecapPlayback'

vi.mock('./scene2/useScene2Playback', () => ({
  useScene2Playback: () => ({ overlay: { phase: 'record', record: 0.9 } })
}))

it('긴 이름은 한글 단어 줄바꿈을 적용하고 슬라이드 패널은 장면 순서 밖에서 잘린다', () => {
  const itemName = '긴 모험 기록의 태초 무기 이름'.repeat(5)
  const characterName = '긴모험단의캐릭터이름'.repeat(5)
  const recap: AdventureRecap = {
    adventureName: '모험단1',
    characterCount: 1,
    representativeCharacter: null,
    firstPrimevalWeapon: {
      itemName,
      character: { serverId: 'cain', characterId: '1', characterName, fame: null },
      acquiredAt: '2025-03-14T16:22:00.000Z'
    },
    equipment: { primeval: 0, epic: 0 },
    contents: [],
    oaths: { primeval: 0, epic: 0 },
    seasons: []
  }
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(<RecapPlayback recap={recap} />)
  const panel = container.querySelector('aside')!
  const slider = panel.parentElement!
  const clip = slider.parentElement!
  const stage = container.querySelector('section')!
  const rail = stage.querySelector('ol[aria-label="장면 순서"]')!

  expect(stage.style.wordBreak).toBe('keep-all')
  const wrappableTexts = Array.from(
    panel.querySelectorAll('.wrap-anywhere'),
    (node) => node.textContent
  )
  expect(wrappableTexts).toEqual([itemName, characterName])
  expect(slider.style.transform).toMatch(/^translateX\([\d.]+px\)$/)
  expect(Number.parseFloat(slider.style.transform.slice('translateX('.length))).toBeCloseTo(2.8)
  expect(slider.style.opacity).toBe('0.9')
  expect(clip.classList.contains('overflow-hidden')).toBe(true)
  expect(clip.style.transform).toBe('')
  expect(clip.parentElement?.classList.contains('pr-8')).toBe(true)
  expect(rail.parentElement).toBe(stage)
  expect(clip.contains(rail)).toBe(false)
})
