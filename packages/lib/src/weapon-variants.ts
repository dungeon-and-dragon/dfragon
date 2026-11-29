// 접두사가 붙은 무기는 같은 무기의 다른 아이템 ID다. "검은 질병의 "는 조율을 끝낸 무기, "억압 - "는 해방이 끝나지 않은 무기다.
export const WEAPON_VARIANT_PREFIXES: readonly string[] = ['검은 질병의 ', '억압 - ']

export function baseWeaponName(name: string): string {
  const prefix = WEAPON_VARIANT_PREFIXES.find((candidate) => name.startsWith(candidate))

  if (prefix === undefined) {
    return name
  }

  return name.slice(prefix.length)
}
