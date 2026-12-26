import { Drawer } from '@base-ui/react/drawer'

// 아래 여백은 안쪽 편집 영역의 16px에 더해 Select 시트와 같은 24px와 홈 인디케이터 높이가 된다.
const POPUP =
  'box-border max-h-[80dvh] w-full overflow-y-auto pb-[calc(var(--spacing-2)+env(safe-area-inset-bottom))] border-t border-line-strong bg-canvas text-fg shadow-popover outline-none ' +
  '[transform:translateY(var(--drawer-swipe-movement-y,0px))] [transition:transform_var(--duration-state)_var(--ease-standard)] ' +
  'data-[starting-style]:[transform:translateY(100%)] data-[ending-style]:[transform:translateY(100%)]'

export function BottomSheet({
  open,
  title,
  onOpenChange,
  finalFocus,
  popupRef,
  titleActions,
  children
}: {
  open: boolean
  title: string
  onOpenChange: (open: boolean) => void
  finalFocus?: Drawer.Popup.Props['finalFocus']
  popupRef?: React.Ref<HTMLDivElement>
  titleActions?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  function changeOpen(next: boolean): void {
    onOpenChange(next)
  }

  return (
    <Drawer.Root open={open} onOpenChange={changeOpen}>
      <Drawer.Portal>
        <Drawer.Backdrop className="fixed inset-0 z-popover bg-overlay" />
        <Drawer.Viewport className="fixed inset-0 z-popover flex items-end">
          <Drawer.Popup ref={popupRef} className={POPUP} finalFocus={finalFocus}>
            {titleActions ? (
              <div className="section-title">
                <Drawer.Title>{title}</Drawer.Title>
                <div className="section-title-actions">{titleActions}</div>
              </div>
            ) : (
              <Drawer.Title className="section-title">{title}</Drawer.Title>
            )}
            {children}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
