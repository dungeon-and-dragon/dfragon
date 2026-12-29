import { formatNumber } from '@dfragon/lib/number-format'
import { rarityTextClasses } from '#entities/character'
import { GRADE_RARITY_NAMES, gradeRarity } from '#widgets/global-bar/lib/today-grade'

export function TodayGrade({ grade }: { grade: number | null }): React.JSX.Element {
  const formatted = grade !== null ? formatNumber(grade) : '-'
  const rarity = grade !== null ? gradeRarity(grade) : null
  const label =
    rarity !== null
      ? `오늘의 등급 ${formatted}퍼센트, ${GRADE_RARITY_NAMES[rarity]}`
      : '오늘의 등급 정보 없음'
  const percentColor = rarity !== null ? rarityTextClasses[rarity] : 'text-fg-muted'

  return (
    <span role="img" aria-label={label} className={`num text-base font-semibold ${percentColor}`}>
      {formatted}%
    </span>
  )
}
