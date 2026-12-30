import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import { Button } from '@dfragon/ui'

const GUIDE_VIDEO_SRC = '/media/skill-code-guide.mp4'
const PREVIEW_IMAGE_SRC = '/media/skill-code-preview.webp'

export function SkillCodeOnboarding({ onDismiss }: { onDismiss: () => void }): React.JSX.Element {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)', { defaultMatches: true })

  return (
    <section
      aria-label="스킬 비교 사용법"
      className="mx-auto my-auto box-border flex w-full max-w-[680px] flex-col gap-3 px-4 py-6 sm:px-6"
    >
      <div className="flex items-start justify-between gap-2 sm:items-center">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="m-0 text-sm font-semibold text-fg">스킬 비교 사용법</h2>
          <p className="m-0 text-xs text-fg-muted">
            캐릭터명이나 스킬 트리 코드를 입력해 비교해 보세요.
          </p>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onDismiss}>
          다시 보지 않음
        </Button>
      </div>
      <div className="box-border overflow-hidden rounded-panel border border-line bg-surface">
        <video
          key={reducedMotion ? 'poster' : 'autoplay'}
          src={GUIDE_VIDEO_SRC}
          poster={PREVIEW_IMAGE_SRC}
          preload="none"
          autoPlay={!reducedMotion}
          loop
          muted
          playsInline
          aria-label="캐릭터명과 스킬 트리 코드 입력 예시 영상"
          className="block w-full"
        />
      </div>
    </section>
  )
}
