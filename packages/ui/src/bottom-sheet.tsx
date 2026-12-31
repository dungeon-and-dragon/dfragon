import { Drawer } from '@base-ui/react/drawer'
import type { ReactNode, Ref } from 'react'
import { BottomSheetClose, BottomSheetHeader } from './bottom-sheet-header'

export type BottomSheetProps = {
  open: boolean
  title: ReactNode
  description?: ReactNode
  onOpenChange: (open: boolean) => void
  finalFocus?: Drawer.Popup.Props['finalFocus']
  bodyRef?: Ref<HTMLDivElement>
  bodyPadding?: 'default' | 'none'
  titleActions?: ReactNode
  fixedContent?: ReactNode
  footer?: ReactNode
  children: ReactNode
}

export function BottomSheet({
  open,
  title,
  description,
  onOpenChange,
  finalFocus,
  bodyRef,
  bodyPadding = 'default',
  titleActions,
  fixedContent,
  footer,
  children
}: BottomSheetProps) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Backdrop className="drawer-backdrop" />
        <Drawer.Viewport className="bottom-sheet-viewport">
          <Drawer.Popup
            className="bottom-sheet-panel"
            data-sheet-panel=""
            data-body-padding={bodyPadding}
            finalFocus={finalFocus}
          >
            <BottomSheetHeader
              title={<Drawer.Title className="bottom-sheet-title">{title}</Drawer.Title>}
              description={
                description != null && (
                  <Drawer.Description className="bottom-sheet-description">
                    {description}
                  </Drawer.Description>
                )
              }
              actions={titleActions}
              close={<Drawer.Close render={<BottomSheetClose />} />}
            />
            {fixedContent}
            <Drawer.Content className="bottom-sheet-body" ref={bodyRef}>
              {children}
            </Drawer.Content>
            {footer != null && <footer className="bottom-sheet-footer">{footer}</footer>}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
