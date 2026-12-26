import { HttpResponse, http } from 'msw'
import { API_BASE_URL } from '#shared/api/dfragon-api'

export const TODAY_GRADE_URL = `${API_BASE_URL}/items/today-grade`
const GRADE_LIFETIME_MS = 60 * 60_000

export const todayGradeHandlers = {
  grade: (percent: number) =>
    http.get(TODAY_GRADE_URL, () => {
      const expiresAt = new Date(Date.now() + GRADE_LIFETIME_MS).toISOString()

      return HttpResponse.json({ percent, expiresAt })
    })
}
