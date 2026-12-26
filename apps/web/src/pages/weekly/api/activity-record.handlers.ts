import { HttpResponse, http } from 'msw'
import type { AdventureActivity } from '#entities/adventure-guild'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import {
  adventureHandlers as verifiedHandlers,
  ownedCharactersUrl,
  publicAdventureHandlers
} from '#widgets/verified-adventure/api/verified-adventure.handlers'
import {
  ADVENTURE_ACTIVITY_URL,
  ADVENTURE_TIMELINE_URL,
  adventureHandlers
} from './adventure.handlers'
import { storyAdventureActivity, storyAdventureTimeline } from './adventure.fixture'

export function activityRecordFixture(seasonId: number): AdventureActivity {
  const activity = storyAdventureActivity(seasonId)
  const endsAt = activity.season?.endsAt
  const isReleased = ({ releasedAt }: { releasedAt?: string | null }) =>
    endsAt == null || releasedAt == null || Date.parse(releasedAt) < Date.parse(endsAt)

  return {
    ...activity,
    seasons: activity.seasons.map(({ backfill: _backfill, ...season }) => ({
      ...season,
      available: season.id === 10 || season.id === 11
    })),
    summary: {
      ...activity.summary,
      raids: activity.summary.raids.filter(isReleased),
      legions: activity.summary.legions.filter(isReleased)
    }
  }
}

const grade = todayGradeHandlers.grade(85)

export const PUBLIC_ACTIVITY_URL = `${API_BASE_URL}/public/adventures/:adventureId/activity`

function activityResponse(request: Request): HttpResponse<AdventureActivity> {
  const season = new URL(request.url).searchParams.get('season')
  const seasonId = Number(season ?? 11)
  const activity = activityRecordFixture(seasonId)

  return HttpResponse.json(activity)
}

export const publicActivityRecordHandlers = [
  grade,
  verifiedHandlers.guest,
  ...publicAdventureHandlers,
  http.get(PUBLIC_ACTIVITY_URL, ({ request }) => activityResponse(request))
]

export const ownedActivityRecordHandlers = [
  grade,
  verifiedHandlers.member,
  verifiedHandlers.multiple,
  http.get(ownedCharactersUrl, ({ params }) => {
    const adventureName = params.adventureId === '32' ? '모험단2' : '모험단1'
    const characters = storyRankedCharacters(4).map((character) => ({
      ...character,
      adventureName
    }))

    return HttpResponse.json({ adventureName, characters })
  }),
  http.get(ADVENTURE_ACTIVITY_URL, ({ request }) => activityResponse(request)),
  http.get(ADVENTURE_TIMELINE_URL, ({ request }) => {
    const kind = new URL(request.url).searchParams.get('kind')
    const page = storyAdventureTimeline(kind)
    const items = page.items.map((item) => ({
      ...item,
      characterName: item.characterId === 'story-timeline-1' ? '캐릭터1' : '캐릭터2'
    }))

    return HttpResponse.json({ ...page, items })
  }),
  ...adventureHandlers.adventure
]
