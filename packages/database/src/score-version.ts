import { Prisma } from './generated/prisma/client.js'

// 최고 점수를 새로 집계할 첫 엔진 버전만 추가한다. 이후 버전도 다음 경계까지 같은 기록을 쓴다.
export const SCORE_RESET_VERSIONS: readonly string[] = []
const VERSION_PATTERN = /^[0-9]{1,9}\.[0-9]{1,9}\.[0-9]{1,9}$/

export function scoreVersionSql(
  enginePackage: Prisma.Sql,
  resets: readonly string[] = SCORE_RESET_VERSIONS
): Prisma.Sql {
  if (resets.length === 0) {
    return Prisma.sql`0`
  }

  const version = Prisma.sql`regexp_match(${enginePackage}, '([0-9]+)[.]([0-9]+)[.]([0-9]+)$')::int[]`
  const boundaries = resets.map((reset) => {
    if (!VERSION_PATTERN.test(reset)) {
      throw new Error('Invalid score reset version')
    }

    return Prisma.sql`CASE WHEN ${version} >= string_to_array(${reset}, '.')::int[] THEN 1 ELSE 0 END`
  })

  return Prisma.sql`(${Prisma.join(boundaries, ' + ')})`
}
