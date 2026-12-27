import type { CSSProperties } from 'react'

export type SquircleVariantId = 'current' | 'a-squircle' | 'b-squircle' | 'a-round' | 'b-round'

export type SquircleVariant = Readonly<{
  id: SquircleVariantId
  label: string
  shape: 'round' | 'squircle'
  tokens: Readonly<{
    badge: string
    icon: string
    control: string
    panel: string
    portrait: string
  }>
}>

export type SquircleDisplayOverride = Readonly<{
  shapeLabel?: string
  portraitLabel?: string
}>

export const SQUIRCLE_VARIANTS: readonly SquircleVariant[] = [
  {
    id: 'current',
    label: '현재',
    shape: 'round',
    tokens: {
      badge: '2px',
      icon: '2px',
      control: '2px',
      panel: '2px',
      portrait: '2px'
    }
  },
  {
    id: 'a-squircle',
    label: 'A안',
    shape: 'squircle',
    tokens: {
      badge: '7px',
      icon: '9px',
      control: '11px',
      panel: '18px',
      portrait: '34%'
    }
  },
  {
    id: 'b-squircle',
    label: 'B안',
    shape: 'squircle',
    tokens: {
      badge: '10px',
      icon: '13px',
      control: '18px',
      panel: '28px',
      portrait: '40%'
    }
  },
  {
    id: 'a-round',
    label: 'A안 (round)',
    shape: 'round',
    tokens: {
      badge: '4px',
      icon: '5px',
      control: '6px',
      panel: '10px',
      portrait: '18%'
    }
  },
  {
    id: 'b-round',
    label: 'B안 (round)',
    shape: 'round',
    tokens: {
      badge: '6px',
      icon: '7px',
      control: '10px',
      panel: '16px',
      portrait: '20%'
    }
  }
]

export const SIMULATOR_CURRENT_DISPLAY: SquircleDisplayOverride = {
  shapeLabel: 'round, 초상화 squircle',
  portraitLabel: '20% / 40% squircle'
}

export type MatrixPreset = 'all' | 'core' | 'a' | 'b'

export const MATRIX_PRESET_ITEMS: readonly Readonly<{ value: MatrixPreset; label: string }>[] = [
  { value: 'all', label: '전체' },
  { value: 'core', label: '현재, A안, B안' },
  { value: 'a', label: 'A안' },
  { value: 'b', label: 'B안' }
]

export const MATRIX_PRESET_VARIANTS: Readonly<Record<MatrixPreset, readonly SquircleVariantId[]>> =
  {
    all: ['current', 'a-squircle', 'b-squircle', 'a-round', 'b-round'],
    core: ['current', 'a-squircle', 'b-squircle'],
    a: ['current', 'a-squircle', 'a-round'],
    b: ['current', 'b-squircle', 'b-round']
  }

export type ScreenFilter = 'all' | SquircleVariantId

export const SCREEN_FILTER_ITEMS: readonly Readonly<{ value: ScreenFilter; label: string }>[] = [
  { value: 'all', label: '전체' },
  ...SQUIRCLE_VARIANTS.map(({ id, label }) => ({ value: id, label }))
]

const PORTAL_ATTR = 'data-squircle-portal-variant'
const PORTAL_VARS = [
  '--squircle3048-portal-radius-badge',
  '--squircle3048-portal-radius-icon',
  '--squircle3048-portal-radius-control',
  '--squircle3048-portal-radius-panel',
  '--squircle3048-portal-radius-portrait',
  '--squircle3048-portal-corner-shape'
] as const

const OPEN_INTERACTIVE_PORTAL_SELECTOR = [
  '.popover[data-open]',
  '.listbox[data-open]',
  '[data-base-ui-portal] [role="dialog"][data-open]',
  '[data-base-ui-portal] [role="alertdialog"][data-open]'
].join(', ')

export function hasOpenInteractivePortal(): boolean {
  if (typeof document === 'undefined') {
    return false
  }

  return document.querySelector(OPEN_INTERACTIVE_PORTAL_SELECTOR) !== null
}

export function variantOf(id: SquircleVariantId): SquircleVariant {
  const found = SQUIRCLE_VARIANTS.find((variant) => variant.id === id)

  if (found === undefined) {
    return SQUIRCLE_VARIANTS[0]
  }

  return found
}

export function variantsForScreenFilter(filter: ScreenFilter): readonly SquircleVariant[] {
  if (filter === 'all') {
    return SQUIRCLE_VARIANTS
  }

  return [variantOf(filter)]
}

// current는 제품 기본 CSS(2px, round, CharacterSummary 현행 초상화)를 그대로 두기 위해 오버라이드를 넣지 않는다.
export function variantScopeStyle(variant: SquircleVariant): CSSProperties | undefined {
  if (variant.id === 'current') {
    return undefined
  }

  const { tokens, shape } = variant

  return {
    '--radius-badge': tokens.badge,
    '--radius-icon': tokens.icon,
    '--radius-control': tokens.control,
    '--radius-panel': tokens.panel,
    '--radius-portrait': tokens.portrait,
    '--squircle3048-corner-shape': shape
  } as CSSProperties
}

export function applyPortalVariant(variant: SquircleVariant | null): void {
  if (typeof document === 'undefined') {
    return
  }

  const root = document.documentElement

  if (variant === null || variant.id === 'current') {
    root.removeAttribute(PORTAL_ATTR)

    for (const property of PORTAL_VARS) {
      root.style.removeProperty(property)
    }

    return
  }

  const { tokens, shape } = variant

  root.setAttribute(PORTAL_ATTR, variant.id)
  root.style.setProperty('--squircle3048-portal-radius-badge', tokens.badge)
  root.style.setProperty('--squircle3048-portal-radius-icon', tokens.icon)
  root.style.setProperty('--squircle3048-portal-radius-control', tokens.control)
  root.style.setProperty('--squircle3048-portal-radius-panel', tokens.panel)
  root.style.setProperty('--squircle3048-portal-radius-portrait', tokens.portrait)
  root.style.setProperty('--squircle3048-portal-corner-shape', shape)
}
