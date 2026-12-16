export function recapAsset(file: string): string {
  return `/recap-assets/${file}`
}

export type SceneBitmap = {
  source: ImageBitmap | HTMLImageElement
  width: number
  height: number
  close?: () => void
}

type LoadBitmap = (file: string, signal: AbortSignal) => Promise<SceneBitmap | undefined>

export async function loadSceneBitmap(
  file: string,
  signal: AbortSignal
): Promise<SceneBitmap | undefined> {
  const response = await fetch(recapAsset(file), { signal })
  if (!response.ok) {
    return undefined
  }

  const blob = await response.blob()
  signal.throwIfAborted()
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob).catch(() => undefined)
    if (bitmap !== undefined) {
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close()
      }
    }
  }

  signal.throwIfAborted()
  const url = URL.createObjectURL(blob)
  try {
    const element = new Image()
    element.src = url
    await element.decode()
    signal.throwIfAborted()

    return { source: element, width: element.naturalWidth, height: element.naturalHeight }
  } finally {
    URL.revokeObjectURL(url)
  }
}

type SceneEntry = {
  controller: AbortController
  images: Map<string, SceneBitmap>
}

export function createSlidingBitmapLoader(
  scenes: readonly (readonly string[])[],
  load: LoadBitmap,
  onReady: () => void
) {
  const entries = new Map<number, SceneEntry>()

  function release(index: number, entry: SceneEntry): void {
    entries.delete(index)
    entry.controller.abort()
    for (const bitmap of entry.images.values()) {
      bitmap.close?.()
    }
    entry.images.clear()
  }

  async function loadInto(entry: SceneEntry, file: string): Promise<void> {
    const { signal } = entry.controller
    const bitmap = await load(file, signal).catch(() => undefined)
    if (bitmap === undefined) {
      return
    }

    if (signal.aborted) {
      bitmap.close?.()

      return
    }

    entry.images.set(file, bitmap)
    onReady()
  }

  function retain(index: number): void {
    for (const [id, entry] of entries) {
      if (Math.abs(id - index) > 1) {
        release(id, entry)
      }
    }

    const first = Math.max(0, index - 1)
    const last = Math.min(scenes.length - 1, index + 1)
    for (let id = first; id <= last; id++) {
      const files = scenes[id]
      if (files === undefined || entries.has(id)) {
        continue
      }

      const entry: SceneEntry = { controller: new AbortController(), images: new Map() }
      entries.set(id, entry)
      for (const file of new Set(files)) {
        loadInto(entry, file)
      }
    }
  }

  function get(index: number, file: string): SceneBitmap | undefined {
    return entries.get(index)?.images.get(file)
  }

  function dispose(): void {
    for (const [index, entry] of entries) {
      release(index, entry)
    }
  }

  return { retain, get, dispose }
}
