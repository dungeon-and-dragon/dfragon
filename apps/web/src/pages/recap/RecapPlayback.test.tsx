// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import type { AdventureRecap } from '#entities/adventure-guild'
import { RecapPlayback } from './RecapPlayback'

const useScene2Playback = vi.hoisted(() => vi.fn())

vi.mock('./scene2/useScene2Playback', () => ({
  useScene2Playback
}))

function renderPlayback(record: number, hasWeapon = true): HTMLDivElement {
  const phase = record > 0 ? 'record' : 'before'
  useScene2Playback.mockReturnValue({ overlay: { phase, record } })
  const itemName = '태초의 별 - 끝없는 별빛의 검성 대검 강화형'
  const characterName = '긴모험단의캐릭터이름'.repeat(5)
  const recap: AdventureRecap = {
    adventureName: '모험단1',
    characterCount: 1,
    representativeCharacter: null,
    firstPrimevalWeapon: !hasWeapon
      ? null
      : {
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

  return container
}

it('장면 이름은 접근성 라벨로만 남기고 기록이 없으면 배경을 더 어둡게 하지 않는다', () => {
  const container = renderPlayback(0, false)
  const stage = container.querySelector('section')!

  expect(stage.getAttribute('aria-label')).toBe('죽음의 여신전')
  expect(stage.querySelector('header, h2, aside')).toBeNull()
  expect(stage.textContent).not.toContain('죽음의 여신전')
  expect(stage.textContent).not.toContain('02')
  expect(stage.querySelector('h1.sr-only')?.textContent).toBe('모험단1')
  const arrow = stage.querySelector('[aria-label="아래로 스크롤"]')!
  for (const element of [arrow, arrow.parentElement!]) {
    expect(element.classList.contains('rounded-panel')).toBe(false)
    expect(element.getAttribute('class') ?? '').not.toContain('bg-canvas')
  }
  expect(stage.querySelector<HTMLElement>('canvas + div + div')?.style.opacity).toBe('0')
  expect(stage.parentElement?.style.height).toContain('3.8')
})

it('기록이 있어도 등장 전에는 스크림이 투명하고 기록이 보이지 않는다', () => {
  const container = renderPlayback(0)

  expect(container.querySelector<HTMLElement>('canvas + div + div')?.style.opacity).toBe('0')
  expect(container.querySelector('aside')).toBeNull()
  expect(container.querySelector('section')?.parentElement?.style.height).toContain('6')
})

it('배경이 어두워지는 동안에는 기록을 렌더링하지 않는다', () => {
  const container = renderPlayback(0.175)

  expect(container.querySelector<HTMLElement>('canvas + div + div')?.style.opacity).toBe('0.5')
  expect(container.querySelector('aside')).toBeNull()
})

it.each([
  [0.35, 24, 100],
  [0.5125, 18, 75],
  [1, 0, 0]
])(
  '진행도 %s에서 배경을 완전히 어둡게 유지하고 불투명한 기록을 아래부터 드러낸다',
  (record, offset, inset) => {
    const container = renderPlayback(record)
    const stage = container.querySelector('section')!
    const scrim = stage.querySelector<HTMLElement>('canvas + div + div')!
    const records = stage.querySelector('aside')!.parentElement!
    const rail = stage.querySelector('ol[aria-label="장면 순서"]')!

    expect(scrim.classList.contains('inset-0')).toBe(true)
    expect(scrim.style.background).toContain('linear-gradient')
    expect(scrim.style.opacity).toBe('1')
    expect(records.style.opacity).toBe('1')
    expect(records.style.transform).toBe(`translateY(${offset}px)`)
    expect(records.style.clipPath).toBe(`inset(${inset}% 0px 0px)`)
    expect(stage.style.wordBreak).toBe('keep-all')
    expect(records.parentElement?.classList.contains('pr-8')).toBe(true)
    expect(rail.parentElement).toBe(stage)
  }
)
