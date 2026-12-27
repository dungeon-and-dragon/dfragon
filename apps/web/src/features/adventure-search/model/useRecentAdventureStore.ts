import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { z } from 'zod'
import { isSearchableAdventureName } from '#entities/adventure-guild'

const RECENT_ADVENTURE_LIMIT = 10
const recentAdventuresSchema = z.object({
  recentAdventures: z
    .array(z.string().trim().refine(isSearchableAdventureName))
    .transform((names) => [...new Set(names)].slice(0, RECENT_ADVENTURE_LIMIT))
})

type RecentAdventures = z.infer<typeof recentAdventuresSchema>

const storage = createJSONStorage<RecentAdventures>(() => ({
  getItem: (key) => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  setItem: (key, value) => {
    try {
      localStorage.setItem(key, value)
    } catch {
      // 브라우저에 저장하지 못해도 현재 목록은 유지한다.
    }
  },
  removeItem: (key) => {
    try {
      localStorage.removeItem(key)
    } catch {
      // 브라우저가 저장소 접근을 막을 수 있다.
    }
  }
}))

export const useRecentAdventureStore = create<
  RecentAdventures & {
    addRecentAdventure: (name: string) => void
    removeRecentAdventure: (name: string) => void
  }
>()(
  persist(
    (set) => ({
      recentAdventures: [],
      addRecentAdventure: (name) =>
        set(({ recentAdventures }) => ({
          recentAdventures: [name, ...recentAdventures.filter((recent) => recent !== name)].slice(
            0,
            RECENT_ADVENTURE_LIMIT
          )
        })),
      removeRecentAdventure: (name) =>
        set(({ recentAdventures }) => ({
          recentAdventures: recentAdventures.filter((recent) => recent !== name)
        }))
    }),
    {
      name: 'dfragon:recent-adventures',
      storage,
      partialize: ({ recentAdventures }) => ({ recentAdventures }),
      merge: (persisted, current) => ({
        ...current,
        ...recentAdventuresSchema.safeParse(persisted).data
      })
    }
  )
)
