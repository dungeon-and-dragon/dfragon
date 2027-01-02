import { formatNumber } from '@dfragon/lib/number-format'
import { useEffect, useState } from 'react'

export function useAdventureNotice() {
  const [notice, setNotice] = useState<{ message: string } | null>(null)

  useEffect(() => {
    if (notice === null) {
      return
    }

    const timer = window.setTimeout(() => setNotice(null), 3000)

    return () => window.clearTimeout(timer)
  }, [notice])

  function showNotice(message: string): void {
    setNotice({ message })
  }

  function showRefreshNotice(characterCount: number): void {
    showNotice(`캐릭터 ${formatNumber(characterCount)}명이 갱신됐어요.`)
  }

  function clearNotice(): void {
    setNotice(null)
  }

  return { notice, showNotice, showRefreshNotice, clearNotice }
}
