import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import { Button, MonitorIcon } from '@dfragon/ui'

const GUIDE_VIDEO_SRC = '/media/multisearch-guide.mp4'
const PREVIEW_IMAGE_SRC = '/media/multisearch-preview.webp'

export function MultisearchEmptyStage({
  onShare,
  onOpenGuide
}: {
  onShare: () => void
  onOpenGuide: () => void
}): React.JSX.Element {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)', { defaultMatches: true })

  return (
    <section
      aria-label="멀티서치 시작"
      className="multisearch-empty-stage site-panel-fill site-viewport-fill flex flex-1 flex-col items-center justify-center rounded-b-panel bg-canvas px-4 py-8 max-sm:before:grow max-sm:after:grow-2 sm:px-6 sm:py-12"
    >
      <div className="flex max-w-[520px] flex-col items-center text-center">
        <div className="flex flex-col gap-1">
          <p className="m-0 text-sm text-fg-muted">캐릭터를 한 명씩 검색할 필요 없이</p>
          <h2 className="m-0 text-xl font-semibold tracking-heading text-fg text-balance">
            한 번에 내 공대원을 검색하고 관리해요
          </h2>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Button type="button" variant="primary" size="md" onClick={onShare}>
            <MonitorIcon className="size-icon-sm" />
            화면 공유
          </Button>
          <Button type="button" variant="secondary" size="md" onClick={onOpenGuide}>
            사용 방법
          </Button>
        </div>
      </div>

      <div className="mt-6 box-border w-full max-w-[720px] overflow-hidden rounded-panel border border-line bg-surface sm:mt-8">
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
      </div>
    </section>
  )
}
