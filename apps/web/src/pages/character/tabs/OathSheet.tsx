import { CloseIcon, IconButton } from '@dfragon/ui'
import { BottomSheet } from '#shared/ui/BottomSheet'

export function OathSheet({
  open,
  onOpenChange,
  title,
  alternatives,
  controls,
  children
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  alternatives?: readonly { title: string; content: React.ReactNode }[]
  controls?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  function closeSheet(): void {
    onOpenChange(false)
  }

  const bodyClass =
    'min-h-0 overflow-y-auto overscroll-contain px-4 pb-4 text-sm leading-relaxed tabular-nums'
  const body = (
    <div key={title} className={bodyClass}>
      {children}
    </div>
  )

  return (
    <BottomSheet
      fixedHeader
      open={open}
      onOpenChange={onOpenChange}
      title={
        alternatives ? (
          <span className="grid">
            <span className="col-start-1 row-start-1 self-center">{title}</span>
            {alternatives.map((option) => (
              <span
                key={option.title}
                aria-hidden="true"
                className="invisible col-start-1 row-start-1"
              >
                {option.title}
              </span>
            ))}
          </span>
        ) : (
          title
        )
      }
      titleActions={
        <IconButton size="sm" aria-label="닫기" icon={<CloseIcon />} onClick={closeSheet} />
      }
    >
      {controls}
      {/* 각 설명이 따로 스크롤돼야 짧은 설명 아래에 긴 설명만큼 빈 스크롤 영역이 생기지 않는다. */}
      {alternatives ? (
        <div className="grid min-h-0 grid-rows-[minmax(0,1fr)] [&>*]:col-start-1 [&>*]:row-start-1">
          {body}
          {alternatives.map((option) => (
            <div key={option.title} aria-hidden="true" inert className={`invisible ${bodyClass}`}>
              {option.content}
            </div>
          ))}
        </div>
      ) : (
        body
      )}
    </BottomSheet>
  )
}
