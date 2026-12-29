import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import type { ComponentType } from 'react'
import { type ForwardedStyle, type PublicProps, withForwardedStyle } from './public-props'

export type DialogPopupProps = PublicProps<typeof BaseDialog.Popup> &
  Pick<BaseDialog.Portal.Props, 'container'>

function createDialog(variant: 'drawer' | 'dialog') {
  function PopupImpl({ container, className, style, ...props }: DialogPopupProps & ForwardedStyle) {
    return (
      <BaseDialog.Portal container={container}>
        <BaseDialog.Backdrop className={`${variant}-backdrop`} />
        <BaseDialog.Popup
          {...props}
          {...withForwardedStyle({ className: `${variant}-panel` }, { className, style })}
        />
      </BaseDialog.Portal>
    )
  }

  const Popup: ComponentType<DialogPopupProps> = PopupImpl

  return {
    Root: BaseDialog.Root,
    Trigger: BaseDialog.Trigger,
    Popup,
    Title: BaseDialog.Title,
    Description: BaseDialog.Description,
    Close: BaseDialog.Close
  }
}

export const Drawer = createDialog('drawer')
export const Dialog = createDialog('dialog')
