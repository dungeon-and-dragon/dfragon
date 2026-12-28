const HOUR_MS = 60 * 60 * 1000
const WINDOW_HOURS = 7 * 24

export class RecipeViews {
  private readonly hourlyCounts = new Map<number, Map<string, number>>()
  private readonly totals = new Map<string, number>()
  private currentHour?: number

  record(recipeKey: string, now: number) {
    const hour = Math.floor(now / HOUR_MS)
    this.expireBuckets(hour)
    let counts = this.hourlyCounts.get(hour)

    if (!counts) {
      counts = new Map()
      this.hourlyCounts.set(hour, counts)
    }

    const count = counts.get(recipeKey)

    counts.set(recipeKey, (count ?? 0) + 1)
    this.totals.set(recipeKey, (this.totals.get(recipeKey) ?? 0) + 1)
  }

  rank(visibleKeys: ReadonlySet<string>, now: number) {
    this.expireBuckets(Math.floor(now / HOUR_MS))
    const ranked: [recipeKey: string, count: number][] = []

    for (const recipeKey of visibleKeys) {
      const count = this.totals.get(recipeKey)

      if (count !== undefined) {
        ranked.push([recipeKey, count])
      }
    }

    return ranked
      .sort(([leftKey, leftCount], [rightKey, rightCount]) => {
        const difference = rightCount - leftCount

        if (difference) {
          return difference
        }

        return leftKey.localeCompare(rightKey, 'en')
      })
      .map(([recipeKey]) => recipeKey)
  }

  private expireBuckets(hour: number) {
    if (this.currentHour === hour) {
      return
    }

    this.currentHour = hour

    for (const [bucketHour, counts] of this.hourlyCounts) {
      if (bucketHour > hour - WINDOW_HOURS && bucketHour <= hour) {
        continue
      }

      for (const [recipeKey, count] of counts) {
        const remaining = (this.totals.get(recipeKey) ?? 0) - count

        if (remaining > 0) {
          this.totals.set(recipeKey, remaining)
        } else {
          this.totals.delete(recipeKey)
        }
      }

      this.hourlyCounts.delete(bucketHour)
    }
  }
}
