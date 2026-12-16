import { useState } from 'react'

export function RecapBackdrop(): React.JSX.Element {
  const [imageFailed, setImageFailed] = useState(false)

  function handleImageError(): void {
    setImageFailed(true)
  }

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {!imageFailed && (
        <img
          src="/recap-assets/entry-inae.webp"
          alt=""
          className="h-full w-full object-cover object-center"
          style={{ imageRendering: 'pixelated' }}
          onError={handleImageError}
        />
      )}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, color-mix(in srgb, var(--color-canvas) 92%, transparent) 0%, color-mix(in srgb, var(--color-canvas) 82%, transparent) 22%, color-mix(in srgb, var(--color-canvas) 26%, transparent) 40%, color-mix(in srgb, var(--color-canvas) 28%, transparent) 62%, color-mix(in srgb, var(--color-canvas) 82%, transparent) 78%, var(--color-canvas) 100%)',
          backgroundColor: imageFailed ? 'var(--color-surface)' : undefined
        }}
      />
    </div>
  )
}
