import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import { Button, MonitorIcon } from '@dfragon/ui'

const GUIDE_VIDEO_SRC = '/media/multisearch-guide.mp4'
const PREVIEW_IMAGE_SRC = '/media/multisearch-preview.webp'

export function MultisearchEmptyStage({
  onShare,
  onOpenGuide,
  onManualEntry
}: {
  onShare: () => void
  onOpenGuide: () => void
  onManualEntry: () => void
}): React.JSX.Element {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)', { defaultMatches: true })

  return (
    <section
      aria-label="멀티서치 시작"
      className="flex flex-col items-center bg-surface max-sm:p-3 sm:px-6 sm:pt-6 sm:pb-8"
    >
      <div className="relative w-full max-w-[680px] overflow-hidden rounded-panel border border-line-strong bg-canvas shadow-popover max-sm:box-border">
        <video
          key={reducedMotion ? 'poster' : 'autoplay'}
          src={GUIDE_VIDEO_SRC}
          poster={PREVIEW_IMAGE_SRC}
          preload="none"
          autoPlay={!reducedMotion}
          loop
          muted
          playsInline
          aria-label="멀티서치 사용 예시 영상"
          className="block aspect-video w-full object-cover"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-surface to-transparent"
        />
      </div>

      <div className="relative z-raised flex w-full max-w-[520px] flex-col items-center gap-4 rounded-panel border border-line-strong bg-canvas py-4 text-center shadow-popover max-sm:-mt-3 max-sm:box-border max-sm:px-3 sm:-mt-6 sm:px-6">
        <span
          aria-hidden="true"
          className="absolute -top-2 left-1/2 size-3 -translate-x-1/2 rotate-45 border-t border-l border-line-strong bg-canvas"
        />
        <div className="flex flex-col gap-1">
          <p className="m-0 text-sm text-fg-muted">캐릭터를 한 명씩 검색할 필요 없이</p>
          <h2 className="m-0 text-base font-semibold tracking-heading text-fg">
            한 번에 내 공대원을 검색하고 관리해요
          </h2>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button type="button" variant="primary" size="md" onClick={onShare}>
            <MonitorIcon className="size-icon-sm" />
            화면 공유
          </Button>
          <Button type="button" variant="secondary" size="md" onClick={onOpenGuide}>
            사용 방법
          </Button>
        </div>
      </div>

      <div className="mt-3">
        <Button type="button" variant="ghost" size="sm" onClick={onManualEntry}>
          직접 입력하기
        </Button>
      </div>
    </section>
  )
}
