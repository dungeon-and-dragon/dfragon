import { Button, CloseIcon, Dialog, IconButton, WarningIcon } from '@dfragon/ui'
import { useRef, useState } from 'react'
import { HeaderTooltip, tooltipTriggerClass } from '#shared/ui/HeaderTooltip'

const GUIDE_VIDEO_SRC = '/media/multisearch-guide.mp4'

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }

  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function HelpCircleIcon({ className }: { className?: string }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={1}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <circle vectorEffect="non-scaling-stroke" cx="12" cy="12" r="9" />
      <path
        vectorEffect="non-scaling-stroke"
        d="M9.5 9.5a2.5 2.5 0 0 1 4.9.8c0 1.7-2.4 2.1-2.4 3.7"
      />
      <path vectorEffect="non-scaling-stroke" d="M12 17.5h.01" />
    </svg>
  )
}

export function MultisearchGuideButton({ onClick }: { onClick: () => void }): React.JSX.Element {
  return (
    <HeaderTooltip label="사용 방법">
      <span className={`${tooltipTriggerClass} max-sm:mr-2`}>
        <button
          type="button"
          aria-label="멀티서치 사용 방법"
          onClick={onClick}
          className="icon-btn icon-btn-sm"
        >
          <HelpCircleIcon className="size-icon-sm" />
        </button>
      </span>
    </HeaderTooltip>
  )
}

export function MultisearchOnboardingDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [reducedMotion] = useState(prefersReducedMotion)

  function close(): void {
    onOpenChange(false)
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Popup
        initialFocus={titleRef}
        render={
          <div className="w-[min(calc(100vw-32px),760px)] border border-line-strong p-0 focus:outline-none" />
        }
      >
        <header className="flex items-center justify-between gap-4 border-b border-line px-4 py-3">
          <Dialog.Title
            ref={titleRef}
            tabIndex={-1}
            className="text-base font-semibold tracking-heading text-fg focus:outline-none"
          >
            멀티서치 사용 방법
          </Dialog.Title>
          <Dialog.Close
            render={
              <IconButton
                type="button"
                size="sm"
                aria-label="닫기"
                icon={<CloseIcon className="size-icon-sm" />}
              />
            }
          />
        </header>

        <div className="flex flex-col gap-3 p-4">
          <div className="overflow-hidden rounded-control border border-line bg-surface">
            <video
              src={GUIDE_VIDEO_SRC}
              autoPlay={!reducedMotion}
              loop
              muted
              playsInline
              controls={reducedMotion}
              aria-label="멀티서치 사용 예시 영상"
              className="block aspect-video w-full"
            />
          </div>

          <p className="flex items-center gap-2 rounded-control border border-line bg-surface px-3 py-2 text-xs text-fg-muted">
            <WarningIcon className="size-icon-sm shrink-0 text-fg-warning" />
            <span>
              게임 설정 &gt; 화면 &gt; 폰트 설정에서 폰트를{' '}
              <strong className="font-semibold text-fg">&ldquo;돋움&rdquo;</strong>으로 설정해야
              지원돼요.
            </span>
          </p>
        </div>

        <footer className="flex justify-end border-t border-line px-4 py-3">
          <Button type="button" variant="primary" size="md" onClick={close}>
            시작하기
          </Button>
        </footer>
      </Dialog.Popup>
    </Dialog.Root>
  )
}
