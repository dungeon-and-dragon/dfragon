import gsap from 'gsap'
import { CustomEase } from 'gsap/CustomEase'

gsap.registerPlugin(CustomEase)

export type Motion = Readonly<{ seconds: number; ease: gsap.EaseFunction }>
export type BarGrow = Readonly<{ property: 'width' | 'height'; seconds: number; stagger: number }>
export type Reveal = Readonly<{ seconds: number; stagger: number; endSeconds: number }>

const STANDARD_EASE = CustomEase.create('standard', '0.2,0,0,1')

export function cssMotion(style: CSSStyleDeclaration, role: 'hover' | 'state'): Motion {
  const time = style.getPropertyValue(`--duration-${role}`).trim()
  const seconds = Number.parseFloat(time) / (time.endsWith('ms') ? 1000 : 1)
  const curve = style.getPropertyValue('--ease-standard').trim()
  const ease = CustomEase.create('css-standard', curve.slice('cubic-bezier('.length, -1))

  return { seconds, ease }
}

export const ROW_BAR_GROW: BarGrow = { property: 'width', seconds: 0.7, stagger: 0.04 }
export const COLUMN_BAR_GROW: BarGrow = { property: 'height', seconds: 0.6, stagger: 0.022 }
const MAX_STAGGER_SECONDS = 0.4

export function barStagger(grow: BarGrow, count: number): number {
  return Math.min(grow.stagger, MAX_STAGGER_SECONDS / Math.max(count - 1, 1))
}

export const CHART_EASE = STANDARD_EASE
export const LINEAR_EASE = 'none'
export const NAME_ENTER_SECONDS = 0.3
export const MARK_FADE_SECONDS = 0.12
export const COUNT_FADE_SECONDS = 0.15
export const LINE_REVEAL: Reveal = { seconds: 1, stagger: 0, endSeconds: 0.25 }
export const BOX_PLOT_REVEAL: Reveal = { seconds: 0.7, stagger: 0.04, endSeconds: 0.25 }
export const SPLIT_BAR_REVEAL: Reveal = { seconds: 0.9, stagger: 0, endSeconds: 0 }
export const SORT_SECONDS = 0.5
export const ZOOM_SECONDS = 0.5
export const TOOLTIP_SLIDE: Motion = { seconds: 0.2, ease: STANDARD_EASE }
export const TOOLTIP_FADE: Motion = { seconds: 0.12, ease: STANDARD_EASE }

const FILL_EASE = CustomEase.create('season-fill', '0.4,0,0.2,1')
export const FILL_GROW: Motion = { seconds: 0.8, ease: FILL_EASE }
export const FILL_FADE: Motion = { seconds: 0.5, ease: FILL_EASE }
export const ARROW_NUDGE = { duration: 0.45, ease: 'sine.inOut' }
export const ARROW_RETURN = { duration: ARROW_NUDGE.duration / 2, ease: 'sine.out' }
export const RING_TURN = { duration: 4, ease: LINEAR_EASE }
export const WHEEL_SCROLL = { duration: 0.35, ease: 'power2.out' }
