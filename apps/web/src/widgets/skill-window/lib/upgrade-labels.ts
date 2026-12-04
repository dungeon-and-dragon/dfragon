import type { UpgradeType } from '#entities/catalog'

export const ENHANCEMENT_LABELS: Readonly<Record<UpgradeType, string>> = {
  1: '데미지 증가',
  2: '쿨타임 감소'
}
