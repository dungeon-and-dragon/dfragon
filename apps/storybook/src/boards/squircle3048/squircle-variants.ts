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
