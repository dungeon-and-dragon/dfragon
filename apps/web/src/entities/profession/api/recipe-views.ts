import { PROFESSION_RECIPE_KEY_PATTERN } from '@dfragon/lib/professions'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'

const STORAGE_KEY = 'dfragon:professions:recipe-views:v1'
const seoulDate = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
})
const viewedRecipes = new Set<string>()
let viewedDate = ''

function rememberRecipeView(recipeKey: string): boolean {
  const date = seoulDate.format(Date.now())

  if (viewedDate !== date) {
    viewedDate = date
    viewedRecipes.clear()
  }

  if (viewedRecipes.has(recipeKey)) {
    return false
  }

  viewedRecipes.add(recipeKey)

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    const [storedDate, ...storedKeys] = raw?.split('\n') ?? []
    const keys = storedDate === date ? storedKeys : []

    if (keys.includes(recipeKey)) {
      return false
    }

    window.localStorage.setItem(STORAGE_KEY, [date, ...keys, recipeKey].join('\n'))
  } catch {
    // 저장소를 쓸 수 없어도 현재 탭에서 중복 요청을 막는다.
  }

  return true
}

export function recordRecipeView(recipeKey: string): void {
  if (typeof window === 'undefined' || !PROFESSION_RECIPE_KEY_PATTERN.test(recipeKey)) {
    return
  }

  if (!rememberRecipeView(recipeKey)) {
    return
  }

  dfragonHttp
    .post(`${API_BASE_URL}/professions/recipe-views`, { json: { recipeKey } })
    .catch(() => {
      // 집계 요청이 실패해도 계산기는 계속 동작한다.
    })
}
