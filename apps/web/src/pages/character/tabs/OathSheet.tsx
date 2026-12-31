import { CloseIcon, IconButton } from '@dfragon/ui'
import { BottomSheet } from '#shared/ui/BottomSheet'

export function OathSheet({
  open,
  onOpenChange,
  title,
  controls,
  children
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  controls?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  function closeSheet(): void {
    onOpenChange(false)
  }

  return (
    <BottomSheet
      fixedHeader
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      titleActions={
        <IconButton size="sm" aria-label="닫기" icon={<CloseIcon />} onClick={closeSheet} />
      }
    >
      {controls}
      <div
        key={title}
        className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-4 text-sm leading-relaxed tabular-nums"
      >
        {children}
      </div>
    </BottomSheet>
  )
}
