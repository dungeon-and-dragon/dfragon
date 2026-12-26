import { PROFESSION_RECIPE_KEY_PATTERN } from '@dfragon/lib/professions'
import { useState } from 'react'
import { z } from 'zod'

const STORAGE_KEY = 'dfragon:professions:favorites:v1'

const favoriteKeys = z.array(z.string().regex(PROFESSION_RECIPE_KEY_PATTERN)).catch([])

function readFavorites() {
  if (typeof window === 'undefined') {
    return new Set<string>()
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    const keys = raw !== null ? favoriteKeys.parse(JSON.parse(raw)) : []

    return new Set<string>(keys)
  } catch {
    return new Set<string>()
  }
}

export function useFavoriteRecipes() {
  const [favorites, setFavorites] = useState(readFavorites)

  function toggleFavorite(key: string) {
    const next = new Set(favorites)

    if (next.has(key)) {
      next.delete(key)
    } else {
      next.add(key)
    }

    setFavorites(next)

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]))
    } catch {
      // 저장소가 차단돼도 현재 화면의 즐겨찾기는 유지한다.
    }
  }

  return { favorites, toggleFavorite }
}
