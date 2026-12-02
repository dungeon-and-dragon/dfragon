import { CloseIcon } from '@dfragon/ui'
import { useEffect, useRef, useState } from 'react'

const FUN_NOTICE_HEAD = '재미로만 봐 주세요.'
const FUN_NOTICE_TAIL = '전직 비교로 다투지 않으면 좋겠습니다.'
const NOTICE_CLASS =
  'flex w-max max-w-[calc(100%-32px)] cursor-pointer items-center gap-2 rounded-full border border-line bg-canvas px-4 py-2 text-sm shadow-popover focus-ring'
const FLOATING_CLASS = 'fixed bottom-4 left-1/2 z-sticky -translate-x-1/2'
// 소수점 픽셀 때문에 다 보여도 1이 안 되는 경우가 있어 거의 다 보이면 제자리로 바꾼다.
const DOCK_THRESHOLD = 0.95

// 화면 아래에 떠서 따라다니다가 화면 끝에 닿으면 제자리에 내려앉아 푸터 링크를 가리지 않는다.
// 좁은 화면의 main은 가로 스크롤 때문에 sticky가 화면 기준으로 걸리지 않아 fixed와 제자리 버튼을 바꿔 단다.
export function FunNotice(): React.JSX.Element | null {
  const [shown, setShown] = useState(true)
  const [docked, setDocked] = useState(false)
  const slotRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const slot = slotRef.current

    if (slot == null) {
      return
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        setDocked((entry?.intersectionRatio ?? 0) >= DOCK_THRESHOLD)
      },
      { threshold: DOCK_THRESHOLD }
    )

    observer.observe(slot)

    return () => {
      observer.disconnect()
    }
  }, [shown])

  function hide(): void {
    setShown(false)
  }

  if (!shown) {
    return null
  }

  return (
    <div className="my-4 flex justify-center">
      <NoticeButton
        buttonRef={slotRef}
        className={docked ? NOTICE_CLASS : `${NOTICE_CLASS} invisible`}
        onClick={hide}
      />
      {!docked && <NoticeButton className={`${NOTICE_CLASS} ${FLOATING_CLASS}`} onClick={hide} />}
    </div>
  )
}

function NoticeButton({
  buttonRef,
  className,
  onClick
}: {
  buttonRef?: React.Ref<HTMLButtonElement>
  className: string
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      aria-label={`${FUN_NOTICE_HEAD} ${FUN_NOTICE_TAIL} 닫기`}
      className={className}
    >
      <span className="min-w-0">
        {FUN_NOTICE_HEAD} <span className="max-sm:block">{FUN_NOTICE_TAIL}</span>
      </span>
      <CloseIcon className="size-icon-sm shrink-0 text-fg-subtle" />
    </button>
  )
}
